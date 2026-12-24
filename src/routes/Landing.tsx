import { useEffect, useState } from 'react'
import { DemoDeck, type DemoCard } from '../components/DemoDeck'
import { useStore } from '../lib/store'
import { navigate } from '../components/ui'
import {
  ISpark, IUpload, IBrain, IGame, IChart, ICheck, IX,
  IChevR, ITarget, IList, IFlame,
} from '../components/Icons'

const REPO = 'https://github.com/timlightson/quizbuddy-web'

const FEATURES = [
  {
    icon: IUpload, color: 'linear-gradient(140deg,#7c6cf0,#4aa8ff)',
    title: 'Upload anything',
    body: 'A lecture PDF, exported slides, a Word doc, or a photo of your handwritten notes. PDFs and photos go to the AI whole, so diagrams and tables survive. Word docs are read as text.',
  },
  {
    icon: ISpark, color: 'linear-gradient(140deg,#2fe0b0,#4aa8ff)',
    title: 'Talk your deck into shape',
    body: '"Make them harder." "Focus on chapter 4." "Add ten more." Every draft lands in an editable list — nothing saves until you approve it.',
  },
  {
    icon: IBrain, color: 'linear-gradient(140deg,#fb923c,#ff6b6b)',
    title: 'Real spaced repetition',
    body: 'An SM-2 scheduler decides when each card comes back, and escalates you from multiple choice to recall as a card gets stronger.',
  },
  {
    icon: IGame, color: 'linear-gradient(140deg,#ffb020,#fb923c)',
    title: 'Games that actually count',
    body: 'Match, Meteor and Quiz Rush all feed the same scheduler, so messing around still moves your progress.',
  },
  {
    icon: IList, color: 'linear-gradient(140deg,#f472b6,#7c6cf0)',
    title: '12 study modes',
    body: 'Fill in missing details, build a Deep Study session, or play a study game. Use Mixed Review to practice across decks.',
  },
  {
    icon: IChart, color: 'linear-gradient(140deg,#a3e635,#2fe0b0)',
    title: 'Progress worth reading',
    body: 'Mastery per card, a year-long activity heatmap, streaks, levels, and a leech list of the cards that keep slipping.',
  },
]

const ROWS: [string, boolean | string, boolean | string][] = [
  ['Unlimited sets and cards', true, true],
  ['Ads', 'Free tier', false],
  ['Learn and Test modes', 'Paid', true],
  ['True spaced repetition (SM-2)', false, true],
  ['AI decks from your own PDFs and photos', 'Paid', 'Free app, your own AI key'],
  ['Offline after first load', 'Paid', true],
  ['Study without an account', 'Limited', true],
  ['Price', '$35.99 / year', 'Free forever'],
]

const FAQ = [
  ['Is it really free?',
   'Yes. Study for free, with or without an account. It is open source under the MIT license — you can read every line, fork it, or run it yourself.'],
  ['Do I need an account?',
   'You can study as a guest on this device. For automatic saves and access on another device, create an account in Settings.'],
  ['Do I need an API key?',
   'Study modes, stats, import and export work without an API key. Connect a model provider in Settings to generate decks with AI.'],
  ['Where do my uploaded files go?',
   'The AI provider you choose receives the notes you submit for generation. If you use account sync, QuizBuddy saves the resulting decks and your study progress.'],
  ['Can I import my existing Quizlet sets?',
   'Yes. Export from Quizlet as text, then paste into any set’s Import dialog. The parser guesses your separator and splits on its first occurrence, so commas inside definitions survive.'],
]

function Mark({ v }: { v: boolean | string }) {
  if (v === true) return <><ICheck size={15} style={{ color: 'var(--green)' }} /> Yes</>
  if (v === false) return <><IX size={15} style={{ color: 'var(--ink-4)' }} /> No</>
  return <span className="muted">{v}</span>
}

/** A handful of real cards, spread across subjects to show the range. */
const PREVIEW_CARDS: DemoCard[] = [
  { term: 'Mitochondrion', subject: 'Biology', tint: '#2fe0b0',
    def: 'Produces ATP through cellular respiration — the powerhouse of the cell.' },
  { term: 'Ephemeral', subject: 'SAT Vocabulary', tint: '#7c6cf0',
    def: 'Lasting for a very short time; fleeting.' },
  { term: 'seguir', subject: 'Spanish', tint: '#4aa8ff', lang: 'es-ES',
    def: 'to follow / to continue' },
  { term: 'Electronegativity', subject: 'Chemistry', tint: '#ffb020',
    def: 'How strongly an atom attracts shared electrons in a bond. Increases up and to the right of the periodic table.' },
  { term: 'Marbury v. Madison (1803)', subject: 'US History', tint: '#ff6b6b',
    def: 'Established judicial review, letting the Supreme Court strike down unconstitutional laws.' },
]

/** The hero widget: real cards, really flippable, inside browser chrome. */
function Preview({ onDemo }: { onDemo: () => void }) {
  const [done, setDone] = useState(false)
  return (
    <div className="lp-preview">
      <div className="lp-shot">
        <div className="lp-bar">
          <i className="lp-dot" style={{ background: '#ff6b6b' }} />
          <i className="lp-dot" style={{ background: '#ffb020' }} />
          <i className="lp-dot" style={{ background: '#2fe0b0' }} />
          <div className="grow" />
          <span className="fs12 dim mono">quizbuddy</span>
          <div className="grow" />
        </div>
        <div className="lp-stage">
          <DemoDeck cards={PREVIEW_CARDS} compact onFinish={() => setDone(true)} />
        </div>
      </div>

      <div className="lp-under">
        <span className="hint">
          {done
            ? 'That’s the whole sample — there are six full sets in the demo.'
            : 'Go on, click the card. This one’s real.'}
        </span>
        <button className="lp-demolink" onClick={onDemo}>
          Demo the full site <IChevR size={14} />
        </button>
      </div>
    </div>
  )
}

export default function Landing() {
  const setSettings = useStore(s => s.setSettings)
  const [stuck, setStuck] = useState(false)

  useEffect(() => {
    const el = document.querySelector('.lp')
    if (!el) return
    const on = () => setStuck(el.scrollTop > 8)
    el.addEventListener('scroll', on)
    return () => el.removeEventListener('scroll', on)
  }, [])

  const enter = () => {
    setSettings({ onboarded: true })
    navigate('/')
  }
  const toDemo = () => {
    setSettings({ onboarded: true })
    navigate('/demo')
  }
  const toStudio = () => {
    setSettings({ onboarded: true })
    navigate('/create')
  }

  return (
    <div className="lp">
      <nav className="lp-nav" data-stuck={stuck}>
        <div className="row g10">
          <div className="side-logo">Q</div>
          <span className="side-word">QuizBuddy</span>
        </div>
        <div className="grow" />
        <button className="btn btn-ghost" onClick={() => navigate('/settings')}>Sign in</button>
        <a className="btn btn-ghost" href={REPO} target="_blank" rel="noreferrer">GitHub</a>
        <button className="btn btn-accent" onClick={enter}>
          Start studying <IChevR size={14} />
        </button>
      </nav>

      <div className="lp-wrap">
        <header className="lp-hero">
          <span className="sticker lp-stk lp-stk-a" aria-hidden="true">no ads, ever ✦</span>
          <span className="sticker lp-stk lp-stk-b" aria-hidden="true">AI decks ⚡</span>
          <span className="sticker lp-stk lp-stk-c" aria-hidden="true">12 study modes</span>
          <div className="lp-badge">
            <b>FREE</b> No ads or paywall
          </div>
          <h1 className="lp-h1">
            Everything Quizlet charges for,<br />
            <span className="lp-grad">and the parts it never built.</span>
          </h1>
          <p className="lp-sub">
            Upload your lecture notes — even a photo of your handwriting — and get a
            deck back in seconds. Then study it with spaced repetition, Learn rounds that bring back what you miss,
            or one of the study games.
          </p>
          <div className="row g10 mt24" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
            <button className="btn btn-accent btn-lg" onClick={toStudio}>
              <ISpark size={16} /> Upload your notes
            </button>
            <button className="btn btn-lg" onClick={toDemo}>
              Try the demo
            </button>
          </div>
          <div className="row g16 mt16 wrap-flex" style={{ justifyContent: 'center' }}>
            <span className="hint row g6"><ICheck size={13} style={{ color: 'var(--green)' }} /> Works offline</span>
            <span className="hint row g6"><ICheck size={13} style={{ color: 'var(--green)' }} /> No sign-up</span>
            <span className="hint row g6"><ICheck size={13} style={{ color: 'var(--green)' }} /> Open source</span>
          </div>
          <p className="hint mt12">
            AI decks run on your own key, and Google's Gemini has a free one. Typing or importing cards needs no key.
          </p>
          <Preview onDemo={toDemo} />
        </header>

        <section className="lp-section">
          <div className="lp-eyebrow">What you get</div>
          <h2 className="lp-h2">Built for the night before the test</h2>
          <p className="lp-lead">
            Every feature here exists because studying from a textbook at 11pm is
            miserable, not because it made a pricing page look fuller.
          </p>
          <div className="lp-grid">
            {FEATURES.map(f => (
              <div key={f.title} className="lp-card">
                <div className="lp-ic" style={{ background: f.color }}><f.icon size={20} /></div>
                <h3>{f.title}</h3>
                <p>{f.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="lp-section">
          <div className="lp-eyebrow">How it works</div>
          <h2 className="lp-h2">Notes to deck in about a minute</h2>
          <div className="lp-steps">
            {[
              ['Drop in your material', 'A PDF, your slides, a Word doc, or a photo of handwritten notes. Or paste text straight in.'],
              ['Tell it what you want', 'How many cards, what to focus on. Then refine by chatting — harder, simpler, more of chapter 4.'],
              ['Check the drafts', 'Every card is editable and individually selectable. Nothing is saved until you approve it.'],
              ['Study on a schedule', 'The scheduler decides what comes back and when. Show up daily; it handles the rest.'],
            ].map(([t, b], i) => (
              <div key={t}>
                <div className="lp-step-n">{i + 1}</div>
                <div className="h3">{t}</div>
                <p className="hint mt8" style={{ fontSize: 14.5, lineHeight: 1.6 }}>{b}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="lp-section">
          <div className="lp-eyebrow">Comparison</div>
          <h2 className="lp-h2">Against Quizlet Plus</h2>
          <p className="lp-lead">
            Not a dig at Quizlet — it's a good product. It's just that none of this
            needs a subscription.
          </p>
          <div className="lp-table">
            <div className="lp-tr">
              <div className="lp-th">Feature</div>
              <div className="lp-th">Quizlet</div>
              <div className="lp-th lp-th">QuizBuddy</div>
            </div>
            {ROWS.map(([label, them, us]) => (
              <div key={label} className="lp-tr">
                <div>{label}</div>
                <div><Mark v={them} /></div>
                <div className="lp-ours"><Mark v={us} /></div>
              </div>
            ))}
          </div>
          <p className="hint ta-c mt12">
            Quizlet pricing as listed publicly at time of writing. Compare for yourself.
          </p>
        </section>

        <section className="lp-section">
          <div className="lp-eyebrow">Questions</div>
          <h2 className="lp-h2">The honest answers</h2>
          <div style={{ maxWidth: 720, margin: '44px auto 0' }}>
            {FAQ.map(([q, a]) => (
              <details key={q} className="lp-faq">
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>

        <div className="lp-cta">
          <div className="row g10 mb16" style={{ justifyContent: 'center' }}>
            <IFlame size={22} style={{ color: '#fff' }} />
            <ITarget size={22} style={{ color: '#fff' }} />
          </div>
          <h2 style={{
            fontSize: 'clamp(26px,4vw,40px)', fontWeight: 700,
            letterSpacing: '-.03em', color: '#fff',
          }}>
            Your test isn't going to study for itself.
          </h2>
          <p style={{
            color: 'rgba(255,255,255,.9)', fontSize: 17,
            maxWidth: 460, margin: '14px auto 26px', lineHeight: 1.55,
          }}>
            Start as a guest or sign in to sync your library.
          </p>
          <button className="btn btn-lg" onClick={enter}
                  style={{ background: '#fff', color: '#16161d', borderColor: '#fff' }}>
            Start studying free <IChevR size={15} />
          </button>
        </div>

        <footer className="lp-foot">
          <div className="row g10">
            <div className="side-logo" style={{ width: 26, height: 26, fontSize: 13, borderRadius: 8 }}>Q</div>
            <span style={{ fontWeight: 650, color: 'var(--ink-2)' }}>QuizBuddy</span>
          </div>
          <div className="grow" />
          <a className="lp-link" href={REPO} target="_blank" rel="noreferrer">Source</a>
          <a className="lp-link" href={`${REPO}/blob/main/LICENSE`} target="_blank" rel="noreferrer">MIT License</a>
          <a className="lp-link" href={`${REPO}/issues`} target="_blank" rel="noreferrer">Report a bug</a>
          <span className="dim">Your sets stay on this device unless you sign in.</span>
        </footer>
      </div>
    </div>
  )
}
