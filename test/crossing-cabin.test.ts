import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import * as T from 'three'
import { isMesh } from '../src/geometry.ts'
import { cabinLight } from '../src/stage/crossing/cabinLight.ts'
import { boulders } from '../src/stage/crossing/canyon-talus.ts'
import { createCanyon } from '../src/stage/crossing/canyon.ts'
import { cushion, glass, tableTop } from '../src/stage/crossing/coachLayout.ts'
import { inflate } from '../src/stage/crossing/passengerFile.ts'
import { shapeTexture } from '../src/stage/crossing/passengerLight.ts'
import { passengerMotion } from '../src/stage/crossing/passengerMotion.ts'
import { CAST, FACES, passengerRig } from '../src/stage/crossing/passengerRig.ts'
import { reach } from '../src/stage/crossing/passengers.ts'
import { seating } from '../src/stage/crossing/seating.ts'
import { sunWay } from '../src/stage/crossing/sun.ts'

const url = (name: string) => new URL('../public/crossing/' + name, import.meta.url)
const file = (name: string) => new Uint8Array(readFileSync(url(name))).buffer
const rig = passengerRig(await Promise.all(CAST.map(async (c) => inflate(file(`rider-${c}-s.bin`)))))
const people = seating(rig)
const matrix = new T.Matrix4()

function joint(motion: ReturnType<typeof passengerMotion>, row: number, type: number, bone: string) {
  const j = rig.bone(bone)
  matrix.fromArray(motion.data, (row * motion.stride + j) * 16).transpose()
  return rig.models[type].joints[j].clone().applyMatrix4(matrix)
}
function facing(motion: ReturnType<typeof passengerMotion>, bone: string) {
  matrix.fromArray(motion.data, rig.bone(bone) * 16).transpose()
  return new T.Vector3(0, 0, 1).transformDirection(matrix)
}

test('every traveller ships desktop and phone files with sound skin weights', () => {
  for (const c of CAST)
    for (const tail of ['', '-s'])
      for (const [part, kind] of [
        ['', 'bin'],
        ['', 'webp'],
        ['-n', 'webp'],
        ['-orm', 'webp'],
      ]) {
        const name = `rider-${c}${part}${tail}.${kind}`
        assert.ok(existsSync(url(name)), name)
      }
  assert.equal(rig.bone('Head'), 5)
  for (const { mesh, name } of rig.models) {
    assert.ok(mesh.solid > 0 && mesh.solid < mesh.index.length / 3, name)
    for (let i = 0; i < mesh.count; i++) {
      let sum = 0
      for (let k = 0; k < 4; k++) {
        sum += mesh.weights[i * 4 + k]
        assert.ok(mesh.joints[i * 4 + k] < rig.count)
      }
      assert.ok(Math.abs(sum - 255) <= 2, name + ' vertex ' + i)
      assert.ok(mesh.slot[i] <= mesh.moving)
    }
  }
})

test('broken passenger, boulder and cabin files are refused', async () => {
  const whole = await inflate(file('rider-ada-s.bin'))
  assert.equal(await inflate(whole), whole)
  assert.throws(() => passengerRig([whole.slice(0, whole.byteLength - 64)]))
  assert.throws(() => boulders(file('boulders.bin').slice(0, 100), false))
  const one = { value: 1 }
  assert.throws(() => cabinLight(new ArrayBuffer(12), { sunlight: one, blue: one, gain: one }))
})

test('the cabin probes hold skylight and sun bounce and share the sun of the deck', () => {
  const raw = file('cabin.bin')
  const bytes = new Uint8Array(raw)
  let sky = 0,
    bounce = 0
  for (let i = 0; i < bytes.length; i++)
    if (i % 36 < 18) sky += bytes[i]
    else bounce += bytes[i]
  assert.ok(sky > 0 && bounce > 0)
  const one = { value: 1 }
  const cabin = cabinLight(raw, { sunlight: one, blue: one, gain: one })
  assert.ok(cabin.cabinL.value.distanceTo(sunWay) < 1e-9)
  assert.equal(cabin.cabinRows.value.length, 6)
  cabin.cabinField.value.dispose()
})

test('pairs face each other with a shared bond and every hip rests on its cushion', () => {
  assert.equal(people.length, 59)
  const bonds = new Set<string>()
  const motion = passengerMotion(rig, people)
  motion.update(1, 0, 0, 1.2, Infinity)
  for (const p of people) {
    if (p.partner >= 0) {
      const other = people[p.partner]
      assert.equal(other.partner, p.index)
      assert.equal(other.bond, p.bond)
      assert.notEqual(other.type, p.type)
      assert.equal(other.side, -p.side)
      bonds.add(p.bond)
    }
    const hip = joint(motion, p.index, p.type, 'thigh_l').lerp(joint(motion, p.index, p.type, 'thigh_r'), 0.5)
    assert.ok(Math.abs(hip.y - cushion - 0.1) < 1e-4 && Math.abs(hip.x - p.x) < 1e-4, 'seat ' + p.index)
    for (const hand of ['hand_l', 'hand_r']) assert.ok(joint(motion, p.index, p.type, hand).z < glass - 0.1)
  }
  assert.ok(bonds.size >= 8)
  motion.texture.dispose()
})

test('a resting forearm lies on the ledge', () => {
  const p = people.find((q) => q.idle.name === 'talk')
  assert.ok(p)
  const motion = passengerMotion(rig, [{ ...p, index: 0 }])
  motion.update(0.5, -p.x)
  const hands = ['hand_l', 'hand_r'].map((b) => joint(motion, 0, p.type, b))
  assert.ok(hands.some((h) => h.y > tableTop && h.y < tableTop + 0.1 && h.z > 1.05))
  motion.texture.dispose()
})

test('eyes reach an impact before the head turns and replays repeat exactly', () => {
  const p = people.find((q) => q.idle.name === 'talk' && !q.beat)
  assert.ok(p)
  const run = () => {
    const motion = passengerMotion(rig, [{ ...p, index: 0 }])
    motion.update(0.5, -p.x)
    return motion
  }
  const calm = run(),
    hit = run(),
    again = run()
  for (const m of [hit, again]) m.startle(-p.x, 0, 1.3)
  let eyes = -1,
    head = -1
  for (let i = 0; i < 60; i++) {
    for (const m of [calm, hit, again]) m.update(1 / 60, -p.x)
    if (eyes < 0 && facing(calm, 'eye_l').angleTo(facing(hit, 'eye_l')) > 0.1) eyes = i
    if (head < 0 && facing(calm, 'Head').angleTo(facing(hit, 'Head')) > 0.1) head = i
  }
  assert.ok(eyes >= 0 && head > eyes, `eyes ${eyes} head ${head}`)
  assert.deepEqual(hit.data, again.data)
  for (const m of [calm, hit, again]) m.texture.dispose()
})

test('travellers blink at uneven intervals and breathe', () => {
  const p = people.find((q) => q.idle.name === 'watch')
  assert.ok(p)
  const motion = passengerMotion(rig, [{ ...p, index: 0 }])
  const at = rig.count * 16
  const blinks: number[] = []
  let shut = false,
    low = 1,
    high = 0
  for (let i = 0; i < 600; i++) {
    motion.update(1 / 30, -p.x)
    const now = motion.data[at + FACES.indexOf('blink')] > 0.5
    if (now && !shut) blinks.push(i)
    shut = now
    low = Math.min(low, motion.data[at + 7])
    high = Math.max(high, motion.data[at + 7])
  }
  assert.ok(blinks.length >= 3)
  const gaps = blinks.slice(1).map((b, i) => b - blinks[i])
  assert.ok(Math.max(...gaps) - Math.min(...gaps) > 10)
  assert.ok(high - low > 0.8)
  motion.texture.dispose()
})

test('scanned boulders settle on the talus and cliffs shade each other', () => {
  const rocks = boulders(file('boulders.bin'), true)
  assert.equal(rocks.length, 3)
  const count = (list: typeof rocks) => {
    let n = 0,
      shaded = 0
    createCanyon({ low: true, rock: {}, rocks: list }).group.traverse((o) => {
      if (!isMesh(o)) return
      const g = o.geometry
      n += g.index?.count ?? 0
      const lit = g.attributes.sunlit
      for (let i = 0; i < lit.count; i += 7) if (lit.getX(i) < 0.5) shaded++
    })
    return { n, shaded }
  }
  const bare = count([]),
    stony = count(rocks)
  assert.ok(stony.n > bare.n)
  assert.ok(bare.shaded > 0)
})

test('the lowest face shape offset stays at the low end of its texture', () => {
  const [model] = rig.models
  const morph = Int8Array.from(model.mesh.morph)
  morph.set([-128, 0, 127])
  const shapes = shapeTexture({ ...model, mesh: { ...model.mesh, morph } })
  assert.deepEqual([...shapes.image.data.slice(0, 3)], [0, 128, 255])
  shapes.dispose()
})

test('a traveller just outside the view still casts a shadow into it', () => {
  const camera = new T.PerspectiveCamera(30, 1, 0.1, 100)
  camera.updateMatrixWorld()
  const view = new T.Frustum().setFromProjectionMatrix(
    new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  )
  const edge = -10 * Math.tan(T.MathUtils.degToRad(15))
  assert.ok(view.intersectsSphere(reach(edge - 1.4, -10, new T.Sphere())))
  assert.ok(!view.intersectsSphere(reach(-edge + 1.4, -10, new T.Sphere())))
})
