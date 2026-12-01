import posthog from 'posthog-js'
import type { PostHog } from 'posthog-js'
import { redactEvent, redactNetworkRequest } from '~/utils/redact'

export default defineNuxtPlugin((nuxtApp) => {
  const { public: publicConfig } = useRuntimeConfig()
  const { projectToken, host } = publicConfig.posthog

  if (!projectToken || !host) {
    if (import.meta.dev) {
      const missingVariable = projectToken
        ? 'NUXT_PUBLIC_POSTHOG_HOST'
        : 'NUXT_PUBLIC_POSTHOG_PROJECT_TOKEN'
      throw new Error(`${missingVariable} variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once ${missingVariable} is configured`)
    }

    return { provide: { posthog: undefined as PostHog | undefined } }
  }

  const posthogClient = posthog.init(projectToken, {
    api_host: host,
    // Set-password links carry a one-time token in the URL (#token=, older links ?token=): never
    // send it, nor keep it in PostHog's cookie/localStorage ($initial_person_info is stored at
    // init, before any event). Hashes are dropped from every captured URL, the token query
    // parameter is masked, and before_send redacts whatever is left (utils/redact.ts).
    disable_capture_url_hashes: true,
    mask_personal_data_properties: true,
    custom_personal_data_properties: ['token'],
    before_send: redactEvent,
    session_recording: {
      maskAllInputs: true,
      // "Capture network payloads" can be switched on in PostHog's project settings without a
      // deploy; an explicit false here wins over it (posthog-js). API answers carry the CSRF
      // token (/api/me), people's details and sealed passwords: only the method, URL and timing
      // of a request may be recorded.
      recordHeaders: false,
      recordBody: false,
      maskCapturedNetworkRequestFn: (request) => redactNetworkRequest(request),
    },
    logs: {
      serviceName: 'bcm-frontend',
      environment: import.meta.env.MODE,
    },
    capture_exceptions: {
      capture_unhandled_errors: true,
      capture_unhandled_rejections: true,
      capture_console_errors: false,
    },
  })

  nuxtApp.hook('vue:error', (error) => {
    posthogClient.captureException(error)
  })

  return {
    provide: {
      posthog: posthogClient as PostHog,
    },
  }
})
