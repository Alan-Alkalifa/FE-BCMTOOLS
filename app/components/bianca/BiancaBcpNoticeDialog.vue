<script setup lang="ts">
import type { BiancaBcpRequired } from '~/composables/useBianca'

/**
 * After a BIA is submitted with business critical functions (MoM 14 Dec 2026): thanks the
 * coordinator and says the Group must fill in a BCP once this BIA is fully approved (final).
 * BCP > Manage makes the BCP from the final BIA only.
 */
const props = defineProps<{ refNo: string | null, required: BiancaBcpRequired }>()
const emit = defineEmits<{ close: [] }>()

const SHOWN = 5
const categories = computed(() => props.required.categories.join(' or '))
const more = computed(() => Math.max(0, props.required.names.length - SHOWN))
</script>

<template>
  <UModal
    title="Thank you for completing this period's BIA"
    :description="`${refNo ?? 'Your BIA'} is now in approval.`"
    :dismissible="false"
    :close="false"
  >
    <template #body>
      <div class="space-y-4 text-sm">
        <UAlert
          color="warning"
          variant="subtle"
          icon="i-lucide-shield-alert"
          :title="`${required.functions} business function${required.functions === 1 ? ' is' : 's are'} ${categories}`"
          description="Your Group must fill in a BCP once this BIA is fully approved (final). The BCP can only be made from the final BIA, in BCP › Manage."
        />
        <ul class="list-inside list-disc space-y-1 text-muted">
          <li
            v-for="name in required.names.slice(0, SHOWN)"
            :key="name"
          >
            {{ name }}
          </li>
          <li
            v-if="more"
            class="list-none"
          >
            and {{ more }} more
          </li>
        </ul>
      </div>
    </template>
    <template #footer>
      <div class="flex w-full justify-end">
        <UButton
          label="OK, understood"
          @click="emit('close')"
        />
      </div>
    </template>
  </UModal>
</template>
