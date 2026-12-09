import { useEffect, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { StudyHead, useSessionLog } from '../components/study'
import type { StudySet } from '../lib/types'
import { useStore } from '../lib/store'
import { normalize } from '../lib/srs'
import type { StudyItem } from '../lib/practice'
import { clamp, shuffle } from '../lib/utils'

type Point = { x: number; y: number }
type Cover = Point & { width: number; height: number; id: string }

export default function DiagramLab({set, items}: {set: StudySet; items: StudyItem[]}) {
  const [file, setFile] = useState<File>()
  const [image, setImage] = useState('')
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [label, setLabel] = useState('')
  const [covers, setCovers] = useState<Cover[]>([])
  const [anchor, setAnchor] = useState<Point>()
  const [cursor, setCursor] = useState<Point>({x:50,y:50})
  const [round, setRound] = useState<Cover[]>([])
  const [position, setPosition] = useState(0)
  const [typed, setTyped] = useState('')
  const [correct, setCorrect] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const review = useStore(s => s.review)
  const record = useSessionLog()
  const studying = round.length > 0
  const cover = round[position]
  const answer = items.find(item => item.card.id === cover?.id)?.card.term

  useEffect(() => {
    if (!file) return
    const url = URL.createObjectURL(file)
    setImage(url)
    return () => URL.revokeObjectURL(url)
  },[file])

  function mark(point: Point) {
    if (!label || !ready) return
    if (!anchor) {setAnchor(point);return}
    const width = Math.abs(point.x - anchor.x)
    const height = Math.abs(point.y - anchor.y)
    if (width < 1 || height < 1) return
    setCovers([...covers,{id:label,x:Math.min(point.x,anchor.x),y:Math.min(point.y,anchor.y),width,height}])
    setAnchor(undefined);setLabel('')
  }

  function click(e: MouseEvent<HTMLButtonElement>) {
    if (e.detail === 0) {mark(cursor); return}
    const bounds = e.currentTarget.getBoundingClientRect()
    mark({x:clamp((e.clientX - bounds.left) / bounds.width * 100,0,100),
      y:clamp((e.clientY - bounds.top) / bounds.height * 100,0,100)})
  }
  function move(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key === 'Escape') {setAnchor(undefined);return}
    const delta = ({ArrowLeft:[-1,0], ArrowRight:[1,0], ArrowUp:[0,-1], ArrowDown:[0,1]} as Record<string, number[]>)[e.key]
    if (!delta) return
    e.preventDefault()
    const step = e.shiftKey ? 5 : 1
    setCursor(point => ({x:clamp(point.x + delta[0] * step,0,100), y:clamp(point.y + delta[1] * step,0,100)}))
  }
  function start() {
    setRound(shuffle(covers));setPosition(0);setTyped('');setCorrect(0);setRevealed(false)
  }
  function advance(ok: boolean) {
    if (!cover) return
    review(set.id,cover.id,ok ? 'good' : 'again')
    record(ok)
    if (ok) setCorrect(n => n + 1)
    setPosition(n => n + 1);setRevealed(false);setTyped('')
  }
  const masks = studying ? round : covers
  const art = <><img src={image} alt="Your study diagram" onLoad={() => setReady(true)}
    onError={() => {setReady(false);setError('This image could not be opened. Try another PNG, JPEG, WebP, or GIF.')}}/>
    {ready && masks.map(mask => (mask.id !== cover?.id || !revealed) && <span key={mask.id}
      className={cover?.id === mask.id ? 'diagram-mask active' : 'diagram-mask'} style={{
        left:`${mask.x}%`,top:`${mask.y}%`,width:`${mask.width}%`,height:`${mask.height}%`,
      }}>{cover?.id === mask.id ? '?' : ''}</span>)}</>
  return <div className="study-shell">
    <StudyHead title={set.title} subtitle="Diagram Lab" value={position} max={round.length || covers.length || 1} setId={set.id}/>
    <div className="study-body"><div className="study-center"><div className="card card-pad">
      {!studying ? <>
        <h1 className="h2 mb8">Cover the labels</h1>
        <p className="hint mb12">Upload a labeled diagram, choose a term from your deck, then mark opposite corners around its label. The image and covers stay in this session.</p>
        <label className="label" htmlFor="diagram-upload">Image file</label>
        <input className="mb12" id="diagram-upload" type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={e => {
          const next = e.target.files?.[0]
          if (!next) return
          if (!['image/png','image/jpeg','image/webp','image/gif'].includes(next.type) || next.size > 12 * 1024 * 1024) {
            setError('Choose a PNG, JPEG, WebP, or GIF up to 12 MB.');return
          }
          setFile(next);setReady(false);setError('');setCovers([]);setAnchor(undefined);setLabel('')
        }}/>
        {error && <div className="hint mb12" role="alert">{error}</div>}
        {image && <>
          <label className="label" htmlFor="diagram-term">Term to cover</label>
          <select className="select mb12" id="diagram-term" value={label} onChange={e => {setLabel(e.target.value);setAnchor(undefined)}}>
            <option value="">Choose a term</option>
            {items.filter(({card}) => !covers.some(mask => mask.id === card.id)).map(({card}) => <option key={card.id} value={card.id}>{card.term}</option>)}
          </select>
          {label && <p className="hint mb8">{anchor ? 'Mark the opposite corner.' : 'Mark the first corner.'} Keyboard: arrow keys move the crosshair, Enter marks a corner.</p>}
          <button type="button" className="diagram-board editor" aria-label="Mark a diagram label" disabled={!label || !ready} onClick={click} onKeyDown={move}>
            {art}
            {anchor && <span className="diagram-pin" style={{left:`${anchor.x}%`,top:`${anchor.y}%`}}/>}
            <span className="diagram-cursor" style={{left:`${cursor.x}%`,top:`${cursor.y}%`}}>+</span>
          </button>
          <div className="row g8 wrap-flex mt12">
            <button className="btn btn-accent" disabled={!covers.length || !ready} onClick={start}>Study {covers.length || ''} {covers.length === 1 ? 'label' : 'labels'}</button>
            {covers.length > 0 && <button className="btn" onClick={() => {setCovers(covers.slice(0,-1));setAnchor(undefined)}}>Undo last cover</button>}
          </div>
        </>}
      </> : cover ? <>
        <h1 className="h2 mb12">Name the highlighted label</h1>
        <div className="diagram-board mb16">{art}</div>
        {!revealed ? <form onSubmit={e => {e.preventDefault();setRevealed(true)}}>
          <input key={position} className="input mb12" autoFocus aria-label="Diagram label" autoComplete="off" value={typed}
            onChange={e => setTyped(e.target.value)}/>
          <div className="row g8 wrap-flex">
            <button className="btn btn-accent" disabled={!typed.trim()}>Check label</button>
            <button className="btn" type="button" onClick={() => setRevealed(true)}>Show label</button>
          </div>
        </form> : <>
          <div className="practice-answer mb12" aria-live="polite"><strong>{answer}</strong>{typed && <p className="hint">You wrote: {typed}</p>}</div>
          <div className="row g8 wrap-flex">
            <button className="btn btn-accent" onClick={() => advance(normalize(typed) === normalize(answer ?? ''))}>Next label</button>
            {typed.trim() && normalize(typed) !== normalize(answer ?? '') && <button className="btn" onClick={() => advance(true)}>Count my answer</button>}
          </div>
        </>}
      </> : <>
        <h1 className="h2 mb12">{correct} of {round.length} labels recalled</h1>
        <div className="row g8 wrap-flex">
          <button className="btn btn-accent" onClick={start}>Study again</button>
          <button className="btn" onClick={() => {setRound([]);setPosition(0)}}>Edit covers</button>
        </div>
      </>}
    </div></div></div>
  </div>
}
