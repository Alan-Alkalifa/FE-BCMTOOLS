<script setup lang="ts">
import type { BcpImagePurpose, BcpPlan } from '~/composables/useBcp'

/** One lampiran image (Lampiran 8-10, 15): PNG or JPEG up to 5 MB, saved at once. `part` is where
 * it sits in the template, shown under the label. */
const props = withDefaults(defineProps<{ plan: BcpPlan, purpose: BcpImagePurpose, label: string, part?: string, required?: boolean }>(), { part: undefined, required: false })
const emit = defineEmits<{ changed: [plan: BcpPlan] }>()
const confirm = useConfirm()
const toast = useToast()

const input = ref<HTMLInputElement | null>(null)
const busy = ref(false)
const error = ref<string | null>(null)
const current = computed(() => props.plan.images[props.purpose] ?? null)
const editable = computed(() => props.plan.permissions.can_edit)
// Submit needs this image (useBcpMissing on any tab: the images sit on Locations and Readiness).
const field = computed(() => `image.${props.purpose}`)
const missing = computed(() => !current.value && Object.values(props.plan.missing_items ?? {}).some((items) => items.some((item) => item.field === field.value)))

async function onPicked(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (input.value) input.value.value = ''
  if (!file) return
  error.value = null
  busy.value = true
  try {
    emit('changed', await bcpApi.uploadImage(props.plan.id, props.purpose, file))
    toast.add({ title: `${props.label} uploaded`, color: 'success', icon: 'i-lucide-image' })
  } catch (failure) {
    error.value = bcpErrorText(failure)
  } finally {
    busy.value = false
  }
}
async function remove() {
  const ok = await confirm({ title: `Remove ${props.label}?`, description: 'You can upload another image any time.', confirmLabel: 'Remove image', destructive: true })
  if (!ok) return
  busy.value = true
  try {
    emit('changed', await bcpApi.removeImage(props.plan.id, props.purpose))
  } catch (failure) {
    error.value = bcpErrorText(failure)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div
    :id="bcpFieldId(field)"
    class="space-y-2"
  >
    <p class="text-sm font-medium text-highlighted">
      {{ label }}<span
        v-if="required"
        class="text-error"
        aria-hidden="true"
      > *</span>
    </p>
    <BcpTemplateRef
      v-if="part"
      :part="part"
      class="mt-0"
    />
    <input
      ref="input"
      type="file"
      accept="image/png,image/jpeg"
      class="hidden"
      :aria-label="`${label} file`"
      @change="onPicked"
    >
    <img
      v-if="current"
      :src="bcpApi.imageUrl(plan.id, purpose, current.uploaded_at)"
      :alt="label"
      class="max-h-48 rounded-md border border-default object-contain"
    >
    <p
      v-else-if="missing"
      class="flex items-center gap-1 text-sm text-error"
    >
      <UIcon
        name="i-lucide-circle-alert"
        class="size-4"
        aria-hidden="true"
      />
      Upload this image before Submit.
    </p>
    <p
      v-else
      class="text-sm text-muted"
    >
      No image yet.
    </p>
    <div
      v-if="editable"
      class="flex flex-wrap gap-2"
    >
      <UButton
        color="neutral"
        variant="outline"
        size="sm"
        icon="i-lucide-upload"
        :label="current ? 'Replace image' : 'Upload image'"
        :aria-label="`${current ? 'Replace' : 'Upload'} ${label}`"
        :loading="busy"
        @click="input?.click()"
      />
      <UButton
        v-if="current"
        color="error"
        variant="soft"
        size="sm"
        icon="i-lucide-trash-2"
        :aria-label="`Remove ${label}`"
        :disabled="busy"
        @click="remove"
      />
    </div>
    <p
      v-if="error"
      class="text-sm text-error"
      role="alert"
    >
      {{ error }}
    </p>
  </div>
</template>
