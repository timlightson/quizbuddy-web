import { create } from 'zustand'
import { session, device, snapshot } from './accountSession'
import { guestKey, guestStorage } from './guestStorage'
import { persist } from 'zustand/middleware'
import type { AppState, Card, CardSection, Folder, GameKind, ID, Settings, StudySet, TestResult } from './types'
import { DEFAULT_SETTINGS } from './types'
import { masteryOf, schedule, type Grade } from './srs'
import { imageField, imageLibraryBudget, validCardImage, type CardSide } from './cardImages'
import { hasSectionContent, sectionProgress } from './cardSections'
import { delatex } from './latex'
import { dayKey, uid } from './utils'
import { blankCard, blankSet, freshCard } from './factory'
import { seedFolders, seedSets } from './seed'

export { blankCard, blankSet }

interface Actions {
  createSet: (partial?: Partial<StudySet>) => ID
  updateSet: (id: ID, patch: Partial<StudySet>) => void
  deleteSet: (id: ID) => void
  duplicateSet: (id: ID) => ID | null

  addCards: (setId: ID, cards: Card[]) => void
  updateCard: (setId: ID, cardId: ID, patch: Partial<Card>) => void
  setCardImage: (setId: ID, cardId: ID, side: CardSide, image?: string) => void
  setSectionValue: (setId: ID, cardId: ID, sectionId: ID, value?: string) => void
  removeSection: (setId: ID, sectionId: ID) => void
  removeCard: (setId: ID, cardId: ID) => void
  toggleStar: (setId: ID, cardId: ID) => void
  reorderCards: (setId: ID, from: number, to: number) => void
  resetProgress: (setId: ID, onlyIds?: ID[]) => void

  review: (setId: ID, cardId: ID, grade: Grade, anki?: boolean, sectionId?: ID) => void
  logStudy: (ms: number, reviews: number, correct: number) => void

  createFolder: (name: string, color: string) => ID
  updateFolder: (id: ID, patch: Partial<Folder>) => void
  deleteFolder: (id: ID) => void

  addScore: (setId: ID, game: GameKind, value: number) => void
  addTest: (r: Omit<TestResult, 'id' | 'at'>) => void

  setSettings: (patch: Partial<Settings>) => void
  loadSamples: () => number
  importState: (data: Partial<AppState>) => void
  resetAll: () => void
}

function checkImageBudget(state: AppState, setId: ID, cardId: ID, patch: Partial<Card>) {
  const candidate = snapshot(state)
  candidate.sets = state.sets.map(studySet => studySet.id !== setId ? studySet : {
    ...studySet, cards: studySet.cards.map(card => card.id === cardId ? { ...card, ...patch } : card),
  })
  if (new TextEncoder().encode(JSON.stringify(candidate)).length > imageLibraryBudget) {
    throw new Error('Your library is close to its 1.5 MB sync limit. Try a smaller crop or remove an image before adding this one.')
  }
}

function sectionPatch(card: Card, section: CardSection, value?: string): Partial<Card> {
  const sectionValues = { ...card.sectionValues }
  if (value) sectionValues[section.id] = value
  else delete sectionValues[section.id]
  return { sectionValues }
}

const emptyState: AppState = {
  sets: [], folders: [], scores: [], tests: [], days: {},
  settings: DEFAULT_SETTINGS, lastStudied: {},
}

export const useStore = create<AppState & Actions>()(
  persist(
    (set, get) => ({
      ...emptyState,

      /* ---------- sets ---------- */
      createSet: (partial) => {
        const s = { ...blankSet(), ...partial, id: uid() }
        set(st => ({ sets: [s, ...st.sets] }))
        return s.id
      },

      updateSet: (id, patch) =>
        set(st => ({
          sets: st.sets.map(s => (s.id === id ? { ...s, ...patch, updatedAt: Date.now() } : s)),
        })),

      deleteSet: (id) =>
        set(st => ({
          sets: st.sets.filter(s => s.id !== id),
          scores: st.scores.filter(x => x.setId !== id),
          tests: st.tests.filter(x => x.setId !== id),
        })),

      duplicateSet: (id) => {
        const src = get().sets.find(s => s.id === id)
        if (!src) return null
        const copy: StudySet = {
          ...src,
          id: uid(),
          title: `${src.title} (copy)`,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          // A duplicate is a fresh start — carrying scheduling over would lie
          // about how well the user knows the new copy.
          cards: src.cards.map(c => ({ ...freshCard(c), id: uid() })),
        }
        set(st => ({ sets: [copy, ...st.sets] }))
        return copy.id
      },

      /* ---------- cards ---------- */
      addCards: (setId, cards) =>
        set(st => ({
          sets: st.sets.map(s =>
            s.id === setId ? { ...s, cards: [...s.cards, ...cards], updatedAt: Date.now() } : s),
        })),

      updateCard: (setId, cardId, patch) =>
        set(st => ({
          sets: st.sets.map(s =>
            s.id !== setId ? s : {
              ...s, updatedAt: Date.now(),
              cards: s.cards.map(c => (c.id === cardId ? { ...c, ...patch } : c)),
            }),
        })),

      setCardImage: (setId, cardId, side, image) => {
        const state = get()
        const card = state.sets.find(studySet => studySet.id === setId)?.cards.find(card => card.id === cardId)
        if (!card) throw new Error('This card was removed before the image could be saved.')
        const field = imageField[side]
        if (image === card[field]) return
        if (image !== undefined) {
          if (!validCardImage(image)) throw new Error('This picture could not be saved.')
          checkImageBudget(state, setId, cardId, { [field]:image })
        }
        try { state.updateCard(setId, cardId, { [field]:image }) }
        catch {
          // If browser storage fills up, undo the image patch alone.
          try { get().updateCard(setId, cardId, { [field]:card[field] }) }
          catch { /* The previous image is restored in memory. */ }
          throw new Error('Browser storage could not save the image change. Your card text is still in the editor.')
        }
      },

      setSectionValue: (setId, cardId, sectionId, value) => {
        const state = get()
        const studySet = state.sets.find(studySet => studySet.id === setId)
        const section = studySet?.sections?.find(item => item.id === sectionId)
        const card = studySet?.cards.find(item => item.id === cardId)
        if (!section || !card) throw new Error('This card or section was removed before it could be saved.')
        const patch = sectionPatch(card, section, value)
        if (section.type === 'image' && value) {
          if (!validCardImage(value)) throw new Error('This picture could not be saved.')
          checkImageBudget(state, setId, cardId, patch)
        }
        try { state.updateCard(setId, cardId, patch) }
        catch (error) {
          if (section.type !== 'image') throw error
          try { get().updateCard(setId, cardId, { sectionValues:card.sectionValues }) }
          catch { /* The previous image is restored in memory. */ }
          throw new Error('Browser storage could not save the image change. Your other card fields are still in the editor.')
        }
      },

      removeSection: (setId, sectionId) =>
        set(state => ({
          sets: state.sets.map(studySet => {
            if (studySet.id !== setId || !studySet.sections?.some(section => section.id === sectionId)) return studySet
            return {
              ...studySet, updatedAt: Date.now(),
              sections: studySet.sections.filter(section => section.id !== sectionId),
              cards: studySet.cards.map(card => {
                if (card.sectionValues?.[sectionId] === undefined && card.sectionProgress?.[sectionId] === undefined) return card
                const sectionValues = { ...card.sectionValues }
                const sectionProgress = { ...card.sectionProgress }
                delete sectionValues[sectionId]
                delete sectionProgress[sectionId]
                return { ...card, sectionValues, sectionProgress }
              }),
            }
          }),
        })),

      removeCard: (setId, cardId) =>
        set(st => ({
          sets: st.sets.map(s =>
            s.id !== setId ? s : {
              ...s, updatedAt: Date.now(),
              cards: s.cards.filter(c => c.id !== cardId),
            }),
        })),

      toggleStar: (setId, cardId) =>
        set(st => ({
          sets: st.sets.map(s =>
            s.id !== setId ? s : {
              ...s,
              cards: s.cards.map(c => (c.id === cardId ? { ...c, starred: !c.starred } : c)),
            }),
        })),

      reorderCards: (setId, from, to) =>
        set(st => ({
          sets: st.sets.map(s => {
            if (s.id !== setId) return s
            const cards = s.cards.slice()
            const [moved] = cards.splice(from, 1)
            if (!moved) return s
            cards.splice(to, 0, moved)
            return { ...s, cards, updatedAt: Date.now() }
          }),
        })),

      resetProgress: (setId, onlyIds) =>
        set(st => ({
          sets: st.sets.map(s =>
            s.id !== setId ? s : {
              ...s, updatedAt: Date.now(),
              cards: s.cards.map(c =>
                onlyIds && !onlyIds.includes(c.id) ? c : freshCard(c)),
            }),
        })),

      /* ---------- studying ---------- */
      review: (setId, cardId, grade, anki, sectionId) =>
        set(state => {
          const studySet = state.sets.find(item => item.id === setId)
          const card = studySet?.cards.find(item => item.id === cardId)
          if (!studySet || !card) return state
          const now = Date.now()
          let patch: Partial<Card>
          if (sectionId) {
            const section = studySet.sections?.find(item => item.id === sectionId)
            if (!section || !hasSectionContent(card, section)) return state
            const previous = sectionProgress(card, section)
            patch = { sectionProgress: { ...card.sectionProgress, [sectionId]: { ...previous, ...schedule(previous, grade, now, anki) } } }
          } else {
            patch = schedule(card, grade, now, anki)
          }
          return {
            lastStudied: { ...state.lastStudied, [setId]: now },
            sets: state.sets.map(item => item.id !== setId ? item : {
              ...item, cards: item.cards.map(item => item.id === cardId ? { ...item, ...patch } : item),
            }),
          }
        }),

      logStudy: (ms, reviews, correct) =>
        set(st => {
          const k = dayKey()
          const prev = st.days[k] ?? { reviews: 0, correct: 0, ms: 0 }
          return {
            days: {
              ...st.days,
              [k]: { reviews: prev.reviews + reviews, correct: prev.correct + correct, ms: prev.ms + ms },
            },
          }
        }),

      /* ---------- folders ---------- */
      createFolder: (name, color) => {
        const f: Folder = { id: uid(), name, color, createdAt: Date.now() }
        set(st => ({ folders: [...st.folders, f] }))
        return f.id
      },

      updateFolder: (id, patch) =>
        set(st => ({ folders: st.folders.map(f => (f.id === id ? { ...f, ...patch } : f)) })),

      deleteFolder: (id) =>
        set(st => ({
          folders: st.folders.filter(f => f.id !== id),
          // Sets outlive their folder; they just become unfiled.
          sets: st.sets.map(s => (s.folderId === id ? { ...s, folderId: null } : s)),
        })),

      /* ---------- results ---------- */
      addScore: (setId, game, value) =>
        set(st => ({ scores: [{ id: uid(), setId, game, value, at: Date.now() }, ...st.scores].slice(0, 400) })),

      addTest: (r) =>
        set(st => ({ tests: [{ ...r, id: uid(), at: Date.now() }, ...st.tests].slice(0, 200) })),

      /* ---------- meta ---------- */
      setSettings: (patch) => set(st => ({ settings: { ...st.settings, ...patch } })),

      /** Copy the demo library in, skipping anything already added. */
      loadSamples: () => {
        const existing = new Set(get().sets.map(s => s.title))
        const fresh = seedSets().filter(s => !existing.has(s.title))
        if (!fresh.length) return 0
        const folderIds = new Set(fresh.map(s => s.folderId).filter(Boolean) as string[])
        set(st => ({
          sets: [...fresh, ...st.sets],
          folders: [
            ...st.folders,
            ...seedFolders().filter(f => folderIds.has(f.id) && !st.folders.some(x => x.id === f.id)),
          ],
        }))
        return fresh.length
      },

      importState: (data) =>
        set(st => ({
          sets: data.sets ?? st.sets,
          folders: data.folders ?? st.folders,
          scores: data.scores ?? st.scores,
          tests: data.tests ?? st.tests,
          days: data.days ?? st.days,
          settings: { ...st.settings, ...(data.settings ?? {}) },
        })),

      resetAll: () => set({ ...emptyState }),
    }),
    {
      name: session ? 'quizbuddy:account-state' : guestKey,
      // Account snapshots and pending edits have their own revision-aware storage.
      storage: session
        ? { getItem: () => null, setItem: () => {}, removeItem: () => {} }
        : guestStorage,
      partialize: ({ sets, folders, scores, tests, days, settings, lastStudied }) =>
        ({ sets, folders, scores, tests, days, settings, lastStudied }),
      version: 2,
      /**
       * v1 dropped the sample sets into everyone's library on first load. They
       * live on the demo page now, so clear the ones nobody touched — anything
       * studied, starred, or edited is the user's own work and stays put.
       */
      migrate: (persisted, from) => {
        const p = (persisted ?? {}) as Partial<AppState>
        if (from >= 2 || !p.sets?.length) return p

        const bySampleTitle = new Map(seedSets().map(x => [x.title, x]))
        p.sets = p.sets.filter(set => {
          const sample = bySampleTitle.get(set.title)
          if (!sample) return true
          const cards = set.cards ?? []
          if (cards.length !== sample.cards.length) return true
          return cards.some(c => c.seen > 0 || c.due !== null || c.starred)
        })

        // Drop the sample folders too, unless a surviving set still needs one.
        const stillUsed = new Set(p.sets.map(x => x.folderId))
        p.folders = (p.folders ?? [])
          .filter(f => !f.id.startsWith('seed-folder-') || stillUsed.has(f.id))
        return p
      },
      // Recompute cached mastery on load so a schema tweak can't leave stale badges.
      merge: (persisted, current) => {
        const initial = session && { ...session.library, settings: { ...DEFAULT_SETTINGS, ...device, ...session.library.preferences, onboarded: true } }
        const p = (persisted ?? initial ?? {}) as Partial<AppState>
        const merged = { ...current, ...p, settings: { ...DEFAULT_SETTINGS, ...(p.settings ?? {}) } }
        // Older saves stored a single Anthropic key; fold it into the keyring.
        const st = merged.settings
        st.aiKeys = { ...(st.aiKeys ?? {}) }
        if (st.apiKey && !st.aiKeys.anthropic) st.aiKeys.anthropic = st.apiKey
        merged.sets = (merged.sets ?? []).map(s => ({
          ...s,
          cards: (s.cards ?? []).map(c => {
            // Decks generated before LaTeX was normalised still carry raw
            // markup; delatex leaves anything else exactly as written.
            const term = delatex(c.term)
            const def = delatex(c.def)
            const hint = c.hint ? delatex(c.hint) : c.hint
            return { ...c, term, def, hint, mastery: masteryOf(c) }
          }),
        }))
        return merged
      },
    },
  ),
)

/* ---------- selectors ---------- */
export const useSet = (id: ID | null) =>
  useStore(s => (id ? s.sets.find(x => x.id === id) ?? null : null))

export const useSettings = () => useStore(s => s.settings)
