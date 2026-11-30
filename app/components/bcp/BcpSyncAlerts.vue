<script setup lang="ts">
import type { BcpMovePreview, BcpPlan, BcpRowAffected, BcpSyncPreview } from '~/composables/useBcp'

/**
 * The alerts above the tabs when a BCP is behind (D64-D66): its Group has a newer final BIA or an
 * application RTO changed (Review and sync), or a newer BCP configuration version is active (Move
 * to V{n}). Each opens a preview of what changes and what is kept; the coordinator confirms. A BCP
 * in approval gets the warning without a button (D65).
 */
/** `reload` refetches the BCP; a 409 waits for it before loading the preview again. */
const props = defineProps<{ plan: BcpPlan, dirty: boolean, reload: () => Promise<unknown> }>()
const emit = defineEmits<{ saved: [plan: BcpPlan] }>()
const toast = useToast()

const canEdit = computed(() => props.plan.permissions.can_edit)
const sync = computed(() => props.plan.sync)
const newer = computed(() => !!sync.value?.reasons.includes('newer_bia'))
const rtoText = computed(() => {
  const count = sync.value?.apps ?? 0
  return `The RTO of ${count} ${count === 1 ? 'application' : 'applications'} changed in the application master.`
})
const syncTitle = computed(() =>
  newer.value
    ? `${sync.value?.bia.ref_no ?? 'A newer BIA'} was finalised on ${formatDate(sync.value?.bia.finalised_at ?? null) ?? '—'}, after this BCP copied ${props.plan.bia.ref_no ?? 'its BIA'}.`
    : rtoText.value,
)
const syncDescription = computed(() => {
  const parts: string[] = []
  if (newer.value && sync.value?.reasons.includes('rto_changed')) parts.push(rtoText.value)
  if (props.plan.status === 'in_approval') parts.push('Approvers can return it to draft so the coordinator syncs it.')
  return parts.join(' ') || undefined
})
const blocked = computed(() => (props.dirty ? 'Save your changes first' : undefined))

// --- Sync ---------------------------------------------------------------------------------------
const syncOpen = ref(false)
const syncPreview = ref<BcpSyncPreview | null>(null)
const syncError = ref<string | null>(null)
const syncing = ref(false)
const syncLabel = computed(() => (syncPreview.value?.reasons.includes('newer_bia') ?? newer.value ? 'Sync from BIA' : 'Update RTOs'))
const syncHeading = computed(() =>
  (syncPreview.value?.reasons.includes('newer_bia') ?? newer.value)
    ? `Sync from ${syncPreview.value?.to_bia.ref_no ?? sync.value?.bia.ref_no ?? 'the BIA'}?`
    : 'Update the RTOs?',
)
async function loadSyncPreview() {
  syncPreview.value = null
  syncError.value = null
  try {
    syncPreview.value = await bcpApi.syncPreview(props.plan.id)
  } catch (failure) {
    syncError.value = bcpErrorText(failure)
  }
}
function openSync() {
  syncOpen.value = true
  void loadSyncPreview()
}
async function runSync() {
  const preview = syncPreview.value
  if (!preview) return
  syncing.value = true
  try {
    const saved = await bcpApi.sync(props.plan.id, { revision: props.plan.revision, bia_id: preview.to_bia.id ?? null })
    syncOpen.value = false
    emit('saved', saved)
    toast.add({
      title: preview.reasons.includes('newer_bia') ? `BCP synced from ${preview.to_bia.ref_no}.` : 'RTOs updated.',
      color: 'success',
      icon: 'i-lucide-circle-check',
    })
  } catch (failure) {
    if ((failure as { statusCode?: number })?.statusCode === 409) {
      // A newer BIA came in or someone saved meanwhile: show the latest differences.
      toast.add({ title: bcpErrorText(failure), color: 'warning', icon: 'i-lucide-refresh-cw', duration: 10000 })
      await props.reload()
      await loadSyncPreview()
    } else {
      syncError.value = bcpErrorText(failure)
    }
  } finally {
    syncing.value = false
  }
}

/** When the sync hands the Group to someone else: read-only, or not even open (D66 review). */
const lockText = computed(() =>
  syncPreview.value?.you_keep_access
    ? 'After the sync you are no longer this Group\'s coordinator, so the BCP becomes read-only for you.'
    : 'After the sync you are no longer this Group\'s coordinator, so you can\'t open this BCP any more.',
)

const FIELD_LABELS: Record<string, string> = {
  name: 'Name',
  seq: 'No',
  category: 'Category',
  expected_mtd: 'Expected MTD',
  rto: 'RTO',
}

// --- Move to V{n} -------------------------------------------------------------------------------
const moveOpen = ref(false)
const movePreview = ref<BcpMovePreview | null>(null)
const moveError = ref<string | null>(null)
const moving = ref(false)
const target = computed(() => props.plan.config.latest_code ?? 'the active version')
async function loadMovePreview() {
  movePreview.value = null
  moveError.value = null
  try {
    movePreview.value = await bcpApi.movePreview(props.plan.id)
  } catch (failure) {
    moveError.value = bcpErrorText(failure)
  }
}
function openMove() {
  moveOpen.value = true
  void loadMovePreview()
}
async function runMove() {
  const preview = movePreview.value
  if (!preview) return
  moving.value = true
  try {
    const saved = await bcpApi.moveVersion(props.plan.id, { revision: props.plan.revision, version_id: preview.to_id })
    moveOpen.value = false
    emit('saved', saved)
    toast.add({ title: `BCP moved to configuration ${preview.to}.`, color: 'success', icon: 'i-lucide-circle-check' })
  } catch (failure) {
    if ((failure as { statusCode?: number })?.statusCode === 409) {
      toast.add({ title: bcpErrorText(failure), color: 'warning', icon: 'i-lucide-refresh-cw', duration: 10000 })
      await props.reload()
      await loadMovePreview()
    } else {
      moveError.value = bcpErrorText(failure)
    }
  } finally {
    moving.value = false
  }
}
const moveEmpty = computed(() => {
  const value = movePreview.value
  return !!value && !value.conditions_added.length && !value.conditions_hidden.length && !value.conditions_returning.length && !value.columns_added.length
    && !value.new_standard_procedures.length && !value.signers_dropped.length && !value.signers_blocked.length && !value.rows_affected.length
})

function rowText(row: BcpRowAffected) {
  return `${row.condition}, ${row.scenario}: no longer covers ${row.dropped.join(', ')}${row.becomes_all ? '; it now covers all business critical functions, check it' : ''}`
}
</script>

<template>
  <div>
    <UAlert
      v-if="sync"
      class="mb-6"
      color="warning"
      variant="subtle"
      icon="i-lucide-refresh-cw"
      :title="syncTitle"
      :description="syncDescription"
    >
      <template
        v-if="canEdit"
        #actions
      >
        <UButton
          color="neutral"
          variant="outline"
          size="sm"
          label="Review and sync"
          :disabled="dirty"
          :title="blocked"
          @click="openSync"
        />
      </template>
    </UAlert>
    <UAlert
      v-if="plan.config.can_move"
      class="mb-6"
      color="info"
      variant="subtle"
      icon="i-lucide-file-cog"
      :title="`This BCP uses BCP configuration ${plan.config.code}. ${target} is active.`"
    >
      <template
        v-if="canEdit"
        #actions
      >
        <UButton
          color="neutral"
          variant="outline"
          size="sm"
          :label="`Move to ${target}`"
          :disabled="dirty"
          :title="blocked"
          @click="openMove"
        />
      </template>
    </UAlert>

    <UModal
      v-model:open="syncOpen"
      :title="syncHeading"
      description="What the sync changes in this BCP. What the unit filled in is kept."
      :ui="{ content: 'sm:max-w-2xl' }"
    >
      <template #body>
        <UAlert
          v-if="syncError"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="syncError"
        />
        <SkeletonCard
          v-else-if="!syncPreview"
          :lines="5"
        />
        <div
          v-else
          class="space-y-4 text-sm"
        >
          <UAlert
            v-if="!syncPreview.you_keep_editing"
            color="warning"
            variant="subtle"
            icon="i-lucide-lock"
            :title="lockText"
          />
          <section v-if="syncPreview.functions.added.length">
            <h3 class="font-medium text-highlighted">
              New functions
            </h3>
            <ul class="mt-1 list-disc ps-5">
              <li
                v-for="(fn, index) in syncPreview.functions.added"
                :key="index"
              >
                {{ fn.name }} <span class="text-muted">({{ fn.category ?? '—' }}, {{ fn.expected_mtd ?? '—' }})</span>
              </li>
            </ul>
          </section>
          <section v-if="syncPreview.functions.removed.length">
            <h3 class="font-medium text-highlighted">
              No longer in the BIA
            </h3>
            <p class="text-muted">
              They stay in the BCP, marked, until you remove them on the Summary BIA tab.
            </p>
            <ul class="mt-1 list-disc ps-5">
              <li
                v-for="(fn, index) in syncPreview.functions.removed"
                :key="index"
              >
                {{ fn.name }}
              </li>
            </ul>
          </section>
          <section v-if="syncPreview.functions.changed.length">
            <h3 class="font-medium text-highlighted">
              Changed
            </h3>
            <ul class="mt-1 list-disc ps-5">
              <li
                v-for="(change, index) in syncPreview.functions.changed"
                :key="index"
              >
                {{ change.name }}: {{ FIELD_LABELS[change.field] ?? change.field }}
                <span class="text-muted">{{ change.before ?? '—' }}</span> → {{ change.after ?? '—' }}
              </li>
            </ul>
          </section>
          <section v-if="syncPreview.coordinator || syncPreview.alternate">
            <h3 class="font-medium text-highlighted">
              Coordinator
            </h3>
            <ul class="mt-1 list-disc ps-5">
              <li v-if="syncPreview.coordinator">
                BCM coordinator: <span class="text-muted">{{ syncPreview.coordinator.before ?? '—' }}</span> → {{ syncPreview.coordinator.after ?? '—' }}
              </li>
              <li v-if="syncPreview.alternate">
                Alt. BCM coordinator: <span class="text-muted">{{ syncPreview.alternate.before ?? '—' }}</span> → {{ syncPreview.alternate.after ?? '—' }}
              </li>
            </ul>
          </section>
          <section v-if="syncPreview.signers_blocked.length">
            <h3 class="font-medium text-highlighted">
              Signers to change before Submit
            </h3>
            <p class="text-muted">
              They would be this BCP's coordinator or alternate, or no longer qualify. A fixed signer is changed by BCM in BCP configuration.
            </p>
            <ul class="mt-1 list-disc ps-5">
              <li
                v-for="title in syncPreview.signers_blocked"
                :key="title"
              >
                {{ title }}
              </li>
            </ul>
          </section>
          <section v-if="syncPreview.rows_affected.length">
            <h3 class="font-medium text-highlighted">
              Procedure rows
            </h3>
            <ul class="mt-1 list-disc ps-5">
              <li
                v-for="(row, index) in syncPreview.rows_affected"
                :key="index"
              >
                {{ rowText(row) }}
              </li>
            </ul>
          </section>
          <div class="rounded-md bg-muted p-3 text-muted">
            <p class="font-medium">
              Kept
            </p>
            <ul class="mt-1 list-disc ps-5">
              <li
                v-for="item in syncPreview.kept"
                :key="item"
              >
                {{ item }}
              </li>
            </ul>
          </div>
        </div>
      </template>
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton
            color="neutral"
            variant="outline"
            label="Cancel"
            @click="syncOpen = false"
          />
          <UButton
            :label="syncLabel"
            icon="i-lucide-refresh-cw"
            :disabled="!syncPreview"
            :loading="syncing"
            @click="runSync"
          />
        </div>
      </template>
    </UModal>

    <UModal
      v-model:open="moveOpen"
      :title="`Move to ${target}?`"
      description="The BCP takes the active BCP configuration. What the unit filled in is kept."
      :ui="{ content: 'sm:max-w-2xl' }"
    >
      <template #body>
        <UAlert
          v-if="moveError"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="moveError"
        />
        <SkeletonCard
          v-else-if="!movePreview"
          :lines="4"
        />
        <div
          v-else
          class="space-y-4 text-sm"
        >
          <p
            v-if="moveEmpty"
            class="text-muted"
          >
            Nothing the unit filled in changes.
          </p>
          <section v-if="movePreview.conditions_added.length">
            <h3 class="font-medium text-highlighted">
              New conditions
            </h3>
            <p class="text-muted">
              They come with their standard procedures.
            </p>
            <ul class="mt-1 list-disc ps-5">
              <li
                v-for="title in movePreview.conditions_added"
                :key="title"
              >
                {{ title }}
              </li>
            </ul>
          </section>
          <section v-if="movePreview.conditions_returning.length">
            <h3 class="font-medium text-highlighted">
              Conditions in use again
            </h3>
            <p class="text-muted">
              The procedures you kept show again.
            </p>
            <ul class="mt-1 list-disc ps-5">
              <li
                v-for="title in movePreview.conditions_returning"
                :key="title"
              >
                {{ title }}
              </li>
            </ul>
          </section>
          <section v-if="movePreview.conditions_hidden.length">
            <h3 class="font-medium text-highlighted">
              Conditions no longer used
            </h3>
            <p class="text-muted">
              Their procedures are kept but not shown.
            </p>
            <ul class="mt-1 list-disc ps-5">
              <li
                v-for="title in movePreview.conditions_hidden"
                :key="title"
              >
                {{ title }}
              </li>
            </ul>
          </section>
          <section v-if="movePreview.columns_added.length">
            <h3 class="font-medium text-highlighted">
              New fields to fill in
            </h3>
            <ul class="mt-1 list-disc ps-5">
              <li
                v-for="(col, index) in movePreview.columns_added"
                :key="index"
              >
                {{ col.condition }}: {{ col.label }}
              </li>
            </ul>
          </section>
          <section v-if="movePreview.new_standard_procedures.length">
            <h3 class="font-medium text-highlighted">
              New standard procedures
            </h3>
            <p class="text-muted">
              Not added to your rows; add them with Add procedure if they apply.
            </p>
            <ul class="mt-1 list-disc ps-5">
              <li
                v-for="item in movePreview.new_standard_procedures"
                :key="item.condition"
              >
                {{ item.condition }}: {{ item.count }}
              </li>
            </ul>
          </section>
          <section v-if="movePreview.signers_dropped.length">
            <h3 class="font-medium text-highlighted">
              Signers to pick again
            </h3>
            <ul class="mt-1 list-disc ps-5">
              <li
                v-for="title in movePreview.signers_dropped"
                :key="title"
              >
                {{ title }}
              </li>
            </ul>
          </section>
          <section v-if="movePreview.signers_blocked.length">
            <h3 class="font-medium text-highlighted">
              Signers to change before Submit
            </h3>
            <p class="text-muted">
              They would be this BCP's coordinator or alternate, or no longer qualify. A fixed signer is changed by BCM in BCP configuration.
            </p>
            <ul class="mt-1 list-disc ps-5">
              <li
                v-for="title in movePreview.signers_blocked"
                :key="title"
              >
                {{ title }}
              </li>
            </ul>
          </section>
          <section v-if="movePreview.rows_affected.length">
            <h3 class="font-medium text-highlighted">
              Procedure rows
            </h3>
            <ul class="mt-1 list-disc ps-5">
              <li
                v-for="(row, index) in movePreview.rows_affected"
                :key="index"
              >
                {{ rowText(row) }}
              </li>
            </ul>
          </section>
        </div>
      </template>
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton
            color="neutral"
            variant="outline"
            label="Cancel"
            @click="moveOpen = false"
          />
          <UButton
            :label="`Move to ${movePreview?.to ?? target}`"
            icon="i-lucide-file-cog"
            :disabled="!movePreview"
            :loading="moving"
            @click="runMove"
          />
        </div>
      </template>
    </UModal>
  </div>
</template>
