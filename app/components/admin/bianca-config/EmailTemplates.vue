<script setup lang="ts">
/**
 * Administration > BIA configuration > Email templates.
 */
const { can } = useAuth()
const editable = computed(() => can('bianca.config.manage') || can('bianca.approval.manage'))
</script>

<template>
  <AdminModuleEmailTemplates
    cache-key="bianca-email-templates"
    :api="biancaEmailTemplatesApi"
    :editable="editable"
    module-name="BIA"
    module-full-name="Business Impact Analysis"
    read-only-description="Only authorized BIA configuration or BCM administrators may modify notification templates."
    action-controls-text="Includes Direct Email Decision Controls (Approve BIA · Return for Revision · Download Excel)"
  />
</template>
