import type { AppState, Settings } from './types'

export type Library = Omit<AppState, 'settings'> & { preferences: ReturnType<typeof preferences> }
export interface Snapshot { revision: number; library: Library }
export interface Session extends Snapshot { username: string; token: string }

export function preferences(s: Settings) {
  const {theme, grading, dailyGoal, ttsEnabled, ttsRate, autoAdvance, askWith, soundEnabled, newPerSession} = s
  return {theme, grading, dailyGoal, ttsEnabled, ttsRate, autoAdvance, askWith, soundEnabled, newPerSession}
}

export function snapshot(s: AppState): Library {
  const {sets, folders, tests, scores, days, lastStudied} = s
  return {sets, folders, tests, scores, days, lastStudied, preferences: preferences(s.settings)}
}

export function deviceSettings(s: Settings) {
  const {aiKeys, aiModel, aiProvider, aiBaseUrl, apiKey} = s
  return {aiKeys, aiModel, aiProvider, aiBaseUrl, apiKey}
}

export const sessionKey = 'quizbuddy:session'
export const session: Session | null = JSON.parse(sessionStorage.getItem(sessionKey) || 'null')
export const deviceKey = (username: string) => 'quizbuddy:ai:' + username
export const device = session ? JSON.parse(localStorage.getItem(deviceKey(session.username)) || '{}') : {}
