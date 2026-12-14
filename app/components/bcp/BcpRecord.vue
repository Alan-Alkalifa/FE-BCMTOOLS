<script setup lang="ts">
import type { BcpCommentRow, BcpPlan } from '~/composables/useBcp'

/**
 * One BCP, laid out as SCCA's record (SccaRecord.vue): status, Activity and the open tab's Save
 * in the top bar, one form per tab. The tabs follow D78: Summary BIA, Locations, Recovery
 * priority, one tab per active workaround condition of the BCP's configuration version, the other
 * template tabs (Crisis teams … Document), then Workflow History. Submit for approval sits after
 * Save; tab badges count what each tab misses before Submit.
 *
 * - `manage`: the Group's BCM coordinator or alternate, or a holder of `bcp.manage_all` (BCM
 *   Admin), edits a draft, guided by BcpWorkGuide (the order of work); anyone else reads it.
 * - `monitoring`: always read-only, as BIA Monitoring's record.
 */
const props = defineProps<{ section: BcpSection }>()

const { can, user } = useAuth()
const route = useRoute()
const router = useRouter()
const confirm = useConfirm()

const id = computed(() => Number(route.params.id))
const { data: plan, status, error, refresh } = useBcpPlan(id, { readOnly: props.section === 'monitoring' })
const displayPlan = computed(() => {
  const value = plan.value
  if (!value) return null
  if (props.section === 'manage') return value
  return {
    ...value,
    permissions: { ...value.permissions, can_edit: false },
    can_submit: false,
  }
})
const showSkeleton = useDelayedLoading(() => status.value === 'pending' && !plan.value)

const dirty = ref(false)
const saving = ref(false)
const formKey = ref(0)
provide(bcpDirtyKey, dirty)
provide(bcpSavingKey, saving)

const shortTitle = (title: string) => title.split(':')[0]?.trim() || title
/** The number of things a tab misses before Submit, or review comments count in Approval / revision. */
function tabBadge(code: string) {
  const missingCount = plan.value?.status === 'draft' ? plan.value.missing[code]?.length ?? 0 : 0
  if (missingCount) {
    return { label: String(missingCount), color: 'error' as const, variant: 'subtle' as const }
  }
  if (props.section === 'approval' || plan.value?.in_revision) {
    const commentCount = (plan.value?.comments ?? []).filter((row) => row.tab === code).length
    if (commentCount) {
      return { label: String(commentCount), color: 'info' as const, variant: 'subtle' as const }
    }
  }
  return undefined
}
// Template ver.23 tabs (Rencana 5, D78): before and after the conditions.
const TEMPLATE_BEFORE = [
  { label: 'Locations', value: 'locations', icon: 'i-lucide-building-2' },
  { label: 'Recovery priority', value: 'recovery', icon: 'i-lucide-list-ordered' },
] as const
const TEMPLATE_AFTER = [
  { label: 'Crisis teams', value: 'teams', icon: 'i-lucide-users' },
  { label: 'Staff', value: 'staff', icon: 'i-lucide-user-round' },
  { label: 'Contacts', value: 'contacts', icon: 'i-lucide-contact' },
  { label: 'Readiness', value: 'readiness', icon: 'i-lucide-clipboard-check' },
  { label: 'Document', value: 'document', icon: 'i-lucide-file-signature' },
] as const
const SAVE_LABELS: Record<string, string> = {
  summary: 'Save summary',
  locations: 'Save locations',
  recovery: 'Save recovery priority',
  teams: 'Save crisis teams',
  staff: 'Save staff',
  contacts: 'Save contacts',
  readiness: 'Save readiness',
  document: 'Save document',
}
const templateTab = (item: { label: string, value: string, icon: string }) => ({ ...item, slot: item.value, badge: tabBadge(item.value) })
const tabs = computed(() => [
  { label: 'Summary BIA', value: 'summary', icon: 'i-lucide-file-text', slot: 'summary', badge: tabBadge('summary') },
  ...TEMPLATE_BEFORE.map(templateTab),
  ...(plan.value?.conditions ?? []).map((condition) => ({
    label: shortTitle(condition.title),
    value: condition.code,
    icon: 'i-lucide-route',
    slot: 'condition',
    badge: tabBadge(condition.code),
  })),
  ...TEMPLATE_AFTER.map(templateTab),
  { label: 'Workflow History', value: 'history', icon: 'i-lucide-history', slot: 'history' },
])
const tab = computed(() => {
  const value = route.query.tab
  return typeof value === 'string' && tabs.value.some((item) => item.value === value) ? value : 'summary'
})
const conditionIndex = computed(() => (plan.value?.conditions ?? []).findIndex((c) => c.code === tab.value))
const condition = computed(() => plan.value?.conditions[conditionIndex.value] ?? null)
// "Kondisi 2: …" is condition 2 even when an earlier condition is inactive.
const conditionLabel = computed(() => {
  const number = condition.value ? /\d+/.exec(shortTitle(condition.value.title))?.[0] : undefined
  return `condition ${number ?? conditionIndex.value + 1}`
})
const saveLabel = computed(() => SAVE_LABELS[tab.value] ?? `Save ${conditionLabel.value}`)

// A draft made before the template tabs (D77): fill what is still empty, on request.
const filling = ref(false)
async function fillTemplate() {
  const value = plan.value
  if (!value) return
  filling.value = true
  try {
    onSaved(await bcpApi.fillTemplate(value.id, value.revision))
    toast.add({ title: 'Template tabs filled from the BIA and configuration', color: 'success', icon: 'i-lucide-wand-sparkles' })
  } catch (failure) {
    toast.add({ title: 'Couldn\'t fill the template tabs', description: bcpErrorText(failure), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    filling.value = false
  }
}
/** An image is saved at once; unsaved edits on the open tab stay. */
function onImages(saved: BcpPlan) {
  if (plan.value) plan.value = { ...plan.value, images: saved.images, missing: saved.missing, events: saved.events }
}

useHead(() => ({ title: `${plan.value?.name ?? 'BCP'} · BCM Tools` }))

async function confirmLeave() {
  return confirm({
    title: 'Discard unsaved changes?',
    description: 'Your unsaved edits on this tab will be lost.',
    confirmLabel: 'Discard changes',
    destructive: true,
  })
}
async function selectTab(next: string | number) {
  const value = String(next)
  if (value === tab.value) return
  if (dirty.value && !(await confirmLeave())) return
  dirty.value = false
  formKey.value += 1
  await router.replace({ query: { ...route.query, tab: value === 'summary' ? undefined : value } })
}
useUnsavedChanges(dirty, { confirm: confirmLeave })

const canSave = computed(() => props.section !== 'approval' && !!plan.value?.permissions.can_edit && tab.value !== 'history')
function onSaved(saved: BcpPlan) {
  plan.value = saved
  dirty.value = false
  formKey.value += 1
}
/** The attachment is saved at once; unsaved edits on the open tab stay. */
function onAttachment(saved: BcpPlan) {
  if (plan.value) plan.value = { ...plan.value, attachment: saved.attachment, events: saved.events }
}
function onComments(nextComments: BcpCommentRow[]) {
  if (plan.value) plan.value = { ...plan.value, comments: nextComments }
}

// --- Submit (D36, D46–D48) ---------------------------------------------------------------------
const toast = useToast()
const submitting = ref(false)
const missingItems = computed(() => {
  const value = plan.value
  if (!value) return []
  const labels: Record<string, string> = { summary: 'Summary BIA' }
  for (const item of [...TEMPLATE_BEFORE, ...TEMPLATE_AFTER]) labels[item.value] = item.label
  for (const item of value.conditions) labels[item.code] = shortTitle(item.title)
  return Object.entries(value.missing).flatMap(([code, items]) => items.map((item) => `${labels[code] ?? code}: ${item}`))
})
const stepTitle = (code: string | null) =>
  plan.value?.signoffs.find((row) => row.code === code)?.title ?? plan.value?.steps.find((row) => row.code === code)?.title ?? 'the next step'
// The first thing still missing, in the order of the tabs, so Submit can take the coordinator
// there instead of only listing it (the tab badges and lists show the rest).
const firstMissing = computed(() => {
  const value = plan.value
  if (!value) return null
  for (const item of tabs.value) {
    const found = bcpMissingItems(value, item.value)[0]
    if (found) return { tab: item.value, label: item.label, item: found }
  }
  return null
})
async function showFirstMissing() {
  const first = firstMissing.value
  if (!first) return
  const count = missingItems.value.length
  toast.add({
    title: count === 1 ? '1 thing to fill in before Submit' : `${count} things to fill in before Submit`,
    description: `Opened the first one: ${first.label}: ${first.item.text}`,
    color: 'warning',
    icon: 'i-lucide-list-checks',
    duration: 10000,
  })
  await selectTab(first.tab)
  if (tab.value !== first.tab) return
  await nextTick()
  if (first.item.field) await focusBcpField(first.item.field)
  else await focusBcpElement(bcpMissingListId(first.tab))
}
async function submitPlan() {
  const value = plan.value
  if (!value) return
  if (missingItems.value.length) {
    await showFirstMissing()
    return
  }
  const ok = await confirm({
    title: 'Submit for approval?',
    description: 'The BCP is locked while the sign-off steps approve it in order. You can\'t recall it: to change it, an approver must return it to draft.',
    confirmLabel: 'Submit for approval',
  })
  if (!ok) return
  submitting.value = true
  try {
    const saved = await bcpApi.submit(value.id, value.revision)
    onSaved(saved)
    toast.add({ title: 'Submitted for approval', description: `Waiting for ${stepTitle(saved.pending_step)}.`, color: 'success', icon: 'i-lucide-send' })
  } catch (failure) {
    if ((failure as { statusCode?: number })?.statusCode === 409) {
      // Someone saved (or the status changed) meanwhile: load the latest so a retry can work.
      await refresh()
      formKey.value += 1
      toast.add({ title: 'This BCP changed', description: `${bcpErrorText(failure)} It was reloaded with the latest changes: check it, then submit again.`, color: 'warning', icon: 'i-lucide-refresh-cw', duration: 10000 })
    } else {
      toast.add({ title: 'Couldn\'t submit the BCP', description: bcpErrorText(failure), color: 'error', icon: 'i-lucide-circle-alert', duration: 10000 })
    }
  } finally {
    submitting.value = false
  }
}

// --- Renewal (pengkinian, 7 Dec 2026): a new draft copied from the final BCP --------------------
const renewing = ref(false)
async function startRenewal() {
  const value = plan.value
  if (!value) return
  const ok = await confirm({
    title: `Start the renewal of ${value.ref_no}?`,
    description: `A new draft BCP, version ${value.doc_version + 1}.0, is made with a copy of everything in ${value.ref_no}. ${value.ref_no} stays in force until the renewal is final.`,
    confirmLabel: 'Start renewal',
  })
  if (!ok) return
  renewing.value = true
  try {
    const draft = await bcpApi.renew(value.id, value.revision)
    toast.add({ title: `${draft.ref_no} started`, description: `The renewal of ${value.ref_no}. Update what changed, write the summary of changes, then submit it.`, color: 'success', icon: 'i-lucide-circle-check' })
    await navigateTo(bcpPath('manage', draft.id))
  } catch (failure) {
    toast.add({ title: 'Couldn\'t start the renewal', description: bcpErrorText(failure), color: 'error', icon: 'i-lucide-circle-alert', duration: 10000 })
    await refresh()
  } finally {
    renewing.value = false
  }
}
async function discardRenewal() {
  const value = plan.value
  if (!value) return
  const ok = await confirm({
    title: `Discard the renewal ${value.ref_no}?`,
    description: `What was changed in it is not kept for a next renewal. ${value.renewal_of?.ref_no ?? 'The final BCP'} stays in force.`,
    confirmLabel: 'Discard renewal',
    destructive: true,
  })
  if (!ok) return
  renewing.value = true
  try {
    await bcpApi.discardRenewal(value.id, value.revision)
    dirty.value = false
    toast.add({ title: `${value.ref_no} discarded`, color: 'success', icon: 'i-lucide-circle-check' })
    await navigateTo(value.renewal_of ? bcpPath('manage', value.renewal_of.id) : BCP_SECTIONS.manage.to)
  } catch (failure) {
    toast.add({ title: 'Couldn\'t discard the renewal', description: bcpErrorText(failure), color: 'error', icon: 'i-lucide-circle-alert', duration: 10000 })
    await refresh()
  } finally {
    renewing.value = false
  }
}

/** What the BCP's status means, above the tabs (SCCA's lock message). */
const statusMessage = computed(() => {
  const value = plan.value
  if (!value) return null
  if (value.status === 'in_approval') {
    return value.permissions.can_view && (value.coordinator?.id === user.value?.id || value.alternate?.id === user.value?.id)
      ? { color: 'info' as const, icon: 'i-lucide-hourglass', title: `Submitted: waiting for ${stepTitle(value.pending_step)}`, description: 'You can\'t change or recall it now. If it needs changes, an approver returns it to draft and it opens here again.' }
      : { color: 'info' as const, icon: 'i-lucide-hourglass', title: `In approval: waiting for ${stepTitle(value.pending_step)}`, description: 'Read-only while it is in approval.' }
  }
  if (value.status === 'final' && props.section === 'approval') {
    return {
      color: 'success' as const,
      icon: 'i-lucide-badge-check',
      title: `Final${value.finalised_at ? ` since ${formatDateTime(value.finalised_at)}` : ''}`,
      description: 'Every sign-off step approved this BCP.',
    }
  }
  if (value.status === 'invalid') {
    return { color: 'error' as const, icon: 'i-lucide-octagon-x', title: 'Invalid', description: `${formatSentence(value.invalid_reason ?? 'The Group changed.')} It stays read-only for reference; make a new BCP for the Group from Waiting to start.` }
  }
  // A draft an approver returned: say who and why here too, not only in Approval and the history.
  // Approval shows it in BcpDecisionPanel.
  if (value.status === 'draft' && value.in_revision && props.section !== 'approval') {
    const rejection = value.last_rejection
    const by = rejection?.by || rejection?.title || 'an approver'
    const when = rejection?.at ? ` on ${formatDateTime(rejection.at)}` : ''
    const next = value.permissions.can_edit
      ? 'Change what it asks, save, then submit for approval again.'
      : 'Only the Group\'s BCM coordinator and alternate, or BCM Admin, can change it.'
    return {
      color: value.revision_state === 'in_revision' ? 'warning' as const : 'error' as const,
      icon: 'i-lucide-undo-2',
      title: `Returned for changes by ${by}${when}`,
      description: [rejection?.note ? `Reason: ${rejection.note}` : null, next].filter(Boolean).join('\n'),
    }
  }
  if (value.status === 'draft' && !value.permissions.can_edit) {
    return { color: 'neutral' as const, icon: 'i-lucide-eye', title: 'Read-only', description: 'Only the Group\'s BCM coordinator and alternate, or BCM Admin, can change this BCP.' }
  }
  return null
})
</script>

<template>
  <AppPage
    icon="i-lucide-life-buoy"
    :title="plan?.name ?? 'BCP'"
    :tab-title="plan ? [plan.ref_no, plan.name].join(' · ') : undefined"
    :crumbs="[
      { label: 'BCP' },
      { label: BCP_SECTIONS[section].label, to: BCP_SECTIONS[section].to },
      ...(plan ? [{ label: plan.name }] : []),
    ]"
  >
    <template #actions>
      <StatusBadge
        v-if="plan"
        :scale="bcpStatus"
        :value="bcpStatusKey(plan)"
      />
      <UButton
        v-if="plan && can('admin.audit.view')"
        :to="`/admin/audit?tab=bcp&plan=${plan.id}`"
        color="neutral"
        variant="ghost"
        icon="i-lucide-history"
        label="Activity"
      />
      <UButton
        v-if="plan && can('bcp.report.download')"
        :to="bcpDocumentUrl(plan.id, 'pdf')"
        external
        download
        color="neutral"
        variant="outline"
        icon="i-lucide-file-down"
        :label="plan.status === 'final' ? 'Download PDF' : 'Preview PDF (draft)'"
      />
      <UButton
        v-if="plan?.status === 'final' && can('bcp.report.download')"
        :to="bcpDocumentUrl(plan.id, 'docx')"
        external
        download
        color="neutral"
        variant="outline"
        icon="i-lucide-file-text"
        label="Download Word"
      />
      <UButton
        :to="BCP_SECTIONS[section].to"
        color="neutral"
        variant="outline"
        icon="i-lucide-arrow-left"
        label="Back"
      />
      <UBadge
        v-if="canSave && dirty"
        color="warning"
        variant="subtle"
        icon="i-lucide-circle-dot"
        label="Unsaved changes"
      />
      <UButton
        v-if="canSave"
        type="submit"
        :form="`bcp-form-${tab}`"
        icon="i-lucide-save"
        :label="saveLabel"
        :loading="saving"
      />
      <UButton
        v-if="section !== 'approval' && plan?.can_submit"
        color="primary"
        variant="outline"
        icon="i-lucide-send"
        label="Submit for approval"
        :disabled="dirty || saving"
        :title="dirty ? 'Save your changes first' : undefined"
        :loading="submitting"
        @click="submitPlan"
      >
        <!-- How much is left, so nobody finds out only by trying (the click opens the first). -->
        <template
          v-if="missingItems.length"
          #trailing
        >
          <UBadge
            color="warning"
            variant="subtle"
            size="sm"
            :label="`${missingItems.length} to fill in`"
          />
        </template>
      </UButton>
    </template>

    <SkeletonGroup
      v-if="showSkeleton"
      label="Loading the BCP"
      class="space-y-6"
    >
      <SkeletonCard :lines="6" />
    </SkeletonGroup>

    <UAlert
      v-else-if="error?.statusCode === 404"
      color="warning"
      variant="subtle"
      icon="i-lucide-circle-help"
      title="BCP not found"
      description="It may have been removed."
    />

    <UAlert
      v-else-if="error?.statusCode === 403"
      color="warning"
      variant="subtle"
      icon="i-lucide-lock"
      title="You don't have access to this BCP"
      description="Only the Group's BCM coordinators and BCM can open it."
    />

    <UAlert
      v-else-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Could not load the BCP"
      :description="error.message"
    />

    <template v-else-if="displayPlan">
      <slot
        name="before-tabs"
        :plan="displayPlan"
        :on-decided="onSaved"
        :on-commented="onComments"
        :reload="refresh"
      />
      <UAlert
        v-if="section === 'monitoring' && displayPlan.status === 'in_approval' && (displayPlan.can_decide || displayPlan.can_board_act)"
        class="mb-6"
        color="warning"
        variant="subtle"
        icon="i-lucide-badge-check"
        :title="displayPlan.can_decide ? 'It is your turn to approve this BCP.' : 'You can manage this BCP in Approval.'"
        description="Monitoring is read-only. Open it in Approval to review, comment, or decide."
      >
        <template #actions>
          <UButton
            :to="bcpPath('approval', displayPlan.id)"
            size="sm"
            label="Open in Approval"
          />
        </template>
      </UAlert>
      <UAlert
        v-if="statusMessage && !(section === 'approval' && displayPlan.can_decide)"
        class="mb-6"
        :color="statusMessage.color"
        variant="subtle"
        :icon="statusMessage.icon"
        :title="statusMessage.title"
        :description="statusMessage.description"
        :ui="{ description: 'whitespace-pre-line' }"
      />
      <UAlert
        v-if="displayPlan.no_longer_required"
        class="mb-6"
        color="warning"
        variant="subtle"
        icon="i-lucide-triangle-alert"
        title="No longer required"
        :description="`${displayPlan.no_longer_required.bia_ref_no ?? 'The latest final BIA'} has no business critical function. This BCP stays for reference.`"
      />
      <UAlert
        v-if="section === 'manage' && displayPlan.status === 'final'"
        class="mb-6"
        color="success"
        variant="subtle"
        icon="i-lucide-badge-check"
        :title="`In force: version ${displayPlan.doc_version}.0${displayPlan.finalised_at ? `, final since ${formatDate(displayPlan.finalised_at)}` : ''}`"
        :description="displayPlan.renewal
          ? `It is being renewed in ${displayPlan.renewal.ref_no} and stays in force until that one is final.`
          : 'A final BCP is not changed. Renew it once a year, or sooner when the business, the organization, key people or the rules change: the renewal is a new draft with a copy of this BCP.'"
      >
        <template
          v-if="displayPlan.renewal || displayPlan.can_renew"
          #actions
        >
          <UButton
            v-if="displayPlan.renewal"
            :to="bcpPath('manage', displayPlan.renewal.id)"
            color="neutral"
            variant="outline"
            size="sm"
            :label="`Open ${displayPlan.renewal.ref_no}`"
          />
          <UButton
            v-else
            size="sm"
            icon="i-lucide-refresh-ccw"
            label="Start renewal"
            :loading="renewing"
            @click="startRenewal"
          />
        </template>
      </UAlert>
      <UAlert
        v-if="section === 'manage' && displayPlan.renewal_of && displayPlan.status === 'draft'"
        class="mb-6"
        color="info"
        variant="subtle"
        icon="i-lucide-refresh-ccw"
        :title="`Renewal of ${displayPlan.renewal_of.ref_no}: version ${displayPlan.doc_version}.0`"
        :description="`${displayPlan.renewal_of.ref_no} stays in force until this one is final. Update what changed and write the summary of changes in Document.`"
      >
        <template #actions>
          <UButton
            :to="bcpPath('manage', displayPlan.renewal_of.id)"
            color="neutral"
            variant="outline"
            size="sm"
            :label="`Open ${displayPlan.renewal_of.ref_no}`"
          />
          <UButton
            v-if="displayPlan.can_discard"
            color="error"
            variant="outline"
            size="sm"
            icon="i-lucide-trash-2"
            label="Discard renewal"
            :loading="renewing"
            @click="discardRenewal"
          />
        </template>
      </UAlert>
      <UAlert
        v-if="section !== 'approval' && displayPlan.needs_fill && displayPlan.permissions.can_edit"
        class="mb-6"
        color="info"
        variant="subtle"
        icon="i-lucide-wand-sparkles"
        title="This BCP was made before the template tabs."
        description="Fill the empty ones from the BIA and BCP configuration, then complete them."
      >
        <template #actions>
          <UButton
            color="neutral"
            variant="outline"
            size="sm"
            label="Fill from BIA and configuration"
            :loading="filling"
            :disabled="dirty || saving"
            :title="dirty ? 'Save your changes first' : undefined"
            @click="fillTemplate"
          />
        </template>
      </UAlert>
      <BcpSyncAlerts
        :plan="displayPlan"
        :dirty="dirty || saving"
        :reload="refresh"
        @saved="onSaved"
      />
      <BcpWorkGuide
        v-if="section === 'manage' && displayPlan.status === 'draft' && displayPlan.permissions.can_edit"
        :plan="displayPlan"
        :current="tab"
        @open="selectTab"
      />
      <UTabs
        :model-value="tab"
        :items="tabs"
        variant="link"
        class="min-w-0"
        :ui="{ list: 'overflow-x-auto overflow-y-hidden [scrollbar-width:thin]', indicator: 'bottom-0', trigger: 'shrink-0' }"
        @update:model-value="selectTab"
      >
        <template #summary>
          <div class="mt-4 space-y-6">
            <BcpTabMissing
              :plan="displayPlan"
              tab="summary"
            />
            <BcpTabComments
              :plan="displayPlan"
              tab="summary"
              tab-label="Summary BIA"
              :readonly="section !== 'approval'"
              @commented="onComments"
            />
            <BcpSummaryForm
              :key="`summary-${formKey}`"
              :plan="displayPlan"
              :show-bia-link="section === 'approval'"
              @saved="onSaved"
              @attachment="onAttachment"
            />
          </div>
        </template>
        <template #locations>
          <div class="mt-4 space-y-6">
            <BcpTabMissing
              :plan="displayPlan"
              tab="locations"
            />
            <BcpTabComments
              :plan="displayPlan"
              tab="locations"
              tab-label="Locations"
              :readonly="section !== 'approval'"
              @commented="onComments"
            />
            <BcpLocationsForm
              :key="`locations-${formKey}`"
              :plan="displayPlan"
              @saved="onSaved"
              @images="onImages"
            />
          </div>
        </template>
        <template #recovery>
          <div class="mt-4 space-y-6">
            <BcpTabMissing
              :plan="displayPlan"
              tab="recovery"
            />
            <BcpTabComments
              :plan="displayPlan"
              tab="recovery"
              tab-label="Recovery priority"
              :readonly="section !== 'approval'"
              @commented="onComments"
            />
            <BcpRecoveryForm
              :key="`recovery-${formKey}`"
              :plan="displayPlan"
              @saved="onSaved"
            />
          </div>
        </template>
        <template #teams>
          <div class="mt-4 space-y-6">
            <BcpTabMissing
              :plan="displayPlan"
              tab="teams"
            />
            <BcpTabComments
              :plan="displayPlan"
              tab="teams"
              tab-label="Crisis teams"
              :readonly="section !== 'approval'"
              @commented="onComments"
            />
            <BcpTeamsForm
              :key="`teams-${formKey}`"
              :plan="displayPlan"
              @saved="onSaved"
            />
          </div>
        </template>
        <template #staff>
          <div class="mt-4 space-y-6">
            <BcpTabMissing
              :plan="displayPlan"
              tab="staff"
            />
            <BcpTabComments
              :plan="displayPlan"
              tab="staff"
              tab-label="Staff"
              :readonly="section !== 'approval'"
              @commented="onComments"
            />
            <BcpStaffForm
              :key="`staff-${formKey}`"
              :plan="displayPlan"
              @saved="onSaved"
            />
          </div>
        </template>
        <template #contacts>
          <div class="mt-4 space-y-6">
            <BcpTabMissing
              :plan="displayPlan"
              tab="contacts"
            />
            <BcpTabComments
              :plan="displayPlan"
              tab="contacts"
              tab-label="Contacts"
              :readonly="section !== 'approval'"
              @commented="onComments"
            />
            <BcpContactsForm
              :key="`contacts-${formKey}`"
              :plan="displayPlan"
              @saved="onSaved"
            />
          </div>
        </template>
        <template #readiness>
          <div class="mt-4 space-y-6">
            <BcpTabMissing
              :plan="displayPlan"
              tab="readiness"
            />
            <BcpTabComments
              :plan="displayPlan"
              tab="readiness"
              tab-label="Readiness"
              :readonly="section !== 'approval'"
              @commented="onComments"
            />
            <BcpReadinessForm
              :key="`readiness-${formKey}`"
              :plan="displayPlan"
              @saved="onSaved"
              @images="onImages"
            />
          </div>
        </template>
        <template #document>
          <div class="mt-4 space-y-6">
            <BcpTabMissing
              :plan="displayPlan"
              tab="document"
            />
            <BcpTabComments
              :plan="displayPlan"
              tab="document"
              tab-label="Document"
              :readonly="section !== 'approval'"
              @commented="onComments"
            />
            <BcpDocumentForm
              :key="`document-${formKey}`"
              :plan="displayPlan"
              @saved="onSaved"
            />
          </div>
        </template>
        <template #history>
          <BcpApprovalHistory
            v-if="section === 'approval'"
            class="mt-4"
            :plan-id="displayPlan.id"
            :ref-no="displayPlan.ref_no"
          />
          <BcpWorkflowHistory
            v-else
            class="mt-4"
            :plan="displayPlan"
          />
        </template>
        <template #condition>
          <div
            v-if="condition"
            class="mt-4 space-y-6"
          >
            <BcpTabMissing
              :plan="displayPlan"
              :tab="condition.code"
            />
            <BcpTabComments
              :plan="displayPlan"
              :tab="condition.code"
              :tab-label="shortTitle(condition.title)"
              :readonly="section !== 'approval'"
              @commented="onComments"
            />
            <BcpConditionForm
              :key="`${condition.code}-${formKey}`"
              :plan="displayPlan"
              :condition="condition"
              :label="conditionLabel"
              @saved="onSaved"
            />
          </div>
        </template>
      </UTabs>
    </template>
  </AppPage>
</template>
