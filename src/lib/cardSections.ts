import { hasCardSide, validCardImage } from './cardImages'
import { newProgress } from './factory'
import type { Card, CardSection } from './types'

export function sectionValue(card: Card, section: CardSection): string {
  const value = card.sectionValues?.[section.id] ?? ''
  return section.type === 'image' ? (validCardImage(value) ? value : '') : value
}

export function hasSectionContent(card: Card, section: CardSection) {
  return Boolean(sectionValue(card, section).trim())
}

export function hasFullCardBack(card: Card, sections: CardSection[] = []) {
  return hasCardSide(card, 'def') || sections.some(section => hasSectionContent(card, section))
}

export function sectionProgress(card: Card, section: CardSection) {
  return card.sectionProgress?.[section.id] ?? newProgress()
}

export interface SectionCard extends Card {
  originalId: string
  section: CardSection
}

export function sectionCards(cards: Card[], sections: CardSection[]): SectionCard[] {
  return cards.flatMap(card => !card.term.trim() ? [] : sections.flatMap(section => {
    const value = sectionValue(card, section)
    if (!value.trim()) return []
    return [{
      id: JSON.stringify([card.id, section.id]), originalId: card.id, section,
      term: card.term, def: section.type === 'text' ? value : '',
      defImage: section.type === 'image' ? value : undefined,
      starred: card.starred, ...sectionProgress(card, section),
    }]
  }))
}
