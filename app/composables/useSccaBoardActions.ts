/** The BCM board's actions on one SCCA in approval (`scca.approval.manage`): send a reminder
 * now, reassign the waiting step, approve on behalf. Shared by the BCM board tab and the BCM
 * Control Center's Overview, so both ask and report the same way. `done` runs after a change. */
import type { SccaBottleneckRow } from '~/composables/useSccaWorkflow'
import SccaOnBehalfDialog from '~/components/scca/SccaOnBehalfDialog.vue'
import SccaReassignDialog from '~/components/scca/SccaReassignDialog.vue'

export function useSccaBoardActions(done: () => Promise<unknown> | unknown) {
  const toast = useToast()
  const confirm = useConfirm()
  const reassignDialog = useOverlay().create(SccaReassignDialog)
  const onBehalfDialog = useOverlay().create(SccaOnBehalfDialog)

  async function nudge(row: SccaBottleneckRow) {
    const ok = await confirm({
      title: `Remind ${row.approver ?? 'the approver'} now?`,
      description: `They get an email asking them to review ${row.ref_no} (${signoffRoleLabel(row.step, true)}). It counts as a reminder.`,
      confirmLabel: 'Send reminder',
    })
    if (!ok) return
    try {
      const result = await sccaApi.nudge(row.id)
      toast.add(result.email_sent
        ? { title: 'Reminder sent', color: 'success', icon: 'i-lucide-mail-check' }
        : { title: 'The reminder email could not be sent', description: 'See Audit log > Email outbox.', color: 'warning', icon: 'i-lucide-mail-x' })
      await done()
    } catch (failure) {
      const message = (failure as { data?: { message?: string } }).data?.message
      toast.add({ title: message ?? apiErrorMessage(failure), color: 'error', icon: 'i-lucide-circle-alert' })
    }
  }

  async function reassign(row: SccaBottleneckRow) {
    if (await reassignDialog.open({ row }).result) await done()
  }

  async function onBehalf(row: SccaBottleneckRow) {
    if (await onBehalfDialog.open({ row }).result) await done()
  }

  return { nudge, reassign, onBehalf }
}
