/**
 * Administration > BCP configuration > Reminders and escalation: the live rules of the automatic
 * BCP reminders (flask bcp run-reminders), as BIANCA's biancaSettingsApi.
 */
export interface BcpReminderSettings {
  reminders_enabled: boolean
  reminder_after_days: number
  reminder_every_days: number
  escalate_after_days: number
  escalate_to_supervisor: boolean
  extra_escalation_emails: string[]
  renewal_notice_days: number[]
  overdue_repeat_days: number
  window_start_hour: number
  window_end_hour: number
  updated_at?: string | null
  updated_by?: string | null
}

export interface BcpRunRemindersResult {
  reminded: number
  escalated: number
  renewal_notices: number
  overdue_notices: number
  skipped: string | null
}

export const bcpSettingsApi = {
  get: () => $fetch<BcpReminderSettings>('/api/bcp/settings'),
  save: (body: Omit<BcpReminderSettings, 'updated_at' | 'updated_by'>) =>
    $fetch<BcpReminderSettings>('/api/bcp/settings', { method: 'PUT', body }),
  runNow: () => $fetch<BcpRunRemindersResult>('/api/bcp/settings/run-reminders', { method: 'POST' }),
}
