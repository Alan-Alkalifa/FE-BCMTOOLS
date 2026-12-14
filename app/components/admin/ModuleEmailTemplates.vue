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
}>(), {
  actionControlsText: 'Includes Direct Email Decision Controls',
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
const busy = ref(false)
const saveError = ref<string | null>(null)
const previewSubject = ref('')
const previewHtml = ref('')
const previewBusy = ref(false)
const previewError = ref<string | null>(null)

const subjectInputRef = ref<{ inputRef?: HTMLInputElement | null } | null>(null)
const headingInputRef = ref<{ inputRef?: HTMLInputElement | null } | null>(null)
const bodyTextareaRef = ref<{ textareaRef?: HTMLTextAreaElement | null } | null>(null)

watch(data, (value) => {
  if (!value) return
  draft.value = structuredClone(toRaw(value.templates))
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
  if (!data.value) return false
  return JSON.stringify(draft.value) !== JSON.stringify(data.value.templates)
})

function isTemplateCustom(spec: BiancaEmailTemplateSpec): boolean {
  const entry = draft.value[spec.key]
  if (!entry) return false
  return entry.subject !== spec.default_subject
    || (entry.heading || spec.default_heading) !== spec.default_heading
    || entry.body !== spec.default_body
    || JSON.stringify(entry.fields) !== JSON.stringify(spec.default_fields)
}

function isFieldEnabled(key: string): boolean {
  return Boolean(activeEntry.value?.fields.includes(key))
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

function moveField(key: string, delta: -1 | 1) {
  if (!props.editable || !activeEntry.value) return
  const fields = [...activeEntry.value.fields]
  const idx = fields.indexOf(key)
  const next = idx + delta
  if (idx < 0 || next < 0 || next >= fields.length) return
  const [item] = fields.splice(idx, 1)
  if (item) fields.splice(next, 0, item)
  activeEntry.value = { ...activeEntry.value, fields }
}

const selectedFieldObjects = computed(() => {
  if (!activeEntry.value) return []
  return activeEntry.value.fields
    .map((key) => fieldByKey.value[key])
    .filter((item): item is BiancaEmailFieldOption => Boolean(item))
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
    title: 'Summary attributes applied across all templates',
    description: `${fields.length} attribute${fields.length === 1 ? '' : 's'} synchronized across all ${catalog.value.length} ${props.moduleName} notification templates. Click Save Configuration to confirm.`,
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
      description: `Updated ${props.moduleName} notification wording and summary attributes are now active.`,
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
        v-if="!editable"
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
              v-if="data?.updated_at"
              class="text-xs text-muted"
            >
              Last updated {{ formatDateTime(data.updated_at) }}
              <template v-if="data.updated_by">by {{ data.updated_by }}</template>
            </span>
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

      <!-- Side-by-Side Editor (Left) & Live Email Preview (Right) -->
      <div
        v-if="activeSpec && activeEntry"
        class="grid min-w-0 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(26rem,34rem)]"
      >
        <div class="min-w-0 space-y-5">
          <!-- Card 1: Wording -->
          <UCard>
            <template #header>
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 class="text-base font-semibold text-highlighted">
                    {{ activeSpec.label }}
                  </h2>
                  <p class="mt-0.5 text-xs text-muted">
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

            <div class="space-y-4">
              <UFormField
                label="Subject Line"
                hint="Displayed as the email subject in the recipient's inbox."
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
                hint="Primary heading displayed at the top of the notification body."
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
                hint="Compose the formal notification body. Each line break renders as a separate paragraph."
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
                <p class="text-xs font-medium text-default">
                  Insert dynamic data into <span class="font-semibold text-highlighted">{{ activeFieldLabel() }}</span>:
                </p>
                <div class="mt-2 flex flex-wrap gap-1.5">
                  <UTooltip
                    v-for="v in activeSpec.variables"
                    :key="v.key"
                    :text="`Example: ${v.sample}`"
                  >
                    <UButton
                      type="button"
                      color="neutral"
                      variant="outline"
                      size="xs"
                      icon="i-lucide-plus"
                      :label="v.label"
                      :disabled="!editable || busy"
                      @click="insertTag(v.token)"
                    />
                  </UTooltip>
                </div>
              </div>
            </div>
          </UCard>

          <!-- Card 2: Compact Checklist for Summary Information Table -->
          <UCard>
            <template #header>
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 class="text-sm font-semibold text-highlighted">
                    Summary Attributes
                  </h3>
                  <p class="mt-0.5 text-xs text-muted">
                    Select the {{ moduleFullName }} attributes to include in the structured summary table and configure their display sequence.
                  </p>
                </div>
                <UButton
                  v-if="editable"
                  type="button"
                  color="neutral"
                  variant="outline"
                  size="xs"
                  icon="i-lucide-copy-check"
                  label="Apply Selection to All Templates"
                  :disabled="busy"
                  @click="applyFieldsToAll"
                />
              </div>
            </template>

            <div class="space-y-4">
              <div class="grid gap-2 sm:grid-cols-2">
                <label
                  v-for="field in fieldCatalog"
                  :key="field.key"
                  class="flex cursor-pointer items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs transition"
                  :class="isFieldEnabled(field.key)
                    ? 'border-primary/40 bg-primary/5 font-medium text-highlighted'
                    : 'border-default bg-default text-muted hover:bg-elevated/40'"
                >
                  <span class="flex min-w-0 items-center gap-2">
                    <UCheckbox
                      :model-value="isFieldEnabled(field.key)"
                      :disabled="!editable || busy"
                      :aria-label="`Show ${field.label}`"
                      @update:model-value="toggleField(field.key, Boolean($event))"
                    />
                    <span class="truncate">{{ field.label }}</span>
                  </span>
                  <span class="shrink-0 truncate text-[11px] font-normal text-muted">
                    {{ field.sample }}
                  </span>
                </label>
              </div>

              <div
                v-if="selectedFieldObjects.length > 1"
                class="rounded-lg border border-default bg-elevated/30 p-3"
              >
                <p class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Attribute Display Sequence ({{ selectedFieldObjects.length }} selected)
                </p>
                <div class="mt-2 flex flex-wrap gap-1.5">
                  <div
                    v-for="(item, idx) in selectedFieldObjects"
                    :key="item.key"
                    class="inline-flex items-center gap-1 rounded-md border border-default bg-default px-2 py-1 text-xs text-default"
                  >
                    <span class="text-[11px] font-semibold text-muted">{{ idx + 1 }}.</span>
                    <span class="font-medium">{{ item.label }}</span>
                    <template v-if="editable">
                      <button
                        type="button"
                        class="ms-0.5 rounded p-0.5 text-muted hover:bg-elevated hover:text-highlighted disabled:opacity-30"
                        :aria-label="`Move ${item.label} earlier`"
                        :disabled="busy || idx === 0"
                        @click="moveField(item.key, -1)"
                      >
                        <UIcon
                          name="i-lucide-chevron-left"
                          class="size-3"
                        />
                      </button>
                      <button
                        type="button"
                        class="rounded p-0.5 text-muted hover:bg-elevated hover:text-highlighted disabled:opacity-30"
                        :aria-label="`Move ${item.label} later`"
                        :disabled="busy || idx === selectedFieldObjects.length - 1"
                        @click="moveField(item.key, 1)"
                      >
                        <UIcon
                          name="i-lucide-chevron-right"
                          class="size-3"
                        />
                      </button>
                    </template>
                  </div>
                </div>
              </div>
            </div>
          </UCard>
        </div>

        <!-- Sticky Right Column: Live Email Preview -->
        <UCard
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
                <UBadge
                  v-if="previewBusy"
                  label="Refreshing..."
                  color="neutral"
                  variant="subtle"
                  size="xs"
                />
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
    </div>
  </div>
</template>
