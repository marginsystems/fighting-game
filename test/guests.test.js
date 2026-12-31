import test from 'node:test'
import assert from 'node:assert/strict'
import { createGuests } from '../src/view/guests.js'
import { Shadow } from '../src/game/floor.js'
import { IN } from '../src/sim/match.js'

const wait = (ms) => new Promise((go) => setTimeout(go, ms))
// bodies without a picture: they only remember where they were put and whether their memory was given back
function hall({ slow = null } = {}) {
  const bodies = [], load = async (kit) => {
    const h = { id: kit, mocap: true, gone: false, at: null, choose: () => ({ name: 'idle' }), anim: { cut() {}, flip() {}, play() {}, lane: 0 } }
    h.body = { group: { position: {}, traverse() {} }, reset() {}, shape() {}, put(x) { h.at = x }, setPose() {}, update() {}, where: () => [0, 1.6, 0], dispose() { h.gone = true } }
    bodies.push(h); if (slow) await slow; return h
  }
  const scene = { add() {}, remove() {} }, guests = createGuests({ gl: { initTexture() {} }, scene, load, dress: async () => {}, stage: {}, fx: {}, most: 3 })
  return { bodies, guests, tick: (list, n = 1) => { for (let i = 0; i < n; i++) { for (const p of list) p.shadow.step(1 / 60); guests.update(list, 1 / 60, 1 / 60, null) } } }
}
const guest = (id, kit = 'wren', x = -1.25) => ({ id, kit, shift: 0, shadow: new Shadow(kit, [x, 1.25]) })

test('who comes back after a lost connection moves again, in the same body', async () => {
  const { bodies, guests, tick } = hall(), before = guest('a'); tick([before]); await wait(20); tick([before], 90)
  const from = bodies[0].at, again = guest('a'); tick([again]); assert.equal(again.shift, before.shift)
  for (let i = 0; i < 12; i++) { again.shadow.hear({ x: again.shadow.f.x, d: 3, k: [IN.R, 6] }); tick([again], 6) }
  assert.ok(Math.abs(bodies[0].at - from) > .5, 'the body follows the new match'); assert.equal(bodies.length, 1)
})

test('who comes back during the leap lands again and stays', async () => {
  const { bodies, guests, tick } = hall(), before = guest('a'); tick([before]); await wait(20); tick([before], 90)
  tick([], 6); assert.ok(guests.live.get('a').leaves); const again = guest('a'); tick([again]); assert.ok(again.shadow.f.y > 0, 'it comes down from where it was')
  tick([again], 90); assert.equal(again.shadow.f.y, 0); assert.ok(guests.shown('a')); assert.equal(guests.live.get('a').leaves, false); assert.equal(bodies[0].gone, false)
})

test('who comes back with another fighter gets another body', async () => {
  const { bodies, guests, tick } = hall(), before = guest('a'); tick([before]); await wait(20); tick([before], 30)
  const again = guest('a', 'bram'); tick([again]); await wait(20); tick([again]); assert.deepEqual(bodies.map((h) => h.id), ['wren', 'bram']); assert.equal(guests.live.get('a').kit, 'bram')
})

test('a body that arrives after the world was put away gives its memory back', async () => {
  let go; const { bodies, guests, tick } = hall({ slow: new Promise((ok) => { go = ok }) }); tick([guest('a')]); guests.drop(); go(); await wait(20); assert.deepEqual(bodies.map((h) => h.gone), [true])
})

test('a computer that is too slow keeps one body, the others go on as names', async () => {
  const { guests, tick } = hall(), list = [guest('a'), guest('b', 'bram'), guest('c', 'mako')]; tick(list); for (let i = 0; i < 6; i++) { await wait(20); tick(list) }
  tick(list, 90); assert.deepEqual(list.map((p) => guests.shown(p.id)), [true, true, true])
  guests.most = 1; tick(list, 3); assert.ok(guests.shown('b'), 'nobody vanishes in one picture'); tick(list, 90); assert.deepEqual(list.map((p) => guests.shown(p.id)), [true, false, false])
  assert.equal(list[1].shadow.f.y, 0, 'their training goes on'); list[1].shadow.hear({ x: list[1].shadow.f.x, d: 1.25, k: [0, 6] }); assert.ok(list[1].shadow.line.length, 'and is still heard')
  guests.most = 3; tick(list); for (let i = 0; i < 6; i++) { await wait(20); tick(list) } assert.deepEqual(list.map((p) => guests.shown(p.id)), [true, true, true])
})

test('who vanishes in another training burns up here as well, and is not drawn on the way', async () => {
  const { bodies, guests, tick } = hall(), one = guest('a', 'sable'); tick([one]); await wait(20); tick([one], 90); const [h] = bodies, ash = []; h.body.craft = { ash: (k) => ash.push(k), reset() {} }
  one.shadow.hear({ x: one.shadow.f.x, d: 1.25, k: [IN.L | IN.S, 6, 0, 45, 0, 30] }); let was = h.at, seen = 0, gone = 0, far = 0
  for (let i = 0; i < 80; i++) { tick([one]); if (h.body.group.visible) { if (seen && !gone) assert.ok(Math.abs(h.at - was) < .3); seen++ } else gone++; far = Math.max(far, Math.abs(h.at - was)); was = h.at }
  assert.ok(far > 1, 'she did come out somewhere else'); assert.ok(gone >= 8 && seen > 30, `${gone} pictures without her`)          // 18 steps, two in a picture while the line catches up
 ; assert.ok(Math.max(...ash) > .99 && ash.at(-1) === 0); assert.ok(guests.shown('a'))
})
