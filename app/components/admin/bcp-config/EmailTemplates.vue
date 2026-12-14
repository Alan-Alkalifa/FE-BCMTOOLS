<script setup lang="ts">
/**
 * Administration > BCP configuration > Email templates.
 */
const { can } = useAuth()
const editable = computed(() =>
  can('bcp.config.manage') || can('bcp.reminders.manage') || can('bcp.approval.manage'),
)
</script>

<template>
  <AdminModuleEmailTemplates
    cache-key="bcp-email-templates"
    :api="bcpEmailTemplatesApi"
    :editable="editable"
    module-name="BCP"
    module-full-name="Business Continuity Plan"
    read-only-description="Only authorized BCP configuration or BCM administrators may modify notification templates."
  />
</template>
