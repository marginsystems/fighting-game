import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import L from '../src/stage/layout.json' with { type: 'json' }
import { present } from './present.ts'
import { at, raw } from './stage-model.ts'
import { openCrowd, openMeshes, type CrowdMesh } from '../src/stage/people.ts'
import { place, dress, clear, chance, MORE, WIDE as ROW } from '../src/stage/workers.ts'
function payload(n: string) {
  const b = readFileSync(at(n))
  return b.subarray(4 + b.readUInt32LE(0))
}
const H = openCrowd(raw('crowd.bin'))
const data = payload('crowd.bin')
test('stage: the finer workers at the rails are the same five bodies', () => {
  const all = H,
    near = openMeshes(raw('crowd_near.bin')),
    fine = payload('crowd_near.bin'),
    box = (b: Buffer, t: CrowdMesh) =>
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
  const text = (n: string) => readFileSync(new URL(`../${n}`, import.meta.url), 'utf8'),
    [, from, share] = present(
      text('tools/stage/crowd.py').match(
        /mark = np\.maximum\((\.\d+) \* m \+ (\.\d+) \* np\.minimum\(mark, 1\), \2 \* np\.minimum\(bands/,
      ),
    )
  assert.ok(+from + +share <= 1 && +from - +share > 0.05, 'a gap that the compression of the picture cannot close')
  assert.ok(
    text('src/stage/crowd.ts').includes(`clamp((m.b - ${from}) / ${share}, 0., 1.) * stripes, min(m.b / ${share}, 1.)`),
  )
})

test('stage: nobody leans on a side barrier right behind the line of the fight', () => {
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
  const G = L.pits,
    wears = H.types.map((t) =>
      Object.fromEntries(H.parts.map((n, i) => [n, data.subarray(t.part, t.part + t.points).includes(i)])),
    )
  const ask = (layout: Parameters<typeof place>[0]) => {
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
  const B = H.bones.length
  const all = place(L, H.types, chance(20261224)),
    others = place({ ...L, patrol: [] }, H.types, chance(20261224))
  assert.deepEqual(all.slice(0, others.length), others)
  assert.equal(all.length, others.length + L.patrol.length)
  for (const m of all.slice(others.length)) {
    assert.ok(m.path)
    for (const p of others)
      if (Math.abs(p.y - m.y) < 0.5 && p.x > m.path[0] - 0.5 && p.x < m.path[1] + 0.5)
        assert.ok(Math.abs(p.z - m.z) > 0.6, `${m.row} leads through the worker at ${p.x.toFixed(2)} ${p.z.toFixed(2)}`)
  }
  const w = H.moves.find((m) => m.name === 'walk')
  assert.ok(w && !w.once)
  H.types.forEach((t, type) => {
    const J = t.joints.map((v) => new THREE.Vector3(...v)),
      steps = Array.from({ length: w.frames + 1 }, (_, f) => {
        const Q: THREE.Quaternion[] = [],
          P: THREE.Vector3[] = []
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
    assert.ok(w.way)
    assert.ok(w.way[type] > 1.1 && w.way[type] < 1.6)
    assert.ok(
      Math.abs(steps[w.frames][0].z - steps[0][0].z - w.way[type]) < 0.01,
      `${t.name}: a round ends where the next one begins`,
    )
    for (const side of ['l', 'r']) {
      const ball = H.bones.indexOf('ball_' + side),
        heel = H.bones.indexOf('foot_' + side),
        low = (i: number) => Math.min(...steps.map((P) => P[i].y)),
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
  const rand = chance(20261224),
    B = H.bones.length,
    head = H.bones.indexOf('Head')
  const wears = H.types.map((t) =>
      Object.fromEntries(H.parts.map((n, i) => [n, data.subarray(t.part, t.part + t.points).includes(i)])),
    ),
    people = place(L, H.types, rand),
    look = dress(people, { types: H.types, parts: H.parts, wears, layout: L, rand })
  people.forEach((m, i) => {
    const has = wears[m.type],
      on = (n: string) => has[n] && look[(i * ROW + H.parts.indexOf(n)) * 4 + 3] > 0,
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
  const seen: Record<string, number> = {},
    near = (type: number, move: string) =>
      (seen[type + move] ??= (() => {
        const J = H.types[type].joints.map((v) => new THREE.Vector3(...v)),
          m = present(H.moves.find((m) => m.name === move))
        let best = 9
        for (let f = 0; f <= m.frames; f += 2) {
          const Q: THREE.Quaternion[] = [],
            P: THREE.Vector3[] = []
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
