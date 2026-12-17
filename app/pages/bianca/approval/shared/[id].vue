<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { BiaSharedLinkItem, BiaSharedSignoffStep } from '~/composables/useBiaWorkflow'

definePageMeta({ permission: 'bianca.access' })

const route = useRoute()
const toast = useToast()
const linkId = computed(() => Number(route.params.id))

const { data, status, error, refresh } = await useAsyncData(
  () => `bianca-shared-approval-${linkId.value}`,
  () => biancaSharedApi.detail(linkId.value),
  { watch: [linkId] },
)

const showSkeleton = useDelayedLoading(() => status.value === 'pending' && !data.value)
const dialog = ref<'approve' | 'reject' | null>(null)
const note = ref('')
const busy = ref(false)
const failure = ref<string | null>(null)

const currentStep = computed(() => data.value?.current_step ?? null)
const canDecideAny = computed(() => Boolean(data.value?.can_decide || data.value?.can_act_on_behalf))
const isLastStep = computed(() => {
  const steps = data.value?.signoffs ?? []
  const idx = steps.findIndex((s) => s.current)
  return idx >= 0 && !steps.slice(idx + 1).some((s) => s.status === 'pending')
})

function openDialog(kind: 'approve' | 'reject') {
  note.value = ''
  failure.value = null
  dialog.value = kind
}

async function submitDecision() {
  if (!dialog.value || !data.value) return
  const kind = dialog.value
  if (kind === 'reject' && !note.value.trim()) {
    failure.value = 'Please specify a reason for returning this Shared BIA request.'
    return
  }
  busy.value = true
  failure.value = null
  try {
    const updated: BiaSharedLinkItem = kind === 'approve'
      ? await biancaSharedApi.approve(data.value.id, note.value.trim() || null)
      : await biancaSharedApi.reject(data.value.id, note.value.trim())
    data.value = updated
    dialog.value = null
    await refreshNuxtData(['bianca-approvals-inbox', 'bianca-approvals-upcoming', 'bianca-approvals-history', 'bianca-approvals-board', 'bianca-monitoring-cancelled-shared'])
    toast.add({
      title: kind === 'approve'
        ? (updated.status === 'active' ? 'Shared BIA approved & active' : 'Approval step recorded')
        : 'Shared BIA request returned',
      description: kind === 'approve' && updated.status === 'active'
        ? `${updated.source_org_group ?? 'Origin group'} is now covered by ${updated.target?.ref_no ?? 'Target BIA'}.`
        : (kind === 'reject' ? 'Returned to Monitoring > Cancelled & Shared for reassignment.' : 'Sent to the next approver in the configured chain.'),
      color: kind === 'approve' ? 'success' : 'warning',
      icon: kind === 'approve' ? 'i-lucide-badge-check' : 'i-lucide-undo-2',
    })
  } catch (err) {
    failure.value = apiErrorMessage(err)
  } finally {
    busy.value = false
  }
}

const stepColumns: TableColumn<BiaSharedSignoffStep>[] = [
  { accessorKey: 'seq', header: '#' },
  { accessorKey: 'side', header: 'Side' },
  { accessorKey: 'title', header: 'Approval step' },
  { accessorKey: 'name', header: 'Approver' },
  { accessorKey: 'status', header: 'Status' },
  { accessorKey: 'decided_at', header: 'Decided at' },
]

function statusColor(step: BiaSharedSignoffStep) {
  if (step.status === 'approved') return 'success'
  if (step.status === 'rejected') return 'error'
  if (step.status === 'closed') return 'neutral'
  return step.current ? 'warning' : 'neutral'
}

function statusLabel(step: BiaSharedSignoffStep) {
  if (step.status === 'approved') return 'Approved'
  if (step.status === 'rejected') return 'Returned'
  if (step.status === 'closed') return 'Closed'
  return step.current ? 'Waiting for approval' : 'Queued'
}
</script>

<template>
  <AppPage
    :title="data?.source?.ref_no ? `Shared BIA · ${data.source.ref_no}` : 'Shared BIA approval'"
    icon="i-lucide-git-merge"
    :description="data ? [data.source_org_group, data.source_sub_directorate, data.source_directorate].filter(Boolean).join(' · ') : undefined"
    :crumbs="[
      { label: 'BIA' },
      { label: 'Approval', to: '/bianca/approval' },
      { label: data?.source?.ref_no ?? `Link #${linkId}` },
    ]"
  >
    <template #actions>
      <UButton
        to="/bianca/monitoring?tab=cancelled"
        color="neutral"
        variant="outline"
        icon="i-lucide-list"
        label="Cancelled & Shared queue"
      />
    </template>

    <SkeletonTable
      v-if="showSkeleton"
      :columns="3"
      label="Loading Shared BIA approval"
    />

    <UAlert
      v-else-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Could not open this Shared BIA request"
      :description="error.statusCode === 404 ? 'It does not exist, or you cannot open it.' : error.message"
    >
      <template #actions>
        <UButton
          color="neutral"
          variant="outline"
          label="Try again"
          @click="refresh()"
        />
      </template>
    </UAlert>

    <div
      v-else-if="data"
      class="space-y-6"
    >
      <!-- Decision Bar -->
      <UCard v-if="data.status === 'pending_approval'">
        <div class="flex flex-wrap items-center justify-between gap-4">
          <div class="space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <UBadge
                color="warning"
                variant="soft"
              >
                Shared BIA in approval
              </UBadge>
              <span
                v-if="currentStep"
                class="text-sm font-medium text-highlighted"
              >
                Waiting on [{{ currentStep.side.toUpperCase() }}] {{ currentStep.title }}: {{ currentStep.name || 'Assigned approver' }}
              </span>
            </div>
            <p
              v-if="data.can_act_on_behalf && !data.can_decide"
              class="text-xs text-muted"
            >
              You can approve or return this step on behalf using BCM approval privileges.
            </p>
          </div>

          <div
            v-if="canDecideAny"
            class="flex flex-wrap items-center gap-2"
          >
            <UButton
              color="error"
              variant="outline"
              icon="i-lucide-undo-2"
              label="Return for changes"
              @click="openDialog('reject')"
            />
            <UButton
              color="primary"
              icon="i-lucide-badge-check"
              :label="isLastStep ? 'Approve & Activate Shared BIA' : 'Approve step'"
              @click="openDialog('approve')"
            />
          </div>
        </div>
      </UCard>

      <UAlert
        v-else-if="data.status === 'active'"
        color="success"
        variant="subtle"
        icon="i-lucide-badge-check"
        title="Shared BIA approved and active"
        :description="`${data.source_org_group ?? 'Origin group'} is covered by ${data.target?.ref_no ?? 'Target BIA'} (${data.target?.org_group ?? ''}).`"
      />

      <UAlert
        v-else-if="data.status === 'rejected'"
        color="warning"
        variant="subtle"
        icon="i-lucide-undo-2"
        title="Returned to Cancelled & Shared queue"
        :description="data.decision_note || 'Waiting for BCM admin to assign a different Target Shared BIA or close without sharing.'"
      />

      <!-- Visual coverage summary -->
      <UCard :ui="{ body: 'p-4 sm:p-4' }">
        <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div class="min-w-0">
            <p class="text-xs font-medium uppercase tracking-wide text-muted">
              Cancelled group
            </p>
            <p class="font-semibold text-highlighted">
              {{ data.source?.ref_no ?? `BIA #${data.source_assessment_id}` }} · {{ data.source_org_group || '—' }}
            </p>
            <p
              v-if="data.cancel_reason"
              class="mt-0.5 text-xs text-muted line-clamp-2"
            >
              Reason: {{ data.cancel_reason }}
            </p>
          </div>
          <UIcon
            name="i-lucide-arrow-right"
            class="hidden size-5 shrink-0 text-primary sm:block"
          />
          <div class="min-w-0 sm:text-right">
            <p class="text-xs font-medium uppercase tracking-wide text-muted">
              Covered by (Target BIA)
            </p>
            <p class="font-semibold text-highlighted">
              {{ data.target?.ref_no ?? 'Not assigned' }} · {{ data.target?.org_group || '—' }}
            </p>
            <p
              v-if="data.target?.directorate"
              class="mt-0.5 text-xs text-muted"
            >
              {{ data.target.directorate }}
            </p>
          </div>
        </div>
      </UCard>

      <!-- Side-by-side Origin vs Target -->
      <div class="grid gap-4 lg:grid-cols-2">
        <UCard>
          <template #header>
            <div class="flex items-center justify-between gap-2">
              <div>
                <p class="text-xs font-medium uppercase tracking-wide text-muted">
                  Origin (Cancelled BIA)
                </p>
                <h2 class="text-base font-semibold text-highlighted">
                  {{ data.source?.ref_no ?? `BIA #${data.source_assessment_id}` }} · {{ data.source_org_group || '—' }}
                </h2>
              </div>
              <UButton
                :to="`/bianca/monitoring/${data.source_assessment_id}`"
                color="neutral"
                variant="outline"
                size="xs"
                icon="i-lucide-external-link"
                label="Open BIA"
              />
            </div>
          </template>
          <dl class="grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt class="text-xs text-muted">
                Directorate
              </dt>
              <dd class="font-medium text-highlighted">
                {{ data.source_directorate || '—' }}
              </dd>
            </div>
            <div>
              <dt class="text-xs text-muted">
                Sub Directorate
              </dt>
              <dd class="font-medium text-highlighted">
                {{ data.source_sub_directorate || '—' }}
              </dd>
            </div>
            <div>
              <dt class="text-xs text-muted">
                Prior Status
              </dt>
              <dd class="font-medium uppercase text-highlighted">
                {{ data.source_prior_status || '—' }}
              </dd>
            </div>
            <div>
              <dt class="text-xs text-muted">
                Cancelled At
              </dt>
              <dd class="font-medium text-highlighted">
                {{ formatDateTime(data.cancelled_at) || '—' }}
              </dd>
            </div>
            <div class="col-span-2">
              <dt class="text-xs text-muted">
                Cancellation Reason
              </dt>
              <dd class="mt-0.5 text-sm text-highlighted">
                {{ data.cancel_reason || '—' }}
              </dd>
            </div>
            <div
              v-if="data.share_note"
              class="col-span-2"
            >
              <dt class="text-xs text-muted">
                Sharing Note
              </dt>
              <dd class="mt-0.5 text-sm text-highlighted">
                {{ data.share_note }}
              </dd>
            </div>
          </dl>
        </UCard>

        <UCard>
          <template #header>
            <div class="flex items-center justify-between gap-2">
              <div>
                <p class="text-xs font-medium uppercase tracking-wide text-muted">
                  Target Shared BIA (Active Final)
                </p>
                <h2 class="text-base font-semibold text-highlighted">
                  {{ data.target?.ref_no ?? 'Not assigned' }} · {{ data.target?.org_group || '—' }}
                </h2>
              </div>
              <UButton
                v-if="data.target"
                :to="`/bianca/monitoring/${data.target.id}`"
                color="neutral"
                variant="outline"
                size="xs"
                icon="i-lucide-external-link"
                label="Open Target BIA"
              />
            </div>
          </template>
          <dl
            v-if="data.target"
            class="grid grid-cols-2 gap-3 text-sm"
          >
            <div>
              <dt class="text-xs text-muted">
                Directorate
              </dt>
              <dd class="font-medium text-highlighted">
                {{ data.target.directorate || '—' }}
              </dd>
            </div>
            <div>
              <dt class="text-xs text-muted">
                Sub Directorate
              </dt>
              <dd class="font-medium text-highlighted">
                {{ data.target.sub_directorate || '—' }}
              </dd>
            </div>
            <div>
              <dt class="text-xs text-muted">
                Status
              </dt>
              <dd class="font-medium uppercase text-success">
                {{ data.target.status }}
              </dd>
            </div>
            <div>
              <dt class="text-xs text-muted">
                Finalised At
              </dt>
              <dd class="font-medium text-highlighted">
                {{ formatDate(data.target.finalised_at) || '—' }}
              </dd>
            </div>
          </dl>
          <p
            v-else
            class="text-sm text-muted"
          >
            No Target Shared BIA currently linked.
          </p>
        </UCard>
      </div>

      <!-- Sign-off timeline -->
      <UCard :ui="{ body: 'p-0 sm:p-0' }">
        <template #header>
          <h3 class="font-semibold text-highlighted">
            Shared BIA approval steps
          </h3>
        </template>
        <UTable
          :data="data.signoffs"
          :columns="stepColumns"
          :ui="{ th: 'first:ps-4 last:pe-4', td: 'first:ps-4 last:pe-4 align-top' }"
        >
          <template #side-cell="{ row }">
            <UBadge
              :color="row.original.side === 'origin' ? 'neutral' : row.original.side === 'target' ? 'primary' : 'info'"
              variant="subtle"
              size="xs"
            >
              {{ row.original.side === 'origin' ? 'Cancelled group' : row.original.side === 'target' ? 'Target BIA' : 'Shared' }}
            </UBadge>
          </template>
          <template #name-cell="{ row }">
            <p class="font-medium text-highlighted">
              {{ row.original.name || '—' }}
            </p>
            <p
              v-if="row.original.designation"
              class="text-xs text-muted"
            >
              {{ row.original.designation }}
            </p>
          </template>
          <template #status-cell="{ row }">
            <UBadge
              :color="statusColor(row.original)"
              variant="soft"
              size="sm"
            >
              {{ statusLabel(row.original) }}
            </UBadge>
            <p
              v-if="row.original.decision_note"
              class="mt-1 text-xs text-muted"
            >
              {{ row.original.decision_note }}
            </p>
          </template>
          <template #decided_at-cell="{ row }">
            {{ formatDateTime(row.original.decided_at) || '—' }}
          </template>
        </UTable>
      </UCard>
    </div>

    <UModal
      :open="dialog !== null"
      :title="dialog === 'approve'
        ? (isLastStep ? 'Approve & Activate Shared BIA?' : 'Approve Shared BIA Step?')
        : 'Return Shared BIA Request?'"
      @update:open="(v) => !v && (dialog = null)"
    >
      <template #body>
        <div class="space-y-3">
          <UAlert
            v-if="failure"
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :title="failure"
          />
          <UFormField
            :label="dialog === 'approve' ? 'Note (optional)' : 'Reason for returning'"
            :required="dialog === 'reject'"
          >
            <UTextarea
              v-model="note"
              :rows="3"
              :placeholder="dialog === 'approve' ? 'Optional approval comment' : 'Explain why the Shared BIA link should be adjusted or reassigned'"
              class="w-full"
            />
          </UFormField>
        </div>
      </template>
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton
            color="neutral"
            variant="outline"
            label="Cancel"
            :disabled="busy"
            @click="dialog = null"
          />
          <UButton
            :color="dialog === 'approve' ? 'primary' : 'error'"
            :label="dialog === 'approve' ? 'Confirm approval' : 'Return request'"
            :loading="busy"
            :disabled="busy || (dialog === 'reject' && !note.trim())"
            @click="submitDecision"
          />
        </div>
      </template>
    </UModal>
  </AppPage>
</template>
