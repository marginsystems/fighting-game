// The effects while the game loads: each call of warm() shows all of them in one picture, and after it the air is clean again.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createFx } from '../src/fx/index.js'

test('warm shows the effects once, as often as it is called, and then puts them away', async () => {
  const warn = console.warn; console.warn = () => {}          // node loads no pictures: smoke and splashes stay away, the rest does not need any
  const fx = createFx({ base: '' }), cam = new THREE.PerspectiveCamera(), next = () => fx.update(1 / 60, cam, 1 / 60), visible = () => { const all = []; fx.group.traverse((m) => { if (m.isMesh && m.visible) all.push(m) }); return all }
  for (const time of ['the shaders', 'the picture that is really drawn']) {
    await fx.warm(null, null, cam); next(); const seen = visible(); assert.ok(seen.length > 6, `for ${time} ${seen.length} effects are there`)
    for (const m of seen) m.onAfterRender()          // three.js calls this for everything it draws
    next(); assert.equal(visible().length, 0, `after ${time} nothing is left`)
  }
  console.warn = warn; fx.dispose()
})

test('a slam throws everything up where it lands: the same slam in the back of the hall is the one of the ring, only further back', () => {
  const warn = console.warn; console.warn = () => {}; const seen = new Map()          // the dice of the effects start the same way each time, so nothing but the depth may differ
  const [ring, back] = [undefined, -4].map((z) => { const fx = createFx({ base: '' }), all = []; fx.slam({ x: 1, z, power: 1 }); fx.group.traverse((m) => { const d = m.geometry?.attributes.iA?.data; if (d) all.push([m.name, d.array]) }); return all }); console.warn = warn
  ring.forEach(([name, a], k) => { const b = back[k][1]; a.forEach((v, i) => { if (v === b[i]) return; assert.ok(Math.abs(b[i] - v + 4) < 1e-4, `${name}: ${v} became ${b[i]}`); seen.set(name, (seen.get(name) || 0) + 1) }) })
  for (const [name, least] of [['fx sparks', 50], ['fx stones', 10], ['fx smoke', 10], ['fx marks', 2]]) assert.ok(seen.get(name) >= least, `${name}: ${seen.get(name)}`)
})

test('only the one who strikes leaves a smear: not who gets up or falls, nobody whose whole body is carried along, and whoever is struck loses it at once', () => {
  const trail = (swings, hit, flash) => {
    const fx = createFx({ base: '' }), cam = new THREE.PerspectiveCamera(); cam.position.set(0, 1, 5); let x = 0; const at = { head: [0, 1.6, 0], shinR: [0, .5, 0], footR: [0, .1, 0], toeR: [.1, .1, 0] }, where = (n) => at[n], seen = []; let mesh; fx.group.traverse((m) => { if (m.name === 'fx trails') mesh = m })
    const strong = () => { const w = mesh.geometry.attributes.way.array; let k = 0; for (let i = 3; i < w.length; i += 4) k = Math.max(k, w[i]); return mesh.visible ? k : 0 }
    for (let i = 0; i < 14; i++) { if (i === 8 && hit) fx.hit({ x: 0, y: 1, side: 0, by: 1, kind: 'solid', dir: 1, level: 'mid' }); x += .35; at.shinR[0] = flash ? x : x * .4; at.footR[0] = x; at.toeR[0] = x + .1; if (flash) at.root = [x, 1, 0]; fx.follow(0, where, 1 / 60, swings); fx.update(1 / 60, cam, 1 / 60); seen.push(strong()) } fx.dispose(); return seen
  }
  const kick = trail(true), rise = trail(false), struck = trail(true, true), flash = trail(true, false, true)
  assert.ok(Math.max(...kick) > .3 && kick.at(-1) > .3, 'a kick shows its way'); assert.equal(Math.max(...rise), 0, 'getting up shows none'); assert.equal(Math.max(...flash), 0, 'a flash step of the whole body shows none'); assert.ok(struck[7] > .3, 'the kick was seen until the blow'); assert.equal(struck.at(-1), 0, 'and is gone five pictures later')
})
