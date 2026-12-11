<script setup lang="ts">
import type { RaAssessment, RaCommentTab, RaFormula } from '~/composables/useRa'

/**
 * Review comments for one RA tab, as SCCA's (SccaTabComments). While the RA is in approval every
 * approver can comment on Sign-off; the other tabs only the signer of the current step, when that
 * step has comments on every tab (RA configuration > Sign-off steps). The assessor and the LICOM
 * only read them. Comments already written stay visible to everyone, also after a rejection.
 * The API decides via `permissions.comment_tabs`; `readonly` (Monitoring) never offers the box.
 */
const props = defineProps<{ assessment: RaAssessment, formula: RaFormula | null, tab: RaCommentTab, readonly?: boolean }>()
const emit = defineEmits<{ saved: [assessment: RaAssessment] }>()

const ra = useRaModule()
const toast = useToast()
const body = ref('')
const busy = ref(false)

const roles = computed(() => raRoleOptions(props.formula, ra.value.signoffRoles))
const comments = computed(() => (props.assessment.comments ?? []).filter((row) => row.tab === props.tab))
const allowed = computed(() => props.assessment.permissions?.comment_tabs ?? [])
const canComment = computed(() => !props.readonly && allowed.value.includes(props.tab))
const tabLabel = computed(() => RA_COMMENT_TABS.find((item) => item.value === props.tab)?.label ?? props.tab)
/** A signer who may comment, but not on this tab, is told why instead of seeing nothing. */
const signerNote = computed(() => {
  const tabs = allowed.value
  if (props.readonly || props.assessment.status !== 'in_signoff' || !tabs.length || tabs.includes(props.tab)) return null
  const where = tabs.map((value) => RA_COMMENT_TABS.find((item) => item.value === value)?.label ?? value).join(', ')
  return `At your step you comment on ${where}. BCM turns on comments on every tab for a step in RA configuration > Sign-off steps.`
})
const readerNote = computed(() => {
  if (props.assessment.status !== 'in_signoff' || !props.assessment.my_role) return null
  const who = props.assessment.my_role === 'licom' ? `are its ${ra.value.licom.short}` : 'assess this RA'
  return `You ${who}, so you can read the approvers' comments but not add any. If it needs changes, an approver rejects it back to draft.`
})

async function add() {
  const text = body.value.trim()
  if (!text) return
  busy.value = true
  try {
    const saved = await raApi.comment(props.assessment.id, props.tab, text)
    body.value = ''
    emit('saved', saved)
    toast.add({ title: 'Comment added', color: 'success', icon: 'i-lucide-circle-check' })
  } catch (error) {
    toast.add({ title: apiErrorMessage(error), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <UCard
    v-if="comments.length || canComment || signerNote"
    :data-testid="`ra-comments-${tab}`"
  >
    <template #header>
      <h2 class="flex items-center gap-2 text-lg font-semibold">
        <UIcon
          name="i-lucide-message-square-text"
          class="size-5"
        />
        Review comments · {{ tabLabel }}
      </h2>
    </template>

    <div class="space-y-4">
      <ol
        v-if="comments.length"
        class="space-y-3"
      >
        <li
          v-for="comment in comments"
          :key="comment.id"
          class="rounded-md bg-elevated p-3"
        >
          <p class="text-sm">
            <span class="font-medium">{{ comment.author || 'Unknown user' }}</span>
            <span class="text-muted"> · {{ raCommentRoleLabel(comment.author_role, roles) }} · {{ formatDateTime(comment.created_at) }}</span>
          </p>
          <p class="mt-1 whitespace-pre-line text-sm">
            {{ comment.body }}
          </p>
        </li>
      </ol>
      <p
        v-else
        class="text-sm text-muted"
      >
        No comments on this tab yet.
      </p>
      <p
        v-if="signerNote"
        class="text-xs text-muted"
      >
        {{ signerNote }}
      </p>
      <p
        v-if="readerNote && comments.length"
        class="text-xs text-muted"
      >
        {{ readerNote }}
      </p>

      <div
        v-if="canComment"
        class="space-y-2"
      >
        <UFormField
          :label="`Comment on ${tabLabel}`"
          :name="`comment-${tab}`"
        >
          <template #hint>
            <FieldCount
              :value="body"
              :max="TEXT_LIMITS.long"
            />
          </template>
          <UTextarea
            v-model="body"
            :maxlength="TEXT_LIMITS.long"
            class="w-full"
            :rows="2"
            autoresize
          />
        </UFormField>
        <div class="flex justify-end">
          <UButton
            icon="i-lucide-send"
            label="Add comment"
            :disabled="!body.trim()"
            :loading="busy"
            @click="add"
          />
        </div>
      </div>
    </div>
  </UCard>
</template>
