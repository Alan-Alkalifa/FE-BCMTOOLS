<script setup lang="ts">
import type { BiancaFunction } from '~/composables/useBianca'
import { BIANCA_PARTS, type BiancaPart } from '~/utils/biancaParts'

/**
 * The report of a BIA's business functions, read only: each part of the workbook for the picked
 * function (?fn=, 1-based). Print picks the parts and the functions to print; a BIA sent for
 * approval also downloads as a PDF or an Excel file. The Appendix opens it.
 */
definePageMeta({ permission: 'bianca.access' })

const route = useRoute()
const router = useRouter()
const id = computed(() => Number(route.params.id))
const fromQuery = computed(() => (typeof route.query.from === 'string' ? route.query.from : undefined))
const originQuery = computed(() => (typeof route.query.origin === 'string' ? route.query.origin : undefined))
const backTarget = computed<string | undefined>(() => {
  if (!data.value) return undefined
  if (fromQuery.value === 'monitoring') {
    return `/bianca/monitoring/${data.value.id}${originQuery.value ? `?from=${encodeURIComponent(originQuery.value)}` : ''}`
  }
  if (fromQuery.value === 'approval') {
    return `/bianca/approval/${data.value.id}`
  }
  return `${biancaPath(data.value.id)}?tab=appendix`
})
const backLabel = computed(() => {
  if (fromQuery.value === 'monitoring') return 'Back to monitoring'
  if (fromQuery.value === 'approval') return 'Back to approval'
  return editable.value ? 'Back to the form' : 'Back to the BIA'
})
const { data, status, error, refresh } = useBiancaAssessment(id)
// A tab kept open shows the BIA as saved now, not as it was when the tab first opened.
onActivated(() => {
  if (data.value) refresh()
})
const { data: lookups } = useBiancaLookups(id)
const showSkeleton = useDelayedLoading(() => status.value === 'pending' && !data.value)
const exportAll = useBiancaReportExcel()
const exportFunction = useBiancaReportExcel()
const legacyAll = useBiancaExport()
const legacyFunction = useBiancaExport()
const pdf = useBiancaPdf()

useHead({ title: computed(() => `Report ${data.value?.ref_no ?? 'BIA'} · BCM Tools`) })

const functions = computed(() => data.value?.functions ?? [])
/** The function shown (1-based, as in the address). */
const number = computed({
  get: () => {
    const value = Number(route.query.fn) || 1
    return Math.min(Math.max(value, 1), Math.max(functions.value.length, 1))
  },
  set: (value: number) => {
    router.replace({ query: { ...route.query, fn: String(value) } })
  },
})
const fn = computed<BiancaFunction | undefined>(() => functions.value[number.value - 1])
const functionItems = computed(() => functions.value.map((item, index) => ({ label: `${index + 1}. ${item.name}`, value: index + 1 })))
const periods = computed(() => lookups.value?.periods ?? [])

const shown = (value: unknown) => (value == null || value === '' ? '—' : String(value))

const editable = computed(() => !!data.value?.can_edit)
/** A draft is only printed (from the page); the PDF and the Excel export are for a BIA sent on. */
const isDraft = computed(() => data.value?.status === 'draft')

// --- Print: the parts and the functions picked, as the page shows them --------------------------
const partItems = BIANCA_PARTS.map((item) => ({ label: item.label, value: item.value }))
const printOpen = ref(false)
const printParts = ref<BiancaPart[]>(BIANCA_PARTS.map((item) => item.value))
const printFunctions = ref<string[]>([])
const printItems = computed(() => functions.value.map((item, index) => ({ label: `${index + 1}. ${item.name}`, value: String(index + 1) })))
/** What is being printed: set when Print is pressed, so the page shows only that while it prints. */
const printing = ref<{ parts: BiancaPart[], functions: number[] } | null>(null)
function openPrint() {
  printFunctions.value = printItems.value.map((item) => item.value)
  printOpen.value = true
}
/** Print once the dialog has gone (a dialog still fading out would print on every page). */
let printWhenClosed = false
function print() {
  printing.value = { parts: [...printParts.value], functions: printFunctions.value.map(Number).sort((a, b) => a - b) }
  printWhenClosed = true
  printOpen.value = false
}
async function onPrintClosed() {
  if (!printWhenClosed) return
  printWhenClosed = false
  await nextTick()
  window.print()
}
onMounted(() => window.addEventListener('afterprint', () => (printing.value = null)))
</script>

<template>
  <AppPage
    :title="data?.ref_no ? `Report · BIA ${data.ref_no}` : 'Report'"
    icon="i-lucide-file-text"
    :crumbs="[
      { label: 'BIANCA' },
      fromQuery === 'monitoring'
        ? { label: 'Monitoring', to: '/bianca/monitoring' }
        : fromQuery === 'approval'
          ? { label: 'Approval', to: '/bianca/approval' }
          : { label: 'Manage', to: '/bianca/manage' },
      { label: data?.ref_no ?? 'BIA', to: backTarget },
      { label: 'Report' },
    ]"
  >
    <SkeletonTable
      v-if="showSkeleton"
      :columns="3"
      label="Loading the report"
    />
    <UAlert
      v-else-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Could not open this BIA"
      :description="error.statusCode === 404 ? 'It does not exist, or you cannot open it.' : error.message"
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

    <!-- Printed in landscape (main.css): the wide tables keep every column and one-line headers -->
    <div
      v-else-if="data"
      class="space-y-6"
      data-print-landscape
    >
      <!-- The BIA, and what to do with the report -->
      <UCard>
        <dl class="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-12">
          <div class="lg:col-span-2">
            <dt class="text-xs text-muted">
              BIA
            </dt>
            <dd class="mt-0.5 font-mono font-semibold whitespace-nowrap text-highlighted">
              {{ data.ref_no ?? `#${data.id}` }}
            </dd>
          </div>
          <div class="lg:col-span-3">
            <dt class="text-xs text-muted">
              Directorate
            </dt>
            <dd class="mt-0.5 font-medium text-highlighted">
              {{ shown(data.directorate) }}
            </dd>
          </div>
          <div class="lg:col-span-3">
            <dt class="text-xs text-muted">
              Sub directorate
            </dt>
            <dd class="mt-0.5 font-medium text-highlighted">
              {{ shown(data.sub_directorate) }}
            </dd>
          </div>
          <div class="lg:col-span-4">
            <dt class="text-xs text-muted">
              Group
            </dt>
            <dd class="mt-0.5 font-medium text-highlighted">
              {{ shown(data.org_group) }}
            </dd>
          </div>
        </dl>

        <div class="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-default pt-3.5 print:hidden">
          <UButton
            color="neutral"
            variant="outline"
            icon="i-lucide-arrow-left"
            :label="backLabel"
            :to="backTarget"
          />
          <div class="flex flex-wrap items-center gap-2">
            <UButton
              v-if="functions.length"
              icon="i-lucide-printer"
              label="Print"
              @click="openPrint"
            />
            <template v-if="!isDraft">
              <UButton
                color="neutral"
                variant="outline"
                icon="i-lucide-file-down"
                label="Download PDF"
                :loading="pdf.busy.value"
                @click="pdf.run(data.id)"
              />
              <UButton
                color="neutral"
                variant="outline"
                icon="i-lucide-file-spreadsheet"
                label="Export all to Excel"
                title="A report to calculate with: tables, key figures and charts"
                :loading="exportAll.busy.value"
                @click="exportAll.run(data.id)"
              />
              <UButton
                color="neutral"
                variant="outline"
                icon="i-lucide-file-spreadsheet"
                label="Excel legacy"
                aria-label="Export all to Excel legacy"
                title="The BIA workbook, in the template's layout (to fill in and upload back)"
                :loading="legacyAll.busy.value"
                @click="legacyAll.run(data.id)"
              />
            </template>
          </div>
        </div>
      </UCard>

      <UAlert
        v-if="!functions.length"
        color="neutral"
        variant="subtle"
        icon="i-lucide-info"
        title="This BIA has no business functions yet."
      />

      <template v-else-if="fn && !printing">
        <!-- The function shown -->
        <div class="flex flex-wrap items-end justify-between gap-3 print:hidden">
          <UFormField
            label="Business function"
            class="w-full max-w-md"
          >
            <USelect
              v-model="number"
              :items="functionItems"
              class="w-full"
            />
          </UFormField>
          <div class="flex flex-wrap gap-2">
            <UButton
              v-if="editable"
              color="neutral"
              variant="ghost"
              icon="i-lucide-pencil"
              label="Edit in the form"
              :to="`${biancaPath(data.id)}?tab=functions`"
            />
            <UButton
              v-if="!isDraft"
              color="neutral"
              variant="outline"
              icon="i-lucide-file-spreadsheet"
              label="Export this function to Excel"
              :loading="exportFunction.busy.value"
              @click="exportFunction.run(data.id, [number])"
            />
            <UButton
              v-if="!isDraft"
              color="neutral"
              variant="outline"
              icon="i-lucide-file-spreadsheet"
              label="Excel legacy"
              aria-label="Export this function to Excel legacy"
              :loading="legacyFunction.busy.value"
              @click="legacyFunction.run(data.id, [number])"
            />
          </div>
        </div>

        <BiancaFunctionReport
          :fn="fn"
          :number="number"
          :periods="periods"
        />
      </template>
      <!-- Printing: the functions and the parts picked, one function to a page -->
      <template v-else-if="printing">
        <BiancaFunctionReport
          v-for="(picked, index) in printing.functions"
          :key="picked"
          :fn="functions[picked - 1]!"
          :number="picked"
          :periods="periods"
          :parts="printing.parts"
          :class="index ? 'break-before-page' : ''"
        />
      </template>
    </div>

    <UModal
      v-model:open="printOpen"
      title="Print the report"
      description="Pick the parts and the business functions to print."
      :ui="{ overlay: 'print:hidden', content: 'print:hidden', footer: 'justify-end' }"
      @after:leave="onPrintClosed"
    >
      <template #body>
        <div class="grid gap-6 sm:grid-cols-2">
          <UFormField label="Parts">
            <UCheckboxGroup
              v-model="printParts"
              :items="partItems"
            />
            <div class="mt-2 flex gap-3">
              <UButton
                variant="link"
                size="xs"
                class="px-0"
                label="All"
                @click="printParts = BIANCA_PARTS.map((item) => item.value)"
              />
              <UButton
                variant="link"
                size="xs"
                class="px-0"
                label="None"
                @click="printParts = []"
              />
            </div>
          </UFormField>
          <UFormField label="Business functions">
            <UCheckboxGroup
              v-model="printFunctions"
              :items="printItems"
            />
            <div class="mt-2 flex gap-3">
              <UButton
                variant="link"
                size="xs"
                class="px-0"
                label="All"
                @click="printFunctions = printItems.map((item) => item.value)"
              />
              <UButton
                variant="link"
                size="xs"
                class="px-0"
                label="None"
                @click="printFunctions = []"
              />
            </div>
          </UFormField>
        </div>
      </template>
      <template #footer>
        <UButton
          color="neutral"
          variant="ghost"
          label="Cancel"
          @click="printOpen = false"
        />
        <UButton
          icon="i-lucide-printer"
          label="Print"
          :disabled="!printParts.length || !printFunctions.length"
          @click="print"
        />
      </template>
    </UModal>
  </AppPage>
</template>
