/**
 * Deterministic cover colour, so a set always looks the same without storing it.
 *
 * One hue per set rather than a two-colour gradient: the colour is how you
 * recognise a set at a glance, in its cover, its page header and the sidebar.
 * Each is the brightest version of its hue that still keeps white text above
 * 4.5:1 (WCAG AA), so titles stay readable on every cover in both themes.
 */
const COVERS = [
  '#6962cd', // indigo
  '#1d7c79', // teal
  '#b4532a', // rust
  '#b1489c', // plum
  '#367d50', // forest
  '#2a74b4', // ocean
  '#c73d5d', // wine
  '#96661f', // bronze
]

function hash(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

export function tint(seed: string): string {
  return COVERS[hash(seed) % COVERS.length]
}

/**
 * The cover's full background: its colour, lit softly from the top right and
 * shaded toward the bottom where the title sits, which only adds contrast.
 */
export function gradient(seed: string): string {
  return [
    'radial-gradient(130% 100% at 100% 0%, rgb(255 255 255 / .14), transparent 55%)',
    'linear-gradient(to top, rgb(0 0 0 / .16), transparent 70%)',
    tint(seed),
  ].join(', ')
}

/** Two letters for a set swatch, skipping filler words. */
export function initials(title: string): string {
  const words = title
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w && !['the', 'a', 'an', 'of', 'and'].includes(w.toLowerCase()))
  if (!words.length) return '??'
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return (words[0][0] + words[1][0]).toUpperCase()
}
