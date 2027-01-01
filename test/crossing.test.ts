import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { activeStage, mountChoice, stageChoice } from '../src/stage/choice.ts'
import { createPlace } from '../src/audio/place.ts'
import { createRoam, standOn, Trace } from '../src/game/roam.ts'
import { createLight } from '../src/stage/light.ts'
import { createRoute } from '../src/stage/crossing/index.ts'
import { createFreight } from '../src/stage/crossing/freight.ts'
import { createExpress } from '../src/stage/crossing/express.ts'
import { createBridge } from '../src/stage/crossing/bridge.ts'
import { createCanyon } from '../src/stage/crossing/canyon.ts'
import { loadCrossing } from '../src/stage/crossing/load.ts'

test('The Crossing is a separate opt-in place', () => {
  assert.equal(stageChoice('?muted&stage=crossing'), 'crossing')
  assert.equal(stageChoice('?stage=night-market'), 'night-market')
  assert.equal(stageChoice('?stage=express'), 'foundry')
  assert.equal(stageChoice(''), 'foundry')
})

test('the last car clears the frame before the train wraps, including on replay', () => {
  const a = createRoute(),
    b = createRoute()
  for (let i = 0; i < 240; i++) a.move(0.4)
  b.move(96)
  assert.ok(Math.abs(a.tail - b.tail) < 1e-8)
  assert.ok(a.tail > 3 && a.wake > 0.8)
  a.move(60)
  assert.equal(a.wake, 0)
  let before = a.tail,
    wraps = 0
  for (let i = 0; i < 1400; i++) {
    a.move(1)
    if (a.tail < before) {
      assert.ok(before > 50)
      assert.ok(a.tail + 108 < -50)
      wraps++
    }
    before = a.tail
  }
  assert.equal(wraps, 2)
  a.reveal()
  a.move(60)
  assert.ok(Math.abs(a.tail) < 1e-8)
  a.reset()
  assert.equal(a.tail, -38)
})

function geometry(object: T.Object3D | undefined): T.BufferGeometry {
  assert.ok(object instanceof T.Mesh && object.geometry instanceof T.BufferGeometry)
  return object.geometry
}

for (const low of [false, true]) {
  const props = { low, metal: {}, wood: {} }
  test('wind arch closes every ring across the texture seam, low=' + low, () => {
    const { group } = createCanyon({ low, rock: {} })
    const { position, color, normal, uv } = geometry(group.getObjectByName('Wind arch')).attributes
    const sides = low ? 16 : 30
    assert.equal(position.count, (low ? 47 : 100) * (sides + 1))
    for (let first = 0; first < position.count; first += sides + 1) {
      const last = first + sides
      for (const attr of [position, color, normal]) {
        assert.deepEqual(
          new T.Vector3().fromBufferAttribute(attr, first),
          new T.Vector3().fromBufferAttribute(attr, last),
        )
      }
      assert.ok(Math.abs(new T.Vector3().fromBufferAttribute(normal, first).length() - 1) < 1e-6)
      assert.equal(uv.getX(first), uv.getX(last))
      assert.equal(uv.getY(last), uv.getY(first))
    }
  })

  test('freight floor meets the feet and leaves a clear loading gauge, low=' + low, () => {
    const { group, walls, deck } = createFreight(props)
    const planks = geometry(group.children.find((o) => o instanceof T.Mesh && o.material === deck))
    planks.computeBoundingBox()
    const box = planks.boundingBox
    assert.ok(box)
    assert.ok(Math.abs(box.max.y) < 1e-5)
    assert.ok(box.min.z < -1.8 && box.max.z > 1.8)
    for (const { wall } of walls) {
      const b = new T.Box3().setFromObject(wall, true)
      assert.ok(b.min.x > 4.8 || b.max.x < -4.8)
    }
    const express = createExpress(props)
    express.position.z = -6.6
    const bounds = new T.Box3().setFromObject(express, true)
    assert.ok(bounds.max.z < box.min.z - 2)
    assert.ok(Math.abs(bounds.min.y + 1.1) < 0.08)
    const bridge = createBridge(props)
    bridge.update(17)
    const x = bridge.group.position.x
    bridge.update(17 + 24)
    assert.equal(bridge.group.position.x, x)
  })

  test('deck boards have intact normals and correctly packed wear maps, low=' + low, () => {
    const oak = new T.Texture()
    const iron = new T.Texture()
    const { group, deck } = createFreight({ low, wood: { roughnessMap: oak }, metal: { roughnessMap: iron } })
    assert.equal(deck.aoMap, oak)
    assert.equal(deck.metalnessMap, null)
    const steel = group.children.find(
      (o) => o instanceof T.Mesh && o.material instanceof T.MeshStandardMaterial && o.material.name === 'Ironwork',
    )
    assert.ok(steel instanceof T.Mesh && steel.material instanceof T.MeshStandardMaterial)
    assert.equal(steel.material.aoMap, iron)
    assert.equal(steel.material.metalnessMap, iron)
    const planks = geometry(group.children.find((o) => o instanceof T.Mesh && o.material === deck))
    const { normal, uv } = planks.attributes
    const n = new T.Vector3()
    let bevel = false
    for (let i = 0; i < normal.count; i++) {
      n.fromBufferAttribute(normal, i)
      assert.ok(Math.abs(n.length() - 1) < 1e-5)
      assert.ok(Number.isFinite(uv.getX(i)) && Number.isFinite(uv.getY(i)))
      if (n.y > 0 && n.y < 1) bevel = true
    }
    if (!low) assert.ok(bevel)
  })

  test('the shipped maps match the device and both volumes contain light, low=' + low, async (t) => {
    const files: string[] = []
    function read(url: string) {
      const name = url.split('/').at(-1)
      assert.ok(name)
      files.push(name)
      return readFileSync(new URL('../public/crossing/' + name, import.meta.url))
    }
    t.mock.method(T.TextureLoader.prototype, 'loadAsync', async (url: string) => {
      assert.ok(read(url).length > 0)
      return new T.Texture()
    })
    t.mock.method(globalThis, 'fetch', async (url: string) => new Response(new Uint8Array(read(url))))
    const { bake, raw } = await loadCrossing({ capabilities: { getMaxAnisotropy: () => 16 } }, low)
    const volumes: readonly { counts: readonly number[] }[] = bake.field.volumes
    assert.equal(volumes.length, 2)
    const bytes = volumes.reduce((n, v) => n + v.counts.reduce((k, x) => k * x, 36), 0)
    assert.equal(bytes, raw.byteLength)
    assert.ok(files.includes('sky.webp'))
    const maps = files.filter((f) => f.endsWith('.webp') && f !== 'sky.webp')
    assert.equal(maps.length, 11)
    assert.ok(maps.every((f) => f.endsWith('-s.webp') === low))
    const light = createLight({ bake, raw })
    assert.ok(light.baked)
    for (const x of [-4, 0, 4, 7])
      for (const [sky, bounce] of [
        [1, 0],
        [0, 1],
      ]) {
        light.mix(sky, bounce)
        const rgb: readonly number[] = light.field.at([x, 1, 0], [0, -1, 0])
        assert.ok(rgb.every(Number.isFinite) && rgb.some((v) => v > 0), [x, sky, bounce, ...rgb].join(','))
      }
    light.dispose()
  })
}

test('wheel pairs keep their spacing across irregular audio updates', (t) => {
  const previous = activeStage()
  const plays: { name: string; at: number }[] = []
  t.after(() => mountChoice(previous))
  mountChoice('crossing')
  const catalog: unknown = JSON.parse(readFileSync('public/audio/bank.json', 'utf8'))
  assert.ok(catalog && typeof catalog === 'object' && 'sounds' in catalog)
  const bank = catalog.sounds
  assert.ok(bank && typeof bank === 'object')
  const place = createPlace({
    has: (id: string) => id in bank,
    play: (name: string, { at }: { at: number }) => {
      assert.ok(name in bank, name)
      plays.push({ name, at })
    },
  })
  place.start(2)
  for (const time of [2.28, 2.53, 2.56, 3.5]) place.run(time)
  const pairs = plays.filter((p) => p.name === 'latch')
  assert.equal(pairs.length, 6)
  assert.ok(pairs.every(({ at }, i) => Math.abs(at - (2.15 + Math.floor(i / 2) * 0.5 + (i % 2) * 0.1)) < 1e-6))
  assert.ok(!plays.some((p) => ['furnace', 'hammer', 'thunder'].includes(p.name)))
})

test('freight entry and remote walking stay on the deck without changing the wire samples', (t) => {
  standOn('crossing')
  t.after(() => standOn('foundry'))
  function onDeck(position: unknown) {
    assert.ok(position && typeof position === 'object' && 'x' in position && 'y' in position && 'z' in position)
    const { x, y, z } = position
    assert.ok(typeof x === 'number' && Math.abs(x) <= 4.68)
    assert.ok(typeof z === 'number' && Math.abs(z) <= 1.32)
    assert.equal(y, 0)
  }
  for (const edge of [-1, 1]) {
    const player = createRoam(() => (edge < 0 ? 0 : 1))
    player.enter()
    onDeck(player.me)
    const p = [edge * 12, 8, 0, 3, 0]
    Object.freeze(p)
    const trace = new Trace(p)
    assert.ok('now' in trace)
    onDeck(trace.now)
    trace.hear(p, 0, 0)
    onDeck(trace.step(0.25, 0.04))
  }
})
