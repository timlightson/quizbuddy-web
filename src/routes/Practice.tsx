import { useState } from 'react'
import { useStore } from '../lib/store'
import { interleave, studyItems, type StudyItem } from '../lib/practice'
import type { StudySet } from '../lib/types'
import type { PracticeMode } from '../components/practiceModes'
import { StudyHead } from '../components/study'
import { plural } from '../lib/utils'
import PracticeRound from './PracticeRound'
import DiagramLab from './DiagramLab'
import { BrainDump, MissingSet, SequenceLab } from './PracticeLabs'

export default function Practice({mode,id}: {mode:PracticeMode;id:string}) {
  const set = useStore(s => s.sets.find(item => item.id === id))
  const [round, setRound] = useState(0)
  if (!set) return <MissingSet/>
  return <PracticeSession key={round} mode={mode} set={set} onRestart={() => setRound(value => value + 1)}/>
}

function PracticeSession({mode,set,onRestart}: {mode:PracticeMode;set:StudySet;onRestart:()=>void}) {
  const [items] = useState(() => studyItems(set))
  if (!items.length && mode !== 'sequence') return <MissingSet setId={set.id}/>
  if (mode === 'mix') return <MixedReview set={set}/>
  if (mode === 'dump') return <BrainDump set={set} items={items} onRestart={onRestart}/>
  if (mode === 'sequence') return <SequenceLab set={set} items={items}/>
  if (mode === 'diagram') return <DiagramLab set={set} items={items}/>
  return <PracticeRound mode={mode} items={items} title={set.title} setId={set.id} onRestart={onRestart}/>
}

function MixedReview({set}: {set:StudySet}) {
  const sets = useStore(s => s.sets)
  const [selected, setSelected] = useState<string[]>([])
  const [items, setItems] = useState<StudyItem[]>()
  const choices = sets.filter(deck => deck.id !== set.id && deck.cards.some(card => card.term.trim() && card.def.trim()))
  if (items) return <PracticeRound mode="mix" items={items} title="Mixed Review" setId={set.id}
    onRestart={() => setItems(undefined)}/>
  return <div className="study-shell">
    <StudyHead title={set.title} subtitle="Mixed Review" value={0} max={1} setId={set.id}/>
    <div className="study-body"><div className="study-center"><div className="card card-pad">
      <h1 className="h2 mb8">Choose decks to mix</h1>
      <p className="hint mb16">Recall up to 15 terms, alternating between the decks you select. Each answer counts toward its own deck.</p>
      <div className="practice-check"><input type="checkbox" aria-label={set.title} checked disabled/><strong>{set.title}</strong></div>
      <fieldset className="practice-fieldset mb12">
        <legend className="hint mt8 mb8">Add up to four decks</legend>
        {choices.map(deck => <label className="practice-check" key={deck.id}>
          <input type="checkbox" checked={selected.includes(deck.id)}
            disabled={selected.length >= 4 && !selected.includes(deck.id)} onChange={e =>
              setSelected(e.target.checked ? [...selected,deck.id] : selected.filter(id => id !== deck.id))}/>
          <span>{deck.title} <small className="hint">· {plural(deck.cards.length,'card')}</small></span>
        </label>)}
        {!choices.length && <p className="hint">Create another deck with complete cards to use Mixed Review.</p>}
      </fieldset>
      <button className="btn btn-accent" disabled={!choices.some(deck => selected.includes(deck.id))} onClick={() =>
        setItems(interleave([studyItems(set), ...choices.filter(deck => selected.includes(deck.id)).map(deck => studyItems(deck))],15))}>Start mixed round</button>
    </div></div></div>
  </div>
}
