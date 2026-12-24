import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Card } from '../lib/types'
import { shuffle } from '../lib/utils'
import { navigate, Bar } from './ui'
import { IShuffle, IX } from './Icons'
import { useStore } from '../lib/store'

export function StudyHead({
  title, subtitle, value, max, setId, right, onShuffle, onExit,
}: {
  title: string; subtitle?: string; value: number; max: number
  setId: string; right?: ReactNode; onShuffle?: () => void; onExit?: () => void
}) {
  return (
    <div className="study-head">
      <button className="btn btn-ghost btn-icon" aria-label="Exit"
              onClick={onExit ?? (() => navigate(`/set/${setId}`))}>
        <IX size={17} />
      </button>
      <div style={{ minWidth: 0 }}>
        <div className="h3 trunc">{title}</div>
        {subtitle && <div className="hint">{subtitle}</div>}
      </div>
      <div className="grow" style={{ maxWidth: 340, margin: '0 auto' }}>
        <Bar value={value} max={max} />
      </div>
      <span className="mono muted nowrap num">{value} / {max}</span>
      {onShuffle && (
        <button className="btn btn-ghost btn-icon" title="Shuffle" aria-label="Shuffle"
                onClick={onShuffle}><IShuffle size={16} /></button>
      )}
      {right}
    </div>
  )
}

/** Keep the active question and its feedback stable when shuffling the rest. */
export function useStudyQueue<T extends Card>(initial: T[]) {
  const [edited, setEdited] = useState<{ initial: T[]; cards: T[] }>()
  const cards = edited?.initial === initial ? edited.cards : initial

  const edit = (change: (queue: T[]) => T[]) =>
    setEdited(state => ({ initial, cards: change(state?.initial === initial ? state.cards : initial) }))

  const shuffleFrom = (index: number) =>
    edit(queue => [...queue.slice(0, index), ...shuffle(queue.slice(index))])

  return { cards, edit, shuffleFrom }
}

/**
 * Times a study session and writes it to the day log on unmount, so a session
 * counts toward the streak even if the user navigates away mid-round.
 */
export function useSessionLog() {
  const logStudy = useStore(s => s.logStudy)
  const start = useRef(Date.now())
  const tally = useRef({ reviews: 0, correct: 0 })

  const record = (correct: boolean) => {
    tally.current.reviews += 1
    if (correct) tally.current.correct += 1
  }

  useEffect(() => {
    const t = tally.current
    const began = start.current
    return () => {
      if (t.reviews > 0) logStudy(Date.now() - began, t.reviews, t.correct)
    }
  }, [logStudy])

  return record
}

/** 1–4 answer the matching choice, as the badges on the buttons promise. */
export function useChoiceKeys(options: string[], pick: (option: string) => void, enabled: boolean) {
  const latest = useRef({ options, pick, enabled })
  latest.current = { options, pick, enabled }
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const { options, pick, enabled } = latest.current
      const el = e.target as HTMLElement
      if (!enabled || e.repeat || e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(el.tagName)) return
      const option = options[Number(e.key) - 1]
      if (option !== undefined) { e.preventDefault(); pick(option) }
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [])
}

export const drillPath = (setId: string, cards: Card[]) =>
  `/study/learn/${setId}?only=${cards.map(c => c.id).join(',')}`

const CONFETTI = ['#7c6cf0', '#2fe0b0', '#ffb020', '#ff6b6b', '#4aa8ff', '#f472b6']

export function Confetti() {
  return (
    <div className="confetti" aria-hidden="true">
      {Array.from({ length: 36 }, (_, i) => (
        <i key={i} style={{
          left: `${(i * 29) % 100}%`, background: CONFETTI[i % CONFETTI.length],
          animationDelay: `${(i % 9) * 70}ms`, rotate: `${(i * 47) % 360}deg`,
        }} />
      ))}
    </div>
  )
}

export const gradeSticker = (percent: number) =>
  percent === 100 ? 'flawless ★' : percent >= 80 ? 'nailed it' : percent >= 50 ? 'getting there' : 'run it back'

/** The end of a round: a marked paper, with what you missed ready to redo. */
export function Summary({
  title, lines, setId, onAgain, againLabel = 'Go again', percent, sticker, missed = [], onDrill,
}: {
  percent?: number
  sticker?: string
  missed?: Card[]
  onDrill?: () => void
  title: string
  lines: { label: string; value: ReactNode; tone?: string }[]
  setId: string
  onAgain?: () => void
  againLabel?: string
}) {
  return (
    <div className="study-center rise-in" style={{ paddingTop: 28 }}>
      {(sticker || (percent ?? 0) >= 80) && <Confetti />}
      <div className="sheet ta-c">
        {(sticker || percent !== undefined) &&
          <span className="sticker sheet-sticker">{sticker ?? gradeSticker(percent!)}</span>}
        <div className="h1 mb16">{title}</div>
        {percent !== undefined && <div className="red-pen">{percent}%</div>}
        <div className="grid3 g12 mb32">
          {lines.map(l => (
            <div key={l.label}>
              <div className="stat-v" style={l.tone ? { color: l.tone } : undefined}>{l.value}</div>
              <div className="stat-l">{l.label}</div>
            </div>
          ))}
        </div>
        <div className="row g8 wrap-flex" style={{ justifyContent: 'center' }}>
          <button className="btn btn-lg" onClick={() => navigate(`/set/${setId}`)}>Back to set</button>
          {onAgain && <button className={missed.length ? 'btn btn-lg' : 'btn btn-accent btn-lg'} onClick={onAgain}>{againLabel}</button>}
          {missed.length > 0 && (
            <button className="btn btn-accent btn-lg" onClick={onDrill ?? (() => navigate(drillPath(setId, missed)))}>
              Drill {missed.length === 1 ? 'the one' : `the ${missed.length}`} you missed
            </button>
          )}
        </div>
      </div>
      {missed.length > 0 && (
        <section className="got-away">
          <h2 className="h2 mb16">Cards that got away</h2>
          <div className="got-away-grid">
            {missed.map(c => (
              <div key={c.id} className="paper-card">
                <div className="fw6 card-side-text">{c.term}</div>
                <div className="fs14 card-side-text">{c.def}</div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

/**
 * Freeze the set's usable cards for the duration of one session.
 *
 * Every study mode writes scheduling data back to the store on each answer,
 * which changes `set.cards`. Anything derived straight from that would be
 * rebuilt mid-round — reshuffling choices under the user's cursor, desyncing
 * positional queues, and (in the games) resetting the score. Snapshotting once
 * per round keeps a session stable; bump `nonce` to deal a fresh one.
 */
export function useCardPool<T extends Card>(cards: T[] | undefined, nonce: number,
  include: (card: T) => boolean = card => Boolean(card.term.trim() && card.def.trim()),
): T[] {
  const snap = useRef<T[]>([])
  const key = useRef(-1)
  const usable = (cards ?? []).filter(include)

  // Re-snapshot on a new round, or once the store finishes rehydrating.
  if (key.current !== nonce || (snap.current.length === 0 && usable.length > 0)) {
    key.current = nonce
    snap.current = usable
  }
  return snap.current
}
