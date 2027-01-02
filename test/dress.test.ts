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

const bare = () => ({
  room: 2,
  laying: 0,
  awaited: false,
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
})

test('the look inside a body waits while somebody else has been chosen and is not there yet', async () => {
  const asked: string[] = [],
    warmed: boolean[] = [],
    room = () => new THREE.WebGLRenderTarget(8, 8),
    world = { ...bare(), awaited: true },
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

test('what a fighter was spared is worked out once he stands there, once, and not while another is awaited', async () => {
  let steps = 0
  const world = { ...bare(), awaited: true },
    body = {
      group: new THREE.Group(),
      update() {},
      *ripen() {
        for (let i = 0; i < 5; i++) {
          steps++
          yield
        }
      },
      inside: { building: false, gone: false, warm() {}, async preload() {} },
    },
    dressing = createDressing(
      () => world,
      () => new THREE.WebGLRenderTarget(8, 8),
    )
  try {
    await dressing.dress([body], () => true)
    await new Promise((go) => setTimeout(go, 200))
    assert.ok(steps <= 1)
    world.awaited = false
    while (world.laying) await new Promise((go) => setTimeout(go, 5))
    assert.equal(steps, 5)
    await dressing.dress([body], () => true)
    while (world.laying) await new Promise((go) => setTimeout(go, 5))
    assert.equal(steps, 5)
    const left = { ...body, inside: { ...body.inside, gone: true } }
    await dressing.dress([left], () => true)
    while (world.laying) await new Promise((go) => setTimeout(go, 5))
    assert.equal(steps, 6, 'nobody works for a fighter who has left')
  } finally {
    dressing.dispose()
  }
})

test('the two a game starts with get their look inside afterwards, and a finisher leaves it out until then', async () => {
  const asked: string[] = [],
    inside = {
      building: false,
      gone: false,
      warm(on: boolean) {
        if (on) asked.push(this.building ? 'hidden' : 'drawn')
      },
      preload() {
        asked.push('bones')
        return Promise.resolve()
      },
    },
    body = { group: new THREE.Group(), update() {}, inside },
    world = Object.assign(bare(), { cast: [{ body }] }),
    dressing = createDressing(
      () => world,
      () => new THREE.WebGLRenderTarget(8, 8),
    )
  try {
    dressing.deepen()
    assert.equal(inside.building, true)
    assert.equal(world.laying, 1)
    while (world.laying) await new Promise((go) => setTimeout(go, 5))
    assert.deepEqual(asked, ['bones', 'drawn'])
    assert.equal(inside.building, false)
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

test('on the names one surface of the scenes is drawn in a turn, and a broken one ends it', () => {
  const left = [1, 2],
    mesh = new THREE.Mesh(),
    world = bare(),
    debts = [{ geometry: mesh.geometry, material: new THREE.ShaderMaterial(), object: mesh, group: null, at: '' }],
    { warn } = console,
    dressing = createDressing(
      () => ({
        ...world,
        ahead: {
          ...world.ahead,
          debts,
          pay() {
            if (!left.length) throw new Error('lost')
            return !!left.pop()
          },
        },
      }),
      () => new THREE.WebGLRenderTarget(8, 8),
    )
  console.warn = () => {}
  try {
    assert.deepEqual([dressing.kindle(), dressing.kindle(), debts.length], [true, true, 1])
    assert.equal(dressing.kindle(), false)
    assert.equal(debts.length, 0)
    assert.equal(dressing.open(), false, 'nobody stands there')
  } finally {
    console.warn = warn
    dressing.dispose()
  }
})
