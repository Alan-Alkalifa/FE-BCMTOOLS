<script setup lang="ts">
import type {
  BiancaEmailFieldOption,
  BiancaEmailTemplateEntry,
  BiancaEmailTemplateSpec,
  BiancaEmailTemplatesConfig,
} from '~/composables/useBiaWorkflow'

export interface ModuleEmailTemplatesApi {
  get: () => Promise<BiancaEmailTemplatesConfig>
  save: (templates: Record<string, BiancaEmailTemplateEntry>) => Promise<BiancaEmailTemplatesConfig>
  preview: (body: {
    key: string
    subject: string
    heading?: string
    body: string
    fields: string[]
    show_actions?: boolean
  }) => Promise<{ subject: string, heading: string, has_email_actions: boolean, html: string }>
}

const props = withDefaults(defineProps<{
  cacheKey: string
  api: ModuleEmailTemplatesApi
  editable: boolean
  moduleName: string
  moduleFullName: string
  readOnlyDescription: string
  actionControlsText?: string
  templatesOverride?: Record<string, BiancaEmailTemplateEntry> | null
  savedNotice?: string
  showReadOnlyAlert?: boolean
}>(), {
  actionControlsText: 'Includes Direct Email Decision Controls',
  templatesOverride: null,
  savedNotice: undefined,
  showReadOnlyAlert: true,
})

const toast = useToast()

const { data, status, error, refresh } = await useAsyncData(
  () => props.cacheKey,
  () => props.api.get(),
)

const draft = ref<Record<string, BiancaEmailTemplateEntry>>({})
const selectedCategory = ref<string>('Approval & Sign-off')
const selectedKey = ref<string>('approval_turn')
const activeField = ref<'subject' | 'heading' | 'body'>('body')
const showActionButtons = ref(true)
const showSidePreview = ref(true)
const previewDrawerOpen = ref(false)
const busy = ref(false)
const saveError = ref<string | null>(null)
const previewSubject = ref('')
const previewHtml = ref('')
const previewBusy = ref(false)
const previewError = ref<string | null>(null)

const subjectInputRef = ref<{ inputRef?: HTMLInputElement | null } | null>(null)
const headingInputRef = ref<{ inputRef?: HTMLInputElement | null } | null>(null)
const bodyTextareaRef = ref<{ textareaRef?: HTMLTextAreaElement | null } | null>(null)

const baselineTemplates = computed(() => props.templatesOverride ?? data.value?.templates ?? {})

watch([data, () => props.templatesOverride], ([value, override]) => {
  const source = override ?? value?.templates
  if (source) {
    draft.value = structuredClone(toRaw(source))
  }
  if (!value) return
  const found = value.catalog.find((spec) => spec.key === selectedKey.value) ?? value.catalog[0]
  if (found) {
    selectedKey.value = found.key
    selectedCategory.value = found.category
  }
}, { immediate: true })

const catalog = computed(() => data.value?.catalog ?? [])
const fieldCatalog = computed(() => data.value?.fields ?? [])
const fieldByKey = computed<Record<string, BiancaEmailFieldOption>>(() =>
  Object.fromEntries(fieldCatalog.value.map((f) => [f.key, f])),
)

const categories = computed(() => {
  const seen: string[] = []
  for (const spec of catalog.value) {
    if (!seen.includes(spec.category)) seen.push(spec.category)
  }
  return seen
})

const categoryTemplates = computed(() =>
  catalog.value.filter((spec) => spec.category === selectedCategory.value),
)

function pickCategory(cat: string) {
  selectedCategory.value = cat
  const list = catalog.value.filter((spec) => spec.category === cat)
  if (list.length && !list.some((spec) => spec.key === selectedKey.value)) {
    selectedKey.value = list[0]!.key
  }
}

function pickTemplate(spec: BiancaEmailTemplateSpec) {
  selectedKey.value = spec.key
  selectedCategory.value = spec.category
  showActionButtons.value = true
}

const activeSpec = computed(() => catalog.value.find((spec) => spec.key === selectedKey.value) ?? null)
const activeEntry = computed({
  get: () => draft.value[selectedKey.value] ?? null,
  set: (val: BiancaEmailTemplateEntry | null) => {
    if (val) draft.value[selectedKey.value] = val
  },
})

const dirty = computed(() => {
  if (!data.value && !props.templatesOverride) return false
  return JSON.stringify(draft.value) !== JSON.stringify(baselineTemplates.value)
})

function isTemplateCustom(spec: BiancaEmailTemplateSpec): boolean {
  const entry = draft.value[spec.key]
  if (!entry) return false
  return entry.subject !== spec.default_subject
    || (entry.heading || spec.default_heading) !== spec.default_heading
    || entry.body !== spec.default_body
    || JSON.stringify(entry.fields) !== JSON.stringify(spec.default_fields)
}

function toggleField(key: string, checked?: boolean) {
  if (!props.editable || !activeEntry.value) return
  const fields = [...activeEntry.value.fields]
  const idx = fields.indexOf(key)
  const want = checked ?? idx < 0
  if (want && idx < 0) fields.push(key)
  else if (!want && idx >= 0) fields.splice(idx, 1)
  activeEntry.value = { ...activeEntry.value, fields }
}

function reorderField(key: string, targetIdx: number) {
  if (!props.editable || !activeEntry.value) return
  const fields = [...activeEntry.value.fields]
  const fromIdx = fields.indexOf(key)
  if (fromIdx < 0 || targetIdx < 0 || targetIdx >= fields.length || fromIdx === targetIdx) return
  const [item] = fields.splice(fromIdx, 1)
  if (!item) return
  fields.splice(targetIdx, 0, item)
  activeEntry.value = { ...activeEntry.value, fields }
}

function moveField(key: string, delta: -1 | 1) {
  const idx = activeEntry.value?.fields.indexOf(key) ?? -1
  if (idx >= 0) reorderField(key, idx + delta)
}

const draggingFieldKey = ref<string | null>(null)
const dragOverFieldKey = ref<string | null>(null)

function onFieldDragStart(key: string, event: DragEvent) {
  if (!props.editable || busy.value || selectedFieldObjects.value.length < 2) {
    event.preventDefault()
    return
  }
  draggingFieldKey.value = key
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', key)
  }
}

function onFieldDragOver(targetKey: string, event: DragEvent) {
  if (!props.editable || busy.value || !draggingFieldKey.value) return
  event.preventDefault()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
  dragOverFieldKey.value = targetKey
}

function onFieldDrop(targetKey: string) {
  const sourceKey = draggingFieldKey.value
  draggingFieldKey.value = null
  dragOverFieldKey.value = null
  if (!sourceKey || sourceKey === targetKey || !activeEntry.value) return
  const targetIdx = activeEntry.value.fields.indexOf(targetKey)
  if (targetIdx >= 0) reorderField(sourceKey, targetIdx)
}

function onFieldDragEnd() {
  draggingFieldKey.value = null
  dragOverFieldKey.value = null
}

const selectedFieldObjects = computed(() => {
  if (!activeEntry.value) return []
  return activeEntry.value.fields
    .map((key) => fieldByKey.value[key])
    .filter((item): item is BiancaEmailFieldOption => Boolean(item))
})

const unselectedFieldObjects = computed(() => {
  const selected = new Set(activeEntry.value?.fields ?? [])
  return fieldCatalog.value.filter((item) => !selected.has(item.key))
})

function activeFieldLabel(): string {
  if (activeField.value === 'subject') return 'Subject Line'
  if (activeField.value === 'heading') return 'Email Header Title'
  return 'Notification Message'
}

function insertTag(tag: string) {
  if (!props.editable || !activeEntry.value) return
  const target = activeField.value
  const el = target === 'subject'
    ? subjectInputRef.value?.inputRef
    : target === 'heading'
      ? headingInputRef.value?.inputRef
      : bodyTextareaRef.value?.textareaRef

  const current = activeEntry.value[target] ?? ''
  if (el && typeof el.selectionStart === 'number' && typeof el.selectionEnd === 'number') {
    const start = el.selectionStart
    const end = el.selectionEnd
    const before = current.slice(0, start)
    const after = current.slice(end)
    const needLead = before.length > 0 && !/[\s([\-–—]$/.test(before) ? ' ' : ''
    const needTrail = after.length > 0 && !/^[\s.,;:!?)-\]]/.test(after) ? ' ' : ''
    const inserted = `${needLead}${tag}${needTrail}`
    const nextVal = `${before}${inserted}${after}`
    activeEntry.value = { ...activeEntry.value, [target]: nextVal }
    const cursor = start + inserted.length
    nextTick(() => {
      el.focus()
      el.setSelectionRange(cursor, cursor)
    })
    return
  }
  const spacer = current && !current.endsWith(' ') && !current.endsWith('\n') ? ' ' : ''
  activeEntry.value = { ...activeEntry.value, [target]: `${current}${spacer}${tag}` }
}

function resetSelectedTemplate() {
  if (!props.editable || !activeSpec.value) return
  draft.value[activeSpec.value.key] = {
    subject: activeSpec.value.default_subject,
    heading: activeSpec.value.default_heading,
    body: activeSpec.value.default_body,
    fields: [...activeSpec.value.default_fields],
  }
}

function applyFieldsToAll() {
  if (!props.editable || !activeEntry.value) return
  const fields = [...activeEntry.value.fields]
  const next: Record<string, BiancaEmailTemplateEntry> = {}
  for (const [key, entry] of Object.entries(draft.value)) {
    next[key] = { ...entry, fields: [...fields] }
  }
  draft.value = next
  toast.add({
    title: 'Summary table rows applied across all templates',
    description: `${fields.length} table row${fields.length === 1 ? '' : 's'} copied across all ${catalog.value.length} ${props.moduleName} email templates. Click Save Configuration to confirm.`,
    color: 'neutral',
    icon: 'i-lucide-copy-check',
  })
}

let previewTimer: ReturnType<typeof setTimeout> | undefined
let previewReqId = 0

async function refreshPreview() {
  if (!activeEntry.value || !selectedKey.value) return
  const reqId = ++previewReqId
  previewBusy.value = true
  previewError.value = null
  try {
    const res = await props.api.preview({
      key: selectedKey.value,
      subject: activeEntry.value.subject,
      heading: activeEntry.value.heading,
      body: activeEntry.value.body,
      fields: activeEntry.value.fields,
      show_actions: showActionButtons.value,
    })
    if (reqId !== previewReqId) return
    previewSubject.value = res.subject
    previewHtml.value = res.html
  } catch (err) {
    if (reqId !== previewReqId) return
    previewError.value = apiErrorMessage(err)
  } finally {
    if (reqId === previewReqId) previewBusy.value = false
  }
}

watch(
  [
    selectedKey,
    showActionButtons,
    () => activeEntry.value?.subject,
    () => activeEntry.value?.heading,
    () => activeEntry.value?.body,
    () => activeEntry.value?.fields.join(','),
  ],
  () => {
    clearTimeout(previewTimer)
    previewTimer = setTimeout(refreshPreview, 150)
  },
  { immediate: true },
)
onBeforeUnmount(() => clearTimeout(previewTimer))

async function save() {
  if (!props.editable || busy.value) return
  busy.value = true
  saveError.value = null
  try {
    const saved = await props.api.save(draft.value)
    data.value = saved
    draft.value = structuredClone(toRaw(saved.templates))
    toast.add({
      title: 'Email configuration saved',
      description: props.savedNotice || `Updated ${props.moduleName} notification wording and summary attributes are now active.`,
      color: 'success',
      icon: 'i-lucide-circle-check',
    })
  } catch (err) {
    saveError.value = apiErrorMessage(err)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div>
    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Could not load email templates"
      :description="apiErrorMessage(error)"
    >
      <template #actions>
        <UButton
          color="neutral"
          variant="outline"
          label="Try again"
          @click="refresh()"
        />
      </template>
    </UAlert>

    <SkeletonCard
      v-else-if="status === 'pending' && !data"
      fields
      :lines="10"
    />

    <div
      v-else
      class="space-y-5"
    >
      <UAlert
        v-if="!editable && showReadOnlyAlert"
        color="neutral"
        variant="subtle"
        icon="i-lucide-lock"
        title="Read-only access"
        :description="readOnlyDescription"
      />

      <UAlert
        v-if="saveError"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        title="Unable to save email configuration"
        :description="saveError"
      />

      <!-- Top Bar: Step 1 - Pick which email notification to edit + Save action -->
      <UCard>
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-default pb-3">
          <div
            class="flex flex-wrap items-center gap-1.5"
            role="tablist"
            aria-label="Email categories"
          >
            <button
              v-for="cat in categories"
              :key="cat"
              type="button"
              role="tab"
              :aria-selected="selectedCategory === cat"
              class="rounded-md px-3 py-1.5 text-xs font-semibold transition"
              :class="selectedCategory === cat
                ? 'bg-primary text-inverted shadow-2xs'
                : 'bg-elevated/60 text-muted hover:bg-elevated hover:text-highlighted'"
              @click="pickCategory(cat)"
            >
              {{ cat }}
            </button>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <span
              v-if="!templatesOverride && data?.updated_at"
              class="text-xs text-muted"
            >
              Last updated {{ formatDateTime(data.updated_at) }}
              <template v-if="data.updated_by">by {{ data.updated_by }}</template>
            </span>
            <UButton
              type="button"
              color="neutral"
              variant="outline"
              size="sm"
              :icon="showSidePreview ? 'i-lucide-panel-right-close' : 'i-lucide-panel-right-open'"
              :label="showSidePreview ? 'Hide side preview' : 'Show side preview'"
              class="hidden xl:inline-flex"
              @click="showSidePreview = !showSidePreview"
            />
            <UButton
              type="button"
              color="neutral"
              variant="outline"
              size="sm"
              icon="i-lucide-eye"
              label="Preview Email"
              :class="showSidePreview ? 'xl:hidden' : ''"
              @click="previewDrawerOpen = true"
            />
            <UButton
              v-if="editable"
              type="button"
              color="primary"
              size="sm"
              icon="i-lucide-save"
              label="Save Configuration"
              :loading="busy"
              :disabled="!dirty"
              @click="save"
            />
          </div>
        </div>

        <div class="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <button
            v-for="spec in categoryTemplates"
            :key="spec.key"
            type="button"
            class="flex flex-col items-start justify-between rounded-lg border px-3.5 py-2.5 text-left transition"
            :class="selectedKey === spec.key
              ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
              : 'border-default bg-default hover:bg-elevated/40'"
            @click="pickTemplate(spec)"
          >
            <div class="flex w-full items-center justify-between gap-2">
              <span
                class="text-xs font-semibold"
                :class="selectedKey === spec.key ? 'text-primary' : 'text-highlighted'"
              >
                {{ spec.label }}
              </span>
              <div class="flex shrink-0 items-center gap-1">
                <UBadge
                  v-if="spec.has_email_actions"
                  label="Direct Email Action"
                  color="success"
                  variant="subtle"
                  size="xs"
                />
                <UBadge
                  v-if="isTemplateCustom(spec)"
                  label="Customized"
                  color="warning"
                  variant="subtle"
                  size="xs"
                />
              </div>
            </div>
            <p class="mt-1 line-clamp-2 text-[11px] leading-relaxed text-muted">
              {{ spec.description }}
            </p>
          </button>
        </div>
      </UCard>

      <!-- Side-by-Side Editor (Left) & Live Email Preview (Right, collapsible on xl) -->
      <div
        v-if="activeSpec && activeEntry"
        class="grid min-w-0 items-start gap-6"
        :class="showSidePreview ? 'xl:grid-cols-[minmax(0,1fr)_minmax(24rem,32rem)]' : ''"
      >
        <div class="min-w-0 space-y-5">
          <!-- Card 1: Email Text & Placeholders -->
          <UCard>
            <template #header>
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div class="flex flex-wrap items-center gap-2">
                    <UBadge
                      label="1 · Email Text"
                      color="primary"
                      variant="subtle"
                      size="xs"
                    />
                    <h2 class="text-base font-semibold text-highlighted">
                      {{ activeSpec.label }}
                    </h2>
                  </div>
                  <p class="mt-1 text-xs text-muted">
                    {{ activeSpec.description }}
                  </p>
                </div>
                <UButton
                  v-if="editable && isTemplateCustom(activeSpec)"
                  type="button"
                  color="neutral"
                  variant="outline"
                  size="xs"
                  icon="i-lucide-rotate-ccw"
                  label="Restore Default Template"
                  :disabled="busy"
                  @click="resetSelectedTemplate"
                />
              </div>
            </template>

            <div class="@container space-y-4">
              <UFormField
                label="Subject Line"
                hint="Shown as the email subject in the recipient's inbox."
                required
              >
                <UInput
                  ref="subjectInputRef"
                  v-model="activeEntry.subject"
                  :maxlength="200"
                  :disabled="!editable || busy"
                  class="w-full"
                  @focus="activeField = 'subject'"
                />
              </UFormField>

              <UFormField
                label="Email Header Title"
                hint="Main title banner shown at the top of the email."
                required
              >
                <UInput
                  ref="headingInputRef"
                  v-model="activeEntry.heading"
                  :maxlength="200"
                  :disabled="!editable || busy"
                  class="w-full"
                  @focus="activeField = 'heading'"
                />
              </UFormField>

              <UFormField
                label="Notification Message"
                hint="Body paragraph above the info table. Press Enter to start a new paragraph."
                required
              >
                <UTextarea
                  ref="bodyTextareaRef"
                  v-model="activeEntry.body"
                  :rows="4"
                  :maxlength="4000"
                  :disabled="!editable || busy"
                  class="w-full"
                  @focus="activeField = 'body'"
                />
              </UFormField>

              <div class="rounded-lg border border-default bg-elevated/30 p-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <p class="text-xs font-medium text-highlighted">
                    Insert <code class="rounded bg-elevated px-1 py-0.5 font-mono text-[11px] text-primary">[Tag]</code> into {{ activeFieldLabel() }}
                  </p>
                  <span class="text-[11px] text-muted">
                    Auto-fills inside your sentence
                  </span>
                </div>
                <p class="mt-0.5 text-[11px] text-muted">
                  {{ editable ? 'Click inside any field above, then click a tag to type it at your cursor (e.g. [Group] becomes Enterprise Risk).' : 'Read-only preview. Start a draft version to insert tags into the text above.' }}
                </p>
                <div class="mt-2.5 flex flex-wrap gap-1.5">
                  <UTooltip
                    v-for="v in activeSpec.variables"
                    :key="v.key"
                    :text="`Inserts ${v.token} → e.g. &quot;${v.sample}&quot;`"
                  >
                    <UButton
                      type="button"
                      color="neutral"
                      variant="outline"
                      size="xs"
                      :aria-label="v.label"
                      :disabled="!editable || busy"
                      @click="insertTag(v.token)"
                    >
                      <span class="font-mono text-[11px]">[{{ v.label }}]</span>
                    </UButton>
                  </UTooltip>
                </div>
              </div>
            </div>
          </UCard>

          <!-- Card 2: Structured Info Table Below Message -->
          <UCard>
            <template #header>
              <div class="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div class="flex flex-wrap items-center gap-2">
                    <UBadge
                      label="2 · Info Table"
                      color="neutral"
                      variant="subtle"
                      size="xs"
                    />
                    <h3 class="text-sm font-semibold text-highlighted">
                      Summary Table Rows
                    </h3>
                  </div>
                  <p class="mt-1 text-xs text-muted">
                    Choose which rows appear in the white info box below your message. Separate from the text above — you don't need to repeat items already written in your paragraph.
                  </p>
                </div>
                <UButton
                  v-if="editable"
                  type="button"
                  color="neutral"
                  variant="outline"
                  size="xs"
                  icon="i-lucide-copy-check"
                  label="Apply Rows to All Templates"
                  :disabled="busy"
                  @click="applyFieldsToAll"
                />
              </div>
            </template>

            <div class="@container space-y-4">
              <div>
                <div class="mb-2 flex items-center justify-between gap-2">
                  <p class="text-xs font-semibold text-highlighted">
                    Shown in email table ({{ selectedFieldObjects.length }})
                  </p>
                  <span
                    v-if="selectedFieldObjects.length > 1"
                    class="text-[11px] text-muted"
                  >
                    {{ editable ? 'Drag rows or use arrows to reorder' : 'Top to bottom order' }}
                  </span>
                </div>

                <div
                  v-if="selectedFieldObjects.length === 0"
                  class="rounded-lg border border-dashed border-default bg-elevated/20 px-3 py-4 text-center text-xs text-muted"
                >
                  No summary table will be shown below the message. Check a row below if you want to include one.
                </div>

                <div
                  v-else
                  class="divide-y divide-default overflow-hidden rounded-lg border border-default bg-default"
                >
                  <div
                    v-for="(item, idx) in selectedFieldObjects"
                    :key="item.key"
                    class="flex items-center justify-between gap-2.5 px-3 py-2 text-xs transition"
                    :class="[
                      editable && selectedFieldObjects.length > 1 ? 'cursor-grab select-none active:cursor-grabbing' : '',
                      draggingFieldKey === item.key ? 'bg-elevated/50 opacity-45' : '',
                      dragOverFieldKey === item.key && draggingFieldKey !== item.key ? 'bg-primary/5 ring-1 ring-inset ring-primary/50' : '',
                    ]"
                    :draggable="editable && !busy && selectedFieldObjects.length > 1"
                    @dragstart="onFieldDragStart(item.key, $event)"
                    @dragover="onFieldDragOver(item.key, $event)"
                    @drop.prevent="onFieldDrop(item.key)"
                    @dragend="onFieldDragEnd"
                  >
                    <UIcon
                      v-if="editable && selectedFieldObjects.length > 1"
                      name="i-lucide-grip-vertical"
                      class="size-3.5 shrink-0 text-muted"
                      aria-hidden="true"
                    />
                    <label class="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                      <UCheckbox
                        :model-value="true"
                        :disabled="!editable || busy"
                        :aria-label="`Show ${item.label}`"
                        @update:model-value="toggleField(item.key, Boolean($event))"
                      />
                      <span class="w-4 shrink-0 text-right font-mono text-[11px] text-muted">
                        {{ idx + 1 }}.
                      </span>
                      <span class="min-w-0 flex-1 truncate font-medium text-highlighted">
                        {{ item.label }}
                      </span>
                      <span class="hidden max-w-[14rem] shrink-0 truncate text-[11px] text-muted sm:inline">
                        {{ item.sample }}
                      </span>
                    </label>

                    <div
                      v-if="editable && selectedFieldObjects.length > 1"
                      class="flex shrink-0 items-center gap-0.5"
                    >
                      <button
                        type="button"
                        class="rounded p-1 text-muted hover:bg-elevated hover:text-highlighted disabled:opacity-30"
                        :aria-label="`Move ${item.label} up`"
                        :disabled="busy || idx === 0"
                        @click="moveField(item.key, -1)"
                      >
                        <UIcon
                          name="i-lucide-chevron-up"
                          class="size-3.5"
                        />
                      </button>
                      <button
                        type="button"
                        class="rounded p-1 text-muted hover:bg-elevated hover:text-highlighted disabled:opacity-30"
                        :aria-label="`Move ${item.label} down`"
                        :disabled="busy || idx === selectedFieldObjects.length - 1"
                        @click="moveField(item.key, 1)"
                      >
                        <UIcon
                          name="i-lucide-chevron-down"
                          class="size-3.5"
                        />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div v-if="unselectedFieldObjects.length > 0">
                <p class="mb-2 text-xs font-medium text-muted">
                  Not shown ({{ unselectedFieldObjects.length }} optional {{ unselectedFieldObjects.length === 1 ? 'row' : 'rows' }})
                </p>
                <div class="grid gap-2 @md:grid-cols-2">
                  <label
                    v-for="field in unselectedFieldObjects"
                    :key="field.key"
                    class="flex cursor-pointer items-center justify-between gap-2 rounded-md border border-default bg-elevated/20 px-3 py-2 text-xs text-muted transition hover:bg-elevated/40"
                  >
                    <span class="flex min-w-0 items-center gap-2">
                      <UCheckbox
                        :model-value="false"
                        :disabled="!editable || busy"
                        :aria-label="`Show ${field.label}`"
                        @update:model-value="toggleField(field.key, Boolean($event))"
                      />
                      <span class="truncate">{{ field.label }}</span>
                    </span>
                    <span class="shrink-0 truncate text-[11px]">
                      {{ field.sample }}
                    </span>
                  </label>
                </div>
              </div>
            </div>
          </UCard>
        </div>

        <!-- Sticky Right Column: Live Email Preview -->
        <UCard
          v-if="showSidePreview"
          class="xl:sticky xl:top-4"
          :ui="{ body: 'p-0 sm:p-0' }"
        >
          <template #header>
            <div class="space-y-2">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  <UIcon
                    name="i-lucide-mail"
                    class="size-4 text-primary"
                  />
                  <h3 class="text-sm font-semibold text-highlighted">
                    Notification Preview
                  </h3>
                </div>
                <div class="flex items-center gap-1.5">
                  <UBadge
                    v-if="previewBusy"
                    label="Refreshing..."
                    color="neutral"
                    variant="subtle"
                    size="xs"
                  />
                  <UButton
                    type="button"
                    color="neutral"
                    variant="ghost"
                    size="xs"
                    icon="i-lucide-maximize-2"
                    label="Full view"
                    aria-label="Open full-width email preview"
                    @click="previewDrawerOpen = true"
                  />
                </div>
              </div>

              <div class="rounded-md border border-default bg-elevated/40 px-3 py-2 text-xs">
                <span class="text-muted">Subject: </span>
                <span class="font-semibold text-highlighted">{{ previewSubject || '—' }}</span>
              </div>

              <div
                v-if="activeSpec.has_email_actions"
                class="flex flex-wrap items-center justify-between gap-2 rounded-md border border-success/30 bg-success/5 px-3 py-2 text-xs"
              >
                <span class="flex items-center gap-1.5 font-medium text-success">
                  <UIcon
                    name="i-lucide-mouse-pointer-click"
                    class="size-3.5 shrink-0"
                  />
                  {{ actionControlsText }}
                </span>
                <USwitch
                  v-model="showActionButtons"
                  size="xs"
                  aria-label="Preview direct email decision controls"
                />
              </div>
            </div>
          </template>

          <UAlert
            v-if="previewError"
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            class="m-4"
            title="Preview failed"
            :description="previewError"
          />
          <iframe
            v-else
            :srcdoc="previewHtml"
            title="Live email template preview"
            sandbox=""
            class="h-[38rem] w-full border-0 bg-[#f3f4f6]"
          />
        </UCard>
      </div>

      <!-- Full-width Slideover Preview (ideal on laptop screens or when side preview is hidden) -->
      <USlideover
        v-model:open="previewDrawerOpen"
        title="Email Preview"
        :description="activeSpec ? activeSpec.label : undefined"
        :ui="{ content: 'sm:max-w-2xl', body: 'p-0 flex flex-col' }"
      >
        <template #body>
          <div
            v-if="previewDrawerOpen && activeSpec"
            class="flex min-h-0 flex-1 flex-col"
          >
            <div class="space-y-2 border-b border-default px-4 py-3">
              <div class="rounded-md border border-default bg-elevated/40 px-3 py-2 text-xs">
                <span class="text-muted">Subject: </span>
                <span class="font-semibold text-highlighted">{{ previewSubject || '—' }}</span>
              </div>
              <div
                v-if="activeSpec.has_email_actions"
                class="flex flex-wrap items-center justify-between gap-2 rounded-md border border-success/30 bg-success/5 px-3 py-2 text-xs"
              >
                <span class="flex items-center gap-1.5 font-medium text-success">
                  <UIcon
                    name="i-lucide-mouse-pointer-click"
                    class="size-3.5 shrink-0"
                  />
                  {{ actionControlsText }}
                </span>
                <USwitch
                  v-model="showActionButtons"
                  size="xs"
                  aria-label="Preview direct email decision controls"
                />
              </div>
            </div>
            <UAlert
              v-if="previewError"
              color="error"
              variant="subtle"
              icon="i-lucide-circle-alert"
              class="m-4"
              title="Preview failed"
              :description="previewError"
            />
            <iframe
              v-else
              :srcdoc="previewHtml"
              title="Full-width email template preview"
              sandbox=""
              class="min-h-[36rem] w-full flex-1 border-0 bg-[#f3f4f6]"
            />
          </div>
        </template>
      </USlideover>
    </div>
  </div>
</template>
