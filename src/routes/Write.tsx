import CardPicture from '../components/CardPicture'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../lib/store'
import type { Card } from '../lib/types'
import { asksForTerm, buildQueue, gradeAnswer, studyOrder } from '../lib/srs'
import { pct, plural } from '../lib/utils'
import { speak } from '../lib/tts'
import { sfx } from '../lib/sound'
import { navigate, Empty, Chip } from '../components/ui'
import { StudyHead, Summary, ignoreHeldKey, usePendingMiss, useSessionLog, useCardPool, useStudyQueue } from '../components/study'
import { IPen, ISpeaker, ICheck, IX } from '../components/Icons'

export default function Write({ id }: { id: string }) {
  const set = useStore(s => s.sets.find(x => x.id === id))
  const settings = useStore(s => s.settings)
  const { newPerSession } = settings
  const review = useStore(s => s.review)
  const { pending: pendingWrong, settle: settleMiss } = usePendingMiss()
  const record = useSessionLog()

  const [scope, setScope] = useState<'due' | 'all'>('due')
  const [i, setI] = useState(0)
  const [typed, setTyped] = useState('')
  const [verdict, setVerdict] = useState<'correct' | 'close' | 'wrong' | null>(null)
  const [right, setRight] = useState(0)
  const [nonce, setNonce] = useState(0)
  const [missed, setMissed] = useState<Card[]>([])
  const inputRef = useRef<HTMLInputElement>(null)

  const pool = useCardPool(set?.cards, nonce)

  // Mostly long definitions? Start by asking for the term instead.
  const [askDef, setAskDef] = useState(() => pool.filter(c => asksForTerm(c.def)).length > pool.length / 2)

  const initial = useMemo(() => {
    if (scope === 'all') return studyOrder(pool)
    const due = buildQueue(pool, { newPerSession })
    return due.length ? due : studyOrder(pool)
  }, [pool, scope, newPerSession])
  const { cards: queue, shuffleFrom } = useStudyQueue(initial)

  const card = queue[i]

  useEffect(() => { if (!verdict) inputRef.current?.focus() }, [card?.id, verdict])

  if (!set) {
    return <div className="wrap"><Empty icon={<IPen size={22} />} title="Set not found" body=""
      action={<button className="btn" onClick={() => navigate('/')}>Home</button>} /></div>
  }
  if (!pool.length) {
    return <div className="wrap"><Empty icon={<IPen size={22} />} title="No complete cards"
      body="Every card needs both a term and a definition."
      action={<button className="btn" onClick={() => navigate(`/set/${set.id}/edit`)}>Add cards</button>} /></div>
  }

  // Which side we show, and therefore which side they type.
  const prompt = askDef ? card?.def : card?.term
  const answer = askDef ? card?.term : card?.def

  const settle = (v: 'correct' | 'close' | 'wrong') => {
    if (!card || verdict) return
    setVerdict(v)
    const ok = v !== 'wrong'
    if (settings.soundEnabled) (ok ? sfx.right : sfx.wrong)()
    if (ok) {
      record(true)
      setRight(n => n + 1)
      review(set.id, card.id, v === 'correct' ? 'good' : 'hard')
    } else {
      setMissed(m => [...m, card])
      pendingWrong.current = () => {
        record(false)
        review(set.id, card.id, 'again')
      }
    }
  }

  const check = () => { if (answer && typed.trim()) settle(gradeAnswer(typed, answer, settings.grading)) }

  /** Grader was too strict — the user is the authority on their own answer. */
  const override = () => {
    if (!card || !pendingWrong.current) return
    pendingWrong.current = null
    record(true)
    setMissed(m => m.filter(c => c.id !== card.id))
    setVerdict('correct')
    setRight(n => n + 1)
    review(set.id, card.id, 'good')
  }

  const clearFeedback = () => {
    settleMiss()
    setVerdict(null); setTyped('')
  }
  const next = () => { clearFeedback(); setI(v => v + 1) }
  const restart = () => { clearFeedback(); setI(0); setRight(0); setMissed([]); setNonce(n => n + 1) }

  if (i >= queue.length) {
    return (
      <div className="study-shell">
        <StudyHead title={set.title} subtitle="Write" value={queue.length} max={queue.length} setId={set.id} />
        <div className="study-body">
          <Summary
            percent={pct(right, queue.length)}
            missed={missed}
            title={pct(right, queue.length) >= 80 ? 'Strong round' : 'Round finished'}
            lines={[
              { label: 'Correct', value: `${right} / ${queue.length}` },
              { label: 'Got away', value: missed.length },
              { label: 'Grading', value: settings.grading },
            ]}
            setId={set.id}
            onAgain={restart}
          />
        </div>
      </div>
    )
  }

  return (
    <div className="study-shell">
      <StudyHead title={set.title} subtitle="Write" value={i} max={queue.length} setId={set.id}
                 onShuffle={() => shuffleFrom(i === 0 && !verdict && !typed ? 0 : i + 1)} />
      <div className="study-body">
        <div className="study-center">
          <div className="row g6 mb16" style={{ justifyContent: 'center' }}>
            <Chip on={scope === 'due'} onClick={() => { if (scope !== 'due') { setScope('due'); restart() } }}>Due first</Chip>
            <Chip on={scope === 'all'} onClick={() => { if (scope !== 'all') { setScope('all'); restart() } }}>All cards</Chip>
            <Chip on={askDef} onClick={() => { setAskDef(v => !v); restart() }}>
              {askDef ? 'Type the term' : 'Type the definition'}
            </Chip>
          </div>

          <div className="eyebrow mb12">{askDef ? 'Definition' : 'Term'}</div>
          <div className="paper-card prompt-card mb24">
            <div className="row-between">
              <div className="display card-side-text" style={{ fontSize: 'clamp(20px, 2.8vw, 28px)' }}>{prompt}</div>
              {settings.ttsEnabled && (
                <button className="btn btn-ghost btn-icon" aria-label="Speak"
                        onClick={() => speak(prompt!, askDef ? set.defLang : set.termLang, settings.ttsRate)}>
                  <ISpeaker size={16} />
                </button>
              )}
            </div>
            <CardPicture image={askDef ? card?.defImage : card?.termImage} label={askDef ? 'Definition image' : 'Term image'}/>
          </div>

          <input
            ref={inputRef} className="input input-lg" value={typed} disabled={!!verdict}
            placeholder={askDef ? 'What term is this?' : 'What does it mean?'}
            onChange={e => setTyped(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.repeat) { e.preventDefault(); check() } }}
          />

          {!verdict ? (
            <div className="row g8 mt12">
              <button className="btn btn-accent btn-lg grow" onClick={check} disabled={!typed.trim()}>
                Check
              </button>
              <button className="btn btn-lg" onClick={() => settle('wrong')}>
                Skip
              </button>
            </div>
          ) : (
            <div className="mt16 fade-in">
              <div className="card card-pad verdict" data-v={verdict} style={{
                borderColor: verdict === 'wrong' ? 'var(--red-line)' : 'var(--green-line)',
                background: verdict === 'wrong' ? 'var(--red-soft)' : 'var(--green-soft)',
              }}>
                <div className="row g10 mb8">
                  {verdict === 'wrong'
                    ? <IX size={17} style={{ color: 'var(--red)' }} />
                    : <ICheck size={17} style={{ color: 'var(--green)' }} />}
                  <span className="h3" style={{ color: verdict === 'wrong' ? 'var(--red)' : 'var(--green)' }}>
                    {verdict === 'correct' ? 'Correct'
                      : verdict === 'close' ? 'Close enough' : 'Not quite'}
                  </span>
                </div>
                {verdict !== 'correct' && (
                  <div className="fs14 mb4 card-side-text"><span className="muted">Answer: </span>{answer}</div>
                )}
                <CardPicture image={askDef ? card?.termImage : card?.defImage} label={askDef ? 'Term image' : 'Definition image'}/>
                {verdict === 'close' && typed.trim() && (
                  <div className="hint">You wrote "{typed.trim()}" — spelling counts on a test, so note the difference.</div>
                )}
              </div>

              <div className="row g8 mt12">
                <button className="btn btn-primary btn-lg grow" onClick={next} onKeyDown={ignoreHeldKey} autoFocus>Continue</button>
                {verdict === 'wrong' && (
                  <button className="btn btn-lg" onClick={override} title="Count this as correct">
                    I was right
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="hint ta-c mt24">
            {plural(queue.length - i, 'card')} left · {pct(right, i || 1)}% so far
          </div>
        </div>
      </div>
    </div>
  )
}
