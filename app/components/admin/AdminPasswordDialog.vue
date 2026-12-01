<script setup lang="ts">
import type { AdminUser } from '~/composables/useAdmin'

/** Email a password link, or set a temporary password the user must change. */
const props = defineProps<{ user: AdminUser }>()
const emit = defineEmits<{ close: [done?: boolean] }>()

const toast = useToast()
const mode = ref<'email' | 'password'>('email')
const password = ref('')
const busy = ref(false)
const error = ref<string | null>(null)
// Checked on submit and named under the field; the button stays enabled (a disabled button gives
// no reason). The error goes when the password or the choice changes.
const passwordError = ref<string | undefined>()
const passwordInput = useTemplateRef<{ inputRef: HTMLInputElement | null }>('passwordInput')
watch([password, mode], () => {
  passwordError.value = undefined
})

async function submit() {
  error.value = null
  if (mode.value === 'password') {
    passwordError.value = passwordProblem(password.value)
    if (passwordError.value) {
      passwordInput.value?.inputRef?.focus()
      return
    }
  }
  busy.value = true
  try {
    const result = await adminApi.resetPassword(props.user.id, mode.value === 'password' ? password.value : undefined)
    toast.add(mode.value === 'password'
      ? { title: 'Temporary password set', description: 'They must change it at the next sign-in.', color: 'success', icon: 'i-lucide-key-round' }
      : result.email_sent
        ? { title: 'Password link sent', description: `Emailed to ${props.user.email}.`, color: 'success', icon: 'i-lucide-mail-check' }
        : { title: 'The email couldn\'t be sent', description: 'Check Administration > Email settings and the audit log.', color: 'warning', icon: 'i-lucide-mail-x' })
    emit('close', true)
  } catch (failure) {
    error.value = adminErrorText(failure)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <UModal
    :title="`Password for ${user.display_name ?? user.username}`"
    :description="user.username"
  >
    <template #body>
      <form
        id="admin-password-form"
        class="space-y-4"
        @submit.prevent="submit"
      >
        <UAlert
          v-if="error"
          role="alert"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="error"
        />
        <URadioGroup
          v-model="mode"
          :items="[
            { value: 'email', label: 'Email a link', description: user.has_password ? 'A reset link that works once, for 30 minutes.' : 'An invitation link that works once, for 72 hours.' },
            { value: 'password', label: 'Set a temporary password', description: 'They must change it at the next sign-in.' },
          ]"
        />
        <UFormField
          v-if="mode === 'password'"
          label="Temporary password"
          name="password"
          :error="passwordError"
        >
          <!-- Another person's password, shown so it can be read out: autocomplete off keeps the
               browser from saving it as the administrator's own; spellcheck off keeps it out of
               the browser's spelling service. -->
          <UInput
            ref="passwordInput"
            v-model="password"
            autocomplete="off"
            spellcheck="false"
            required
            class="w-full font-mono"
          />
          <PasswordRules
            :password="password"
            class="mt-2"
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
          form="admin-password-form"
          :label="mode === 'email' ? 'Send link' : 'Set password'"
          :loading="busy"
        />
      </div>
    </template>
  </UModal>
</template>
