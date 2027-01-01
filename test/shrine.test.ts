import { isDrawing, isMesh } from '../src/geometry.ts'
import { readBake } from '../src/stage/bake.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { createLight } from '../src/stage/light.ts'
import { stageChoice } from '../src/stage/choice.ts'
import { forest, height } from '../src/stage/shrine/forest.ts'
import { scan } from '../src/stage/shrine/scans.ts'
import { createLife } from '../src/stage/shrine/life.ts'
import { undergrowth } from '../src/stage/shrine/undergrowth.ts'

const read = (n: string) => readFileSync(new URL('../public/shrine/' + n, import.meta.url))
const model = (tag: string) => scan(new Uint8Array(read(tag + '.bin')).buffer)

test('the shrine needs an explicit selection', () => {
  for (const [search, expected] of [
    ['', 'foundry'],
    ['?stage=forest', 'foundry'],
    ['?muted&stage=shrine', 'shrine'],
  ]) {
    assert.equal(stageChoice(search), expected)
  }
})

test('both fields have six sides of daylight and six sides of independent bounce', () => {
  const bake = readBake(JSON.parse(read('bake.json').toString('utf8'))),
    raw = new Uint8Array(read('field.bin')).buffer
  const light = createLight({ raw, bake })
  assert.equal(light.baked, true)
  const at = light.field.at
  const p = [0, 1.2, 0],
    up = [0, 1, 0],
    down = [0, -1, 0]
  light.mix(1, 0)
  const sky = at(p, up)
  assert.ok(sky[2] > sky[0] && sky[2] > at(p, down)[2])
  light.mix(0, 1)
  const sun = at(p, down)
  assert.ok(sun[0] > sun[2])
  light.mix(0, 0)
  assert.deepEqual(at(p, up), [0, 0, 0])
  light.dispose()
})

for (const simple of [false, true])
  test('floor and reactions on ' + (simple ? 'phone' : 'desktop'), () => {
    const group = new THREE.Group(),
      rock = model('rock'),
      boulder = model('cliff')
    const material = new THREE.MeshStandardMaterial({ vertexColors: true })
    const { walls, mask } = forest({
      group,
      simple,
      rock,
      boulder,
      cliff: material,
      stone: material,
      bark: material,
      rope: material,
      moss: material,
      litter: material,
      leaves: material,
    })
    assert.equal(walls.length, 2)
    const outcrops = group.getObjectByName('Lichen outcrops')
    assert.ok(isMesh(outcrops) && outcrops.geometry.attributes.position.count > 0)
    assert.ok(mask.getObjectByName('Sleeping guardian'))
    for (let i = -10; i <= 10; i++) assert.ok(Math.abs(height(i / 10)) < 0.00001)
    assert.equal(height(-7.5), -0.45)
    const uniforms = { time: { value: 0 }, gain: { value: 1 } }
    const meadow = ['celandine', 'vinca', 'nettle', 'dock'].map(model)
    const plants = undergrowth({
      group,
      meadow,
      simple,
      uniforms,
      grass: model('grass'),
      fern: model('fern'),
      textures: {},
    })
    const life = createLife({ group, simple, uniforms, onLanding: (hit) => plants.slam(hit) })
    life.slam({ power: 1.3 })
    life.wall({ side: -1, power: 2 })
    life.ko()
    for (let tick = 0; tick < 144; tick++) {
      const dt = 1 / 60
      uniforms.time.value += dt
      plants.update(dt)
      life.update(dt, dt, {
        fighters: [
          { x: -0.5, y: tick < 15 ? 0.8 : 0 },
          { x: 1, y: 0 },
        ],
      })
    }
    group.updateMatrixWorld(true)
    group.traverse((o) => {
      if (!isDrawing(o)) return
      assert.ok(o.geometry.attributes.position.array.every(Number.isFinite), o.name)
      assert.ok(o.matrixWorld.elements.every(Number.isFinite), o.name)
    })
    life.reset()
    plants.reset()
    life.dispose()
    plants.dispose()
    group.traverse((o) => {
      if (isDrawing(o)) o.geometry.dispose()
    })
    material.dispose()
    rock.dispose()
    boulder.dispose()
  })
