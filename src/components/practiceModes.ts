import { ITarget, ILayers, IPen, IChat, IChart, IBrain, IList, IImage, ICopy, ISearch, IGame } from './Icons'

export const PRACTICE_MODES = [
  { key:'repair', name:'Mistake Lab', sub:'Recover cards you’ve missed', group:'Deep study', icon:ITarget, color:'#df6654' },
  { key:'mix', name:'Mixed Review', sub:'Switch between your decks', group:'Deep study', icon:ILayers, color:'#487bd2' },
  { key:'blank', name:'Fill the Blank', sub:'Recall the missing detail', group:'Deep study', icon:IPen, color:'#b95089' },
  { key:'teach', name:'Teach Back', sub:'Explain it in your own words', group:'Deep study', icon:IChat, color:'#278b7a' },
  { key:'confidence', name:'Confidence Check', sub:'Find the answers you overestimate', group:'Deep study', icon:IChart, color:'#7770d6' },
  { key:'dump', name:'Brain Dump', sub:'Write what you remember', group:'Deep study', icon:IBrain, color:'#a35cb9' },
  { key:'contrast', name:'Side by Side', sub:'Tell similar terms apart', group:'Deep study', icon:ICopy, color:'#3b8a9a' },
  { key:'sequence', name:'Put in Order', sub:'Rebuild a process step by step', group:'Visual & process', icon:IList, color:'#b9742c' },
  { key:'diagram', name:'Diagram Lab', sub:'Hide and recall diagram labels', group:'Visual & process', icon:IImage, color:'#4b7ec7' },
  { key:'swap', name:'Spot the Swap', sub:'Catch and fix mismatched cards', group:'Games', icon:ISearch, color:'#588844' },
  { key:'quest', name:'Recall Quest', sub:'Clear rooms by typing answers', group:'Games', icon:IGame, color:'#8b54d2' },
] as const
export type PracticeMode = typeof PRACTICE_MODES[number]['key']
