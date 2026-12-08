import { defineStore } from 'pinia'
import type { AttachmentKind, CsrCategoryCode, CsrSubmissionDto } from '#shared/types/csr'
import { uploadFileDirectToR2 } from '~/utils/directUpload'

export interface SubmissionFormPayload {
  categoryCode: CsrCategoryCode
  organizationName: string
  title: string
  description: string
  region: string
  fullAddress: string
  requestedAmountIdr: number
  requestedQuantity: number
  targetBeneficiaries: number
  beneficiaryGroup: string
  categoryMetadata?: Record<string, unknown>
  submitNow: boolean
  revisionNote?: string
  proposalFile?: File | null
  fieldPhotoFile?: File | null
  identityDocFile?: File | null
}

export interface SignedUrlResult {
  url: string
  expiresAt: string
  expiresInSeconds: number
}

type ScopedFetch = ReturnType<typeof useRequestFetch>

function getScopedFetch(fetcher?: ScopedFetch): ScopedFetch {
  if (fetcher) return fetcher
  if (import.meta.server) {
    try {
      return useRequestFetch()
    } catch {
      return $fetch
    }
  }
  return $fetch
}

function extractApiError(err: unknown, fallback: string): string {
  if (err && typeof err === 'object') {
    const e = err as {
      data?: { statusMessage?: string; message?: string; data?: { fieldErrors?: Record<string, string[]> } }
      statusMessage?: string
      message?: string
    }
    const baseMsg = e.data?.statusMessage || e.data?.message || e.statusMessage || e.message
    const fieldErrors = e.data?.data?.fieldErrors
    if (fieldErrors && typeof fieldErrors === 'object') {
      const firstError = Object.values(fieldErrors).flat().find(Boolean)
      if (firstError) return `${baseMsg || fallback}: ${firstError}`
    }
    if (baseMsg) return baseMsg
  }
  return fallback
}

function buildSubmissionFormData(
  payload: SubmissionFormPayload,
  multipartFiles: Array<{ field: 'proposal' | 'fieldPhoto' | 'identityDoc'; file: File }>,
): FormData {
  const fd = new FormData()
  fd.append('categoryCode', payload.categoryCode)
  fd.append('organizationName', payload.organizationName.trim())
  fd.append('title', payload.title.trim())
  fd.append('description', payload.description.trim())
  fd.append('background', payload.description.trim())
  fd.append('region', payload.region.trim())
  fd.append('fullAddress', payload.fullAddress.trim())
  fd.append('location', payload.fullAddress.trim())
  fd.append('requestedAmountIdr', String(Math.max(0, Math.round(payload.requestedAmountIdr || 0))))
  fd.append('requestedQuantity', String(Math.max(1, Math.round(payload.requestedQuantity || 1))))
  fd.append('targetBeneficiaries', String(Math.max(1, Math.round(payload.targetBeneficiaries || 1))))
  fd.append('beneficiaryGroup', payload.beneficiaryGroup.trim())
  if (payload.categoryMetadata && Object.keys(payload.categoryMetadata).length > 0) {
    fd.append('categoryMetadata', JSON.stringify(payload.categoryMetadata))
  }
  fd.append('submitNow', payload.submitNow ? 'true' : 'false')
  if (payload.revisionNote?.trim()) {
    fd.append('revisionNote', payload.revisionNote.trim())
  }
  for (const item of multipartFiles) {
    fd.append(item.field, item.file)
  }
  return fd
}

async function prepareSubmissionBody(
  payload: SubmissionFormPayload,
): Promise<FormData | Record<string, unknown>> {
  const candidates: Array<{
    field: 'proposal' | 'fieldPhoto' | 'identityDoc'
    kind: AttachmentKind
    file: File
  }> = []
  if (payload.proposalFile) {
    candidates.push({ field: 'proposal', kind: 'PROPOSAL', file: payload.proposalFile })
  }
  if (payload.fieldPhotoFile) {
    candidates.push({ field: 'fieldPhoto', kind: 'FIELD_PHOTO', file: payload.fieldPhotoFile })
  }
  if (payload.identityDocFile) {
    candidates.push({ field: 'identityDoc', kind: 'IDENTITY_DOC', file: payload.identityDocFile })
  }

  const uploadTokens: string[] = []
  const multipartFiles: Array<{ field: 'proposal' | 'fieldPhoto' | 'identityDoc'; file: File }> = []

  for (const item of candidates) {
    const uploaded = await uploadFileDirectToR2(item.file, {
      kind: item.kind,
      ownerType: 'SUBMISSION',
    })
    if (uploaded.mode === 'r2') {
      uploadTokens.push(uploaded.uploadToken)
    } else {
      multipartFiles.push({ field: item.field, file: uploaded.file })
    }
  }

  if (multipartFiles.length > 0) {
    return buildSubmissionFormData(payload, multipartFiles)
  }

  return {
    categoryCode: payload.categoryCode,
    organizationName: payload.organizationName.trim(),
    title: payload.title.trim(),
    description: payload.description.trim(),
    background: payload.description.trim(),
    region: payload.region.trim(),
    fullAddress: payload.fullAddress.trim(),
    location: payload.fullAddress.trim(),
    requestedAmountIdr: Math.max(0, Math.round(payload.requestedAmountIdr || 0)),
    requestedQuantity: Math.max(1, Math.round(payload.requestedQuantity || 1)),
    targetBeneficiaries: Math.max(1, Math.round(payload.targetBeneficiaries || 1)),
    beneficiaryGroup: payload.beneficiaryGroup.trim(),
    categoryMetadata: payload.categoryMetadata ?? {},
    submitNow: payload.submitNow,
    revisionNote: payload.revisionNote?.trim() || undefined,
    uploadTokens,
  }
}

export const useSubmissionStore = defineStore('submission', () => {
  const submissions = ref<CsrSubmissionDto[]>([])
  const selectedId = ref<string | null>(null)
  const loading = ref(false)
  const submitting = ref(false)
  const error = ref<string | null>(null)
  const successMessage = ref<string | null>(null)

  const selectedSubmission = computed<CsrSubmissionDto | null>(() => {
    if (!submissions.value.length) return null
    if (selectedId.value) {
      const found = submissions.value.find((s) => s.id === selectedId.value)
      if (found) return found
    }
    return submissions.value[0] ?? null
  })

  const revisionNeededCount = computed(
    () => submissions.value.filter((s) => s.status === 'REVISION_REQUESTED').length,
  )

  const draftCount = computed(
    () => submissions.value.filter((s) => s.status === 'DRAFT').length,
  )

  const awaitingProofCount = computed(
    () => submissions.value.filter((s) => s.status === 'FUNDS_RELEASED').length,
  )

  function clearFeedback() {
    error.value = null
    successMessage.value = null
  }

  function selectSubmission(id: string | null) {
    selectedId.value = id
  }

  function upsertSubmission(updated: CsrSubmissionDto) {
    const idx = submissions.value.findIndex((s) => s.id === updated.id)
    if (idx >= 0) {
      submissions.value[idx] = updated
    } else {
      submissions.value.unshift(updated)
    }
    selectedId.value = updated.id
  }

  async function fetchMine(fetcher?: ScopedFetch) {
    loading.value = true
    error.value = null
    try {
      const requestFetch = getScopedFetch(fetcher)
      const res = await requestFetch<{ submissions: CsrSubmissionDto[] }>('/api/submissions/mine', {
        credentials: 'same-origin',
      })
      submissions.value = res.submissions ?? []
      if (submissions.value.length > 0) {
        const stillExists = submissions.value.some((s) => s.id === selectedId.value)
        if (!stillExists) {
          selectedId.value = submissions.value[0]?.id ?? null
        }
      } else {
        selectedId.value = null
      }
    } catch (err) {
      error.value = extractApiError(err, 'Gagal memuat daftar pengajuan CSR Anda.')
    } finally {
      loading.value = false
    }
  }

  async function createSubmission(payload: SubmissionFormPayload): Promise<CsrSubmissionDto | null> {
    submitting.value = true
    error.value = null
    successMessage.value = null
    try {
      const body = await prepareSubmissionBody(payload)
      const res = await $fetch<{ submission: CsrSubmissionDto }>('/api/submissions', {
        method: 'POST',
        body,
      })
      upsertSubmission(res.submission)
      successMessage.value = payload.submitNow
        ? `Pengajuan ${res.submission.submissionCode} berhasil dikirim ke antrean verifikasi Tim CSR Digitek Perkasa.`
        : `Draf pengajuan ${res.submission.submissionCode} berhasil disimpan.`
      return res.submission
    } catch (err) {
      error.value = extractApiError(err, 'Gagal mengirim pengajuan CSR.')
      return null
    } finally {
      submitting.value = false
    }
  }

  async function updateSubmission(
    id: string,
    payload: SubmissionFormPayload,
  ): Promise<CsrSubmissionDto | null> {
    submitting.value = true
    error.value = null
    successMessage.value = null
    try {
      const body = await prepareSubmissionBody(payload)
      const res = await $fetch<{ submission: CsrSubmissionDto }>(`/api/submissions/${id}`, {
        method: 'PATCH',
        body,
      })
      upsertSubmission(res.submission)
      successMessage.value = payload.submitNow
        ? `Pengajuan ${res.submission.submissionCode} berhasil diperbarui dan dikirim ke Tim CSR.`
        : `Perubahan draf ${res.submission.submissionCode} berhasil disimpan.`
      return res.submission
    } catch (err) {
      error.value = extractApiError(err, 'Gagal memperbarui pengajuan CSR.')
      return null
    } finally {
      submitting.value = false
    }
  }

  async function uploadHandoverProof(
    id: string,
    files: File[],
    note?: string,
  ): Promise<CsrSubmissionDto | null> {
    submitting.value = true
    error.value = null
    successMessage.value = null
    try {
      const uploadTokens: string[] = []
      const multipartFiles: File[] = []

      for (const file of files) {
        const uploaded = await uploadFileDirectToR2(file, {
          kind: 'HANDOVER_PROOF',
          ownerType: 'SUBMISSION',
        })
        if (uploaded.mode === 'r2') {
          uploadTokens.push(uploaded.uploadToken)
        } else {
          multipartFiles.push(uploaded.file)
        }
      }

      let body: FormData | Record<string, unknown>
      if (multipartFiles.length > 0) {
        const fd = new FormData()
        for (const file of multipartFiles) {
          fd.append('proof', file)
        }
        if (note?.trim()) {
          fd.append('note', note.trim())
        }
        body = fd
      } else {
        body = {
          uploadTokens,
          note: note?.trim() || undefined,
        }
      }

      const res = await $fetch<{ submission: CsrSubmissionDto }>(
        `/api/submissions/${id}/handover-proof`,
        {
          method: 'POST',
          body,
        },
      )
      upsertSubmission(res.submission)
      successMessage.value = `Bukti penyerahan untuk ${res.submission.submissionCode} berhasil dikirim dan menunggu verifikasi Tim CSR.`
      return res.submission
    } catch (err) {
      error.value = extractApiError(err, 'Gagal mengunggah bukti penyerahan bantuan.')
      return null
    } finally {
      submitting.value = false
    }
  }

  async function requestSignedUrl(attachmentId: string): Promise<SignedUrlResult> {
    return await $fetch<SignedUrlResult>(`/api/files/sign/${attachmentId}`, {
      method: 'POST',
    })
  }

  function reset() {
    submissions.value = []
    selectedId.value = null
    error.value = null
    successMessage.value = null
  }

  return {
    submissions,
    selectedId,
    selectedSubmission,
    revisionNeededCount,
    draftCount,
    awaitingProofCount,
    loading,
    submitting,
    error,
    successMessage,
    clearFeedback,
    selectSubmission,
    fetchMine,
    createSubmission,
    updateSubmission,
    uploadHandoverProof,
    requestSignedUrl,
    reset,
  }
})
