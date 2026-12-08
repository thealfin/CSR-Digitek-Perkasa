<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { AlertCircle, Camera, CheckCircle2, FileText, Image as ImageIcon, Lock, UploadCloud, X } from 'lucide-vue-next'
import { isConvertibleImageFile, isLargePdfFile } from '~/utils/mediaConverter'

const props = withDefaults(
  defineProps<{
    modelValue?: File | null
    label: string
    hint?: string
    accept: string
    maxSizeMb?: number
    maxRawSizeMb?: number
    isPrivate?: boolean
    existingFilename?: string
    required?: boolean
    capture?: 'environment' | 'user'
  }>(),
  {
    modelValue: null,
    hint: undefined,
    maxSizeMb: 5,
    maxRawSizeMb: 20,
    isPrivate: false,
    existingFilename: undefined,
    required: false,
    capture: undefined,
  },
)

const emit = defineEmits<{
  'update:modelValue': [file: File | null]
}>()

const inputRef = ref<HTMLInputElement | null>(null)
const cameraInputRef = ref<HTMLInputElement | null>(null)
const isDragging = ref(false)
const errorMessage = ref<string | null>(null)
const previewUrl = ref<string | null>(null)

const allowedExtensions = computed(() =>
  props.accept
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean),
)

const formattedAcceptedList = computed(() =>
  allowedExtensions.value.map((ext) => ext.replace(/^\./, '').toUpperCase()).join(', '),
)

const isSelectedImage = computed(() => {
  const file = props.modelValue
  if (!file) return false
  if (file.type.startsWith('image/')) return true
  const lower = file.name.toLowerCase()
  return /\.(jpg|jpeg|png|webp|gif)$/.test(lower)
})

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const kb = bytes / 1024
  if (kb < 1024) return `${kb.toFixed(1)} KB`
  return `${(kb / 1024).toFixed(2)} MB`
}

function revokePreview() {
  if (previewUrl.value) {
    URL.revokeObjectURL(previewUrl.value)
    previewUrl.value = null
  }
}

watch(
  () => props.modelValue,
  (file) => {
    revokePreview()
    if (file && isSelectedImage.value && import.meta.client) {
      previewUrl.value = URL.createObjectURL(file)
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  revokePreview()
})

const willOptimizeToWebp = computed(() => {
  const file = props.modelValue
  if (!file) return false
  return isConvertibleImageFile(file) || isLargePdfFile(file)
})

function validateFile(file: File): string | null {
  const canAutoOptimize = isConvertibleImageFile(file) || isLargePdfFile(file)
  const effectiveMaxMb = canAutoOptimize ? Math.max(props.maxSizeMb, props.maxRawSizeMb) : props.maxSizeMb
  const maxBytes = effectiveMaxMb * 1024 * 1024
  if (file.size > maxBytes) {
    return `Ukuran berkas "${file.name}" (${formatFileSize(file.size)}) melebihi batas maksimal ${effectiveMaxMb} MB.`
  }

  if (allowedExtensions.value.length > 0) {
    const fileNameLower = file.name.toLowerCase()
    const fileMimeLower = (file.type || '').toLowerCase()

    const isAllowed = allowedExtensions.value.some((rule) => {
      if (rule.startsWith('.')) {
        return fileNameLower.endsWith(rule)
      }
      if (rule.endsWith('/*')) {
        const prefix = rule.slice(0, -1)
        return fileMimeLower.startsWith(prefix)
      }
      return fileMimeLower === rule
    })

    if (!isAllowed) {
      return `Format berkas "${file.name}" tidak didukung. Unggah berkas dengan format: ${formattedAcceptedList.value}.`
    }
  }

  return null
}

function handleFileCandidate(file: File | undefined | null) {
  errorMessage.value = null
  if (!file) return

  const validationErr = validateFile(file)
  if (validationErr) {
    errorMessage.value = validationErr
    if (inputRef.value) inputRef.value.value = ''
    return
  }

  emit('update:modelValue', file)
}

function onInputChange(event: Event) {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  handleFileCandidate(file)
}

function onDrop(event: DragEvent) {
  isDragging.value = false
  const file = event.dataTransfer?.files?.[0]
  handleFileCandidate(file)
}

function triggerPicker() {
  inputRef.value?.click()
}

function triggerCamera() {
  cameraInputRef.value?.click()
}

function clearFile() {
  errorMessage.value = null
  if (inputRef.value) inputRef.value.value = ''
  if (cameraInputRef.value) cameraInputRef.value.value = ''
  emit('update:modelValue', null)
}
</script>

<template>
  <div class="space-y-2">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <label class="text-sm font-semibold text-ink">
        {{ label }}
        <span v-if="required" class="text-danger" aria-hidden="true">*</span>
      </label>
      <span class="text-xs text-ink-subtle tabular-nums">
        Maks. {{ maxSizeMb }} MB ({{ formattedAcceptedList }})
      </span>
    </div>

    <div
      v-if="isPrivate"
      class="inline-flex max-w-full items-start gap-2 rounded-lg border border-amber-200 bg-[#FFFBEB] px-3 py-2 text-xs text-[#92400E]"
    >
      <Lock class="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D97706]" />
      <span class="leading-snug">
        Berkas privat (UU PDP). Hanya dibuka pihak berwenang melalui tautan sementara 15 menit.
      </span>
    </div>

    <input
      ref="inputRef"
      type="file"
      class="sr-only"
      :accept="accept"
      @change="onInputChange"
    />

    <input
      v-if="capture"
      ref="cameraInputRef"
      type="file"
      class="sr-only"
      accept="image/*"
      :capture="capture"
      @change="onInputChange"
    />

    <!-- Selected File Card -->
    <div
      v-if="modelValue"
      class="flex items-center justify-between gap-3 rounded-xl border border-brand-border bg-brand-soft/60 p-3.5"
    >
      <div class="flex min-w-0 items-center gap-3">
        <div
          v-if="previewUrl"
          class="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-border bg-surface"
        >
          <img
            :src="previewUrl"
            :alt="modelValue.name"
            class="h-full w-full object-cover"
          />
        </div>
        <div
          v-else
          class="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-brand-border bg-surface text-brand"
        >
          <ImageIcon v-if="isSelectedImage" class="h-5 w-5" />
          <FileText v-else class="h-5 w-5" />
        </div>

        <div class="min-w-0">
          <p class="truncate text-sm font-semibold text-ink">
            {{ modelValue.name }}
          </p>
          <p class="mt-0.5 flex items-center gap-1.5 text-xs text-ink-muted tabular-nums">
            <CheckCircle2 class="h-3.5 w-3.5 text-verified" />
            <span>
              Siap diunggah &middot; {{ formatFileSize(modelValue.size) }}
              <template v-if="willOptimizeToWebp"> &middot; Otomatis ke WebP</template>
            </span>
          </p>
        </div>
      </div>

      <div class="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          class="rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-ink-muted hover:border-brand hover:text-brand"
          @click="triggerPicker"
        >
          Ganti
        </button>
        <button
          type="button"
          class="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface text-ink-muted hover:border-danger/40 hover:bg-danger-soft hover:text-danger"
          aria-label="Hapus berkas terpilih"
          @click="clearFile"
        >
          <X class="h-4 w-4" />
        </button>
      </div>
    </div>

    <!-- Dropzone Surface -->
    <div
      v-else
      role="button"
      tabindex="0"
      class="group flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-4 py-6 text-center transition-colors"
      :class="
        isDragging
          ? 'border-brand bg-brand-soft'
          : errorMessage
            ? 'border-danger/60 bg-danger-soft/40'
            : 'border-slate-300 bg-surface hover:border-brand hover:bg-brand-soft/40'
      "
      @click="triggerPicker"
      @keydown.enter.prevent="triggerPicker"
      @keydown.space.prevent="triggerPicker"
      @dragover.prevent="isDragging = true"
      @dragleave.prevent="isDragging = false"
      @drop.prevent="onDrop"
    >
      <div
        class="mb-2.5 flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-canvas text-ink-muted group-hover:border-brand-border group-hover:bg-surface group-hover:text-brand"
      >
        <UploadCloud class="h-5 w-5" />
      </div>
      <p class="text-sm font-medium text-ink">
        <span class="font-semibold text-brand">Pilih berkas</span> atau seret dan lepas di sini
      </p>
      <p v-if="hint" class="mt-1 text-xs text-ink-subtle">
        {{ hint }}
      </p>
      <button
        v-if="capture"
        type="button"
        class="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-border bg-canvas px-3 py-1.5 text-xs font-medium text-ink hover:border-brand hover:text-brand"
        @click.stop="triggerCamera"
      >
        <Camera class="h-3.5 w-3.5" />
        <span>Ambil foto dari kamera</span>
      </button>
      <p
        v-if="existingFilename"
        class="mt-2.5 inline-flex max-w-full items-center gap-1.5 rounded-full border border-emerald-200 bg-verified-soft px-2.5 py-0.5 text-[11px] font-medium text-verified"
      >
        <CheckCircle2 class="h-3.5 w-3.5 shrink-0" />
        <span class="truncate">Berkas tersimpan: {{ existingFilename }}</span>
      </p>
    </div>

    <!-- Validation Error -->
    <div
      v-if="errorMessage"
      role="alert"
      class="flex items-start gap-2 rounded-lg border border-red-200 bg-danger-soft px-3 py-2 text-xs text-danger"
    >
      <AlertCircle class="mt-0.5 h-4 w-4 shrink-0" />
      <span>{{ errorMessage }}</span>
    </div>
  </div>
</template>
