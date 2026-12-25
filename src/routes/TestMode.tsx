import CardPicture from '../components/CardPicture'
import { useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import type { Card } from '../lib/types'
import { asksForTerm, gradeAnswer, studyOrder } from '../lib/srs'
import { newProgress } from '../lib/factory'
import { sample, shuffle, pct, plural, fmtDuration } from '../lib/utils'
import { navigate, Empty, Chip, Modal } from '../components/ui'
import { StudyHead, Summary, useSessionLog } from '../components/study'
import { IList, ICheck, IX } from '../components/Icons'

type QType = 'choice' | 'truefalse' | 'written' | 'match'

interface Choice   { type: 'choice';    card: Card; options: string[] }
interface TrueF    { type: 'truefalse'; card: Card; shown: string; isTrue: boolean }
interface Written  { type: 'written';   card: Card }
interface Matching { type: 'match';     cards: Card[]; defs: string[] }
type Question = Choice | TrueF | Written | Matching

type Answer = string | Record<string, string> | null

const ALL_TYPES: { key: QType; label: string }[] = [
  { key: 'choice', label: 'Multiple choice' },
  { key: 'truefalse', label: 'True / false' },
  { key: 'written', label: 'Written' },
  { key: 'match', label: 'Matching' },
]

function build(pool: Card[], count: number, types: QType[], shuffled: boolean): Question[] {
  const ordered = studyOrder(shuffled ? shuffle(pool) : pool)
  const picks = ordered.slice(0, count)
  const out: Question[] = []
  const usable = types.length ? types : (['choice'] as QType[])

  for (const card of picks) {
    // Matching is handled as one grouped question at the end.
    const t = usable.filter(x => x !== 'match')[Math.floor(Math.random() * Math.max(1, usable.filter(x => x !== 'match').length))]
    if (!t) break

    if (t === 'choice') {
      const distractors = sample(pool.filter(c => c.id !== card.id && c.def !== card.def), 3).map(c => c.def)
      if (distractors.length < 2) { out.push({ type: 'written', card }); continue }
      out.push({ type: 'choice', card, options: shuffle([card.def, ...distractors]) })
    } else if (t === 'truefalse') {
      const lie = sample(pool.filter(c => c.id !== card.id && c.def !== card.def), 1)[0]
      const isTrue = !lie || Math.random() < 0.5
      out.push({ type: 'truefalse', card, shown: isTrue ? card.def : lie.def, isTrue })
    } else {
      out.push({ type: 'written', card })
    }
  }

  if (usable.includes('match')) {
    const used = new Set(picks.map(c => c.id))
    const group = (out.length
      ? [...ordered.filter(c => !used.has(c.id)), ...picks]
      : ordered).slice(0, 5)
    out.push({ type: 'match', cards: group, defs: shuffle(group.map(c => c.def)) })
  }

  return shuffled ? shuffle(out) : out
}

/** A sentence-long definition is the prompt, not something to retype exactly. */
const writtenSides = (c: Card) => asksForTerm(c.def)
  ? { prompt: c.def, answer: c.term } : { prompt: c.term, answer: c.def }

function isRight(q: Question, a: Answer, mode: 'strict' | 'normal' | 'lenient'): boolean {
  if (a === null) return false
  if (q.type === 'choice') return a === q.card.def
  if (q.type === 'truefalse') return a === String(q.isTrue)
  if (q.type === 'written') return gradeAnswer(a as string, writtenSides(q.card).answer, mode) !== 'wrong'
  const map = a as Record<string, string>
  return q.cards.every(c => map[c.id] === c.def)
}

export default function TestMode({ id }: { id: string }) {
  const set = useStore(s => s.sets.find(x => x.id === id))
  const settings = useStore(s => s.settings)
  const addTest = useStore(s => s.addTest)
  const review = useStore(s => s.review)
  const updateCard = useStore(s => s.updateCard)
  const record = useSessionLog()

  const pool = useMemo(
    () => (set?.cards ?? []).filter(c => c.term.trim() && c.def.trim()),
    [set?.cards],
  )

  const [setup, setSetup] = useState(true)
  const [count, setCount] = useState(10)
  const [types, setTypes] = useState<QType[]>(['choice', 'truefalse', 'written'])
  const [shuffleQuestions, setShuffleQuestions] = useState(false)
  const [qs, setQs] = useState<Question[]>([])
  const [answers, setAnswers] = useState<Answer[]>([])
  const [graded, setGraded] = useState(false)
  const [began, setBegan] = useState(0)
  const [took, setTook] = useState(0)
  /** Written answers the student marked right themselves. */
  const [claimed, setClaimed] = useState<number[]>([])

  if (!set) {
    return <div className="wrap"><Empty icon={<IList size={22} />} title="Set not found" body=""
      action={<button className="btn" onClick={() => navigate('/')}>Home</button>} /></div>
  }
  if (pool.length < 2) {
    return <div className="wrap"><Empty icon={<IList size={22} />} title="Not enough cards"
      body="A test needs at least two complete cards."
      action={<button className="btn" onClick={() => navigate(`/set/${set.id}/edit`)}>Add cards</button>} /></div>
  }

  const start = () => {
    const built = build(pool, count, types, shuffleQuestions)
    setQs(built)
    setAnswers(built.map(q => (q.type === 'match' ? {} : null)))
    setGraded(false)
    setClaimed([])
    setSetup(false)
    setBegan(Date.now())
  }

  const submit = () => {
    const ms = Date.now() - began
    setTook(ms)
    setGraded(true)
    let score = 0
    const results = new Map<string, boolean>()
    qs.forEach((q, n) => {
      const ok = isRight(q, answers[n], settings.grading)
      if (ok) score += 1
      const cards = q.type === 'match' ? q.cards : [q.card]
      for (const c of cards) {
        const correct = q.type === 'match'
          ? (answers[n] as Record<string, string> | null)?.[c.id] === c.def
          : ok
        results.set(c.id, (results.get(c.id) ?? true) && correct)
      }
    })
    for (const [id, correct] of results) {
      record(correct)
      review(set.id, id, correct ? 'good' : 'again')
    }
    addTest({ setId: set.id, score, total: qs.length, durationMs: ms })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const right = (q: Question, n: number) => claimed.includes(n) || isRight(q, answers[n], settings.grading)

  const claim = (n: number) => {
    const q = qs[n]
    if (q.type === 'match' || claimed.includes(n)) return
    setClaimed(c => [...c, n])
    // The latest result is this test's: correct its score to match.
    useStore.setState(st => {
      const at = st.tests.reduce((best, t, k) => t.setId === set.id && (best < 0 || t.at > st.tests[best].at) ? k : best, -1)
      return { tests: st.tests.map((t, k) => k === at ? { ...t, score: t.score + 1 } : t) }
    })
    const missedElsewhere = qs.some((o, k) => k !== n && !right(o, k) &&
      (o.type === 'match' ? o.cards : [o.card]).some(c => c.id === q.card.id))
    if (missedElsewhere) return
    // Put the schedule back to before the test, then count it as right.
    const before = { lastResult: undefined, recovery: 0, ...newProgress() } as Record<string, unknown>
    for (const key of Object.keys(before)) before[key] = q.card[key as keyof Card]
    updateCard(set.id, q.card.id, before as Partial<Card>)
    review(set.id, q.card.id, 'good')
  }

  const setAnswer = (n: number, v: Answer) =>
    setAnswers(a => a.map((x, k) => (k === n ? v : x)))

  const score = graded ? qs.filter(right).length : 0
  const answered = answers.filter((a, n) =>
    qs[n]?.type === 'match'
      ? Object.keys((a as Record<string, string>) ?? {}).length === (qs[n] as Matching).cards.length
      : a !== null).length

  if (setup) {
    return (
      <Modal
        title="Set up your test"
        sub={`Drawing from ${plural(pool.length, 'card')} in ${set.title}.`}
        onClose={() => navigate(`/set/${set.id}`)}
        footer={
          <>
            <button className="btn" onClick={() => navigate(`/set/${set.id}`)}>Cancel</button>
            <button className="btn btn-accent" onClick={start} disabled={!types.length}>
              Start test
            </button>
          </>
        }
      >
        <div className="field mb20">
          <label className="label">Questions</label>
          <input className="input num" aria-label="Number of questions" type="number" min={1} max={pool.length}
                 value={count}
                 onChange={e => setCount(Math.max(1, Math.min(pool.length, +e.target.value || 10)))} />
          <div className="hint">Up to {pool.length} available.</div>
        </div>
        <label className="row g8 mb20">
          <input type="checkbox" checked={shuffleQuestions}
                 onChange={e => setShuffleQuestions(e.target.checked)} />
          Shuffle questions
        </label>
        <div className="field">
          <label className="label">Question types</label>
          <div className="row g8 wrap-flex mt4">
            {ALL_TYPES.map(t => (
              <Chip key={t.key} on={types.includes(t.key)}
                    onClick={() => setTypes(v =>
                      v.includes(t.key) ? v.filter(x => x !== t.key) : [...v, t.key])}>
                {t.label}
              </Chip>
            ))}
          </div>
          {!types.length && <div className="hint" style={{ color: 'var(--red)' }}>Pick at least one.</div>}
          {types.includes('match') && (
            <div className="hint mt8">Matching is added as one grouped question of up to five pairs.</div>
          )}
        </div>
      </Modal>
    )
  }

  const missed = [...new Map(qs.flatMap((q, n) =>
    q.type === 'match' ? q.cards.filter(c => (answers[n] as Record<string, string> | null)?.[c.id] !== c.def)
      : right(q, n) ? [] : [q.card]).map(c => [c.id, c])).values()]

  return (
    <div className="study-shell">
      <StudyHead
        title={set.title}
        subtitle={graded ? 'Test results' : 'Test'}
        value={graded ? qs.length : answered} max={qs.length} setId={set.id}
      />

      <div className="study-body">
        <div className="study-center">
          {graded && (
            <div className="mb32">
              <Summary
                title="Marked and handed back"
                percent={pct(score, qs.length)}
                missed={missed}
                lines={[
                  { label: 'Correct', value: `${score} / ${qs.length}` },
                  { label: 'Time', value: fmtDuration(took) },
                  { label: 'Got away', value: missed.length },
                ]}
                setId={set.id}
                onAgain={() => setSetup(true)}
                againLabel="New test"
              />
            </div>
          )}

          <div className="col g16">
            {qs.map((q, n) => {
              const a = answers[n]
              const ok = graded && right(q, n)
              return (
                <div key={n} className="card card-pad exam-q" style={graded ? {
                  borderColor: ok ? 'var(--green-line)' : 'var(--red-line)',
                } : undefined}>
                  <div className="row-between mb12">
                    <span className="eyebrow">
                      Question {n + 1} · {q.type === 'truefalse' ? 'True or false'
                        : q.type === 'choice' ? 'Multiple choice'
                        : q.type === 'match' ? 'Matching' : 'Written'}
                    </span>
                    {graded && (ok
                      ? <ICheck size={17} style={{ color: 'var(--green)' }} />
                      : <IX size={17} style={{ color: 'var(--red)' }} />)}
                  </div>

                  {q.type !== 'match' && <CardPicture image={q.card.termImage} label="Term image" className="mb12"/>}
                  {q.type === 'choice' && (
                    <>
                      <div className="h2 mb16 card-side-text">{q.card.term}</div>
                      <div className="col g8">
                        {q.options.map((opt, k) => {
                          let state: string | undefined
                          if (graded) {
                            if (opt === q.card.def) state = 'correct'
                            else if (opt === a) state = 'wrong'
                            else state = 'muted'
                          }
                          return (
                            <button key={opt} className="choice" data-state={state}
                                    disabled={graded}
                                    style={!graded && a === opt
                                      ? { borderColor: 'var(--accent)', background: 'var(--accent-soft)' }
                                      : undefined}
                                    onClick={() => setAnswer(n, opt)}>
                              <span className="choice-key">{String.fromCharCode(65 + k)}</span>
                              <span className="card-side-text">{opt}</span>
                            </button>
                          )
                        })}
                      </div>
                    </>
                  )}

                  {q.type === 'truefalse' && (
                    <>
                      <div className="body-lg mb4 card-side-text"><b>{q.card.term}</b></div>
                      <div className="body-lg mb16 card-side-text">means: <i>{q.shown}</i></div>
                      <div className="row g8">
                        {['true', 'false'].map(v => {
                          let state: string | undefined
                          if (graded) {
                            if (v === String(q.isTrue)) state = 'correct'
                            else if (v === a) state = 'wrong'
                            else state = 'muted'
                          }
                          return (
                            <button key={v} className="choice grow" data-state={state} disabled={graded}
                                    style={!graded && a === v
                                      ? { borderColor: 'var(--accent)', background: 'var(--accent-soft)' }
                                      : undefined}
                                    onClick={() => setAnswer(n, v)}>
                              <span className="choice-key">{v === 'true' ? 'T' : 'F'}</span>
                              <span style={{ textTransform: 'capitalize' }}>{v}</span>
                            </button>
                          )
                        })}
                      </div>
                    </>
                  )}

                  {q.type === 'written' && (
                    <>
                      <div className="h2 mb16 card-side-text">{writtenSides(q.card).prompt}</div>
                      <input className="input input-lg" disabled={graded}
                             placeholder={asksForTerm(q.card.def) ? 'Which term is this?' : 'Your answer…'}
                             value={(a as string) ?? ''}
                             onChange={e => setAnswer(n, e.target.value)} />
                      {graded && !ok && (
                        <div className="hint mt8 card-side-text">
                          <span className="muted">Expected: </span>{writtenSides(q.card).answer}
                          {(a as string)?.trim() && (
                            <button className="btn btn-sm mt8" style={{ display: 'flex' }} onClick={() => claim(n)}>I was right</button>
                          )}
                        </div>
                      )}
                    </>
                  )}

                  {graded && q.type !== 'match' && <CardPicture image={q.card.defImage} label="Definition image"/>}

                  {q.type === 'match' && (
                    <div className="col g8">
                      <div className="hint mb4">Pick the definition for each term.</div>
                      {q.cards.map(c => {
                        const map = (a as Record<string, string>) ?? {}
                        const chosen = map[c.id] ?? ''
                        const cok = chosen === c.def
                        return (
                          <div key={c.id} className="row g12 wrap-flex">
                            <div>
                              <span className="fw6 card-side-text" style={{ minWidth: 130 }}>{c.term}</span>
                              <CardPicture image={c.termImage} label="Term image" className="set-picture"/>
                            </div>
                            <select
                              className="select grow" value={chosen} disabled={graded}
                              style={graded ? {
                                borderColor: cok ? 'var(--green)' : 'var(--red)',
                                background: cok ? 'var(--green-soft)' : 'var(--red-soft)',
                              } : undefined}
                              onChange={e => setAnswer(n, { ...map, [c.id]: e.target.value })}
                            >
                              <option value="">— choose —</option>
                              {q.defs.map(d => <option key={d} value={d}>{d}</option>)}
                            </select>
                            {graded && <CardPicture image={c.defImage} label="Definition image" className="set-picture"/>}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          {!graded && (
            <div className="mt24">
              <button className="btn btn-accent btn-lg btn-block" onClick={submit}>
                Submit test ({answered} of {qs.length} answered)
              </button>
              {answered < qs.length && (
                <div className="hint ta-c mt8">Unanswered questions are marked wrong.</div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
