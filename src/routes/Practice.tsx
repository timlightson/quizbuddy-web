import { useState } from 'react'
import { useStore } from '../lib/store'
import { interleave, isTrouble, studyItems, type StudyItem } from '../lib/practice'
import { isDue } from '../lib/srs'
import type { StudySet } from '../lib/types'
import { DEEP_TECHNIQUES, type DeepTechnique, type PracticeMode } from '../components/practiceModes'
import { StudyHead } from '../components/study'
import { navigate } from '../components/ui'
import { plural, shuffle } from '../lib/utils'
import PracticeRound, { type AnswerFormat } from './PracticeRound'
import { BrainDump, MissingSet } from './PracticeLabs'

type Scope = 'all' | 'due' | 'missed' | 'starred'
type Order = 'priority' | 'random'
const scopes = {
  all: 'All cards', due: 'Due and new cards', missed: 'Cards with misses', starred: 'Starred cards',
}

function filterItems(items: StudyItem[], scope: Scope) {
  return items.filter(item => scope === 'all' ||
    (scope === 'due' && (item.card.due === null || isDue(item.card))) ||
    (scope === 'missed' && isTrouble(item)) ||
    (scope === 'starred' && item.card.starred))
}

function SelectField<T extends string>({label, value, options, onChange}: {
  label: string; value: T; options: Record<T,string>; onChange: (value:T) => void
}) {
  return <label className="col g6">
    <span className="fw6 fs14">{label}</span>
    <select className="select" value={value} onChange={e => onChange(e.target.value as T)}>
      {(Object.keys(options) as T[]).map(key => <option key={key} value={key}>{options[key]}</option>)}
    </select>
  </label>
}

const answerFormats: Record<AnswerFormat, string> = {typed:'Type the answer', choice:'Multiple choice'}

export default function Practice({mode,id}: {mode:PracticeMode;id:string}) {
  const set = useStore(s => s.sets.find(item => item.id === id))
  const [round, setRound] = useState(0)
  const [format, setFormat] = useState<AnswerFormat>('typed')
  const [playing, setPlaying] = useState(false)
  if (!set) return <MissingSet/>
  const items = studyItems(set)
  if (!items.length) return <MissingSet setId={set.id}/>
  if (mode === 'deep') return <DeepStudy set={set} items={items}/>

  if (mode === 'blank' || playing) return <PracticeRound key={round} mode={mode} items={items} title={set.title}
    setId={set.id} format={format} onRestart={() => mode === 'blank' ? setRound(round + 1) : setPlaying(false)}
    restartLabel={mode === 'blank' ? 'New round' : 'Change setup'}/>
  const name = mode === 'swap' ? 'Spot the Swap' : 'Recall Quest'
  return <div className="study-shell">
    <StudyHead title={set.title} subtitle={name} value={0} max={1} setId={id}/>
    <div className="study-body"><div className="study-center"><div className="card card-pad">
      <h1 className="h2 mb8">{name}</h1>
      <p className="hint mb16">{mode === 'swap'
        ? 'Decide whether a term and definition match, then correct any swap. Your format applies to corrections and retries.'
        : 'Clear rooms by answering from your deck. Missed answers come back at the recovery checkpoint.'}</p>
      <SelectField label="Answer format" value={format} options={answerFormats} onChange={setFormat}/>
      <button className="btn btn-accent mt16" onClick={() => setPlaying(true)}>Start game</button>
    </div></div></div>
  </div>
}

function DeepStudy({set,items}: {set:StudySet;items:StudyItem[]}) {
  const [technique, setTechnique] = useState<DeepTechnique>('repair')
  const [scope, setScope] = useState<Scope>('all')
  const [count, setCount] = useState('10')
  const [order, setOrder] = useState<Order>('priority')
  const [session, setSession] = useState<StudyItem[]>()
  const eligible = filterItems(items, technique === 'repair' && scope === 'all' ? 'missed' : scope)
    .filter(item => technique !== 'repair' || isTrouble(item))
  const canStart = eligible.length >= (technique === 'contrast' ? 2 : 1)
  const configure = () => setSession(undefined)
  if (session) return technique === 'dump'
    ? <BrainDump set={set} items={session} onRestart={configure}/>
    : <PracticeRound mode={technique} items={session} setId={set.id} title={set.title}
        onRestart={configure} restartLabel="Change setup" limit={Number(count)} onExit={configure}/>

  return <div className="study-shell">
    <StudyHead title={set.title} subtitle="Deep Study" value={0} max={1} setId={set.id}/>
    <div className="study-body"><div className="study-center"><div className="card card-pad">
      <h1 className="h2 mb16">Set up Deep Study</h1>
      <fieldset className="practice-fieldset mb16">
        <legend className="fw6 fs14 mb8">Technique</legend>
        <div className="practice-techniques">
          {DEEP_TECHNIQUES.map(option => <label key={option.key} className="practice-check practice-technique"
            data-selected={technique === option.key}>
            <input type="radio" name="deep-technique" checked={technique === option.key}
              onChange={() => {setTechnique(option.key);setScope('all')}}/>
            <span><strong>{option.name}</strong><span className="hint practice-prompt">{option.sub}</span></span>
          </label>)}
        </div>
      </fieldset>
      <div className="grid2 g12">
        <SelectField label="Focus" value={scope} options={technique === 'repair' ? {...scopes,all:'All missed cards'} : scopes} onChange={setScope}/>
        <SelectField label="Round length" value={count} options={{'5':'Up to 5','10':'Up to 10','15':'Up to 15','25':'Up to 25'}} onChange={setCount}/>
        <SelectField label="Order" value={order} options={{priority:'Study priority',random:'Shuffle'}} onChange={setOrder}/>
      </div>
      <div className="row wrap-flex g12 mt16">
        <button className="btn btn-accent" disabled={!canStart} onClick={() => {
          const ordered = order === 'random' ? shuffle(eligible) : eligible
          setSession(technique === 'dump' ? ordered.slice(0,Number(count)) : ordered)
        }}>Start Deep Study</button>
        <p className="hint">{plural(eligible.length,'eligible card')}{technique === 'contrast' && !canStart ? ' · choose at least 2' : ''}</p>
      </div>
    </div></div></div>
  </div>
}

type MixOrder = 'alternate' | 'random' | 'deck'
export function MixedReview({initialId}: {initialId?:string}) {
  const sets = useStore(s => s.sets)
  const [selected, setSelected] = useState<string[]>(initialId ? [initialId] : [])
  const [search, setSearch] = useState('')
  const [scope, setScope] = useState<Scope>('all')
  const [order, setOrder] = useState<MixOrder>('alternate')
  const [count, setCount] = useState('15')
  const [format, setFormat] = useState<AnswerFormat>('typed')
  const [direction, setDirection] = useState<'term' | 'definition'>('term')
  const [items, setItems] = useState<StudyItem[]>()
  const groups = sets.map(set => ({set,items:filterItems(studyItems(set),scope)}))
  const active = groups.filter(group => selected.includes(group.set.id) && group.items.length)
  const available = active.reduce((n,group) => n + group.items.length,0)
  const configure = () => setItems(undefined)
  if (items) return <PracticeRound mode="mix" items={items} title="Mixed Review" setId={initialId ?? ''}
    format={format} reverse={direction === 'term'} limit={Number(count)} onRestart={configure}
    restartLabel="Change setup" onExit={configure}/>

  function start() {
    const pools = active.map(group => group.items)
    const limit = Number(count)
    setItems(order === 'alternate' ? interleave(pools,limit)
      : (order === 'random' ? shuffle(pools.flat()) : pools.flat()).slice(0,limit))
  }

  return <div className="wrap">
    <h1 className="h1 mb8">Mixed Review</h1>
    <p className="body-lg mb16">Build one review session from several decks. Answers count toward the deck they came from.</p>
    <div className="card card-pad">
      <div className="mixed-setup grid2 g16">
        <div>
          <h2 className="h3 mb8">Choose decks</h2>
          <input className="input mb8" aria-label="Search decks" placeholder="Search decks…" value={search}
            onChange={e => setSearch(e.target.value)}/>
          <fieldset className="practice-fieldset mixed-decks">
            <legend className="hint">{active.length} decks with eligible cards selected</legend>
            {groups.filter(({set}) => set.title.toLowerCase().includes(search.trim().toLowerCase())).map(group =>
              <label className="practice-check" key={group.set.id}>
                <input type="checkbox" checked={selected.includes(group.set.id)} onChange={e =>
                  setSelected(e.target.checked ? [...selected,group.set.id] : selected.filter(id => id !== group.set.id))}/>
                <span>{group.set.title} <small className="hint">· {plural(group.items.length,'eligible card')}</small></span>
              </label>)}
          </fieldset>
          {sets.length === 0 && <p className="hint mt8">Create two decks to start a mixed session.</p>}
        </div>
        <div className="col g12">
          <h2 className="h3">Session options</h2>
          <SelectField label="Focus" value={scope} options={scopes} onChange={setScope}/>
          <SelectField label="Answer format" value={format} options={answerFormats} onChange={setFormat}/>
          <SelectField label="Answer with" value={direction} options={{term:'Term from the definition',definition:'Definition from the term'}} onChange={setDirection}/>
          <SelectField label="Deck order" value={order} options={{alternate:'Rotate between decks',random:'Shuffle together',deck:'One deck at a time'}} onChange={setOrder}/>
          <SelectField label="Round length" value={count} options={{'5':'Up to 5','10':'Up to 10','15':'Up to 15','25':'Up to 25','40':'Up to 40'}} onChange={setCount}/>
        </div>
      </div>
      <div className="row wrap-flex g12 mt16">
        <button className="btn btn-accent" disabled={active.length < 2} onClick={start}>Start mixed review</button>
        <p className="hint">{active.length < 2 ? 'Choose at least two decks with eligible cards.' : plural(Math.min(available,Number(count)),'question')}</p>
        {initialId && <button className="btn btn-ghost" onClick={() => navigate(`/set/${initialId}`)}>Back to set</button>}
      </div>
    </div>
  </div>
}
