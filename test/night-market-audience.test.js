import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { createAudience } from '../src/stage/night-market/audience.js'

const read = name => new Uint8Array(readFileSync(new URL('../public/stage/' + name, import.meta.url))).buffer
const file = read('crowd.bin'), close = read('crowd_near.bin')
const rig = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, new DataView(file).getUint32(0, true))))

for (const simple of [false, true]) {
  test('Night Market spectator focus and impact timing on ' + (simple ? 'phone' : 'desktop'), t => {
    const audience = createAudience({
      group: new THREE.Group(), uniforms: {}, textures: {}, file, near: simple ? null : close, simple,
    })
    t.after(() => audience.dispose())
    const body = audience.group.children.find(o => o.name.startsWith('market-spectators-'))
    const hats = audience.group.getObjectByName('River reed hats')
    const poses = body.material.uniforms.poses.value
    assert.equal(hats.material.uniforms.poses.value, poses)
    assert.equal(hats.material.defines.HEAD, 4 * rig.bones.indexOf('Head'))
    for (const a of Object.values(hats.geometry.attributes)) assert.ok(a.array.every(Number.isFinite))
    for (const mesh of audience.group.children.filter(o => o.name.startsWith('market-spectators-'))) {
      const { part, fit, position } = mesh.geometry.attributes
      const lowest = [Infinity, Infinity]
      for (let i = 0; i < part.count; i++) if (part.getX(i) === rig.parts.indexOf('boot')) {
        const side = +(position.getX(i) > 0)
        lowest[side] = Math.min(lowest[side], fit.getY(i))
      }
      assert.deepEqual(lowest, [0, 0])
    }
    const { data, width, height } = poses.image
    const row = (frame, i) => frame.subarray(i*width*4, (i+1)*width*4)
    const joint = (frame, name) => {
      const at = rig.bones.indexOf(name) * 16
      return frame.subarray(at, at + 12)
    }
    function step(frames, fighters) {
      for (let i = 0; i < frames; i++) audience.update(1/60, 1/60, { fighters })
      assert.ok(data.every(Number.isFinite))
      return data.slice()
    }

    // Turning towards a jumping fighter must leave both boots where the
    // source clip planted them, for every body type and its mirror.
    const calm = step(24)
    audience.reset()
    const jump = step(24, [{ x: 0, y: 1.2 }])
    for (let i = 0; i < height; i++) {
      const a = row(calm, i), b = row(jump, i)
      assert.notDeepEqual(joint(a, 'Head'), joint(b, 'Head'))
      for (const foot of ['foot_l', 'foot_r', 'ball_l', 'ball_r']) assert.deepEqual(joint(a, foot), joint(b, foot))
    }

    // A local hit interrupts a chant with a delay, even if a smaller
    // crowd-wide cheer arrives before the first person has recoiled.
    function play(hit, cheer = true) {
      audience.reset()
      audience.mood('chant')
      step(36)
      if (hit) audience.slam({ x: 3.37, power: .5 })
      const early = step(2)
      if (cheer) audience.mood('cheer', .001)
      return [early, step(20)]
    }
    const [before, after] = play(false), [waiting, struck] = play(true)
    assert.deepEqual(waiting, before)
    assert.deepEqual(row(struck, 0), row(after, 0)) // far stall
    assert.notDeepEqual(row(struck, 8), row(after, 8)) // next to the impact
    assert.deepEqual(row(play(true, false)[1], 8), row(struck, 8))
    assert.deepEqual(play(true)[1], struck)
  })
}
