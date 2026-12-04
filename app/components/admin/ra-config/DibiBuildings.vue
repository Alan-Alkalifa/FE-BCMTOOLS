<script setup lang="ts">
/**
 * RA configuration > Past disasters: the buildings and branches of one area, each linking to
 * Master building (shown to sites.master). Read when the list is opened.
 */
const props = defineProps<{ areaKey: string, area: string }>()

const { data, error, refresh } = useAsyncData(
  `ra-config-dibi-buildings-${props.areaKey}`,
  () => raLiveSourcesApi.dibiArea(props.areaKey, {}),
)
</script>

<template>
  <div class="w-80 max-w-[90vw] p-3 text-left text-sm">
    <p class="mb-2 font-medium text-highlighted">
      Affected buildings<template v-if="area">
        in {{ area }}
      </template>
    </p>
    <div
      v-if="error"
      class="space-y-2"
    >
      <p class="text-error">
        {{ adminErrorText(error) }}
      </p>
      <UButton
        color="neutral"
        variant="outline"
        size="xs"
        label="Try again"
        @click="refresh()"
      />
    </div>
    <p
      v-else-if="!data"
      class="text-muted"
      role="status"
    >
      Loading the buildings…
    </p>
    <ul
      v-else
      class="max-h-72 divide-y divide-default overflow-y-auto"
    >
      <li
        v-for="building in data.buildings"
        :key="building.id"
        class="py-1.5"
      >
        <NuxtLink
          :to="masterBuildingPath(building.id)"
          class="text-primary hover:underline"
        >
          <span class="text-muted tabular-nums">{{ building.code }}</span> {{ building.name }}
        </NuxtLink>
        <span class="block text-xs text-muted">{{ RA_PLACE_KIND_LABEL[building.kind] }}</span>
      </li>
    </ul>
  </div>
</template>
