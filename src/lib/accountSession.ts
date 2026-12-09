import type { AppState, Settings } from './types'

export type Library = Omit<AppState, 'settings'> & { preferences: ReturnType<typeof preferences> }
export interface Snapshot { revision: number; library: Library }
export interface Session extends Snapshot { username: string; token: string }

export function preferences(s: Settings) {
  const {theme, grading, dailyGoal, ttsEnabled, ttsRate, autoAdvance, askWith, soundEnabled, newPerSession} = s
  return {theme, grading, dailyGoal, ttsEnabled, ttsRate, autoAdvance, askWith, soundEnabled, newPerSession}
}

export function snapshot(s: AppState): Library {
  const {sets, folders, tests, scores, days, lastStudied} = s
  return {sets, folders, tests, scores, days, lastStudied, preferences: preferences(s.settings)}
}

export function deviceSettings(s: Settings) {
  const {aiKeys, aiModel, aiProvider, aiBaseUrl, apiKey} = s
  return {aiKeys, aiModel, aiProvider, aiBaseUrl, apiKey}
}

export const sessionKey = 'quizbuddy:session'
export const browserSessionKey = 'quizbuddy:browser-session'
export const sharedLibraryKey = (username: string) => 'quizbuddy:synced:' + username

export function readStored<T>(storage: Storage, key: string): T | null {
  try { return JSON.parse(storage.getItem(key) ?? 'null') }
  catch { return null }
}

type Login = Pick<Session, 'username' | 'token'>
export function shareLogin(login: Login) {
  const {username, token} = login
  localStorage.setItem(browserSessionKey, JSON.stringify({username, token}))
}

const tab = readStored<Session>(sessionStorage, sessionKey)
const browser = readStored<Login>(localStorage, browserSessionKey)
const login = browser ?? tab
const shared = login && readStored<Snapshot>(localStorage, sharedLibraryKey(login.username))
const own = tab?.username === login?.username ? tab : null
// An existing tab's draft still uses the revision of its original snapshot.
export const session: Session | null = own
  ? {...own, token: browser?.token ?? own.token}
  : login && {revision:0, library:{sets:[], folders:[], scores:[], tests:[], days:{}, lastStudied:{}, preferences: {} as Library['preferences']}, ...shared, ...login}
export const deviceKey = (username: string) => 'quizbuddy:ai:' + username
export const device = session ? JSON.parse(localStorage.getItem(deviceKey(session.username)) || '{}') : {}
