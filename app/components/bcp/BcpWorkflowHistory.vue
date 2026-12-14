<script setup lang="ts">
import type { BcpEventRow, BcpPlan } from '~/composables/useBcp'

/** The Workflow History tab, as the production BCP: what happened to the BCP, newest first. */
const props = defineProps<{ plan: BcpPlan }>()

function section(code: string | undefined) {
  if (!code || code === 'summary') return 'Summary BIA'
  const condition = props.plan.conditions.find((item) => item.code === code)
  return condition ? bcpShortTitle(condition) : code
}
function step(code: string | undefined) {
  return bcpStepTitle(props.plan.steps, code, props.plan.signoffs.find((item) => item.code === code)?.title ?? code ?? '')
}
/** Reminders, escalations and review notices (BCP Monitoring and the automatic run). */
function notice(event: BcpEventRow) {
  const { kind, days_left: daysLeft } = event.detail
  if (kind === 'overdue') return 'Overdue review notice sent'
  if (kind === 'manual') return 'Review reminder sent'
  return `Review notice sent · due in ${daysLeft ?? '?'} days`
}
function activity(event: BcpEventRow) {
  switch (event.action) {
    case 'created': return 'Created'
    case 'saved': return `Saved ${section(event.detail.section)}`
    case 'attachment_added': return 'Supporting document uploaded'
    case 'attachment_removed': return 'Supporting document removed'
    case 'submitted': return 'Submitted for approval'
    case 'approved': return `Approved · ${event.detail.title ?? event.detail.step ?? ''}`.trim()
    case 'rejected': return `Returned for changes · ${event.detail.title ?? event.detail.step ?? ''}`.trim()
    case 'finalised': return 'Final approved'
    case 'reassigned': return `Reassigned · ${event.detail.title ?? event.detail.step ?? ''}`.trim()
    case 'approved_on_behalf': return `Approved on behalf · ${event.detail.title ?? event.detail.step ?? ''}`.trim()
    case 'comment_added': return `Review comment · ${event.detail.tab_label ?? section(event.detail.tab)}`.trim()
    case 'invalidated': return 'Invalid'
    case 'synced': return ((event.detail as { reasons?: string[] }).reasons ?? []).includes('newer_bia')
      ? `Synced from ${event.detail.to_bia ?? 'the BIA'}`
      : 'RTOs updated'
    case 'moved_version': return `Moved to configuration ${event.detail.to ?? ''}`.trim()
    case 'function_removed': return `Removed ${event.detail.name ?? 'a function'}`
    case 'template_filled': return 'Template tabs filled from the BIA and configuration'
    case 'image_added': return 'Image uploaded'
    case 'image_removed': return 'Image removed'
    case 'reminded': return `${event.detail.auto ? 'Automatic reminder' : 'Reminder'} sent · ${step(event.detail.step)}`
    case 'escalated': return `Escalated to BCM · ${step(event.detail.step)} (${event.detail.working_days ?? '?'} working days)`
    case 'renewal_notice': return notice(event)
    // Renewal (7 Dec 2026): on the final BCP it names the renewal, on the renewal the final one.
    case 'renewal_started': return event.detail.renewal ? `Renewal started · ${event.detail.renewal}` : `Renewal of ${event.detail.renews ?? 'the final BCP'} started`
    case 'renewal_discarded': return 'Renewal discarded'
    case 'superseded': return `Superseded by ${event.detail.by ?? 'its renewal'}`
    default: return event.action.replaceAll('_', ' ')
  }
}
function remarks(event: BcpEventRow) {
  return event.detail.filename ?? event.detail.reason ?? event.detail.note ?? event.detail.body ?? ''
}
</script>

<template>
  <UCard :ui="{ body: 'p-0 sm:p-0' }">
    <template #header>
      <h2 class="font-semibold text-highlighted">
        Workflow History
      </h2>
    </template>
    <div class="overflow-x-auto">
      <table class="w-full min-w-[40rem] text-sm">
        <caption class="sr-only">
          Workflow history of {{ plan.ref_no }}
        </caption>
        <thead class="bg-muted text-left text-xs uppercase text-muted">
          <tr>
            <th class="w-44 px-4 py-2">
              Date
            </th>
            <th class="w-56 px-3 py-2">
              Activity
            </th>
            <th class="w-48 px-3 py-2">
              By
            </th>
            <th class="px-4 py-2">
              Remarks
            </th>
          </tr>
        </thead>
        <tbody class="divide-y divide-default">
          <tr
            v-for="event in plan.events"
            :key="event.id"
          >
            <td class="px-4 py-2 align-top">
              {{ formatDateTime(event.at) || '—' }}
            </td>
            <td class="px-3 py-2 align-top">
              {{ activity(event) }}
            </td>
            <td class="px-3 py-2 align-top">
              {{ event.actor || 'System' }}
            </td>
            <td class="px-4 py-2 align-top whitespace-pre-line">
              {{ remarks(event) || '—' }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p
      v-if="!plan.events.length"
      class="py-6 text-center text-sm text-muted"
    >
      Nothing yet.
    </p>
  </UCard>
</template>
