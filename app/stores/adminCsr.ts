import { defineStore } from 'pinia'
import { uploadFileDirectToR2 } from '~/utils/directUpload'
import {
  SUBMISSION_STATUS_LABELS,
  type AdminApplicantDto,
  type AdminOverviewDto,
  type CsrCategoryCode,
  type CsrFullRecord,
  type CsrSubmissionDto,
  type RecordPublishStatus,
  type SubmissionStatus,
} from '#shared/types/csr'

export interface AdminRecordPayload {
  categoryCode: CsrCategoryCode
  title: string
  description: string
  region: string
  year: number
  status: RecordPublishStatus
  totalBeneficiaries: number
  coverImageUrl?: string | null
  detail: Record<string, unknown>
  photoFile?: File | null
}

export interface SignedUrlResponse {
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

function extractAdminError(err: unknown, fallback: string): string {
  if (err && typeof err === 'object') {
    const e = err as {
      data?: { statusMessage?: string; message?: string; data?: { fieldErrors?: Record<string, string[]> } }
      statusMessage?: string
      message?: string
    }
    const baseMsg = e.data?.statusMessage || e.data?.message || e.statusMessage || e.message
    const fieldErrors = e.data?.data?.fieldErrors
    if (fieldErrors && typeof fieldErrors === 'object') {
      const first = Object.values(fieldErrors).flat().find(Boolean)
      if (first) return `${baseMsg || fallback}: ${first}`
    }
    if (baseMsg) return baseMsg
  }
  return fallback
}

export const useAdminCsrStore = defineStore('adminCsr', () => {
  const overview = ref<AdminOverviewDto | null>(null)
  const submissions = ref<CsrSubmissionDto[]>([])
  const records = ref<CsrFullRecord[]>([])
  const applicants = ref<AdminApplicantDto[]>([])

  const loadingOverview = ref(false)
  const loadingSubmissions = ref(false)
  const loadingRecords = ref(false)
  const loadingApplicants = ref(false)
  const mutating = ref(false)

  const error = ref<string | null>(null)
  const toastMessage = ref<string | null>(null)

  function clearFeedback() {
    error.value = null
    toastMessage.value = null
  }

  function showToast(msg: string) {
    toastMessage.value = msg
  }

  async function fetchOverview(fetcher?: ScopedFetch) {
    loadingOverview.value = true
    error.value = null
    try {
      const requestFetch = getScopedFetch(fetcher)
      overview.value = await requestFetch<AdminOverviewDto>('/api/admin/overview', {
        credentials: 'same-origin',
      })
    } catch (err) {
      error.value = extractAdminError(err, 'Gagal memuat ringkasan panel Admin CSR.')
    } finally {
      loadingOverview.value = false
    }
  }

  async function fetchSubmissions(
    filter?: {
      status?: SubmissionStatus | ''
      category?: CsrCategoryCode | ''
      q?: string
    },
    fetcher?: ScopedFetch,
  ) {
    loadingSubmissions.value = true
    error.value = null
    try {
      const query: Record<string, string> = {}
      if (filter?.status) query.status = filter.status
      if (filter?.category) query.category = filter.category
      if (filter?.q?.trim()) query.q = filter.q.trim()

      const requestFetch = getScopedFetch(fetcher)
      const res = await requestFetch<{ submissions: CsrSubmissionDto[] }>('/api/admin/submissions', {
        query,
        credentials: 'same-origin',
      })
      submissions.value = res.submissions ?? []
    } catch (err) {
      error.value = extractAdminError(err, 'Gagal memuat antrean pengajuan CSR.')
    } finally {
      loadingSubmissions.value = false
    }
  }

  async function fetchSubmissionById(
    id: string,
    fetcher?: ScopedFetch,
  ): Promise<CsrSubmissionDto | null> {
    loadingSubmissions.value = true
    error.value = null
    try {
      const requestFetch = getScopedFetch(fetcher)
      const res = await requestFetch<{ submission: CsrSubmissionDto }>(
        `/api/admin/submissions/${id}`,
        { credentials: 'same-origin' },
      )
      const idx = submissions.value.findIndex((s) => s.id === id)
      if (idx >= 0) {
        submissions.value[idx] = res.submission
      } else {
        submissions.value.unshift(res.submission)
      }
      return res.submission
    } catch (err) {
      error.value = extractAdminError(err, 'Gagal memuat detail pengajuan CSR.')
      return null
    } finally {
      loadingSubmissions.value = false
    }
  }

  async function releaseFundsWithProof(
    id: string,
    files: File[],
    note?: string,
  ): Promise<CsrSubmissionDto | null> {
    mutating.value = true
    error.value = null
    try {
      const uploadTokens: string[] = []
      const multipartFiles: File[] = []

      for (const file of files) {
        const uploaded = await uploadFileDirectToR2(file, {
          kind: 'FUND_RELEASE_PROOF',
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
        `/api/admin/submissions/${id}/release-funds`,
        {
          method: 'POST',
          body,
        },
      )
      const idx = submissions.value.findIndex((s) => s.id === id)
      if (idx >= 0) {
        submissions.value[idx] = res.submission
      } else {
        submissions.value.unshift(res.submission)
      }
      showToast(
        `Dana untuk ${res.submission.submissionCode} telah dicairkan dan bukti pencairan dikirim ke akun pemohon.`,
      )
      void fetchOverview()
      return res.submission
    } catch (err) {
      error.value = extractAdminError(
        err,
        'Gagal mencairkan dana. Pastikan foto bukti pencairan sudah dipilih.',
      )
      return null
    } finally {
      mutating.value = false
    }
  }

  async function reverifyFundReleaseProof(
    id: string,
    files: File[],
    note?: string,
  ): Promise<CsrSubmissionDto | null> {
    mutating.value = true
    error.value = null
    try {
      const uploadTokens: string[] = []
      const multipartFiles: File[] = []

      for (const file of files) {
        const uploaded = await uploadFileDirectToR2(file, {
          kind: 'FUND_RELEASE_PROOF',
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
        `/api/admin/submissions/${id}/fund-release-proof`,
        {
          method: 'POST',
          body,
        },
      )
      const idx = submissions.value.findIndex((s) => s.id === id)
      if (idx >= 0) {
        submissions.value[idx] = res.submission
      } else {
        submissions.value.unshift(res.submission)
      }
      showToast(
        `Bukti pencairan dana untuk ${res.submission.submissionCode} telah disimpan dan dikirim ke akun pemohon.`,
      )
      void fetchOverview()
      return res.submission
    } catch (err) {
      error.value = extractAdminError(err, 'Gagal mengunggah verifikasi ulang bukti pencairan dana.')
      return null
    } finally {
      mutating.value = false
    }
  }

  async function transitionSubmission(
    id: string,
    toStatus: SubmissionStatus,
    note?: string,
  ): Promise<CsrSubmissionDto | null> {
    mutating.value = true
    error.value = null
    try {
      const res = await $fetch<{ submission: CsrSubmissionDto }>(
        `/api/admin/submissions/${id}/transition`,
        {
          method: 'POST',
          body: {
            toStatus,
            note: note?.trim() || undefined,
          },
        },
      )
      const idx = submissions.value.findIndex((s) => s.id === id)
      if (idx >= 0) {
        submissions.value[idx] = res.submission
      } else {
        submissions.value.unshift(res.submission)
      }
      const statusLabel = SUBMISSION_STATUS_LABELS[toStatus]?.label ?? toStatus
      showToast(`Status pengajuan ${res.submission.submissionCode} diperbarui menjadi ${statusLabel}.`)
      void fetchOverview()
      return res.submission
    } catch (err) {
      error.value = extractAdminError(err, 'Gagal memperbarui status pengajuan.')
      return null
    } finally {
      mutating.value = false
    }
  }

  async function convertSubmissionToRecord(
    id: string,
    overrides?: Record<string, unknown>,
  ): Promise<{ submission: CsrSubmissionDto; record: CsrFullRecord } | null> {
    mutating.value = true
    error.value = null
    try {
      const res = await $fetch<{ submission: CsrSubmissionDto; record: CsrFullRecord }>(
        `/api/admin/submissions/${id}/convert`,
        {
          method: 'POST',
          body: overrides ? { overrides } : {},
        },
      )
      const idx = submissions.value.findIndex((s) => s.id === id)
      if (idx >= 0) {
        submissions.value[idx] = res.submission
      }
      records.value.unshift(res.record)
      showToast(
        `Penyaluran ${res.submission.submissionCode} telah diverifikasi dan dipublikasikan ke laporan publik CSR.`,
      )
      void fetchOverview()
      return res
    } catch (err) {
      error.value = extractAdminError(err, 'Gagal mengonversi pengajuan ke papan penyaluran CSR.')
      return null
    } finally {
      mutating.value = false
    }
  }

  async function fetchRecords(
    filter?: {
      category?: CsrCategoryCode | ''
      status?: RecordPublishStatus | ''
      year?: number | ''
      q?: string
    },
    fetcher?: ScopedFetch,
  ) {
    loadingRecords.value = true
    error.value = null
    try {
      const query: Record<string, string> = {}
      if (filter?.category) query.category = filter.category
      if (filter?.status) query.status = filter.status
      if (filter?.year) query.year = String(filter.year)
      if (filter?.q?.trim()) query.q = filter.q.trim()

      const requestFetch = getScopedFetch(fetcher)
      const res = await requestFetch<{ records: CsrFullRecord[] }>('/api/admin/records', {
        query,
        credentials: 'same-origin',
      })
      records.value = res.records ?? []
    } catch (err) {
      error.value = extractAdminError(err, 'Gagal memuat data penyaluran 6 kategori CSR.')
    } finally {
      loadingRecords.value = false
    }
  }

  async function createRecord(payload: AdminRecordPayload): Promise<CsrFullRecord | null> {
    mutating.value = true
    error.value = null
    try {
      let body: FormData | Record<string, unknown>
      if (payload.photoFile) {
        const uploaded = await uploadFileDirectToR2(payload.photoFile, {
          kind: 'PUBLIC_DOC',
          ownerType: 'RECORD',
        })
        if (uploaded.mode === 'r2') {
          body = {
            categoryCode: payload.categoryCode,
            title: payload.title.trim(),
            description: payload.description.trim(),
            region: payload.region.trim(),
            year: payload.year,
            status: payload.status,
            totalBeneficiaries: payload.totalBeneficiaries,
            coverImageUrl: payload.coverImageUrl ?? null,
            detail: payload.detail,
            photoUploadToken: uploaded.uploadToken,
          }
        } else {
          const fd = new FormData()
          fd.append('categoryCode', payload.categoryCode)
          fd.append('title', payload.title.trim())
          fd.append('description', payload.description.trim())
          fd.append('region', payload.region.trim())
          fd.append('year', String(payload.year))
          fd.append('status', payload.status)
          fd.append('totalBeneficiaries', String(payload.totalBeneficiaries))
          if (payload.coverImageUrl) fd.append('coverImageUrl', payload.coverImageUrl)
          fd.append('detail', JSON.stringify(payload.detail))
          fd.append('photo', uploaded.file)
          body = fd
        }
      } else {
        body = {
          categoryCode: payload.categoryCode,
          title: payload.title.trim(),
          description: payload.description.trim(),
          region: payload.region.trim(),
          year: payload.year,
          status: payload.status,
          totalBeneficiaries: payload.totalBeneficiaries,
          coverImageUrl: payload.coverImageUrl ?? null,
          detail: payload.detail,
        }
      }

      const res = await $fetch<{ record: CsrFullRecord }>('/api/admin/records', {
        method: 'POST',
        body,
      })
      records.value.unshift(res.record)
      showToast(`Program "${res.record.title}" berhasil ditambahkan.`)
      void fetchOverview()
      return res.record
    } catch (err) {
      error.value = extractAdminError(err, 'Gagal menambahkan data penyaluran CSR.')
      return null
    } finally {
      mutating.value = false
    }
  }

  async function updateRecord(
    id: string,
    payload: Partial<AdminRecordPayload>,
  ): Promise<CsrFullRecord | null> {
    mutating.value = true
    error.value = null
    try {
      let body: FormData | Record<string, unknown>
      if (payload.photoFile) {
        const uploaded = await uploadFileDirectToR2(payload.photoFile, {
          kind: 'PUBLIC_DOC',
          ownerType: 'RECORD',
        })
        if (uploaded.mode === 'r2') {
          const jsonBody: Record<string, unknown> = {
            photoUploadToken: uploaded.uploadToken,
          }
          if (payload.title !== undefined) jsonBody.title = payload.title.trim()
          if (payload.description !== undefined) jsonBody.description = payload.description.trim()
          if (payload.region !== undefined) jsonBody.region = payload.region.trim()
          if (payload.year !== undefined) jsonBody.year = payload.year
          if (payload.status !== undefined) jsonBody.status = payload.status
          if (payload.totalBeneficiaries !== undefined) {
            jsonBody.totalBeneficiaries = payload.totalBeneficiaries
          }
          if (payload.coverImageUrl !== undefined) jsonBody.coverImageUrl = payload.coverImageUrl
          if (payload.detail !== undefined) jsonBody.detail = payload.detail
          body = jsonBody
        } else {
          const fd = new FormData()
          if (payload.title !== undefined) fd.append('title', payload.title.trim())
          if (payload.description !== undefined) fd.append('description', payload.description.trim())
          if (payload.region !== undefined) fd.append('region', payload.region.trim())
          if (payload.year !== undefined) fd.append('year', String(payload.year))
          if (payload.status !== undefined) fd.append('status', payload.status)
          if (payload.totalBeneficiaries !== undefined) {
            fd.append('totalBeneficiaries', String(payload.totalBeneficiaries))
          }
          if (payload.coverImageUrl !== undefined && payload.coverImageUrl !== null) {
            fd.append('coverImageUrl', payload.coverImageUrl)
          }
          if (payload.detail !== undefined) {
            fd.append('detail', JSON.stringify(payload.detail))
          }
          fd.append('photo', uploaded.file)
          body = fd
        }
      } else {
        const jsonBody: Record<string, unknown> = {}
        if (payload.title !== undefined) jsonBody.title = payload.title.trim()
        if (payload.description !== undefined) jsonBody.description = payload.description.trim()
        if (payload.region !== undefined) jsonBody.region = payload.region.trim()
        if (payload.year !== undefined) jsonBody.year = payload.year
        if (payload.status !== undefined) jsonBody.status = payload.status
        if (payload.totalBeneficiaries !== undefined) {
          jsonBody.totalBeneficiaries = payload.totalBeneficiaries
        }
        if (payload.coverImageUrl !== undefined) jsonBody.coverImageUrl = payload.coverImageUrl
        if (payload.detail !== undefined) jsonBody.detail = payload.detail
        body = jsonBody
      }

      const res = await $fetch<{ record: CsrFullRecord }>(`/api/admin/records/${id}`, {
        method: 'PATCH',
        body,
      })
      const idx = records.value.findIndex((r) => r.id === id)
      if (idx >= 0) {
        records.value[idx] = res.record
      }
      showToast(`Data program "${res.record.title}" berhasil diperbarui.`)
      void fetchOverview()
      return res.record
    } catch (err) {
      error.value = extractAdminError(err, 'Gagal memperbarui data penyaluran CSR.')
      return null
    } finally {
      mutating.value = false
    }
  }

  async function deleteRecord(id: string): Promise<boolean> {
    mutating.value = true
    error.value = null
    try {
      await $fetch<{ ok: boolean }>(`/api/admin/records/${id}`, {
        method: 'DELETE',
      })
      records.value = records.value.filter((r) => r.id !== id)
      showToast('Data penyaluran CSR berhasil dihapus.')
      void fetchOverview()
      return true
    } catch (err) {
      error.value = extractAdminError(err, 'Gagal menghapus data penyaluran CSR.')
      return false
    } finally {
      mutating.value = false
    }
  }

  async function fetchApplicants(fetcher?: ScopedFetch) {
    loadingApplicants.value = true
    error.value = null
    try {
      const requestFetch = getScopedFetch(fetcher)
      const res = await requestFetch<{ applicants: AdminApplicantDto[] }>('/api/admin/applicants', {
        credentials: 'same-origin',
      })
      applicants.value = res.applicants ?? []
    } catch (err) {
      error.value = extractAdminError(err, 'Gagal memuat daftar akun pemohon.')
    } finally {
      loadingApplicants.value = false
    }
  }

  async function moderateApplicant(
    id: string,
    patch: { isVerified?: boolean; isActive?: boolean },
  ): Promise<AdminApplicantDto | null> {
    mutating.value = true
    error.value = null
    try {
      const body: Record<string, boolean> = {}
      if (patch.isVerified !== undefined) body.isVerified = patch.isVerified
      if (patch.isActive !== undefined) {
        body.isActive = patch.isActive
        body.isSuspended = !patch.isActive
      }

      const res = await $fetch<{ applicant: AdminApplicantDto }>(`/api/admin/applicants/${id}`, {
        method: 'PATCH',
        body,
      })
      const idx = applicants.value.findIndex((a) => a.id === id)
      if (idx >= 0) {
        applicants.value[idx] = {
          ...applicants.value[idx],
          ...res.applicant,
        }
      }
      showToast(`Status akun pemohon ${res.applicant.fullName} berhasil diperbarui.`)
      void fetchOverview()
      return res.applicant
    } catch (err) {
      error.value = extractAdminError(err, 'Gagal memperbarui status akun pemohon.')
      return null
    } finally {
      mutating.value = false
    }
  }

  async function signAttachmentUrl(attachmentId: string): Promise<SignedUrlResponse> {
    return await $fetch<SignedUrlResponse>(`/api/files/sign/${attachmentId}`, {
      method: 'POST',
    })
  }

  function reset() {
    overview.value = null
    submissions.value = []
    records.value = []
    applicants.value = []
    error.value = null
    toastMessage.value = null
  }

  return {
    overview,
    submissions,
    records,
    applicants,
    loadingOverview,
    loadingSubmissions,
    loadingRecords,
    loadingApplicants,
    mutating,
    error,
    toastMessage,
    clearFeedback,
    showToast,
    fetchOverview,
    fetchSubmissions,
    fetchSubmissionById,
    transitionSubmission,
    releaseFundsWithProof,
    reverifyFundReleaseProof,
    convertSubmissionToRecord,
    fetchRecords,
    createRecord,
    updateRecord,
    deleteRecord,
    fetchApplicants,
    moderateApplicant,
    signAttachmentUrl,
    reset,
  }
})
