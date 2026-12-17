<script setup lang="ts">
import type { RaAssessmentSummary } from '~/composables/useRa'

/**
 * The building's last final RA, as SCCA's "Previous final characteristics" box on its Application
 * tab: the highest residual, the hazards rated, when it became final and its ref. no. as a link.
 * Shown only when the building has a final RA.
 */
defineProps<{ final: RaAssessmentSummary }>()

const ra = useRaModule()
</script>

<template>
  <div
    class="rounded-md border border-default p-3 text-sm sm:col-span-2"
    data-testid="previous-final"
  >
    <p class="font-medium text-highlighted">
      Previous final ratings
    </p>
    <dl class="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4">
      <div>
        <dt class="text-xs text-muted">
          Highest residual
        </dt>
        <dd>
          <StatusBadge
            v-if="final.highest_residual_level"
            :scale="raRiskLevel"
            :value="final.highest_residual_level"
            size="sm"
          />
          <template v-else>
            —
          </template>
        </dd>
      </div>
      <div>
        <dt class="text-xs text-muted">
          Hazards rated
        </dt>
        <dd class="tabular-nums">
          {{ formatNumber(final.rated_count, 0) }} of {{ formatNumber(final.hazard_count, 0) }}
        </dd>
      </div>
      <div>
        <dt class="text-xs text-muted">
          Final on
        </dt>
        <dd>{{ final.approved_at ? formatDate(final.approved_at) : '—' }}</dd>
      </div>
      <div>
        <dt class="text-xs text-muted">
          From
        </dt>
        <dd>
          <NuxtLink
            :to="raPath(ra.kind, 'monitoring', final.id)"
            class="font-mono text-xs text-primary hover:underline"
          >
            {{ final.ref_no ?? `#${final.id}` }}
          </NuxtLink>
        </dd>
      </div>
    </dl>
  </div>
</template>
