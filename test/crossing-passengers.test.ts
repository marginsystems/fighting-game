import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { createExpress } from '../src/stage/crossing/express.ts'
import { coachWindows, carLength } from '../src/stage/crossing/coachLayout.ts'
import { CAST, passengerRig } from '../src/stage/crossing/passengerRig.ts'
import { inflate } from '../src/stage/crossing/passengerFile.ts'
import { seating } from '../src/stage/crossing/seating.ts'
import { passengerMotion } from '../src/stage/crossing/passengerMotion.ts'
import { createWind } from '../src/stage/crossing/wind.ts'

const read = (key: string) =>
  inflate(new Uint8Array(readFileSync(new URL('../public/crossing/rider-' + key + '.bin', import.meta.url))).buffer)
const full = passengerRig(await Promise.all(CAST.map((c) => read(c))))
const light = passengerRig(await Promise.all(CAST.map((c) => read(c + '-s'))))

for (const low of [false, true]) {
  test('coach windows open onto the passenger seats, low=' + low, () => {
    const train = createExpress({ low, wood: {}, metal: {} })
    train.updateMatrixWorld()
    const ray = new T.Raycaster()
    assert.equal(train.children.length, 6)
    for (const [id, car] of train.children.entries()) {
      for (const bay of coachWindows(id)) {
        ray.set(new T.Vector3(bay.x + id * carLength, 1.68, 2), new T.Vector3(0, 0, -1))
        const hits = ray.intersectObject(car, true)
        const first = hits[0]?.object
        assert.ok(
          first instanceof T.Mesh &&
            first.material instanceof T.Material &&
            first.material.transparent &&
            first.material.name === 'Express pane',
        )
        for (const hit of hits)
          if (
            hit.object instanceof T.Mesh &&
            hit.object.material instanceof T.Material &&
            !hit.object.material.transparent
          )
            assert.ok(hit.point.z < 0.45)
      }
    }
  })
  test('travellers follow the bout, respond to a slam and return to their seats, low=' + low, () => {
    const rig = low ? light : full
    const people = seating(rig)
    assert.equal(new Set(people.map((p) => p.type)).size, CAST.length)
    assert.ok(new Set(people.map((p) => p.idle.name)).size >= 4)
    const a = passengerMotion(rig, people),
      b = passengerMotion(rig, people)
    const bone = (p: number, j: number) =>
      new T.Matrix4().fromArray(a.texture.image.data, (p * a.stride + j) * 16).transpose()
    const seat = people.reduce((prev, p) => (Math.abs(p.x - 38) < Math.abs(prev.x - 38) ? p : prev))
    const head = () => rig.models[seat.type].joints[rig.head].clone().applyMatrix4(bone(seat.index, rig.head))
    a.update(0, -38)
    const before = head()
    assert.ok(before.y > 1.33 && before.y < 1.92)
    assert.ok(Math.abs(before.x - seat.x) < 0.24)
    const initial = bone(seat.index, rig.head)
    a.startle(-38, 0, 1.35)
    let previous = before
    for (let frame = 0; frame < 60; frame++) {
      a.update(1 / 60, -38)
      b.update(1 / 60, -38)
      const pos = head()
      assert.ok(pos.distanceTo(previous) < 0.056)
      assert.ok(pos.z > 0.4 && pos.z < 1.29)
      previous = pos
    }
    assert.ok(!initial.equals(bone(seat.index, rig.head)))
    const wrist = (seat.index * a.stride + 9) * 16
    const delta = Array.from(a.texture.image.data.slice(wrist, wrist + 12)).some(
      (v, i) => Math.abs(v - b.texture.image.data[wrist + i]) > 0.001,
    )
    assert.ok(delta)
    a.reset()
    a.update(0, -38)
    assert.ok(head().distanceTo(before) < 1e-6)
    a.texture.dispose()
    b.texture.dispose()
  })
  test('impact dust has a soft alpha mask, low=' + low, () => {
    const group = new T.Group()
    const wind = createWind({ group, low, blue: { value: 1 }, gain: { value: 1 } })
    wind.kick({ x: 0 })
    wind.update(0.1, { wind: 0.75, dust: 0.8, speed: 0.72 }, 0)
    const sprite = group.children.find((o) => o instanceof T.Sprite && o.visible)
    assert.ok(sprite instanceof T.Sprite)
    const map = sprite.material.map
    assert.ok(map instanceof T.DataTexture)
    assert.equal(map.format, T.RGBAFormat)
    const { width, height, data } = map.image
    let peak = 0
    for (let i = 0; i < width * height; i++) {
      const offset = i * 4,
        x = i % width,
        y = Math.floor(i / width)
      assert.equal(data[offset] & data[offset + 1] & data[offset + 2], 255)
      if (!x || !y || x === width - 1 || y === height - 1) assert.equal(data[offset + 3], 0)
      peak = Math.max(peak, data[offset + 3])
    }
    assert.ok(peak > 0)
    wind.dispose()
  })
}

test('every seat stays continuous as the passenger flinches and settles', () => {
  const rig = full
  for (const person of seating(rig)) {
    const clip = passengerMotion(rig, [{ ...person, index: 0 }])
    const skull = rig.models[person.type].joints[rig.head]
    const matrix = new T.Matrix4()
    const point = () => skull.clone().applyMatrix4(matrix.fromArray(clip.texture.image.data, rig.head * 16).transpose())
    clip.update(0, -person.x)
    clip.startle(-person.x, 0, 1.35)
    let previous = point()
    for (let frame = 0; frame < 150; frame++) {
      clip.update(1 / 60, -person.x)
      const current = point()
      assert.ok(
        current.distanceTo(previous) < 0.056,
        person.reaction.name + ' at seat ' + person.index + ' frame ' + frame,
      )
      previous = current
    }
    clip.texture.dispose()
  }
})

test('a speaking passenger leaves room for a neighbour with folded arms', () => {
  const rig = full
  const seats = seating(rig)
  const hand = rig.names.flatMap((name, j) => (/^(hand|index|middle|ring|pinky|thumb)_/.test(name) ? [j] : []))
  assert.equal(hand.length, 32)
  const matrix = new T.Matrix4()
  let pairs = 0
  for (const [k, left] of seats.entries()) {
    const right = seats[k + 1]
    if (!right || left.partner !== right.index) continue
    pairs++
    const people = [left, right].map((p, index) => ({ ...p, index }))
    const motion = passengerMotion(rig, people)
    const at = (row: number, joint: number) => {
      matrix.fromArray(motion.texture.image.data, (row * motion.stride + joint) * 16).transpose()
      return rig.models[people[row].type].joints[joint].clone().applyMatrix4(matrix)
    }
    for (let i = 0; i < 142; i++) {
      motion.update(1 / 30, -left.x)
      if (i === 85) motion.startle(-left.x, 0, 1.2)
      const nearby = [8, 12, ...hand].map((j) => at(1, j))
      for (const j of hand) {
        const point = at(0, j)
        for (const other of nearby) assert.ok(point.distanceToSquared(other) > 0.075 ** 2, 'seat ' + k + ' frame ' + i)
      }
    }
    motion.texture.dispose()
  }
  assert.ok(pairs > 0)
})
