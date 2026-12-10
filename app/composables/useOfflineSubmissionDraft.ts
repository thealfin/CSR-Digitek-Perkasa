import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'
import type { CsrCategoryCode, EducationLevel, ScholarshipFundingType } from '#shared/types/csr'

export interface OfflineSubmissionFormFields {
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
  scholarshipEducationLevel?: EducationLevel
  scholarshipUniversityName?: string
  scholarshipStudyProgram?: string
  scholarshipFundingType?: ScholarshipFundingType
  scholarshipSemesterCount?: number
  payoutMethod?: 'BANK' | 'EWALLET'
  bankName?: string
  bankAccountNumber?: string
  bankAccountHolder?: string
}

export interface OfflineSubmissionDraftRecord {
  userId: string
  form: OfflineSubmissionFormFields
  proposalFile: File | null
  fieldPhotoFile: File | null
  identityDocFile: File | null
  updatedAt: string
}

const DB_NAME = 'digitek_csr_offline_db'
const DB_VERSION = 1
const STORE_NAME = 'submission_drafts'

function isIndexedDbAvailable(): boolean {
  return Boolean(import.meta.client && typeof window !== 'undefined' && 'indexedDB' in window)
}

function openDraftDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isIndexedDbAvailable()) {
      reject(new Error('IndexedDB tidak tersedia.'))
      return
    }
    const request = window.indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'userId' })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error || new Error('Gagal membuka IndexedDB.'))
  })
}

export async function clearOfflineSubmissionDraft(userId?: string): Promise<void> {
  if (!isIndexedDbAvailable()) return
  try {
    const db = await openDraftDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      const store = tx.objectStore(STORE_NAME)
      if (userId) {
        store.delete(userId)
      } else {
        store.clear()
      }
      tx.oncomplete = () => {
        db.close()
        resolve()
      }
      tx.onerror = () => {
        db.close()
        reject(tx.error)
      }
    })
  } catch {
    // Best-effort cleanup; ignore private mode restrictions
  }
}

export async function loadOfflineSubmissionDraft(
  userId: string,
): Promise<OfflineSubmissionDraftRecord | null> {
  if (!isIndexedDbAvailable() || !userId) return null
  try {
    const db = await openDraftDb()
    return await new Promise<OfflineSubmissionDraftRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const store = tx.objectStore(STORE_NAME)
      const req = store.get(userId)
      req.onsuccess = () => {
        db.close()
        resolve((req.result as OfflineSubmissionDraftRecord | undefined) ?? null)
      }
      req.onerror = () => {
        db.close()
        reject(req.error)
      }
    })
  } catch {
    return null
  }
}

export async function saveOfflineSubmissionDraft(
  record: OfflineSubmissionDraftRecord,
): Promise<boolean> {
  if (!isIndexedDbAvailable() || !record.userId) return false
  try {
    const db = await openDraftDb()
    return await new Promise<boolean>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      const store = tx.objectStore(STORE_NAME)
      store.put(record)
      tx.oncomplete = () => {
        db.close()
        resolve(true)
      }
      tx.onerror = () => {
        db.close()
        reject(tx.error)
      }
    })
  } catch {
    return false
  }
}

export function useOnlineStatus(): Ref<boolean> {
  const isOnline = ref(true)

  function handleOnline() {
    isOnline.value = true
  }

  function handleOffline() {
    isOnline.value = false
  }

  onMounted(() => {
    if (!import.meta.client) return
    isOnline.value = navigator.onLine
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
  })

  onBeforeUnmount(() => {
    if (!import.meta.client) return
    window.removeEventListener('online', handleOnline)
    window.removeEventListener('offline', handleOffline)
  })

  return isOnline
}
