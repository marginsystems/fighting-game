import test from 'node:test'
import assert from 'node:assert/strict'
import { attachDetails } from '../src/fighter/shared/slice_geometry.ts'
import { skinRows } from '../src/fighter/shared/xray_fit.ts'
import type { Vec3 } from '../src/math.ts'

test('gaps in X-ray fitting use the nearest measured skin row, including gaps above the crown', () => {
  const empty: Vec3 = [9, -9, 0],
    low: Vec3 = [-0.5, 0.5, 0.4],
    high: Vec3 = [-0.2, 0.2, 0.1]
  assert.deepEqual(skinRows([empty, low, empty, empty, empty, high, empty, empty, empty]), [
    low,
    low,
    low,
    low,
    high,
    high,
    high,
    high,
    high,
  ])
  assert.deepEqual(skinRows([empty, [0, 0, 0], empty]), [
    [0, 0.1, 0.1],
    [0, 0.1, 0.1],
    [0, 0.1, 0.1],
  ])
})

test('details can lose every solid fragment or follow the surviving limb', () => {
  const sets = [{ solid: false, limb: new Uint8Array([1, 3]), own: new Uint16Array([0, 0, 0, 1, 1, 1]) }],
    tris = [[0, 3]],
    groups = [1, 2].map((limbs) => ({ limbs, tris: [new Array<number>()] }))
  attachDetails([], sets, tris)
  attachDetails(groups, sets, tris)
  assert.deepEqual(
    groups.map((g) => g.tris),
    [[[3]], [[0]]],
  )
})
