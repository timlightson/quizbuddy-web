import { ITarget, ILayers, IPen, IChat, IChart, IBrain, ICopy, ISearch, IGame } from './Icons'

export const PRACTICE_MODES = [
  { key:'blank', name:'Fill the Blank', sub:'Recall the missing detail', icon:IPen, color:'#b95089' },
  { key:'deep', name:'Deep Study', sub:'Build a focused practice round', icon:IBrain, color:'#278b7a' },
  { key:'swap', name:'Spot the Swap', sub:'Catch and fix mismatched cards', icon:ISearch, color:'#588844' },
  { key:'quest', name:'Recall Quest', sub:'Clear rooms by recalling answers', icon:IGame, color:'#8b54d2' },
] as const

export const DEEP_TECHNIQUES = [
  { key:'repair', name:'Mistake Lab', sub:'Retry cards you’ve missed.', icon:ITarget },
  { key:'teach', name:'Teach Back', sub:'Explain a concept and compare with your card.', icon:IChat },
  { key:'confidence', name:'Confidence Check', sub:'Rate your confidence before answering.', icon:IChart },
  { key:'dump', name:'Brain Dump', sub:'Recall a batch of ideas in your own words.', icon:IBrain },
  { key:'contrast', name:'Side by Side', sub:'Explain how two related cards differ.', icon:ICopy },
] as const

export const MIXED_REVIEW = { key:'mix', name:'Mixed Review', icon:ILayers } as const

export type PracticeMode = typeof PRACTICE_MODES[number]['key']
export type DeepTechnique = typeof DEEP_TECHNIQUES[number]['key']
