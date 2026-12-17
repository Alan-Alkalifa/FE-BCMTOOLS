<script setup lang="ts">
/** The former Master data › Historical data: opens RA HO's, or RA Branch's for someone who only
 *  has that side, with the same filters. */
definePageMeta({
  middleware: [(to) => {
    const { can } = useAuth()
    const path = !can('ra.access') && can('ra_branch.access') ? '/ra-branch/historical-data' : '/ra/historical-data'
    return navigateTo({ path, query: to.query }, { replace: true })
  }],
})
</script>

<template>
  <div />
</template>
