import { mesh, posesOf } from './mesh.ts'
import { readBake } from '../src/stage/bake.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { stageChoice } from '../src/stage/choice.ts'
import { createLight } from '../src/stage/light.ts'
import { loadMarket } from '../src/stage/night-market/load.ts'
import { createAudience, spectatorFaces } from '../src/stage/night-market/audience.ts'
import { hangLanterns, lanterns } from '../src/stage/night-market/lanterns.ts'
import { createStreet } from '../src/stage/night-market/street.ts'
import { makeRails } from '../src/stage/night-market/rail.ts'

const read = (name: string) => readFileSync(new URL('../public/' + name, import.meta.url))
const binary = (name: string) => new Uint8Array(read(name)).buffer

test('Night Market is opt-in and survives unrelated options', () => {
  assert.equal(stageChoice('?muted&stage=night-market&quality=low'), 'night-market')
  assert.equal(stageChoice('?stage=shrine'), 'shrine')
  assert.equal(stageChoice('?stage=night'), 'foundry')
  assert.equal(stageChoice(''), 'foundry')
})

test('equipment removal never splices corners of different triangles together', () => {
  const parts = Uint8Array.of(0, 1, 2, 6, 10, 14)
  const indices = Uint16Array.of(0, 1, 3, 2, 4, 5, 3, 1, 5, 0, 1, 2)
  assert.deepEqual([...spectatorFaces(indices, parts)], [2, 4, 5, 0, 1, 2])
})

test('a missing close crowd mesh still leaves the base spectators available', async (t) => {
  const raw = binary('stage/crowd.bin')
  t.mock.method(THREE.TextureLoader.prototype, 'loadAsync', () => Promise.resolve(new THREE.Texture()))
  t.mock.method(globalThis, 'fetch', (url: string) =>
    Promise.resolve({
      ok: !url.endsWith('crowd_near.bin'),
      json: () => Promise.resolve({}),
      arrayBuffer: () => Promise.resolve(raw),
    }),
  )
  const { file, near, textures } = await loadMarket({ capabilities: { getMaxAnisotropy: () => 4 } }, false)
  assert.equal(near, null)
  assert.equal(file, raw)
  const audience = createAudience({ group: new THREE.Group(), uniforms: {}, file, near, textures, simple: false })
  assert.ok(audience.group.children.length)
  audience.dispose()
  Object.values(textures).forEach((t) => t.dispose())
})

test('cool and warm probes can be faded independently at both walls and mid-lane', () => {
  const light = createLight({
    raw: binary('night-market/field.bin'),
    bake: readBake(JSON.parse(read('night-market/bake.json').toString())),
  })
  assert.ok(light.baked)
  for (const x of [-5, 0, 5]) {
    const at = () => light.field.at([x, 1, 0], [0, 1, 0])
    light.mix(1, 0)
    const sky = at()
    assert.ok(sky[2] > sky[0])
    light.mix(0, 1)
    const lamp = at()
    assert.ok(lamp[0] > lamp[2])
    light.mix(0, 0)
    assert.deepEqual(at(), [0, 0, 0])
  }
  light.dispose()
})

for (const simple of [true, false])
  test('Night Market scene and reactions on ' + (simple ? 'phone' : 'desktop'), () => {
    const group = new THREE.Group()
    const materials = Object.fromEntries(
      'wood fabric metal roof glow plaster goods stone'.split(' ').map((k) => [k, new THREE.MeshBasicMaterial()]),
    )
    createStreet({ group, materials, simple })
    assert.equal(group.children.length, 8)
    for (const o of group.children) assert.ok(mesh(o).geometry.attributes.position.array.every(Number.isFinite))
    const walls = makeRails(group, materials)
    for (const w of walls) assert.ok(Math.abs(w.rail.position.x) > 5)
    const uniforms = { clock: { value: 0 }, sources: { value: lanterns.slice(0, 12).map(() => new THREE.Vector3()) } }
    const shades = hangLanterns({ group, materials, simple, uniforms })
    const first = uniforms.sources.value[0],
      rest = first.clone()
    shades.shake(-4.6, 1)
    shades.update(0.15)
    assert.ok(first.distanceTo(rest) > 0.01)
    shades.reset()
    shades.update(0)
    assert.deepEqual(first, rest)
    const audience = createAudience({
      group,
      uniforms,
      simple,
      textures: {},
      file: binary('stage/crowd.bin'),
      near: simple ? null : binary('stage/crowd_near.bin'),
    })
    const poses = posesOf(audience.group.children[0]).data
    function play(hit: boolean) {
      audience.reset()
      if (hit) audience.slam({ x: 3.5, power: 1.2 })
      for (let i = 0; i < 18; i++) audience.update(1 / 60, 1 / 60, { x: 1 })
      assert.ok(poses.every(Number.isFinite))
      return poses.slice()
    }
    assert.notDeepEqual(play(false), play(true))
    for (const name of ['cheer', 'gasp', 'chant', 'idle']) {
      audience.mood(name, 1)
      for (let i = 0; i < 80; i++) audience.update(0.04, 0.04, { x: -2 })
      assert.ok(poses.every(Number.isFinite))
    }
    audience.dispose()
    assert.equal(audience.group.parent, null)
  })
