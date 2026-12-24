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
