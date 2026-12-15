import { useRef, useState, type ClipboardEvent } from 'react'
import CardPicture from './CardPicture'
import { IImage } from './Icons'
import { AutoText } from './ui'
import { imageInputAccept, prepareCardImage, validCardImage } from '../lib/cardImages'

export default function CardSideEditor({ label, number, text, image, onText, onImage, onTemplate }: {
  label: string; number: number; text?: string; image?: string
  onText?: (text: string) => void; onImage: (image?: string) => void; onTemplate?: () => void
}) {
  const picker = useRef<HTMLInputElement>(null)
  const preparing = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const hasImage = validCardImage(image)

  async function attach(file: File) {
    if (preparing.current) return
    preparing.current = true
    setBusy(true)
    setError('')
    try { onImage(await prepareCardImage(file)) }
    catch (error) { setError(error instanceof Error ? error.message : 'The image could not be saved.') }
    finally { preparing.current = false; setBusy(false) }
  }

  function paste(event: ClipboardEvent<HTMLDivElement>) {
    const file = Array.from(event.clipboardData.items).find(item => item.kind === 'file' && item.type.startsWith('image/'))?.getAsFile()
      ?? Array.from(event.clipboardData.files).find(item => item.type.startsWith('image/'))
    if (!file) return
    event.preventDefault()
    void attach(file)
  }

  return <div className="card-side-editor" onPaste={paste}>
    {onText
      ? <AutoText className="cell-input" placeholder={label} aria-label={`Card ${number} ${label.toLowerCase()}`}
          value={text ?? ''} onChange={event => onText(event.target.value)}/>
      : <div className="fw6 fs13">{label}</div>}
    <CardPicture image={image} label={`${label} image`} className="editor-picture"/>
    <input ref={picker} type="file" accept={imageInputAccept} hidden aria-label={`Choose ${label.toLowerCase()} image`}
      onChange={event => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (file) void attach(file)
      }}/>
    <div className="row g4 wrap-flex">
      <button type="button" className="btn btn-sm btn-ghost" disabled={busy} onClick={() => picker.current?.click()}
        aria-label={`${hasImage ? 'Replace' : 'Add'} ${label.toLowerCase()} image on card ${number}`}
        title={onText ? 'Paste a screenshot into the text field or on this button' : 'Focus this button and paste a screenshot, or choose a file'}>
        <IImage size={14}/> {busy ? 'Preparing image…' : hasImage ? 'Replace' : 'Add image'}
      </button>
      {hasImage && <button type="button" className="btn btn-sm btn-ghost" disabled={busy}
        aria-label={`Remove ${label.toLowerCase()} image on card ${number}`}
        onClick={() => {
          setError('')
          try { onImage(undefined) }
          catch (error) { setError(error instanceof Error ? error.message : 'The image could not be removed.') }
        }}>Remove</button>}
      {onTemplate && <button type="button" className="btn btn-sm btn-ghost" onClick={onTemplate}>Anatomy template</button>}
    </div>
    {error && <p className="hint card-image-error" role="alert">{error}</p>}
  </div>
}
