import CardPicture from '../components/CardPicture'
import { useEffect, useMemo, useRef, useState } from 'react'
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
  const subtitle = anki ? 'Anki Study' : 'Flashcards'
  const settings = useStore(s => s.settings)
  const review = useStore(s => s.review)
  const toggleStar = useStore(s => s.toggleStar)
  const record = useSessionLog()

  const [scope, setScope] = useState<'due' | 'all' | 'starred'>('due')
  const [flipped, setFlipped] = useState(false)
  const [i, setI] = useState(0)
  const [graded, setGraded] = useState(0)
  const [nonce, setNonce] = useState(0)
  const [flipFirst, setFlipFirst] = useState(settings.askWith === 'def')
  const retried = useRef(new Set<string>())

  const pool = useCardPool(set?.cards, nonce, true)

  const initial = useMemo(() => {
    if (scope === 'starred') return studyOrder(pool.filter(c => c.starred))
    if (scope === 'all') return studyOrder(pool)
    const due = buildQueue(pool, settings, Date.now(), anki)
    return due.length || anki ? due : studyOrder(pool)
  }, [pool, scope, settings, anki])
  const { cards: queue, edit, shuffleFrom } = useStudyQueue(initial)

  const card = queue[i]
  const liveCard = set?.cards.find(c => c.id === card?.id)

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
      if (!flipped || !card || !set) return
      const g = GRADES.find(x => x.key === e.key)
      if (g) { e.preventDefault(); grade(g.g) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (!set) {
    return <div className="wrap"><Empty icon={<ICards size={22} />} title="Set not found" body=""
      action={<button className="btn" onClick={() => navigate('/')}>Home</button>} /></div>
  }

  const grade = (g: Grade) => {
    if (!liveCard) return
    const now = Date.now()
    const nextDue = anki ? schedule(liveCard, g, now, true).due : null
    review(set.id, liveCard.id, g, anki)
    record(g !== 'again')
    if (nextDue && nextDue - now < DAY && queue.length - i > 2 && !retried.current.has(liveCard.id)) {
      retried.current.add(liveCard.id)
      edit(cards => [...cards.slice(0, i + 3), liveCard, ...cards.slice(i + 3)])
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
            <Empty icon={<ICards size={22} />} title="No cards due right now"
                   body="Review all cards now if you want extra practice."
                   action={<button className="btn" onClick={() => restart('all')}>Practice ahead</button>} />
          </div>
        </div>
      )
    }
    return (
      <div className="wrap">
        <Empty icon={<ICards size={22} />} title="No cards to show"
               body={scope === 'starred' ? 'Star some cards first.' : 'This set needs complete cards.'}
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
          <Summary
            title="Deck finished"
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

  const front = flipFirst ? card.def : card.term
  const back = flipFirst ? card.term : card.def
  const frontImage = flipFirst ? card.defImage : card.termImage
  const backImage = flipFirst ? card.termImage : card.defImage
  const frontLang = flipFirst ? set.defLang : set.termLang
  const backLang = flipFirst ? set.termLang : set.defLang

  return (
    <div className="study-shell">
      <StudyHead
        title={set.title} subtitle={subtitle}
        value={i} max={queue.length} setId={set.id}
        onShuffle={() => shuffleFrom(i === 0 && !flipped ? 0 : i + 1)}
      />

      <div className="study-body">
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
              {flipFirst ? 'Definition first' : 'Term first'}
            </Chip>
          </div>

          <div className="flip-scene">
            <div className="flip-card" data-flipped={flipped} onClick={() => setFlipped(f => !f)}>
              <div className="flip-face" aria-hidden={flipped}>
                <span className="eyebrow flip-corner">{flipFirst ? 'Definition' : 'Term'}</span>
                {!flipped && <div className="flip-tools" onClick={e => e.stopPropagation()}>
                  {settings.ttsEnabled && front.trim() && (
                    <button className="btn btn-ghost btn-icon btn-sm" aria-label="Speak"
                            onClick={() => speak(front, frontLang, settings.ttsRate)}>
                      <ISpeaker size={15} />
                    </button>
                  )}
                  <button className="btn btn-ghost btn-icon btn-sm" aria-label="Star"
                          style={{ color: liveCard?.starred ? 'var(--amber)' : undefined }}
                          onClick={() => toggleStar(set.id, card.id)}>
                    <IStar size={15} filled={liveCard?.starred} />
                  </button>
                </div>}
                {!flipped && <>
                  {front && <div className={front.length > 90 ? 'flip-text flip-text-sm' : 'flip-text'}>{front}</div>}
                  <CardPicture image={frontImage} label={flipFirst ? 'Definition image' : 'Term image'} className="flip-picture"/>
                </>}
                <div className="hint flip-instruction">Click or press space to flip</div>
              </div>

              <div className="flip-face flip-back" aria-hidden={!flipped}>
                <span className="eyebrow flip-corner">{flipFirst ? 'Term' : 'Definition'}</span>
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
                  <CardPicture image={backImage} label={flipFirst ? 'Term image' : 'Definition image'} className="flip-picture"/>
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
                    {anki && liveCard && (
                      <small className="muted">{untilTime(schedule(liveCard, g.g, Date.now(), true).due ?? null)}</small>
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
