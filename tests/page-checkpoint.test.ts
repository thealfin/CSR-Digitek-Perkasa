import { describe, expect, it } from 'vitest'
import {
  clearAllPageCheckpoints,
  clearUserScopedCheckpoints,
  loadPageCheckpoint,
  loadScrollCheckpoint,
  normalizeCheckpointPath,
  savePageCheckpoint,
  saveScrollCheckpoint,
} from '../app/composables/usePageCheckpoint'

function createMemoryStorage(): Storage {
  const map = new Map<string, string>()
  return {
    get length() {
      return map.size
    },
    clear() {
      map.clear()
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null
    },
    removeItem(key: string) {
      map.delete(key)
    },
    setItem(key: string, value: string) {
      map.set(key, String(value))
    },
  }
}

describe('Page Reload Checkpoint & Scroll Cache (sessionStorage)', () => {
  it('normalizes paths cleanly by stripping query strings, hashes, and trailing slashes', () => {
    expect(normalizeCheckpointPath('/')).toBe('/')
    expect(normalizeCheckpointPath('/admin/?tab=records#top')).toBe('/admin')
    expect(normalizeCheckpointPath('/pengajuan/')).toBe('/pengajuan')
    expect(normalizeCheckpointPath('/admin/pengajuan/sub-123?x=1')).toBe('/admin/pengajuan/sub-123')
  })

  it('saves, loads, and expires page checkpoints by TTL', () => {
    const storage = createMemoryStorage()
    savePageCheckpoint(
      'public-home',
      { activeCategory: 'STUDENT_SCHOLARSHIP', q: 'lampung' },
      { storage, ttlMs: 5000 },
    )

    const loaded = loadPageCheckpoint<{ activeCategory: string; q: string }>('public-home', {
      storage,
      now: Date.now() + 1000,
    })
    expect(loaded).toEqual({ activeCategory: 'STUDENT_SCHOLARSHIP', q: 'lampung' })

    const expired = loadPageCheckpoint('public-home', {
      storage,
      now: Date.now() + 10_000,
    })
    expect(expired).toBeNull()
  })

  it('persists scroll checkpoints per route and isolates user-scoped cleanup on logout', () => {
    const storage = createMemoryStorage()

    savePageCheckpoint('public-home', { activeCategory: 'SARPRAS_ASSET' }, { storage })
    savePageCheckpoint('admin:usr-1', { activeView: 'records' }, { storage, userScoped: true })
    savePageCheckpoint('pengajuan:usr-2', { viewMode: 'form' }, { storage, userScoped: true })
    saveScrollCheckpoint('/', 640, { storage })
    saveScrollCheckpoint('/admin?tab=records', 420, { storage })
    saveScrollCheckpoint('/pengajuan', 310, { storage })

    expect(loadScrollCheckpoint('/', { storage })).toBe(640)
    expect(loadScrollCheckpoint('/admin', { storage })).toBe(420)
    expect(loadScrollCheckpoint('/pengajuan', { storage })).toBe(310)

    // Logout clears user-scoped checkpoints & private route scroll positions, keeping public home intact
    clearUserScopedCheckpoints(storage)

    expect(loadPageCheckpoint('admin:usr-1', { storage, userScoped: true })).toBeNull()
    expect(loadPageCheckpoint('pengajuan:usr-2', { storage, userScoped: true })).toBeNull()
    expect(loadScrollCheckpoint('/admin', { storage })).toBeNull()
    expect(loadScrollCheckpoint('/pengajuan', { storage })).toBeNull()
    expect(loadPageCheckpoint<{ activeCategory: string }>('public-home', { storage })).toEqual({
      activeCategory: 'SARPRAS_ASSET',
    })
    expect(loadScrollCheckpoint('/', { storage })).toBe(640)

    clearAllPageCheckpoints(storage)
    expect(loadPageCheckpoint('public-home', { storage })).toBeNull()
    expect(loadScrollCheckpoint('/', { storage })).toBeNull()
  })
})
