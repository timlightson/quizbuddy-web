import CardPicture from '../components/CardPicture'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../lib/store'
import type { Card } from '../lib/types'
import { createStudyDraw, gradeAnswer } from '../lib/srs'
import { plural } from '../lib/utils'
import { sfx } from '../lib/sound'
import { navigate, Empty } from '../components/ui'
import { StudyHead, Summary, useCardPool, useSessionLog } from '../components/study'
import { IGame } from '../components/Icons'

interface Rock { id: number; card: Card; x: number; y: number; speed: number }

/** Reading time for the definition plus typing time for the term. */
const fallMs = (c: Card) => Math.min(24_000, 7_000 + c.def.length * 70 + c.term.length * 220)

const TICK = 50          // ms per frame
const FLOOR = 92         // % of field height where a rock is lost
const LIVES = 3

export default function Meteor({ id }: { id: string }) {
  const set = useStore(s => s.sets.find(x => x.id === id))
  const settings = useStore(s => s.settings)
  const addScore = useStore(s => s.addScore)
  const scores = useStore(s => s.scores)
  const review = useStore(s => s.review)
  const record = useSessionLog()

  const [nonce, setNonce] = useState(0)
  const pool = useCardPool(set?.cards, nonce)

  const [rocks, setRocks] = useState<Rock[]>([])
  const [typed, setTyped] = useState('')
  const [lives, setLives] = useState(LIVES)
  const [score, setScore] = useState(0)
  const [level, setLevel] = useState(1)
  const [hits, setHits] = useState(0)
  const [missed, setMissed] = useState<Card[]>([])
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null)
  const [over, setOver] = useState(false)
  const [viewingPicture, setViewingPicture] = useState(false)
  const nextId = useRef(0)
  const [deck] = useState(createStudyDraw)
  const inputRef = useRef<HTMLInputElement>(null)

  const best = useMemo(() => {
    const mine = scores.filter(s => s.setId === id && s.game === 'meteor')
    return mine.length ? Math.max(...mine.map(s => s.value)) : null
  }, [scores, id])

  // Reset for a fresh run.
  useEffect(() => {
    if (pool.length < 2) return
    deck.reset()
    setRocks([]); setTyped(''); setLives(LIVES)
    setScore(0); setLevel(1); setHits(0); setOver(false); setMissed([]); setNote(null)
    nextId.current = 0
    inputRef.current?.focus()
  }, [deck, pool])

  // Fall. The updater is kept pure — React re-invokes updaters, so spawning
  // or scoring in here would double-count.
  useEffect(() => {
    if (over || pool.length < 2 || viewingPicture) return
    const speedUp = 1 + (level - 1) * 0.22
    const t = setInterval(() => {
      setRocks(prev => prev.map(r => ({ ...r, y: r.y + r.speed * speedUp })))
    }, TICK)
    return () => clearInterval(t)
  }, [over, level, pool, viewingPicture])

  // Spawn, keeping a couple of rocks in the air and more as levels climb.
  useEffect(() => {
    if (over || pool.length < 2 || viewingPicture) return
    const want = Math.min(pool.length, 4, 1 + Math.floor(level / 2))
    if (rocks.length >= want) return
    const t = setTimeout(() => {
      const active = new Set(rocks.map(r => r.card.id))
      const card = deck.draw(useStore.getState().sets.find(s => s.id === id)?.cards ?? [], active)
      if (!card) return
      const rock: Rock = {
        id: nextId.current++,
        card,
        x: Math.random() * 100,
        y: 14,
        speed: (FLOOR - 14) / (fallMs(card) / TICK) * (0.9 + Math.random() * 0.2),
      }
      setRocks(rs => (rs.length < want ? [...rs, rock] : rs))
    }, 500 + Math.random() * 800)
    return () => clearTimeout(t)
  }, [rocks.length, over, level, pool, viewingPicture]) // eslint-disable-line react-hooks/exhaustive-deps

  // Anything that reaches the floor costs a life.
  useEffect(() => {
    if (over) return
    const landed = rocks.filter(r => r.y >= FLOOR)
    if (!landed.length) return
    setRocks(rs => rs.filter(r => r.y < FLOOR))
    setLives(l => Math.max(0, l - landed.length))
    if (settings.soundEnabled) sfx.wrong()
    setNote({ text: `That one was “${landed[landed.length - 1].card.term}”`, bad: true })
    for (const r of landed) {
      setMissed(m => m.some(c => c.id === r.card.id) ? m : [...m, r.card])
      record(false)
      deck.afterReview(r.card, 'again')
      review(id, r.card.id, 'again')
    }
  }, [rocks]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (lives <= 0) setOver(true) }, [lives])

  useEffect(() => {
    if (over && hits > 0) addScore(id, 'meteor', score)
    if (over && settings.soundEnabled) sfx.lose()
  }, [over]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!set) {
    return <div className="wrap"><Empty icon={<IGame size={22} />} title="Set not found" body=""
      action={<button className="btn" onClick={() => navigate('/')}>Home</button>} /></div>
  }
  if (pool.length < 2) {
    return <div className="wrap"><Empty icon={<IGame size={22} />} title="Need more cards"
      body="Meteor needs at least two complete cards."
      action={<button className="btn" onClick={() => navigate(`/set/${set.id}/edit`)}>Add cards</button>} /></div>
  }

  const fire = () => {
    if (!typed.trim() || over) return
    // Lowest rock first — that's the one about to land.
    const ordered = [...rocks].sort((a, b) => b.y - a.y)
    const hit = ordered.find(r => gradeAnswer(typed, r.card.term, settings.grading) !== 'wrong')

    if (hit) {
      if (settings.soundEnabled) sfx.right()
      setRocks(rs => rs.filter(r => r.id !== hit.id))
      // Higher rocks are worth more — you caught it early.
      setScore(s => s + Math.max(10, Math.round((FLOOR - hit.y) * 1.4)))
      setHits(hits + 1)
      setNote({ text: `${hit.card.term} — got it` })
      if ((hits + 1) % 6 === 0) setLevel(level + 1)
      record(true)
      deck.afterReview(hit.card, 'good')
      review(set.id, hit.card.id, 'good')
      setTyped('')
    } else {
      if (settings.soundEnabled) sfx.tick()
      setNote({ text: `“${typed.trim()}” doesn't match anything falling`, bad: true })
      setTyped('')
    }
  }

  if (over) {
    return (
      <div className="study-shell">
        <StudyHead title={set.title} subtitle="Meteor" value={hits} max={hits || 1} setId={set.id} />
        <div className="study-body">
          <Summary
            sticker={score > 0 && score === best ? 'new best!' : undefined}
            missed={missed}
            title={score > 0 && score === best ? 'New high score' : 'Game over'}
            lines={[
              { label: 'Score', value: score, tone: 'var(--accent)' },
              { label: 'Destroyed', value: hits },
              { label: 'Level reached', value: level },
            ]}
            setId={set.id}
            onAgain={() => setNonce(n => n + 1)}
            againLabel="Play again"
          />
          {best !== null && <div className="hint ta-c mt16">Best for this set: {best}</div>}
        </div>
      </div>
    )
  }

  return (
    <div className="study-shell">
      <StudyHead
        title={set.title} subtitle="Meteor — type the term before it lands"
        value={hits} max={hits + rocks.length || 1} setId={set.id}
        onShuffle={deck.shuffle}
        right={
          <div className="row g12">
            <span className="row g4">
              {Array.from({ length: LIVES }, (_, n) => (
                <i key={n} className="life" data-lost={n >= lives} />
              ))}
            </span>
            <span className="badge badge-accent num">{score}</span>
          </div>
        }
      />
      <div className="study-body">
        <div style={{ maxWidth: 820, margin: '0 auto', width: '100%' }}>
          <div className="row-between mb12">
            <span className="hint">Level {level}</span>
            {best !== null && <span className="hint">Best {best}</span>}
          </div>

          <div className="meteor-field">
            {rocks.map(r => (
              <div key={r.id} className="meteor"
                   data-near={r.y > FLOOR - 22}
                   style={{ left: `${r.x}%`, top: `${r.y}%`, transform: `translate(-${r.x}%, -100%)` }}>
                {r.card.def}
                <CardPicture image={r.card.defImage} label="Definition image" className="meteor-picture" onEnlarge={setViewingPicture}/>
              </div>
            ))}
            <div className="meteor-floor" />
            {rocks.length === 0 && (
              <div className="hint" style={{
                position: 'absolute', inset: 0, display: 'grid', placeItems: 'center',
              }}>
                Incoming…
              </div>
            )}
          </div>

          <div className="meteor-note" data-bad={note?.bad} aria-live="polite">{note?.text}</div>
          <input
            ref={inputRef} className="input input-lg mt16" autoFocus
            placeholder="Which term is it? Type it and hit enter…"
            value={typed}
            onChange={e => setTyped(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') fire() }}
          />
          <div className="hint ta-c mt8">
            {plural(rocks.length, 'definition')} falling · catch them high for more points
          </div>
        </div>
      </div>
    </div>
  )
}
