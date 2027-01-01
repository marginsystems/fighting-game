import assert from 'node:assert/strict'
import test from 'node:test'
import { Data3DTexture, DataUtils, Mesh, MeshBasicMaterial, Vector2, Vector3 } from 'three'
import { Lamps } from '../src/fx/lamps.ts'
import { uniforms } from '../src/fx/uniforms.ts'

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
