import test from 'node:test'
import assert from 'node:assert/strict'
import { prepareStrides } from '../tools/roam/pose.ts'
import type { Accessor } from '../tools/anim/glb.ts'

function rig(path: string, data: number[], times = [0, 1], input: Accessor['type'] = 'SCALAR') {
  const accessor = (type: Accessor['type']): Accessor => ({
    type,
    count: times.length,
    componentType: 5126,
    bufferView: 0,
  })
  const channels = [{ sampler: 0, target: { node: 1, path } }]
  const samplers = [{ input: 0, output: 1 }]
  return prepareStrides({
    doc: {
      nodes: [
        { name: 'hand', translation: [1, 0, 0] },
        { name: 'elbow', children: [0], translation: [0, 1, 0] },
        { name: 'root', children: [1], scale: [2, 2, 2] },
      ],
      accessors: [accessor(input), accessor(path === 'rotation' ? 'VEC4' : 'VEC3')],
      bufferViews: [],
      animations: [{ name: 'walk', channels, samplers }],
    },
    read: (i) => (i === 0 ? times : data),
  }).clip('walk')
}

test('animated scale affects children in parent order and respects the first and last keys', () => {
  const { duration, pose } = rig('scale', [1, 1, 1, 3, 3, 3], [1, 3])
  assert.equal(duration, 3)
  assert.deepEqual(pose(2).p[0], [4, 2, 0])
  assert.deepEqual(pose(4).p[0], [6, 2, 0])
  assert.deepEqual(pose(0).p[0], [2, 2, 0])
  assert.deepEqual(pose(3).p[1], [0, 2, 0])
  assert.deepEqual(rig('scale', [4, 4, 4], [0]).pose(0).p[0], [8, 2, 0])
})

test('stride translation and rotation are sampled in local space', () => {
  const move = rig('translation', [0, 0, 0, 0, 4, 0])
  assert.deepEqual(move.pose(0.25).p[0], [2, 2, 0])
  const turn = rig('rotation', [0, 0, 0, 1, 0, 0, 1, 0])
  const [x, y] = turn.pose(0.25).p[0]
  assert.ok(Math.abs(x - Math.SQRT2) < 1e-8)
  assert.ok(Math.abs(y - 2 - Math.SQRT2) < 1e-8)
})

test('stride sampling rejects shapes, scales or times it cannot represent', () => {
  const flat = [1, 1, 1, 2, 2, 2]
  assert.throws(() => rig('scale', [1, 1, 1, 1, 2, 3]), /uniform scale/)
  assert.throws(() => rig('scale', flat, [1, 1]), /times/)
  assert.throws(() => rig('scale', flat, [0, 1], 'VEC2'), /accessor/)
  assert.throws(() => rig('weights', flat), /channel/)
  assert.throws(() => rig('translation', [1, 1, 1]), /samples/)
  assert.throws(() => rig('rotation', [0, 0, 0, 0], [0]), /rotation/)
})
