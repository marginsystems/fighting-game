import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { apart, createDressing, STILL } from '../src/view/dress.ts'
import { renderer } from './render-callbacks.ts'

type Targets = Pick<THREE.WebGLRenderer, 'getRenderTarget' | 'setRenderTarget'>
interface Preview extends Targets {
  info: Pick<THREE.WebGLRenderer['info'], 'programs'>
}

function preview() {
  const methods: Preview = { info: { programs: [] }, getRenderTarget: () => null, setRenderTarget() {} }
  return new Proxy(renderer, {
    get(_, key) {
      if (key === 'info' || key === 'getRenderTarget' || key === 'setRenderTarget') return methods[key]
      throw new Error(`Unexpected WebGL access during preparation: ${String(key)}`)
    },
  })
}

test('the look inside a body waits while somebody else has been chosen and is not there yet', async () => {
  const asked: string[] = [],
    warmed: boolean[] = [],
    room = () => new THREE.WebGLRenderTarget(8, 8),
    world = {
      room: 2,
      laying: 0,
      awaited: true,
      scene: new THREE.Scene(),
      director: { cam: new THREE.PerspectiveCamera() },
      stage: { ground: null },
      fx: { warp: new THREE.Group() },
      post: { motion: null, render() {} },
      gl: preview(),
      cast: [],
      skills: { statue: [] },
      ahead: {
        dry: async <T>(draw: () => T | Promise<T>) => draw(),
        ready: async () => {},
        rush: <T>(draw: () => T) => draw(),
        met() {},
        some: () => 0,
        behind: 0,
        only() {},
      },
    },
    body = {
      group: new THREE.Group(),
      update() {},
      inside: {
        building: false,
        gone: false,
        warm(on: boolean) {
          warmed.push(on)
        },
        async preload(_bite?: number, rest?: (() => Promise<void>) | null) {
          asked.push('bones')
          await rest?.()
        },
      },
    },
    dressing = createDressing(() => world, room)
  try {
    await dressing.dress([body], () => true)
    await new Promise((go) => setTimeout(go, 300))
    assert.deepEqual(asked, [])
    assert.equal(world.laying, 1)
    world.awaited = false
    while (world.laying) await new Promise((go) => setTimeout(go, 5))
    assert.deepEqual(asked, ['bones'])
    assert.deepEqual(warmed, [true, false])
    assert.equal(body.inside.building, false)
  } finally {
    dressing.dispose()
  }
})

test('the surfaces of a body are drawn in stone one at a time, with ordinary pictures in between', () => {
  const turn = apart(['skin', 'cloth', 'metal']),
    at: [number, string][] = []
  let picture = 0
  while (!turn((part) => at.push([picture, part]))) assert.ok(++picture < 100)
  assert.deepEqual(at, [
    [0, 'skin'],
    [STILL, 'cloth'],
    [2 * STILL, 'metal'],
  ])
  assert.equal(
    apart<string>([])(() => assert.fail('nothing to draw')),
    true,
  )
})
