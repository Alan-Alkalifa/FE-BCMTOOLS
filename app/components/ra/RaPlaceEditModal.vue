<script setup lang="ts">
import type { FormError } from '@nuxt/ui'
import type { RaEmergencyPlace, RaEmergencyPlaceEdit } from '~/composables/useRaLookups'

/**
 * A BCM Administrator's correction of a hospital, police station or fire station while reviewing
 * an RA: name, address, phone and notes, or hide it, mark it closed, or restore it. It changes the
 * place only: the RA and the building's contacts stay as they are.
 */
const props = defineProps<{ place: RaEmergencyPlace }>()
const emit = defineEmits<{ saved: [place: RaEmergencyPlace] }>()
const open = defineModel<boolean>('open', { required: true })

type Listing = 'listed' | 'hidden' | 'closed'
const LISTINGS: { value: Listing, label: string }[] = [
  { value: 'listed', label: 'Listed' },
  { value: 'hidden', label: 'Hidden' },
  { value: 'closed', label: 'Closed' },
]

const form = useTemplateRef('form')
const formError = ref<string | null>(null)
const state = reactive({ name: '', address: '', phone: '', notes: '', listing: 'listed' as Listing })

function start(place: RaEmergencyPlace) {
  Object.assign(state, {
    name: place.name,
    address: place.address,
    phone: place.phone,
    notes: place.notes ?? '',
    listing: place.status ?? 'listed',
  })
  formError.value = null
}
watch(() => [open.value, props.place.id], () => {
  if (open.value) start(props.place)
}, { immediate: true })

function validate(): FormError[] {
  return state.name.trim() ? [] : [{ name: 'name', message: 'Enter the name.' }]
}

/** Only what changed: a field left as it was isn't written as the administrator's value. */
function changes(): RaEmergencyPlaceEdit {
  const place = props.place
  const edit: RaEmergencyPlaceEdit = {}
  if (state.name.trim() !== place.name) edit.name = state.name.trim()
  if (state.address.trim() !== place.address) edit.address = state.address.trim()
  if (state.phone.trim() !== place.phone) edit.phone = state.phone.trim()
  if (state.notes.trim() !== (place.notes ?? '')) edit.notes = state.notes.trim()
  if (state.listing !== (place.status ?? 'listed')) edit.status = state.listing === 'listed' ? null : state.listing
  return edit
}

async function save() {
  formError.value = null
  const edit = changes()
  if (!Object.keys(edit).length) {
    open.value = false
    return
  }
  try {
    emit('saved', await raLookupApi.editPlace(props.place.id, edit))
    open.value = false
  } catch (error) {
    form.value?.setErrors(apiFieldErrors(error))
    formError.value = apiErrorMessage(error)
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="Edit place"
    :description="place.name"
  >
    <template #body>
      <UForm
        id="place-edit-form"
        ref="form"
        :state="state"
        :validate="validate"
        class="space-y-4"
        @submit="save"
      >
        <UAlert
          v-if="formError"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          title="Couldn't save the place"
          :description="formError"
        />
        <UFormField
          label="Name"
          name="name"
          required
        >
          <UInput
            v-model="state.name"
            class="w-full"
          />
        </UFormField>
        <UFormField
          label="Address"
          name="address"
        >
          <UTextarea
            v-model="state.address"
            :rows="2"
            class="w-full"
          />
        </UFormField>
        <UFormField
          label="Phone"
          name="phone"
        >
          <UInput
            v-model="state.phone"
            type="tel"
            class="w-full"
          />
        </UFormField>
        <UFormField
          label="Notes"
          name="notes"
        >
          <UTextarea
            v-model="state.notes"
            :rows="2"
            class="w-full"
          />
        </UFormField>
        <UFormField
          label="Listing"
          name="listing"
        >
          <URadioGroup
            v-model="state.listing"
            :items="LISTINGS"
            orientation="horizontal"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          color="neutral"
          variant="outline"
          label="Cancel"
          @click="open = false"
        />
        <UButton
          type="submit"
          form="place-edit-form"
          label="Save place"
          loading-auto
        />
      </div>
    </template>
  </UModal>
</template>
