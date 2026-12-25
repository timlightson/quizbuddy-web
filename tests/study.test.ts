import test from 'node:test'
import assert from 'node:assert/strict'
import { DAY, asksForTerm, gradeAnswer, schedule } from '../src/lib/srs'
import { detectOptions, parsePairs, toCSV } from '../src/lib/import'
import { blankCard } from '../src/lib/factory'

const auto = (text: string) => parsePairs(text, detectOptions(text)).map(c => [c.term, c.def])

test('typos are forgiven, different answers are not', () => {
  for (const mode of ['normal', 'lenient', 'strict'] as const) {
    for (const [given, want] of [
      ['efferent neuron', 'afferent neuron'], ['adduction', 'abduction'], ['hypertonic', 'hypotonic'],
      ['constitution 1788', 'constitution 1789'], ['intracellular', 'intercellular'],
    ]) assert.equal(gradeAnswer(given, want, mode), 'wrong', `${given} / ${want} (${mode})`)
  }
  assert.equal(gradeAnswer('mitochondrian', 'Mitochondrion', 'normal'), 'close')
  assert.equal(gradeAnswer('photosynthisis', 'photosynthesis', 'strict'), 'close')
  assert.equal(gradeAnswer('the ribosome', 'Ribosome', 'normal'), 'correct')
  assert.equal(gradeAnswer('to follow', 'to follow / to continue', 'normal'), 'correct')
})

test('long definitions are prompts, short ones can be typed', () => {
  assert.equal(asksForTerm('Site of protein synthesis; reads mRNA to build polypeptides'), true)
  assert.equal(asksForTerm('to follow / to continue'), false)
})

test('cramming holds the date, spaced reviews move it', () => {
  const t0 = 1_800_000_000_000
  let c = blankCard('a', 'b')
  const answer = (grade: 'again' | 'good', at: number) => { c = { ...c, ...schedule(c, grade, at) } }
  for (let i = 0; i < 6; i++) answer('good', t0 + i * 10_000)
  assert.deepEqual([c.interval, c.due, c.seen, c.correct], [1, t0 + DAY, 6, 6])
  answer('good', t0 + DAY)
  assert.equal(c.interval, 6)
  answer('good', t0 + 7 * DAY)
  assert.equal(c.interval, 15)
  // A miss always counts, and winning it back twice in one sitting is still due tomorrow.
  const t1 = t0 + 8 * DAY
  answer('again', t1); assert.equal(c.interval, 0)
  answer('good', t1 + 20_000); answer('good', t1 + 40_000); answer('good', t1 + 60_000)
  assert.deepEqual([c.interval, c.recovery, c.due], [1, 0, t1 + 20_000 + DAY])
})

test('import picks the right separator', () => {
  assert.deepEqual(auto('Osmosis: movement of water, across a membrane\nDiffusion: spreading out, high to low'),
    [['Osmosis', 'movement of water, across a membrane'], ['Diffusion', 'spreading out, high to low']])
  for (const dash of [' - ', ' – ', ' — ', '—']) {
    assert.deepEqual(auto(`Cell${dash}basic unit, of life\nATP${dash}energy, for cells`),
      [['Cell', 'basic unit, of life'], ['ATP', 'energy, for cells']], dash)
  }
  assert.deepEqual(auto('Paris, France\nRome, Italy'), [['Paris', 'France'], ['Rome', 'Italy']])
  assert.deepEqual(auto('Marbury v. Madison, 1803 - judicial review\nT-cell - immune cell'),
    [['Marbury v. Madison, 1803', 'judicial review'], ['T-cell', 'immune cell']])
  assert.deepEqual(auto('a=1\nb=2'), [['a', '1'], ['b', '2']])
  assert.deepEqual(auto('one\ttwo, three: four'), [['one', 'two, three: four']])
})

test('CSV survives an export and re-import', () => {
  const cards = [blankCard('Say "hi", twice', 'a, b\nand "c"'), blankCard('Plain', 'x: y')]
  assert.deepEqual(auto(toCSV(cards)), cards.map(c => [c.term, c.def]))
  assert.deepEqual(auto('term,definition\r\n"a, b",c\r\nd,"e, f"\r\n'), [['a, b', 'c'], ['d', 'e, f']])
})
