/** The BCM board's actions on one RA in approval (`ra.manage` / `ra_branch.manage`): send a
 * reminder now, reassign the waiting step, approve on behalf. Shared by the BCM board tab and the
 * BCM Control Center's Overview, so both ask and report the same way, as SCCA's
 * `useSccaBoardActions`. `done` runs after a change. */
import type { RaAssessment, RaSignoffWaiting } from '~/composables/useRa'
import RaChangeSignerModal, { type RaWaitingStep } from '~/components/ra/RaChangeSignerModal.vue'
import RaOnBehalfModal from '~/components/ra/RaOnBehalfModal.vue'

export function useRaBoardActions(done: () => Promise<unknown> | unknown) {
  const ra = useRaModule()
  const toast = useToast()
  const confirm = useConfirm()
  const changeSignerDialog = useOverlay().create(RaChangeSignerModal)
  const onBehalfDialog = useOverlay().create(RaOnBehalfModal)

  /** The step's short name ("LIC"), as the rows carry it from their own version. */
  function stepLabel(role: string | null, short?: string | null) {
    return role ? (short || raStepShort(role, ra.value.signoffRoles)) : '—'
  }

  function waitingStep(row: RaSignoffWaiting): RaWaitingStep {
    return {
      id: row.id,
      kind: ra.value.kind,
      ref: row.ref_no ?? `#${row.id}`,
      location: row.location.name,
      step: stepLabel(row.step, row.step_short),
      signer: row.signer?.name ?? null,
      working_days_waiting: row.working_days_waiting,
      team: row.step_team ?? null,
      assessorId: row.assessor_id ?? null,
      licomId: row.licom_id ?? null,
    }
  }

  /** Email the signer now, as SCCA's "Send a reminder now". It counts as a reminder. */
  async function nudge(row: RaSignoffWaiting) {
    const ok = await confirm({
      title: `Remind ${row.signer?.name ?? 'the signer'} now?`,
      description: `They get an email asking them to sign off ${row.ref_no ?? row.location.name} (${stepLabel(row.step, row.step_short)}). It counts as a reminder.`,
      confirmLabel: 'Send reminder',
    })
    if (!ok) return
    try {
      const result = await $fetch<{ sent: boolean, assessment: RaAssessment }>(`/api/ra/assessments/${row.id}/nudge`, { method: 'POST' })
      toast.add(result.sent
        ? { title: 'Reminder sent', color: 'success', icon: 'i-lucide-mail-check' }
        : { title: 'The reminder email could not be sent', description: 'See Audit log > Email outbox.', color: 'warning', icon: 'i-lucide-mail-x' })
      await done()
    } catch (failure) {
      toast.add({ title: apiErrorMessage(failure), color: 'error', icon: 'i-lucide-circle-alert' })
    }
  }

  async function changeSigner(row: RaSignoffWaiting) {
    if (await changeSignerDialog.open({ step: waitingStep(row) }).result) await done()
  }

  async function onBehalf(row: RaSignoffWaiting) {
    if (await onBehalfDialog.open({ step: waitingStep(row) }).result) await done()
  }

  return { nudge, changeSigner, onBehalf, stepLabel }
}
