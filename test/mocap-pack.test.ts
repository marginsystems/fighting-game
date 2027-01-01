import test from 'node:test'
import assert from 'node:assert/strict'
import { AnimationClip, Matrix4, QuaternionKeyframeTrack, VectorKeyframeTrack } from 'three'
import { later } from '../src/anim/mocap/later.ts'
import { pack, unpack } from '../src/anim/mocap/pack.ts'
import { readTakes } from '../src/anim/mocap/takes.ts'
import type { Take } from '../src/anim/mocap/types.ts'
import { Q0 } from '../src/math.ts'

const actor = [{ name: 'Hips' }, { name: 'Hand' }]
const motion: Take = {
  name: 'wave',
  n: 2,
  p: new Float32Array([0, 1, 0, 0.25, 1, 0]),
  q: new Float32Array([...Q0, ...Q0, ...Q0, 0, 0, 1, 0]),
}
const packed = () => pack({ wave: motion }, ['Hips', 'Hand'], ['wave'])

test('take packs keep moving and stationary joints in the order requested by the body', () => {
  const { buffer } = packed()
  assert.deepEqual(unpack(buffer, actor).wave, motion)
  const swapped = unpack(buffer, [...actor].reverse()).wave
  assert.deepEqual(swapped.q, new Float32Array([...Q0, ...Q0, 0, 0, 1, 0, ...Q0]))
  assert.deepEqual(swapped.p, motion.p)
  assert.throws(() => unpack(buffer, [{ name: 'Hips' }]), /another body/)
})

test('a take is worked out once, when somebody asks for it, and a short file still fails at once', () => {
  const made: string[] = [],
    one = (name: string) => {
      made.push(name)
      return { name }
    },
    all = later([
      ['wave', () => one('wave')],
      ['bow', () => one('bow')],
    ])
  assert.deepEqual(Object.keys(all), ['wave', 'bow'])
  assert.equal('jump' in all, false)
  assert.equal(all.jump, undefined)
  assert.deepEqual(made, [])
  assert.equal(all.bow, all.bow)
  assert.deepEqual(made, ['bow'])
  all.wave = { name: 'own' }
  assert.equal(all.wave.name, 'own')
  assert.deepEqual(made, ['bow'])
  const { buffer } = packed(),
    takes = unpack(buffer, actor)
  assert.equal(takes.wave, takes.wave)
  assert.throws(() => unpack(buffer.slice(0, -4), actor), RangeError)
})

test('take packs reject a missing signature and corrupt joint and frame tables', () => {
  const bytes = packed()
  bytes[0] = 0
  assert.throws(() => unpack(bytes.buffer, actor), /signature/)
  const corrupt = (from: string, to: string) => {
    const raw = packed()
    const len = new DataView(raw.buffer).getUint32(4, true)
    const text = new TextDecoder().decode(raw.subarray(8, 8 + len))
    assert.ok(text.includes(from))
    raw.set(new TextEncoder().encode(text.replace(from, to)), 8)
    return raw.buffer
  }
  assert.throws(() => unpack(corrupt('Hand', 'Hips'), actor), /joints/)
  assert.throws(() => unpack(corrupt('"n":2', '"n":0'), actor), /entries/)
  assert.throws(() => unpack(corrupt('"still":[0]', '"still":[2]'), actor), /entries/)
})

test('recorded tracks keep 30 Hz positions and equivalent rotations on the same hemisphere', () => {
  const times = [0, 1 / 30]
  const clip = new AnimationClip('step', 1 / 30, [
    new VectorKeyframeTrack('mixamorig:Hips.position', times, [0, 0, 0, 2, 0, 0]),
    new QuaternionKeyframeTrack('mixamorig:Hips.quaternion', times, [...Q0, 0, 0, 0, -1]),
  ])
  const { step } = readTakes([clip], new Matrix4().makeTranslation(1, 2, 3), new Map([['Hips', 0]]), [Q0])
  assert.equal(step.n, 2)
  assert.deepEqual(step.p, new Float32Array([1, 2, 3, 3, 2, 3]))
  assert.equal(step.q[3], 1)
  assert.equal(step.q[7], 1)
})
