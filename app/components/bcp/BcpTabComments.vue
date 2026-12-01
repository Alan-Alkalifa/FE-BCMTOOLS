<script setup lang="ts">
import type { BcpCommentRow, BcpPlan } from '~/composables/useBcp'

/**
 * Per-tab review comments shown inside each BCP tab (as SccaTabComments): reviewers write
 * comments directly on the tab they inspect in Approval, while coordinators read them in Manage.
 */
const props = defineProps<{
  plan: BcpPlan
  tab: string
  tabLabel: string
  readonly?: boolean
}>()
const emit = defineEmits<{ commented: [comments: BcpCommentRow[]] }>()

const toast = useToast()
const body = ref('')
const busy = ref(false)
const failure = ref<string | null>(null)

const comments = computed(() => (props.plan.comments ?? []).filter((row) => row.tab === props.tab))
const canComment = computed(() => !props.readonly && !!props.plan.can_comment)
const visible = computed(() => comments.value.length > 0 || canComment.value)

async function addComment() {
  failure.value = null
  const text = body.value.trim()
  if (!text) {
    failure.value = 'Write your review comment first.'
    return
  }
  busy.value = true
  try {
    const res = await bcpApprovalApi.addComment(props.plan.id, props.tab, text)
    body.value = ''
    emit('commented', res.items)
    toast.add({
      title: 'Review comment added',
      color: 'success',
      icon: 'i-lucide-message-square-plus',
    })
  } catch (error) {
    failure.value = apiErrorMessage(error)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <UCard v-if="visible">
    <template #header>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="flex items-center gap-2 text-sm font-semibold text-highlighted">
          <UIcon
            name="i-lucide-message-square-text"
            class="size-4 text-primary"
          />
          Review comments · {{ tabLabel }} ({{ comments.length }})
        </h2>
        <span
          v-if="readonly && plan.status === 'draft'"
          class="text-xs text-muted"
        >
          Feedback recorded during approval
        </span>
      </div>
    </template>

    <div class="space-y-3">
      <ol
        v-if="comments.length"
        class="space-y-2.5"
      >
        <li
          v-for="item in comments"
          :key="item.id"
          class="rounded-md bg-elevated px-3.5 py-2.5 text-sm"
        >
          <p class="text-xs">
            <span class="font-medium text-highlighted">{{ item.author }}</span>
            <span
              v-if="item.step_title"
              class="text-muted"
            > · {{ item.step_title }}</span>
            <span
              v-if="item.created_at"
              class="text-muted"
            > · {{ formatDateTime(item.created_at) }}</span>
          </p>
          <p class="mt-1 whitespace-pre-line text-sm text-default">
            {{ item.body }}
          </p>
        </li>
      </ol>
      <p
        v-else
        class="text-xs text-muted"
      >
        No review comments on {{ tabLabel }} yet.
      </p>

      <form
        v-if="canComment"
        class="space-y-2 border-t border-default pt-3"
        @submit.prevent="addComment"
      >
        <UAlert
          v-if="failure"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="failure"
        />
        <UTextarea
          v-model="body"
          :rows="2"
          :maxlength="TEXT_LIMITS.long"
          class="w-full"
          :aria-label="`Comment on ${tabLabel}`"
          :placeholder="`Add a review comment for ${tabLabel}`"
        />
        <div class="flex items-center justify-end gap-3">
          <FieldCount
            class="text-xs"
            :value="body"
            :max="TEXT_LIMITS.long"
          />
          <UButton
            type="submit"
            size="sm"
            icon="i-lucide-send"
            label="Add comment"
            :disabled="!body.trim() || busy"
            :loading="busy"
          />
        </div>
      </form>
    </div>
  </UCard>
</template>
