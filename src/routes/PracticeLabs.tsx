import CardPicture from '../components/CardPicture'
import { useState } from 'react'
import { StudyHead, Summary, useSessionLog } from '../components/study'
import { navigate } from '../components/ui'
import type { StudySet } from '../lib/types'
import type { StudyItem } from '../lib/practice'
import { pct } from '../lib/utils'
import { useStore } from '../lib/store'

export function BrainDump({set, items, onRestart}: {set: StudySet; items: StudyItem[]; onRestart: () => void}) {
  const [text, setText] = useState('')
  const [checking, setChecking] = useState(false)
  const [known, setKnown] = useState<string[]>([])
  const [done, setDone] = useState(false)
  const review = useStore(s => s.review)
  const record = useSessionLog()
  const batch = items
  function finish() {
    for (const {card} of batch) {
      const hit = known.includes(card.id)
      review(set.id, card.id, hit ? 'good' : 'again')
      record(hit)
    }
    setDone(true)
  }
  return <div className="study-shell">
    <StudyHead title={set.title} subtitle="Brain Dump" value={done ? 2 : checking ? 1 : 0} max={2} setId={set.id} onExit={onRestart}/>
    <div className="study-body"><div className="study-center">{done ? <Summary
      title="Out of your head, onto paper" percent={pct(known.length,batch.length)}
      lines={[{label:'Recalled',value:`${known.length} / ${batch.length}`},{label:'Got away',value:batch.length - known.length},
        {label:'Words written',value:text.trim() ? text.trim().split(/\s+/).length : 0}]}
      missed={batch.filter(({card}) => !known.includes(card.id)).map(({card}) => card)}
      setId={set.id} onAgain={onRestart} againLabel="Change setup"/>
    : <div className="paper-card dump-page">
      {!checking ? <>
        <h1 className="h2 mb8">What can you remember?</h1>
        <p className="hint mb16">Write everything you remember about {set.title}. Include steps, examples, or details you can explain. When you’re ready, compare with {batch.length} cards from the set.</p>
        <form onSubmit={e => {e.preventDefault();setChecking(true)}}>
          <textarea className="textarea" rows={8} aria-label="Everything you remember" placeholder="Start from memory…"
            value={text} onChange={e => setText(e.target.value)}/>
          <div className="row g8 wrap-flex mt12">
            <button className="btn btn-accent" disabled={!text.trim()}>Compare with cards</button>
            <button className="btn" type="button" onClick={() => setChecking(true)}>I drew a blank</button>
          </div>
        </form>
      </> : <>
        <h1 className="h2 mb12">Which ideas did you recall?</h1>
        <div className="practice-answer mb16"><strong>Your notes</strong><p className="practice-prompt mt8">{text || 'No notes this round.'}</p></div>
        <fieldset className="practice-fieldset mb16">
          <legend className="hint mb8">Check an idea if you recalled its meaning in your own words.</legend>
          {batch.map(({card}) => <div key={card.id} className="practice-check">
            <label className="row g8">
              <input type="checkbox" checked={known.includes(card.id)} onChange={e => {
                setKnown(e.target.checked ? [...known,card.id] : known.filter(id => id !== card.id))
              }}/>
              <span><strong>{card.term}</strong><span className="hint practice-prompt">{card.def}</span></span>
            </label>
            <CardPicture image={card.defImage} label="Definition image" className="set-picture"/>
          </div>)}
        </fieldset>
        <button className="btn btn-accent" onClick={finish}>Save self-review</button>
      </>}
    </div>}</div></div>
  </div>
}

export function MissingSet({setId}: {setId?:string}) {
  return <div className="wrap"><div className="card card-pad">
    <h1 className="h2 mb8">{setId ? 'Add complete cards first' : 'Set not found'}</h1>
    <button className="btn" onClick={() => navigate(setId ? `/set/${setId}/edit` : '/')}>{setId ? 'Edit set' : 'Back home'}</button>
  </div></div>
}
