import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import L from '../src/stage/layout.json' with { type: 'json' }
import { present } from './present.ts'
import { at, raw, stageModel } from './stage-model.ts'
import furnace from '../src/stage/furnace.json' with { type: 'json' }
import { readBake } from '../src/stage/bake.ts'
import { createLight, onFighters, opened, split } from '../src/stage/light.ts'
const bake = readBake(JSON.parse(readFileSync(at('bake.json'), 'utf8'))),
  F = bake.field,
  sizes = F.volumes.map((v) => v.counts.reduce((a, b) => a * b)),
  points = sizes[0] + sizes[1],
  load = () => createLight({ raw: raw('field.bin'), bake })

test('stage: baked files have the size that belongs to the volumes, the parts and the workers', () => {
  assert.ok(F.parts && F.people !== undefined)
  assert.equal(raw('field.bin').byteLength, (points + F.parts.length + F.people) * 36)
  const { crowd, patrol } = L,
    stand = crowd.reduce((a, r) => a + r.n, 0)
  assert.equal(F.people, stand + patrol.reduce((a, p) => a + p.lit, 0))
  assert.ok(stand >= 50)
})

test('stage: the light field on the graphics card is the baked one, side for side, and a mood changes cold and hot light apart', () => {
  const light = load(),
    u = light.field.uniforms,
    bytes = new Uint8Array(raw('field.bin')),
    most = Math.log2(1 + F.range * 200),
    value = (b: number) => (2 ** ((b / 255) * most) - 1) / 200,
    axes = [
      [1, 0, 0],
      [-1, 0, 0],
      [0, 1, 0],
      [0, -1, 0],
      [0, 0, 1],
      [0, 0, -1],
    ]
  assert.ok(light.baked)
  const { data, width, height, depth } = u.tField.value.image,
    [nx, ny, nz] = F.volumes[0].counts
  assert.deepEqual([width, height, depth], [nx, ny, nz * 12])
  for (let i = 0; i < 400; i++) {
    const p = (i * 7919) % sizes[0],
      k = i % 12,
      c = i % 3,
      want = value(bytes[p * 36 + k * 3 + c]),
      got = THREE.DataUtils.fromHalfFloat(data[(k * sizes[0] + p) * 4 + c])
    assert.ok(Math.abs(got - want) <= want * 0.002 + 1e-4, `${got} is not ${want}`)
  }
  const { origin, spacing } = F.volumes[0],
    cell = [30, 5, 10],
    p = (cell[0] + nx * (cell[1] + ny * cell[2])) * 36,
    place = origin.map((o, i) => o + spacing[i] * cell[i])
  for (const [cool, hot] of [
    [1, 1],
    [0.4, 1.3],
  ]) {
    light.mix(cool, hot)
    axes.forEach((n, k) =>
      light.field
        .at(place, n)
        .forEach((x, c) =>
          assert.ok(Math.abs(x - value(bytes[p + k * 3 + c]) * cool - value(bytes[p + 18 + k * 3 + c]) * hot) < 1e-5),
        ),
    )
  }
})

test('stage: in a super the place gets darker and the fighters do not, and the bounce of a lamp goes out with it', () => {
  const share = { key: 0.06, pour: 0.06, furnace: 0.02 },
    burn = { key: 1, pour: 1, furnace: 1 },
    near = (a: number[], b: number[]) =>
      a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < 1e-9, `${a.join(', ')} differs from ${b.join(', ')}`))
  near(onFighters({ ...{ cool: 1, hot: 1, gain: 1 } }, 1, share, burn), [1, 1])
  near(onFighters({ cool: 1, hot: 1 }, 1), [1, 1])
  near(onFighters({ ...{ cool: 1, hot: 1, gain: 0.4 } }, 1, share, burn), [1, 1])
  near(onFighters({ cool: 1, hot: 1 }, 1, share, { ...burn, key: 0 }), [0.94, 1])
  near(onFighters({ cool: 1, hot: 1 }, 1, share, { ...burn, key: 0.5 }), [0.97, 1])
  near(onFighters({ cool: 0, hot: 0 }, 1, share, { key: 0, pour: 0, furnace: 0 }), [0, 0])
  const door = opened(furnace.motion)
  assert.ok(door > 0.1 && door < 1, `the door was open by ${door} in the bake`)
})

test('stage: the fine and the wide volume tell the same where one goes over into the other', () => {
  const light = load(),
    [fine, wide] = F.volumes,
    { at: ask } = light.field
  let far = 0,
    n = 0
  const wideOnly = createLight({
    raw: raw('field.bin').slice(sizes[0] * 36),
    bake: { field: { ...F, volumes: [wide, { ...wide, counts: [0, 0, 0] }] } },
  }).field.at
  for (const x of [-4.5, -3, -1.5, 0, 1.5, 3, 4.5])
    for (const y of [0.8, 1.5, 2.2, 2.9])
      for (const d of [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
        [0, 0, -1],
      ]) {
        const p = [x, y, fine.origin[2] + 0.2],
          a = ask(p, d).reduce((q, r) => q + r),
          b = wideOnly(p, d).reduce((q, r) => q + r)
        n++
        if (Math.abs(a - b) > 0.6 * Math.max(a, b) + 0.02) far++
      }
  assert.ok(far / n < 0.15, `${far} of ${n} places differ`)
})

test('stage: machines and workers have measured light of their own', () => {
  const light = load()
  for (const n of present(F.parts)) {
    const c = light.cube(n)
    assert.equal(c.length, 12)
    assert.ok(
      c.every((v) => [v.x, v.y, v.z].every((k) => Number.isFinite(k) && k >= 0)) && c.some((v) => v.length() > 0.01),
      n,
    )
  }
  assert.equal(light.rows, F.people)
  assert.equal(light.people.image.data.length, light.rows * 48)
})

test('stage: every loose or moving part has the light that was measured for its points', () => {
  const b = readFileSync(at('stage.glb')),
    json = stageModel(b),
    points = Object.fromEntries(
      json.meshes.map((m) => [m.name, json.accessors[m.primitives[0].attributes.POSITION].count]),
    )
  assert.ok(bake.dots)
  let end = 0
  for (const [name, n] of Object.entries(points))
    if (name.endsWith('__dots') || !name.startsWith('static')) {
      assert.equal(bake.dots[name]?.[1], n, `${name}: build.py ran after bake.py --only dots`)
      assert.equal(
        bake.dots[name][2],
        name.startsWith('static') ? 6 : 1,
        `${name}: cool and hot light for what stands still, one number for what moves`,
      )
    }
  for (const [name, [from, n, bytes]] of Object.entries(bake.dots)) {
    assert.ok(points[name], name)
    assert.equal(from, end)
    end += n * bytes
  }
  assert.equal(raw('dots.bin').byteLength, end)
})

test('stage: the light of the lamps comes out of the baked value of a machine and goes back in without a rest', () => {
  const v = (a: number[]) => new THREE.Vector3(...a),
    at = v(L.gears.list[0].at).setZ(-8.45),
    all = load().cube('gear_a')
  const lamps: Parameters<typeof split>[2] = [
      [{ at: v(L.pour.hit).setY(1.9), colour: v(L.pour.colour).multiplyScalar(30), size: 0.3 }],
      L.lamps.map((l) => ({ at: v(l.at), colour: v(L.lampColour).multiplyScalar(5), size: 0.02, cone: true })),
    ],
    { left, seen } = split(at, all, lamps)
  const back = (k: number, g: number) => {
    const a = k >> 1,
      s = k & 1 ? -1 : 1,
      out = left[(g ? 0 : 6) + k].clone()
    for (const o of lamps[g]) {
      const l = o.at.clone().sub(at),
        r = l.length(),
        d2 = r * r + o.size
      out.addScaledVector(
        o.colour,
        ((seen[g * 2 + (k & 1)].getComponent(a) * Math.max(l.getComponent(a) * s, 0)) / Math.sqrt(d2) / d2 / Math.PI) *
          (o.cone ? THREE.MathUtils.smoothstep(l.y / r, 0.35, 0.75) : 1),
      )
    }
    return out
  }
  for (const g of [0, 1])
    for (let k = 0; k < 6; k++) {
      assert.ok(back(k, g).distanceTo(all[(g ? 0 : 6) + k]) < 1e-6, `${g} ${k}`)
      assert.ok(Math.min(...left[(g ? 0 : 6) + k].toArray()) > -1e-9)
    }
  assert.ok(seen[0].x > 0.05 && seen[1].x === 0, 'the pour stands on the right of the wheel')
  assert.ok(split(null, all, lamps).left.every((c, i) => c.equals(all[i])))
})

test('stage: the floodlight hangs between the walkway and the great wheel', () => {
  const g = L.gears.list[0],
    [x, y, z] = L.flood.at
  assert.ok(z > L.walk.z + L.walk.deep / 2 + 0.1 && z < g.at[2] - g.depth - 1)
  assert.ok(y > L.walk.y)
  assert.ok(Math.hypot(x - g.at[0], y - g.at[1]) < 1)
})

test('stage: the works outside stand where they were painted', () => {
  const text = (n: string) => readFileSync(new URL(`../${n}`, import.meta.url), 'utf8'),
    b = readFileSync(at('works.webp')),
    tool = text('tools/stage/works.py'),
    size = [26, 28].map((k) => b.readUInt16LE(k) & 0x3fff)
  assert.equal(b.toString('latin1', 8, 16), 'WEBPVP8 ')
  const [, half, low, high] = present(/SPAN, LOW, HIGH = ([\d.-]+), ([\d.-]+), ([\d.-]+);/.exec(tool)).map(Number),
    light = +present(/ROOM = [\d.]+, [\d.]+, ([\d.]+)/.exec(tool))[1]
  assert.ok(
    text('src/stage/sky.ts').includes(`WORKS = { wide: ${half * 2}, low: ${low}, high: ${high}, light: ${light} }`),
  )
  assert.ok(Math.abs(size[0] / size[1] - (half * 2) / (high - low)) < 0.01, size.join(' x '))
})
