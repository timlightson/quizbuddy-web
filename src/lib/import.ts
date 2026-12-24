import type { Card } from './types'
import { blankCard } from './factory'

export type RowSep = 'newline' | 'semicolon' | 'blankline'
export type ColSep = 'tab' | 'comma' | 'dash' | 'equals' | 'colon'

export const COL_SEP_CHAR: Record<ColSep, string> = {
  tab: '\t', comma: ',', dash: ' - ', equals: '=', colon: ':',
}

export interface ParseOptions {
  row: RowSep
  col: ColSep
  swap: boolean
}

export const DEFAULT_PARSE: ParseOptions = { row: 'newline', col: 'tab', swap: false }

function splitRows(text: string, sep: RowSep): string[] {
  if (sep === 'semicolon') return text.split(';')
  if (sep === 'blankline') return text.split(/\n\s*\n/)
  return text.split(/\r?\n/)
}

/** Where a separator first appears. Dashes come in three lengths; a colon inside 10:30 isn't one. */
const SEP_PATTERN: Record<ColSep, RegExp> = {
  tab: /\t/, comma: /,/, dash: /\s+[-–—]\s+|—/, equals: /=/, colon: /:(?!\d)/,
}

/**
 * Split a row on the first occurrence of the separator only — definitions
 * routinely contain commas and colons, and eating them loses content.
 */
function splitCols(row: string, sep: ColSep): [string, string] | null {
  const m = SEP_PATTERN[sep].exec(row)
  return m ? [row.slice(0, m.index), row.slice(m.index + m[0].length)] : null
}

/** Spreadsheet rows: quoted cells may hold separators, line breaks and "" quotes. */
function splitQuoted(text: string, sep: ',' | '\t'): [string, string][] {
  const rows: [string, string][] = []
  let cells: string[] = [], i = 0
  while (i <= text.length) {
    const quoted = cells.length < 2 && text[i] === '"'
      ? /^"((?:[^"]|"")*)"[ ]*(?=[,\t\r\n]|$)/.exec(text.slice(i)) : null
    if (quoted) { cells.push(quoted[1].replace(/""/g, '"')); i += quoted[0].length }
    else {
      let end = i
      while (end < text.length && text[end] !== sep && text[end] !== '\n') end++
      cells.push(text.slice(i, end).replace(/\r$/, '')); i = end
    }
    if (text[i] === '\r') i++
    if (text[i] === sep) { i++; continue }
    if (cells.length > 1) rows.push([cells[0], cells.slice(1).join(sep)])
    cells = []; i++
  }
  return rows
}

const isHeader = (term: string, def: string) =>
  /^(term|front|word|question)s?$/i.test(term) && /^(definition|back|meaning|answer)s?$/i.test(def)

export function parsePairs(text: string, opts: ParseOptions): Card[] {
  const quoted = opts.row === 'newline' && (opts.col === 'comma' || opts.col === 'tab') && text.includes('"')
  const rows = quoted
    ? splitQuoted(text, opts.col === 'tab' ? '\t' : ',')
    : splitRows(text, opts.row).map(r => splitCols(r.trim(), opts.col))
  const out: Card[] = []
  rows.forEach((cols, n) => {
    if (!cols) return
    let [term, def] = cols.map(c => c.trim())
    if (!term || !def || (n === 0 && isHeader(term, def))) return
    if (opts.swap) [term, def] = [def, term]
    out.push(blankCard(term, def))
  })
  return out
}

/** Preview count without building card objects. */
export function countPairs(text: string, opts: ParseOptions): number {
  return parsePairs(text, opts).length
}

/**
 * Guess the column separator so paste-from-anywhere usually just works.
 *
 * Tabs and spaced dashes are almost never part of a term, so they win when
 * nearly every line has one. Otherwise it's whichever comes first on the line:
 * "Osmosis: movement of water, across a membrane" is a colon list.
 */
export function detectOptions(text: string): ParseOptions {
  const lines = text.split(/\r?\n/).filter(l => l.trim()).slice(0, 25)
  if (!lines.length) return DEFAULT_PARSE
  const pick = (col: ColSep): ParseOptions => ({ row: 'newline', col, swap: false })
  const share = (test: (l: string) => boolean) => lines.filter(test).length / lines.length

  if (share(l => SEP_PATTERN.tab.test(l)) >= 0.6) return pick('tab')
  if (share(l => /^\s*"[^"]*"\s*,/.test(l)) >= 0.5) return pick('comma')
  if (share(l => SEP_PATTERN.dash.test(l)) >= 0.9) return pick('dash')

  const first = (l: string) => (['dash', 'comma', 'equals', 'colon'] as const)
    .map(sep => ({ sep, at: l.search(SEP_PATTERN[sep]) }))
    .filter(x => x.at > 0).sort((a, b) => a.at - b.at)[0]?.sep
  const firsts = lines.map(first)
  for (const sep of ['dash', 'colon', 'equals', 'comma'] as const) {
    if (firsts.filter(f => f === sep).length >= lines.length * 0.6) return pick(sep)
  }
  return DEFAULT_PARSE
}

export function toTSV(cards: Card[]): string {
  return cards.map(c => `${c.term}\t${c.def}`).join('\n')
}

export function toCSV(cards: Card[]): string {
  const esc = (s: string) => `"${s.replace(/"/g, '""')}"`
  return ['term,definition', ...cards.map(c => `${esc(c.term)},${esc(c.def)}`)].join('\n')
}


/** Read a text-ish file and parse it as term/definition pairs, no model needed. */
export async function pairsFromFile(file: File): Promise<{ cards: Card[]; opts: ParseOptions }> {
  const text = await file.text()
  const opts = detectOptions(text)
  return { cards: parsePairs(text, opts), opts }
}
