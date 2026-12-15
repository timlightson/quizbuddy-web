import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { validCardImage } from '../lib/cardImages'
import { Modal } from './ui'

export default function CardPicture({image, label, className = '', onEnlarge}: {
  image?: string; label: string; className?: string; onEnlarge?: (expanded: boolean) => void
}) {
  const [expanded, setExpanded] = useState<string>()
  const trigger = useRef<HTMLButtonElement>(null)
  const preview = useRef<HTMLImageElement>(null)
  const close = useCallback(() => {
    setExpanded(undefined)
    onEnlarge?.(false)
    trigger.current?.focus()
  }, [onEnlarge])
  useEffect(() => {
    if (expanded) preview.current?.focus()
  }, [expanded])

  if (!validCardImage(image)) return null
  return <>
    <button ref={trigger} type="button" className={`card-picture ${className}`}
      aria-label={`Enlarge ${label.toLowerCase()}`} onClick={event => {
        event.stopPropagation()
        setExpanded(image)
        onEnlarge?.(true)
      }}>
      <img src={image} alt={label} loading="lazy" decoding="async"/>
    </button>
    {expanded === image && createPortal(
      <div onClick={event => event.stopPropagation()} onPaste={event => event.stopPropagation()}>
        <Modal title={label} onClose={close} wide>
          <img ref={preview} tabIndex={-1} className="card-picture-full" src={image} alt={label}/>
        </Modal>
      </div>, document.body,
    )}
  </>
}
