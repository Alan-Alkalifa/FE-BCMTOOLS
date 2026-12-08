<script setup lang="ts">
import type { RadioGroupItem } from '@nuxt/ui'
import type {
  BiancaEmailActionPreview,
  BiancaEmailActionResult,
} from '~/composables/useBiancaApproval'

definePageMeta({ public: true, layout: false })

useHead({ title: 'BIA Approval Confirmation · BCM Tools' })

const route = useRoute()
// Keep the email approval token in memory and strip it from the address bar immediately so it
// never lingers in browser history, Referer headers, or analytics events.
const fromHash = new URLSearchParams(route.hash.replace(/^#/, '')).get('token')?.trim() ?? ''
const fromQuery = typeof route.query.token === 'string' ? route.query.token.trim() : ''
const token = ref(fromHash || fromQuery)
if (fromHash || typeof route.query.token === 'string') {
  const { token: _secret, ...rest } = route.query
  void navigateTo({ path: route.path, query: rest, hash: '' }, { replace: true })
}

function safePortalPath(path?: string | null) {
  return path && path.startsWith('/') && !path.startsWith('//') ? path : '/bianca/approval'
}

const loading = ref(true)
const loadError = ref<string | null>(null)
const preview = ref<BiancaEmailActionPreview | null>(null)

const chosenAction = ref<'approve' | 'reject'>('approve')
const note = ref('')
const noteError = ref<string | undefined>()
const submitError = ref<string | null>(null)
const submitting = ref(false)
const result = ref<BiancaEmailActionResult | null>(null)
const noteInput = useTemplateRef<{ textareaRef: HTMLTextAreaElement | null }>('noteInput')

const decisionOptions = computed<RadioGroupItem[]>(() => [
  {
    value: 'approve',
    label: preview.value?.is_last_step ? 'Approve (final)' : 'Approve',
    description: preview.value?.is_last_step
      ? 'Finalise this BIA and notify the BCM Coordinator.'
      : 'Approve your step and forward to the next signer.',
  },
  {
    value: 'reject',
    label: 'Return for changes',
    description: 'Send back to the BCM Coordinator for revision.',
  },
])

watch([note, chosenAction], () => {
  noteError.value = undefined
  submitError.value = null
})

async function loadPreview() {
  loading.value = true
  loadError.value = null
  preview.value = null
  if (!token.value) {
    loadError.value = 'Approval token is missing from the link.'
    loading.value = false
    return
  }
  try {
    const data = await biancaEmailActionApi.inspect(token.value)
    preview.value = data
    chosenAction.value = data.intent
  } catch (err) {
    loadError.value = apiErrorMessage(err)
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void loadPreview()
})

async function confirmDecision() {
  if (!preview.value || submitting.value) return
  if (chosenAction.value === 'reject' && !note.value.trim()) {
    noteError.value = 'Say what has to change before returning the BIA.'
    noteInput.value?.textareaRef?.focus()
    return
  }
  submitting.value = true
  noteError.value = undefined
  submitError.value = null
  try {
    result.value = await biancaEmailActionApi.execute(
      token.value,
      chosenAction.value,
      note.value.trim() || null,
    )
  } catch (err) {
    submitError.value = apiErrorMessage(err)
  } finally {
    submitting.value = false
  }
}

const year = new Date().getFullYear()
</script>

<template>
  <div class="min-h-screen bg-muted/40 flex flex-col">
    <header class="border-b border-default bg-default">
      <div class="mx-auto flex max-w-3xl items-center justify-between px-4 py-3 sm:px-6">
        <div class="flex items-center gap-3">
          <img
            src="/cimb-niaga-logo.svg"
            alt="CIMB Niaga"
            class="size-9 rounded-sm ring-1 ring-default"
          >
          <div class="leading-tight">
            <p class="text-sm font-semibold">
              BCM Tools
            </p>
            <p class="text-xs text-muted">
              BIANCA Email Approval
            </p>
          </div>
        </div>
        <UButton
          to="/login"
          color="neutral"
          variant="ghost"
          size="sm"
          label="Open portal"
        />
      </div>
    </header>

    <main class="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6">
      <UCard v-if="loading">
        <div class="space-y-4">
          <USkeleton class="h-6 w-2/3" />
          <USkeleton class="h-4 w-1/2" />
          <USkeleton class="h-28 w-full" />
          <USkeleton class="h-10 w-44" />
        </div>
      </UCard>

      <UCard v-else-if="loadError">
        <div class="space-y-4">
          <UAlert
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            title="Unable to verify approval link"
            :description="loadError"
          />
          <div class="flex flex-wrap gap-2">
            <UButton
              to="/bianca/approval"
              icon="i-lucide-log-in"
              label="Sign in to BIANCA Approval"
            />
          </div>
        </div>
      </UCard>

      <UCard v-else-if="result">
        <div class="space-y-5">
          <UAlert
            :color="result.action === 'approve' ? 'success' : 'warning'"
            variant="subtle"
            :icon="result.action === 'approve' ? 'i-lucide-badge-check' : 'i-lucide-undo-2'"
            :title="result.action === 'approve'
              ? (result.status === 'final' ? `Approved: ${result.ref_no} is now final` : `Approved: ${result.ref_no}`)
              : `Returned for changes: ${result.ref_no}`"
            :description="(result.action === 'approve'
              ? (result.status === 'final'
                ? 'Every sign-off step has approved this BIA. The BCM Coordinator has been notified.'
                : `Forwarded to ${result.next_signer_name ?? 'the next signer'}${result.next_step_title ? ` (${result.next_step_title})` : ''}.`)
              : 'The BIA has been returned to the BCM Coordinator for revision.')
              + (result.email_sent === false ? ' (Note: notification email could not be sent automatically.)' : '')"
          />
          <p class="text-sm text-muted">
            This single-use email link is now deactivated. You can close this tab or open BCM Tools to view the full record.
          </p>
          <div class="flex flex-wrap gap-2">
            <UButton
              :to="safePortalPath(result.portal_url)"
              color="neutral"
              variant="outline"
              icon="i-lucide-external-link"
              label="View BIA in BCM Tools"
            />
          </div>
        </div>
      </UCard>

      <div
        v-else-if="preview"
        class="space-y-5"
      >
        <UAlert
          color="info"
          variant="subtle"
          icon="i-lucide-user-check"
          :title="`Acting as ${preview.signer.name} (${preview.signer.role_title})`"
          :description="preview.signer.email ? `Verified single-use approval link sent to ${preview.signer.email}.` : 'Verified single-use approval link.'"
        />

        <UCard>
          <template #header>
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p class="font-mono text-xs text-muted">
                  {{ preview.assessment.ref_no }}
                </p>
                <h1 class="text-lg font-semibold">
                  {{ preview.assessment.org_group || 'BIA Assessment' }}
                </h1>
                <p
                  v-if="preview.assessment.directorate || preview.assessment.sub_directorate"
                  class="text-sm text-muted"
                >
                  {{ [preview.assessment.sub_directorate, preview.assessment.directorate].filter(Boolean).join(' · ') }}
                </p>
              </div>
              <StatusBadge
                v-if="preview.assessment.highest_category"
                :scale="BIANCA_CATEGORY"
                :value="preview.assessment.highest_category as keyof typeof BIANCA_CATEGORY"
              />
            </div>
          </template>

          <div class="space-y-5">
            <dl class="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
              <div>
                <dt class="text-xs text-muted">
                  Shortest MTD
                </dt>
                <dd class="font-medium">
                  {{ preview.assessment.shortest_mtd || '—' }}
                </dd>
              </div>
              <div>
                <dt class="text-xs text-muted">
                  Business functions
                </dt>
                <dd class="font-medium tabular-nums">
                  {{ preview.assessment.function_count }}
                </dd>
              </div>
              <div>
                <dt class="text-xs text-muted">
                  Submitted by
                </dt>
                <dd class="font-medium">
                  {{ preview.assessment.submitted_by || '—' }}
                </dd>
              </div>
              <div>
                <dt class="text-xs text-muted">
                  Waiting since
                </dt>
                <dd class="font-medium">
                  {{ formatDate(preview.assessment.pending_since) || formatDate(preview.assessment.submitted_at) || '—' }}
                </dd>
              </div>
            </dl>

            <p
              v-if="preview.assessment.group_description"
              class="rounded-md bg-muted/40 p-3 text-sm text-toned"
            >
              {{ preview.assessment.group_description }}
            </p>

            <div
              v-if="preview.assessment.functions.length"
              class="overflow-x-auto rounded-md border border-default"
            >
              <table class="w-full text-left text-sm">
                <thead class="border-b border-default bg-muted/40 text-xs text-muted">
                  <tr>
                    <th class="px-3 py-2 font-medium">
                      Business function
                    </th>
                    <th class="px-3 py-2 font-medium">
                      Category
                    </th>
                    <th class="px-3 py-2 font-medium">
                      Expected MTD
                    </th>
                    <th class="px-3 py-2 font-medium">
                      Suggested MTD
                    </th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-default">
                  <tr
                    v-for="(fn, idx) in preview.assessment.functions"
                    :key="`${fn.name}-${idx}`"
                  >
                    <td class="px-3 py-2 font-medium">
                      {{ fn.name }}
                    </td>
                    <td class="px-3 py-2">
                      <StatusBadge
                        v-if="fn.category"
                        :scale="BIANCA_CATEGORY"
                        :value="fn.category as keyof typeof BIANCA_CATEGORY"
                        size="sm"
                      />
                      <span
                        v-else
                        class="text-muted"
                      >—</span>
                    </td>
                    <td class="px-3 py-2">
                      {{ fn.expected_mtd || '—' }}
                    </td>
                    <td class="px-3 py-2 text-muted">
                      {{ fn.suggested_mtd || '—' }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2">
              <UButton
                :to="biancaEmailActionApi.exportUrl(token)"
                external
                color="neutral"
                variant="outline"
                size="sm"
                icon="i-lucide-file-spreadsheet"
                label="Download Excel (.xlsx)"
              />
              <UButton
                :to="safePortalPath(preview.assessment.portal_url)"
                color="neutral"
                variant="link"
                size="sm"
                icon="i-lucide-external-link"
                label="Review full BIA in portal (requires sign-in)"
              />
            </div>
          </div>
        </UCard>

        <UCard>
          <template #header>
            <h2
              id="confirm-decision-heading"
              class="text-base font-semibold"
            >
              Confirm decision
            </h2>
          </template>

          <form
            class="space-y-4"
            aria-labelledby="confirm-decision-heading"
            novalidate
            @submit.prevent="confirmDecision"
          >
            <UAlert
              v-if="submitError"
              role="alert"
              color="error"
              variant="subtle"
              icon="i-lucide-circle-alert"
              :title="submitError"
            />

            <UFormField
              label="Decision"
              name="decision"
            >
              <URadioGroup
                v-model="chosenAction"
                :items="decisionOptions"
                variant="card"
                orientation="horizontal"
                :color="chosenAction === 'approve' ? 'success' : 'error'"
                :ui="{ fieldset: 'grid grid-cols-1 gap-2 sm:grid-cols-2', item: 'w-full' }"
              />
            </UFormField>

            <UFormField
              :label="chosenAction === 'approve' ? 'Note (optional)' : 'Reason for return'"
              :required="chosenAction === 'reject'"
              name="note"
              :error="noteError"
              :help="chosenAction === 'approve'
                ? 'Recorded in the sign-off log.'
                : 'Required. Sent to the BCM Coordinator so they know what to revise.'"
            >
              <UTextarea
                ref="noteInput"
                v-model="note"
                :rows="3"
                :maxlength="2000"
                class="w-full"
                :placeholder="chosenAction === 'approve'
                  ? 'Optional note for the record'
                  : 'Explain what needs to change'"
              />
            </UFormField>

            <div class="flex flex-wrap items-center justify-end gap-2">
              <UButton
                type="submit"
                :color="chosenAction === 'approve' ? 'success' : 'error'"
                :icon="chosenAction === 'approve' ? 'i-lucide-badge-check' : 'i-lucide-undo-2'"
                :loading="submitting"
                :disabled="submitting"
                :label="chosenAction === 'approve'
                  ? (preview.is_last_step ? 'Confirm Approve (final)' : 'Confirm Approve')
                  : 'Confirm Return for Changes'"
              />
            </div>
          </form>
        </UCard>
      </div>
    </main>

    <footer class="py-4 text-center text-xs text-muted">
      © {{ year }} PT Bank CIMB Niaga Tbk · Business Continuity Management
    </footer>
  </div>
</template>
