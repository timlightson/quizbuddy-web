import { create } from 'zustand'
import { useStore } from './store'
import { deviceKey, deviceSettings, session, sessionKey, snapshot, type Library, type Session, type Snapshot } from './accountSession'

const service = location.hostname === 'localhost' || location.hostname === '127.0.0.1'
  ? '/account-api' : 'https://quizbuddy-account-sync.timmylightson.chatgpt.site'
const draftsPrefix = (user: string) => 'quizbuddy:draft:' + user + ':'
const writerKey = 'quizbuddy:writer'
const writer = crypto.randomUUID()
const draftKey = session ? draftsPrefix(session.username) + writer : ''
type Phase = 'saved' | 'saving' | 'pending' | 'conflict' | 'expired' | 'error'
export const useSync = create<{phase: Phase; message: string}>(() => ({phase:'saved', message:'Saved to your account.'}))
const status = (phase: Phase, message: string) => useSync.setState({phase, message})
class ApiError extends Error {
  constructor(readonly code: number, message: string) { super(message) }
}

async function api<T>(path: string, method: string, body?: unknown, token: string | null | undefined = session?.token, revision?: number): Promise<T | null> {
  const headers = new Headers()
  if (body !== undefined) headers.set('Content-Type','application/json')
  if (token) headers.set('Authorization', 'Bearer ' + token)
  if (revision !== undefined) headers.set('If-None-Match',String(revision))
  const response = await fetch(service + path, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body),
    credentials:'omit', cache:'no-store', signal: AbortSignal.timeout(20000),
  })
  if (response.status === 304) return null
  const result = await response.json().catch(() => ({}))
  if (!response.ok) throw new ApiError(response.status, result.error || 'Account service unavailable. Try again.')
  return result as T
}

export async function authenticate(username: string, password: string, signup: boolean) {
  username = username.trim().toLowerCase()
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits'])
  const bits = await crypto.subtle.deriveBits({name:'PBKDF2', hash:'SHA-256', iterations:600000,
    salt:enc.encode('quizbuddy.accounts.v1:' + username)},key,256)
  const proof = Array.from(new Uint8Array(bits), n => n.toString(16).padStart(2,'0')).join('')
  const state = useStore.getState()
  const next = await api<Session>(signup ? '/signup' : '/login','POST',
    {username, proof, ...(signup ? {library:snapshot(state)} : {})}, null)
  if (!next) throw new Error('Try signing in again.')
  if (session) {
    if (session.username !== next.username) throw new Error('Use the current account to reconnect.')
    session.token = next.token
    sessionStorage.setItem(sessionKey,JSON.stringify(session))
    status('pending','Reconnected. Checking your library…')
    await sync()
    return
  }
  if (signup) localStorage.setItem(deviceKey(username), JSON.stringify(deviceSettings(state.settings)))
  sessionStorage.removeItem(writerKey)
  sessionStorage.setItem(sessionKey, JSON.stringify(next))
  location.reload()
}

let pending: Snapshot | null = null
let busy = false
let applying = false
let timer: ReturnType<typeof setTimeout>
let conflict: Snapshot | null = null

function apply(library: Library) {
  const {preferences, ...fields} = library
  applying = true
  try { useStore.setState({...fields, settings:{...useStore.getState().settings, ...preferences, onboarded:true}}) }
  finally { applying = false }
}

function remember(saved: Snapshot) {
  if (!session) return
  Object.assign(session, saved)
  sessionStorage.setItem(sessionKey, JSON.stringify(session))
}

function queue(library: Library) {
  if (!session) return
  pending = {revision:session.revision, library}
  try { localStorage.setItem(draftKey, JSON.stringify(pending)) }
  catch { status('error','Device storage is full. Keep this tab open while saving.'); }
  if (conflict || useSync.getState().phase === 'expired') return
  status('pending','Waiting to save…')
  clearTimeout(timer)
  timer = setTimeout(() => void sync(), 600)
}

export async function sync() {
  if (!session || busy || conflict || useSync.getState().phase === 'expired') return
  busy = true
  const sending = pending
  try {
    if (sending) {
      status('saving','Saving changes…')
      const saved = await api<{revision:number}>('/library','PUT',sending)
      if (!saved) throw new Error()
      remember({revision:saved.revision,library:sending.library})
      if (pending === sending) {
        pending = null
        localStorage.removeItem(draftKey)
      } else if (pending) queue(pending.library)
    } else {
      const remote = await api<Snapshot>('/library','GET',undefined,session.token,session.revision)
      if (remote && !pending) { apply(remote.library); remember(remote) }
    }
    if (!pending) status('saved','Saved to your account.')
  } catch (e) {
    if (e instanceof ApiError && e.code === 409) {
      try {
        conflict = await api<Snapshot>('/library','GET')
        if (conflict && pending && JSON.stringify(conflict.library) === JSON.stringify(pending.library)) {
          remember(conflict); pending = null; conflict = null; localStorage.removeItem(draftKey)
          status('saved','Saved to your account.')
        } else status('conflict','Another device saved changes. Choose which library to keep.')
      } catch { status('error','Could not check the newer library. Reconnect to retry.') }
    } else if (e instanceof ApiError && e.code === 401) status('expired','Sign in again to continue syncing.')
    else status('error',e instanceof ApiError ? e.message : 'Sync paused. Your library is on this device. Retrying when connected.')
  } finally {
    busy = false
    if (pending && pending !== sending && !conflict && useSync.getState().phase === 'pending') {
      clearTimeout(timer); timer = setTimeout(() => void sync(), 100)
    }
  }
}

export async function resolveConflict(keepLocal: boolean) {
  if (!conflict) return
  const remote = conflict
  conflict = null
  if (keepLocal && pending) { remember(remote); queue(pending.library) }
  else { apply(remote.library); remember(remote); pending = null; localStorage.removeItem(draftKey) }
  await sync()
}

export async function drafts() {
  if (!session) return []
  const prefix = draftsPrefix(session.username)
  const locks = await navigator.locks?.query()
  const active = new Set(locks?.held?.map(lock => lock.name))
  return Object.keys(localStorage).filter(k => k.startsWith(prefix) && k !== draftKey && !active.has(k))
}
export async function recover(key: string) {
  if (!session || !(await drafts()).includes(key) || pending || busy) return
  const value = JSON.parse(localStorage.getItem(key) || 'null') as Snapshot | null
  if (!value) return
  // Always review a recovered draft against the current account before replacing it.
  conflict = {revision:session.revision, library:session.library}
  apply(value.library)
  queue(value.library)
  status('conflict','Recovered edits are open. Choose which library to keep.')
}

export function startSync() {
  if (!session) return
  const username = session.username
  const previous = sessionStorage.getItem(writerKey)
  const oldKey = previous ? draftsPrefix(session.username) + previous : ''
  const old = oldKey && localStorage.getItem(oldKey)
  const lifetime = new AbortController()
  window.addEventListener('pagehide', e => { if (!e.persisted) lifetime.abort() }, {once:true})
  if (navigator.locks) void navigator.locks.request(draftKey, () => new Promise<void>(resolve => {
    if (lifetime.signal.aborted) resolve()
    else lifetime.signal.addEventListener('abort', () => resolve(), {once:true})
  }))
  sessionStorage.setItem(writerKey, writer)
  if (old) {
    pending = JSON.parse(old) as Snapshot
    session.revision = pending.revision
    localStorage.setItem(draftKey,old)
    // A duplicated tab may still be editing under the previous writer ID.
    if (navigator.locks) void navigator.locks.request(oldKey, {ifAvailable:true}, lock => {
      if (lock && localStorage.getItem(oldKey) === old) localStorage.removeItem(oldKey)
    })
    apply(pending.library)
  } else apply(session.library)
  useStore.subscribe((next, prev) => {
    if (applying) return
    if (next.settings !== prev.settings) localStorage.setItem(deviceKey(username), JSON.stringify(deviceSettings(next.settings)))
    const library = snapshot(next)
    if (next.sets === prev.sets && next.days === prev.days && next.folders === prev.folders && next.scores === prev.scores &&
        next.tests === prev.tests && next.lastStudied === prev.lastStudied &&
        JSON.stringify(library.preferences) === JSON.stringify(snapshot(prev).preferences)) return
    queue(library)
  })
  void sync()
  window.addEventListener('online', () => void sync())
  window.addEventListener('focus', () => void sync())
  window.setInterval(() => { if (!document.hidden) void sync() }, 15000)
}

export async function signOut() {
  if (!session || busy || pending) throw new Error('Finish saving your changes before signing out.')
  try { await api('/logout','POST') }
  catch (e) { if (!(e instanceof ApiError && e.code === 401)) throw e }
  sessionStorage.removeItem(sessionKey)
  sessionStorage.removeItem(writerKey)
  location.reload()
}
