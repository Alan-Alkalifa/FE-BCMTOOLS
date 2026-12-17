<script setup lang="ts">
import type { HazardLinkRow, HazardLinks, HazardLinkSource, HazardLinkValues } from '~/composables/useHazardLinks'

/**
 * Master hazard > Edit: what counts as one hazard, per source. A value belongs to one hazard at
 * most, so picking one that another hazard has moves it, and the dialog says so. BMKG's two
 * feeds, NASA FIRMS, WHO and OpenAQ always count as one hazard: they can be moved here, not
 * taken away.
 */
const props = defineProps<{ row: HazardLinkRow, links: HazardLinks }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ saved: [links: HazardLinks] }>()

const confirm = useConfirm()
const toast = useToast()

const form = reactive<HazardLinkValues>({ bnpb: [], gdacs: [], bmkg: [], firms: [], who: [], openaq: [] })
const failure = ref<string | null>(null)
const saving = ref(false)
watch(open, (value) => {
  if (!value) return
  failure.value = null
  for (const source of HAZARD_LINK_SOURCES) form[source] = [...props.row[source]]
}, { immediate: true })

const SINGLE = ['bmkg', 'firms', 'who', 'openaq'] as const
type Single = (typeof SINGLE)[number]
const SINGLE_LABELS: Record<Single, string> = { bmkg: 'BMKG', firms: 'NASA FIRMS', who: 'WHO', openaq: 'OpenAQ' }
/** A feed that always has a hazard stays ticked on the one that has it. */
const locked = (source: HazardLinkSource, value: string) => (SINGLE as readonly HazardLinkSource[]).includes(source) && props.row[source].includes(value)
function toggle(source: Single, value: string, on: boolean | 'indeterminate') {
  form[source] = on === true ? [...form[source], value] : form[source].filter((item) => item !== value)
}

const labelOf = (source: HazardLinkSource, value: string) =>
  props.links.options[source].find((item) => item.value === value)?.label ?? value
/** One line per picked value that another hazard has now. */
const moves = computed(() => HAZARD_LINK_SOURCES.flatMap((source) => form[source].flatMap((value) => {
  const owner = props.links.hazards.find((hazard) => hazard.code !== props.row.code && hazard[source].includes(value))
  return owner ? [`Moves "${labelOf(source, value)}" from ${owner.name} to this hazard.`] : []
})))
const changed = computed(() => HAZARD_LINK_SOURCES.some((source) =>
  [...form[source]].sort().join() !== [...props.row[source]].sort().join()))

async function save() {
  const ok = await confirm({
    title: `Save links for ${props.row.name}?`,
    description: `Records from these sources count as ${props.row.name} from now on, everywhere in BCM Tools.`,
    confirmLabel: 'Save links',
  })
  if (!ok) return
  failure.value = null
  saving.value = true
  try {
    const saved = await hazardLinksApi.save(props.row.code, {
      bnpb: [...form.bnpb], gdacs: [...form.gdacs], bmkg: [...form.bmkg], firms: [...form.firms], who: [...form.who], openaq: [...form.openaq],
    })
    emit('saved', saved)
    open.value = false
    toast.add({ title: `Links for ${props.row.name} saved`, color: 'success', icon: 'i-lucide-circle-check' })
  } catch (error) {
    const details = (error as { data?: { details?: Record<string, string> } }).data?.details
    failure.value = details ? Object.values(details).join(' ') : adminErrorText(error)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="row.name"
    description="What counts as this hazard, per source."
  >
    <template #body>
      <form
        id="hazard-links-form"
        class="space-y-4"
        @submit.prevent="save"
      >
        <UAlert
          v-if="failure"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          title="Couldn't save the links"
          :description="failure"
        />
        <UFormField label="BNPB records">
          <USelectMenu
            v-model="form.bnpb"
            value-key="value"
            multiple
            :items="links.options.bnpb"
            placeholder="Nothing"
            class="w-full"
            aria-label="BNPB records"
          />
        </UFormField>
        <UFormField label="GDACS">
          <USelectMenu
            v-model="form.gdacs"
            value-key="value"
            multiple
            :items="links.options.gdacs"
            placeholder="Nothing"
            class="w-full"
            aria-label="GDACS"
          />
        </UFormField>
        <fieldset
          v-for="source in SINGLE"
          :key="source"
          class="space-y-1"
        >
          <legend class="text-sm font-medium text-default">
            {{ SINGLE_LABELS[source] }}
          </legend>
          <div class="flex flex-wrap gap-x-5 gap-y-2">
            <UCheckbox
              v-for="option in links.options[source]"
              :key="option.value"
              :model-value="form[source].includes(option.value)"
              :label="option.label"
              :disabled="locked(source, option.value)"
              @update:model-value="(on: boolean | 'indeterminate') => toggle(source, option.value, on)"
            />
          </div>
        </fieldset>
        <ul
          v-if="moves.length"
          class="text-sm text-muted"
          aria-live="polite"
          data-testid="hazard-moves"
        >
          <li
            v-for="move in moves"
            :key="move"
          >
            {{ move }}
          </li>
        </ul>
      </form>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          color="neutral"
          variant="outline"
          label="Cancel"
          @click="open = false"
        />
        <UButton
          type="submit"
          form="hazard-links-form"
          label="Save"
          :loading="saving"
          :disabled="!changed"
        />
      </div>
    </template>
  </UModal>
</template>
