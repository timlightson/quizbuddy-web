import type { Card, CardProgress, Settings } from './types'
import { shuffle } from './utils'

export const DAY = 86_400_000

export type Grade = 'again' | 'hard' | 'good' | 'easy'

const QUALITY: Record<Grade, number> = { again: 1, hard: 3, good: 4, easy: 5 }
const MINUTE = 60_000

export function recoveryOf(card: CardProgress): number {
  if (card.recovery !== undefined) return card.recovery
  if (card.lastResult === 'wrong') return 2
  return card.lapses > 0 && card.reps === 1 ? 1 : 0
}

/**
 * SM-2 with a short relearning step. Returns the mutated fields only, so
 * callers can merge into their own card object.
 */
export function schedule(card: CardProgress, grade: Grade, now = Date.now(), anki = false): Partial<CardProgress> {
  const q = QUALITY[grade]
  const passed = q >= 3

  let { ease, interval, reps, lapses } = card

  // Easiness factor drifts with answer quality, floored per SM-2.
  ease = Math.max(1.3, ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)))

  if (!passed) {
    lapses += 1
    reps = 0
    // Short learning steps for misses, even when the card was mature.
    const next: Partial<CardProgress> = {
      ease,
      interval: 0,
      reps,
      lapses,
      due: now + (anki ? 1 : 10) * MINUTE,
      lastResult: 'wrong',
      seen: card.seen + 1,
      recovery: 2,
    }
    return { ...next, mastery: masteryOf({ ...card, ...next }) }
  }

  // Repeating a card minutes after getting it right shows nothing about next
  // month. Until half its wait has passed, practice counts but the date holds.
  if (!anki && interval > 0 && card.due !== null && card.due - now > interval * DAY / 2) {
    const next: Partial<CardProgress> = {
      lastResult: 'right', seen: card.seen + 1, correct: card.correct + 1,
      recovery: Math.max(0, recoveryOf(card) - (grade === 'hard' ? 0 : 1)),
    }
    return { ...next, mastery: masteryOf({ ...card, ...next }) }
  }

  const previousInterval = interval
  const stillLearning = previousInterval === 0
  const recovery = anki && grade === 'easy' ? 0
    : Math.max(0, recoveryOf(card) - (grade === 'hard' ? 0 : 1))
  let delay: number | undefined

  if (anki) {
    if (stillLearning && grade === 'hard') delay = 6 * MINUTE
    else if (stillLearning && recovery > 0 && grade === 'good') delay = 10 * MINUTE

    if (delay !== undefined) interval = 0
    else if (stillLearning) interval = grade === 'easy' ? 4 : 1
    else if (grade === 'hard') interval = Math.max(2, Math.round(previousInterval * 1.2))
    else if (grade === 'good') interval = Math.max(previousInterval + 1, Math.round(previousInterval * ease))
    else interval = Math.max(4, previousInterval + 2, Math.round(previousInterval * ease * 1.3))
  } else {
    if (reps === 0) interval = 1
    else if (reps === 1) interval = 6
    else interval = Math.round(interval * ease)

    if (grade === 'hard') interval = Math.max(1, Math.round(interval * 0.6))
    if (grade === 'easy') interval = Math.round(interval * 1.3)
  }

  if (recovery > 0) interval = Math.min(interval, 1)
  interval = Math.min(interval, 365)
  reps = interval > 0 ? reps + 1 : 0

  const next: Partial<CardProgress> = {
    ease,
    interval,
    reps,
    lapses,
    due: now + (delay ?? interval * DAY),
    lastResult: 'right',
    seen: card.seen + 1,
    correct: card.correct + 1,
    recovery,
  }
  return { ...next, mastery: masteryOf({ ...card, ...next }) }
}

/** 0 = new, 1 = learning, 2 = familiar, 3 = strong, 4 = mastered. */
export function masteryOf(c: CardProgress): number {
  if (c.due === null || c.seen === 0) return 0
  if (c.interval >= 60 && c.reps >= 5) return 4
  if (c.interval >= 21 && c.reps >= 4) return 3
  if (c.interval >= 6 && c.reps >= 2) return 2
  return 1
}

export const MASTERY_LABEL = ['New', 'Learning', 'Familiar', 'Strong', 'Mastered']
export const MASTERY_VAR = ['--m0', '--m1', '--m2', '--m3', '--m4']

export function isDue(c: Card, now = Date.now()): boolean {
  return c.due === null || c.due <= now
}

/** A card that keeps being forgotten needs a different approach, not more reps. */
export function isLeech(c: Card): boolean {
  return c.lapses >= 5 && c.mastery <= 1
}

/** Relative overdueness follows the legacy Anki SM-2 display order. */
export function studyOrder<T extends Card>(cards: readonly T[], now = Date.now()): T[] {
  const group = (card: Card) => {
    if (recoveryOf(card)) return 0
    if (card.due === null) return 2
    return card.due <= now ? 1 : 3
  }
  const overdue = (card: Card) => (now - (card.due ?? now)) / (Math.max(1, card.interval) * DAY)
  return [...cards].sort((a, b) =>
    group(a) - group(b) || recoveryOf(b) - recoveryOf(a) || overdue(b) - overdue(a))
}

export function buildQueue<T extends Card>(cards: T[], settings: Pick<Settings, 'newPerSession'>, now = Date.now(), anki = false): T[] {
  const reviews = cards.filter(c => c.due !== null && (c.due <= now || (!anki && recoveryOf(c) > 0)))
  const fresh = cards.filter(c => c.due === null).slice(0, Math.max(0, settings.newPerSession))
  return studyOrder([...reviews, ...fresh], now)
}

/** Cycle through fresh prompts and give recent misses a spaced extra turn. */
export function createStudyDraw() {
  let pending: Card[] = []
  let previous: Card | undefined
  let draws = 0
  let shuffled = false
  const retries = new Map<Card['id'], number>()

  return {
    reset() {
      pending = []
      previous = undefined
      draws = 0
      retries.clear()
    },
    shuffle() {
      shuffled = true
      pending = shuffle(pending)
    },
    draw(cards: Card[], active: ReadonlySet<Card['id']> = new Set()): Card | undefined {
      const available = new Map(cards
        .filter(c => c.term.trim() && c.def.trim() && !active.has(c.id))
        .map(card => [card.id, card]))
      if (!available.size) return
      const retry = studyOrder([...available.values()].filter(card =>
        (retries.get(card.id) ?? Infinity) <= draws && card.id !== previous?.id))[0]
      if (retry) {
        retries.delete(retry.id)
        pending = pending.filter(c => c.id !== retry.id)
        draws += 1
        previous = retry
        return retry
      }

      const canDraw = (card: Card) => available.has(card.id) &&
        (card.id !== previous?.id || available.size === 1)
      let next = pending.findIndex(canDraw)
      if (next < 0) {
        const ordered = studyOrder([...available.values()])
        pending = shuffled ? shuffle(ordered) : ordered
        next = pending.findIndex(canDraw)
      }
      const [picked] = pending.splice(next, 1)
      const card = available.get(picked.id) ?? picked
      retries.delete(card.id)
      previous = card
      draws += 1
      return card
    },
    afterReview(card: Card, grade: Grade) {
      if (grade === 'again' || recoveryOf(card) > 1) retries.set(card.id, draws + 2)
      else retries.delete(card.id)
    },
  }
}

export function dueCount(cards: Card[], now = Date.now()): number {
  return cards.reduce((n, c) => n + (c.due !== null && c.due <= now ? 1 : 0), 0)
}

export function newCount(cards: Card[]): number {
  return cards.reduce((n, c) => n + (c.due === null ? 1 : 0), 0)
}

/* ------------------------------------------------------------------ */
/* Answer grading                                                      */
/* ------------------------------------------------------------------ */

const ARTICLES = /^(a|an|the|to|el|la|los|las|un|una|le|les|der|die|das)\s+/i

/** Lowercase, strip accents, punctuation, and collapse whitespace. */
export function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[.,!?;:"'`’“”()\[\]{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function loosen(s: string): string {
  return normalize(s).replace(ARTICLES, '')
}

/** Split an answer into acceptable alternatives on `/`, `,`, or `;`. */
function alternatives(answer: string): string[] {
  return answer
    .split(/[/;,]|\bor\b/gi)
    .map(s => s.trim())
    .filter(Boolean)
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length

  let prev = new Array<number>(b.length + 1)
  let cur = new Array<number>(b.length + 1)
  for (let j = 0; j <= b.length; j++) prev[j] = j

  for (let i = 1; i <= a.length; i++) {
    cur[0] = i
    const ca = a.charCodeAt(i - 1)
    for (let j = 1; j <= b.length; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost)
    }
    ;[prev, cur] = [cur, prev]
  }
  return prev[b.length]
}

/** Prefixes that flip a word's meaning while looking like a typo. */
const PREFIXES = ['hyper','hypo','inter','intra','macro','micro','endo','exo','ante','anti','pre','pro','ab','ad','af','ef']

/**
 * Whether a near miss can be a slip of the keyboard. A different number, or a
 * different start to a word (afferent/efferent, abduction/adduction), is a
 * different answer however few letters it is off by.
 */
function couldBeTypo(given: string, expected: string): boolean {
  if ((given.match(/\d+/g) ?? []).join() !== (expected.match(/\d+/g) ?? []).join()) return false
  const a = given.split(' '), b = expected.split(' ')
  if (a.length !== b.length) return true
  const prefix = (w: string) => PREFIXES.find(p => w.startsWith(p))
  return a.every((w, i) => w === b[i] ||
    (w.slice(0, 2) === b[i].slice(0, 2) && prefix(w) === prefix(b[i])))
}

/** Long definitions can't be marked fairly word for word, so ask for the term. */
export const asksForTerm = (def: string) => def.trim().length > 40

export type GradeVerdict = 'correct' | 'close' | 'wrong'

/**
 * Grade a typed answer. `close` means a typo-level miss — the UI offers it as
 * "almost", which counts as correct but shows the exact spelling.
 */
export function gradeAnswer(input: string, expected: string, mode: Settings['grading']): GradeVerdict {
  const given = normalize(input)
  if (!given) return 'wrong'

  const exact = normalize(expected)
  if (given === exact) return 'correct'

  if (mode === 'strict') {
    // Only forgive a single typo on longer answers.
    return couldBeTypo(given, exact) && levenshtein(given, exact) <= (exact.length > 8 ? 1 : 0) ? 'close' : 'wrong'
  }

  const givenLoose = loosen(input)
  const alts = alternatives(expected).map(loosen)
  if (alts.includes(givenLoose)) return 'correct'
  if (loosen(expected) === givenLoose) return 'correct'

  // Allow ~1 typo per 6 characters, capped.
  const tolerance = (n: number) => Math.min(mode === 'lenient' ? 3 : 2, Math.floor(n / 6) + (mode === 'lenient' ? 1 : 0))

  for (const alt of alts.length ? alts : [loosen(expected)]) {
    const d = levenshtein(givenLoose, alt)
    if (d <= tolerance(alt.length) && couldBeTypo(givenLoose, alt)) return 'close'
  }

  if (mode === 'lenient') {
    // Accept an answer that contains the key phrase, for definition-style cards.
    for (const alt of alts) {
      if (alt.length >= 4 && (givenLoose.includes(alt) || alt.includes(givenLoose))) {
        const ratio = Math.min(givenLoose.length, alt.length) / Math.max(givenLoose.length, alt.length)
        if (ratio >= 0.6 && couldBeTypo(givenLoose, alt)) return 'close'
      }
    }
  }

  return 'wrong'
}
