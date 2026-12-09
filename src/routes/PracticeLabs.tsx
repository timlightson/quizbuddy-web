import { useState } from 'react'
import { StudyHead, useSessionLog } from '../components/study'
import { navigate } from '../components/ui'
import type { StudySet } from '../lib/types'
import { orderSteps, scrambled, type StudyItem } from '../lib/practice'
import { normalize } from '../lib/srs'
import { useStore } from '../lib/store'

export function BrainDump({set, items, onRestart}: {set: StudySet; items: StudyItem[]; onRestart: () => void}) {
  const [text, setText] = useState('')
  const [checking, setChecking] = useState(false)
  const [known, setKnown] = useState<string[]>([])
  const [done, setDone] = useState(false)
  const review = useStore(s => s.review)
  const record = useSessionLog()
  const batch = items.slice(0, 12)
  function finish() {
    for (const {card} of batch) {
      const hit = known.includes(card.id)
      review(set.id, card.id, hit ? 'good' : 'again')
      record(hit)
    }
    setDone(true)
  }
  return <div className="study-shell">
    <StudyHead title={set.title} subtitle="Brain Dump" value={done ? 2 : checking ? 1 : 0} max={2} setId={set.id}/>
    <div className="study-body"><div className="study-center"><div className="card card-pad">
      {done ? <>
        <h1 className="h2 mb12">{known.length} of {batch.length} ideas recalled</h1>
        <p className="hint mb16">This checks the first {batch.length} priority cards from the set.</p>
        <button className="btn btn-accent" onClick={onRestart}>New round</button>
      </> : !checking ? <>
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
          {batch.map(({card}) => <label key={card.id} className="practice-check">
            <input type="checkbox" checked={known.includes(card.id)} onChange={e => {
              setKnown(e.target.checked ? [...known,card.id] : known.filter(id => id !== card.id))
            }}/>
            <span><strong>{card.term}</strong><span className="hint practice-prompt">{card.def}</span></span>
          </label>)}
        </fieldset>
        <button className="btn btn-accent" onClick={finish}>Save self-review</button>
      </>}
    </div></div></div>
  </div>
}

type Sequence = { title: string; steps: string[]; cardId?: string }
type Step = {text: string; index: number}
const validSequence = (steps: string[]) => steps.length >= 3 && steps.length <= 18 &&
  new Set(steps.map(normalize)).size === steps.length
const deal = (sequence: Sequence) => scrambled(sequence.steps.map((text,index) => ({text,index})))

export function SequenceLab({set, items}: {set: StudySet; items: StudyItem[]}) {
  const [ready] = useState(() => items.flatMap(({card}) => {
    if (!/→|->|⇒/.test(card.def)) return []
    const steps = orderSteps(card.def)
    return validSequence(steps) ? [{title:card.term, steps, cardId:card.id}] : []
  }))
  const [custom, setCustom] = useState('')
  const [sequence, setSequence] = useState<Sequence>()
  const [available, setAvailable] = useState<Step[]>([])
  const [placed, setPlaced] = useState<Step[]>([])
  const [result, setResult] = useState<boolean>()
  const review = useStore(s => s.review)
  const record = useSessionLog()
  function start(next: Sequence) {
    setSequence(next);setAvailable(deal(next));setPlaced([]);setResult(undefined)
  }
  function check() {
    const correct = placed.every((step,index) => step.index === index)
    if (sequence?.cardId) review(set.id,sequence.cardId,correct ? 'good' : 'again')
    record(correct)
    setResult(correct)
  }
  const customSteps = orderSteps(custom)
  return <div className="study-shell">
    <StudyHead title={set.title} subtitle="Put in Order" value={placed.length} max={sequence?.steps.length ?? 1} setId={set.id}/>
    <div className="study-body"><div className="study-center"><div className="card card-pad">
    {!sequence ? <>
      <h1 className="h2 mb8">Choose a process</h1>
      {ready.length > 0 && <div className="col g8 mb16">{ready.map(seq => <button key={seq.cardId} className="btn practice-step" onClick={() => start(seq)}>{seq.title}</button>)}</div>}
      <form onSubmit={e => { e.preventDefault(); if (validSequence(customSteps)) start({title:'Your process',steps:customSteps}) }}>
        <label className="label" htmlFor="sequence-steps">Paste 3–18 different steps in the correct order, one per line</label>
        <textarea className="textarea" id="sequence-steps" rows={5} value={custom} onChange={e => setCustom(e.target.value)}
          placeholder={'Signal arrives\nReceptor activates\nCell responds'}/>
        <p className="hint mt8">Definitions with → between steps appear here automatically. Pasted steps are for this session.</p>
        <button className="btn btn-accent mt12" disabled={!validSequence(customSteps)}>Shuffle steps</button>
      </form>
    </> : <>
      <h1 className="h2 mb8">{sequence.title}</h1>
      <div className="hint mb16">Select each step in order. Select a placed step to move it back.</div>
      <div className="grid2 g12 mb16">
        <div className="col g6">
          <strong>Available steps</strong>
          {available.map(step => <button key={step.index} className="btn practice-step" disabled={result !== undefined}
            onClick={() => {setPlaced([...placed,step]);setAvailable(available.filter(item => item !== step))}}>{step.text}</button>)}
          {!available.length && <span className="hint">All steps placed.</span>}
        </div>
        <div className="col g6">
          <strong>Your order</strong>
          {placed.map((step,index) => <button key={step.index} className="btn practice-step" disabled={result !== undefined}
            onClick={() => {setAvailable([...available,step]);setPlaced(placed.filter(item => item !== step))}}>{index + 1}. {step.text}</button>)}
          {!placed.length && <span className="hint">Select the first step.</span>}
        </div>
      </div>
      {result !== undefined && <div className="practice-answer mb16" aria-live="polite">
        <strong>{result ? 'Correct order' : 'Here’s the correct order'}</strong>
        <ol>{sequence.steps.map(step => <li key={step}>{step}</li>)}</ol>
      </div>}
      <div className="row g8 wrap-flex">
        {result === undefined ? <button className="btn btn-accent" disabled={available.length > 0} onClick={check}>Check order</button>
          : <button className="btn btn-accent" onClick={() => start(sequence)}>Try again</button>}
        <button className="btn" onClick={() => {setSequence(undefined);setPlaced([])}}>Choose process</button>
      </div>
    </>}
    </div></div></div>
  </div>
}

export function MissingSet({setId}: {setId?:string}) {
  return <div className="wrap"><div className="card card-pad">
    <h1 className="h2 mb8">{setId ? 'Add complete cards first' : 'Set not found'}</h1>
    <button className="btn" onClick={() => navigate(setId ? `/set/${setId}/edit` : '/')}>{setId ? 'Edit set' : 'Back home'}</button>
  </div></div>
}
