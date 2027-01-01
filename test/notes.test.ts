import { test } from 'node:test'
import assert from 'node:assert/strict'
import { declared, listed, strip, type Note } from '../tools/typescript/notes.ts'

const read = (code: string): { notes: string[]; code: string } => {
  const notes: Note[] = []
  const left = strip('src/a.ts', code, notes)
  return { notes: notes.map((n) => `${n.where}: ${n.text}`), code: left }
}

test('a comment over several lines stays one note under the name it is about', () => {
  const { notes, code } = read(
    'class Deck {\n  // one picture,\n  // kept for ever\n  constructor(a) {\n    if (a) this.b = a // the first\n  }\n}\n',
  )
  assert.deepEqual(notes, ['Deck.constructor: one picture, kept for ever', 'Deck.constructor: the first'])
  assert.ok(!code.includes('//'))
})

test('a word of the language is never the name of a note', () => {
  for (const code of ['if (a) b()', 'for (const a of b) c()', 'return a', 'import a from "b"', 's("x")'])
    assert.equal(declared(code), '', code)
  assert.equal(declared('constructor(a) {'), 'constructor')
  assert.equal(declared('const wide = 2'), 'wide')
  assert.equal(declared('this.pool = []'), 'pool')
  assert.equal(declared('vec3 tint(vec3 c) {'), 'tint')
})

test('comments leave a shader, its slots and addresses stay', () => {
  const shader = [
    'const SKIN = `uniform float uWet; // how wet',
    '//TOP',
    '// the tone of it',
    'vec3 tone(vec3 c) { return c; }`',
    'const ONE = `void main() {\\n//CUT\\n gl_FragColor = vec4(1.); }`, SITE = `https://a.b uniform`\n',
  ].join('\n')
  const { notes, code } = read(shader)
  assert.deepEqual(
    notes,
    ['uWet: how wet', 'tone: the tone of it'].map((n) => n.replace('uWet', 'SKIN')),
  )
  assert.ok(code.includes('uniform float uWet;\n//TOP\nvec3 tone'))
  assert.ok(code.includes('//CUT\\n gl_FragColor'))
  assert.ok(code.includes('https://a.b uniform'))
})

test('one name has one entry, and a heading without notes is left out', () => {
  const note = (where: string, text: string, title = false): Note => ({ file: 'a', where, text, title, fixed: false })
  const list = listed([note('', 'strikes', true), note('', 'hits', true), note('a', 'one'), note('a', 'two')], (t) => t)
  assert.equal(list, '### Hits\n\n- `a`:\n  - one\n  - two')
})
