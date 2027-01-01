import { Script } from 'node:vm'
import test from 'node:test'
import type { CinemaWorld } from '../src/cinema/scene.ts'
import type { Vec3 } from '../src/math.ts'
import { isList, isRecord } from '../src/data.ts'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { createEvents } from '../src/events.ts'
import { createCinema, quietFx } from '../src/cinema/index.ts'
import { stage, make, RULES, ENDS, OWN, fx, apart } from './cinema-stage.ts'
import { renderer } from './render-callbacks.ts'
import { Touch } from '../src/cinema/touch.ts'
import { upright } from '../src/cinema/shots.ts'
import { castMetal, piecesOf, worn } from '../src/cinema/pieces.ts'
import { Drops } from '../src/cinema/drops.ts'
import { quiet } from '../src/fighter/shared/quiet.ts'
import { Director } from '../src/view/camera.ts'
import { IX } from '../src/anim/rig.ts'
import { Match } from '../src/sim/match.ts'
import { EDGE } from '../src/sim/limits.ts'
import { JUMPS } from '../ranger/jumps.ts'

test('a finisher stops on fractional contact frames while cues and the camera keep their own clocks', () => {
  for (const fps of [30, 60, 120]) {
    const g = stage('cuts', 0, -0.6, fps),
      s = g.cinema.now(),
      cues: number[] = [],
      at = 108.5
    assert.ok(s)
    s.d.holds = [[at, 0.11]]
    s.d.cues = [
      [at, (q) => cues.push(q.t)],
      [at + 0.01, (q) => cues.push(q.t)],
    ]
    s.d.pace = [[0, 0.85]]
    for (let i = 0; i < 4 * fps && !s.held; i++) g.tick(1 / fps)
    assert.deepEqual(cues, [at])
    const pose = g.cinema.over[0]
    assert.ok(pose && !pose.tape)
    assert.equal(pose.t, at)
    const start = s.real,
      camera = s.r
    for (let i = 0; i < fps && s.hold > 0; i++) {
      g.tick(1 / fps)
      assert.equal(s.t, at)
      assert.equal(s.dt, 0)
      assert.deepEqual(cues, [at])
    }
    assert.ok(s.r > camera)
    g.tick(1 / fps)
    assert.ok(Math.abs(s.real - start - 0.11) <= 1 / fps)
    assert.ok(s.t > at)
    assert.deepEqual(cues, [at, s.t])
  }
})

test('skipping during a finisher hold reaches the last pose without waiting on later hits', () => {
  const g = stage('breaker', 0, -0.6),
    s = g.cinema.now()
  assert.ok(s)
  for (let i = 0; i < 600 && !s.held; i++) g.tick(1 / 60)
  assert.ok(s.hold > 0)
  g.cinema.skip()
  g.tick(1 / 60)
  assert.equal(s.t, s.len)
  assert.equal(s.hold, 0)
  assert.equal(g.cinema.active, null)
})

test('a slam is felt where it lands: the door of the furnace shuts in the back of the hall, the first blow falls in the ring', () => {
  const g = stage('furnace', 1, -0.6)
  for (let i = 0; i < 1200 && g.cinema.active; i++) g.tick(1 / 60)
  assert.equal(g.slams[0].z, 0)
  const last = g.slams.at(-1)
  assert.ok(last?.z !== undefined && last.z < -3, `the last one at ${JSON.stringify(g.slams.at(-1))}`)
  assert.ok(g.slams.every((e) => [e.x, e.z, e.power].every(Number.isFinite)))
})

interface Frame {
  b: number[][][]
  y: { R: number; L: number }[]
}
interface ErrorAt {
  d: number
  t?: number
  who?: string
  bone?: string
}

for (const id of [...Object.keys(RULES), ...Object.keys(OWN)])
  for (const [side, x, fps] of [
    [0, -0.6, 60],
    [1, -0.6, 60],
    [0, EDGE - 1.3, 60],
    [0, -0.6, 30],
    [1, 0.2, 120],
  ])
    test(`${id}, side ${side}, from ${x.toFixed(1)}, ${fps} pictures a second`, () => {
      const g = stage(id, side, x, fps)
      assert.equal(g.cinema.active, id)
      let last: Frame | null = null,
        shot = -1,
        worst: ErrorAt = { d: 0 },
        miss: ErrorAt = { d: 0 },
        at = 0
      const slide = [0, 0],
        fast: string[] = [],
        source: { two: Touch['two'] } = Touch.prototype,
        two = source.two
      Touch.prototype.two = function (a, b, c, to, k, pole) {
        const far = two.call(this, a, b, c, to, k, pole)
        if (k > 0.999 && far > miss.d) miss = { d: far, who: this.h.who, bone: c, t: at }
        return far
      }
      try {
        let more = OWN[id] ? fps : 0
        for (let i = 0; i < 60 * fps && (g.cinema.active || more-- > 0); i++) {
          const s = g.cinema.now()
          g.tick(1 / fps)
          if (!g.cinema.now()) break
          assert.ok(s)
          at = s.t
          const now = g.cast.map((h) => h.anim.rig.p.map((p) => p.slice()))
          now.forEach((b, k) =>
            b.forEach((p, j) => assert.ok(p.every(Number.isFinite), `${g.cast[k].who} bone ${j} at ${at}`)),
          )
          const dash = s.d.dash && at > s.d.dash[0] && at < s.d.dash[1]
          const before: Frame | null = last
          if (before && s.shot === shot && !dash)
            now.forEach((b, k) => {
              const r = g.cast[k].anim.rig,
                v = g.cast[k].anim.raw
              b.forEach((p, j) => {
                const d =
                  (Math.hypot(p[0] - before.b[k][j][0], p[1] - before.b[k][j][1], p[2] - before.b[k][j][2]) * fps) / 60
                if (d > 0.55) fast.push(`${at.toFixed(1)} ${g.cast[k].who} ${r.bones[j].name} ${d.toFixed(2)}`)
                if (d > worst.d) worst = { d, who: g.cast[k].who, bone: r.bones[j].name, t: at }
              })
              if (k === side)
                for (const q of ['R', 'L'] as const) {
                  const y = v[IX['fy' + q]],
                    j = r.index('toe' + q),
                    n = b[j],
                    o = before.b[k][j]
                  if (v[IX['km' + q]] < 0.1 && y < 0.004 && before.y[k][q] < 0.004 && v[IX['fp' + q]] < 40)
                    slide[q === 'R' ? 0 : 1] += Math.hypot(n[0] - o[0], n[2] - o[2])
                }
            })
          shot = s.shot
          last = {
            b: now,
            y: g.cast.map((h) => ({
              R: h.anim.raw[IX.fyR] + h.anim.raw[IX.kmR],
              L: h.anim.raw[IX.fyL] + h.anim.raw[IX.kmL],
            })),
          }
        }
      } finally {
        Touch.prototype.two = two
      }
      assert.ok(!g.cinema.active, 'the scene ends')
      if (process.env.SAY)
        console.log(
          id,
          side,
          fps,
          'fastest',
          {
            d: worst.d,
            t: worst.t,
            list: fast
              .filter((f, i, all) => all.findIndex((q) => q.split(' ')[0] === f.split(' ')[0]) === i)
              .join(', '),
          },
          'slide',
          slide.map((n) => +n.toFixed(2)),
          'miss',
          miss,
        )
      assert.ok(worst.d < (fps > 60 ? 1 : 0.8), `a limb jumps: ${JSON.stringify(worst)}`)
      assert.ok(Math.max(...slide) < 0.32, `feet slide ${slide.map((n) => n.toFixed(2)).join(',')}`)
      assert.ok(miss.d < 0.03, `a hand does not reach: ${JSON.stringify(miss)}`)
      for (const q of g.m.f) assert.ok(Math.abs(q.x) <= EDGE + 0.001)
    })

for (const id of Object.keys(OWN))
  test(`${id}, skipped, ends like the whole scene`, () => {
    const run = (side: number, skip: number) => {
      const g = stage(id, side, -0.6)
      for (let i = 0; i < 3000 && g.cinema.active; i++) {
        if (i === skip) g.cinema.skip()
        g.tick(1 / 60)
        if (i === skip) assert.equal(g.cinema.active, null, 'over at once')
      }
      return g
    }
    for (const side of [0, 1]) {
      const whole = run(side, -1),
        a = whole.cinema.now(),
        parts = apart(id, whole.cast[1 - side])
      assert.equal(parts, id in ENDS, 'the loser of a finisher is in pieces, nobody else')
      for (const skip of id in ENDS ? [3, 70, 200, 330] : [3, 50, 90, 140]) {
        const g = run(side, skip),
          b = g.cinema.now(),
          where = `skipped at ${skip}, side ${side}`
        assert.ok(a && b)
        assert.equal(b.cued, a.cued, `all cues, ${where}`)
        assert.ok(Math.abs(a.x - b.x) < 0.001, `same place, ${where}`)
        assert.equal(apart(id, g.cast[1 - side]), parts, `the loser, ${where}`)
        const far = Math.max(
          ...whole.cast[side].anim.rig.p.map((p, j) =>
            Math.hypot(...p.map((v, c) => v - g.cast[side].anim.rig.p[j][c])),
          ),
        )
        assert.ok(far < 0.08, `the winner stands elsewhere by ${far.toFixed(2)}, ${where}`)
      }
    }
  })

for (const id of ['win_sable', 'win_mako'])
  test(`${id}: the winner stands where the result leaves room`, () => {
    for (const side of [0, 1])
      for (const x of [-0.6, 3.6])
        for (const [aspect, lo, hi] of [
          [16 / 9, 0.56, 0.8],
          [0.5, 0.36, 0.64],
        ]) {
          const g = stage(id, side, x)
          g.director.cam.aspect = aspect
          g.director.cam.updateProjectionMatrix()
          for (let i = 0; i < 1200 && g.cinema.active; i++) g.tick(1 / 60)
          for (let i = 0; i < 30; i++) g.tick(1 / 60)
          const h = g.cast[side],
            p = h.anim.rig.at('head'),
            [u, v] = g.director.toScreen(p[0] * h.face, p[1] + 0.08, p[2])
          assert.ok(
            u > lo && u < hi && v > 0.05 && v < 0.95,
            `side ${side}, from ${x}, aspect ${aspect.toFixed(2)}: head at ${u.toFixed(2)} ${v.toFixed(2)}`,
          )
        }
  })

test('furnace: his soles are on the plate while the door is open', () => {
  for (const side of [0, 1]) {
    const g = stage('furnace', side, -0.6, 60, {
        furnace: { at: new THREE.Vector3(5.5, 1.75, -9.6), open: 1, door() {}, heat() {} },
      }),
      low: number[] = []
    for (let i = 0; i < 3000 && g.cinema.active; i++) {
      g.tick(1 / 60)
      const s = g.cinema.now()
      if (s && s.t > 197 && s.t < 214) {
        const r = g.cast[side].anim.rig
        low.push(r.at('toeL')[1] - r.sole - r.toe[1])
      }
    }
    assert.ok(
      low.length > 8 && low.every((y) => Math.abs(y - 0.35) < 0.01),
      `side ${side}: his sole is at ${Math.min(...low).toFixed(3)} to ${Math.max(...low).toFixed(3)}, the plate is at .35`,
    )
  }
})

test('furnace: at the glass nothing of him below the chest is in the picture', () => {
  for (const side of [0, 1]) {
    const g = stage('furnace', side, -0.6)
    for (let i = 0; i < 3000 && g.cinema.active; i++) {
      g.tick(1 / 60)
      const s = g.cinema.now()
      if (s && s.t > 251 && s.t < 325)
        for (const b of ['root', 'shinR', 'shinL', 'footR', 'footL']) {
          const [, v] = g.director.toScreen(...s.w(s.A.at(b)))
          assert.ok(v < 0, `side ${side}, ${b} at ${v.toFixed(2)}, frame ${s.t.toFixed(0)}`)
        }
    }
  }
})

test('furnace: the casting keeps its clothes, and the lens keeps to the face and the hands', () => {
  for (const who of ['sable', 'mako']) {
    const b = readFileSync(new URL(`../public/fighters/${who}/${who}.glb`, import.meta.url))
    const file: unknown = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString())
    assert.ok(isRecord(file) && isList(file.materials))
    const names = file.materials.map((m) => {
      assert.ok(isRecord(m) && typeof m.name === 'string')
      return m.name
    })
    assert.deepEqual(
      names.filter(worn),
      names.filter((n) => /^(cloth|leather)_/.test(n)),
      who,
    )
    assert.ok(names.filter(worn).length > 4, who)
    const bones = [new THREE.Bone()],
      g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3))
    const P = piecesOf(stage('furnace', who === 'mako' ? 1 : 0, -0.6).cast[1]),
      iron = (name: string) => {
        const m = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial({ name }))
        m.bind(new THREE.Skeleton(bones))
        const dressed: unknown = P.dress(m).material.userData.dressed
        assert.ok(typeof dressed === 'boolean')
        const fragment = castMetal('#include <color_fragment>\n#include <roughnessmap_fragment>', dressed)
        const color = fragment.match(/diffuseColor\.rgb, vec3\(([.\d]+)/)
        const rough = fragment.match(/mix\(roughnessFactor, ([.\d]+)/)
        assert.ok(color && rough)
        return [Number(color[1]), Number(rough[1])]
      }
    const skin = names.filter((n) => /^skin/.test(n)).map(iron)
    for (const n of names.filter(worn)) {
      const [c, r] = iron(n)
      for (const [sc, sr] of skin) assert.ok(c < sc * 0.3 && r > sr + 0.2, `${who} ${n}: ${c} ${r}, skin ${sc} ${sr}`)
    }
  }
  for (const side of [0, 1]) {
    const g = stage('furnace', side, -0.6)
    let n = 0
    for (let i = 0; i < 3000 && g.cinema.active; i++) {
      g.tick(1 / 60)
      const s = g.cinema.now()
      if (!s || !((s.t > 362 && s.t < 387) || (s.t > 462 && s.t < 525))) continue
      n++
      const at = (b: string) => g.director.toScreen(...s.w(s.B.at(b))),
        [, hv] = at('head'),
        [, rv] = at('root')
      assert.ok(
        hv > (s.t > 505 ? 0.1 : 0.3) && hv < 1 && rv < 0,
        `side ${side}, frame ${s.t.toFixed(0)}: head at ${hv.toFixed(2)}, hips at ${rv.toFixed(2)}`,
      )
    }
    assert.ok(n > 40, `${n} pictures`)
  }
})

test('in the corner the lens stays out of the rails', () => {
  for (const id of [...Object.keys(RULES), ...Object.keys(OWN)])
    for (const side of [0, 1])
      for (const x of [EDGE - 1.3, 2.6, -EDGE]) {
        const g = stage(id, side, x)
        for (let i = 0; i < 2000 && g.cinema.active; i++) {
          g.tick(1 / 60)
          const s = g.cinema.now()
          if (!s || s.real < 0.5) continue
          const [px, py, pz] = g.director.cam.position.toArray()
          assert.ok(
            !(Math.abs(Math.abs(px) - 5.25) < 0.3 && pz > -2.6 && pz < 2.7 && py < 1.25),
            `${id}, side ${side}, from ${x.toFixed(1)}: lens at ${px.toFixed(2)} ${py.toFixed(2)} ${pz.toFixed(2)}, frame ${s.t.toFixed(0)}`,
          )
        }
      }
})

test('on an upright screen both fighters are in the picture, on a wide one nothing changes', () => {
  type View = Parameters<typeof upright>[0]
  const off = (v: View, p: Vec3, aspect: number) => {
      const c = new THREE.PerspectiveCamera(v.fov, aspect, 0.1, 100)
      c.position.set(...v.eye)
      c.lookAt(...v.at)
      c.updateMatrixWorld()
      return new THREE.Vector3(...p).project(c).x
    },
    view = (): View => ({ eye: [0.4, 1.1, 3.2], at: [0.2, 1, 0], fov: 40 }),
    two: Vec3[] = [
      [-0.9, 1.6, 0],
      [-0.8, 0.4, 0.1],
      [1.3, 1.7, 0],
      [1.2, 0.5, -0.1],
    ]
  const w = view()
  assert.equal(upright(w, two, 16 / 9), null)
  assert.deepEqual(w, view(), 'the wide picture stays as it was')
  for (const aspect of [0.46, 0.56, 0.75]) {
    const before = view(),
      v = view()
    assert.ok(
      two.some((p) => Math.abs(off(before, p, aspect)) > 1),
      'somebody is cut off without it',
    )
    assert.ok(upright(v, two, aspect))
    for (const p of two)
      assert.ok(Math.abs(off(v, p, aspect)) < 1, `${p.join(',')} at ${off(v, p, aspect).toFixed(2)}, screen ${aspect}`)
    assert.ok(v.eye[2] <= 5.81, 'behind the front edge')
    assert.ok(v.eye[1] >= 0.09, 'above the floor')
  }
  const low: View = { eye: [0.4, 0.3, 2.6], at: [0.2, 1.3, 0], fov: 40 }
  upright(low, two, 0.46)
  assert.ok(low.eye[1] >= 0.09, `not under the floor: ${low.eye[1].toFixed(2)}`)
  const near = view(),
    alone = view()
  upright(near, [...two, [4, 1.6, 0]], 0.46)
  upright(alone, two, 0.46)
  assert.deepEqual(near, alone, 'who is not in the wide picture does not count')
})

test('pieces: each place of the body belongs to the right piece', () => {
  const at = {
    head: [0, 1.7, 0],
    foreR: [-0.06, 1.45, 0.74],
    armR: [-0.06, 1.45, 0.4],
    handL: [-0.06, 1.45, -0.78],
    armL: [-0.06, 1.45, -0.44],
    shinR: [-0.04, 0.2, 0.11],
    shinL: [-0.04, 0.2, -0.11],
    legR: [-0.04, 0.62, 0.11],
    legL: [-0.04, 0.58, -0.11],
    hips: [0, 0.98, 0],
    chestR: [0, 1.42, 0.08],
    chestL: [0, 1.3, -0.12],
  }
  const P = piecesOf(stage('cuts', 0, 0).cast[1]),
    names = P.parts.map((q) => q.name),
    cell = new Script(
      `function cell(p) { const abs=Math.abs;${P.shader.slice(P.shader.indexOf('int cell(vec3 p) {') + 18)}\ncell(p)`,
    )
  for (const [name, [x, y, z]] of Object.entries(at)) {
    const index: unknown = cell.runInNewContext({ p: { x, y, z } })
    assert.ok(typeof index === 'number' && Number.isInteger(index))
    assert.equal(names[index], name)
  }
})

test('gears: the boot lands in the picture', () => {
  for (const side of [0, 1]) {
    const g = stage('gears', side, -0.6),
      P = piecesOf(g.cast[1 - side])
    let seen = 0,
      still = 0
    const boot = side ? 'shinL' : 'shinR'
    for (let i = 0; i < 3000 && g.cinema.active; i++) {
      g.tick(1 / 60)
      const s = g.cinema.now()
      if (!s || s.t < 404) continue
      const p = P.where(boot),
        [u, v] = g.director.toScreen(p[0], p[1], p[2])
      if (u > 0.03 && u < 0.97 && v > 0.02 && v < 0.98) {
        seen++
        if (p[1] < 0.3) still++
      }
    }
    assert.ok(seen > 20 && still > 8, `side ${side}: seen in ${seen} pictures, on the floor in ${still}`)
  }
})

test('failed warmup restores the fighters and the scene even during the ink pass', async () => {
  const g = stage('cuts', 0, -0.6)
  const scene = g.cinema.now()?.world.scene
  assert.ok(scene)
  const { background, overrideMaterial } = scene
  g.cinema.stop(0)
  for (const ink of [false, true]) {
    await assert.rejects(
      g.cinema.warm(
        g.m,
        () => {
          if (ink === !g.cinema.active) throw new Error('draw failed')
        },
        ['cuts'],
      ),
      /draw failed/,
    )
    assert.equal(g.cinema.now(), null)
    assert.equal(g.cinema.active, null)
    assert.deepEqual(g.cinema.over, [])
    assert.equal(scene.background, background)
    assert.equal(scene.overrideMaterial, overrideMaterial)
    for (const h of g.cast) assert.equal(h.body.group.visible, true)
  }
})

test('warm: each finisher shows its pieces once and puts them away', async () => {
  const g = stage('cuts', 0, -0.6),
    open = new Set<string>()
  g.cinema.stop(0)
  let n = 0
  await g.cinema.warm(g.m, () => {
    n++
    const s = g.cinema.now()
    if (s && s.id in ENDS && (s.id === 'cuts' ? apart(s.id, s.B.h) : piecesOf(s.B.h).shown)) open.add(s.id)
  })
  assert.deepEqual([...open].sort(), Object.keys(ENDS).sort())
  assert.ok(n > 60, `${n} pictures`)
  assert.equal(g.cinema.now(), null)
  assert.equal(g.cinema.active, null)
  for (const h of g.cast) {
    assert.equal(h.body.group.visible, true, h.who)
    assert.equal(piecesOf(h).open, false, h.who)
    assert.equal(piecesOf(h).shown, false, h.who)
    assert.ok(!h.body.cuts, h.who)
  }
})

for (const id of Object.keys(ENDS))
  test(`${id}: no black bar over the head of the winner`, () => {
    for (const side of [0, 1]) {
      const g = stage(id, side, -0.6),
        seen: number[] = []
      g.director.cam.aspect = 16 / 9
      g.director.cam.updateProjectionMatrix()
      for (let i = 0; i < 3000 && g.cinema.active; i++) {
        g.tick(1 / 60)
        const h = g.cast[side],
          p = h.anim.rig.at('head')
        seen.push(g.director.toScreen(p[0] * h.face, p[1] + 0.24, p[2])[1])
      }
      for (const v of seen.slice(-25))
        assert.ok(v < 0.885 && v > 0.3, `side ${side}: top of the head at ${v.toFixed(2)}`)
    }
  })

for (const id of Object.keys(ENDS))
  test(`${id}: in the last pictures no hand is inside the hips`, () => {
    for (const side of [0, 1]) {
      const g = stage(id, side, -0.6),
        seen: [string, number, number, number][] = []
      for (let i = 0; i < 3000 && g.cinema.active; i++) {
        g.tick(1 / 60)
        const s = g.cinema.now()
        if (!s) continue
        const root = s.A.at('root'),
          l = s.A.at('thighL').map((v, k) => v - s.A.at('thighR')[k]),
          n = Math.hypot(l[0], l[2]),
          x = l[0] / n,
          z = l[2] / n
        for (const hand of ['handL', 'handR']) {
          const p = s.A.at(hand),
            a = p[0] - root[0],
            b = p[2] - root[2]
          seen.push([hand, a * x + b * z, p[1] - root[1], a * -z + b * x])
        }
      }
      for (const [hand, beside, up, front] of seen.slice(-120))
        assert.ok(
          up > 0.15 || Math.abs(beside) > 0.19 || Math.abs(front) > 0.22,
          `side ${side}, ${hand}: ${beside.toFixed(2)} beside, ${up.toFixed(2)} up, ${front.toFixed(2)} in front`,
        )
    }
  })

for (const id of Object.keys(ENDS))
  test(`${id}: the last picture leaves room for the result`, () => {
    for (const side of [0, 1])
      for (const [aspect, ok, say] of [
        [16 / 9, (u: number) => (u > 0.12 && u < 0.38) || (u > 0.6 && u < 0.88), 'on one side'],
        [0.5, (u: number) => u > 0.3 && u < 0.7, 'in the middle'],
      ] as const) {
        const g = stage(id, side, -0.6)
        g.director.cam.aspect = aspect
        g.director.cam.updateProjectionMatrix()
        for (let i = 0; i < 3000 && g.cinema.active; i++) g.tick(1 / 60)
        for (let i = 0; i < 300; i++) {
          g.tick(1 / 60)
          if (i < 30 || i % 30) continue
          const h = g.cast[side],
            p = h.anim.rig.at('head'),
            u = g.director.toScreen(p[0] * h.face, p[1] + 0.08, p[2])[0],
            v = g.director.toScreen(p[0] * h.face, p[1] + 0.2, p[2])[1]
          assert.ok(
            ok(u) && v > 0.3 && v < 0.97,
            `side ${side}, aspect ${aspect.toFixed(2)}: head at ${u.toFixed(2)} ${v.toFixed(2)}, wanted ${say}`,
          )
        }
      }
  })

test('effects of a scene nobody sees: every name can be called, only the rain is passed on', () => {
  type Rain = NonNullable<CinemaWorld['fx']['rain']>
  const rain: Parameters<Rain>[] = [],
    fx: Record<string, Rain> = quietFx({
      rain: (...a: Parameters<Rain>) => rain.push(a),
      dust: () => assert.fail('nobody sees this'),
    }),
    text = ['cuts', 'gears', 'furnace', 'breaker']
      .map((id) => readFileSync(new URL(`../src/cinema/recorded_${id}.ts`, import.meta.url), 'utf8'))
      .join('\n')
  const names = new Set([...text.matchAll(/world\.fx\.(\w+)/g)].map((m) => m[1]))
  assert.ok(names.size > 3)
  for (const n of names) assert.doesNotThrow(() => fx[n](1, { amount: 1 }), n)
  assert.deepEqual(rain, [[1, { amount: 1 }]])
})

test('a scene keeps its two fighters when the players change sides', () => {
  const g = stage('breaker', 0, -0.6),
    s = g.cinema.now()
  assert.ok(s)
  const a = s.body('a'),
    b = s.body('b')
  assert.notEqual(a, b)
  g.cast.reverse()
  assert.equal(s.body('a'), a)
  assert.equal(s.body('b'), b)
})

test('hanging drops tell the lens how far away they are, falling ones do not, and those in front of the lens fade', () => {
  const d = new Drops(4),
    scene = new THREE.Scene(),
    box: Parameters<Drops['start']>[1] = [[[0, 1], [1, 2], [0, 1], 4]]
  d.start(scene, box)
  d.update(1 / 60, 1)
  assert.equal(d.mat.depthWrite, true)
  assert.equal(d.near.value, 0)
  d.drop()
  assert.equal(d.mat.depthWrite, false)
  let was = 0
  for (let i = 0; i < 12; i++) {
    d.update(1 / 60, 0)
    assert.ok(d.near.value - was < 0.2, 'slowly, nothing pops')
    was = d.near.value
  }
  assert.equal(was, 1)
  d.start(scene, box)
  assert.equal(d.mat.depthWrite, true)
  assert.equal(d.near.value, 0)
})

test('quiet: left out where movement is measured. In the black and white picture only what asks for it stays', () => {
  for (const [ink, drawn] of [
    [true, 0],
    [false, 9],
  ] as const) {
    let own = 0
    const g = new THREE.BufferGeometry()
    g.setDrawRange(0, 9)
    const mesh = new THREE.Mesh(g)
    mesh.onBeforeRender = () => {
      own++
    }
    const o = quiet(mesh, ink),
      stageScene = new THREE.Scene(),
      camera = new THREE.PerspectiveCamera(),
      group = new THREE.Group()
    const draw = (m: THREE.Material) => {
      o.onBeforeRender(renderer, stageScene, camera, g, m, group)
      const n = g.drawRange.count
      o.onAfterRender(renderer, stageScene, camera, g, m, group)
      assert.equal(g.drawRange.count, 9)
      return n
    }
    assert.equal(draw(new THREE.ShaderMaterial({ uniforms: { tWas: { value: null } } })), 0)
    assert.equal(own, 0)
    assert.equal(draw(new THREE.MeshBasicMaterial({ name: 'ink' })), drawn)
    assert.equal(draw(new THREE.MeshBasicMaterial({ name: 'skin' })), 9)
    assert.equal(own, ink ? 1 : 2)
  }
})

test('a super gets its close-up with Dawn Mage in the ring too, and the body in it moves although the rules stand still', () => {
  const events = createEvents()
  const cast = [make('sable', 'ranger', 1, [1.6, 1.4, 0]), make('mako', 'mako', -1, [1.6, 1.4, 0])],
    director = new Director()
  cast[0].anim.play({ name: 'idle', t: 0, key: 'a' })
  cast[1].anim.play({ name: 'idle', t: 0, key: 'a' })
  const world = {
      cast,
      director,
      hasMage: true,
      mocap: false,
      recorded: false,
      scene: new THREE.Scene(),
      stage: { props: {} },
      fx,
      post: null,
    },
    cinema = createCinema({ world, events }),
    m = new Match('sable', 'mako', events)
  m.start(1)
  m.fight()
  m.stop = 34
  m.f[0].x = 0
  m.f[1].x = 1.6
  events.send('super', { who: 'sable', kit: 'ranger', side: 0, x: 0 })
  let grown = 0
  for (let i = 1; i <= 30; i++) {
    cinema.update(0, 1 / 60, m, 1)
    const o = cinema.over[0]
    assert.equal(o?.name, 'flash')
    assert.ok(o && o.reactionStep !== undefined && o.reactionStep > 0.9, 'its blend goes on in real steps')
    assert.ok(cast[0].primed !== undefined && cast[0].primed >= grown)
    grown = cast[0].primed
    assert.ok(director.shot, 'the lens is on her')
  }
  assert.ok(grown > 0.5, 'the storm has come between her hands')
  for (let i = 0; i < 6; i++) cinema.update(0, 1 / 60, m, 1)
  assert.ok(!cinema.over[0])
  assert.equal(JUMPS.flash.keys.at(-1)?.[0], 33)
  assert.equal(cinema.has('win_sable'), false)
})

test('the black picture of a super can be drawn ahead, and leaves the scene as it was', () => {
  const g = stage('cuts', 0, -0.6),
    scene = g.cinema.now()?.world.scene,
    seen: (string | undefined)[] = []
  assert.ok(scene)
  const { background, overrideMaterial } = scene
  const done = g.cinema.blot(() => {
    seen.push(scene.overrideMaterial?.name)
    assert.equal(
      g.cinema.blot(() => seen.push('twice')),
      false,
    )
  })
  assert.equal(done, true)
  assert.throws(() =>
    g.cinema.blot(() => {
      throw new Error('lost')
    }),
  )
  assert.deepEqual(seen, ['ink'])
  assert.equal(scene.overrideMaterial, overrideMaterial)
  assert.equal(scene.background, background)
})
