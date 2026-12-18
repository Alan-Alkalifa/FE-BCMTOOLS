<script setup lang="ts">
import type { BiancaConfigVersion } from '~/composables/useBiancaConfigAdmin'
import type { BiancaEmailTemplateEntry, BiancaEmailTemplatesConfig } from '~/composables/useBiaWorkflow'
import type { ModuleEmailTemplatesApi } from '~/components/admin/ModuleEmailTemplates.vue'

/**
 * Administration > BIA configuration > Email templates (versioned per draft).
 */
const props = defineProps<{ version: BiancaConfigVersion, editable: boolean }>()
const emit = defineEmits<{ saved: [version: BiancaConfigVersion] }>()

let cachedMeta: BiancaEmailTemplatesConfig | null = null

const versionedApi: ModuleEmailTemplatesApi = {
  async get() {
    const meta = await biancaEmailTemplatesApi.get()
    cachedMeta = meta
    return {
      ...meta,
      templates: props.version.payload.email_templates ?? meta.templates,
    }
  },
  async save(templates: Record<string, BiancaEmailTemplateEntry>) {
    const updated = await biancaConfigApi.setEmailTemplates(props.version.id, {
      templates,
      revision: props.version.revision,
    })
    emit('saved', updated)
    const meta = cachedMeta ?? await biancaEmailTemplatesApi.get()
    return {
      ...meta,
      templates: updated.payload.email_templates ?? templates,
    }
  },
  preview: (body) => biancaEmailTemplatesApi.preview(body),
}
</script>

<template>
  <AdminModuleEmailTemplates
    cache-key="bianca-email-templates"
    :api="versionedApi"
    :editable="editable"
    :templates-override="version.payload.email_templates ?? null"
    :show-read-only-alert="false"
    :saved-notice="`Saved to draft ${version.code}. Review Changes and publish the version to activate.`"
    module-name="BIA"
    module-full-name="Business Impact Analysis"
    read-only-description="Start or select a draft BIA configuration version to edit email templates."
    action-controls-text="Includes Direct Email Decision Controls (Approve BIA · Return for Revision · Download Excel)"
  />
</template>
