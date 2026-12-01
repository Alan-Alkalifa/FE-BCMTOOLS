import type { BcpPlan, BcpTemplateSection } from '~/composables/useBcp'

/**
 * One template ver.23 tab of a BCP (Rencana 5): a local draft made from the plan, reset after each
 * save (a new revision), the record's Unsaved changes flag, and Save through the top bar's form.
 */
export function useBcpSection<T extends object>(
  plan: () => BcpPlan,
  section: BcpTemplateSection,
  from: (plan: BcpPlan) => T,
  saved: { title: string, emit: (plan: BcpPlan) => void },
) {
  const clone = (value: T): T => JSON.parse(JSON.stringify(value)) as T
  const draft = ref(clone(from(plan()))) as Ref<T>
  watch(() => plan().revision, () => {
    draft.value = clone(from(plan()))
  })
  const changed = computed(() => JSON.stringify(draft.value) !== JSON.stringify(from(plan())))
  const dirty = inject(bcpDirtyKey, ref(false))
  const saving = inject(bcpSavingKey, ref(false))
  watch(changed, (value) => {
    dirty.value = value
  }, { immediate: true })
  const error = ref<string | null>(null)
  const toast = useToast()

  async function submit(body: (draft: T) => Record<string, unknown> = (value) => ({ ...value }) as Record<string, unknown>) {
    const current = plan()
    if (!current.permissions.can_edit) return
    error.value = null
    saving.value = true
    try {
      const result = await bcpApi.saveSection(current.id, section, { ...body(draft.value), revision: current.revision })
      saved.emit(result)
      toast.add({ title: saved.title, color: 'success', icon: 'i-lucide-circle-check' })
    } catch (failure) {
      error.value = configErrorText(failure)
    } finally {
      saving.value = false
    }
  }
  return { draft, error, submit }
}
