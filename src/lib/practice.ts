import type { Card, StudySet } from './types'
import { normalize, recoveryOf, studyOrder } from './srs'
import { shuffle } from './utils'

export type StudyItem = { card: Card; setId: string; source: string }
export const studyItems = (set: StudySet, cards: Card[] = set.cards): StudyItem[] =>
  studyOrder(cards.filter(card => card.term.trim() && card.def.trim()))
    .map(card => ({ card, setId: set.id, source: set.title }))

export const isTrouble = ({card}: StudyItem) =>
  card.lastResult === 'wrong' || recoveryOf(card) > 0 || card.lapses > 0 ||
  (card.seen > 0 && card.seen > card.correct)

export function interleave(groups: StudyItem[][], limit: number): StudyItem[] {
  const active = groups.filter(group => group.length)
  const result: StudyItem[] = []
  for (let i = 0; result.length < limit && active.some(group => i < group.length); i++) {
    for (const group of active) {
      if (i < group.length && result.length < limit) result.push(group[i])
    }
  }
  return result
}

const smallWords = new Set('about across after along also always another before between both cannot during every from gives having into means might other often only over same some than that their them then these they thing this those through under used uses very what when where which while will with within without would your'.split(' '))

function keywords(text: string) {
  return [...text.matchAll(/[\p{L}\p{N}]+(?:[-’'][\p{L}\p{N}]+)*/gu)]
    .filter(word => word[0].length >= 4 && !smallWords.has(word[0].toLowerCase()))
}

export function makeBlank(card: Card) {
  const definition = card.def.trim()
  const marked = definition.match(/\{\{([^{}\n]+)\}\}/)
  const words = keywords(definition)
  if (!marked && (!words.length || definition.split(/\s+/).length < 5 || definition.includes('→'))) return null
  const term = new Set(keywords(card.term).map(word => normalize(word[0])))
  const picked = marked ?? words.reduce((best, word) => {
    const rank = (w: RegExpMatchArray) => Math.min(w[0].length, 12) + (term.has(normalize(w[0])) ? -15 : 0)
    return rank(word) > rank(best) ? word : best
  }, words[0])
  const answer = (marked ? picked[1] : picked[0]).trim()
  if (!answer || picked.index === undefined) return null
  const mask = (value: string) => {
    const pattern = answer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    return value.replace(new RegExp('(?<![\\p{L}\\p{N}])' + pattern + '(?![\\p{L}\\p{N}])','giu'), '_____')
  }
  return {
    cue: mask(card.term),
    prompt: mask(definition.slice(0, picked.index) + '_____' + definition.slice(picked.index + picked[0].length)).replace(/\{\{|\}\}/g, ''),
    answer,
    full: definition.replace(/\{\{|\}\}/g, ''),
  }
}

/** Rank potential comparison cards by the meaningful language they share. */
export function neighbors(target: StudyItem, pool: StudyItem[]) {
  const tokens = (item: StudyItem) => new Set(keywords(item.card.term + ' ' + item.card.def).map(w => normalize(w[0])))
  const targetTokens = tokens(target)
  return pool.filter(item => item.card.id !== target.card.id &&
    normalize(item.card.term) !== normalize(target.card.term) &&
    normalize(item.card.def) !== normalize(target.card.def))
    .map(item => {
      const words = tokens(item)
      const shared = [...words].filter(word => targetTokens.has(word)).length
      return { item, weight: shared / Math.max(1, Math.min(words.size, targetTokens.size)) }
    })
    .sort((a,b) => b.weight - a.weight)
    .map(({item}) => item)
}

export function cardSides(card: Card, reverse: boolean) {
  return reverse ? {prompt:card.def, answer:card.term} : {prompt:card.term, answer:card.def}
}

export function choiceOptions(card: Card, pool: Card[], reverse: boolean) {
  const {prompt, answer} = cardSides(card, reverse)
  const key = (text: string) => normalize(text) || text.trim()
  const promptKey = key(prompt)
  const seen = new Set([key(answer)])
  const distractors: string[] = []
  for (const candidate of shuffle(pool)) {
    const sides = cardSides(candidate, reverse)
    const answerKey = key(sides.answer)
    if (!answerKey || key(sides.prompt) === promptKey || seen.has(answerKey)) continue
    seen.add(answerKey)
    distractors.push(sides.answer)
    if (distractors.length === 3) break
  }
  return shuffle([answer, ...distractors])
}
