import { useState } from 'react'
import { useStore } from '../lib/store'
import { interleave, isTrouble, studyItems, type StudyItem } from '../lib/practice'
import { isDue } from '../lib/srs'
import type { StudySet } from '../lib/types'
import { DEEP_TECHNIQUES, type DeepTechnique, type PracticeMode } from '../components/practiceModes'
import { StudyHead } from '../components/study'
import { Chip, navigate } from '../components/ui'
import { gradient, initials } from '../lib/gradients'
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

function Pick<T extends string>({label, value, options, onChange}: {
  label: string; value: T; options: Record<T,string>; onChange: (value:T) => void
}) {
  return <div role="group" aria-label={label}>
    <div className="fw6 fs14 mb8">{label}</div>
    <div className="row g8 wrap-flex">
      {(Object.keys(options) as T[]).map(key => <Chip key={key} on={value === key} onClick={() => onChange(key)}>{options[key]}</Chip>)}
    </div>
  </div>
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
    <div className="study-body"><div className="study-center">
      <div className="game-cover" data-game={mode}>
        <div className="game-art" aria-hidden="true">
          {mode === 'quest'
            ? [1,2,3].map(n => <div key={n} className="quest-door"><b>{n}</b><i/></div>)
            : <><div className="paper-card">{items[0].card.term}</div><span className="sticker">swapped?</span><div className="paper-card">{(items[1] ?? items[0]).card.term}</div></>}
        </div>
        <h1 className="game-title">{name}</h1>
        <p>{mode === 'swap'
          ? 'Some of these cards got mixed up. Spot the ones that don’t belong together, then fix them.'
          : 'Three questions to a room. Clear them all, and win back anything you miss at the checkpoint.'}</p>
      </div>
      <div className="paper-card game-setup">
        <Pick label="How do you want to answer?" value={format} options={answerFormats} onChange={setFormat}/>
        <button className="btn btn-accent btn-lg" onClick={() => setPlaying(true)}>{mode === 'quest' ? 'Open the first door' : 'Start spotting'}</button>
      </div>
    </div></div>
  </div>
}

function DeepStudy({set,items}: {set:StudySet;items:StudyItem[]}) {
  const [technique, setTechnique] = useState<DeepTechnique>(() => items.some(isTrouble) ? 'repair' : 'teach')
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
    <div className="study-body"><div className="study-center">
      <h1 className="h1 mb16">How do you want to <span className="hl">dig in?</span></h1>
      <fieldset className="practice-fieldset technique-grid mb24">
        <legend className="sr-only">Technique</legend>
        {DEEP_TECHNIQUES.map(option => <label key={option.key} className="technique" data-selected={technique === option.key}
          style={{['--c' as string]:option.color}}>
          <input type="radio" name="deep-technique" checked={technique === option.key}
            onChange={() => {setTechnique(option.key);setScope('all')}}/>
          <span className="technique-ic"><option.icon size={22}/></span>
          <strong>{option.name}</strong><span className="fs14">{option.sub}</span>
        </label>)}
      </fieldset>
      <div className="paper-card">
      <div className="grid3 g12">
        <SelectField label="Focus" value={scope} options={technique === 'repair' ? {...scopes,all:'All missed cards'} : scopes} onChange={setScope}/>
        <SelectField label="Round length" value={count} options={{'5':'Up to 5','10':'Up to 10','15':'Up to 15','25':'Up to 25'}} onChange={setCount}/>
        <SelectField label="Order" value={order} options={{priority:'Study priority',random:'Shuffle'}} onChange={setOrder}/>
      </div>
      <div className="row wrap-flex g12 mt16">
        <button className="btn btn-accent btn-lg" disabled={!canStart} onClick={() => {
          const ordered = order === 'random' ? shuffle(eligible) : eligible
          setSession(technique === 'dump' ? ordered.slice(0,Number(count)) : ordered)
        }}>Start Deep Study</button>
        <p className="hint">{canStart ? `${plural(eligible.length,'card')} to work with`
          : technique === 'contrast' ? 'Side by Side needs at least two cards.'
          : technique === 'repair' ? 'No missed cards here yet. Try another technique.' : 'No cards match that focus.'}</p>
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

  const shown = groups.filter(({set}) => set.title.toLowerCase().includes(search.trim().toLowerCase()))
  return <div className="wrap">
    <h1 className="h1 greet mb8">Shuffle some <span className="hl">decks</span></h1>
    <p className="body-lg mb24">Mixing subjects makes you work out which idea applies. Answers still count toward each card’s own deck.</p>
    {sets.length > 6 && <input className="input mb16" aria-label="Search decks" placeholder="Search decks…" value={search}
      onChange={e => setSearch(e.target.value)}/>}
    <fieldset className="practice-fieldset mix-decks mb32">
      <legend className="sr-only">Choose decks</legend>
      {shown.map(group => {
        const on = selected.includes(group.set.id)
        return <label className="pick-deck" key={group.set.id} data-on={on} data-empty={!group.items.length} style={{background:gradient(group.set.id)}}>
          <input type="checkbox" checked={on} disabled={!group.items.length && !on} onChange={e =>
            setSelected(e.target.checked ? [...selected,group.set.id] : selected.filter(id => id !== group.set.id))}/>
          <span className="cover-mark" aria-hidden="true">{initials(group.set.title)}</span>
          {on && <span className="sticker pick-tick" aria-hidden="true">in ✓</span>}
          <b>{group.set.title}</b>
          <span>{group.items.length ? plural(group.items.length,'card') : 'Nothing matches this focus'}</span>
        </label>
      })}
    </fieldset>
    {sets.length < 2 && <p className="hint mb24">You need two decks to mix. <button className="link-btn" onClick={() => navigate('/create')}>Make another one</button></p>}
    <div className="paper-card mix-tray">
      <div className="grid3 g12">
        <SelectField label="Focus" value={scope} options={scopes} onChange={setScope}/>
        <SelectField label="Deck order" value={order} options={{alternate:'Rotate between decks',random:'Shuffle together',deck:'One deck at a time'}} onChange={setOrder}/>
        <SelectField label="Round length" value={count} options={{'5':'Up to 5','10':'Up to 10','15':'Up to 15','25':'Up to 25','40':'Up to 40'}} onChange={setCount}/>
        <SelectField label="Answer format" value={format} options={answerFormats} onChange={setFormat}/>
        <SelectField label="Answer with" value={direction} options={{term:'Term from the definition',definition:'Definition from the term'}} onChange={setDirection}/>
      </div>
      <div className="row wrap-flex g12 mt16">
        <div className="mix-stack" aria-hidden="true">
          {active.slice(0,5).map(group => <i key={group.set.id} style={{background:gradient(group.set.id)}}>{initials(group.set.title)}</i>)}
        </div>
        <button className="btn btn-accent btn-lg" disabled={active.length < 2} onClick={start}>Start mixed review</button>
        <p className="hint">{active.length < 2 ? active.length ? 'Pick one more deck.' : 'Pick at least two decks.' : `${plural(Math.min(available,Number(count)),'question')} from ${plural(active.length,'deck')}`}</p>
        {initialId && <button className="btn btn-ghost" onClick={() => navigate(`/set/${initialId}`)}>Back to set</button>}
      </div>
    </div>
  </div>
}
