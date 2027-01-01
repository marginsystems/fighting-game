import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createDressing } from '../src/view/dress.ts'

type World = ReturnType<Parameters<typeof createDressing>[0]>
type Body = Parameters<ReturnType<typeof createDressing>['dress']>[0][number]

test('the look inside a body waits while somebody else has been chosen and is not there yet', async () => {
  const asked: string[] = [],
    room = () => new THREE.WebGLRenderTarget(8, 8),
    world = {
      room: 2,
      laying: 0,
      awaited: true,
      scene: new THREE.Scene(),
      director: { cam: new THREE.PerspectiveCamera() },
      stage: { ground: 0 },
      fx: { warp: null },
      post: { motion: null, render() {} },
      gl: { info: { programs: [] }, getRenderTarget: () => null, setRenderTarget() {} },
      ahead: { dry: async (f: () => void) => f(), ready: async () => {} },
    },
    body = {
      group: new THREE.Group(),
      update() {},
      inside: {
        building: false,
        async preload(_bite: number, rest: () => Promise<void>) {
          asked.push('bones')
          await rest()
        },
      },
    },
    dressing = createDressing(() => world as unknown as World, room)
  await dressing.dress([body as unknown as Body], () => true)
  await new Promise((go) => setTimeout(go, 300))
  assert.deepEqual(asked, [])
  assert.equal(world.laying, 1)
  world.awaited = false
  while (world.laying) await new Promise((go) => setTimeout(go, 5))
  assert.deepEqual(asked, ['bones'])
  assert.equal(body.inside.building, false)
  dressing.dispose()
})
