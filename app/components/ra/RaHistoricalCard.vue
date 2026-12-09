<script setup lang="ts">
import type { RaGuide } from '~/composables/useRa'

/**
 * The Historical card of the hazard rating form (RA HO and RA Branch): the Historical of
 * occurrence rating, the review years, and what each outside source recorded for the hazard
 * around the building over those years, one collapsible section per source. One Export button in
 * the header downloads all of it as Excel, a sheet per source.
 *
 * The sources' own suggestion fills an empty rating (`useRaHistoricalSuggestion`); a rating that
 * is already set is never changed. The sources are switched on in RA configuration > Past
 * disasters.
 */
const props = defineProps<{
  locationId: number
  code: string
  guides: RaGuide[]
  issue?: string
  yearsIssue?: string
  disabled?: boolean
}>()
const historical = defineModel<RaRatingValue>('historical', { required: true })
const reviewFrom = defineModel<number | null>('from', { required: true })
const reviewTo = defineModel<number | null>('to', { required: true })

const toast = useToast()
const yearItems = raYearItems()
const defaultYears = raDefaultReviewYears()
const years = computed(() => ({ from: reviewFrom.value, to: reviewTo.value }))

useRaHistoricalSuggestion(() => props.locationId, () => props.code, years, (rating) => {
  if (!props.disabled && (historical.value === null || historical.value === undefined)) historical.value = rating
})

const { data: records } = useRaPastRecords(() => props.locationId, () => props.code, years)

const exporting = ref(false)
async function exportRecords() {
  if (exporting.value) return
  exporting.value = true
  try {
    await downloadRaPastRecords(props.locationId, props.code, years.value)
  } catch (error) {
    toast.add({ title: 'Could not export the past occurrences', description: apiErrorMessage(error), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    exporting.value = false
  }
}
</script>

<template>
  <UCard data-testid="historical-card">
    <template #header>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="font-semibold">
          Historical
        </h3>
        <UButton
          color="neutral"
          variant="outline"
          size="sm"
          icon="i-lucide-download"
          label="Export"
          :loading="exporting"
          :disabled="!records?.sources.length"
          @click="exportRecords"
        />
      </div>
    </template>
    <div class="space-y-4">
      <div class="grid items-start gap-4 sm:grid-cols-2">
        <RaRatingSelect
          v-model="historical"
          label="Historical of occurrence"
          :guides="guides"
          :issue="issue"
          :disabled="disabled"
        />
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField
            label="Review past occurrences from"
            name="review_from_year"
          >
            <USelectMenu
              v-model="reviewFrom"
              value-key="value"
              :items="yearItems"
              :placeholder="String(defaultYears.from)"
              :disabled="disabled"
              :search-input="false"
              :clear="!disabled"
              class="w-full"
              aria-label="Review past occurrences from"
            />
          </UFormField>
          <UFormField
            label="to"
            name="review_to_year"
            :error="yearsIssue"
          >
            <USelectMenu
              v-model="reviewTo"
              value-key="value"
              :items="yearItems"
              :placeholder="String(defaultYears.to)"
              :disabled="disabled"
              :search-input="false"
              :clear="!disabled"
              class="w-full"
              aria-label="Review past occurrences to"
            />
          </UFormField>
        </div>
      </div>
      <div
        v-if="records?.sources.length"
        class="space-y-3"
        data-testid="past-sources"
      >
        <RaHistoricalSource
          v-for="source in records.sources"
          :key="source.key"
          :source="source"
          :from-year="records.from_year"
          :to-year="records.to_year"
        />
      </div>
    </div>
  </UCard>
</template>
