<script setup lang="ts">
import type { OrganizationUnitDifference } from '~/composables/useOrganizationSources'
import { chooseOrganizationHrUnit, organizationFieldErrors, organizationUsedSources, stopOrganizationHrUnit } from '~/composables/useOrganizationSources'
import { organizationLevels, organizationPathLabel } from '~/utils/bianca-organization'

/**
 * Unit check › one person: the unit the directory and the HR data give them, and the decision.
 * The app uses the directory; a BCM Admin can place the person in the HR unit instead, with a
 * reason. That choice ends by itself once the directory shows the same unit (D94). Decisions are
 * made here, never from the list row.
 */
const props = defineProps<{ person: OrganizationUnitDifference, manage: boolean }>()
const emit = defineEmits<{ close: [changed?: OrganizationUnitDifference] }>()
const toast = useToast()

const reason = ref('')
const reasonError = ref('')
const failure = ref('')
const busy = ref(false)
const usingHr = computed(() => props.person.used === 'hr')

watch(reason, () => (reasonError.value = ''))

const rows = computed(() => organizationLevels.map((level) => ({
  label: level.label,
  directory: props.person.directory[level.value] || '—',
  hr: props.person.hr[level.value] || '—',
  differs: (props.person.directory[level.value] ?? '').trim().toLowerCase() !== (props.person.hr[level.value] ?? '').trim().toLowerCase(),
})))

async function useHr() {
  if (busy.value) return
  failure.value = ''
  if (!reason.value.trim()) {
    reasonError.value = 'Say why the HR data is right for this person.'
    document.getElementById('person-reason')?.focus()
    return
  }
  busy.value = true
  try {
    const row = await chooseOrganizationHrUnit(props.person.nip, reason.value.trim())
    toast.add({ title: 'The app now uses the HR unit', description: 'It ends by itself when the directory shows the same unit.', color: 'success', icon: 'i-lucide-circle-check' })
    emit('close', row)
  } catch (error) {
    const fields = organizationFieldErrors(error)
    if (fields.reason) reasonError.value = fields.reason
    else failure.value = adminErrorText(error)
  } finally {
    busy.value = false
  }
}

async function stopHr() {
  if (busy.value) return
  failure.value = ''
  busy.value = true
  try {
    const row = await stopOrganizationHrUnit(props.person.nip)
    toast.add({ title: 'The app uses the directory again', color: 'success', icon: 'i-lucide-circle-check' })
    emit('close', row)
  } catch (error) {
    failure.value = adminErrorText(error)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <UModal
    :title="person.name || person.nip"
    :description="`NIP ${person.nip}. The directory and the HR data place this person in different units.`"
    :ui="{ content: 'sm:max-w-2xl' }"
    :dismissible="!busy"
  >
    <template #body>
      <div class="space-y-4">
        <UAlert
          v-if="failure"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="failure"
          aria-live="polite"
        />
        <table class="w-full text-sm">
          <caption class="sr-only">
            Unit in the directory and in the HR data
          </caption>
          <thead>
            <tr class="border-b border-default text-left text-muted">
              <th
                scope="col"
                class="py-2 pe-4 font-medium"
              >
                Level
              </th>
              <th
                scope="col"
                class="py-2 pe-4 font-medium"
              >
                Directory
              </th>
              <th
                scope="col"
                class="py-2 font-medium"
              >
                HR data
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in rows"
              :key="row.label"
              class="border-b border-default last:border-0"
            >
              <th
                scope="row"
                class="py-2 pe-4 text-left font-normal text-muted"
              >
                {{ row.label }}
              </th>
              <td
                class="py-2 pe-4"
                :class="{ 'font-semibold': row.differs && !usingHr }"
              >
                {{ row.directory }}
              </td>
              <td
                class="py-2"
                :class="{ 'font-semibold': row.differs && usingHr }"
              >
                {{ row.hr }}
                <span
                  v-if="row.differs"
                  class="sr-only"
                >(differs)</span>
              </td>
            </tr>
          </tbody>
        </table>
        <dl class="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[10rem_1fr]">
          <dt class="text-muted">
            Used by the app
          </dt>
          <dd>
            <StatusBadge
              :scale="organizationUsedSources"
              :value="person.used"
              size="sm"
            />
            <span class="ms-2">{{ organizationPathLabel(person.used_unit) }}</span>
          </dd>
          <template v-if="person.override">
            <dt class="text-muted">
              Reason
            </dt>
            <dd>{{ person.override.reason }}</dd>
            <dt class="text-muted">
              Chosen by
            </dt>
            <dd>
              {{ person.override.set_by?.name ?? '—' }}<template v-if="person.override.set_at">
                , {{ formatDateTime(person.override.set_at) }}
              </template>
            </dd>
          </template>
        </dl>
        <form
          v-if="manage && !usingHr"
          id="person-use-hr"
          class="space-y-2 border-t border-default pt-4"
          novalidate
          @submit.prevent="useHr"
        >
          <h3 class="text-sm font-semibold">
            Use the HR data unit
          </h3>
          <p class="text-sm text-muted">
            For when the directory is not up to date yet. It ends by itself when the directory shows the same unit.
          </p>
          <UFormField
            label="Reason"
            name="reason"
            required
            help="For example the HR decree that moved this person."
            :error="reasonError || undefined"
          >
            <UTextarea
              id="person-reason"
              v-model="reason"
              :maxlength="1000"
              :rows="3"
              class="w-full"
            />
          </UFormField>
        </form>
      </div>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          color="neutral"
          variant="outline"
          label="Close"
          :disabled="busy"
          @click="emit('close')"
        />
        <UButton
          v-if="manage && usingHr"
          color="neutral"
          icon="i-lucide-undo-2"
          label="Use the directory again"
          :loading="busy"
          @click="stopHr"
        />
        <UButton
          v-if="manage && !usingHr"
          type="submit"
          form="person-use-hr"
          icon="i-lucide-check"
          label="Use HR data"
          :loading="busy"
        />
      </div>
    </template>
  </UModal>
</template>
