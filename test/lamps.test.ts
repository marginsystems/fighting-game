import assert from 'node:assert/strict'
import test from 'node:test'
import { Data3DTexture, DataUtils, Mesh, MeshBasicMaterial, Vector2, Vector3, Vector4 } from 'three'
import { Lamps } from '../src/fx/lamps.ts'
import { uniforms } from '../src/fx/uniforms.ts'
import { burning } from '../src/fighter/shared/uniforms.ts'
import { flashesAt } from '../src/stage/frame.ts'

test('effects follow a replacement probe field before the next scene scan', () => {
  const shared = uniforms(),
    lamps = new Lamps(shared),
    body = new Mesh(undefined, new MeshBasicMaterial())
  const samples = new Uint16Array(48)
  for (let face = 0; face < 6; face++) samples[face * 4 + 2] = DataUtils.toHalfFloat(1)
  const daylight = new Data3DTexture(samples, 1, 1, 12),
    darkness = new Data3DTexture(new Uint16Array(48), 1, 1, 12)
  const field = {
    tField: { value: daylight },
    uFieldAt: { value: [new Vector3()] },
    uFieldStep: { value: [new Vector3(1, 1, 1)] },
    uFieldN: { value: [new Vector3(1, 1, 1)] },
    uWarm: { value: new Vector2(1, 0) },
  }
  body.material.userData.u = field
  const tick = () => lamps.update(body, 1 / 60, 1 / 60)
  tick()
  assert.equal(shared.uOpen.value, 1)
  field.tField.value = darkness
  tick()
  assert.equal(shared.uOpen.value, 0)
  field.tField.value = daylight
  tick()
  assert.equal(shared.uOpen.value, 1)
  field.uWarm.value = new Vector2(0, 1)
  tick()
  assert.equal(shared.uOpen.value, 0)
})

test('a body asks whether any flash burns at the moment it is drawn', () => {
  const own = [0, 1, 2, 3].map(() => new Vector4(0, 0, 0, 0)),
    points = [{ intensity: 0 }, { intensity: 0 }]
  let found: typeof points = []
  const u = burning(own, () => found)
  assert.equal(u.value, 1, 'nobody has looked for lamps yet, so none is left out')
  found = points
  assert.equal(u.value, 0)
  points[1].intensity = 3
  assert.equal(u.value, 1, 'a lamp of the effects')
  points[1].intensity = 0
  own[2].w = 4
  assert.equal(u.value, 1, 'a flash of ours')
  own[2].w = 0
  assert.equal(u.value, 0)
})

test('a flash that has gone out has no reach left', () => {
  const four = <T>(make: () => T) => ({ value: [0, 1, 2, 3].map(make) }),
    u = { uFlashAt: four(() => new Vector4()), uFlashCol: four(() => new Vector3()) },
    at = { x: 1, y: 2, z: 3 }
  flashesAt(u, [{ at, colour: { r: 1, g: 1, b: 1 }, radius: 5, power: 2 }], true)
  assert.equal(u.uFlashAt.value[0].w, 5)
  flashesAt(u, [], true)
  assert.ok(u.uFlashAt.value.every((a) => a.w === 0))
  assert.equal(u.uFlashCol.value[0].length(), 0)
})
