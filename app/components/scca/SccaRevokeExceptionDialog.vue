<script setup lang="ts">
import type { SccaWindowException } from '~/composables/useScca'

/**
 * Revoke a window exception: it ends now, and the note (why) goes to the audit log. Drafts
 * already started under it keep their last day to submit.
 */
const props = defineProps<{ exception: SccaWindowException }>()
const emit = defineEmits<{ close: [revoked?: SccaWindowException] }>()

const toast = useToast()
const note = ref('')
const busy = ref(false)
const error = ref<string>()

async function revoke() {
  error.value = undefined
  if (!note.value.trim()) {
    error.value = 'Say why it ends now.'
    return
  }
  busy.value = true
  try {
    const revoked = await sccaWindowExceptionApi.revoke(props.exception.id, note.value.trim())
    toast.add({ title: 'Exception revoked', color: 'success', icon: 'i-lucide-circle-check' })
    emit('close', revoked)
  } catch (failure) {
    const data = (failure as { data?: { details?: Record<string, string> } }).data
    error.value = data?.details?.note ?? apiErrorMessage(failure)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <UModal
    :title="`Revoke the exception for ${exception.application_name ?? exception.application_code}?`"
    description="It ends now: the application can't be started for this reason outside a window. Drafts already started under it keep their last day to submit."
  >
    <template #body>
      <form
        id="scca-revoke-exception-form"
        novalidate
        @submit.prevent="revoke"
      >
        <UFormField
          label="Why it ends now"
          name="note"
          required
          help="Kept in the audit log."
          :error="error"
        >
          <UTextarea
            v-model="note"
            :maxlength="2000"
            :rows="3"
            class="w-full"
          />
        </UFormField>
      </form>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          color="neutral"
          variant="outline"
          label="Cancel"
          @click="emit('close')"
        />
        <UButton
          type="submit"
          form="scca-revoke-exception-form"
          color="error"
          label="Revoke exception"
          :loading="busy"
        />
      </div>
    </template>
  </UModal>
</template>
