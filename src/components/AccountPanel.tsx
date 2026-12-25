import { toast } from './ui'
import { useEffect, useState, type FormEvent } from 'react'
import { authenticate, copyGuestSets, drafts, recover, resolveConflict, signOut, sync, useSync } from '../lib/accounts'
import { session } from '../lib/accountSession'
import { useStore } from '../lib/store'

export default function AccountPanel() {
  const {phase, message} = useSync()
  const count = useStore(s => s.sets.length)
  const [signup, setSignup] = useState(false)
  const [username, setUsername] = useState(session?.username || '')
  const [password, setPassword] = useState('')
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')
  const [availableDrafts, setAvailableDrafts] = useState<string[]>([])
  useEffect(() => {
    let active = true
    const refresh = () => { void drafts().then(keys => { if (active) setAvailableDrafts(keys) }) }
    refresh()
    window.addEventListener('storage', refresh)
    return () => { active = false; window.removeEventListener('storage', refresh) }
  }, [phase])
  async function run(fn: () => Promise<void>) {
    setError(''); setWorking(true)
    try { await fn() }
    catch (e) { setError(e instanceof Error ? e.message : 'Connection failed. Try again.') }
    finally { setWorking(false) }
  }
  function submit(e: FormEvent) {
    e.preventDefault()
    void run(async () => { await authenticate(username, password, signup); setPassword('') })
  }
  async function choose(local: boolean) {
    if (!window.confirm(local ? 'Use this tab’s version of the conflicting edits?' : 'Use the account version of the conflicting edits?')) return
    await resolveConflict(local)
  }
  return <section aria-labelledby="account-title" className="mb24">
    <h2 id="account-title" className="file-tab" style={{ background: '#ffb08a' }}>Account</h2>
    <div className="card card-pad file-card" style={{ borderColor: '#ffb08a' }}>
      {session && <>
        <div className="row-between wrap-flex g10">
          <strong>{session.username}</strong>
          <button className="btn" disabled={working || ['saving','pending','conflict'].includes(phase)}
            onClick={() => void run(signOut)}>Sign out</button>
        </div>
        <p role="status" className="hint mt8">{message}</p>
        {phase === 'conflict' && <div className="row wrap-flex g8 mt12">
          <button className="btn" disabled={working} onClick={() => void run(() => choose(false))}>Use account copy</button>
          <button className="btn" disabled={working} onClick={() => void run(() => choose(true))}>Keep this device’s edits</button>
        </div>}
        {phase === 'error' && <button className="btn mt12" onClick={() => void sync()}>Retry sync</button>}
        <button className="btn mt12" onClick={() => {
          const n = copyGuestSets()
          toast(n ? 'Added ' + n + (n === 1 ? ' set from this browser' : ' sets from this browser') : 'No missing guest sets on this browser')
        }}>Copy guest sets into account</button>
        {phase === 'saved' && availableDrafts.map((k,i) => <button key={k} className="btn mt12"
          onClick={() => void run(async () => { await recover(k) })}>Recover missing sets from draft {i+1}</button>)}
      </>}
      {(!session || phase === 'expired') && <>
        {!session && <div className="row g8 wrap-flex">
          <button type="button" className={'btn ' + (!signup ? 'btn-primary' : '')} aria-pressed={!signup}
            onClick={() => { setSignup(false); setError('') }}>Sign in</button>
          <button type="button" className={'btn ' + (signup ? 'btn-primary' : '')} aria-pressed={signup}
            onClick={() => { setSignup(true); setError('') }}>Create account</button>
        </div>}
        <p className="hint mt12">{signup
          ? 'Your ' + count + ' current ' + (count === 1 ? 'set' : 'sets') + ' and study progress will be copied to this account. Save your password. There is no email reset.'
          : 'Open your saved sets and progress on this device. Guest sets stay separate.'}</p>
        <form onSubmit={submit} className="mt16">
          <label className="label" htmlFor="account-user">Username</label>
          <input id="account-user" className="input mb12" value={username} autoCapitalize="none" spellCheck={false}
            disabled={!!session} required minLength={3} maxLength={32} pattern="[A-Za-z0-9_]{3,32}" title="3–32 letters, numbers or underscores"
            autoComplete="username" onChange={e => setUsername(e.target.value)}/>
          <label className="label" htmlFor="account-pass">{signup ? 'Password (at least 12 characters)' : 'Password'}</label>
          <input id="account-pass" className="input mb12" type="password" required value={password} minLength={signup ? 12 : 1}
            maxLength={256} autoComplete={signup ? 'new-password' : 'current-password'} onChange={e => setPassword(e.target.value)}/>
          <button className="btn btn-accent" disabled={working}>{working ? 'Connecting…' : signup ? 'Create account and save' : 'Open my library'}</button>
        </form>
      </>}
      {error && <p role="alert" className="hint mt12">{error}</p>}
    </div>
  </section>
}
