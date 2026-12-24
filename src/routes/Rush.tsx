import { validCardImage } from '../lib/cardImages'
import CardPicture from '../components/CardPicture'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../lib/store'
import type { Card } from '../lib/types'
import { cardSides, choiceOptions } from '../lib/practice'
import { sfx } from '../lib/sound'
import { navigate, Empty } from '../components/ui'
import { StudyHead, Summary, useChoiceKeys, useCardPool, useSessionLog } from '../components/study'
import { IGame, IBolt } from '../components/Icons'
import { createStudyDraw, normalize } from '../lib/srs'

const ROUND_MS = 60_000
const PER_Q_MS = 8_000

interface Q { card: Card; options: string[]; prompt: string; answer: string }

export default function Rush({ id }: { id: string }) {
  const set = useStore(s => s.sets.find(x => x.id === id))
  const settings = useStore(s => s.settings)
  const addScore = useStore(s => s.addScore)
  const scores = useStore(s => s.scores)
  const review = useStore(s => s.review)
  const record = useSessionLog()

  const [reverse, setReverse] = useState(false)
  const [running, setRunning] = useState(false)
  const [nonce, setNonce] = useState(0)
  const pool = useCardPool(set?.cards, nonce)

  const [q, setQ] = useState<Q | null>(null)
  const hasQuestion = q !== null
  const [picked, setPicked] = useState<string | null>(null)
  const [viewingPicture, setViewingPicture] = useState(false)
  const answerImage = reverse ? q?.card.termImage : q?.card.defImage
  const reviewingPicture = picked !== null && validCardImage(answerImage)
  const [score, setScore] = useState(0)
  const [streak, setStreak] = useState(0)
  const [bestStreak, setBestStreak] = useState(0)
  const [asked, setAsked] = useState(0)
  const [right, setRight] = useState(0)
  const [left, setLeft] = useState(ROUND_MS)
  const [qLeft, setQLeft] = useState(PER_Q_MS)
  const [over, setOver] = useState(false)
  const [missed, setMissed] = useState<Card[]>([])
  const [deck] = useState(createStudyDraw)
  const settled = useRef(false)

  const best = useMemo(() => {
    const mine = scores.filter(s => s.setId === id && s.game === 'rush')
    return mine.length ? Math.max(...mine.map(s => s.value)) : null
  }, [scores, id])

  const unavailable = useMemo(() => {
    const sides = pool.map(card => {
      const {prompt, answer} = cardSides(card, reverse)
      return {id:card.id, prompt:normalize(prompt) || prompt.trim(), answer:normalize(answer) || answer.trim()}
    })
    return new Set(sides.filter(card => !sides.some(other =>
      other.prompt !== card.prompt && other.answer !== card.answer)).map(card => card.id))
  }, [pool,reverse])

  const nextQ = () => {
    const latest = new Map(useStore.getState().sets.find(s => s.id === id)?.cards.map(card => [card.id,card]))
    const card = deck.draw(pool.map(card => ({...card, ...latest.get(card.id), term:card.term, def:card.def})), unavailable)
    if (!card) return
    settled.current = false
    setQ({card, ...cardSides(card, reverse), options:choiceOptions(card,pool,reverse)})
    setPicked(null)
    setQLeft(PER_Q_MS)
  }

  useEffect(() => {
    if (!running || pool.length < 4 || unavailable.size === pool.length) return
    deck.reset()
    setScore(0); setStreak(0); setBestStreak(0); setAsked(0); setRight(0); setMissed([])
    setLeft(ROUND_MS); setOver(false)
    nextQ()
  }, [pool, running]) // eslint-disable-line react-hooks/exhaustive-deps

  // Round clock. Updaters stay pure — React re-invokes them, so a setState
  // or store write in here would fire more than once per tick.
  useEffect(() => {
    if (over || !hasQuestion || viewingPicture || reviewingPicture) return
    const t = setInterval(() => setLeft(v => Math.max(0, v - 100)), 100)
    return () => clearInterval(t)
  }, [over, hasQuestion, viewingPicture, reviewingPicture])

  useEffect(() => { if (left <= 0) setOver(true) }, [left])

  // Per-question clock.
  useEffect(() => {
    if (over || !q || picked !== null || viewingPicture) return
    const t = setInterval(() => setQLeft(v => Math.max(0, v - 100)), 100)
    return () => clearInterval(t)
  }, [over, q, picked, viewingPicture])

  // Running out of time counts as a miss.
  useEffect(() => {
    if (qLeft <= 0 && q && picked === null && !over) answer(null)
  }, [qLeft, q, picked, over]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (over || picked === null || reviewingPicture || viewingPicture) return
    const timer = setTimeout(nextQ, picked === q?.answer ? 380 : 900)
    return () => clearTimeout(timer)
  }, [over, picked, q, reviewingPicture, viewingPicture]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (over && asked > 0) {
      addScore(id, 'rush', score)
      if (settings.soundEnabled) sfx.lose()
    }
  }, [over]) // eslint-disable-line react-hooks/exhaustive-deps

  useChoiceKeys(q?.options ?? [], opt => answer(opt), running && !over && picked === null && !viewingPicture)

  if (!set) {
    return <div className="wrap"><Empty icon={<IGame size={22} />} title="Set not found" body=""
      action={<button className="btn" onClick={() => navigate('/')}>Home</button>} /></div>
  }
  if (pool.length < 4) {
    return <div className="wrap"><Empty icon={<IGame size={22} />} title="Need more cards"
      body="Quiz Rush needs at least four complete cards to build wrong answers."
      action={<button className="btn" onClick={() => navigate(`/set/${set.id}/edit`)}>Add cards</button>} /></div>
  }

  if (!running || unavailable.size === pool.length) {
    return <div className="study-shell">
      <StudyHead title={set.title} subtitle="Quiz Rush" value={0} max={1} setId={set.id}/>
      <div className="study-body"><div className="study-center"><div className="card card-pad">
        <h1 className="h2 mb12">Quiz Rush</h1>
        <label className="label" htmlFor="rush-direction">Answer with</label>
        <select id="rush-direction" className="select mb12" value={reverse ? 'term' : 'definition'}
          onChange={e => setReverse(e.target.value === 'term')}>
          <option value="definition">Definition from the term</option>
          <option value="term">Term from the definition</option>
        </select>
        {unavailable.size === pool.length && <p className="hint mb12">This direction needs distinct prompts and answers to build choices.</p>}
        <button className="btn btn-accent" disabled={unavailable.size === pool.length} onClick={() => setRunning(true)}>Start timer</button>
      </div></div></div>
    </div>
  }

  const answer = (opt: string | null) => {
    if (!q || settled.current || over) return
    settled.current = true
    setPicked(opt ?? '')
    setAsked(n => n + 1)
    const ok = opt === q.answer
    const grade = ok ? 'good' : 'again'
    record(ok)
    deck.afterReview(q.card, grade)
    review(set.id, q.card.id, grade)

    if (ok) {
      const bonus = Math.round((qLeft / PER_Q_MS) * 50)   // faster is worth more
      const chain = Math.min(5, 1 + Math.floor(streak / 3)) // streak multiplier, capped
      setScore(s => s + (50 + bonus) * chain)
      setRight(n => n + 1)
      setStreak(streak + 1)
      setBestStreak(b => Math.max(b, streak + 1))
      if (settings.soundEnabled) sfx.right()
    } else {
      setStreak(0)
      setMissed(m => m.some(c => c.id === q.card.id) ? m : [...m, q.card])
      if (settings.soundEnabled) sfx.wrong()
    }
  }

  if (over) {
    return (
      <div className="study-shell">
        <StudyHead title={set.title} subtitle="Quiz Rush" value={asked} max={asked || 1} setId={set.id} />
        <div className="study-body">
          <Summary
            sticker={score > 0 && score === best ? 'new best!' : undefined}
            missed={missed}
            title={score > 0 && score === best ? 'New high score' : "Time's up"}
            lines={[
              { label: 'Score', value: score, tone: 'var(--accent)' },
              { label: 'Correct', value: `${right} / ${asked}` },
              { label: 'Best streak', value: bestStreak, tone: bestStreak >= 5 ? 'var(--amber)' : undefined },
            ]}
            setId={set.id}
            onAgain={() => setNonce(n => n + 1)}
            againLabel="Play again"
          />
          <div className="row g8 mt16" style={{justifyContent:'center'}}>
            <button className="btn" onClick={() => {setQ(null);setRunning(false)}}>Change answer direction</button>
          </div>
          {best !== null && <div className="hint ta-c mt16">Best for this set: {best}</div>}
        </div>
      </div>
    )
  }

  const secs = Math.ceil(left / 1000)

  return (
    <div className="study-shell">
      <StudyHead
        title={set.title} subtitle="Quiz Rush"
        value={asked} max={asked + 1} setId={set.id}
        onShuffle={deck.shuffle}
        right={
          <div className="row g8">
            {streak >= 3 && (
              <span className="badge badge-amber row g4">
                <IBolt size={11} /> {streak}× streak
              </span>
            )}
            <span className="badge badge-accent num">{score}</span>
            <span className={secs <= 10 ? 'badge badge-red num' : 'badge num'}>{secs}s</span>
          </div>
        }
      />
      <div className="study-body">
        <div className="study-center">
          <div className="bar mb24">
            <i style={{
              width: `${(qLeft / PER_Q_MS) * 100}%`,
              background: qLeft < 2500 ? 'var(--red)' : 'var(--accent)',
              transition: 'width .1s linear',
            }} />
          </div>

          {q && (
            <>
              <div className="eyebrow mb8">{reverse ? 'Pick the term' : 'Pick the definition'}</div>
              <div className="paper-card prompt-card mb24 ta-c">
                <div className="display card-side-text" style={{ fontSize: 'clamp(24px, 3.4vw, 34px)' }}>
                  {q.prompt}
                </div>
                <CardPicture onEnlarge={setViewingPicture} image={reverse ? q.card.defImage : q.card.termImage} label={reverse ? 'Definition image' : 'Term image'}/>
              </div>

              <div className="col g8">
                {q.options.map((opt, n) => {
                  let state: string | undefined
                  if (picked !== null) {
                    if (opt === q.answer) state = 'correct'
                    else if (opt === picked) state = 'wrong'
                    else state = 'muted'
                  }
                  return (
                    <button key={opt} className="choice" data-state={state}
                            disabled={picked !== null} onClick={() => answer(opt)}>
                      <span className="choice-key">{n + 1}</span>
                      <span className="card-side-text">{opt}</span>
                    </button>
                  )
                })}
              </div>
              {reviewingPicture && <>
                <CardPicture image={answerImage} label={reverse ? 'Term image' : 'Definition image'}/>
                <button className="btn btn-primary mt12" onClick={nextQ}>Next question</button>
              </>}
            </>
          )}

          <div className="hint ta-c mt24">
            {right} correct · answer fast and keep a streak for more points
          </div>
        </div>
      </div>
    </div>
  )
}
