<script setup lang="ts">
import type { BcmOperationalRole } from '~/utils/bianca-bcm-roles'
import type {
  BiaSharedLinkItem,
  BiaSharedPreviewResponse,
  BiaSharedTargetCandidate,
} from '~/composables/useBiaWorkflow'

const props = withDefaults(defineProps<{
  mode: 'cancel' | 'assign'
  sourceAssessmentId: number
  linkId?: number | null
  sourceRefNo?: string | null
  sourceGroup?: string | null
  sourceDirectorate?: string | null
}>(), {
  linkId: null,
  sourceRefNo: null,
  sourceGroup: null,
  sourceDirectorate: null,
})

const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ done: [link: BiaSharedLinkItem] }>()

const toast = useToast()
const reason = ref('')
const cancelChoice = ref<'share_now' | 'cancel_first'>('share_now')
const selectedTargetId = ref<number | undefined>(undefined)
const shareNote = ref('')
const signerOverrides = ref<Record<string, number | null>>({})

const loadingTargets = ref(false)
const targets = ref<BiaSharedTargetCandidate[]>([])
const loadingPreview = ref(false)
const preview = ref<BiaSharedPreviewResponse | null>(null)
const submitting = ref(false)
const errorMessage = ref<string | null>(null)

const needsTargetSelection = computed(() =>
  props.mode === 'assign' || cancelChoice.value === 'share_now',
)

const selectedTarget = computed(() =>
  targets.value.find((t) => t.id === selectedTargetId.value) ?? null,
)

const targetItems = computed(() =>
  targets.value.map((t) => ({
    label: `${t.ref_no || `#${t.id}`} · ${t.org_group || 'Unknown Group'}${t.sub_directorate ? ` (${t.sub_directorate})` : ''}`,
    value: t.id,
  })),
)

const missingSigners = computed(() => {
  if (!preview.value?.require_approval) return false
  return preview.value.steps.some((step) => !(signerOverrides.value[step.key] ?? step.user_id))
})

const canSubmit = computed(() => {
  if (submitting.value || loadingTargets.value) return false
  if (props.mode === 'cancel' && !reason.value.trim()) return false
  if (needsTargetSelection.value) {
    if (!selectedTargetId.value) return false
    if (loadingPreview.value || missingSigners.value) return false
  }
  return true
})

async function loadTargets() {
  if (!props.sourceAssessmentId) return
  loadingTargets.value = true
  errorMessage.value = null
  try {
    const res = await biancaSharedApi.targets(props.sourceAssessmentId)
    targets.value = res.items
  } catch (err) {
    errorMessage.value = apiErrorMessage(err)
  } finally {
    loadingTargets.value = false
  }
}

async function loadPreview() {
  if (!props.sourceAssessmentId || !needsTargetSelection.value) {
    preview.value = null
    return
  }
  if (!selectedTargetId.value) {
    preview.value = null
    return
  }
  loadingPreview.value = true
  try {
    preview.value = await biancaSharedApi.preview({
      source_assessment_id: props.sourceAssessmentId,
      target_assessment_id: selectedTargetId.value,
      signers: signerOverrides.value,
    })
  } catch (err) {
    errorMessage.value = apiErrorMessage(err)
  } finally {
    loadingPreview.value = false
  }
}

watch(open, async (isOpen) => {
  if (!isOpen) return
  reason.value = ''
  cancelChoice.value = props.mode === 'assign' ? 'share_now' : 'share_now'
  selectedTargetId.value = undefined
  shareNote.value = ''
  signerOverrides.value = {}
  preview.value = null
  errorMessage.value = null
  await loadTargets()
})

watch([selectedTargetId, cancelChoice], () => {
  if (open.value) {
    loadPreview()
  }
})

async function submit() {
  if (!canSubmit.value) return
  submitting.value = true
  errorMessage.value = null
  try {
    const cleanSigners: Record<string, number | null> = {}
    for (const [k, v] of Object.entries(signerOverrides.value)) {
      if (v != null) cleanSigners[k] = v
    }
    let result: BiaSharedLinkItem
    if (props.mode === 'cancel') {
      result = await biancaSharedApi.cancel(props.sourceAssessmentId, {
        reason: reason.value.trim(),
        target_assessment_id: cancelChoice.value === 'share_now' ? (selectedTargetId.value ?? null) : null,
        share_note: shareNote.value.trim() || null,
        signers: Object.keys(cleanSigners).length ? cleanSigners : undefined,
      })
    } else {
      if (!props.linkId || !selectedTargetId.value) return
      result = await biancaSharedApi.assign(props.linkId, {
        target_assessment_id: selectedTargetId.value,
        share_note: shareNote.value.trim() || null,
        signers: Object.keys(cleanSigners).length ? cleanSigners : undefined,
      })
    }
    toast.add({
      title: result.status === 'active'
        ? 'Shared BIA activated'
        : result.status === 'pending_approval'
          ? 'Shared BIA submitted for approval'
          : 'BIA cancelled',
      description: result.target
        ? `${result.source?.ref_no ?? ''} linked to ${result.target.ref_no ?? result.target.org_group}`
        : 'Listed under Monitoring > Cancelled & Shared.',
      color: 'success',
      icon: 'i-lucide-check-circle',
    })
    open.value = false
    emit('done', result)
  } catch (err) {
    errorMessage.value = apiErrorMessage(err)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="mode === 'cancel' ? 'Cancel BIA & Assign Shared BIA' : 'Assign Target Shared BIA'"
    :description="sourceGroup ? `${sourceRefNo || `BIA #${sourceAssessmentId}`} · ${sourceGroup}${sourceDirectorate ? ` (${sourceDirectorate})` : ''}` : undefined"
    :ui="{ content: 'sm:max-w-2xl' }"
  >
    <template #body>
      <div class="space-y-4">
        <UAlert
          v-if="errorMessage"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="errorMessage"
        />

        <template v-if="mode === 'cancel'">
          <UFormField
            label="Cancellation reason"
            required
          >
            <UTextarea
              v-model="reason"
              :rows="3"
              :maxlength="1000"
              placeholder="Explain why this BIA is being cancelled (e.g., consolidated into another group's BIA within the same directorate)."
              class="w-full"
            />
          </UFormField>

          <UFormField label="Next action">
            <div class="grid gap-2 sm:grid-cols-2">
              <UButton
                :color="cancelChoice === 'share_now' ? 'primary' : 'neutral'"
                :variant="cancelChoice === 'share_now' ? 'soft' : 'outline'"
                icon="i-lucide-git-merge"
                label="Cancel & link to another BIA"
                class="justify-start"
                @click="cancelChoice = 'share_now'"
              />
              <UButton
                :color="cancelChoice === 'cancel_first' ? 'primary' : 'neutral'"
                :variant="cancelChoice === 'cancel_first' ? 'soft' : 'outline'"
                icon="i-lucide-list-todo"
                label="Cancel only (decide later)"
                class="justify-start"
                @click="cancelChoice = 'cancel_first'"
              />
            </div>
          </UFormField>
        </template>

        <template v-if="needsTargetSelection">
          <UFormField
            label="Target Shared BIA (same directorate · Final only)"
            :help="sourceDirectorate ? `Only Final BIAs under ${sourceDirectorate} can be selected.` : 'Only Final BIAs in the same directorate can be selected.'"
            required
          >
            <USelectMenu
              v-model="selectedTargetId"
              value-key="value"
              :items="targetItems"
              :loading="loadingTargets"
              aria-label="Target Shared BIA selector"
              :placeholder="loadingTargets ? 'Loading Final BIAs…' : targetItems.length ? 'Select Final BIA to share' : 'No eligible Final BIA in this directorate'"
              class="w-full"
            />
          </UFormField>

          <div
            v-if="selectedTarget && preview"
            class="rounded-md border border-default bg-elevated/30 p-3 space-y-3"
          >
            <div class="rounded border border-primary/20 bg-primary/5 px-3 py-2 text-xs text-highlighted">
              <strong>{{ sourceGroup || sourceRefNo || `BIA #${sourceAssessmentId}` }}</strong>
              will be covered by
              <strong>{{ selectedTarget.ref_no || `#${selectedTarget.id}` }} · {{ selectedTarget.org_group || 'Target group' }}</strong>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="text-xs font-semibold uppercase tracking-wide text-muted">
                Approval requirement
              </p>
              <UBadge
                :color="preview.require_approval ? 'warning' : 'success'"
                variant="soft"
                size="sm"
              >
                {{ preview.require_approval ? 'Requires approval' : 'No approval needed · active immediately' }}
              </UBadge>
            </div>

            <div
              v-if="preview.require_approval"
              class="space-y-3"
            >
              <div
                v-for="(step, idx) in preview.steps"
                :key="step.key"
                class="rounded border border-default bg-default/40 p-2.5 space-y-2"
              >
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="flex items-center gap-2 text-sm font-medium text-highlighted">
                    <span class="font-mono text-xs text-muted">{{ idx + 1 }}.</span>
                    <span>{{ step.title }}</span>
                  </div>
                  <UBadge
                    :color="step.side === 'origin' ? 'neutral' : step.side === 'target' ? 'primary' : 'info'"
                    variant="subtle"
                    size="xs"
                  >
                    {{ step.side === 'origin' ? 'Cancelled group' : step.side === 'target' ? 'Target BIA' : 'Shared' }}
                  </UBadge>
                </div>

                <div
                  v-if="step.user_id && signerOverrides[step.key] === undefined"
                  class="flex items-center justify-between text-xs text-muted"
                >
                  <span>
                    Signer: <strong class="text-highlighted">{{ step.name || `User #${step.user_id}` }}</strong>
                    <span v-if="step.designation"> · {{ step.designation }}</span>
                  </span>
                </div>

                <UFormField
                  v-else
                  :label="`Select signer for ${step.title}`"
                  required
                >
                  <UserPicker
                    :endpoint="bcmSignerEndpoint(step.bcm_role as BcmOperationalRole | null)"
                    :model-value="signerOverrides[step.key] ?? step.user_id ?? null"
                    permission="bianca.access"
                    @update:model-value="signerOverrides[step.key] = $event ?? null"
                  />
                </UFormField>
              </div>
            </div>

            <p
              v-else
              class="text-xs text-muted"
            >
              Approval is turned off in BIA Configuration, so assigning this Target BIA covers the cancelled group right away.
            </p>
          </div>

          <UFormField label="Notes (optional)">
            <UTextarea
              v-model="shareNote"
              :rows="2"
              :maxlength="500"
              placeholder="Optional justification or scope note for this shared coverage."
              class="w-full"
            />
          </UFormField>
        </template>
      </div>
    </template>

    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          color="neutral"
          variant="outline"
          label="Close"
          :disabled="submitting"
          @click="open = false"
        />
        <UButton
          color="primary"
          :label="mode === 'cancel'
            ? (cancelChoice === 'share_now' ? 'Cancel & Share BIA' : 'Cancel BIA')
            : (preview?.require_approval ? 'Submit for Approval' : 'Activate Shared BIA')"
          :loading="submitting"
          :disabled="!canSubmit"
          @click="submit"
        />
      </div>
    </template>
  </UModal>
</template>
