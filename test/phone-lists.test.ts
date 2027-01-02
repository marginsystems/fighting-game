import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { BoxGeometry, BufferAttribute, BufferGeometry, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three'
import { FAR, NEAR, thin, type Solid } from '../src/stage/thin.ts'
import { grow, grown, mirrorTwin, readLists, type ShortList } from '../src/stage/lists.ts'
import { at, raw, stageModel } from './stage-model.ts'
import { MIRROR_ONLY, NO_MIRROR } from '../src/view/layers.ts'

const wall = (bump: (x: number) => number, chart: (x: number, y: number, u: number) => number): Solid => {
  const { attributes, index } = new PlaneGeometry(4, 4, 40, 40)
  const { position, normal, uv } = attributes
  const places = new Float32Array(position.count * 3)
  const at = new Float32Array(position.count * 2)
  for (let i = 0; i < position.count; i++) {
    places.set([position.getX(i), position.getY(i), bump(position.getX(i))], i * 3)
    at.set([chart(position.getX(i), position.getY(i), uv.getX(i)), uv.getY(i)], i * 2)
  }
  return {
    index: Uint32Array.from(index?.array ?? []),
    places,
    ways: Float32Array.from(normal.array),
    charts: [{ at, slack: 0.002 }],
  }
}
const straight = (x: number, y: number, u: number) => u

test('a flat wall needs few triangles, and its bricks stay where they were', async () => {
  const solid = wall(() => 0, straight)
  const { index, extra } = await thin(solid, { off: NEAR, look: 0.12 })
  assert.ok(index.length * 20 < solid.index.length, `${index.length / 3}`)
  assert.equal(extra.length, 0)
  const at = solid.charts?.[0].at ?? []
  for (const i of index) assert.ok(Math.abs(at[i * 2] - (solid.places[i * 3] + 2) / 4) < 1e-5)
})

test('where the bricks do not run on, no triangle reaches across', async () => {
  const jump = wall(
    () => 0,
    (x, y, u) => u + (x > 0.05 ? 3 : 0),
  )
  const { index, extra } = await thin(jump, { off: NEAR, look: 0.12 })
  assert.ok(index.length < jump.index.length)
  const at = [...(jump.charts?.[0].at ?? []), ...extra.flatMap(({ charts }) => charts)]
  const place = (i: number) => (i * 3 < jump.places.length ? i : extra[i - jump.places.length / 3].place)
  let wide = 0
  for (let i = 0; i < index.length; i += 3) {
    const of = [index[i], index[i + 1], index[i + 2]]
    const u = of.map((v) => at[v * 2])
    const x = of.map((v) => jump.places[place(v) * 3])
    const steep = (Math.max(...u) - Math.min(...u)) / (Math.max(...x) - Math.min(...x))
    if (steep > 1) wide += Math.max(...x) - Math.min(...x)
  }
  assert.ok(wide / index.length < 0.11, `${wide}`)
})

test('a wall with waves keeps them, for the mirror with fewer triangles', async () => {
  const solid = wall((x) => Math.sin(x * 4) * 0.2, straight)
  const near = await thin(solid, { off: NEAR, look: 0.12 })
  const far = await thin(solid, { off: FAR, look: 0.12, loose: true })
  const deep = near.index.map((i) => Math.round((solid.places[i * 3 + 2] ?? 0) * 100))
  assert.ok(far.index.length < near.index.length && near.index.length < solid.index.length)
  assert.ok(deep.some((z) => z > 17) && Math.min(...[...near.index].map((i) => solid.places[i * 3 + 2])) < -0.17)
})

const plain = (values: number[], size: number) => new BufferAttribute(Int16Array.from(values), size, true)

test('new corners take their place from one corner and their turn from another', () => {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', plain([1, 2, 3, 4, 5, 6, 7, 8, 9], 3))
  geometry.setAttribute('normal', plain([0, 0, 1, 0, 1, 0, 1, 0, 0], 3))
  geometry.setAttribute('uv', plain([0, 0, 0, 0, 0, 0], 2))
  geometry.setIndex([0, 1, 2])
  const near = new BufferAttribute(Uint16Array.from([0, 1, 3]), 1)
  const short: ShortList = {
    corners: 3,
    from: Uint32Array.from([2, 1]),
    charts: Float32Array.from([0.5, -0.25]),
    near,
    far: near,
  }
  assert.ok(!grown(geometry, short))
  grow(geometry, short)
  assert.ok(grown(geometry, short), 'this one gets its twin for the mirror')
  assert.ok(!grown(geometry, undefined))
  const { position, normal, uv } = geometry.attributes
  assert.deepEqual([...position.array].slice(9), [7, 8, 9])
  assert.deepEqual([...normal.array].slice(9), [0, 1, 0])
  assert.ok(Math.abs(uv.getX(3) - 0.5) < 1e-3 && Math.abs(uv.getY(3) + 0.25) < 1e-3)
  assert.equal(geometry.index, near)
})

test('the mirror sees the twin, the fight the thing itself', () => {
  const mesh = new Mesh(new BoxGeometry(), new MeshBasicMaterial())
  const far = new BufferAttribute(Uint16Array.from([0, 1, 2]), 1)
  const twin = mirrorTwin(mesh, far, mesh.material)
  assert.equal(mesh.layers.mask, 1 << NO_MIRROR)
  assert.equal(twin.layers.mask, 1 << MIRROR_ONLY)
  assert.equal(twin.geometry.index, far)
  assert.equal(twin.geometry.attributes.position, mesh.geometry.attributes.position)
  assert.equal(twin.parent, mesh)
})

test('the short lists on disk belong to the hall on disk', async () => {
  const lists = await readLists(raw('phone-lists.bin'))
  const { nodes, meshes, accessors } = stageModel(readFileSync(at('stage.glb')))
  const sum = { whole: 0, near: 0, far: 0 }
  for (const [name, { corners, from, near, far }] of lists) {
    const node = nodes.find((n) => n.name === name)
    assert.ok(node, name)
    const [surface] = meshes[node.mesh].primitives
    assert.equal(accessors[surface.attributes.POSITION].count, corners, `${name}: tools/stage/phone_lists.ts`)
    const all = corners + from.length / 2
    for (const { array } of [near, far])
      assert.ok(
        array.every((i) => i < all),
        name,
      )
    assert.ok(
      from.every((i) => i < corners),
      name,
    )
    sum.whole += accessors[surface.indices].count
    sum.near += near.count
    sum.far += far.count
  }
  assert.ok(lists.size > 80)
  assert.ok(sum.near < sum.whole * 0.7 && sum.far < sum.whole * 0.2, JSON.stringify(sum))
})
