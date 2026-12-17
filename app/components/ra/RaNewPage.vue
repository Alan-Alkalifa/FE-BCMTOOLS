<script setup lang="ts">
import { parseDate, today, type CalendarDate } from '@internationalized/date'
import { z } from 'zod'
import type { RaAssessmentSummary, RaLocation, RaLocationDetail, RaUserRef } from '~/composables/useRa'

/**
 * New assessment, with SCCA's conditions (SccaDetailsForm): the reason comes first and decides
 * which buildings can be picked — New building only those without an RA, Annual review only
 * those with a final RA to renew, Structural change any. Changing the reason to one the picked
 * building doesn't fit asks first and clears the building (or keeps the reason). Picking a
 * building says what its last RA is and copies from it, as SCCA copies an application's last
 * SCCA; a building that already has an RA for the period is flagged on the assessment date.
 *
 * The six tabs of an RA (Details first); Hazards and Result and sign-off open once it exists.
 * New building (not opened from a building page): no building is picked. The new building is
 * typed in the Details card and the tabs (Location and contacts with the editable map and address
 * search, Occupants, Recovery) and saved with the RA in one go, or nothing is. Create assessment
 * checks every tab, shows what is missing on each, and asks first.
 */
const ra = useRaModule()
const { user } = useAuth()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const confirm = useConfirm()
const form = useTemplateRef('form')
const formError = ref<string | null>(null)

const { data: locations } = useRaLocations(() => ({ kind: ra.value.kind, assessable: true }))
const { data: formula } = useRaFormula(() => ra.value.kind)
const renewalMonths = computed(() => formula.value?.renewal_months ?? 12)
const renewalPeriod = computed(() => raRenewalPeriod(renewalMonths.value))
/** 1 January this year (WIB): the earliest date a New building can have. */
const dateRange = raAssessmentDateRange()

const required = (message: string) => z.string().trim().min(1, message)
// A mobile number: required, and a phone number (raPhoneProblem), as the API checks.
const phoneField = (message: string) => required(message).superRefine((value, context) => {
  const problem = value ? raPhoneProblem(value) : null
  if (problem) context.addIssue({ code: 'custom', message: problem })
})
const initialLocation = Number(route.query.location_id) || undefined
/** Import from Excel, as SCCA's Upload Excel on its New assessment (`?import=1` opens it). */
const importOpen = computed<boolean>({
  get: () => route.query.import !== undefined,
  set: (value) => {
    router.replace({ query: { ...route.query, import: value ? '1' : undefined } })
  },
})
/** New building, not opened from a building page: the building is entered below, not picked. */
const newBuilding = computed((): boolean => state.reason === 'new_building' && !initialLocation)

const schema = computed(() => z.object({
  location_id: newBuilding.value ? z.number().optional() : z.number(`Choose the ${ra.value.location.lower}.`),
  assessment_date: z.string().min(1, 'Enter the assessment date.'),
  reason: z.enum(RA_REASONS.map((reason) => reason.value) as [RaReason, ...RaReason[]], 'Choose the reason for this assessment.'),
  due_date: z.string().nullable(),
  // The LIC is the assessor: the signed-in user, never picked or sent.
  lic_user_id: z.number().nullable(),
  lic_phone: phoneField(`Enter the ${ra.value.lic.short} mobile number.`),
  licom_user_id: z.number(`Choose the ${ra.value.licom.short}.`),
  licom_phone: phoneField(`Enter the ${ra.value.licom.short} mobile number.`),
}).superRefine((value, context) => {
  // One RA per building per period (the year of the assessment date), said before the API
  // does. A Structural change may follow in the same period once that period's RA is final.
  const year = raPeriodOf(value.assessment_date)
  const same = year && detail.value && detail.value.id === value.location_id ? detail.value.assessments.filter((row) => row.period_year === year) : []
  const open = same.find((row) => row.status !== 'approved')
  const refOf = (row: RaAssessmentSummary) => row.ref_no ?? `#${row.id}`
  if (same.length && value.reason !== RA_CUSTOM_DUE_REASON) {
    context.addIssue({ code: 'custom', path: ['assessment_date'], message: `This ${ra.value.location.lower} already has an RA for ${year} (${refOf(same[0]!)}). Pick a date in another year, or open that RA. Only a structural change can follow a final RA in the same year.` })
  } else if (open) {
    context.addIssue({ code: 'custom', path: ['assessment_date'], message: `The RA for ${year} (${refOf(open)}) isn't final yet. A structural change can start once it is final.` })
  }
  // As SCCA's New application: a New building can be back-dated, not to an earlier year.
  const outside = raAssessmentDateProblem(value.assessment_date)
  if (outside) context.addIssue({ code: 'custom', path: ['assessment_date'], message: outside })
  // Like SCCA's System change: a structural change picks its renewal date within the configured period.
  const period = renewalPeriod.value
  if (value.reason !== RA_CUSTOM_DUE_REASON || !value.assessment_date) return
  if (!value.due_date) {
    context.addIssue({ code: 'custom', path: ['due_date'], message: `Enter the renewal due date. It can be sooner than ${period}.` })
  } else if (value.due_date < value.assessment_date) {
    context.addIssue({ code: 'custom', path: ['due_date'], message: 'Cannot be before the assessment date.' })
  } else if (value.due_date > parseDate(value.assessment_date).add({ months: renewalMonths.value }).toString()) {
    context.addIssue({ code: 'custom', path: ['due_date'], message: `Cannot be later than ${renewalPeriod.value} after the assessment date.` })
  }
}))
type State = Omit<z.infer<typeof schema.value>, 'lic_user_id' | 'licom_user_id' | 'reason'> & {
  lic_user_id: number | null
  licom_user_id: number | null
  reason: RaReason | undefined
}
type Member = 'lic' | 'licom'
const MEMBERS: Member[] = ['lic', 'licom']
/** The members picked (and copied from the last RA): the LICOM. */
const TEAM_PICKED: Member[] = ['licom']

const state = reactive<State>({
  location_id: initialLocation as number,
  assessment_date: today('Asia/Jakarta').toString(),
  reason: undefined,
  due_date: null,
  lic_user_id: null,
  lic_phone: '',
  licom_user_id: null,
  licom_phone: '',
})
/** The picked users, for the pickers' labels and their mobile numbers. The LIC is the person
 *  making the RA, with their mobile number from their profile. */
const users = reactive<Record<Member, RaUserRef | null>>({ lic: null, licom: null })
const { data: profile } = useProfile()
watch(() => user.value, (me) => {
  users.lic = me ? { id: me.id, name: me.name, email: me.email, job_title: me.job_title } : null
  state.lic_user_id = me?.id ?? null
}, { immediate: true })
watch(() => profile.value?.mobile_phone, (mobile) => {
  if (raPhoneOrEmpty(mobile) && !state.lic_phone.trim()) state.lic_phone = raPhoneOrEmpty(mobile)
}, { immediate: true })

const assessmentDate = computed({
  get: () => state.assessment_date ? parseDate(state.assessment_date) : undefined,
  set: (value: CalendarDate | null | undefined) => {
    state.assessment_date = value ? value.toString() : ''
  },
})

/** Whether a building can be assessed for a reason (the API checks the same). New building is
 *  a building's first RA; an Annual review or a Structural change follows its final RA. */
function fits(reason: RaReason | undefined, location: RaLocation | undefined) {
  if (!reason || !location) return true
  if (reason === 'new_building') return location.assessment_count === 0
  return Boolean(location.final_assessment)
}
const chosen = computed(() => locations.value?.items.find((item) => item.id === state.location_id))
/** As SCCA's access scope: outside BCM, an Annual review or a Structural change picks only the
 *  buildings an access rule opens (RA configuration > Access scope). Null: every building. */
const scopedIds = ref<Set<number> | null>(null)
/** As SCCA's rule, from the API: why a building with a final RA can't be picked for the reason
 *  (another RA of it is open; a Structural change when its renewal is overdue). */
const problems = ref<Record<string, string>>({})
watch(() => [state.reason, ra.value.kind] as const, async ([reason, kind]) => {
  scopedIds.value = null
  problems.value = {}
  if (reason !== 'annual_review' && reason !== 'structural_change') return
  try {
    const scope = await raApi.locationScope(kind, reason)
    if (state.reason !== reason) return
    scopedIds.value = scope.all ? null : new Set(scope.ids)
    problems.value = scope.problems ?? {}
  } catch {
    scopedIds.value = null
  }
}, { immediate: true })
function inScope(location: RaLocation) {
  return !scopedIds.value || scopedIds.value.has(location.id)
}
/** As SCCA's application lookup: only the buildings the reason fits (and the one picked); one
 *  the rule refuses shows greyed out with the reason. */
const locationItems = computed(() =>
  (locations.value?.items ?? [])
    .filter((location) => location.id === state.location_id || (fits(state.reason, location) && inScope(location)))
    .map((location) => {
      const problem = problems.value[String(location.id)]
      const about = [location.code, ra.value.hasRegion ? location.region : location.address].filter(Boolean).join(' · ')
      return {
        label: location.name,
        value: location.id,
        description: problem ? [location.code, problem].filter(Boolean).join(' · ') : about || undefined,
        disabled: Boolean(problem) && location.id !== state.location_id,
      }
    }),
)
/** Why the picked building can't take the reason (the API refuses it too). */
const pickedProblem = computed(() => (state.location_id ? problems.value[String(state.location_id)] ?? null : null))
const locationHelp = computed(() => {
  const { lower, lowerPlural } = ra.value.location
  if (state.reason === 'new_building') return `Only ${lowerPlural} without an RA yet.`
  const scoped = scopedIds.value ? ` Only the ${lowerPlural} your access scope opens.` : ''
  if (state.reason === 'annual_review') return `Only ${lowerPlural} with a final RA to renew, while no other RA of it is open.${scoped}`
  if (state.reason === 'structural_change') return `The ${lower} that changed: one with a final RA, while no other RA of it is open and its renewal isn't overdue. It can follow a final RA in the same period.${scoped}`
  return `The ${lower} to assess. One assessment per ${lower} per period.`
})

/** The chosen building with its RAs, newest first. */
const detail = ref<RaLocationDetail | null>(null)
/** Its most recent RA: the new one starts from it (team, ratings, signers), as SCCA copies. */
const previous = computed<RaAssessmentSummary | null>(() => detail.value?.assessments[0] ?? null)
/** Assessment windows, as SCCA's: each reason says its window today. A closed one stays
 *  selectable, because BCM Admin may have opened the building with a window exception (the API
 *  checks). */
const { data: windowsToday, refresh: refreshWindows } = useRaWindows(() => ra.value.kind)
onActivated(() => refreshWindows())
const reasonWindow = (code: string | null | undefined) => windowsToday.value?.reasons.find((row) => row.code === code)
const reasonItems = computed(() => RA_REASONS.map((reason) => ({
  label: reason.label,
  value: reason.value,
  description: windowReasonText(reasonWindow(reason.value)),
})))
const reasonNote = computed(() => windowReasonNote(reasonWindow(state.reason), ra.value.location.lower))
/** The picked users copied from the previous RA, cleared again if the building changes. */
const prefilled = ref<Partial<Record<Member, { user: RaUserRef, phone: string }>>>({})

function clearPrefill() {
  for (const member of TEAM_PICKED) {
    const filled = prefilled.value[member]
    if (filled && state[`${member}_user_id`] === filled.user.id) {
      state[`${member}_user_id`] = null
      users[member] = null
      if (state[`${member}_phone`] === filled.phone) state[`${member}_phone`] = ''
    }
  }
  prefilled.value = {}
}

async function prefillTeam(source: RaAssessmentSummary) {
  const full = await raApi.get(source.id)
  if (previous.value?.id !== source.id) return
  const filled: typeof prefilled.value = {}
  // The LIC stays the person making the RA; their own number comes along when they were the LIC.
  if (full.lic_user?.id === state.lic_user_id && full.lic_phone && !state.lic_phone.trim()) {
    state.lic_phone = full.lic_phone
  }
  for (const member of TEAM_PICKED) {
    const user = full[`${member}_user`]
    if (!user || state[`${member}_user_id`]) continue
    state[`${member}_user_id`] = user.id
    users[member] = user
    const phone = full[`${member}_phone`] ?? ''
    if (!state[`${member}_phone`].trim()) state[`${member}_phone`] = phone
    filled[member] = { user, phone }
  }
  prefilled.value = filled
}

watch(() => state.location_id, async (id) => {
  clearPrefill()
  detail.value = null
  if (!id) return
  try {
    const loaded = await raApi.getLocation(id)
    if (state.location_id !== id) return
    detail.value = loaded
    // Opened from a building page: the usual reason, renewing its final RA or its first RA.
    if (!state.reason) {
      const hasFinal = loaded.assessments.some((row) => row.status === 'approved')
      state.reason = hasFinal ? 'annual_review' : loaded.assessments.length ? undefined : 'new_building'
    }
    if (previous.value) await prefillTeam(previous.value)
  } catch {
    detail.value = null
  }
}, { immediate: true })

// As SCCA: a reason the picked building doesn't fit asks first, then clears the building; or
// the reason stays as it was.
let reverting = false
watch(() => state.reason, async (reason, before) => {
  if (reverting) {
    reverting = false
    return
  }
  const location = chosen.value
  if (!before || !location || fits(reason, location)) return
  const noun = ra.value.location.lower
  const why = reason === 'new_building'
    ? `${location.name} already has an RA${location.latest_assessment?.ref_no ? ` (${location.latest_assessment.ref_no})` : ''}, so it isn't a new ${noun}.`
    : `${location.name} has no final RA yet.`
  const ok = await confirm({
    title: 'Change the reason?',
    description: `${why} The ${noun} you picked is cleared.`,
    confirmLabel: 'Change reason',
  })
  if (!ok) {
    reverting = true
    state.reason = before
    return
  }
  state.location_id = undefined as unknown as number
})

/** A new building waiting for approval: its RA can be made, and the building approver signs it
 *  too (when RA configuration has that step). */
const pickedWaiting = computed(() => Boolean(
  detail.value && detail.value.approval?.status === 'pending' && detail.value.approval.action !== 'deactivate',
))

/** What the picked building already has, as SCCA's note on the picked application. */
const pickedNote = computed(() => {
  if (!state.location_id || !detail.value) return null
  if (pickedProblem.value) {
    const reason = RA_REASONS.find((item) => item.value === state.reason)?.label ?? 'This reason'
    return {
      color: 'error' as const,
      title: `${reason} isn't possible for this ${ra.value.location.lower}`,
      description: `${pickedProblem.value} Pick another ${ra.value.location.lower} or reason.`,
    }
  }
  const last = previous.value
  const noun = ra.value.location.lower
  if (!last) {
    return {
      color: 'info' as const,
      title: `No RA yet for this ${noun}`,
      description: `Pick the ${ra.value.licom.short} below. The hazards are rated from scratch.`,
    }
  }
  const ref = [last.ref_no, last.assessment_date ? formatDate(last.assessment_date) : null].filter(Boolean).join(', ')
  const copied = `Copied the assessment details from its last RA${ref ? ` (${ref})` : ''}. Approvals start over.`
  if (last.status !== 'approved') {
    return {
      color: 'warning' as const,
      title: `This ${noun} already has an RA ${raStatus[last.status].label.toLowerCase()}`,
      description: `${copied} Check with its ${ra.value.lic.short} before starting another one.`,
    }
  }
  return {
    color: 'info' as const,
    title: `Existing ${noun}`,
    description: state.reason === 'annual_review'
      ? `${copied} An annual review rates every hazard from scratch.`
      : `${copied} Check each rating and change anything that is different now.`,
  }
})

const dueDate = computed(() => {
  if (!state.assessment_date) return null
  const date = parseDate(state.assessment_date).add({ months: renewalMonths.value })
  return date.toString()
})
/** As SCCA: every other field waits for the reason. */
const noReason = computed(() => !state.reason)
/** Structural change picks its renewal date (like SCCA's System change). */
const customDue = computed(() => state.reason === RA_CUSTOM_DUE_REASON)
const standardRenewal = computed(() => state.reason === 'new_building' || state.reason === 'annual_review')
const chosenDue = computed({
  get: () => state.due_date ? parseDate(state.due_date) : undefined,
  set: (value: CalendarDate | null | undefined) => {
    state.due_date = value ? value.toString() : null
  },
})

// --- New building, entered here ---------------------------------------------------------------

/** An empty building of this kind: what the profile forms start from. */
const blankLocation = computed<RaLocationDetail>(() => ({
  id: 0,
  kind: ra.value.kind,
  name: '',
  region: null,
  address: null,
  latitude: null,
  longitude: null,
  is_active: true,
  assessment_count: 0,
  latest_assessment: null,
  updated_at: '',
  can_delete: false,
  assessments: [],
  contacts: [],
  occupants: [],
  occupant_summary: { units: 0, employees: 0, with_bcp: 0, with_alternate_site: 0 },
  recovery_team: [],
  call_tree: [],
  created_by: null,
  updated_by: null,
}))
const occupantsDraft = ref<RaLocationDetail>(blankLocation.value)
watch(() => ra.value.kind, () => {
  occupantsDraft.value = blankLocation.value
})

const locationForm = useTemplateRef('locationForm')
const mapTab = useTemplateRef('mapTab')
const contactsForm = useTemplateRef('contactsForm')
const teamForm = useTemplateRef('teamForm')
const callTreeForm = useTemplateRef('callTreeForm')
/** The map's side card names the building as it is typed, and its map shows the zip code. */
const mapLocation = computed<RaLocationDetail>(() => ({
  ...blankLocation.value,
  name: locationForm.value?.state.name.trim() || `New ${ra.value.location.lower}`,
  address: locationForm.value?.state.address.trim() || null,
  zip_code: locationForm.value?.state.zip_code || null,
}))
/** The pin placed on the Map tab, which the contacts look around. */
const draftPin = computed(() => mapTab.value?.pin ?? null)
/** The city typed or picked on the Details tab, which the contacts list places of without a pin. */
const draftCity = computed(() => ({
  province: locationForm.value?.state.province ?? null,
  city: locationForm.value?.state.city ?? null,
  regencyCode: locationForm.value?.state.regency_code ?? null,
}))

/** The six tabs, as an RA has them; Hazards and Result and sign-off open once it is created. */
const LOCKED: RaTab[] = ['hazards', 'result']
const tab = computed<RaTab>(() => {
  const value = raTabOf(route.query.tab)
  return value && !LOCKED.includes(value) ? value : 'details'
})
function selectTab(value: string | number) {
  void router.replace({ query: { ...route.query, tab: String(value) } })
}
// Nearby places are suggested once Location and contacts has been opened: nothing the user hasn't
// seen is saved with the building.
const contactsSeen = ref(false)
watch(tab, (value) => {
  if (value === 'location') contactsSeen.value = true
}, { immediate: true })

/** What each tab still needs, after the user tried to create (new building only; the header
 *  fields of any other RA show their messages on Details). */
const missing = reactive<Record<RaTab, number>>({ details: 0, location: 0, occupants: 0, recovery: 0, hazards: 0, result: 0 })
const TAB_ITEMS: { label: string, value: RaTab, icon: string, slot: RaTab }[] = [
  { label: 'Details', value: 'details', icon: 'i-lucide-file-text', slot: 'details' },
  { label: 'Location and contacts', value: 'location', icon: 'i-lucide-map-pin', slot: 'location' },
  { label: 'Occupants', value: 'occupants', icon: 'i-lucide-users', slot: 'occupants' },
  { label: 'Recovery', value: 'recovery', icon: 'i-lucide-life-buoy', slot: 'recovery' },
  { label: 'Hazards', value: 'hazards', icon: 'i-lucide-list-checks', slot: 'hazards' },
  { label: 'Result and sign-off', value: 'result', icon: 'i-lucide-badge-check', slot: 'result' },
]
// Hazards and Result and sign-off stay hidden until the assessment is created.
const tabItems = computed(() => TAB_ITEMS.filter((item) => !LOCKED.includes(item.value) && (ra.value.hasLcp || (item.value !== 'occupants' && item.value !== 'recovery'))).map((item) => {
  const count = missing[item.value]
  return {
    ...item,
    ...(count ? { badge: { label: String(count), color: 'error' as const, variant: 'subtle' as const } } : {}),
  }
}))

// The building's tabs after the building is picked: its own forms, as on an RA.
const recoverySection = ref<'team' | 'call_tree'>('team')

/** Where the Building group and the name of the form below sit in the Details card. */
const slotId = useId()
const buildingSlot = `ra-new-building-${slotId}`
const nameSlot = `ra-new-name-${slotId}`
const previousFinal = computed(() => (detail.value?.assessments ?? [])
  .filter((row) => row.status === 'approved')
  .toSorted((a, b) => (b.approved_at ?? '').localeCompare(a.approved_at ?? '') || b.id - a.id)[0] ?? null)

/** The new building and its profile from the tabs, or null. Every tab is checked, so each shows
 *  its messages and a count of what is missing; the first tab with a problem opens. */
async function collectBuilding() {
  const lcp = ra.value.hasLcp
  const location = await locationForm.value?.collect()
  const pin = mapTab.value?.collect()
  const contacts = contactsForm.value?.collect()
  const team = lcp ? teamForm.value?.collect() : []
  const callTree = lcp ? callTreeForm.value?.collect() : []
  const pinned = Boolean(pin && pin.latitude !== null && pin.longitude !== null)
  missing.details += location ? 0 : Math.max(locationForm.value?.errorCount ?? 0, 1)
  missing.location = (pinned ? 0 : 1) + (contacts ? 0 : 1)
  missing.recovery = (team ? 0 : 1) + (callTree ? 0 : 1)
  if (!location || !pin || !pinned || !contacts || !team || !callTree) return null
  return {
    location: { ...location, ...pin },
    contacts,
    occupants: lcp ? occupantsDraft.value.occupants.map(({ seq: _seq, critical_rating: _rating, ...occupant }) => occupant) : [],
    recovery_team: team,
    call_tree: callTree,
  }
}

/** The name the new building is typed with, for the confirmation. */
const typedName = computed(() => locationForm.value?.state.name.trim() || '')

const submitting = ref(false)
const { $posthog } = useNuxtApp()

/** Checks every tab. Returns what the API needs, or null (the problems show on the tabs). */
async function check() {
  for (const key of Object.keys(missing) as RaTab[]) missing[key] = 0
  const header = await form.value?.validate({ silent: true })
  if (!header) missing.details = Math.max(form.value?.errors?.length ?? 0, 1)
  const building = newBuilding.value ? await collectBuilding() : undefined
  if (!header || building === null) {
    const first = (['details', 'location', 'occupants', 'recovery'] as const).find((key) => missing[key] > 0)
    if (first) await router.replace({ query: { ...route.query, tab: first } })
    return null
  }
  return { building }
}

/** Create assessment: check every tab, ask, then create (a new building with its RA in one go). */
async function startCreate() {
  formError.value = null
  const checked = await check()
  if (!checked) {
    formError.value = 'Some fields need attention. Check the tabs marked in red.'
    return
  }
  const ok = await confirm({
    title: 'Create assessment?',
    description: checked.building
      ? `${typedName.value} is added as a new ${ra.value.location.lower} waiting for approval, with a draft RA.`
      : `A draft RA is created for ${chosen.value?.name ?? `this ${ra.value.location.lower}`}.`,
    confirmLabel: 'Create assessment',
  })
  if (!ok) return
  submitting.value = true
  try {
    if (checked.building) await createWithBuilding(checked.building)
    else await createForBuilding()
  } finally {
    submitting.value = false
  }
}

async function createWithBuilding(building: NonNullable<Awaited<ReturnType<typeof collectBuilding>>>) {
  try {
    const created = await raApi.createWithBuilding({
      ...building,
      period_year: raPeriodOf(state.assessment_date) ?? new Date().getFullYear(),
      assessment_date: state.assessment_date,
      lic_phone: state.lic_phone.trim(),
      licom_user_id: state.licom_user_id ?? undefined,
      licom_phone: state.licom_phone.trim(),
    })
    $posthog?.capture('ra_assessment_created', { kind: ra.value.kind, created_with_building: true })
    toast.add({ title: 'Assessment created', color: 'success', icon: 'i-lucide-circle-check' })
    await navigateTo(raPath(ra.value.kind, 'manage', created.id), { replace: true })
  } catch (error) {
    const errors = apiFieldErrors(error)
    const own = errors.filter((item) => item.name?.startsWith('location.')).map((item) => ({ ...item, name: item.name!.slice('location.'.length) }))
    locationForm.value?.setErrors(own)
    if (own.length) {
      missing.details += own.length
      await router.replace({ query: { ...route.query, tab: 'details' } })
    }
    form.value?.setErrors(raHeaderErrors(errors.filter((item) => !item.name?.includes('.'))))
    formError.value = raErrorText(error, { lic: ra.value.lic.short, licom: ra.value.licom.short })
  }
}

async function createForBuilding() {
  try {
    const created = await raApi.create({
      location_id: state.location_id!,
      // The RA period is the year of the assessment date.
      period_year: raPeriodOf(state.assessment_date) ?? new Date().getFullYear(),
      assessment_date: state.assessment_date,
      reason: state.reason,
      ...(customDue.value ? { due_date: state.due_date } : {}),
      // As SCCA: always from the building's last RA, when it has one.
      copy_from_id: previous.value?.id ?? null,
      lic_phone: state.lic_phone.trim(),
      licom_user_id: state.licom_user_id ?? undefined,
      licom_phone: state.licom_phone.trim(),
    })
    $posthog?.capture('ra_assessment_created', { kind: ra.value.kind, created_with_building: false })
    toast.add({ title: 'Assessment created', color: 'success', icon: 'i-lucide-circle-check' })
    await navigateTo(raPath(ra.value.kind, 'manage', created.id), { replace: true })
  } catch (error) {
    form.value?.setErrors(raHeaderErrors(apiFieldErrors(error)))
    formError.value = raErrorText(error, { lic: ra.value.lic.short, licom: ra.value.licom.short })
  }
}
</script>

<template>
  <AppPage
    :title="`New ${ra.title} assessment`"
    :crumbs="[{ label: ra.title, to: raPath(ra.kind, 'monitoring') }, { label: 'Manage', to: raPath(ra.kind, 'manage') }, { label: 'New assessment' }]"
  >
    <template #actions>
      <UButton
        color="neutral"
        variant="outline"
        icon="i-lucide-file-spreadsheet"
        label="Import from Excel"
        @click="importOpen = true"
      />
      <UButton
        label="Create assessment"
        :loading="submitting"
        @click="startCreate"
      />
    </template>
    <RaWindowStatus
      class="mb-6 max-w-6xl"
      closed-only
    />
    <UAlert
      v-if="formError"
      class="mb-6 max-w-6xl"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Couldn't create the assessment"
      :description="formError"
      :ui="{ description: 'whitespace-pre-line' }"
    />

    <UTabs
      :model-value="tab"
      :items="tabItems"
      :content="false"
      variant="link"
      class="mb-6 max-w-6xl"
      @update:model-value="selectTab"
    />

    <div
      v-show="tab === 'details'"
      class="grid max-w-6xl items-start gap-6"
      :class="formula?.how_ra_works_en ? 'lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]' : ''"
    >
      <UForm
        ref="form"
        :schema="schema"
        :state="state"
        class="space-y-6"
        @submit.prevent="startCreate"
      >
        <UCard>
          <template #header>
            <h2 class="text-lg font-semibold">
              Building details
            </h2>
          </template>
          <!-- As SCCA: the reason first (the select half width, its help the full row); the other
               fields stay disabled until a reason is chosen. -->
          <UFormField
            label="Reason for assessment"
            name="reason"
            required
            :help="raReasonHelp(state.reason, renewalMonths)"
          >
            <USelect
              v-model="state.reason"
              :items="reasonItems"
              placeholder="Select a reason"
              class="w-full sm:w-[calc(50%-0.5rem)]"
              aria-label="Reason for assessment"
            />
          </UFormField>
          <UAlert
            v-if="reasonNote"
            class="mt-4"
            :color="reasonNote.color"
            variant="subtle"
            :icon="reasonNote.icon"
            :title="reasonNote.title"
            :description="reasonNote.description"
            data-testid="reason-window"
          />
          <fieldset
            :disabled="noReason"
            class="mt-4 grid min-w-0 items-start gap-4 sm:grid-cols-2"
            :class="noReason ? 'opacity-60' : ''"
          >
            <UFormField
              v-if="!newBuilding"
              class="sm:col-span-2"
              :label="`${capitalize(ra.location.lower)} name`"
              name="location_id"
              required
              :help="locationHelp"
            >
              <USelectMenu
                v-model="state.location_id"
                value-key="value"
                :items="locationItems"
                :placeholder="`Choose a ${ra.location.lower}`"
                class="w-full"
              />
            </UFormField>
            <!-- A new building is typed here: the name, then the Building group of the form
                 below (organization, capacity, address). -->
            <div
              v-if="newBuilding"
              :id="nameSlot"
              class="min-w-0 sm:col-span-2"
            />
            <div
              v-if="newBuilding"
              :id="buildingSlot"
              class="min-w-0 sm:col-span-2"
            />
            <!-- As SCCA's note on a picked application: what the building's last RA is, and that
                 the new one starts from it. -->
            <UAlert
              v-if="pickedNote"
              class="sm:col-span-2"
              :color="pickedNote.color"
              variant="subtle"
              :icon="pickedNote.color === 'error' ? 'i-lucide-circle-alert' : pickedNote.color === 'warning' ? 'i-lucide-triangle-alert' : 'i-lucide-history'"
              :title="pickedNote.title"
              :description="pickedNote.description"
              data-testid="building-note"
            />
            <UAlert
              v-if="pickedWaiting"
              class="sm:col-span-2"
              color="warning"
              variant="subtle"
              icon="i-lucide-hourglass"
              :title="`This ${ra.location.lower} is waiting for approval`"
              description="Its RA can be made now. Submitted while it waits, the RA is signed by the building approver first, before the other signers."
              data-testid="building-waiting-note"
            />
            <RaPreviousFinal
              v-if="previousFinal"
              :final="previousFinal"
            />
            <UFormField
              label="Assessment date"
              name="assessment_date"
              required
              :help="raPeriodOf(state.assessment_date) ? `RA period ${raPeriodOf(state.assessment_date)}, the year of this date.` : undefined"
            >
              <DatePicker
                v-model="assessmentDate"
                :min="dateRange.min"
                :max="dateRange.max"
              />
            </UFormField>
            <UFormField
              v-if="customDue"
              label="Renewal due date"
              name="due_date"
              required
              :help="`Standard renewal is ${renewalPeriod} after the assessment. A structural change can be sooner.`"
            >
              <DatePicker
                v-model="chosenDue"
                :min="assessmentDate"
                :max="assessmentDate?.add({ months: renewalMonths })"
              />
            </UFormField>
            <UFormField
              v-else-if="dueDate && standardRenewal"
              label="Renewal due date"
              name="due_date"
              :help="`Renewal is due ${renewalPeriod} after the assessment date.`"
            >
              <template #label>
                <span class="invisible">Renewal due date</span>
              </template>
              <div
                class="h-9"
                aria-hidden="true"
              />
            </UFormField>
            <!-- As SCCA's Assessor: below the assessment date, the person creating it. -->
            <UFormField
              label="Assessor"
              class="sm:col-start-1"
              name="assessor"
              help="Filled with the person who creates the assessment."
            >
              <UInput
                :model-value="user?.name ?? ''"
                disabled
                class="w-full"
              />
            </UFormField>
          </fieldset>
        </UCard>

        <UCard>
          <template #header>
            <h2 class="text-lg font-semibold">
              Location incident team
            </h2>
            <p class="text-sm text-muted">
              Who leads the response at this {{ ra.location.lower }}. You are the {{ ra.lic.short }}, as the assessor. Pick the {{ ra.licom.short }} from the BCM Tools users.
            </p>
          </template>
          <fieldset
            :disabled="noReason"
            class="space-y-4"
            :class="noReason ? 'opacity-60' : ''"
          >
            <fieldset
              v-for="member in MEMBERS"
              :key="member"
              class="space-y-3"
            >
              <legend class="text-sm font-medium text-highlighted">
                {{ ra[member].label }}
                <span
                  v-if="ra[member].hint"
                  class="block text-xs font-normal text-muted"
                >{{ ra[member].hint }}</span>
              </legend>
              <RaTeamMember
                v-model:user-id="state[`${member}_user_id`]"
                v-model:user="users[member]"
                v-model:phone="state[`${member}_phone`]"
                :member="member"
                :label="ra[member].label"
                :short-label="ra[member].short"
                :phone-label="`${ra[member].short} mobile number`"
                :fixed="member === 'lic'"
              />
            </fieldset>
          </fieldset>
        </UCard>
      </UForm>

      <RaHowItWorks :text="formula?.how_ra_works_en" />
    </div>

    <!-- Outside the form above: the new building's forms have a state of their own. The Building
         group lands in the Details card; the rest are the tabs. -->
    <template v-if="newBuilding">
      <RaLocationForm
        ref="locationForm"
        draft
        embedded
        kind-locked
        :building-target="`#${buildingSlot}`"
        :name-target="`#${nameSlot}`"
      />
      <div
        v-show="tab === 'location'"
        class="max-w-6xl space-y-6"
      >
        <RaLocationMapTab
          ref="mapTab"
          draft
          :location="mapLocation"
        />
        <RaContactsForm
          ref="contactsForm"
          draft
          :location="blankLocation"
          :pin="draftPin"
          :city="draftCity"
          :suggest="contactsSeen"
        />
      </div>
      <div
        v-if="ra.hasLcp"
        v-show="tab === 'occupants'"
        class="max-w-6xl"
      >
        <RaOccupantsTab
          draft
          :location="occupantsDraft"
          @saved="(next) => (occupantsDraft = next)"
        />
      </div>
      <div
        v-if="ra.hasLcp"
        v-show="tab === 'recovery'"
        class="max-w-6xl"
      >
        <RaSectionLayout
          v-model="recoverySection"
          label="Recovery"
          :items="[
            { value: 'team', label: 'Location recovery team' },
            { value: 'call_tree', label: 'Call tree' },
          ]"
        >
          <template #header>
            <h2 class="font-semibold text-highlighted">
              {{ recoverySection === 'team' ? 'Location recovery team' : 'Call tree' }}
            </h2>
          </template>
          <!-- Both stay mounted, so what is typed survives switching sections. -->
          <div v-show="recoverySection === 'team'">
            <RaGroupedRowsForm
              ref="teamForm"
              draft
              :groups="RA_RECOVERY_TEAMS"
              group-key="team"
              :lead="RA_TEAM_LEAD"
              :fields="RA_TEAM_FIELDS"
              :initial="[]"
              item-label="member"
              save-label="Save recovery team"
              saved-message="Recovery team saved"
              error-title="Check the recovery team"
            />
          </div>
          <div v-show="recoverySection === 'call_tree'">
            <RaGroupedRowsForm
              ref="callTreeForm"
              draft
              :groups="raCallTreeGroups(ra.kind)"
              group-key="level"
              :lead="raCallTreeLead(ra.kind)"
              :fields="RA_CALL_TREE_FIELDS"
              :initial="[]"
              item-label="contact"
              save-label="Save call tree"
              saved-message="Call tree saved"
              error-title="Check the call tree"
            />
          </div>
        </RaSectionLayout>
      </div>
    </template>
    <!-- A building already in the list: its own data, read-only here (it is edited on its page,
         or on the RA once this is created). -->
    <template v-else>
      <div
        v-for="part in (['location', 'occupants', 'recovery'] as const)"
        v-show="tab === part"
        :key="part"
        class="max-w-6xl"
      >
        <RaBuildingTab
          v-if="state.location_id && tab === part"
          :part="part"
          :location-id="state.location_id"
          :editable="false"
        />
        <p
          v-else-if="tab === part"
          class="text-sm text-muted"
        >
          Choose the {{ ra.location.lower }} on Details first.
        </p>
      </div>
    </template>
    <RaImportModal
      v-model:open="importOpen"
      :kind="ra.kind"
    />
  </AppPage>
</template>
