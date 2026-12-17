<script setup lang="ts">
import RaApprovalPanel from '~/components/ra/RaApprovalPanel.vue'

type Tab = RaTab

/**
 * One RA cycle, opened from a section: Manage edits a draft, Monitoring reads any assessment,
 * Approval opens on the Sign-off tab for the signer, with the decision panel above the tabs (as
 * SCCA's) so they can approve or reject from any tab. Locking and permissions still come from the
 * assessment itself (`can_edit`, `can_approve`, ...); Monitoring is read-only on top of that.
 *
 * Opened in the wrong section (a submitted RA in Manage, one no longer in approval in Approval),
 * it moves to the right one and keeps the tab (utils/ra.ts > raSectionMove).
 *
 * As SCCA's record: the status, completion, highest residual risk and hazards rated are in the
 * top bar, and Manage has Upload Excel (the workbook
 * replaces the draft's ratings) and the open tab's Save there, next to View report (the
 * printable report, where the PDF and Excel downloads are). An RA can't be deleted here.
 */
const props = withDefaults(defineProps<{ section?: RaSection }>(), { section: 'manage' })

const ra = useRaModule()
const route = useRoute()
const router = useRouter()
const confirm = useConfirm()

const id = computed(() => Number(route.params.id))
const { data: assessment, status, error, refresh } = useRaAssessment(id)
// The configuration version the assessment was created on: assessments keep their version.
const { data: formula, status: formulaStatus, error: formulaError, refresh: refreshFormula } = useRaFormula(
  () => ra.value.kind,
  () => assessment.value?.formula_version,
)

// A branch assessment opened under /ra (or the reverse): show it in its own module.
watch(() => assessment.value?.kind, (kind) => {
  if (kind && kind !== ra.value.kind) {
    router.replace({ path: raPath(kind, props.section, id.value), query: route.query })
  }
}, { immediate: true })
// Opened in the wrong section: move to the right one, keeping the tab.
const moveTo = computed(() => (assessment.value ? raSectionMove(assessment.value, props.section) : null))
watch(moveTo, (section) => {
  if (section && assessment.value && assessment.value.kind === ra.value.kind) {
    void navigateTo({ path: raPath(ra.value.kind, section, assessment.value.id), query: route.query }, { replace: true })
  }
}, { immediate: true })
const ready = computed(() => assessment.value && formula.value && assessment.value.kind === formula.value.kind && !moveTo.value)
/** Approval: the decision sits above the tabs. Elsewhere it is on the Sign-off tab. */
const panelOnTop = computed(() => props.section === 'approval')
const panelError = ref<string | null>(null)
function onPanelFailed(failure: unknown) {
  panelError.value = failure ? apiErrorMessage(failure) : null
}

const showSkeleton = useDelayedLoading(() =>
  !!moveTo.value
  || (status.value === 'pending' && !assessment.value)
  || (formulaStatus.value === 'pending' && !formula.value),
)

const dirty = ref(false)
const saving = ref(false)
const formKey = ref(0)
provide(raDirtyKey, dirty)
provide(raSavingKey, saving)

const tab = computed<Tab>(() => raTabOf(route.query.tab) ?? (props.section === 'approval' ? 'result' : 'details'))
// An old link (?tab=map, contacts, team, calltree, risk, summary or signoff) moves to the tab that
// holds it now, so the address shows the real tab.
watch(() => route.query.tab, (value) => {
  const next = raTabOf(value)
  if (next && next !== value) void router.replace({ query: { ...route.query, tab: next } })
}, { immediate: true })

/** What this section may do with the assessment: Monitoring only reads it, except BCM's Reopen
 *  of a final RA (a final RA opened in Manage or Approval moves here). */
const view = computed(() => {
  const value = assessment.value
  if (!value || props.section !== 'monitoring') return value
  return {
    ...value,
    can_edit: false,
    can_submit: false,
    can_approve: false,
    can_return: value.status === 'approved' && value.can_return,
    can_act_for_signer: false,
    can_delete: false,
  }
})

/** A draft started in an assessment window or under an exception: its last day to change and
 *  submit, or why it is read-only now (sign-off is never limited). As SCCA's record. */
const windowNote = computed(() => {
  const value = assessment.value
  const state = value?.window
  // No phase: nothing limits it (the reason is not Windows only in the active version).
  if (!value || value.status !== 'draft' || !state?.phase) return null
  const until = state.edit_until ? formatDate(state.edit_until) : null
  if (state.phase === 'closed') {
    return {
      color: 'warning' as const,
      icon: 'i-lucide-lock',
      title: `Read only: its assessment window closed${until ? ` (last day ${until})` : ''}`,
      description: state.message ?? `It can be changed and submitted again when the next window for its reason opens, or when BCM Admin grants a window exception for this ${ra.value.location.lower}.`,
    }
  }
  if (!until) return null
  if (state.exception) {
    return {
      color: 'info' as const,
      icon: 'i-lucide-calendar-clock',
      title: `Opened by a window exception until ${until}.`,
      description: `BCM Admin granted it${state.exception.granted_by ? ` (${state.exception.granted_by})` : ''}: ${state.exception.note}. Submit by ${until}; approval can finish later.`,
    }
  }
  if (state.phase === 'grace') {
    return {
      color: 'warning' as const,
      icon: 'i-lucide-calendar-clock',
      title: `Grace days: submit by ${until}.`,
      description: `The window ${state.window?.name ?? ''} closed on ${formatDate(state.window?.ends_on)}. After ${until} this draft is read-only until the next window.`,
    }
  }
  return {
    color: 'info' as const,
    icon: 'i-lucide-calendar-clock',
    title: `Started in the window ${state.window?.name ?? ''}: submit by ${until}.`,
    description: 'After that it is read-only until the next window opens. Approval can finish after the window closes.',
  }
})

/** Manage: the open tab's Save is in the top bar. It submits that tab's form by id. The building
 *  tabs (Location and contacts, Occupants, Recovery) give their own save (`buildingSave`). */
const SAVE_LABELS: Partial<Record<Tab, string>> = {
  details: 'Save assessment',
  hazards: 'Save ratings',
  result: 'Save signers',
}
const FORM_IDS: Partial<Record<Tab, string>> = { details: 'ra-form-details', hazards: 'ra-form-hazards', result: 'ra-form-signoff' }
const saveLabel = computed(() =>
  props.section === 'manage' && assessment.value?.can_edit ? SAVE_LABELS[tab.value] : undefined,
)
/** What a building tab (RaBuildingTab) gives the top bar. */
type BuildingTab = { saveLabel?: string, canSave: boolean, save: () => Promise<void> }
const locationTab = useTemplateRef<BuildingTab>('locationTab')
const occupantsTab = useTemplateRef<BuildingTab>('occupantsTab')
const recoveryTab = useTemplateRef<BuildingTab>('recoveryTab')
/** The open building tab, when it has something this user can save. */
const buildingSave = computed(() => {
  const open = { location: locationTab, occupants: occupantsTab, recovery: recoveryTab }[tab.value as string]?.value
  return open?.saveLabel ? open : undefined
})
/** Manage, a draft the user may edit: Upload Excel replaces its ratings from the workbook. */
const canUpload = computed(() => props.section === 'manage' && !!assessment.value?.can_edit)
const uploading = ref(false)
async function startUpload() {
  if (dirty.value && !(await confirmLeave())) return
  uploading.value = true
}
function onReplaced(saved: RaAssessment) {
  onSaved(saved)
  formKey.value += 1
}
const section = computed(() => RA_SECTIONS[props.section])
const hazardParam = computed(() => typeof route.query.hazard === 'string' ? route.query.hazard : undefined)

const title = computed(() =>
  assessment.value ? `${assessment.value.location.name} · ${assessment.value.period_year}` : 'Assessment',
)

/** Manage, a draft: each tab shows how much is still needed before Submit (as SCCA's). */
const missing = computed(() =>
  props.section === 'manage' && assessment.value?.status === 'draft' && assessment.value.can_edit && formula.value
    ? raMissing(assessment.value, raRoleOptions(formula.value, ra.value.signoffRoles, assessment.value.signoff_step_codes ?? null))
    : null,
)
const TAB_ITEMS = [
  { label: 'Details', value: 'details', icon: 'i-lucide-file-text', slot: 'details' },
  { label: 'Location and contacts', value: 'location', icon: 'i-lucide-map-pin', slot: 'location' },
  { label: 'Occupants', value: 'occupants', icon: 'i-lucide-users', slot: 'occupants' },
  { label: 'Recovery', value: 'recovery', icon: 'i-lucide-life-buoy', slot: 'recovery' },
  { label: 'Hazards', value: 'hazards', icon: 'i-lucide-list-checks', slot: 'hazards' },
  { label: 'Result and sign-off', value: 'result', icon: 'i-lucide-badge-check', slot: 'result' },
] as const
/** What is missing, per tab: the risk summary and the sign-off both belong to Result and sign-off. */
function missingCount(item: Tab) {
  const found = missing.value
  if (!found) return 0
  if (item === 'details' || item === 'hazards') return found[item].length
  return item === 'result' ? found.summary.length + found.signoff.length : 0
}
const tabItems = computed(() => TAB_ITEMS.map((item) => {
  const count = missingCount(item.value)
  return count
    ? { ...item, badge: { label: String(count), color: 'error' as const, variant: 'subtle' as const } }
    : { ...item }
}))

async function confirmLeave() {
  return confirm({
    title: 'Discard unsaved changes?',
    description: 'Your unsaved edits on this tab will be lost.',
    confirmLabel: 'Discard changes',
    destructive: true,
  })
}

async function openTab(next: Tab, extra: Record<string, string | undefined> = {}) {
  if (next === tab.value && !extra.hazard) return
  if (dirty.value && !(await confirmLeave())) return
  dirty.value = false
  await router.replace({ query: { ...route.query, tab: next, hazard: undefined, ...extra } })
  formKey.value += 1
}

function selectTab(next: string | number) {
  return openTab(String(next) as Tab)
}

function openHazard(code: string) {
  return openTab('hazards', { hazard: code })
}

// Asks before leaving with unsaved edits; an in-app tab switch keeps them (docs/tabs.md).
useUnsavedChanges(dirty, { confirm: confirmLeave })

/** Monitoring shows the review comments read-only, as SCCA's. */
const readonlyComments = computed(() => props.section === 'monitoring')

function onSaved(saved: RaAssessment) {
  assessment.value = saved
  dirty.value = false
}

const toast = useToast()
const moving = ref(false)

/** Manage, a draft on an older configuration version: move it to the active one (as SCCA's). */
async function moveVersion() {
  const value = assessment.value
  if (!value?.can_move_version) return
  if (dirty.value && !(await confirmLeave())) return
  const ok = await confirm({
    title: `Move this draft to ${value.latest_version}?`,
    description: `Its tabs then use the ${value.latest_version} hazards and their descriptions, rating guides, risk matrix, statements and sign-off steps. Ratings of a hazard ${value.latest_version} no longer has, and signers who may no longer sign a step, are cleared, and you are told which.`,
    confirmLabel: `Move to ${value.latest_version}`,
  })
  if (!ok) return
  moving.value = true
  try {
    const moved = await raApi.moveVersion(value.id)
    onSaved(moved)
    await refreshFormula()
    formKey.value += 1
    toast.add({
      title: `Now on ${moved.formula_version}`,
      description: moved.cleared.length ? `Redo: ${moved.cleared.join(', ')}.` : 'Nothing had to be cleared.',
      color: moved.cleared.length ? 'warning' : 'success',
      icon: 'i-lucide-circle-check',
      duration: moved.cleared.length ? 12000 : 5000,
    })
  } catch (failure) {
    toast.add({ title: apiErrorMessage(failure), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    moving.value = false
  }
}
</script>

<template>
  <AppPage
    :title="title"
    :crumbs="[
      { label: ra.title, to: raPath(ra.kind, 'monitoring') },
      { label: section.label, to: raPath(ra.kind, props.section) },
      ...(assessment ? [{ label: assessment.ref_no ?? title }] : []),
    ]"
  >
    <template #actions>
      <template v-if="assessment">
        <StatusBadge
          :scale="raStatus"
          :value="raStatusKey(assessment)"
        />
        <!-- <StatusBadge
          v-if="assessment.status === 'draft'"
          :scale="raCompletion"
          :value="assessment.is_complete ? 'complete' : 'draft'"
        /> -->
        <!-- Short in the top bar, so the page title keeps its room; the full words for screen
             readers and on hover. -->
        <span
          v-if="assessment.summary.highest_residual_level"
          class="inline-flex items-center gap-1.5 text-sm text-muted"
          :title="`Highest residual risk: ${assessment.summary.highest_residual_level}`"
        >
          <span class="hidden 2xl:inline">Highest residual</span>
          <span class="sr-only 2xl:hidden">Highest residual</span>
          <StatusBadge
            :scale="raRiskLevel"
            :value="assessment.summary.highest_residual_level"
          />
        </span>
        <span
          class="whitespace-nowrap text-sm tabular-nums text-muted"
          :title="`${assessment.summary.rated} of ${assessment.summary.total} hazards rated`"
        >
          <span aria-hidden="true">{{ formatNumber(assessment.summary.rated, 0) }}/{{ formatNumber(assessment.summary.total, 0) }} rated</span>
          <span class="sr-only">{{ formatNumber(assessment.summary.rated, 0) }} of {{ formatNumber(assessment.summary.total, 0) }} hazards rated</span>
        </span>
      </template>
      <UButton
        v-if="canUpload"
        color="neutral"
        variant="ghost"
        icon="i-lucide-file-spreadsheet"
        label="Upload Excel"
        @click="startUpload"
      />
      <UButton
        v-if="props.section === 'monitoring' && assessment?.status === 'draft' && assessment.can_edit"
        :to="raPath(ra.kind, 'manage', assessment.id)"
        color="neutral"
        variant="outline"
        icon="i-lucide-pencil"
        label="Open in Manage"
      />
      <UButton
        v-else-if="props.section === 'monitoring' && assessment?.can_approve"
        :to="raPath(ra.kind, 'approval', assessment.id)"
        color="neutral"
        variant="outline"
        icon="i-lucide-badge-check"
        label="Open in Approval"
      />
      <UButton
        v-if="assessment"
        :to="raReportPath(ra.kind, props.section, assessment.id)"
        color="neutral"
        variant="outline"
        icon="i-lucide-file-text"
        label="View report"
      />
      <!-- Manage: one Save in the top bar for the open tab. -->
      <UBadge
        v-if="(saveLabel || buildingSave) && dirty"
        color="warning"
        variant="subtle"
        icon="i-lucide-circle-dot"
        label="Unsaved changes"
      />
      <UButton
        v-if="saveLabel"
        type="submit"
        :form="FORM_IDS[tab]"
        icon="i-lucide-save"
        :label="saveLabel"
        :disabled="!dirty"
        :loading="saving"
      />
      <UButton
        v-else-if="buildingSave"
        icon="i-lucide-save"
        :label="buildingSave.saveLabel"
        :disabled="!buildingSave.canSave"
        :loading="saving"
        @click="buildingSave.save()"
      />
    </template>

    <SkeletonGroup
      v-if="showSkeleton"
      label="Loading assessment"
      class="space-y-6"
    >
      <div class="skeleton h-8 w-80" />
      <SkeletonCard :lines="6" />
    </SkeletonGroup>

    <UAlert
      v-else-if="error?.statusCode === 404"
      color="warning"
      variant="subtle"
      icon="i-lucide-circle-help"
      title="Assessment not found"
      description="It may have been deleted."
    />

    <UAlert
      v-else-if="error || formulaError"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Could not load the assessment"
      :description="apiErrorMessage(error ?? formulaError)"
    >
      <template #actions>
        <UButton
          color="neutral"
          variant="outline"
          label="Try again"
          @click="() => { refresh(); refreshFormula() }"
        />
      </template>
    </UAlert>

    <template v-else-if="ready && assessment && formula">
      <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p class="text-2xl font-semibold text-highlighted">
          {{ title }}
        </p>
      </div>

      <UAlert
        v-if="props.section !== 'approval' && windowNote"
        :color="windowNote.color"
        variant="subtle"
        :icon="windowNote.icon"
        :title="windowNote.title"
        :description="windowNote.description"
        data-testid="window-note"
      />
      <UAlert
        v-if="props.section === 'monitoring'"
        color="neutral"
        variant="subtle"
        icon="i-lucide-eye"
        title="Monitoring is read-only"
        :description="assessment.status === 'draft'
          ? 'Drafts are worked on in Manage.'
          : assessment.status === 'in_signoff' ? 'Signers approve it in Approval.' : undefined"
      />
      <UAlert
        v-else-if="!panelOnTop && assessment.status !== 'draft' && tab !== 'result'"
        color="info"
        variant="subtle"
        :icon="assessment.status === 'approved' ? 'i-lucide-badge-check' : 'i-lucide-lock'"
        :title="assessment.status === 'approved'
          ? 'Final: this assessment can no longer be changed'
          : `In approval: waiting for ${assessment.awaiting_signer?.name ?? 'the next signer'}`"
        :description="assessment.status === 'approved'
          ? undefined
          : 'It can\'t be changed until an approver rejects it back to draft.'"
      >
        <template #actions>
          <UButton
            color="neutral"
            variant="outline"
            label="Open sign-off"
            @click="selectTab('result')"
          />
        </template>
      </UAlert>
      <UAlert
        v-if="props.section === 'manage' && assessment.can_move_version"
        color="info"
        variant="subtle"
        icon="i-lucide-file-cog"
        :title="`This draft uses ${assessment.formula_version}. ${assessment.latest_version} is the active version.`"
        description="It can stay on its version and be submitted as it is, or move to the active version's hazards and descriptions, rating guides, risk matrix, statements and sign-off steps."
        data-testid="move-version"
      >
        <template #actions>
          <UButton
            size="sm"
            color="neutral"
            variant="outline"
            :loading="moving"
            :label="`Move to ${assessment.latest_version}`"
            @click="moveVersion"
          />
        </template>
      </UAlert>
      <UAlert
        v-if="assessment.migrated"
        class="mb-6"
        color="neutral"
        variant="subtle"
        icon="i-lucide-file-up"
        :title="assessment.status === 'approved' ? 'Brought in from the signed workbook' : 'Brought in from a workbook as a draft'"
        :description="[
          assessment.migrated.approved_outside_on && assessment.status === 'approved' ? `Approved outside BCM Tools on ${formatDate(assessment.migrated.approved_outside_on)}.` : null,
          `Migrated on ${formatDate(assessment.migrated.at)}.`,
        ].filter(Boolean).join(' ')"
      >
        <template
          v-if="assessment.migrated.workbook"
          #actions
        >
          <UButton
            :to="assessment.migrated.workbook.url"
            external
            download
            size="sm"
            color="neutral"
            variant="outline"
            icon="i-lucide-download"
            label="Signed workbook"
          />
        </template>
      </UAlert>
      <RaRevisionBanner :assessment="assessment" />
      <template v-if="panelOnTop">
        <UAlert
          v-if="panelError"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          title="Couldn't complete the sign-off step"
          :description="panelError"
        />
        <RaApprovalPanel
          :assessment="assessment"
          :formula="formula"
          @saved="onSaved"
          @failed="onPanelFailed"
        />
      </template>

      <UTabs
        :model-value="tab"
        :items="tabItems"
        variant="link"
        :unmount-on-hide="false"
        class="min-w-0"
        @update:model-value="selectTab"
      >
        <template #details>
          <div class="space-y-6">
            <RaTabComments
              :assessment="assessment"
              :formula="formula"
              tab="details"
              :readonly="readonlyComments"
              @saved="onSaved"
            />
            <RaHeaderForm
              :key="`details-${formKey}`"
              :assessment="view!"
              :formula="formula!"
              @saved="onSaved"
            />
          </div>
        </template>
        <template #location>
          <RaBuildingTab
            ref="locationTab"
            part="location"
            :location-id="assessment.location.id"
            :editable="!!view?.can_edit"
            :version-code="assessment.formula_version"
          />
        </template>
        <template #occupants>
          <RaBuildingTab
            ref="occupantsTab"
            part="occupants"
            :location-id="assessment.location.id"
            :editable="!!view?.can_edit"
            :version-code="assessment.formula_version"
          />
        </template>
        <template #recovery>
          <RaBuildingTab
            ref="recoveryTab"
            part="recovery"
            :location-id="assessment.location.id"
            :editable="!!view?.can_edit"
            :version-code="assessment.formula_version"
          />
        </template>
        <template #hazards>
          <div class="space-y-6">
            <RaTabComments
              :assessment="assessment"
              :formula="formula"
              tab="hazards"
              :readonly="readonlyComments"
              @saved="onSaved"
            />
            <RaHazardForm
              :key="`hazards-${formKey}`"
              :assessment="view!"
              :formula="formula"
              :initial-hazard="hazardParam"
              @saved="onSaved"
            />
          </div>
        </template>
        <template #result>
          <div class="space-y-6">
            <RaTabComments
              :assessment="assessment"
              :formula="formula"
              tab="summary"
              :readonly="readonlyComments"
              @saved="onSaved"
            />
            <RaTabComments
              :assessment="assessment"
              :formula="formula"
              tab="signoff"
              :readonly="readonlyComments"
              @saved="onSaved"
            />
            <RaSignoffForm
              :key="`signoff-${formKey}`"
              :assessment="view!"
              :formula="formula"
              :actions="props.section !== 'monitoring'"
              :panel="!panelOnTop"
              @saved="onSaved"
              @select-hazard="openHazard"
            />
          </div>
        </template>
      </UTabs>
      <RaDraftUploadDialog
        v-if="canUpload"
        v-model:open="uploading"
        :assessment="assessment"
        @saved="onReplaced"
      />
    </template>
  </AppPage>
</template>
