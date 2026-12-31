// Shaders in turns and by their text.
import test from 'node:test'
import assert from 'node:assert/strict'
import { Ahead, Turns } from '../src/view/ahead.js'
import { naming, titled } from '../src/fighter/shared/glsl.js'

const DONE = 0x91b1
const fake = () => { const log = [], done = new Set(); return { log, done, linkProgram: (p) => log.push('link ' + p), getProgramParameter: (p, what) => (what === DONE ? done.has(p) : 'about ' + p), useProgram: (p) => log.push('use ' + p), deleteProgram: (p) => log.push('drop ' + p) } }

test('one thread stays free: no more programs than there is room for are built at the same time', () => {
  const c = fake(); let again = null; const t = new Turns(c, (f) => { again = f }); c.linkProgram('a'); c.linkProgram('b'); c.linkProgram('c'); assert.deepEqual(c.log, ['link a', 'link b', 'link c'])          // during the start all at once
  t.room = 2; for (const p of ['d', 'e', 'f', 'g']) c.linkProgram(p); assert.deepEqual(c.log.slice(3), ['link d', 'link e'])
  assert.equal(c.getProgramParameter('f', DONE), false); assert.equal(c.getProgramParameter('d', DONE), false)
  again(); assert.equal(c.log.length, 5); c.done.add('d'); again(); assert.deepEqual(c.log.slice(5), ['link f']); c.done.add('e').add('f'); again(); assert.deepEqual(c.log.slice(6), ['link g'])
})

test('the clock of the page brings the next one', async () => {
  const c = fake(), own = globalThis.setTimeout; globalThis.setTimeout = function (...x) { if (this !== undefined && this !== globalThis) throw new TypeError('Illegal invocation'); return own(...x) }          // as strict as a browser
  try { const t = new Turns(c); t.room = 1; c.linkProgram('a'); c.linkProgram('b') } finally { globalThis.setTimeout = own } c.done.add('a'); await new Promise((go) => own(go, 40)); assert.deepEqual(c.log, ['link a', 'link b'])
})

test('a program that is needed is built at once, one that is thrown away never', () => {
  const c = fake(), t = new Turns(c, () => {}); t.room = 1; for (const p of ['a', 'b', 'c', 'd']) c.linkProgram(p)
  assert.equal(c.getProgramParameter('c', 1), 'about c'); c.useProgram('d'); c.deleteProgram('b'); assert.deepEqual(c.log, ['link a', 'link c', 'link d', 'use d', 'drop b']); assert.equal(t.wait.length, 0)
  c.done.add('a').add('c').add('d'); t.next(); c.linkProgram('e'); assert.equal(c.log.at(-1), 'link e')
})

test('fighters whose parts are written the same share a program, others do not', () => {
  const one = { key: ' vesper' }, two = { key: ' flint' }, a = naming('fighter skin ', one, () => 'the same text'), b = naming('fighter skin ', two, () => 'the same text'), c = naming('fighter skin ', two, () => 'the same texT'); assert.equal(a(), b()); assert.notEqual(a(), c())
  let text = 'plain', n = 0; const body = { key: '' }, name = naming('x ', body, () => { n++; return text }), was = name(); text = 'looked into'; assert.equal(name(), was); assert.equal(n, 1); body.key = 'c.r'; assert.notEqual(name(), was)
  assert.match(titled('abc'), /^3 [0-9a-z]+$/)
})

test('the wait asks only for the oldest program that is not done, takes newcomers along and leaves out what was thrown away', { timeout: 20000 }, async () => {
  const made = (name) => ({ name, ok: false, asked: 0, known: 0, isReady() { this.asked++; return this.ok }, getUniforms() { this.known++ }, getAttributes() {} }), [a, b, c, d] = ['a', 'b', 'c', 'd'].map(made), gl = { info: { programs: [a, b, c] }, getContext: () => null }, said = []
  let over = false; const wait = new Ahead(gl).ready((k) => said.push(k), null, 1).then(() => { over = true }), until = async (is) => { while (!is()) await new Promise((go) => setTimeout(go, 1)) }          // no fixed times: a busy machine is slow
  await until(() => a.asked > 2); assert.equal(b.asked + c.asked, 0)
  a.ok = true; await until(() => b.asked > 1); assert.equal(c.asked, 0); assert.equal(over, false)
  gl.info.programs = [a, c, d]; c.ok = true; await until(() => d.asked > 1); assert.equal(over, false)
  d.ok = true; await wait; assert.deepEqual([a, b, c, d].map((p) => p.known), [1, 0, 1, 1]); assert.ok(said.every((k) => k >= 0 && k <= 1))
})
