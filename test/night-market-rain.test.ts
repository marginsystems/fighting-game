import { shader } from './mesh.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { runoff, weather } from '../src/stage/night-market/rain.ts'

const hems = Array.from({ length: 16 }, (_, i) => [i - 8, 1.8 + i * 0.03, -2.62])

for (const simple of [false, true])
  test('market rain on ' + (simple ? 'phone' : 'desktop'), () => {
    const group = new THREE.Group()
    const wake = { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, 0)) }
    weather(group, {}, simple, wake, hems)
    const spray = shader(group.getObjectByName('Spindrift'))
    assert.equal(spray.material.uniforms.wake, wake)
    assert.equal(spray.material.defines.WAKES, wake.value.length)
    const { seed, hit } = spray.geometry.attributes
    assert.equal(seed.count, hit.count)
    assert.ok(seed.array.every(Number.isFinite) && hit.array.every(Number.isFinite))

    const streams = runoff(hems)
    assert.equal(streams.length, 4)
    for (const point of streams) {
      const falls = []
      let rebounds = 0
      for (let i = 0; i < hit.count; i++) {
        if (!point.toArray().every((v, k) => Math.fround(v) === hit.array[4 * i + k])) continue
        if (seed.getW(i) < 0) falls.push(i)
        else rebounds++
      }
      assert.ok(rebounds > 0)
      assert.ok(falls.length > 0)
      const i = falls[0]
      const tip = hems.find((p) => p[0] === seed.getX(i))
      assert.ok(tip && Math.fround(tip[1]) === seed.getY(i) && Math.fround(tip[2]) === seed.getZ(i))
      assert.ok(falls.length >= Math.ceil(Math.sqrt(tip[1] / 4.905) * point.z))
    }
  })

test('market rain fits the current render target or drawing buffer', () => {
  const group = new THREE.Group()
  const fit = weather(group, {}, false)
  const rain = shader(group.getObjectByName('Rain'))
  assert.ok(rain.onBeforeRender === fit)
  const height = rain.material.uniforms.pixelHeight
  fit({ getRenderTarget: () => ({ height: 720 }), getDrawingBufferSize: () => assert.fail('expected target height') })
  assert.equal(height.value, 720)
  fit({ getRenderTarget: () => null, getDrawingBufferSize: (s) => s.set(1200, 675) })
  assert.equal(height.value, 675)
})
