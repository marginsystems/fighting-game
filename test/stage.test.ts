// @ts-nocheck
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import * as THREE from 'three'
import { createLight, onFighters, opened, split } from '../src/stage/light.ts'
import { flames, WIDE } from '../src/stage/flames.ts'
import { place, dress, clear, chance, MORE, WIDE as ROW } from '../src/stage/workers.ts'
import { loadPicture, pictures, SAME } from '../src/stage/pictures.ts'
import { trackCode, parted } from '../src/stage/track.ts'

const at = (n) => new URL(`../public/stage/${n}`, import.meta.url),
  raw = (n) => {
    const b = readFileSync(at(n))
    return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)
  }
const bake = JSON.parse(readFileSync(at('bake.json'))),
  F = bake.field,
  sizes = F.volumes.map((v) => v.counts.reduce((a, b) => a * b)),
  points = sizes[0] + sizes[1],
  load = () => createLight({ raw: raw('field.bin'), bake })

test('stage: baked files have the size that belongs to the volumes, the parts and the workers', () => {
  assert.equal(raw('field.bin').byteLength, (points + F.parts.length + F.people) * 36)
  const { crowd, patrol } = JSON.parse(readFileSync(new URL('../src/stage/layout.json', import.meta.url))),
    stand = crowd.reduce((a, r) => a + r.n, 0)
  assert.equal(F.people, stand + patrol.reduce((a, p) => a + p.lit, 0))
  assert.ok(stand >= 50)
})

test('stage: the light field on the graphics card is the baked one, side for side, and a mood changes cold and hot light apart', () => {
  const light = load(),
    u = light.field.uniforms,
    bytes = new Uint8Array(raw('field.bin')),
    most = Math.log2(1 + F.range * 200),
    value = (b) => (2 ** ((b / 255) * most) - 1) / 200,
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
    near = (a, b) => a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < 1e-9, `${a} is not ${b}`))
  near(onFighters({ cool: 1, hot: 1, gain: 1 }, 1, share, burn), [1, 1])
  near(onFighters({ cool: 1, hot: 1 }, 1), [1, 1])
  near(onFighters({ cool: 1, hot: 1, gain: 0.4 }, 1, share, burn), [1, 1])
  near(onFighters({ cool: 1, hot: 1 }, 1, share, { ...burn, key: 0 }), [0.94, 1])
  near(onFighters({ cool: 1, hot: 1 }, 1, share, { ...burn, key: 0.5 }), [0.97, 1])
  near(onFighters({ cool: 0, hot: 0 }, 1, share, { key: 0, pour: 0, furnace: 0 }), [0, 0])
  const door = opened(JSON.parse(readFileSync(new URL('../src/stage/furnace.json', import.meta.url))).motion)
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
  for (const n of F.parts) {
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
    json = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12))),
    points = Object.fromEntries(
      json.meshes.map((m) => [m.name, json.accessors[m.primitives[0].attributes.POSITION].count]),
    )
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
  const L = JSON.parse(readFileSync(new URL('../src/stage/layout.json', import.meta.url))),
    v = (a) => new THREE.Vector3(...a),
    at = v(L.gears.list[0].at).setZ(-8.45),
    all = load().cube('gear_a')
  const lamps = [
      [{ at: v(L.pour.hit).setY(1.9), colour: v(L.pour.colour).multiplyScalar(30), size: 0.3 }],
      L.lamps.map((l) => ({ at: v(l.at), colour: v(L.lampColour).multiplyScalar(5), size: 0.02, cone: true })),
    ],
    { left, seen } = split(at, all, lamps)
  const back = (k, g) => {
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
  assert.ok(split(undefined, all, lamps).left.every((c, i) => c.equals(all[i])))
})

test('stage: the floodlight hangs between the walkway and the great wheel', () => {
  const L = JSON.parse(readFileSync(new URL('../src/stage/layout.json', import.meta.url))),
    g = L.gears.list[0],
    [x, y, z] = L.flood.at
  assert.ok(z > L.walk.z + L.walk.deep / 2 + 0.1 && z < g.at[2] - g.depth - 1)
  assert.ok(y > L.walk.y)
  assert.ok(Math.hypot(x - g.at[0], y - g.at[1]) < 1)
})

test('stage: the works outside stand where they were painted', () => {
  const text = (n) => readFileSync(new URL(`../${n}`, import.meta.url), 'utf8'),
    b = readFileSync(at('works.webp')),
    tool = text('tools/stage/works.py'),
    size = [26, 28].map((k) => b.readUInt16LE(k) & 0x3fff)
  assert.equal(b.toString('latin1', 8, 16), 'WEBPVP8 ')
  const [, half, low, high] = /SPAN, LOW, HIGH = ([\d.-]+), ([\d.-]+), ([\d.-]+);/.exec(tool).map(Number),
    light = +/ROOM = [\d.]+, [\d.]+, ([\d.]+)/.exec(tool)[1]
  assert.ok(
    text('src/stage/sky.ts').includes(`WORKS = { wide: ${half * 2}, low: ${low}, high: ${high}, light: ${light} }`),
  )
  assert.ok(Math.abs(size[0] / size[1] - (half * 2) / (high - low)) < 0.01, `${size}`)
})

test('stage: the finer workers at the rails are the same five bodies', () => {
  const read = (n) => {
      const b = readFileSync(at(n)),
        k = b.readUInt32LE(0)
      return [JSON.parse(b.subarray(4, 4 + k)), b.subarray(4 + k)]
    },
    [all, data] = read('crowd.bin'),
    [near, fine] = read('crowd_near.bin'),
    box = (b, t) =>
      [0, 1, 2].flatMap((k) => {
        let low = 9,
          high = -9
        for (let i = 0; i < t.points; i++) {
          const v = b.readFloatLE(t.place + i * 12 + k * 4)
          low = Math.min(low, v)
          high = Math.max(high, v)
        }
        return [low, high]
      })
  assert.deepEqual(
    near.types.map((t) => t.name),
    all.types.map((t) => t.name),
  )
  near.types.forEach((t, i) => {
    assert.ok(t.triangles > all.types[i].triangles * 2.5 && t.triangles <= 5200, `${t.name}: ${t.triangles} triangles`)
    const a = box(data, all.types[i])
    box(fine, t).forEach((v, k) => assert.ok(Math.abs(v - a[k]) < 0.03, `${t.name}: side ${k} is ${v}, not ${a[k]}`))
    for (let k = 0; k < t.triangles * 3; k++) assert.ok(fine.readUInt16LE(t.index + k * 2) < t.points)
  })
})

test('stage: the bands of a safety vest are painted and read with the same two numbers, so nobody without a vest wears them', () => {
  const text = (n) => readFileSync(new URL(`../${n}`, import.meta.url), 'utf8'),
    [, from, share] = text('tools/stage/crowd.py').match(
      /mark = np\.maximum\((\.\d+) \* m \+ (\.\d+) \* np\.minimum\(mark, 1\), \2 \* np\.minimum\(bands/,
    )
  assert.ok(+from + +share <= 1 && +from - +share > 0.05, 'a gap that the compression of the picture cannot close')
  assert.ok(
    text('src/stage/crowd.ts').includes(`clamp((m.b - ${from}) / ${share}, 0., 1.) * stripes, min(m.b / ${share}, 1.)`),
  )
})

test('stage: nobody leans on a side barrier right behind the line of the fight', () => {
  const b = readFileSync(at('crowd.bin')),
    H = JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0))),
    L = JSON.parse(readFileSync(new URL('../src/stage/layout.json', import.meta.url)))
  for (const low of [false, true]) {
    const all = place(L, H.types, chance(20261224), { low }),
      gone = all.filter((m) => m.gone)
    assert.deepEqual(
      gone.map((m) => m.row),
      ['left', 'right', 'walkway right'],
      `one on each side and one behind the hammer${low ? ', with fewer people' : ''}`,
    )
    for (const m of all)
      if (m.side && m.rail && !m.gone) assert.ok(Math.abs(m.z) > 0.5, `${m.row} at ${m.z.toFixed(2)}`)
    for (const m of all)
      if (m.row === 'walkway right' && !m.gone)
        assert.ok(m.x < 3.5 || m.x > 5.3, `the die of the hammer hides the head at ${m.x.toFixed(2)}`)
  }
})

test('stage: the workers before the furnaces behind the fight stand free, and nobody else changed because of them', () => {
  const b = readFileSync(at('crowd.bin')),
    H = JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0))),
    L = JSON.parse(readFileSync(new URL('../src/stage/layout.json', import.meta.url))),
    G = L.pits,
    data = b.subarray(4 + b.readUInt32LE(0)),
    wears = H.types.map((t) =>
      Object.fromEntries(H.parts.map((n, i) => [n, data.subarray(t.part, t.part + t.points).includes(i)])),
    )
  const ask = (layout) => {
    const rand = chance(20261224),
      who = place(layout, H.types, rand),
      look = dress(who, { types: H.types, parts: H.parts, wears, layout, rand })
    return who.map((m, i) => {
      if (m.path) m.point = look[(i * ROW + MORE) * 4 + 3] = 0
      return { ...m, look: [...look.subarray(i * ROW * 4, (i + 1) * ROW * 4)] }
    })
  }
  const all = ask(L),
    old = all.filter((m) => !m.dice)
  assert.ok(old.length < all.length && old.some((m) => m.path))
  assert.deepEqual(old, ask({ ...L, crowd: L.crowd.filter((r) => !r.dice) }))
  for (const m of all.filter((m) => /^pits/.test(m.row))) {
    for (const x of [-9, -4.5, 0, 4.5, 9])
      assert.ok(Math.hypot(m.x - x, m.z - 12.5) > 0.4, `one stands in the post at ${x}`)
    assert.ok(
      m.z < G.rack[2] - 0.9 || Math.abs(m.x - G.rack[0]) > 1.4,
      `one stands in the hot bars at ${m.x.toFixed(2)} ${m.z.toFixed(2)}`,
    )
    assert.ok(m.z < 12.35 || Math.abs(m.x) > 1.05, `one stands in the billets at ${m.x.toFixed(2)}`)
  }
  const second = all.filter((m) => m.row === 'gallery 2'),
    first = all.filter((m) => m.row === 'gallery')
  assert.ok(second.length >= 5)
  for (const m of second)
    for (const p of first)
      assert.ok(Math.hypot(m.x - p.x, m.z - p.z) > 0.5, `two on the gallery share the place at ${m.x.toFixed(2)}`)
})

test('stage: two are on their way through the hall: nobody else changes because of them, their ways are free, and a foot that stands does not slide', () => {
  const b = readFileSync(at('crowd.bin')),
    k = b.readUInt32LE(0),
    H = JSON.parse(b.subarray(4, 4 + k)),
    data = b.subarray(4 + k),
    L = JSON.parse(readFileSync(new URL('../src/stage/layout.json', import.meta.url))),
    B = H.bones.length
  const all = place(L, H.types, chance(20261224)),
    others = place({ ...L, patrol: [] }, H.types, chance(20261224))
  assert.deepEqual(all.slice(0, others.length), others)
  assert.equal(all.length, others.length + L.patrol.length)
  for (const m of all.slice(others.length))
    for (const p of others)
      if (Math.abs(p.y - m.y) < 0.5 && p.x > m.path[0] - 0.5 && p.x < m.path[1] + 0.5)
        assert.ok(Math.abs(p.z - m.z) > 0.6, `${m.row} leads through the worker at ${p.x.toFixed(2)} ${p.z.toFixed(2)}`)
  const w = H.moves.find((m) => m.name === 'walk')
  assert.ok(w && !w.once)
  H.types.forEach((t, type) => {
    const J = t.joints.map((v) => new THREE.Vector3(...v)),
      steps = Array.from({ length: w.frames + 1 }, (_, f) => {
        const Q = [],
          P = []
        for (let i = 0; i < B; i++) {
          const q = new THREE.Quaternion(
              ...[0, 2, 4, 6].map((c) => data.readInt16LE(w.turn + (f * B + i) * 8 + c)),
            ).normalize(),
            u = H.up[i]
          Q[i] = u < 0 ? q : Q[u].clone().multiply(q)
          P[i] =
            u < 0
              ? new THREE.Vector3(...[0, 4, 8].map((c) => data.readFloatLE(w.place[type] + f * 16 + c)))
              : J[i].clone().sub(J[u]).applyQuaternion(Q[u]).add(P[u])
        }
        return P
      })
    assert.ok(w.way[type] > 1.1 && w.way[type] < 1.6)
    assert.ok(
      Math.abs(steps[w.frames][0].z - steps[0][0].z - w.way[type]) < 0.01,
      `${t.name}: a round ends where the next one begins`,
    )
    for (const side of ['l', 'r']) {
      const ball = H.bones.indexOf('ball_' + side),
        heel = H.bones.indexOf('foot_' + side),
        low = (i) => Math.min(...steps.map((P) => P[i].y)),
        a = low(ball),
        h = low(heel)
      let flat = 0
      for (let f = 1; f <= w.frames; f++)
        if ([f, f - 1].every((g) => steps[g][ball].y < a + 0.008 && steps[g][heel].y < h + 0.02)) {
          flat++
          assert.ok(
            Math.abs(steps[f][ball].z - steps[f - 1][ball].z) < 0.004,
            `${t.name}: the foot slides in picture ${f}`,
          )
        }
      assert.ok(flat >= 4, `${t.name}: the foot stands for ${flat} pictures`)
    }
  })
})

test('stage: a scarf or a collar, never both, and no hand goes through a visor or a hood', () => {
  const b = readFileSync(at('crowd.bin')),
    k = b.readUInt32LE(0),
    H = JSON.parse(b.subarray(4, 4 + k)),
    data = b.subarray(4 + k),
    L = JSON.parse(readFileSync(new URL('../src/stage/layout.json', import.meta.url))),
    rand = chance(20261224),
    B = H.bones.length,
    head = H.bones.indexOf('Head')
  const wears = H.types.map((t) =>
      Object.fromEntries(H.parts.map((n, i) => [n, data.subarray(t.part, t.part + t.points).includes(i)])),
    ),
    people = place(L, H.types, rand),
    look = dress(people, { types: H.types, parts: H.parts, wears, layout: L, rand })
  people.forEach((m, i) => {
    const has = wears[m.type],
      on = (n) => has[n] && look[(i * ROW + H.parts.indexOf(n)) * 4 + 3] > 0,
      neck = ['scarf', 'collar', 'hood'].filter(on)
    assert.equal(
      neck.length,
      has.collar ? 1 : 0,
      `worker ${i}, ${H.types[m.type].name}, wears ${neck.join(' and ') || 'nothing'} at the neck`,
    )
    assert.equal(m.covered, on('mask') || on('hood'), `worker ${i}`)
    assert.ok(!(m.covered && m.flare))
    if (on('hood'))
      assert.ok(
        !['head', 'hair', 'helmet', 'mask', 'lamp', 'goggles', 'vest'].some(on),
        `worker ${i} wears something over the hood`,
      )
  })
  const seen = {},
    near = (type, move) =>
      (seen[type + move] ??= (() => {
        const J = H.types[type].joints.map((v) => new THREE.Vector3(...v)),
          m = H.moves.find((m) => m.name === move)
        let best = 9
        for (let f = 0; f <= m.frames; f += 2) {
          const Q = [],
            P = []
          for (let i = 0; i < B; i++) {
            const q = new THREE.Quaternion(
                ...[0, 2, 4, 6].map((c) => data.readInt16LE(m.turn + (f * B + i) * 8 + c)),
              ).normalize(),
              u = H.up[i]
            Q[i] = u < 0 ? q : Q[u].clone().multiply(q)
            P[i] =
              u < 0
                ? new THREE.Vector3(...[0, 4, 8].map((c) => data.readFloatLE(m.place[type] + f * 16 + c)))
                : J[i].clone().sub(J[u]).applyQuaternion(Q[u]).add(P[u])
          }
          const face = new THREE.Vector3(0, 0.1, 0.06).applyQuaternion(Q[head]).add(P[head])
          H.bones.forEach((n, i) => {
            if (/hand|(thumb|index|middle|ring|pinky)_/.test(n)) best = Math.min(best, P[i].distanceTo(face))
          })
        }
        return best
      })())
  const covered = people.filter((m) => m.covered)
  assert.ok(covered.length >= 5, `${covered.length} wear a visor or a hood`)
  assert.ok(near(0, 'mouth') < 0.1, 'the measure sees a hand at the mouth')
  for (const m of covered)
    for (const { name } of H.moves)
      if (!/^(torch|lantern|flare)$/.test(name))
        assert.ok(
          near(m.type, clear(m, name)) > 0.24,
          `${H.types[m.type].name}: in "${name}" a hand comes to ${near(m.type, clear(m, name)).toFixed(2)} m`,
        )
})

test('stage: the flames are few, burn in the furnaces, on the moulds and in the fire barrel, and leave the middle free for the finisher', () => {
  const L = JSON.parse(readFileSync(new URL('../src/stage/layout.json', import.meta.url))),
    all = flames(L),
    F = L.furnace,
    a = (F.yaw * Math.PI) / 180
  assert.ok(all.length <= 60, `${all.length} flames`)
  for (const q of all) {
    const [x, , z] = q.at.map((v, i) => v - F.at[i]),
      fx = x * Math.cos(a) - z * Math.sin(a),
      fz = x * Math.sin(a) + z * Math.cos(a),
      home = Math.abs(fx) < 1.4 && fz < 0.5 && fz > -2.6,
      mould = L.moulds.x.some((m) => Math.hypot(q.at[0] - m, q.at[2] - L.moulds.z) < L.moulds.size[0] * 0.75),
      G = L.pits,
      pit = G.x.findIndex(
        (m, i) =>
          G.up[i] > 0 &&
          Math.abs(q.at[0] - m) < G.mouth[0] / 2 &&
          Math.abs(q.at[2] - G.z) < 0.3 &&
          q.at[1] > L.low + G.mouth[1] &&
          q.at[1] < L.low + G.mouth[1] + G.up[i] * (G.mouth[2] + G.mouth[3] - G.mouth[1]),
      )
    const barrel =
      Math.hypot(q.at[0] - L.barrel.at[0], q.at[2] - L.barrel.at[1]) < 0.15 &&
      q.at[1] > L.low + 0.5 &&
      q.at[1] < L.low + 0.85
    assert.ok(home || mould || pit >= 0 || barrel, `a flame at ${q.at}`)
    assert.ok(barrel || q.at[2] < -8.5 || q.at[2] > 12, 'far from the fighters')
  }
  assert.ok(all.filter((q) => q.calm > 0).length >= 8, 'there is always a fire')
  assert.ok(
    all.every((q) => q.calm === 0 || !(q.open || q.shut || q.door)),
    'what depends on the door burns only when it roars',
  )
  const index = readFileSync(new URL('../src/stage/index.ts', import.meta.url), 'utf8')
  for (const call of ['update(', 'reset(', 'dispose('])
    assert.ok(index.includes(`fire?.${call}`), `the stage passes ${call}) on to the fire`)
  for (const q of all.filter((q) => q.at[2] < 0 && q.kind === WIDE && q.z > -1.2 && q.z < 0.3 && Math.abs(q.x) < 0.8))
    assert.ok(q.roar * q.tall < 0.45, `the flame at ${q.x} stands in front of the fighters`)
})

test('stage: the book of flames has all its pictures', () => {
  const B = JSON.parse(readFileSync(new URL('../src/stage/fire.json', import.meta.url))),
    b = readFileSync(at('tex/fire.webp')),
    rows = (cols) => Math.ceil(B.frames / cols),
    boxes = []
  assert.deepEqual(
    [26, 28].map((k) => b.readUInt16LE(k) & 0x3fff),
    B.size,
  )
  assert.ok(b.length < 1e6)
  for (const o of [B.wide, B.tongue]) {
    boxes.push(
      [o.at, o.cols * o.pic[0], rows(o.cols) * o.pic[1]],
      [o.moveAt, o.moveCols * o.movePic[0] * 2, rows(o.moveCols) * o.movePic[1]],
    )
    assert.ok(Math.abs(o.view[0] / o.view[1] - o.pic[0] / o.pic[1]) < 0.01, 'pictures are not squeezed')
    assert.ok(o.move > 0 && o.move < 0.5)
  }
  let y = 0
  for (const [top, wide, high] of boxes) {
    assert.equal(top, y)
    assert.ok(wide <= B.size[0])
    y += high
  }
  assert.equal(y, B.size[1])
})

test('stage: the book of dust and steam has all its pictures', () => {
  const B = JSON.parse(readFileSync(new URL('../src/stage/dust.json', import.meta.url))),
    b = readFileSync(at('tex/dust.webp'))
  assert.deepEqual(
    [26, 28].map((k) => b.readUInt16LE(k) & 0x3fff),
    B.size,
  )
  assert.ok(b.length < 7e5, `${b.length} bytes`)
  assert.ok(Math.max(...B.size) <= 4096, 'every graphics card can hold it')
  let y = 0
  for (const o of [B.fall, B.steam]) {
    const [wide, high, move, n] = o.view
    assert.ok(Math.abs(wide / high - o.pic[0] / o.pic[1]) < 0.01, 'pictures are not squeezed')
    assert.ok(move > 0 && move < 0.5)
    for (const [[w, h, top, cols], many] of [
      [o.pic, n],
      [o.light, n * 2],
      [o.move, n * 2],
    ]) {
      assert.equal(top, y)
      assert.ok(w * cols <= B.size[0])
      assert.ok(many === n || cols % 2 === 0, 'both pictures of a moment stand in one row')
      y += Math.ceil(many / cols) * h
    }
  }
  assert.equal(y, B.size[1])
})

test('stage: inside the budget of 500,000 triangles and 24 MB', () => {
  const b = readFileSync(at('stage.glb')),
    json = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)))
  let tris = 0,
    behind = 0
  for (const m of json.meshes)
    for (const p of m.primitives) {
      const n = json.accessors[p.indices].count / 3
      if (/^static_pits/.test(m.name)) behind += n
      else tris += n
    }
  assert.ok(tris < 345000, `${tris} triangles without the crowd (130,000) and the pour (25,000)`)
  assert.ok(behind > 5000 && behind < 20000, `${behind} triangles behind the fight, which no fight camera draws`)
  const size = (dir) =>
    readdirSync(at(dir), { withFileTypes: true }).reduce(
      (a, f) => a + (f.isDirectory() ? size(`${dir}${f.name}/`) : statSync(at(dir + f.name)).size),
      0,
    )
  assert.ok(size('./') < 24e6)
})

test('stage: pictures are unpacked beside the main thread, laid on the card at once and only there, and come back when the card was away', async () => {
  const was = [globalThis.fetch, globalThis.createImageBitmap, globalThis.ImageData, console.warn],
    bits = [],
    laid = [],
    said = [],
    asked = {}
  let open = 0,
    most = 0
  const card = {
      domElement: new EventTarget(),
      initTexture(t) {
        assert.ok(!t.image.shut, 'an empty picture')
        laid.push([t, t.image.width, t.source.dataReady, t.flipY])
      },
    },
    rest = (ms) => new Promise((go) => setTimeout(go, ms))
  Object.assign(globalThis, {
    ImageData: class {},
    fetch: async (url) => {
      const n = (asked[url] = (asked[url] || 0) + 1)
      if (/shaky/.test(url) && n < 3) throw new Error('no connection')
      return { ok: !/gone/.test(url), status: 404, blob: async () => ({ url }) }
    },
    async createImageBitmap(from, wish) {
      const { premultiplyAlpha, colorSpaceConversion } = wish
      if (!from.url) return { close() {} }
      assert.deepEqual([premultiplyAlpha, colorSpaceConversion], ['none', 'none'], 'numbers as they are')
      most = Math.max(most, ++open)
      await rest(1)
      const b = {
        width: 64,
        height: 32,
        close() {
          assert.ok(!b.shut)
          b.shut = true
          open--
        },
      }
      bits.push(b)
      return b
    },
  })
  console.warn = (...a) => said.push(a.join(' '))
  try {
    pictures(card)
    const names = [...Array.from({ length: 20 }, (_, i) => `p${i}.webp`), 'shaky.webp', 'gone_n.webp'],
      all = await Promise.all(names.map((n) => loadPicture(n, { srgb: n === 'p3.webp' })))
    assert.equal(laid.length, 21)
    assert.ok(laid.every(([, w, ready, flip]) => w === 64 && ready && !flip))
    assert.ok(most <= 6, `${most} unpacked pictures at the same time`)
    assert.ok(bits.every((b) => b.shut) && open === 0, 'nothing unpacked stays behind')
    assert.ok(
      all
        .slice(0, 21)
        .every((t) => t.image.width === 64 && t.image.height === 32 && !t.source.dataReady && t.version === 1),
    )
    assert.equal(all[3].colorSpace, THREE.SRGBColorSpace)
    assert.deepEqual([...all[21].image.data], [128, 128, 255, 255], 'a missing relief is flat')
    assert.equal(said.length, 1)
    all[0].dispose()
    laid.length = 0
    card.domElement.dispatchEvent(new Event('webglcontextrestored'))
    await rest(60)
    assert.equal(laid.length, 20)
    assert.ok(!laid.some(([t]) => t === all[0]))
    assert.equal(open, 0)
    assert.ok(
      Object.values(asked).every((n, i) => n === (/shaky|gone/.test(Object.keys(asked)[i]) ? 3 : 1)),
      'no file is asked for again',
    )
    pictures(null)
    laid.length = 0
    card.domElement.dispatchEvent(new Event('webglcontextrestored'))
    await rest(20)
    assert.equal(laid.length, 0, 'over is over')
  } finally {
    ;[globalThis.fetch, globalThis.createImageBitmap, globalThis.ImageData, console.warn] = was
    pictures(null)
  }
})

test('stage: a picture with numbers in its fourth channel is loaded the way that keeps them in every browser', () => {
  const four = readdirSync(at('./'), { recursive: true })
      .filter((f) => {
        if (!f.endsWith('.webp')) return false
        const b = readFileSync(at(f)),
          k = b.toString('latin1', 12, 16)
        return k === 'VP8X' ? b[20] & 16 : k === 'VP8L' ? b[24] & 16 : false
      })
      .map((f) => f.replaceAll('\\', '/'))
      .sort(),
    code = (f) => readFileSync(new URL(`../src/stage/${f}`, import.meta.url), 'utf8')
  assert.deepEqual(four, ['crowd_color.webp', 'crowd_mask.webp', 'tex/puffs.webp'])
  assert.match(code('crowd.ts'), /loadPicture\(`crowd_\$\{n\}\.webp`, \{[^}]*four: n !== 'normal'/)
  assert.match(code('air_puff.ts'), /loadPicture\('tex\/puffs\.webp', \{[^}]*four: true/)
})

test('light: what a corner tells a triangle stays between its corners, one dot at an edge must not outshine the hall', () => {
  const code = (f) => readFileSync(new URL(`../src/stage/${f}`, import.meta.url), 'utf8').replace(/\/\/.*$/gm, ''),
    steel = code('steel.ts'),
    glow = steel.slice(steel.indexOf('const GLOW'), steel.indexOf('export function envDefines')),
    molten = code('molten.ts'),
    hot = molten.slice(molten.indexOf('export function moltenMaterial')).split('fragmentShader:')[1]
  assert.deepEqual(glow.match(/\bvC\b[^;]*/g), ['vC', 'vC, 0., 1.)'], 'lamps and windows')
  assert.match(glow, /vec4 tone = clamp\(vC, 0\., 1\.\)/)
  assert.match(steel, /hot = clamp\(vC\.b, 0\., 1\.\), ember = max\(hot \*/)
  assert.match(steel, /col \*= min\(1\., 16\. \/ max/)
  assert.ok(!/ember = [^;]*vC/.test(steel))
  assert.equal(hot.match(/\bvHeat\b/g).length, 2, 'glowing metal: told once, limited once')
  assert.match(hot, /clamp\(vHeat, 0\., 1\.2\)/)
  const frag = steel.slice(steel.indexOf('const FRAG'), steel.indexOf('const GLOW'))
  for (const v of ['vC', 'vA']) {
    const n = frag.match(new RegExp(`\\b${v}\\b`, 'g')).length,
      held = frag.match(new RegExp(`clamp\\(${v}(\\.b)?, 0\\., 1\\.\\)`, 'g')).length
    assert.equal(n, held + 1, `${v}: told once, then only within its limits`)
    assert.match(steel, new RegExp(`centroid varying \\w+ ${v}\\b`))
  }
})

test('light: the furnaces behind the fight have no edge in their light, and none of it reaches the people above the deck', () => {
  const G = JSON.parse(readFileSync(new URL('../src/stage/layout.json', import.meta.url))).pits,
    say = readFileSync(new URL('../src/stage/shade.ts', import.meta.url), 'utf8').match(
      /free = (smoothstep\([^;]+\));/,
    )[1],
    clamp = (x, a, b) => Math.min(Math.max(x, a), b),
    smooth = (a, b, x) => {
      const t = clamp((x - a) / (b - a), 0, 1)
      return t * t * (3 - 2 * t)
    }
  const read = new Function('p', 'l', 'smoothstep', 'clamp', 'max', `return ${say}`),
    free = (m, y, z) => read({ y, z }, { y: m[0] - y, z: m[1] - z }, smooth, clamp, Math.max)
  for (const m of [
    [0.5, G.z],
    [0.12, G.z],
    [G.rack[1], G.rack[2]],
  ]) {
    for (let y = -0.45; y < 5; y += 0.05)
      for (let z = 4; z < 14; z += 0.01) {
        const step = Math.abs(free(m, y, z + 0.01) - free(m, y, z))
        assert.ok(step < 0.1, `a step of ${step.toFixed(2)} at height ${y.toFixed(2)}, z ${z.toFixed(2)}`)
      }
    for (const [y, z] of [
      [-0.2, 11],
      [0.9, 8],
      [1.6, 12.8],
    ])
      assert.equal(free(m, y, z), 1, 'in front of the openings all of it arrives')
    for (const [y, z] of [
      [2.5, 12.6],
      [3.6, 13],
      [4, 12.2],
    ])
      assert.equal(free(m, y, z), 0, 'above the deck nothing does')
  }
})

test('stage: every surface finds its pictures, and no picture is loaded for nothing', () => {
  const dir = new URL('../src/stage/', import.meta.url),
    code = readdirSync(dir)
      .filter((f) => f.endsWith('.ts'))
      .map((f) => readFileSync(new URL(f, dir), 'utf8'))
      .join('\n'),
    rows = [...code.matchAll(/^ {2}(\w+): \{(?: tile: .*\},?.*$|\n {4}tile: [\s\S]*?^ {2}\})/gm)],
    own = rows.filter((r) => !/plain: true|pic: '/.test(r[0])).map((r) => r[1]),
    files = readdirSync(at('tex/'))
  assert.ok(own.length > 8 && own.includes('steel'))
  const wanted = new Set([...own, 'floor'].flatMap((n) => ['c', 'n', 'm'].map((k) => `${n}_${k}.webp`)))
  for (const m of code.matchAll(/tex\/(\w+\.webp)/g)) wanted.add(m[1])
  for (const from of rows.flatMap((r) => /pic: '(\w+)'/.exec(r[0])?.[1] ?? []))
    assert.ok(wanted.has(`${from}_c.webp`), from)
  assert.deepEqual(
    files.filter((f) => !wanted.has(f)),
    [],
    'nobody asks for these',
  )
  assert.deepEqual(
    [...wanted].filter((f) => !files.includes(f)),
    [],
    'these are missing',
  )
})

test('stage: the tram rails are as wide from far as from near, and their light is read from beside the bars that lay there for the bake', () => {
  const R = JSON.parse(readFileSync(new URL('../src/stage/layout.json', import.meta.url))).rails,
    code = trackCode(R),
    num = (n) =>
      code
        .match(new RegExp(`${n} = vec3\\(([^)]+)\\)`))[1]
        .split(',')
        .map(Number),
    clamp = (x, a, b) => Math.min(Math.max(x, a), b)
  const cover = new Function(
      'x',
      'w',
      'half_',
      'mid',
      'clamp',
      'abs',
      'min',
      `return ${code
        .match(/return (clamp\(\(half_[^;]+);/)[1]
        .replace(/vec3\((\d\.)\)/g, '$1')
        .replaceAll('p.x', 'x')}`,
    ),
    wide = [R.head, R.groove, R.lip],
    half = num('half_'),
    mid = num('mid')
  for (const w of [0.001, 0.01, 0.03, 0.08, 0.2])
    wide.forEach((want, k) => {
      let all = 0
      for (let x = R.x - 0.4; x < R.x + 0.4; x += 0.0005)
        all += cover(x, w, half[k], mid[k], clamp, Math.abs, Math.min) * 0.0005
      assert.ok(Math.abs(all / want - 1) < 0.02, `part ${k}, pixel ${w} m: ${all} of ${want}`)
    })
  const aside = new Function(
      'x',
      'abs',
      'sign',
      code.match(/float aside\(float x\) \{([^}]+)\}/)[1].replace('float a', 'const a'),
    ),
    beside = (x) => aside(x, Math.abs, Math.sign),
    from = R.x - R.head / 2 - R.groove - R.lip,
    to = R.x + R.head / 2
  for (let x = -2; x < 2; x += 0.001) {
    const q = beside(x)
    assert.ok(Math.abs(q) < from || Math.abs(q) > to, `${x} reads the light at ${q}`)
    assert.ok(Math.abs(q - x) < 0.1 && q * x >= 0)
    if (Math.abs(x) < from - 0.03 || Math.abs(x) > to + 0.04) assert.equal(q, x)
  }
})

async function meshOf(name) {
  const { MeshoptDecoder: D } = await import('three/examples/jsm/libs/meshopt_decoder.module.js')
  await D.ready
  const b = readFileSync(at('stage.glb')),
    n = b.readUInt32LE(12),
    j = JSON.parse(b.subarray(20, 20 + n)),
    node = j.nodes.find((o) => o.name === name),
    mesh = j.meshes[node.mesh].primitives[0]
  const read = (i, Type) => {
    const v = j.bufferViews[j.accessors[i].bufferView].extensions.EXT_meshopt_compression,
      out = new Uint8Array(v.count * v.byteStride)
    D.decodeGltfBuffer(
      out,
      v.count,
      v.byteStride,
      b.subarray(28 + n + (v.byteOffset || 0), 28 + n + (v.byteOffset || 0) + v.byteLength),
      v.mode,
      v.filter,
    )
    return [new Type(out.buffer), v.byteStride / Type.BYTES_PER_ELEMENT]
  }
  const [p, step] = read(mesh.attributes.POSITION, Int16Array),
    [c, wide] = read(mesh.attributes.COLOR_0, Uint8Array),
    [d, turn] = read(mesh.attributes.NORMAL, Int8Array),
    [corners] = read(mesh.indices, j.accessors[mesh.indices].componentType === 5123 ? Uint16Array : Uint32Array)
  return {
    corners,
    count: j.accessors[mesh.attributes.POSITION].count,
    where: (i) => [0, 1, 2].map((k) => (p[i * step + k] / 32767) * node.scale[k] + node.translation[k]),
    colour: (i) => [0, 1, 2, 3].map((k) => c[i * wide + k] / 255),
    way: (i) => [0, 1, 2].map((k) => d[i * turn + k] / 127),
  }
}

test('stage: every corner of the model knows which way it looks, one without a direction would be a black dot', async () => {
  const b = readFileSync(at('stage.glb')),
    names = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)))
      .nodes.filter((o) => o.mesh !== undefined)
      .map((o) => o.name)
  assert.ok(names.length > 90)
  for (const name of names) {
    const { corners, way } = await meshOf(name)
    let lost = 0
    for (const i of corners) if (Math.hypot(...way(i)) < 0.5) lost++
    assert.equal(lost, 0, `${name}: ${lost} corners without a direction`)
  }
})

test('stage: only plates at the height of the floor leave the mirrored picture, the walkway and the platform at the furnace stay in it', async () => {
  const { corners, where } = await meshOf('static__tread'),
    y = (i) => where(i)[1]
  const [low, rest] = parted(corners, y),
    high = rest.map(y)
  assert.equal(low.length + rest.length, corners.length)
  assert.ok(low.length >= 18, `${low.length / 3} triangles of bridge and decks`)
  assert.ok(low.every((i) => Math.abs(y(i)) < 0.05))
  assert.ok(
    high.some((h) => h > 2.1) && high.some((h) => h > 0.3 && h < 2),
    `heights ${[...new Set(high.map((h) => h.toFixed(2)))].sort().join(' ')}`,
  )
})

test('stage: slag lies under both grates, hot in some places and crusted in others, clear of the bars, and the steam comes out of the grates', async () => {
  const L = JSON.parse(readFileSync(new URL('../src/stage/layout.json', import.meta.url))),
    M = await meshOf('static__molten__dots'),
    numbers = (file, what) =>
      JSON.parse(
        readFileSync(new URL(file, import.meta.url), 'utf8')
          .replace(/\s+/g, '')
          .replace(/,(?=[\])])/g, '')
          .match(what)[1]
          .replaceAll('(', '[')
          .replaceAll(')', ']')
          .replace(/-?\d*\.\d+/g, Number),
      )
  const vents = numbers('../src/stage/air.ts', /constVENTS=(\[\[.+?\]\])/),
    grates = numbers('../tools/stage/hall.py', /GRATES=(\[\(.+?\)\])/)
  assert.equal(grates.length, 2)
  for (const [a, b, c, d] of grates) {
    const slag = Array.from({ length: M.count }, (_, i) => i).filter((i) => {
        const [x, y, z] = M.where(i)
        return x > a - 0.01 && x < b + 0.01 && z > c - 0.01 && z < d + 0.01 && y < 0.1
      }),
      heat = slag.map((i) => M.colour(i)[2] * 1.2)
    assert.ok(slag.length > 200, `${slag.length} points`)
    assert.ok(
      slag.every((i) => M.where(i)[1] < -0.02),
      'slag stands in the bars',
    )
    assert.ok(Math.max(...heat) < 1.02, `${Math.max(...heat)}: white slag outshines the fighters`)
    assert.ok(
      heat.filter((h) => h > 0.7).length > slag.length * 0.1 && heat.filter((h) => h < 0.35).length > slag.length * 0.1,
      'as hot everywhere as a lamp',
    )
    const steam = L.steam.filter(([x, , z]) => x > a && x < b && z > c - 0.1 && z < d + 0.1)
    assert.equal(steam.length, 1)
    for (const [o] of vents) {
      const x = steam[0][0] + o * Math.sign(steam[0][0])
      assert.ok(x > a + 0.1 && x < b - 0.1, `steam at ${x}, the grate goes from ${a} to ${b}`)
    }
  }
})

test('phones: every large picture of the stage is there once more, a quarter of its size, and no other one', () => {
  const wide = (b) => {
    const k = b.toString('latin1', 12, 16)
    return k === 'VP8X'
      ? [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)]
      : k === 'VP8L'
        ? [(b.readUInt32LE(21) & 0x3fff) + 1, ((b.readUInt32LE(21) >> 14) & 0x3fff) + 1]
        : [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]
  }
  const list = (dir) =>
      readdirSync(at(dir), { recursive: true })
        .map((f) => f.replaceAll('\\', '/'))
        .filter((f) => f.endsWith('.webp'))
        .sort(),
    all = list('./')
  assert.deepEqual(
    list('../phone/'),
    all.filter((f) => !SAME.test(f)),
  )
  for (const f of all) {
    const [w, h] = wide(readFileSync(at(f)))
    if (SAME.test(f)) continue
    const [a, b] = wide(readFileSync(at('../phone/' + f)))
    assert.ok(
      a <= w / 2 && b <= Math.ceil(h / 2) && Math.max(a, b) <= 2048 && Math.max(a, b) >= 512,
      `${f}: ${w}x${h}, ${a}x${b}`,
    )
    assert.ok(Math.abs(a / b - w / h) < 0.01, f)
  }
})
