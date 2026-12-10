<script setup lang="ts">
import type { OrganizationSource, OrganizationSources } from '~/composables/useOrganizationSources'
import { organizationFieldErrors, organizationSourceLabels, organizationSourcesEndpoint, uploadOrganizationSource } from '~/composables/useOrganizationSources'

/**
 * Organization structure › Data sources: the directory (primary) and the HR data (compared with
 * it), each the latest export uploaded (D94, D98 Q14). A directory upload proposes unit changes
 * (Changes to review); none are proposed when more than 10% of the units would close. Only NIP,
 * name and unit of each person are kept, not the file.
 */
const props = defineProps<{ manage: boolean }>()
const emit = defineEmits<{ close: [uploaded?: boolean] }>()
const toast = useToast()

const { data, status, error, refresh } = useFetch<OrganizationSources>(organizationSourcesEndpoint, { server: false })
const SOURCES: { value: OrganizationSource, noun: string, role: string, help: string }[] = [
  { value: 'directory', noun: 'directory', role: 'Primary', help: 'Where the app places each person. An upload proposes the unit changes it finds.' },
  { value: 'hr', noun: 'HR data', role: 'Compared', help: 'Only compared with the directory, in the Unit check.' },
]
const files = reactive<Record<OrganizationSource, File | null>>({ directory: null, hr: null })
const errors = reactive<Record<OrganizationSource, string>>({ directory: '', hr: '' })
const busy = ref<OrganizationSource | null>(null)
const uploaded = ref(false)

watch(() => files.directory, () => (errors.directory = ''))
watch(() => files.hr, () => (errors.hr = ''))

async function upload(source: OrganizationSource) {
  if (busy.value) return
  const file = files[source]
  if (!file) {
    errors[source] = 'Choose the export file (.xlsx or .csv).'
    return
  }
  busy.value = source
  try {
    const result = await uploadOrganizationSource(source, file)
    files[source] = null
    uploaded.value = true
    data.value = result
    toast.add(source === 'directory'
      ? result.warning
        ? { title: 'Directory data uploaded, no changes proposed', description: result.warning, color: 'warning', icon: 'i-lucide-triangle-alert' }
        : { title: 'Directory data uploaded', description: `${result.proposals_pending} unit change${result.proposals_pending === 1 ? '' : 's'} to review.`, color: 'success', icon: 'i-lucide-circle-check' }
      : { title: 'HR data uploaded', description: `${formatNumber(result.people)} people to compare.`, color: 'success', icon: 'i-lucide-circle-check' })
  } catch (failure) {
    errors[source] = organizationFieldErrors(failure).file ?? adminErrorText(failure)
  } finally {
    busy.value = null
  }
}
</script>

<template>
  <USlideover
    title="Data sources"
    description="Where the people of each unit come from. The structure never changes by itself."
    :dismissible="!busy"
    :ui="{ content: 'sm:max-w-lg' }"
    @update:open="(open: boolean) => !open && emit('close', uploaded)"
  >
    <template #body>
      <div class="space-y-6">
        <UAlert
          v-if="error"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          title="Could not load the data sources"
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
        <section
          v-for="item in SOURCES"
          :key="item.value"
          :aria-labelledby="`source-${item.value}`"
          class="space-y-3"
        >
          <div class="flex items-center gap-2">
            <h3
              :id="`source-${item.value}`"
              class="text-sm font-semibold"
            >
              {{ organizationSourceLabels[item.value] }}
            </h3>
            <UBadge
              :label="item.role"
              color="neutral"
              variant="subtle"
              size="sm"
            />
          </div>
          <p class="text-sm text-muted">
            {{ item.help }}
          </p>
          <dl class="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-1 text-sm">
            <dt class="text-muted">
              Latest data
            </dt>
            <dd v-if="status === 'pending' && !data">
              Loading…
            </dd>
            <dd v-else-if="data?.[item.value]">
              {{ formatDateTime(data[item.value]!.uploaded_at) }} · {{ formatNumber(data[item.value]!.people) }} people
            </dd>
            <dd
              v-else
              class="text-muted"
            >
              Not uploaded yet
            </dd>
            <template v-if="data?.[item.value]">
              <dt class="text-muted">
                File
              </dt>
              <dd class="break-all">
                {{ data[item.value]!.file_name }}
              </dd>
              <dt class="text-muted">
                Uploaded by
              </dt>
              <dd>{{ data[item.value]!.uploaded_by?.name ?? '—' }}</dd>
            </template>
          </dl>
          <UAlert
            v-if="data?.[item.value]?.warning"
            color="warning"
            variant="subtle"
            icon="i-lucide-triangle-alert"
            title="No unit changes were proposed"
            :description="data[item.value]!.warning!"
          />
          <form
            v-if="props.manage"
            class="space-y-2"
            novalidate
            @submit.prevent="upload(item.value)"
          >
            <UFormField
              :label="`New ${item.noun} export`"
              :name="`${item.value}-file`"
              help="Columns read: NIP, Emp Name, Directorate, Sub Directorate and Group. .xlsx or .csv, 10 MB at most."
              :error="errors[item.value] || undefined"
            >
              <UFileUpload
                v-model="files[item.value]"
                accept=".xlsx,.csv"
                :label="`Drop the ${item.noun} export here`"
                layout="list"
                class="w-full"
              />
            </UFormField>
            <UButton
              type="submit"
              icon="i-lucide-upload"
              :label="`Upload ${item.noun}`"
              :loading="busy === item.value"
              :disabled="!!busy && busy !== item.value"
            />
          </form>
        </section>
        <section
          class="space-y-1 border-t border-default pt-4 text-sm"
          aria-label="How the data is used"
        >
          <p><span class="text-muted">Sign in</span> checks the password only. It never changes a person's unit.</p>
          <p><span class="text-muted">Safeguard</span> No unit changes are proposed when more than 10% of the units would close.</p>
          <p v-if="data">
            <span class="text-muted">Now</span> {{ data.proposals_pending }} unit change{{ data.proposals_pending === 1 ? '' : 's' }} to review · {{ data.hr_choices }} {{ data.hr_choices === 1 ? 'person' : 'people' }} placed in their HR unit
          </p>
        </section>
      </div>
    </template>
  </USlideover>
</template>
