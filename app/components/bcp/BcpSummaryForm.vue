<script setup lang="ts">
import type { PickedUser } from '~/components/UserPicker.vue'
import type { BcpPerson, BcpPlan, BcpSignoff, BcpStep } from '~/composables/useBcp'

/**
 * The Summary BIA tab, as the production BCP: Reference (BIA), Request information (the BCP name
 * is the one field to fill), General information with the BCM coordinators, and the business
 * functions of the BIA with their category. Saved with "Save summary" (form `bcp-form-summary`).
 * It also holds the optional attachment (saved at once) and the Sign-off steps, whose signers the
 * coordinator picks before Submit (D46).
 */
const props = defineProps<{ plan: BcpPlan, showBiaLink?: boolean }>()
const emit = defineEmits<{ saved: [plan: BcpPlan], attachment: [plan: BcpPlan] }>()
const dirty = inject(bcpDirtyKey, ref(false))
const saving = inject(bcpSavingKey, ref(false))
const toast = useToast()

type Signers = Record<string, number | null>
function signersOf(plan: BcpPlan): Signers {
  return Object.fromEntries(plan.steps.filter((step) => step.pickable).map((step) => [step.code, step.user?.id ?? null]))
}
function peopleOf(plan: BcpPlan): Record<string, PickedUser | null> {
  return Object.fromEntries(plan.steps.filter((step) => step.pickable).map((step) => [
    step.code,
    step.user ? { id: step.user.id, display_name: step.user.display_name, email: step.user.email, job_title: step.user.job_title, department: null } : null,
  ]))
}
const name = ref(props.plan.name)
const signers = ref<Signers>(signersOf(props.plan))
const people = ref(peopleOf(props.plan))
// Only a save (a new revision) resets the form: an uploaded attachment keeps unsaved edits.
watch(() => props.plan.revision, () => {
  name.value = props.plan.name
  signers.value = signersOf(props.plan)
  people.value = peopleOf(props.plan)
})
const changed = computed(() =>
  name.value !== props.plan.name || JSON.stringify(signers.value) !== JSON.stringify(signersOf(props.plan)),
)
watch(changed, (value) => {
  dirty.value = value
}, { immediate: true })
const submitted = computed<BcpSignoff[]>(() => props.plan.signoffs)
const signoffStatus = bcpSignoffStatus
const error = ref<string | null>(null)

const nameError = ref<string | null>(null)
// What Submit still needs here (useBcpMissing): the name while it is empty, and a signer step's
// problem until another signer is picked. The server's text starts with the step's title.
const { text: missingText, whileEmpty } = useBcpMissing(() => props.plan, 'summary')
const nameIssue = computed(() => nameError.value ?? whileEmpty('summary.name', name.value, 'Enter the BCP name.'))
function signerIssue(step: BcpStep) {
  const found = missingText(`signer.${step.code}`)
  if (!found) return undefined
  if (step.pickable && signers.value[step.code] !== (signersOf(props.plan)[step.code] ?? null)) return undefined
  const prefix = `${bcpTitle(step)}: `
  return found.startsWith(prefix) ? bcpInlineText(found.slice(prefix.length)) : 'Choose the signer.'
}
async function submit() {
  if (!props.plan.permissions.can_edit) return
  nameError.value = name.value.trim() ? null : 'Enter the BCP name.'
  if (nameError.value) return
  error.value = null
  saving.value = true
  try {
    const saved = await bcpApi.saveSummary(props.plan.id, { revision: props.plan.revision, name: name.value.trim(), signoff_users: signers.value })
    emit('saved', saved)
    toast.add({ title: 'Summary saved', color: 'success', icon: 'i-lucide-circle-check' })
  } catch (failure) {
    error.value = bcpErrorText(failure)
  } finally {
    saving.value = false
  }
}

const coordinators = computed(() => [
  { title: 'BCM coordinator', person: props.plan.coordinator },
  { title: 'Alt. BCM coordinator', person: props.plan.alternate },
] as { title: string, person: BcpPerson | null }[])
const category = (value: string | null) => (value && value in biaCategory ? value : 'na') as keyof typeof biaCategory

// Ketua RTF/IMT are changed in Crisis teams (D79); unsaved summary edits are confirmed first.
const route = useRoute()
const router = useRouter()
async function goToTeams() {
  if (dirty.value && !(await confirm({
    title: 'Discard unsaved changes?',
    description: 'Your unsaved edits on this tab will be lost.',
    confirmLabel: 'Discard changes',
    destructive: true,
  }))) return
  dirty.value = false
  await router.replace({ query: { ...route.query, tab: 'teams' } })
}

// A function the latest BIA no longer has stays, marked, until the coordinator removes it (D66).
const confirm = useConfirm()
const canRemove = computed(() => props.plan.permissions.can_edit && props.plan.functions.some((fn) => !fn.in_bia))
const removing = ref<number | null>(null)
async function removeFunction(fn: BcpPlan['functions'][number]) {
  const ok = await confirm({
    title: `Remove ${fn.name}?`,
    description: 'Its procedure links and condition fields are removed too.',
    confirmLabel: 'Remove function',
    destructive: true,
  })
  if (!ok) return
  removing.value = fn.id
  try {
    const saved = await bcpApi.removeFunction(props.plan.id, fn.id, props.plan.revision)
    emit('saved', saved)
    toast.add({ title: `${fn.name} removed`, color: 'success', icon: 'i-lucide-circle-check' })
  } catch (failure) {
    toast.add({ title: 'Couldn\'t remove the function', description: bcpErrorText(failure), color: 'error', icon: 'i-lucide-circle-alert', duration: 10000 })
  } finally {
    removing.value = null
  }
}
</script>

<template>
  <form
    id="bcp-form-summary"
    class="space-y-6"
    novalidate
    @submit.prevent="submit"
  >
    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Couldn't save the summary"
      :description="error"
    />
    <div class="grid gap-6 lg:grid-cols-2">
      <UCard>
        <template #header>
          <h2 class="font-semibold text-highlighted">
            Reference (BIA)
          </h2>
        </template>
        <dl class="grid grid-cols-[10rem_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
          <dt class="text-muted">
            Refer BIA
          </dt>
          <dd class="font-mono text-xs">
            <NuxtLink
              v-if="showBiaLink && plan.bia.id && plan.bia.ref_no"
              :to="biaPath('monitoring', plan.bia.id)"
              class="text-primary hover:underline"
            >
              {{ plan.bia.ref_no }}
            </NuxtLink>
            <span v-else>{{ plan.bia.ref_no || '—' }}</span>
          </dd>
          <dt class="text-muted">
            BIA version
          </dt>
          <dd>{{ plan.bia.version ?? '—' }}</dd>
          <dt class="text-muted">
            Final on
          </dt>
          <dd>{{ formatDate(plan.bia.finalised_at) || '—' }}</dd>
        </dl>
      </UCard>
      <UCard>
        <template #header>
          <h2 class="font-semibold text-highlighted">
            Request information
          </h2>
        </template>
        <fieldset
          :disabled="!plan.permissions.can_edit"
          class="space-y-4"
        >
          <dl class="grid grid-cols-[10rem_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
            <dt class="text-muted">
              BCP ID
            </dt>
            <dd class="font-mono text-xs">
              {{ plan.ref_no }}
            </dd>
            <dt class="text-muted">
              BCP version
            </dt>
            <dd>{{ plan.doc_version }}</dd>
            <dt class="text-muted">
              Configuration
            </dt>
            <dd>{{ plan.config.code }}</dd>
          </dl>
          <UFormField
            :id="bcpFieldId('summary.name')"
            label="BCP name"
            name="name"
            required
            :error="nameIssue"
          >
            <UInput
              v-model="name"
              class="w-full"
              maxlength="255"
              placeholder="e.g. BCP Trade Operations 2026"
              aria-label="BCP name"
            />
            <template #hint>
              <FieldCount
                :value="name"
                :max="255"
              />
            </template>
          </UFormField>
        </fieldset>
      </UCard>
    </div>

    <UCard>
      <template #header>
        <h2 class="font-semibold text-highlighted">
          General information
        </h2>
      </template>
      <div class="grid gap-6 lg:grid-cols-2">
        <dl class="grid grid-cols-[10rem_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
          <dt class="text-muted">
            Directorate
          </dt>
          <dd>{{ plan.group.directorate || '—' }}</dd>
          <dt class="text-muted">
            Sub directorate
          </dt>
          <dd>{{ plan.group.sub_directorate || '—' }}</dd>
          <dt class="text-muted">
            Group
          </dt>
          <dd>{{ plan.group.org_group || '—' }}</dd>
        </dl>
        <dl class="grid grid-cols-[10rem_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
          <dt class="text-muted">
            Group description
          </dt>
          <dd class="whitespace-pre-line">
            {{ plan.group.description || '—' }}
          </dd>
        </dl>
        <div
          v-for="block in coordinators"
          :key="block.title"
        >
          <h3 class="mb-2 text-sm font-semibold text-highlighted">
            {{ block.title }}
          </h3>
          <dl class="grid grid-cols-[10rem_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
            <dt class="text-muted">
              NIK
            </dt>
            <dd>{{ block.person?.nik || '—' }}</dd>
            <dt class="text-muted">
              Name
            </dt>
            <dd>{{ block.person?.name || '—' }}</dd>
            <dt class="text-muted">
              Phone
            </dt>
            <dd>{{ block.person?.phone || '—' }}</dd>
            <dt class="text-muted">
              Email
            </dt>
            <dd>{{ block.person?.email || '—' }}</dd>
          </dl>
        </div>
      </div>
    </UCard>

    <BcpAttachmentCard
      :plan="plan"
      @changed="(next) => emit('attachment', next)"
    />

    <UCard :ui="{ body: 'p-0 sm:p-0' }">
      <template #header>
        <h2 class="font-semibold text-highlighted">
          Sign-off
        </h2>
        <p class="mt-1 text-sm text-muted">
          <template v-if="submitted.length">
            As submitted{{ plan.submitted_at ? ` on ${formatDateTime(plan.submitted_at)}` : '' }}. The steps approve the BCP in order.
          </template>
          <template v-else>
            The approval steps of BCP configuration {{ plan.config.code }}. The RTF lead and IMT lead come from Crisis teams; pick the signer of each chosen step before you submit.
          </template>
        </p>
      </template>
      <div class="overflow-x-auto">
        <table class="w-full min-w-[40rem] text-sm">
          <caption class="sr-only">
            Sign-off steps
          </caption>
          <thead class="bg-muted text-left text-xs uppercase text-muted">
            <tr>
              <th class="w-12 px-4 py-2">
                No
              </th>
              <th class="px-3 py-2">
                Step
              </th>
              <th class="w-96 px-4 py-2">
                Signer
              </th>
            </tr>
          </thead>
          <tbody
            v-if="submitted.length"
            class="divide-y divide-default"
          >
            <tr
              v-for="(row, index) in submitted"
              :key="row.code"
            >
              <td class="px-4 py-2 align-top tabular-nums">
                {{ index + 1 }}
              </td>
              <td class="px-3 py-2 align-top">
                {{ bcpStepTitle(plan.steps, row.code, row.title) }}
                <UBadge
                  v-if="row.status"
                  class="ms-1"
                  :color="signoffStatus[row.status]?.color ?? 'neutral'"
                  variant="subtle"
                  size="sm"
                  :label="signoffStatus[row.status]?.label ?? row.status"
                />
                <p
                  v-if="row.note"
                  class="mt-1 text-xs text-muted whitespace-pre-line"
                >
                  {{ row.note }}
                </p>
              </td>
              <td class="px-4 py-2 align-top">
                <p>{{ row.name || '—' }}</p>
                <p
                  v-if="row.position"
                  class="text-xs text-muted"
                >
                  {{ row.position }}
                </p>
                <p
                  v-if="row.on_behalf_by"
                  class="mt-1 text-xs text-muted"
                >
                  On behalf by {{ row.on_behalf_by }}
                  <UButton
                    v-if="row.evidence_attachment_id"
                    :to="bcpEvidenceUrl(plan.id, row.id)"
                    external
                    target="_blank"
                    variant="link"
                    size="xs"
                    class="p-0 ms-1"
                    icon="i-lucide-paperclip"
                    :label="row.evidence_filename || 'Evidence'"
                  />
                </p>
              </td>
            </tr>
          </tbody>
          <tbody
            v-else
            class="divide-y divide-default"
          >
            <tr
              v-for="(step, index) in plan.steps"
              :key="step.code"
            >
              <td class="px-4 py-2 align-top tabular-nums">
                {{ index + 1 }}
              </td>
              <td class="px-3 py-2 align-top">
                {{ bcpTitle(step) }}
                <span
                  v-if="!step.required"
                  class="text-xs text-muted"
                >(optional)</span>
              </td>
              <td
                :id="bcpFieldId(`signer.${step.code}`)"
                class="px-4 py-2 align-top"
              >
                <template v-if="step.pickable">
                  <UFormField :error="signerIssue(step)">
                    <UserPicker
                      v-model="signers[step.code]"
                      :endpoint="bcpSignerEndpoint(step.bcm_role)"
                      permission="bcp.access"
                      :selected="people[step.code]"
                      :disabled="!plan.permissions.can_edit"
                      :aria-label="`Signer of ${bcpTitle(step)}`"
                      @pick="(user) => (people[step.code] = user)"
                    />
                  </UFormField>
                  <p class="mt-1 text-xs text-muted">
                    {{ [
                      'Only users with BCP access.',
                      step.min_level ? `Minimum level ${step.min_level} (BCP configuration › Crisis teams).` : '',
                      step.bcm_role ? `Only users with an active ${bcmRoleLabel(step.bcm_role)} assignment.` : '',
                      step.group !== 'prepared' ? 'Not the BCP\'s coordinator or alternate.' : '',
                    ].filter(Boolean).join(' ') }}
                  </p>
                </template>
                <template v-else-if="step.from_teams">
                  <p>{{ step.user?.display_name || '—' }}</p>
                  <p class="text-xs text-muted">
                    {{ step.user?.job_title ? `${step.user.job_title} · ` : '' }}The team lead in Crisis teams{{ step.min_level ? ` (min. ${step.min_level})` : '' }}.
                    <UButton
                      variant="link"
                      size="xs"
                      class="p-0"
                      label="Change in Crisis teams"
                      @click="goToTeams"
                    />
                  </p>
                </template>
                <template v-else>
                  <p>{{ step.name || '—' }}</p>
                  <p class="text-xs text-muted">
                    {{ step.position ? `${step.position} · ` : '' }}Fixed signer, set by BCM in the BCP configuration.
                  </p>
                  <p
                    v-if="signerIssue(step)"
                    class="mt-1 flex items-start gap-1 text-sm text-error"
                  >
                    <UIcon
                      name="i-lucide-circle-alert"
                      class="mt-0.5 size-4 shrink-0"
                      aria-hidden="true"
                    />
                    {{ signerIssue(step) }}
                  </p>
                </template>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </UCard>

    <UCard :ui="{ body: 'p-0 sm:p-0' }">
      <template #header>
        <h2 class="font-semibold text-highlighted">
          Business functions
        </h2>
        <p class="mt-1 text-sm text-muted">
          From {{ plan.bia.ref_no || 'the BIA' }}, as last copied into this BCP (it changes only through Review and sync). RTO comes from the application's final SCCA.
        </p>
      </template>
      <div class="overflow-x-auto">
        <table class="w-full min-w-[48rem] text-sm">
          <caption class="sr-only">
            Business functions of the BIA
          </caption>
          <thead class="bg-muted text-left text-xs uppercase text-muted">
            <tr>
              <th class="w-12 px-4 py-2">
                No
              </th>
              <th class="px-3 py-2">
                Business function
              </th>
              <th class="px-3 py-2">
                Applications (RTO)
              </th>
              <th class="w-32 px-3 py-2">
                Expected MTD
              </th>
              <th class="w-48 px-4 py-2">
                Category
              </th>
              <th
                v-if="canRemove"
                class="w-12 px-2 py-2"
              >
                <span class="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-default">
            <tr
              v-for="fn in plan.functions"
              :key="fn.id"
            >
              <td class="px-4 py-2 tabular-nums">
                {{ fn.seq }}
              </td>
              <td class="px-3 py-2">
                {{ fn.name }}
                <UBadge
                  v-if="!fn.in_bia"
                  class="ms-1"
                  color="neutral"
                  variant="subtle"
                  size="sm"
                  label="Not in the latest BIA"
                />
              </td>
              <td class="px-3 py-2">
                <span v-if="!fn.apps.length">—</span>
                <span
                  v-for="(app, index) in fn.apps"
                  :key="index"
                  class="block"
                >{{ app.name }} <span class="text-muted">({{ app.rto || '—' }})</span></span>
                <UBadge
                  v-if="fn.rto_over_mtd"
                  class="mt-1"
                  color="warning"
                  variant="subtle"
                  size="sm"
                  icon="i-lucide-triangle-alert"
                  label="RTO > MTD"
                />
              </td>
              <td class="px-3 py-2">
                {{ fn.expected_mtd || '—' }}
              </td>
              <td class="px-4 py-2">
                <StatusBadge
                  :scale="biaCategory"
                  :value="category(fn.category)"
                  size="sm"
                />
              </td>
              <td
                v-if="canRemove"
                class="px-2 py-2"
              >
                <UButton
                  v-if="!fn.in_bia"
                  color="neutral"
                  variant="ghost"
                  size="sm"
                  icon="i-lucide-trash-2"
                  :aria-label="`Remove ${fn.name} from this BCP`"
                  :title="dirty ? 'Save your changes first' : `Remove ${fn.name} from this BCP`"
                  :disabled="dirty || saving"
                  :loading="removing === fn.id"
                  @click="removeFunction(fn)"
                />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </UCard>
  </form>
</template>
