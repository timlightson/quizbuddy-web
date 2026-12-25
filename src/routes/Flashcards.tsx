import CardPicture from '../components/CardPicture'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { hasCardSide } from '../lib/cardImages'
import { hasFullCardBack, hasSectionContent, sectionCards, sectionProgress, sectionValue } from '../lib/cardSections'
import type { Card, CardSection, StudySet } from '../lib/types'
import { useStore } from '../lib/store'
import { buildQueue, DAY, schedule, studyOrder, type Grade } from '../lib/srs'
import { speak } from '../lib/tts'
import { plural, untilTime } from '../lib/utils'
import { navigate, Empty, Chip } from '../components/ui'
import { StudyHead, Summary, useSessionLog, useCardPool, useStudyQueue } from '../components/study'
import { ICards, IStar, ISpeaker, IArrowL, IArrowR } from '../components/Icons'

const GRADES: { g: Grade; label: string; key: string; cls: string }[] = [
  { g: 'again', label: 'Again',  key: '1', cls: 'btn-danger' },
  { g: 'hard',  label: 'Hard',   key: '2', cls: '' },
  { g: 'good',  label: 'Good',   key: '3', cls: '' },
  { g: 'easy',  label: 'Easy',   key: '4', cls: '' },
]

export default function Flashcards({ id, anki = false }: { id: string; anki?: boolean }) {
  const set = useStore(s => s.sets.find(x => x.id === id))
  const [selected, setSelected] = useState<string[]>([])
  const [pickerOpen, setPickerOpen] = useState(false)
  if (!set) return <div className="wrap"><Empty icon={<ICards size={22} />} title="Set not found" body=""
    action={<button className="btn" onClick={() => navigate('/')}>Home</button>} /></div>
  const sections = (set.sections ?? []).filter(section => selected.includes(section.id))
  return <FlashcardsRound key={JSON.stringify(sections.map(section => section.id))} set={set} anki={anki} sections={sections}
    picker={<SectionPicker set={set} selected={sections} onSelect={setSelected}
      open={pickerOpen} onToggle={() => setPickerOpen(value => !value)}/>}/>
}

function SectionPicker({set, selected, onSelect, open, onToggle}: {
  set: StudySet; selected: CardSection[]; onSelect: (ids: string[]) => void; open: boolean; onToggle: () => void
}) {
  if (!set.sections?.length) return null
  const ids = selected.map(section => section.id)
  const title = selected.length === 0 ? 'Full card' : selected.length === 1 ? selected[0].name || 'Untitled section' : `${selected.length} sections`
  return <div className="study-center study-section-options">
    <div className="card study-section-picker">
      <button type="button" className="btn btn-ghost btn-sm" aria-expanded={open} onClick={onToggle}>
        Study content <strong>{title}</strong>
      </button>
      {open && <div className="col g8 mt12">
        <button className={`btn ${selected.length === 0 ? 'btn-primary' : ''}`} onClick={() => onSelect([])}>Full card</button>
        <fieldset className="practice-fieldset">
          <legend className="hint mb4">Choose one or more sections</legend>
          {set.sections.map(section => {
            const name = section.name.trim() || 'Untitled section'
            const available = set.cards.filter(card => card.term.trim() && hasSectionContent(card, section))
            const reviewed = available.filter(card => (card.sectionProgress?.[section.id]?.seen ?? 0) > 0).length
            return <label key={section.id} className="practice-check">
              <input type="checkbox" checked={ids.includes(section.id)} onChange={event =>
                onSelect(event.target.checked ? [...ids, section.id] : ids.filter(id => id !== section.id))}/>
              <span>{name} <span className="hint">· {reviewed} of {available.length} reviewed</span></span>
            </label>
          })}
        </fieldset>
      </div>}
    </div>
  </div>
}

function FullCardSections({card, sections}: {card: Card; sections: CardSection[]}) {
  const filled = sections.filter(section => hasSectionContent(card, section))
  if (!filled.length) return null
  return <dl className="flashcard-sections">
    {filled.map(section => <div key={section.id}>
      <dt>{section.name.trim() || 'Untitled section'}</dt>
      <dd className="card-side-text">{section.type === 'text' ? sectionValue(card,section)
        : <CardPicture image={sectionValue(card,section)} label={section.name.trim() || 'Section image'}/>}</dd>
    </div>)}
  </dl>
}

type ReviewCard = Card & { originalId?: string; section?: CardSection }

function FlashcardsRound({set, anki, sections, picker}: {
  set: StudySet; anki: boolean; sections: CardSection[]; picker: ReactNode
}) {
  const sectionMode = sections.length > 0
  const subtitle = anki ? 'Anki Study' : 'Flashcards'
  const settings = useStore(s => s.settings)
  const { newPerSession } = settings
  const review = useStore(s => s.review)
  const toggleStar = useStore(s => s.toggleStar)
  const record = useSessionLog()

  const [scope, setScope] = useState<'due' | 'all' | 'starred'>(sectionMode && !anki ? 'all' : 'due')
  const [flipped, setFlipped] = useState(false)
  const [i, setI] = useState(0)
  const [graded, setGraded] = useState(0)
  const [nonce, setNonce] = useState(0)
  const [flipFirst, setFlipFirst] = useState(!sectionMode && settings.askWith === 'def')
  const retried = useRef(new Set<string>())

  const sourceCards: ReviewCard[] = sectionMode ? sectionCards(set.cards, sections) : set.cards
  const pool = useCardPool(sourceCards, nonce, card => sectionMode ||
    (hasCardSide(card, 'term') && hasFullCardBack(card, set.sections)))

  const initial = useMemo(() => {
    if (scope === 'starred') return studyOrder(pool.filter(c => c.starred))
    if (scope === 'all') return studyOrder(pool)
    const due = buildQueue(pool, { newPerSession }, Date.now(), anki)
    return due.length || anki ? due : studyOrder(pool)
  }, [pool, scope, newPerSession, anki])
  const { cards: queue, edit, shuffleFrom } = useStudyQueue(initial)

  const card = queue[i]
  const liveCard = set.cards.find(item => item.id === (card?.originalId ?? card?.id))
  const progress = liveCard && (card?.section ? sectionProgress(liveCard, card.section) : liveCard)

  const go = (delta: number) => {
    setFlipped(false)
    setI(value => Math.min(queue.length, Math.max(0, value + delta)))
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"]')) return
      if (e.repeat || (e.target instanceof HTMLElement && e.target.matches('input, textarea, select'))) return
      if (e.key === ' ' && e.target instanceof HTMLButtonElement) return
      if (e.key === ' ') { e.preventDefault(); setFlipped(f => !f); return }
      if (e.key === 'ArrowLeft') { go(-1); return }
      if (e.key === 'ArrowRight') { go(1); return }
      if (!flipped || !card) return
      const g = GRADES.find(x => x.key === e.key)
      if (g) { e.preventDefault(); grade(g.g) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const grade = (g: Grade) => {
    if (!liveCard || !progress) return
    const now = Date.now()
    const nextDue = anki ? schedule(progress, g, now, true).due : null
    review(set.id, liveCard.id, g, anki, card.section?.id)
    record(g !== 'again')
    if (nextDue && nextDue - now < DAY && queue.length - i > 2 && !retried.current.has(card.id)) {
      retried.current.add(card.id)
      edit(cards => [...cards.slice(0, i + 3), card, ...cards.slice(i + 3)])
    }
    setGraded(n => n + 1)
    go(1)
  }

  const restart = (nextScope = scope) => {
    retried.current.clear()
    setScope(nextScope); setI(0); setFlipped(false); setGraded(0); setNonce(n => n + 1)
  }

  if (queue.length === 0) {
    if (anki && pool.length && scope === 'due') {
      return (
        <div className="study-shell">
          <StudyHead title={set.title} subtitle={subtitle} value={0} max={0} setId={set.id} />
          <div className="study-body">
            {picker}
            <Empty icon={<ICards size={22} />} title="No cards due right now"
                   body="Review all cards now if you want extra practice."
                   action={<button className="btn" onClick={() => restart('all')}>Practice ahead</button>} />
          </div>
        </div>
      )
    }
    return (
      <div className="wrap">
        {picker}
        <Empty icon={<ICards size={22} />} title="No cards to show"
               body={scope === 'starred' ? 'Star some cards first.' : sectionMode
                 ? 'Add content to the selected sections on cards that have a term, or choose different sections.'
                 : 'This set needs a term and a definition, picture, or section on the back.'}
               action={<button className="btn" onClick={() => scope === 'starred'
                 ? restart('all') : navigate(`/set/${set.id}`)}>{scope === 'starred' ? 'Show all cards' : 'Back to set'}</button>} />
      </div>
    )
  }

  if (i >= queue.length) {
    return (
      <div className="study-shell">
        <StudyHead title={set.title} subtitle={subtitle} value={queue.length} max={queue.length} setId={set.id} />
        <div className="study-body">
          {picker}
          <Summary
            title="Deck finished"
            sticker="deck done ✓"
            lines={[
              { label: 'Cards seen', value: queue.length },
              { label: 'Graded', value: graded },
              { label: 'Scope', value: scope === 'due' ? 'Due' : scope === 'all' ? 'All' : 'Starred' },
            ]}
            setId={set.id}
            onAgain={() => restart()}
            againLabel={anki && scope === 'due' ? 'Check for due cards' : undefined}
          />
        </div>
      </div>
    )
  }

  const imageSection = card.section?.type === 'image'
  const backFirst = imageSection ? !flipFirst : flipFirst
  const front = backFirst ? card.def : card.term
  const back = backFirst ? card.term : card.def
  const frontImage = backFirst ? card.defImage : card.termImage
  const backImage = backFirst ? card.termImage : card.defImage
  const frontLang = backFirst ? set.defLang : set.termLang
  const backLang = backFirst ? set.termLang : set.defLang
  const sectionName = card.section?.name.trim() || 'Untitled section'
  const definitionLabel = card.section ? sectionName : 'Definition'
  const frontLabel = backFirst ? definitionLabel : 'Term'
  const backLabel = backFirst ? 'Term' : definitionLabel
  const directionLabel = sections.length > 1 ? (flipFirst ? 'Flipped prompts' : 'Default prompts')
    : backFirst ? (sectionMode ? 'Section first' : 'Definition first') : 'Term first'
  const fullSections = card.section ? [] : set.sections ?? []

  return (
    <div className="study-shell">
      <StudyHead
        title={set.title} subtitle={subtitle}
        value={i} max={queue.length} setId={set.id}
        onShuffle={() => shuffleFrom(i === 0 && !flipped ? 0 : i + 1)}
      />

      <div className="study-body">
        {picker}
        <div className="study-center">
          <div className="row g6 mb16 wrap-flex" style={{ justifyContent: 'center' }}>
            <Chip on={scope === 'due'} onClick={() => { if (scope !== 'due') restart('due') }}>
              {anki ? 'Due + new' : 'Due first'}
            </Chip>
            <Chip on={scope === 'all'} onClick={() => { if (scope !== 'all') restart('all') }}>
              {anki ? 'Practice ahead' : 'All cards'}
            </Chip>
            <Chip on={scope === 'starred'} onClick={() => { if (scope !== 'starred') restart('starred') }}>Starred</Chip>
            <Chip on={flipFirst} onClick={() => {setFlipFirst(v => !v);setFlipped(false)}}>
              {directionLabel}
            </Chip>
          </div>

          {card.section && <div className="ta-c mb8">
            <strong>{sectionName}</strong>
            <span className="hint"> · {imageSection && !flipFirst ? 'Identify the term' : 'Recall the answer'}</span>
          </div>}
          <div className="flip-scene">
            <div className="flip-card" data-flipped={flipped} onClick={() => setFlipped(f => !f)}>
              <div className="flip-face" aria-hidden={flipped}>
                <span className="eyebrow flip-corner">{frontLabel}</span>
                {!flipped && <div className="flip-tools" onClick={e => e.stopPropagation()}>
                  {settings.ttsEnabled && front.trim() && (
                    <button className="btn btn-ghost btn-icon btn-sm" aria-label="Speak"
                            onClick={() => speak(front, frontLang, settings.ttsRate)}>
                      <ISpeaker size={15} />
                    </button>
                  )}
                  <button className="btn btn-ghost btn-icon btn-sm" aria-label="Star"
                          style={{ color: liveCard?.starred ? 'var(--amber)' : undefined }}
                          onClick={() => liveCard && toggleStar(set.id, liveCard.id)}>
                    <IStar size={15} filled={liveCard?.starred} />
                  </button>
                </div>}
                {!flipped && <>
                  {front && <div className={front.length > 90 ? 'flip-text flip-text-sm' : 'flip-text'}>{front}</div>}
                  <CardPicture image={frontImage} label={`${frontLabel} image`} className="flip-picture"/>
                  {backFirst && <FullCardSections card={card} sections={fullSections}/>}
                </>}
                <div className="hint flip-instruction">Click or press space to flip</div>
              </div>

              <div className="flip-face flip-back" aria-hidden={!flipped}>
                <span className="eyebrow flip-corner">{backLabel}</span>
                {flipped && <div className="flip-tools" onClick={e => e.stopPropagation()}>
                  {settings.ttsEnabled && back.trim() && (
                    <button className="btn btn-ghost btn-icon btn-sm" aria-label="Speak"
                            onClick={() => speak(back, backLang, settings.ttsRate)}>
                      <ISpeaker size={15} />
                    </button>
                  )}
                </div>}
                {flipped && <>
                  {back && <div className={back.length > 90 ? 'flip-text flip-text-sm' : 'flip-text'}>{back}</div>}
                  <CardPicture image={backImage} label={`${backLabel} image`} className="flip-picture"/>
                  {!backFirst && <FullCardSections card={card} sections={fullSections}/>}
                  {card.hint && <div className="hint mt16">Hint: {card.hint}</div>}
                </>}
              </div>
            </div>
          </div>

          {flipped ? (
            <div className="mt24 fade-in">
              <div className="eyebrow ta-c mb8">How well did you know it?</div>
              <div className="grid4 g8">
                {GRADES.map(g => (
                  <button key={g.g} className={`btn btn-lg ${g.cls}`} onClick={() => grade(g.g)}
                          style={anki ? { flexDirection: 'column', gap: 2 } : undefined}>
                    <span>{g.label} <span className="mono dim">{g.key}</span></span>
                    {anki && progress && (
                      <small className="muted">{untilTime(schedule(progress, g.g, Date.now(), true).due ?? null)}</small>
                    )}
                  </button>
                ))}
              </div>
              <div className="hint ta-c mt8">
                {anki
                  ? 'Short reviews can come back in this round. Easy clears extra practice from earlier misses.'
                  : '"Again" prioritizes this card for future practice.'}
              </div>
            </div>
          ) : (
            <div className="row g8 mt24" style={{ justifyContent: 'center' }}>
              <button className="btn" disabled={i === 0} onClick={() => go(-1)}>
                <IArrowL size={15} /> Back
              </button>
              <button className="btn btn-primary btn-lg" onClick={() => setFlipped(true)}>
                Show answer
              </button>
              <button className="btn" onClick={() => go(1)}>
                Skip <IArrowR size={15} />
              </button>
            </div>
          )}

          <div className="hint ta-c mt16">
            {plural(queue.length - i, 'card')} left
          </div>
        </div>
      </div>
    </div>
  )
}
