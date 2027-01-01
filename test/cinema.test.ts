// @ts-nocheck
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { createEvents } from '../src/events.ts'
import { createCinema, quietFx } from '../src/cinema/index.ts'
import { Touch } from '../src/cinema/touch.ts'
import { upright } from '../src/cinema/shots.ts'
import { piecesOf, worn } from '../src/cinema/pieces.ts'
import { Drops } from '../src/cinema/drops.ts'
import { quiet } from '../src/fighter/shared/quiet.ts'
import { Director } from '../src/view/camera.ts'
import { choose } from '../src/anim/choose.ts'
import { Animator } from '../src/anim/animator.ts'
import { IX } from '../src/anim/rig.ts'
import { beginMove } from '../src/sim/attack.ts'
import { Match } from '../src/sim/match.ts'
import { DT, EDGE } from '../src/sim/limits.ts'
import { JUMPS } from '../ranger/jumps.ts'
import * as MAKO from '../src/anim/mako.ts'
import * as SABLE from '../src/anim/sable.ts'
import * as SK from '../src/fighter/sable/skeleton.ts'
import * as MK from '../src/fighter/mako/skeleton.ts'

const art = (m) => Object.values(m).find((x) => x?.bones && x?.index),
  any = () => new Proxy(() => {}, { get: (_, k) => (k === 'then' ? undefined : any()), apply: () => undefined })
const RULES = {
  lastlight: ['sable', 'T', 1.2],
  steelmill: ['mako', 'T', 1.2],
  throwSable: ['sable', 'G', 0.85],
  throwMako: ['mako', 'G', 1],
}
const ENDS = { cuts: 'sable', breaker: 'mako', furnace: 'mako', gears: 'sable' },
  OWN = { ...ENDS, enter_sable: 'sable', enter_mako: 'mako', win_sable: 'sable', win_mako: 'mako' }

function stage(id, side, x, fps = 60, props = null) {
  const cutter = () => {
    const body = {
      group: new THREE.Group(),
      where: () => [0, 1, 0],
      cuts: null,
      slice(planes) {
        return (body.cuts = planes?.length
          ? {
              planes,
              opened: false,
              line() {
                return this
              },
              open() {
                this.opened = true
                return this
              },
              heal() {
                body.cuts = null
              },
            }
          : null)
      },
    }
    return body
  }
  const events = createEvents(),
    make = (who) => ({
      who,
      anim: new Animator(who === 'sable' ? art(SK) : art(MK), who === 'sable' ? SABLE : MAKO),
      clock: 0,
      cycle: 0,
      face: 0,
      body: cutter(),
    })
  const [who, move, gap] = RULES[id] || [OWN[id], null, 1.6],
    first = who || 'sable',
    cast = side
      ? [make(first === 'sable' ? 'mako' : 'sable'), make(first)]
      : [make(first), make(first === 'sable' ? 'mako' : 'sable')],
    director = new Director(),
    scene = new THREE.Scene()
  const slams = [],
    world = {
      cast,
      director,
      scene,
      stage: new Proxy(
        {},
        { get: (_, k) => (k === 'slam' ? (e) => slams.push(e) : k === 'props' && props ? props : any()) },
      ),
      fx: any(),
      post: null,
    },
    m = new Match(cast[0].who, cast[1].who, events),
    cinema = createCinema({ world, events })
  m.start(1)
  m.fight()
  const f = m.f[side],
    o = m.f[1 - side],
    face = side ? -1 : 1
  f.x = f.prevX = x * face
  o.x = o.prevX = Math.min(x + gap, EDGE) * face
  f.face = face
  o.face = -face
  f.meter = 3
  let left = 0
  const tick = (real) => {
    const pace = m.stop > 0 ? 1 : cinema.pace
    left = Math.min(left + real * pace, DT * 5)
    while (left >= DT) {
      left -= DT
      if (cinema.own) continue
      m.step(0, 0)
    }
    const a = left / DT,
      dt = m.stop > 0 ? 0 : real * pace,
      over = (cinema.update(dt, real, m, a), cinema.over),
      still = m.stop > 0 ? 1 : a,
      spots = []
    cast.forEach((h, i) => {
      const q = m.f[i]
      if (q.face !== h.face) {
        if (h.face) h.anim.flip()
        h.face = q.face
      }
      const p = {
        x: q.prevX + (q.x - q.prevX) * still,
        y: q.prevY + (q.y - q.prevY) * still,
        df: dt * 60,
        dt,
        ...(over[i] || choose(h, q, still, dt * 60)),
      }
      h.anim.play({ ...p, x: p.x * q.face })
      spots.push({ x: p.x, y: p.y, vx: q.vx, vy: q.vy })
    })
    over.fix?.(cast, spots)
    director.update(real, spots[0], spots[1])
  }
  if (move) {
    beginMove(m, f, move)
    for (let i = 0; i < 400 && !cinema.active; i++) tick(1 / fps)
  } else cinema.play(id, side, m)
  return { cinema, cast, m, tick, director, face, f, o, slams }
}

test('a finisher stops on fractional contact frames while cues and the camera keep their own clocks', () => {
  for (const fps of [30, 60, 120]) {
    const g = stage('cuts', 0, -0.6, fps),
      s = g.cinema.now(),
      cues = [],
      at = 108.5
    s.d.holds = [[at, 0.11]]
    s.d.cues = [
      [at, (q) => cues.push(q.t)],
      [at + 0.01, (q) => cues.push(q.t)],
    ]
    s.d.pace = [[0, 0.85]]
    for (let i = 0; i < 4 * fps && !s.held; i++) g.tick(1 / fps)
    assert.deepEqual(cues, [at])
    assert.equal(g.cinema.over[0].t, at)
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
  assert.ok(g.slams.at(-1).z < -3, `the last one at ${JSON.stringify(g.slams.at(-1))}`)
  assert.ok(g.slams.every((e) => [e.x, e.z, e.power].every(Number.isFinite)))
})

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
      let last = null,
        shot = -1,
        slide = [0, 0],
        worst = { d: 0 },
        miss = { d: 0 },
        at = 0
      const fast = [],
        two = Touch.prototype.two
      Touch.prototype.two = function (a, b, c, to, k, pole) {
        const far = two.call(this, a, b, c, to, k, pole)
        if (k > 0.999 && far > miss.d) miss = { d: far, who: this.h.who, c, t: at }
        return far
      }
      try {
        let more = OWN[id] ? fps : 0
        for (let i = 0; i < 60 * fps && (g.cinema.active || more-- > 0); i++) {
          const s = g.cinema.now()
          g.tick(1 / fps)
          if (!g.cinema.now()) break
          at = s.t
          const now = g.cast.map((h) => h.anim.rig.p.map((p) => p.slice()))
          now.forEach((b, k) =>
            b.forEach((p, j) => assert.ok(p.every(Number.isFinite), `${g.cast[k].who} bone ${j} at ${at}`)),
          )
          const dash = s.d.dash && at > s.d.dash[0] && at < s.d.dash[1]
          if (last && s.shot === shot && !dash)
            now.forEach((b, k) => {
              const r = g.cast[k].anim.rig,
                v = g.cast[k].anim.raw
              b.forEach((p, j) => {
                const d =
                  (Math.hypot(p[0] - last.b[k][j][0], p[1] - last.b[k][j][1], p[2] - last.b[k][j][2]) * fps) / 60
                if (d > 0.55) fast.push(`${at.toFixed(1)} ${g.cast[k].who} ${r.bones[j].name} ${d.toFixed(2)}`)
                if (d > worst.d) worst = { d, who: g.cast[k].who, bone: r.bones[j].name, t: at }
              })
              if (k === side)
                for (const q of ['R', 'L']) {
                  const y = v[IX['fy' + q]],
                    j = r.ix.get('toe' + q),
                    n = b[j],
                    o = last.b[k][j]
                  if (v[IX['km' + q]] < 0.1 && y < 0.004 && last.y[k][q] < 0.004 && v[IX['fp' + q]] < 40)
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
      assert.ok(Math.max(...slide) < 0.32, `feet slide ${slide.map((n) => n.toFixed(2))}`)
      assert.ok(miss.d < 0.03, `a hand does not reach: ${JSON.stringify(miss)}`)
      for (const q of g.m.f) assert.ok(Math.abs(q.x) <= EDGE + 0.001)
    })

const apart = (id, h) => (id === 'cuts' ? !!h.body.cuts?.opened : piecesOf(h).open)
for (const id of Object.keys(OWN))
  test(`${id}, skipped, ends like the whole scene`, () => {
    const run = (side, skip) => {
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
            p = h.anim.rig.p[h.anim.rig.ix.get('head')],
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
        furnace: { at: { x: 5.5, y: 1.75, z: -9.6 }, open: 1, door() {}, heat() {} },
      }),
      low = []
    for (let i = 0; i < 3000 && g.cinema.active; i++) {
      g.tick(1 / 60)
      const s = g.cinema.now()
      if (s && s.t > 197 && s.t < 214) {
        const r = g.cast[side].anim.rig
        low.push(r.p[r.ix.get('toeL')][1] - r.sole - r.toe[1])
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
    const b = readFileSync(new URL(`../public/fighters/${who}/${who}.glb`, import.meta.url)),
      { materials } = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12))),
      names = materials.map((m) => m.name)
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
      iron = (name) => {
        const m = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial({ name }))
        m.bind(new THREE.Skeleton(bones))
        const sh = {
          uniforms: {},
          vertexShader: '',
          fragmentShader: '#include <color_fragment>\n#include <roughnessmap_fragment>',
        }
        P.dress(m).material.onBeforeCompile(sh)
        return [
          +sh.fragmentShader.match(/diffuseColor\.rgb, vec3\(([.\d]+)/)[1],
          +sh.fragmentShader.match(/mix\(roughnessFactor, ([.\d]+)/)[1],
        ]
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
      const at = (b) => g.director.toScreen(...s.w(s.B.at(b))),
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
  const off = (v, p, aspect) => {
      const c = new THREE.PerspectiveCamera(v.fov, aspect, 0.1, 100)
      c.position.set(...v.eye)
      c.lookAt(...v.at)
      c.updateMatrixWorld()
      return new THREE.Vector3(...p).project(c).x
    },
    view = () => ({ eye: [0.4, 1.1, 3.2], at: [0.2, 1, 0], fov: 40 }),
    two = [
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
      assert.ok(Math.abs(off(v, p, aspect)) < 1, `${p} at ${off(v, p, aspect).toFixed(2)}, screen ${aspect}`)
    assert.ok(v.eye[2] <= 5.81, 'behind the front edge')
    assert.ok(v.eye[1] >= 0.09, 'above the floor')
  }
  const low = { eye: [0.4, 0.3, 2.6], at: [0.2, 1.3, 0], fov: 40 }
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
    cell = new Function(
      'p',
      `const abs = Math.abs; ${P.shader.slice(P.shader.indexOf('int cell(vec3 p) {') + 18).replace(/}\s*$/, '')}`,
    )
  for (const [name, [x, y, z]] of Object.entries(at)) assert.equal(names[cell({ x, y, z })], name)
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
        [u, v] = g.director.toScreen(...p)
      if (u > 0.03 && u < 0.97 && v > 0.02 && v < 0.98) {
        seen++
        if (p[1] < 0.3) still++
      }
    }
    assert.ok(seen > 20 && still > 8, `side ${side}: seen in ${seen} pictures, on the floor in ${still}`)
  }
})

test('warm: each finisher shows its pieces once and puts them away', async () => {
  const g = stage('cuts', 0, -0.6),
    open = new Set()
  g.cinema.stop(0)
  let n = 0
  await g.cinema.warm(g.m, async () => {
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
        seen = []
      g.director.cam.aspect = 16 / 9
      g.director.cam.updateProjectionMatrix()
      for (let i = 0; i < 3000 && g.cinema.active; i++) {
        g.tick(1 / 60)
        const h = g.cast[side],
          p = h.anim.rig.p[h.anim.rig.ix.get('head')]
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
        seen = []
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
        [16 / 9, (u) => (u > 0.12 && u < 0.38) || (u > 0.6 && u < 0.88), 'on one side'],
        [0.5, (u) => u > 0.3 && u < 0.7, 'in the middle'],
      ]) {
        const g = stage(id, side, -0.6)
        g.director.cam.aspect = aspect
        g.director.cam.updateProjectionMatrix()
        for (let i = 0; i < 3000 && g.cinema.active; i++) g.tick(1 / 60)
        for (let i = 0; i < 300; i++) {
          g.tick(1 / 60)
          if (i < 30 || i % 30) continue
          const h = g.cast[side],
            p = h.anim.rig.p[h.anim.rig.ix.get('head')],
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
  const rain = [],
    fx = quietFx({ rain: (...a) => rain.push(a), dust: () => assert.fail('nobody sees this') }),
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
    s = g.cinema.now(),
    a = s.body('a'),
    b = s.body('b')
  assert.notEqual(a, b)
  g.cast.reverse()
  assert.equal(s.body('a'), a)
  assert.equal(s.body('b'), b)
})

test('hanging drops tell the lens how far away they are, falling ones do not, and those in front of the lens fade', () => {
  const d = new Drops(4),
    scene = new THREE.Scene(),
    box = [[[0, 1], [1, 2], [0, 1], 4]]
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
  ]) {
    let own = 0
    const g = { drawRange: { count: 9 } },
      o = quiet(
        {
          onBeforeRender() {
            own++
          },
          onAfterRender() {},
        },
        ink,
      ),
      draw = (m) => {
        o.onBeforeRender(0, 0, 0, g, m)
        const n = g.drawRange.count
        o.onAfterRender(0, 0, 0, g, m)
        assert.equal(g.drawRange.count, 9)
        return n
      }
    assert.equal(draw({ uniforms: { tWas: {} } }), 0)
    assert.equal(own, 0)
    assert.equal(draw({ name: 'ink' }), drawn)
    assert.equal(draw({ name: 'skin' }), 9)
    assert.equal(own, ink ? 1 : 2)
  }
})

test('a super gets its close-up with Dawn Mage in the ring too, and the body in it moves although the rules stand still', () => {
  const events = createEvents(),
    body = () => ({ group: new THREE.Group(), where: () => [1.6, 1.4, 0] })
  const cast = [
      { who: 'sable', id: 'ranger', face: 1, anim: new Animator(art(SK), SABLE), body: body() },
      { who: 'mako', id: 'mako', face: -1, anim: new Animator(art(MK), MAKO), body: body() },
    ],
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
      stage: any(),
      fx: any(),
      post: null,
    },
    cinema = createCinema({ world, events }),
    m = { stop: 34, f: [{ x: 0 }, { x: 1.6 }], phase: 'fight' }
  events.send('super', { who: 'sable', kit: 'ranger', side: 0, x: 0 })
  let grown = 0
  for (let i = 1; i <= 30; i++) {
    cinema.update(0, 1 / 60, m, 1)
    const o = cinema.over[0]
    assert.equal(o?.name, 'flash')
    assert.ok(o.reactionStep > 0.9, 'its blend goes on in real steps')
    assert.ok(cast[0].primed >= grown)
    grown = cast[0].primed
    assert.ok(director.shot, 'the lens is on her')
  }
  assert.ok(grown > 0.5, 'the storm has come between her hands')
  for (let i = 0; i < 6; i++) cinema.update(0, 1 / 60, m, 1)
  assert.ok(!cinema.over[0])
  assert.equal(JUMPS.flash.keys.at(-1)[0], 33)
  assert.equal(cinema.has('win_sable'), false)
})
