import { defineStore } from 'pinia'
import type { CsrCategoryCode, CsrSubmissionDto } from '#shared/types/csr'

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

function buildSubmissionFormData(payload: SubmissionFormPayload): FormData {
  const fd = new FormData()
  fd.append('categoryCode', payload.categoryCode)
  fd.append('organizationName', payload.organizationName.trim())
  fd.append('title', payload.title.trim())
  // Send both aliases so FormData matches API contract seamlessly
  fd.append('description', payload.description.trim())
  fd.append('background', payload.description.trim())
  fd.append('region', payload.region.trim())
  fd.append('fullAddress', payload.fullAddress.trim())
  fd.append('location', payload.fullAddress.trim())
  fd.append('requestedAmountIdr', String(Math.max(0, Math.round(payload.requestedAmountIdr || 0))))
  fd.append('requestedQuantity', String(Math.max(1, Math.round(payload.requestedQuantity || 1))))
  fd.append('targetBeneficiaries', String(Math.max(1, Math.round(payload.targetBeneficiaries || 1))))
  fd.append('beneficiaryGroup', payload.beneficiaryGroup.trim())
  fd.append('submitNow', payload.submitNow ? 'true' : 'false')
  if (payload.revisionNote?.trim()) {
    fd.append('revisionNote', payload.revisionNote.trim())
  }
  if (payload.proposalFile) {
    fd.append('proposal', payload.proposalFile)
  }
  if (payload.fieldPhotoFile) {
    fd.append('fieldPhoto', payload.fieldPhotoFile)
  }
  if (payload.identityDocFile) {
    fd.append('identityDoc', payload.identityDocFile)
  }
  return fd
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
      const fd = buildSubmissionFormData(payload)
      const res = await $fetch<{ submission: CsrSubmissionDto }>('/api/submissions', {
        method: 'POST',
        body: fd,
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
      const fd = buildSubmissionFormData(payload)
      const res = await $fetch<{ submission: CsrSubmissionDto }>(`/api/submissions/${id}`, {
        method: 'PATCH',
        body: fd,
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
      const fd = new FormData()
      for (const file of files) {
        fd.append('proof', file)
      }
      if (note?.trim()) {
        fd.append('note', note.trim())
      }

      const res = await $fetch<{ submission: CsrSubmissionDto }>(
        `/api/submissions/${id}/handover-proof`,
        {
          method: 'POST',
          body: fd,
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
