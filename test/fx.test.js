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
