<script setup lang="ts">
import type { AdminUserBuilding } from '~/composables/useAdmin'

/**
 * A user's Location: one of the buildings and branches in service (RA HO and RA Branch),
 * searched by name or code and shown as "code · name". The model is the building's name (the
 * Sites app matches users to buildings by it). A stored name that matches no building stays
 * shown as it is until another is picked; the clear button empties it.
 */
const model = defineModel<string>({ default: '' })
const props = withDefaults(defineProps<{ id?: string, ariaLabel?: string }>(), {
  id: undefined,
  ariaLabel: 'Location',
})

const search = ref('')
const found = ref<AdminUserBuilding[]>([])
const loading = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined

async function load(term: string) {
  loading.value = true
  try {
    found.value = (await adminApi.userBuildings(term)).items
  } catch {
    found.value = []
  } finally {
    loading.value = false
  }
}

watch(search, (term) => {
  clearTimeout(timer)
  timer = setTimeout(() => load(term.trim()), 250)
})
onMounted(() => load(''))
onBeforeUnmount(() => clearTimeout(timer))

function label(building: AdminUserBuilding) {
  return building.code ? `${building.code} · ${building.name}` : building.name
}
const items = computed(() => {
  const rows = found.value.map((building) => ({ label: label(building), value: building.name }))
  // The stored value, as it is, when this search didn't bring its building (or none has it).
  if (model.value && !rows.some((row) => row.value === model.value)) rows.unshift({ label: model.value, value: model.value })
  return rows
})
</script>

<template>
  <div class="flex min-w-0 gap-2">
    <USelectMenu
      :id="props.id"
      v-model:search-term="search"
      :model-value="model || undefined"
      :items="items"
      value-key="value"
      label-key="label"
      :loading="loading"
      ignore-filter
      icon="i-lucide-building-2"
      placeholder="Find a building by name or code"
      :aria-label="ariaLabel"
      class="w-full min-w-0"
      @update:model-value="model = $event ?? ''"
    >
      <template #empty>
        No building in service matches.
      </template>
    </USelectMenu>
    <UButton
      v-if="model"
      color="neutral"
      variant="ghost"
      icon="i-lucide-x"
      :aria-label="`Clear ${ariaLabel}`"
      @click="model = ''"
    />
  </div>
</template>
