import type { PersistStorage, StorageValue } from 'zustand/middleware'
import { DEFAULT_SETTINGS, type AppState } from './types'
import { mergeChanges } from './libraryMerge'

export const guestKey = 'quizbuddy:v1'

export function readGuest(): StorageValue<Partial<AppState>> | null {
  try { return JSON.parse(localStorage.getItem(guestKey) ?? 'null') }
  catch { return null }
}

const empty: AppState = {
  sets: [], folders: [], scores: [], tests: [], days: {}, lastStudied: {}, settings: DEFAULT_SETTINGS,
}
let previous: StorageValue<Partial<AppState>> | null = null

export const guestStorage: PersistStorage<Partial<AppState>> = {
  getItem() {
    previous = readGuest()
    return previous
  },
  setItem(_, next) {
    const latest = readGuest()
    // Migrations write a new version. Ordinary updates reconcile against the
    // last copy this tab saw, so a stale tab cannot erase a newly added set.
    const saved = latest && latest.version === next.version
      ? { ...next, state: mergeChanges({ ...empty, ...previous?.state }, { ...empty, ...next.state }, { ...empty, ...latest.state }).value }
      : next
    localStorage.setItem(guestKey, JSON.stringify(saved))
    previous = next
    if (JSON.stringify(saved.state) !== JSON.stringify(next.state)) queueMicrotask(refreshGuest)
  },
  removeItem() {
    previous = null
    localStorage.removeItem(guestKey)
  },
}

let refreshGuest = () => {}
export function watchGuest(refresh: () => void) {
  refreshGuest = refresh
  window.addEventListener('storage', event => {
    if (event.key === guestKey) refresh()
  })
  window.addEventListener('focus', refresh)
}
