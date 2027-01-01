import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import type { Seer } from '../src/fx/foresight.ts'
import { createFx } from '../src/fx/index.ts'
import { Glass, sparing } from '../src/fx/foresight-glass.ts'
import { uniforms } from '../src/fx/uniforms.ts'
import { chance } from '../src/math.ts'
import { isMesh } from '../src/geometry.ts'
import { present } from './present.ts'

const HIGH: Record<string, number> = { head: 1.6, chest: 1.3, root: 0.9 }

function ring(quality = 'high', x = 0, side = 0) {
  const warn = console.warn
  console.warn = () => {}
  const fx = createFx({ base: '', quality })
  console.warn = warn
  const cam = new THREE.PerspectiveCamera(),
    f = present(fx.foresight),
    dir = side ? -1 : 1,
    at = { t: 0, foe: 0 }
  cam.position.set(0, 1.2, 6)
  const body = (cx: number, lift: () => number) => (bone: string) => {
    const h = HIGH[bone]
    if (h !== undefined) return [cx, h + lift(), 0]
    return [cx + Math.cos(at.t * 0.3) * 0.8 * dir, 1 + Math.sin(at.t * 0.3) * 0.6 + lift(), Math.sin(at.t * 0.2) * 0.3]
  }
  const s: Seer = {
    side,
    where: body(x, () => s.y),
    foe: body(x + dir, () => at.foe),
    x,
    y: 0,
    dir,
    state: 'idle',
    move: null,
    id: '',
    t: 0,
    hit: 12,
    total: 40,
    count: 0,
    reads: 0,
    learned: 0,
    meter: 0,
    special: false,
    super: false,
    hot: false,
    limb: '',
    flash: false,
    clip: '',
    clock: 0,
  }
  const mesh = (name: string) => {
    const m = fx.group.getObjectByName(name)
    assert.ok(isMesh(m))
    assert.ok(m.geometry instanceof THREE.InstancedBufferGeometry)
    const a = m.geometry.attributes.iA
    assert.ok(a instanceof THREE.InterleavedBufferAttribute)
    return { m, g: m.geometry, d: a.data.array }
  }
  const glass = mesh('fx foresight glass'),
    motes = mesh('fx foresight motes')
  const count = (q: typeof glass) => (q.m.visible ? q.g.instanceCount : 0)
  const live = () => count(glass) + count(motes)
  const step = (n = 1, dt = 1 / 60) => {
    for (let i = 0; i < n; i++) {
      if (dt > 0) {
        at.t++
        s.t++
        s.clock++
      }
      f.follow(s, dt, 1 / 60)
      f.update(dt, 1 / 60)
      for (const q of [glass, motes])
        for (let k = 0; k < count(q) * 16; k++) assert.ok(Number.isFinite(q.d[k]), `${q.m.name} ${s.move}`)
    }
  }
  const begin = (move: string, more: Partial<Seer> = {}) => {
    Object.assign(s, { state: 'attack', move, id: move, t: 0, special: false, super: false, limb: '' }, more)
    s.count++
  }
  const hit = (move: string, more: Partial<Parameters<typeof f.strike>[0]> = {}) =>
    f.strike({ x: x + dir * 0.8, y: 1.2 + s.y, dir, kind: 'heavy', move, by: side, side: 1 - side, ...more })
  const rest = () => {
    Object.assign(s, { state: 'idle', move: null, id: '', special: false, super: false, reads: 0, clip: '', y: 0 })
    at.foe = 0
  }
  return { fx, f, s, at, cam, glass, motes, count, live, step, begin, hit, rest, dir, x }
}

test('without Grok nothing is drawn or worked out', () => {
  const { fx, f, cam, live } = ring()
  for (let i = 0; i < 30; i++) fx.update(1 / 60, cam, 1 / 60)
  assert.equal(live(), 0)
  f.warm()
  assert.ok(live() > 1)
  fx.clear()
  assert.equal(live(), 0)
  fx.dispose()
})

test('every move of Grok shows and dies away on both sides and in the corner', () => {
  for (const [quality, x, side] of [
    ['high', 0, 0],
    ['low', -3.6, 1],
    ['high', 3.6, 0],
  ] as const) {
    const g = ring(quality, x, side)
    g.step(5)
    for (const move of ['A', 'B', 'C', 'dC', 'S', 'fS', 'dS', 'G', 'jA', 'jB', 'jC', 'jS']) {
      const air = move.startsWith('j')
      g.s.y = air ? 1 : 0
      g.at.foe = air ? 0.8 : 0
      g.begin(move, { special: move.includes('S') })
      g.step(12)
      assert.ok(g.hit(move, { launch: move === 'dC', slam: move === 'dS' || move === 'jC' || move === 'jS' }))
      g.step(4, 0)
      assert.ok(g.live() > 0, move)
      for (let k = 0; k < g.count(g.glass); k++) {
        assert.ok(g.glass.d[k * 16 + 1] >= 0, `${move} stays above the floor`)
        assert.ok(Math.abs(g.glass.d[k * 16]) <= 5.3, `${move} stays in the hall`)
      }
      g.at.foe = -0.6
      g.step(10)
      g.rest()
      g.step(5)
    }
    for (const how of ['rDuck', 'rSlip!+', 'rHop', 'rBack']) {
      g.rest()
      g.step(120)
      g.begin('bS', { special: true, reads: 0.3 })
      g.step(6)
      g.s.reads = 0
      g.step(60)
      g.f.caught({ x: x + g.dir * 0.5, y: 1.2, side, read: how.includes('!') ? 'known' : 'new' }, how)
      g.begin(how.slice(0, 5), { special: true })
      g.step(10, 0)
      assert.ok(g.count(g.glass) >= 5 && g.count(g.glass) <= 16, `${how} holds ${g.count(g.glass)} shards`)
      g.step(12, 0.005)
      g.hit('rMid')
      g.step(5)
    }
    g.rest()
    g.step(300)
    assert.equal(g.live(), 0)
    g.fx.dispose()
  }
})

test('a thrown foe is followed by glass until the floor is reached', () => {
  const g = ring()
  g.begin('G')
  g.step(6)
  Object.assign(g.s, { state: 'cinema', move: null, id: '', clip: 'scene', clock: 0 })
  g.step(30)
  assert.ok(g.count(g.glass) >= 3)
  g.at.foe = -0.75
  g.s.foe = (bone) => [g.x + 1, bone === 'root' ? 0.15 : 0.2, 0]
  g.step(3)
  assert.ok(g.count(g.motes) > 0)
  g.rest()
  g.step(200)
  assert.equal(g.live(), 0)
  g.fx.dispose()
})

test('the last blow of the super waits before it bursts, and a reset takes everything away', () => {
  const g = ring()
  g.step(2)
  g.f.release(0)
  g.s.flash = true
  g.step(20)
  g.s.flash = false
  for (const move of ['T', 'T2', 'T3', 'T4', 'T5']) {
    g.begin(move, { super: true })
    g.step(10)
    g.hit(move, { kind: 'solid' })
    g.step(10)
  }
  g.begin('T6', { super: true })
  g.step(12)
  g.hit('T6', { kind: 'crush' })
  g.step(15, 0)
  const held = g.count(g.glass)
  g.step(15)
  assert.ok(g.count(g.glass) > held)
  g.hit('T6', { kind: 'crush' })
  g.step(3)
  g.fx.clear()
  assert.equal(g.live(), 0)
  for (let i = 0; i < 60; i++) g.f.update(1 / 60, 1 / 60)
  assert.equal(g.live(), 0)
  g.fx.dispose()
})

test('the mirror and the shaking of a shard never jump, however long the glass has been shown', () => {
  const glass = new Glass(uniforms(), sparing(), new THREE.Group(), chance(3), 4),
    b = glass.bits.hang(glass.bits.add(0, 1, 0, 0, 0, 0, 0.05, 1), 0, 1e6, 1)
  b.shake = 0.01
  const tiny = 1e-5
  for (const at of [4 * Math.PI, 1000, 2000]) {
    glass.update(0, at - tiny - glass.clock)
    const was = glass.now.value * 0.5,
      x = glass.pool.data[0]
    glass.update(0, 2 * tiny)
    const turned = glass.now.value * 0.5 - was
    assert.ok(Math.abs(Math.sin(turned)) < 1e-3 && Math.cos(turned) > 0, `mirror at ${at}`)
    assert.ok(Math.abs(glass.pool.data[0] - x) < 1e-4, `shake at ${at}`)
  }
  glass.dispose()
})
