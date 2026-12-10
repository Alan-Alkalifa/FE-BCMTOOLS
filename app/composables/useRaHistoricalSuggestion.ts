import type { MaybeRefOrGetter } from 'vue'
import type { RaRatingValue } from '~/utils/ra'

/**
 * The Historical of occurrence the outside sources suggest for a hazard (RA HO and RA Branch).
 * BNPB's DIBI speaks first: the rating of its records in the building's regency over the review
 * years. BCM Sites (the events that affected the building) speaks only when DIBI has none.
 * `suggest` is called with the rating; the form uses it to fill an empty rating, and a rating
 * already set is never changed. RA configuration > Past disasters switches the sources on.
 */
export function useRaHistoricalSuggestion(
  locationId: MaybeRefOrGetter<number>,
  code: MaybeRefOrGetter<string>,
  years: MaybeRefOrGetter<{ from: number | null, to: number | null }>,
  suggest: (rating: RaRatingValue) => void,
) {
  const { data } = useRaPastDisasters(locationId, years)
  const dibiRating = computed<RaRatingValue | null>(() => {
    const value = data.value
    return value?.synced_at ? value.hazards[toValue(code)]?.rating ?? null : null
  })
  const sitesRating = computed<RaRatingValue | null>(() => data.value?.sites?.hazards[toValue(code)]?.rating ?? null)
  // The hazard is part of what is watched: two hazards with the same rating each get theirs.
  watch(() => [toValue(code), dibiRating.value] as const, ([, rating]) => {
    if (rating !== null && rating !== undefined) suggest(rating)
  }, { immediate: true })
  watch(() => [toValue(code), dibiRating.value ? null : sitesRating.value] as const, ([, rating]) => {
    if (rating !== null && rating !== undefined) suggest(rating)
  }, { immediate: true })
}
