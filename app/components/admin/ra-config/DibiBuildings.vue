<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { RaDibiAreaDetail } from '~/composables/useRaConfigAdmin'

/**
 * RA configuration > Past disasters: the buildings and branches of one area in a dialog, as a
 * table (head office buildings first, then branches, by name), each linking to Master building
 * (opened by sites.master). Read when the dialog opens; 20 a page.
 */
const props = defineProps<{ areaKey: string, area: string, count: number }>()
const emit = defineEmits<{ close: [] }>()

const { data, status, error, refresh } = useAsyncData(
  `ra-config-dibi-buildings-${props.areaKey}`,
  () => raLiveSourcesApi.dibiArea(props.areaKey, {}),
)

type Building = RaDibiAreaDetail['buildings'][number]
const columns: TableColumn<Building>[] = [
  { accessorKey: 'code', header: 'Code' },
  { accessorKey: 'name', header: 'Name' },
  { accessorKey: 'kind', header: 'Type' },
  { accessorKey: 'city', header: 'City' },
]

const page = ref(1)
const perPage = ref(ROWS_PER_PAGE)
watch(perPage, () => (page.value = 1))
const buildings = computed(() => data.value?.buildings ?? [])
const rows = computed(() => buildings.value.slice((page.value - 1) * perPage.value, page.value * perPage.value))
const total = computed(() => (data.value ? buildings.value.length : props.count))
</script>

<template>
  <UModal
    :title="area ? `Affected buildings in ${area}` : 'Affected buildings'"
    :description="`${formatNumber(total, 0)} ${total === 1 ? 'building' : 'buildings'}`"
    :ui="{ content: 'sm:max-w-3xl' }"
  >
    <template #body>
      <div class="-m-4 sm:-m-6">
        <UAlert
          v-if="error"
          class="m-4"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          title="Could not load the buildings"
          :description="adminErrorText(error)"
        >
          <template #actions>
            <UButton
              color="neutral"
              variant="outline"
              label="Try again"
              @click="refresh()"
            />
          </template>
        </UAlert>
        <template v-else>
          <UTable
            :data="rows"
            :columns="columns"
            :loading="status === 'pending'"
            :ui="{ th: 'first:ps-4 last:pe-4 whitespace-nowrap', td: 'first:ps-4 last:pe-4' }"
          >
            <template #code-cell="{ row }">
              <span class="font-mono text-xs">{{ row.original.code || '—' }}</span>
            </template>
            <template #name-cell="{ row }">
              <NuxtLink
                :to="masterBuildingPath(row.original.id)"
                class="text-primary hover:underline"
                @click="emit('close')"
              >
                {{ row.original.name }}
              </NuxtLink>
            </template>
            <template #kind-cell="{ row }">
              {{ RA_PLACE_KIND_LABEL[row.original.kind] }}
            </template>
            <template #city-cell="{ row }">
              {{ row.original.city || '—' }}
            </template>
            <template #empty>
              <p class="py-6 text-center text-sm text-muted">
                No building in service is in this area.
              </p>
            </template>
          </UTable>
          <TablePagination
            v-model:page="page"
            v-model:per-page="perPage"
            page-sizes
            :total="buildings.length"
            label="Affected buildings"
          />
        </template>
      </div>
    </template>
  </UModal>
</template>
