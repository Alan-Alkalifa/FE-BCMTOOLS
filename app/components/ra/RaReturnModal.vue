<script setup lang="ts">
import { z } from 'zod'

/** BCM's Reject (in approval) or Reopen (a final RA), worded like the signer's Reject: asks why it
 *  goes back to draft. Closes with the comment, or false. */
const props = withDefaults(defineProps<{ reopen?: boolean }>(), { reopen: false })
const emit = defineEmits<{ close: [comment: string | false] }>()

const schema = z.object({
  comment: z.string().trim()
    .min(1, props.reopen ? 'Give a reason for reopening.' : 'Give a reason for the rejection.')
    .max(TEXT_LIMITS.long, `Keep it under ${TEXT_LIMITS.long} characters.`),
})
const state = reactive({ comment: '' })

function onSubmit() {
  emit('close', state.comment.trim())
}
</script>

<template>
  <UModal
    :title="props.reopen ? 'Reopen this RA?' : 'Reject this RA?'"
    :description="props.reopen
      ? 'It goes back to draft and every approval is cleared. The signers stay assigned.'
      : 'It goes back to draft so it can be changed. Approvals given so far are cleared. The signers stay assigned.'"
    @update:open="(open) => !open && emit('close', false)"
  >
    <template #body>
      <UForm
        id="ra-return-form"
        :schema="schema"
        :state="state"
        @submit="onSubmit"
      >
        <UFormField
          label="Note"
          name="comment"
          required
          help="Shown on the RA until it is submitted again."
          eager-validation
        >
          <template #hint>
            <FieldCount
              :value="state.comment"
              :max="TEXT_LIMITS.long"
            />
          </template>
          <UTextarea
            v-model="state.comment"
            :maxlength="TEXT_LIMITS.long"
            :rows="4"
            autoresize
            autofocus
            class="w-full"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          color="neutral"
          variant="outline"
          label="Cancel"
          @click="emit('close', false)"
        />
        <UButton
          type="submit"
          form="ra-return-form"
          color="error"
          :label="props.reopen ? 'Reopen' : 'Reject'"
        />
      </div>
    </template>
  </UModal>
</template>
