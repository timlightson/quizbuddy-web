import type { Card } from './types'

export type CardSide = 'term' | 'def'
export const imageField = { term: 'termImage', def: 'defImage' } as const

export const imageFileTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']
export const imageInputAccept = imageFileTypes.join(',')
const maxInputBytes = 16 * 1024 * 1024
const maxEncodedLength = 64_000

// Card pictures use the same private library snapshots as card text. Allow
// some space below the account service's 1.5 MB request cap for future reviews.
export const imageLibraryBudget = 1_375_000

export function validCardImage(value: unknown): value is string {
  return typeof value === 'string' && value.length <= maxEncodedLength &&
    /^data:image\/(?:webp|jpeg|png);base64,[a-z0-9+/]+={0,2}$/i.test(value)
}

export function hasCardSide(card: Card, side: CardSide) {
  return Boolean(card[side].trim()) || validCardImage(card[imageField[side]])
}

export function anatomyDefinition(definition: string) {
  const missing = ['Find', 'Origin', 'Insertion', 'Action', 'Nerve']
    .filter(label => !new RegExp(`^\\s*${label}\\s*:`, 'im').test(definition))
    .map(label => `${label}: `)
  if (!missing.length) return definition
  const separator = !definition || definition.endsWith('\n\n') ? '' : definition.endsWith('\n') ? '\n' : '\n\n'
  return definition + separator + missing.join('\n')
}

export async function prepareCardImage(file: File): Promise<string> {
  if (!imageFileTypes.includes(file.type)) throw new Error('Choose a PNG, JPEG, WebP, or GIF image.')
  if (file.size > maxInputBytes) throw new Error('Choose an image under 16 MB or crop your screenshot first.')
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    try { await image.decode() }
    catch { throw new Error('This picture could not be opened. Try saving it as a PNG or JPEG.') }
    const {naturalWidth, naturalHeight} = image
    if (!naturalWidth || !naturalHeight || naturalWidth * naturalHeight > 50_000_000) {
      throw new Error('This image is too large to process. Crop it or reduce its dimensions first.')
    }
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d')
    if (!context) throw new Error('This browser could not process the picture.')
    for (const size of [1080, 900, 720, 560]) {
      const scale = Math.min(1, size / Math.max(naturalWidth, naturalHeight))
      canvas.width = Math.max(1, Math.round(naturalWidth * scale))
      canvas.height = Math.max(1, Math.round(naturalHeight * scale))
      context.drawImage(image, 0, 0, canvas.width, canvas.height)
      const webp = canvas.toDataURL('image/webp', 0.82)
      const encoded = webp.startsWith('data:image/webp;') ? webp : canvas.toDataURL('image/jpeg', 0.82)
      if (validCardImage(encoded)) return encoded
    }
    throw new Error('This picture could not be made small enough to sync. Try cropping it.')
  } finally {
    URL.revokeObjectURL(url)
  }
}
