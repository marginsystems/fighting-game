import { shader, posesOf } from './mesh.ts'
import { openCrowd } from '../src/stage/people.ts'
import type { StageFighter } from '../src/stage/options.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { createAudience } from '../src/stage/night-market/audience.ts'

const read = (name: string) => new Uint8Array(readFileSync(new URL('../public/stage/' + name, import.meta.url))).buffer
const file = read('crowd.bin'),
  close = read('crowd_near.bin')
const rig = openCrowd(file)

function palms(mesh: ReturnType<typeof shader>, row: number) {
  const { data, width } = posesOf(mesh)
  const { position, part, weights, bones } = mesh.geometry.attributes
  const kind = rig.types.find((t) => mesh.name === 'market-spectators-' + t.name)
  assert.ok(kind)
  const bind = kind.joints
  const left = rig.bones.indexOf('hand_l'),
    right = rig.bones.indexOf('hand_r')
  const [wrist, , centre] = bind[left],
    pads: { p: THREE.Vector3; i: number }[][] = [[], []]
  for (let i = 0; i < position.count; i++) {
    if (part.getX(i) !== rig.parts.indexOf('hand')) continue
    const p = new THREE.Vector3().fromBufferAttribute(position, i)
    const distance = Math.abs(p.x) - wrist
    if (distance < 0.025 || distance > 0.119 || Math.abs(p.z - centre) > 0.04) continue
    let thumb = false
    for (let c = 0; c < 4; c++) {
      if (weights.getComponent(i, c) > 0.12 && rig.bones[bones.getComponent(i, c)].startsWith('thumb_')) thumb = true
    }
    if (thumb) continue
    pads[+(p.x < 0)].push({ p, i })
  }
  for (const pad of pads) assert.ok(pad.length)
  const matrices = rig.bones.map(() => new THREE.Matrix4())
  const point = new THREE.Vector3(),
    scratch = new THREE.Vector3(),
    axis = new THREE.Vector3()
  const fingertips = ['middle_03_l', 'middle_03_r'].map((name) => rig.bones.indexOf(name))
  const previous: (THREE.Vector3 | null)[] = fingertips.map(() => null)
  return () => {
    matrices.forEach((m, j) => m.fromArray(data, row * width * 4 + j * 16).transpose())
    axis.setFromMatrixColumn(matrices[left], 1).normalize()
    const opposing = -axis.dot(scratch.setFromMatrixColumn(matrices[right], 1).normalize())
    axis.sub(scratch).normalize()
    const surfaces = pads.map((pad, side) => {
      let inner = Infinity
      for (const { p, i } of pad) {
        point.set(0, 0, 0)
        for (let c = 0; c < 4; c++) {
          const w = weights.getComponent(i, c)
          if (w) point.addScaledVector(scratch.copy(p).applyMatrix4(matrices[bones.getComponent(i, c)]), w)
        }
        inner = Math.min(inner, point.dot(axis) * (side ? -1 : 1))
      }
      return inner
    })
    let step = 0
    for (const [i, j] of fingertips.entries()) {
      point.fromArray(bind[j]).applyMatrix4(matrices[j])
      if (previous[i]) step = Math.max(step, previous[i].distanceTo(point))
      previous[i] = point.clone()
    }
    return { gap: surfaces[0] + surfaces[1], opposing, step }
  }
}

for (const simple of [false, true]) {
  test('Night Market applause makes and breaks palm contact on ' + (simple ? 'phone' : 'desktop'), (t) => {
    const audience = createAudience({
      group: new THREE.Group(),
      uniforms: {},
      textures: {},
      file,
      near: close,
      simple,
    })
    t.after(() => audience.dispose())
    const people = []
    for (const mesh of audience.group.children.filter((o) => o.name.startsWith('market-spectators-')).map(shader)) {
      for (const row of mesh.geometry.attributes.guest.array) {
        people.push({ row, sample: palms(mesh, row), min: Infinity, step: 0, hits: 0, open: false })
      }
    }
    audience.mood('clap')
    for (let i = 0; i < 140; i++) {
      audience.update(1 / 60)
      for (const p of people) {
        const { gap, opposing, step } = p.sample()
        p.step = Math.max(p.step, step)
        if (i < 41) continue
        p.min = Math.min(p.min, gap)
        if (gap > 0.14) p.open = true
        if (p.open && gap < 0.009 && opposing > 0.97) {
          p.open = false
          p.hits++
        }
      }
    }
    for (const p of people) {
      const guest = `guest ${p.row} at ${(p.min * 1000).toFixed(1)} mm`
      assert.ok(p.min > -0.009, 'palms cross for ' + guest)
      assert.ok(p.hits >= 2, 'missed claps for ' + guest)
      assert.ok(p.step < 0.16, 'fingertips jump for ' + guest)
    }
  })

  test('Night Market spectator focus and impact timing on ' + (simple ? 'phone' : 'desktop'), (t) => {
    const audience = createAudience({
      group: new THREE.Group(),
      uniforms: {},
      textures: {},
      file,
      near: simple ? null : close,
      simple,
    })
    t.after(() => audience.dispose())
    const body = audience.group.children.find((o) => o.name.startsWith('market-spectators-'))
    const hats = shader(audience.group.getObjectByName('River reed hats'))
    const { texture: poses, data, width, height } = posesOf(body)
    assert.equal(hats.material.uniforms.poses.value, poses)
    assert.equal(hats.material.defines.HEAD, 4 * rig.bones.indexOf('Head'))
    for (const a of Object.values(hats.geometry.attributes)) assert.ok(a.array.every(Number.isFinite))
    for (const mesh of audience.group.children.filter((o) => o.name.startsWith('market-spectators-')).map(shader)) {
      const { part, fit, position } = mesh.geometry.attributes
      const lowest = [Infinity, Infinity]
      for (let i = 0; i < part.count; i++)
        if (part.getX(i) === rig.parts.indexOf('boot')) {
          const side = +(position.getX(i) > 0)
          lowest[side] = Math.min(lowest[side], fit.getY(i))
        }
      assert.deepEqual(lowest, [0, 0])
    }
    const row = (frame: Float32Array, i: number) => frame.subarray(i * width * 4, (i + 1) * width * 4)
    const joint = (frame: Float32Array, name: string) => {
      const at = rig.bones.indexOf(name) * 16
      return frame.subarray(at, at + 12)
    }
    function step(frames: number, fighters?: StageFighter[]) {
      for (let i = 0; i < frames; i++) audience.update(1 / 60, 1 / 60, { fighters })
      assert.ok(data.every(Number.isFinite))
      return data.slice()
    }

    const calm = step(24)
    audience.reset()
    const jump = step(24, [{ x: 0, y: 1.2 }])
    for (let i = 0; i < height; i++) {
      const a = row(calm, i),
        b = row(jump, i)
      assert.notDeepEqual(joint(a, 'Head'), joint(b, 'Head'))
      for (const foot of ['foot_l', 'foot_r', 'ball_l', 'ball_r']) assert.deepEqual(joint(a, foot), joint(b, foot))
    }

    function play(hit: boolean, cheer = true) {
      audience.reset()
      audience.mood('chant')
      step(36)
      if (hit) audience.slam({ x: 3.37, power: 0.5 })
      const early = step(2)
      if (cheer) audience.mood('cheer', 0.001)
      return [early, step(20)]
    }
    const [before, after] = play(false),
      [waiting, struck] = play(true)
    assert.deepEqual(waiting, before)
    assert.deepEqual(row(struck, 0), row(after, 0))
    assert.notDeepEqual(row(struck, 8), row(after, 8))
    assert.deepEqual(row(play(true, false)[1], 8), row(struck, 8))
    assert.deepEqual(play(true)[1], struck)
  })
}
