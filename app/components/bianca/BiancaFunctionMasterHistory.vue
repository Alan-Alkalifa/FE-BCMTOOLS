<script setup lang="ts">
import type { BiancaFunctionMasterDetail } from '~/composables/useBianca'
import { biancaStatus, biancaPath, type BiancaStatus } from '~/utils/bianca'

/**
 * Master data › Business functions: one row's history. Each BIA that had the function is a
 * version (oldest first), with what changed from the one before; the changes made in Master data
 * (renamed, taken off the lookup) are listed apart.
 */
const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{ detail: BiancaFunctionMasterDetail | null, loading?: boolean }>()

const versions = computed(() => [...(props.detail?.report ?? [])].reverse())
const EVENT = {
  renamed: { icon: 'i-lucide-pencil', text: (from: string | null, to: string | null) => `Renamed from ${from} to ${to}` },
  deactivated: { icon: 'i-lucide-circle-minus', text: () => 'Taken off the lookup' },
  reactivated: { icon: 'i-lucide-circle-check', text: () => 'Back on the lookup' },
} as const
function status(value: string | null) {
  return value ? biancaStatus[value as BiancaStatus] : undefined
}
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="detail ? detail.name : 'Business function'"
    :description="detail ? [detail.org_group, detail.sub_directorate, detail.directorate].filter(Boolean).join(' · ') : undefined"
    :ui="{ content: 'sm:max-w-2xl' }"
  >
    <template #body>
      <div
        v-if="loading && !detail"
        class="space-y-3"
      >
        <USkeleton
          v-for="n in 3"
          :key="n"
          class="h-20 w-full"
        />
      </div>
      <div
        v-else-if="detail"
        class="space-y-6"
      >
        <dl class="grid grid-cols-3 gap-3 rounded-md border border-default bg-elevated/40 p-3 text-sm">
          <div>
            <dt class="text-xs text-muted">
              Versions
            </dt>
            <dd class="font-medium tabular-nums">
              {{ detail.versions }}
            </dd>
          </div>
          <div>
            <dt class="text-xs text-muted">
              Looked up by
            </dt>
            <dd class="font-medium tabular-nums">
              {{ detail.used_by }} {{ detail.used_by === 1 ? 'function' : 'functions' }}
            </dd>
          </div>
          <div>
            <dt class="text-xs text-muted">
              Lookup
            </dt>
            <dd>
              <UBadge
                :label="detail.is_active ? 'Active' : 'Inactive'"
                :color="detail.is_active ? 'success' : 'neutral'"
                variant="subtle"
                size="sm"
              />
            </dd>
          </div>
        </dl>

        <section class="space-y-3">
          <h3 class="text-sm font-semibold">
            Versions, newest first
          </h3>
          <ol class="space-y-3">
            <li
              v-for="version in versions"
              :key="version.id"
              class="rounded-md border border-default"
            >
              <div class="flex flex-wrap items-center justify-between gap-2 border-b border-default px-3 py-2">
                <div class="min-w-0">
                  <NuxtLink
                    :to="biancaPath(version.assessment_id)"
                    class="font-medium text-primary hover:underline"
                  >
                    {{ version.ref_no ?? `BIA ${version.assessment_id}` }}
                  </NuxtLink>
                  <span class="text-sm text-muted">
                    <template v-if="version.period"> · {{ version.period }}</template>
                    · {{ formatDateTime(version.updated_at) }}
                  </span>
                  <p
                    v-if="version.name !== detail.name"
                    class="text-xs text-muted"
                  >
                    Named {{ version.name }} in this BIA
                  </p>
                </div>
                <UBadge
                  v-if="status(version.status)"
                  :label="status(version.status)!.label"
                  :color="status(version.status)!.color"
                  variant="subtle"
                  size="sm"
                />
              </div>
              <p
                v-if="version.first"
                class="px-3 py-2 text-sm text-muted"
              >
                First version: the function as this BIA put it in.
              </p>
              <p
                v-else-if="!version.changes.length"
                class="px-3 py-2 text-sm text-muted"
              >
                Nothing changed from the version before.
              </p>
              <div
                v-else
                class="overflow-x-auto"
              >
                <table class="w-full text-sm">
                  <thead class="bg-elevated/50 text-xs text-muted">
                    <tr>
                      <th class="px-3 py-1.5 text-start font-medium whitespace-nowrap">
                        Part
                      </th>
                      <th class="px-3 py-1.5 text-start font-medium">
                        Field
                      </th>
                      <th class="px-3 py-1.5 text-start font-medium">
                        Before
                      </th>
                      <th class="px-3 py-1.5 text-start font-medium">
                        After
                      </th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-default">
                    <tr
                      v-for="change in version.changes"
                      :key="`${change.part}-${change.field}`"
                    >
                      <td class="px-3 py-1.5 text-muted whitespace-nowrap">
                        {{ change.part }}
                      </td>
                      <td class="px-3 py-1.5">
                        {{ change.field }}
                      </td>
                      <td class="px-3 py-1.5 break-words text-muted line-through decoration-error/50">
                        {{ change.before ?? '—' }}
                      </td>
                      <td class="px-3 py-1.5 break-words">
                        {{ change.after ?? '—' }}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </li>
          </ol>
        </section>

        <section
          v-if="detail.events.length"
          class="space-y-2"
        >
          <h3 class="text-sm font-semibold">
            Changes in Master data
          </h3>
          <ul class="space-y-1.5 text-sm">
            <li
              v-for="(event, index) in [...detail.events].reverse()"
              :key="index"
              class="flex items-start gap-2"
            >
              <UIcon
                :name="EVENT[event.kind].icon"
                class="mt-0.5 size-4 shrink-0 text-muted"
              />
              <span>
                {{ EVENT[event.kind].text(event.old_value, event.new_value) }}
                <span class="text-xs text-muted">· {{ event.by ?? 'Someone' }} · {{ formatDateTime(event.at) }}</span>
              </span>
            </li>
          </ul>
        </section>
      </div>
    </template>
  </USlideover>
</template>
