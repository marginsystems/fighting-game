import { present } from './present.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { zones, turn, frontFirst, inRows, sorted, tidy, FLOOR, arrange } from '../src/stage/order.ts'

const walls = (depths: number[], size = 6) => {
  const p: number[] = [],
    ix: number[] = []
  depths.forEach((z, i) => {
    p.push(-size, 0, z, size, 0, z, size, size, z, -size, size, z)
    ix.push(...[0, 1, 2, 0, 2, 3].map((k) => k + i * 4))
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3))
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(ix), 1))
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial())
  new THREE.Group().add(m)
  return m
}
const drawn = (m: THREE.Mesh) => {
    const { start, count } = m.geometry.drawRange,
      ix = present(m.geometry.index).array
    return Array.from(ix.subarray(start, Math.min(ix.length, start + count)))
  },
  depth = (m: THREE.Mesh) =>
    drawn(m)
      .filter((_, i) => i % 3 === 0)
      .map((i) => m.geometry.attributes.position.getZ(i)),
  threes = (l: number[]) => {
    const o = []
    for (let i = 0; i < l.length; i += 3) o.push(l.slice(i, i + 3).join())
    return o.sort()
  }

test('triangles with the same key keep their order, and none turns round', () => {
  const { ix, keys } = sorted(new Uint16Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]), new Uint16Array([5, 1, 5, 0]), 8)
  assert.deepEqual([...ix], [9, 10, 11, 3, 4, 5, 0, 1, 2, 6, 7, 8])
  assert.deepEqual([...keys], [0, 1, 5, 5])
  assert.ok(ix instanceof Uint16Array)
})

test('a mesh that stands in several zones comes in pieces, the nearest first, nothing is lost or drawn twice', () => {
  const m = walls([-15, -7, -2, 0, -10, -7.2]),
    all = threes([...present(m.geometry.index).array]),
    group = m.parent,
    corners = m.geometry.attributes.position
  m.layers.set(3)
  const list = [m, ...zones(m)]
  assert.equal(list.length, 4)
  assert.deepEqual(
    list.map((o) => [...new Set(depth(o))].map((z) => +z.toFixed(1))),
    [[0, -2], [-7, -7.2], [-10], [-15]],
  )
  assert.deepEqual(threes(list.flatMap(drawn)), all)
  for (const o of list) {
    assert.equal(o.parent, group)
    assert.equal(o.geometry.attributes.position, corners)
    assert.equal(o.geometry.index, m.geometry.index)
    assert.equal(o.material, m.material)
    assert.equal(o.layers.mask, 8)
  }
  const turns = list.map((o) => o.renderOrder)
  assert.deepEqual(
    [...turns].sort((a, b) => a - b),
    turns,
  )
  assert.ok(turns[0] < FLOOR && turns[1] > FLOOR)
  assert.ok(turns[0] > -1 && turns[3] < 1)
})

test('inside of a zone the nearest corner counts, in steps of half a metre: things that the file holds twice stay as they were, however they are cut into triangles, and painted steel keeps its whole list', () => {
  const make = () => {
    const m = walls([-3, -1, -1.1, 0]),
      ix = present(m.geometry.index).array,
      p = m.geometry.attributes.position
    for (const i of [4, 5, 6, 7, 8, 9, 10, 11]) {
      p.setX(i, 2)
      p.setY(i, i % 4 < 2 ? 0 : 6)
      p.setZ(i, i % 4 === 0 || i % 4 === 3 ? -4 : -1)
    }
    ix.set([8, 9, 11, 9, 10, 11], 12)
    return m
  }
  const m = make(),
    first = drawn(m)
  assert.deepEqual(zones(m), [])
  assert.deepEqual(drawn(m), [...first.slice(18), ...first.slice(6, 18), ...first.slice(0, 6)])
  const old = make()
  assert.deepEqual(zones(old, false), [])
  assert.deepEqual(drawn(old), first)
})

test('what lies under the floor of the ring comes after it', () => {
  const m = walls([0, 1]),
    p = m.geometry.attributes.position
  for (const i of [4, 5, 6, 7]) {
    p.setY(i, -0.3)
    p.setZ(i, i < 6 ? 1 : -3)
  }
  assert.deepEqual(
    [m, ...zones(m)].map((o) => [depth(o)[0], o.renderOrder > FLOOR]),
    [
      [0, false],
      [1, true],
    ],
  )
})

test('the walls of the drain end where the floor begins and come after it, a strip on the floor comes before', () => {
  const pair = (low: number, high: number) => {
    const m = walls([0, 1]),
      p = m.geometry.attributes.position
    for (const i of [4, 5]) p.setY(i, low)
    for (const i of [6, 7]) p.setY(i, high)
    return [m, ...zones(m)].map((o) => o.renderOrder > FLOOR)
  }
  assert.deepEqual(pair(-0.6, 0), [false, true])
  assert.deepEqual(pair(-0.6, 0.1), [false])
  assert.deepEqual(pair(-0.001, -0.001), [false])
})

test('in the same zone the mesh whose visible sides stand nearer comes first, and what is turned away does not count', () => {
  const at = (...d: number[]) => {
      const m = walls(d)
      zones(m)
      return m.renderOrder
    },
    turned = () => {
      const m = walls([-8, -6]),
        ix = present(m.geometry.index).array
      for (const i of [6, 9]) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]]
      zones(m)
      return m.renderOrder
    }
  assert.ok(at(-6) < at(-7) && at(-7) < at(-8) && at(-8) < at(-10))
  assert.ok(at(-8, -6) < at(-8))
  assert.ok(Math.abs(turned() - at(-8)) < 1e-9)
})

test('what hardly covers anything gets no draw of its own', () => {
  const small = walls([-15, 0], 1),
    p = small.geometry.attributes.position
  for (const i of [4, 5, 6, 7]) p.setX(i, p.getX(i) * 0.05)
  const was = [...present(small.geometry.index).array]
  assert.deepEqual(zones(small), [])
  assert.deepEqual(threes([...present(small.geometry.index).array]), threes(was))
  assert.ok(small.renderOrder > FLOOR)
})

test('whole numbers of a file and a turned mesh are read where they stand in the hall', () => {
  const m = walls([-7, 0]),
    p = m.geometry.attributes.position,
    flat = new Int16Array(p.count * 4)
  for (let i = 0; i < p.count; i++)
    for (let k = 0; k < 3; k++) flat[i * 4 + k] = Math.round((p.getComponent(i, k) / 8) * 32767)
  m.geometry.setAttribute(
    'position',
    new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(flat, 4), 3, 0, true),
  )
  m.scale.setScalar(8)
  m.rotation.y = Math.PI
  m.position.z = -7
  const z = m.geometry.attributes.position,
    list = [m, ...zones(m)]
  assert.deepEqual(
    list.map((o) => Math.round(z.getZ(drawn(o)[0]) * 8)),
    [-7, 0],
  )
})

test('a moving part gets the turn of the depth where its machine stands, and its triangles stay as they are: the chain of the furnace shows only the first links', () => {
  const near = walls([-1]),
    far = walls([-9, -8]),
    was = [...present(far.geometry.index).array]
  turn(near, -1)
  turn(far, -8.5)
  assert.deepEqual([...present(far.geometry.index).array], was)
  assert.ok(near.renderOrder < FLOOR && FLOOR < far.renderOrder)
  const behind = far.renderOrder
  turn(far, -8)
  assert.ok(FLOOR < far.renderOrder && far.renderOrder < behind)
  turn(far, 3)
  assert.ok(far.renderOrder < near.renderOrder)
})

test('the crowd is drawn row by row, everybody once, from near to far, and somebody behind the camera does not pull the first row to the front', () => {
  const z = [-12.3, -5.2, -6.4, -3.5, -12.2, -5.45, 13.2],
    all = inRows([0, 1, 2, 3, 4, 5, 6], (i) => z[i])
  assert.deepEqual(all, [
    { mine: [6, 3, 1, 5], z: -5.45 },
    { mine: [2], z: -6.4 },
    { mine: [4, 0], z: -12.3 },
  ])
  const at = (z: number) => {
      const m = walls([0])
      turn(m, z)
      return m.renderOrder
    },
    turns = all.map((r) => at(r.z))
  assert.ok(turns[0] < turns[1] && turns[1] < turns[2] && at(-5) < turns[0] && turns[0] < FLOOR)
  assert.deepEqual(
    inRows([], (i) => z[i]),
    [],
  )
})

test('the chest of a worker is drawn before his back', () => {
  const m = walls([-0.2, 0.1, -0.05, 0.3])
  frontFirst(m.geometry)
  assert.deepEqual(
    [...new Set(depth(m))].map((z) => +z.toFixed(2)),
    [0.3, 0.1, -0.05, -0.2],
  )
})

test('a worker keeps every triangle, and a corner is hardly worked out twice', () => {
  const g = new THREE.SphereGeometry(1, 40, 24),
    index = present(g.index),
    ix = index.array,
    { count } = g.attributes.position,
    { array: at } = g.attributes.position,
    faces = (l: ArrayLike<number>) =>
      Array.from({ length: l.length / 3 }, (_, t) => {
        const f = [l[t * 3], l[t * 3 + 1], l[t * 3 + 2]],
          k = f.indexOf(Math.min(...f))
        return [...f.slice(k), ...f.slice(0, k)].join()
      }).sort(),
    worked = (l: ArrayLike<number>) => {
      const held: number[] = []
      let n = 0
      for (let i = 0; i < l.length; i++)
        if (!held.includes(l[i])) {
          held.push(l[i])
          if (held.length > 20) held.shift()
          n++
        }
      return n
    }
  for (let t = ix.length / 3 - 1; t > 0; t--)
    for (let j = 0, o = ((t * 7919) % (t + 1)) * 3; j < 3; j++) [ix[t * 3 + j], ix[o + j]] = [ix[o + j], ix[t * 3 + j]]
  const was = faces(ix)
  assert.ok(worked(ix) > count * 4, 'scattered to begin with')
  frontFirst(g)
  assert.deepEqual(faces(ix), was, 'the same triangles, none of them turned over')
  assert.ok(worked(ix) < count * 1.25)
  const middle = (from: number, to: number) => {
    let z = 0
    for (let i = from; i < to; i++) z += at[ix[i] * 3 + 2]
    return z / (to - from)
  }
  assert.ok(
    middle(0, ix.length / 4) > middle((ix.length * 3) / 4, ix.length) + 0.5,
    'what looks at the eye comes first',
  )
  assert.equal(tidy(new Uint16Array(0), 0).length, 0)
})

test('the shrine: what stands still goes into zones, a moving part goes by where it stands, water and plants are left alone', () => {
  const root = new THREE.Group(),
    mill = new THREE.Group(),
    wheel = new THREE.Group(),
    ground = walls([0]),
    stones = walls([-10, 0]),
    door = walls([0]),
    water = walls([-3]),
    plants = new THREE.InstancedMesh(walls([0]).geometry, new THREE.MeshBasicMaterial(), 2)
  stones.geometry = stones.geometry.toNonIndexed()
  water.material = new THREE.MeshBasicMaterial({ transparent: true })
  wheel.position.z = -9.5
  wheel.add(door)
  mill.add(wheel)
  root.add(ground, stones, water, plants, mill)
  const was = [...present(door.geometry.index).array]
  arrange({ ground, still: [root, mill], moving: [mill] })
  assert.equal(ground.renderOrder, FLOOR)
  assert.equal(water.renderOrder, 0)
  assert.equal(plants.renderOrder, 0)
  assert.ok(door.renderOrder > FLOOR)
  assert.deepEqual([...present(door.geometry.index).array], was)
  assert.deepEqual(mill.children, [wheel])
  const pieces = root.children.filter(
      (o): o is THREE.Mesh => o instanceof THREE.Mesh && o.material === stones.material,
    ),
    drawn = pieces.flatMap((o) =>
      [...present(o.geometry.index).array].slice(
        o.geometry.drawRange.start,
        o.geometry.drawRange.start + o.geometry.drawRange.count,
      ),
    )
  assert.equal(pieces.length, 2)
  assert.ok(pieces[0].renderOrder < FLOOR && FLOOR < pieces[1].renderOrder)
  assert.deepEqual(
    drawn.sort((a, b) => a - b),
    Array.from({ length: 12 }, (_, i) => i),
  )
})
