import test from 'node:test'
import assert from 'node:assert/strict'
import { DataTexture, FloatType, RGBAFormat } from 'three'
import { MocapBody } from '../src/fighter/mixamo.ts'
import { Q0 } from '../src/math.ts'

class Pair extends MocapBody {
  constructor() {
    super()
    this.bones = [
      { name: 'arm', up: -1, p: [1, 0, 0], q: Q0 },
      { name: 'hand', up: 0, p: [1, 2, 0], q: Q0 },
    ]
    this.P = [
      [3, 4, 5],
      [3, 4, 7],
    ]
    this.D = [[0.5, 0.5, 0.5, 0.5], Q0]
    this.pose = new Float32Array(32)
    this.tPose = new DataTexture(this.pose, 2, 4, RGBAFormat, FloatType)
    this.extras = []
    this.skeleton = this.makeSkeleton()
  }
  hideFrom(joint: number): void {
    this.hideBranch((i) => i === joint)
  }
  sendClassic(): void {
    this.writePose(this.skeleton, false)
  }
}

test('both skinning paths agree on rotation, rest offset and the untouched flesh rows', (t) => {
  const pair = new Pair()
  t.after(() => {
    pair.tPose.dispose()
    pair.skeleton.dispose()
  })
  pair.pose.fill(17, 16)
  pair.sendClassic()
  const classic = pair.skeleton.boneMatrices.slice()
  assert.deepEqual(
    [...classic],
    [0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 3, 3, 5, 1, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 2, 2, 7, 1],
  )
  pair.send()
  assert.deepEqual(pair.skeleton.boneMatrices, classic)
  assert.deepEqual([...pair.pose.slice(0, 16)], [0.5, 0.5, 0.5, 0.5, 0, 0, 0, 1, 3, 3, 5, 0, 2, 2, 7, 0])
  assert.ok(pair.pose.slice(16).every((v) => v === 17))

  pair.hideFrom(0)
  pair.sendClassic()
  assert.equal(pair.pose[11], 1)
  assert.equal(pair.pose[15], 1)
  assert.deepEqual(pair.skeleton.boneMatrices, classic)
  pair.send()
  const hidden = pair.skeleton.boneMatrices
  assert.ok(hidden.slice(0, 12).every((v) => v === 0))
  assert.ok(hidden.slice(16, 28).every((v) => v === 0))
  assert.deepEqual([...hidden.slice(12, 16)], [...pair.P[0], 1])
  assert.deepEqual([...hidden.slice(28, 32)], [...pair.P[1], 1])

  pair.hideFrom(1)
  pair.send()
  assert.equal(pair.pose[11], 0)
  assert.equal(pair.pose[15], 1)
  assert.deepEqual(hidden.slice(0, 16), classic.slice(0, 16))
  pair.hideFrom(-1)
  pair.send()
  assert.deepEqual(hidden, classic)
})
