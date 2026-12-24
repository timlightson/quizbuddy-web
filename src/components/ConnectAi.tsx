import { useState } from 'react'
import { useStore } from '../lib/store'
import { PROVIDERS, providerById, type ProviderId } from '../lib/providers'
import { navigate, toast } from './ui'

// Hosts that refuse browser calls, and ones needing a URL, belong in Settings.
const QUICK = PROVIDERS.filter(p => !p.browserBlocked && p.id !== 'custom')

/** Connect a provider without leaving the page you wanted it on. */
export default function ConnectAi({ onConnected }: { onConnected: () => void }) {
  const settings = useStore(s => s.settings)
  const setSettings = useStore(s => s.setSettings)
  const [id, setId] = useState<ProviderId>('google')
  const [key, setKey] = useState('')
  const def = providerById(id)

  const connect = () => {
    setSettings({
      aiProvider: id, aiModel: def.models[0] ?? '', aiBaseUrl: '',
      aiKeys: def.needsKey ? { ...settings.aiKeys, [id]: key.trim() } : settings.aiKeys,
    })
    toast(`${def.name} connected`)
    onConnected()
  }

  return (
    <div className="card card-pad mb20" style={{ borderColor: 'var(--amber-line)' }}>
      <div className="h3">Turning notes into cards needs an AI key</div>
      <p className="hint mt4 mb12">
        Gemini has a free one, and Ollama runs on your own computer with no key at all.
        Already have terms and definitions? Skip this and paste them below.
      </p>
      <form className="row g8 wrap-flex" onSubmit={e => { e.preventDefault(); connect() }}>
        <select className="select" style={{ width: 'auto', maxWidth: '100%' }} aria-label="AI provider"
                value={id} onChange={e => { setId(e.target.value as ProviderId); setKey('') }}>
          {QUICK.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        {def.needsKey && (
          <input className="input grow" style={{ minWidth: 180 }} type="password" autoComplete="off"
                 aria-label={`${def.name} API key`} placeholder="Paste your key" value={key}
                 onChange={e => setKey(e.target.value)} />
        )}
        <button className="btn btn-accent" disabled={def.needsKey && !key.trim()}>Connect</button>
      </form>
      <div className="row g12 mt8 wrap-flex fs13">
        <a href={def.keyUrl} target="_blank" rel="noreferrer" style={{ color: 'var(--accent-ink)', fontWeight: 600 }}>
          {def.needsKey ? `Get a ${def.name} key` : `Get ${def.name}`} ↗
        </a>
        <button className="hint" style={{ textDecoration: 'underline' }} onClick={() => navigate('/settings')}>More options in Settings</button>
      </div>
      {def.note && <div className="hint mt8">{def.note}</div>}
    </div>
  )
}
