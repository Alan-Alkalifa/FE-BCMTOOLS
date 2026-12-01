<script setup lang="ts">
definePageMeta({ public: true, layout: false })

useHead({ title: 'Set a new password · BCM Tools' })

const route = useRoute()
// The link's one-time token comes in the fragment (#token=…, never sent to a server) or, in
// links sent before 30 Nov 2026, the query (?token=…). It is kept in memory and taken out of the
// address bar at once, so it isn't left in the browser history or picked up by analytics.
const fromHash = new URLSearchParams(route.hash.replace(/^#/, '')).get('token')
const fromQuery = typeof route.query.token === 'string' ? route.query.token : null
const token = ref(fromHash || fromQuery || '')
if (fromHash !== null || fromQuery !== null) {
  const { token: _secret, ...rest } = route.query
  void navigateTo({ path: route.path, query: rest, hash: '' }, { replace: true })
}

const password = ref('')
const confirm = ref('')
const busy = ref(false)
const error = ref<string | null>(null)
// Checked on submit, named under each field (aria-invalid through UFormField), focus on the first;
// cleared as soon as the field changes. The button stays enabled: a disabled button gives no reason.
const fieldErrors = ref<{ password?: string, confirm?: string }>({})
const passwordInput = useTemplateRef<{ inputRef: HTMLInputElement | null }>('passwordInput')
const confirmInput = useTemplateRef<{ inputRef: HTMLInputElement | null }>('confirmInput')
watch(password, () => {
  fieldErrors.value.password = undefined
})
watch(confirm, () => {
  fieldErrors.value.confirm = undefined
})

async function onSubmit() {
  error.value = null
  fieldErrors.value = {
    password: passwordProblem(password.value),
    confirm: password.value === confirm.value ? undefined : 'The two passwords are different.',
  }
  if (fieldErrors.value.password || fieldErrors.value.confirm) {
    (fieldErrors.value.password ? passwordInput : confirmInput).value?.inputRef?.focus()
    return
  }
  busy.value = true
  try {
    await sealedFetch('/api/auth/reset', 'reset_password', { token: token.value, password: password.value })
    await navigateTo({ path: '/login', query: { reset: '1' } }, { replace: true })
  } catch (failure) {
    const details = (failure as { data?: { details?: Record<string, string> } }).data?.details
    if (details?.password && !details.token) {
      fieldErrors.value = { password: details.password }
      passwordInput.value?.inputRef?.focus()
    } else {
      error.value = details?.token ?? 'Couldn\'t set the password. Try again.'
    }
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <AuthShell
    title="Set a new password"
    description="Choose a password you don't use anywhere else."
  >
    <UAlert
      v-if="!token"
      color="warning"
      variant="subtle"
      icon="i-lucide-link-2-off"
      title="This link is incomplete"
      description="Open the link from your email again, or ask for a new one."
    >
      <template #actions>
        <UButton
          to="/forgot-password"
          color="neutral"
          variant="outline"
          label="Ask for a new link"
        />
      </template>
    </UAlert>

    <form
      v-else
      class="space-y-5"
      novalidate
      @submit.prevent="onSubmit"
    >
      <UAlert
        v-if="error"
        role="alert"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        :title="error"
      />
      <UFormField
        label="New password"
        name="password"
        :error="fieldErrors.password"
      >
        <UInput
          ref="passwordInput"
          v-model="password"
          type="password"
          autocomplete="new-password"
          enterkeyhint="next"
          required
          size="lg"
          class="w-full"
        />
        <!-- In the help slot, so the input's aria-describedby points at the rules. -->
        <template #help>
          <PasswordRules
            :password="password"
            :confirm="confirm"
          />
        </template>
      </UFormField>
      <UFormField
        label="Repeat the new password"
        name="confirm"
        :error="fieldErrors.confirm"
      >
        <UInput
          ref="confirmInput"
          v-model="confirm"
          type="password"
          autocomplete="new-password"
          enterkeyhint="done"
          required
          size="lg"
          class="w-full"
        />
      </UFormField>
      <UButton
        type="submit"
        block
        size="lg"
        label="Set password"
        :loading="busy"
        class="justify-center font-semibold"
      />
    </form>
  </AuthShell>
</template>
