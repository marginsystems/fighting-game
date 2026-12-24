// The stage: the baked files belong together, the browser mixes the light exactly like the bake does, and the budget holds.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { createLight } from '../src/stage/light.js'

const at = (n) => new URL(`../public/stage/${n}`, import.meta.url), raw = (n) => { const b = readFileSync(at(n)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }
const bake = JSON.parse(readFileSync(at('bake.json'))), grid = JSON.parse(readFileSync(at('grid.json'))), points = grid.counts[0] * grid.counts[1] * grid.counts[2], load = () => createLight({ grid, reduced: raw('probes.bin'), raw: raw('layers.bin'), bake })

test('stage: baked files have the size that belongs to the volume, the parts and the workers', () => {
  assert.equal(raw('probes.bin').byteLength, points * 8); assert.equal(raw('layers.bin').byteLength, (points + bake.layers.parts.length + bake.layers.people) * 36)
  const { crowd } = JSON.parse(readFileSync(new URL('../src/stage/layout.json', import.meta.url))); assert.equal(bake.layers.people, crowd.reduce((a, r) => a + r.n, 0)); assert.ok(bake.layers.people >= 50)
})

test('stage: light mixed in the browser equals the baked light, and follows a mood', () => {
  const light = load(), pics = [light.field.uniforms.streetDirection.value.image.data, light.field.uniforms.streetColor.value.image.data], was = pics.map((a) => a.slice()); assert.ok(light.baked)
  light.mix(.5, .5); assert.notDeepEqual(pics[1], was[1]); light.mix(1, 1)
  let far = 0, n = 0; pics.forEach((a, k) => { for (let i = 0; i < a.length; i++) { if (k === 0 && i % 4 < 3 && was[0][i - i % 4 + 3] < 24) continue; n++; if (Math.abs(a[i] - was[k][i]) > 12) far++ } }); assert.ok(far / n < .05, `${far} of ${n} values differ`)
})

test('stage: machines and workers have measured light of their own', () => {
  const light = load(); for (const n of bake.layers.parts) { const c = light.cube(n); assert.equal(c.length, 12); assert.ok(c.every((v) => [v.x, v.y, v.z].every((k) => Number.isFinite(k) && k >= 0)) && c.some((v) => v.length() > .01), n) }
  assert.equal(light.rows, bake.layers.people); assert.equal(light.people.image.data.length, light.rows * 48)
})

test('stage: inside the budget of 500,000 triangles and 24 MB', () => {
  const b = readFileSync(at('stage.glb')), json = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12))); let tris = 0; for (const m of json.meshes) for (const p of m.primitives) tris += json.accessors[p.indices].count / 3
  assert.ok(tris < 345000, `${tris} triangles without the crowd (130,000) and the pour (25,000)`)
  const size = (dir) => readdirSync(at(dir), { withFileTypes: true }).reduce((a, f) => a + (f.isDirectory() ? size(`${dir}${f.name}/`) : statSync(at(dir + f.name)).size), 0); assert.ok(size('./') < 24e6)
})
