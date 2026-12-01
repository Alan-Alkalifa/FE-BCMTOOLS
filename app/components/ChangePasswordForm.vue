<script setup lang="ts">
const props = defineProps<{ required?: boolean }>()
const emit = defineEmits<{ changed: [] }>()

const { changePassword, logout } = useAuth()
const toast = useToast()

const current = ref('')
const password = ref('')
const confirm = ref('')
const busy = ref(false)
const errors = ref<Record<string, string | undefined>>({})
// Checked on submit and named under each field (aria-invalid through UFormField), focus on the
// first; an error goes when its field changes. The button stays enabled: a disabled button gives
// no reason (design system > Forms > Validation).
const inputs = {
  current_password: useTemplateRef<{ inputRef: HTMLInputElement | null }>('currentInput'),
  password: useTemplateRef<{ inputRef: HTMLInputElement | null }>('passwordInput'),
  confirm: useTemplateRef<{ inputRef: HTMLInputElement | null }>('confirmInput'),
}
watch(current, () => {
  errors.value.current_password = undefined
})
watch(password, () => {
  errors.value.password = undefined
})
watch(confirm, () => {
  errors.value.confirm = undefined
})

function focusFirstError() {
  const first = (Object.keys(inputs) as (keyof typeof inputs)[]).find((field) => errors.value[field])
  if (first) inputs[first].value?.inputRef?.focus()
}

async function onSubmit() {
  errors.value = {
    current_password: current.value ? undefined : 'Enter your current password.',
    password: passwordProblem(password.value),
    confirm: password.value === confirm.value ? undefined : 'The two passwords are different.',
  }
  if (Object.values(errors.value).some(Boolean)) {
    focusFirstError()
    return
  }
  busy.value = true
  try {
    await changePassword(current.value, password.value)
    toast.add({ title: 'Password changed', color: 'success', icon: 'i-lucide-circle-check' })
    current.value = password.value = confirm.value = ''
    emit('changed')
  } catch (failure) {
    errors.value = (failure as { data?: { details?: Record<string, string> } }).data?.details
      ?? { password: 'Couldn\'t change the password. Try again.' }
    focusFirstError()
  } finally {
    busy.value = false
  }
}

async function signOut() {
  await logout()
  await navigateTo('/login')
}
</script>

<template>
  <form
    class="space-y-5"
    novalidate
    @submit.prevent="onSubmit"
  >
    <UFormField
      label="Current password"
      name="current_password"
      :error="errors.current_password"
      :help="props.required ? 'The temporary password you signed in with.' : undefined"
    >
      <UInput
        ref="currentInput"
        v-model="current"
        type="password"
        autocomplete="current-password"
        enterkeyhint="next"
        required
        class="w-full"
      />
    </UFormField>
    <UFormField
      label="New password"
      name="password"
      :error="errors.password"
    >
      <UInput
        ref="passwordInput"
        v-model="password"
        type="password"
        autocomplete="new-password"
        enterkeyhint="next"
        required
        class="w-full"
      />
      <!-- In the help slot, so the input's aria-describedby points at the rules. -->
      <template #help>
        <PasswordRules
          :password="password"
          :confirm="confirm"
        />
        <p class="mt-1 text-xs text-muted">
          You can't reuse any of your last 5 passwords.
        </p>
      </template>
    </UFormField>
    <UFormField
      label="Repeat the new password"
      name="confirm"
      :error="errors.confirm"
    >
      <UInput
        ref="confirmInput"
        v-model="confirm"
        type="password"
        autocomplete="new-password"
        enterkeyhint="done"
        required
        class="w-full"
      />
    </UFormField>
    <div class="flex flex-wrap items-center gap-3">
      <UButton
        type="submit"
        :label="props.required ? 'Set password and continue' : 'Change password'"
        :loading="busy"
      />
      <UButton
        v-if="props.required"
        color="neutral"
        variant="ghost"
        label="Sign out"
        @click="signOut"
      />
    </div>
  </form>
</template>
