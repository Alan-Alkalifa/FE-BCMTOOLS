<script setup lang="ts">
import type { BcpPlan } from '~/composables/useBcp'

/**
 * BCP > Approval detail: renders BcpDecisionPanel (Approve / Return for changes + Board tools)
 * above the full read-only BcpRecord tabs.
 */
definePageMeta({ permission: 'bcp.access' })

function handleDecided(updated: BcpPlan, onSaved: (plan: BcpPlan) => void) {
  onSaved(updated)
  refreshBcpApprovalCaches(updated.id)
}
</script>

<template>
  <BcpRecord section="approval">
    <template #before-tabs="{ plan, onDecided, onCommented }">
      <BcpDecisionPanel
        :plan="plan"
        @decided="(updated) => handleDecided(updated, onDecided)"
        @commented="onCommented"
      />
    </template>
  </BcpRecord>
</template>
