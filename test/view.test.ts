// @ts-nocheck
import test from 'node:test'
import assert from 'node:assert/strict'
import { bestView, fit, gap, open, rude, wayTo } from '../src/cinema/best_view.ts'
import { CUTS, createAgain } from '../src/cinema/again.ts'
import { cross, dot, sub, unit } from '../src/math.ts'

const FOV = 36,
  ASPECT = 16 / 9,
  tv = Math.tan(((FOV / 2) * Math.PI) / 180),
  th = tv * ASPECT
const seen = (eye, at, p) => {
  const back = unit(sub(eye, at)),
    right = unit(cross([0, 1, 0], back)),
    up = cross(back, right),
    v = sub(p, eye),
    z = -dot(v, back)
  return [dot(v, right) / z / th, dot(v, up) / z / tv, z]
}
const body = (x, look, lean = 0) => {
  const top = [x - look * lean, 1.6 - lean * 0.3, 0],
    chest = [x - look * lean * 0.5, 1.3, 0],
    hips = [x, 0.95, 0],
    feet = [
      [x - 0.2, 0.05, 0.1],
      [x + 0.25, 0.05, -0.1],
    ]
  return {
    head: top,
    face: [look, 0, 0],
    hips,
    chest,
    feet,
    parts: [
      [hips, chest, 0.16],
      [chest, top, 0.08],
      [hips, feet[0], 0.09],
      [hips, feet[1], 0.09],
    ],
  }
}

test('the distance between two lines', () => {
  assert.ok(Math.abs(gap([0, 0, 0], [1, 0, 0], [0.5, 1, -1], [0.5, 1, 1]) - 1) < 1e-9)
  assert.ok(Math.abs(gap([0, 0, 0], [1, 0, 0], [3, 0, 0], [4, 0, 0]) - 2) < 1e-9)
})
test('the lens stands so that every point is in the picture', () => {
  const points = [
    [-1.4, 1.8, 0.2, 0.15],
    [1.9, 0.1, -0.3, 0.1],
    [0.2, 1.1, 0.9, 0.1],
    [0, 2.4, 0, 0.1],
  ]
  for (const az of [-60, -20, 0, 35, 70])
    for (const el of [-12, 0, 20]) {
      const way = wayTo(az, el, 1),
        f = fit(way, points, tv, th),
        eye = f.at.map((c, i) => c + way[i] * f.far)
      for (const p of points) {
        const [x, y, z] = seen(eye, f.at, p)
        assert.ok(z > 0 && Math.abs(x) < 0.9 && Math.abs(y) < 0.9, `${az} ${el}: ${x} ${y}`)
      }
      assert.ok(f.far < 9)
    }
})
test('a body between the lens and the blow hides it', () => {
  const b = body(0, 1)
  assert.equal(open([-3, 1.2, 0], [1, 1.2, 0], [b]), 0)
  assert.equal(open([1, 1.2, 3], [1, 1.2, 0], [b]), 1)
})
test('it finds a place where the blow, both heads and the face of the struck one can be seen', () => {
  for (const dir of [1, -1])
    for (const y of [0.3, 1.1, 1.6])
      for (const x0 of [0, 3.9 * dir]) {
        const moments = [-20, -14, -9, -5, -2, 0, 3, 6, 9].map((t) => ({
            t,
            a: body(x0 - dir * 0.55, dir),
            b: body(x0 + dir * (0.45 + Math.max(0, t) * 0.04), -dir, Math.max(0, t) * 0.05),
          })),
          hit = [x0 + dir * 0.35, y, 0],
          cut = { fov: FOV, az: [14, 28, 42, 56, 68], el: [-13, -5, 4, 14], want: [46, -9], whole: y < 0.75 }
        const v = bestView({ moments, hit, dir, cut, aspect: ASPECT, edge: 4.55 }),
          last = moments.at(-1)
        for (const u of [0.6, 0.8, 1]) {
          const eye = v.eye(u),
            at = v.at(u)
          assert.ok(eye.every(Number.isFinite) && eye[1] > 0.1)
          for (const p of [hit, last.a.head, last.b.head]) {
            const [px, py] = seen(eye, at, p)
            assert.ok(Math.abs(px) < 1 && Math.abs(py) < 1, `outside at ${u}: ${px} ${py}, dir ${dir}, y ${y}, x ${x0}`)
          }
          assert.ok(open(eye, hit, [last.a, last.b], 0.5) > 0, 'something stands in front of the blow')
        }
        const w = bestView({
          moments,
          hit,
          dir,
          cut: { ...cut, az: [-66, -38, -10, 28], want: [-36, 2] },
          aspect: ASPECT,
          edge: 4.55,
          not: v.way,
        })
        assert.ok(dot(w.way, v.way) < 0.97, 'the second shot looks from somewhere else')
      }
})
test('the view of the fall is judged at the moment the body meets the floor, however late that is', () => {
  const fall = (at) =>
      [-19, -15, -11, -7, -3, 1, 5, 9, 13].map((t) => ({
        t: t + at,
        a: body(-1.4, 1),
        b: body(0.4 + Math.max(0, t + 19) * 0.03, -1, Math.min(1.2, (t + 19) * 0.05)),
      })),
    cut = { fall: true, fov: 30, az: [-70, -46, -22, 10, 38], el: [1, 4, 8], want: [-46, 2] },
    look = (at, mark) =>
      bestView({ moments: fall(at), hit: [1, 0.3, 0], dir: 1, cut: { ...cut, mark }, aspect: ASPECT, edge: 4.55 })
  const now = look(0, 0),
    late = look(70, 70),
    lost = look(70)
  assert.deepEqual([late.az, late.el, late.score], [now.az, now.el, now.score])
  assert.notEqual(lost.score, now.score)
})
test('the lens stays inside the barriers at the sides, where the hands of the crowd lie', () => {
  for (const dir of [1, -1])
    for (const az of [[-66], [-10], [42], [80]]) {
      const moments = [-4, 0, 6, 14, 22, 30].map((t) => ({
          t,
          a: body(dir * 3.2, dir),
          b: body(dir * Math.min(4.5, 4 + Math.max(0, t) * 0.03), -dir),
        })),
        v = bestView({
          moments,
          hit: [dir * 4, 1.2, 0],
          dir,
          cut: { fov: 26, az, el: [0, 18], want: [-36, 2] },
          aspect: ASPECT,
          edge: 4.55,
        })
      for (let u = 0; u <= 1; u += 0.1)
        assert.ok(Math.abs(v.eye(u)[0]) <= 4.8 + 1e-9, `${az}, dir ${dir}: ${v.eye(u)[0]}`)
    }
})
test('a view from behind or between the legs is worth less', () => {
  const b = { ...body(0, 1), front: [1, 0, 0], legs: [unit([0.2, -1, 0.1]), unit([-0.2, -1, -0.1])] },
    kick = { ...b, legs: [unit([1, -0.1, 0.3]), unit([0.1, -1, 0])] }
  assert.ok(rude([3, 1.2, 0], b) < 0.01, 'from the front')
  assert.ok(rude([0, 1.2, 3], b) < 0.01, 'from the side')
  assert.ok(rude([-3, 1.2, 0], b) > 0.99, 'from behind')
  assert.ok(rude([2, -0.9, 0.4], kick) > 0.9, 'between the legs of a high kick')
  assert.ok(rude([2, -0.9, 0.4], b) < 0.01, 'legs together')
  assert.equal(rude([-3, 1.2, 0], body(0, 1)), 0, 'a body that says nothing about its hips')
})

const BONES = { Hips: [0, 0.95, 0], Spine2: [0, 1.3, 0], Neck: [0, 1.48, 0], Head: [0, 1.55, 0] }
for (const [s, z] of [
  ['Left', 1],
  ['Right', -1],
])
  for (const [n, x, y, w] of [
    ['Arm', 0, 1.42, 0.18],
    ['ForeArm', 0.2, 1.2, 0.2],
    ['Hand', 0.42, 1.32, 0.15],
    ['UpLeg', 0, 0.9, 0.1],
    ['Leg', 0.1, 0.5, 0.12],
    ['Foot', 0, 0.08, 0.12],
  ])
    BONES[s + n] = [x + z * 0.05, y, w * z]
function stage() {
  const names = Object.keys(BONES),
    log = [],
    sounds = [],
    fovs = [],
    on = {},
    man = (who, x, face) => ({
      who,
      seen: true,
      face,
      anim: {
        P: names.map((n) => [...BONES[n]]),
        D: names.map(() => [0, 0, 0, 1]),
        index: new Map(names.map((n, i) => [n, i])),
      },
      body: { group: { position: { x, y: 0 } } },
    }),
    cast = [man('sable', -0.5, 1), man('mako', 0.5, -1)]
  const world = {
    mocap: {},
    taped: true,
    cast,
    director: {
      cam: { aspect: ASPECT },
      film: (view) => {
        log.push('shot')
        fovs.push(view().fov)
      },
      stop() {},
      quake() {},
    },
    fx: { hit: () => log.push('blow'), dust: () => log.push('dust') },
  }
  return {
    cast,
    log,
    sounds,
    fovs,
    on,
    again: createAgain({
      world,
      events: {
        on: (n, f) => {
          on[n] = f
        },
        send: (n, e) => {
          if (n === 'cue') sounds.push(e.name)
        },
      },
      lens() {},
      grade() {},
      keep() {},
      cutBlur() {},
      edge: 4.55,
    }),
  }
}
test('the replay strikes once in every shot of the blow and never in the fall, and each shot has its own sound', () => {
  const { want } = CUTS[0]
  for (const poor of [false, true])
    for (const flight of [40, 60, 200])
      for (const at of [0, -4, 3.4]) {
        CUTS[0].want = poor ? [46, 900] : want
        const { cast, log, sounds, fovs, on, again } = stage(),
          m = { phase: 'ending', f: [{ state: 'idle' }, { state: 'hurt' }] },
          him = cast[1],
          rest = him.anim.P.map((p) => [...p])
        cast.forEach((h) => {
          h.body.group.position.x += at
        })
        for (let i = 0; i < 40; i++) again.record(1, 0)
        on.hit({ last: true, x: at, y: 1.2, dir: 1, side: 1 })
        again.ask(true)
        for (let i = 0; i < 230; i++) {
          const k = Math.min(1, i / flight),
            c = Math.cos(k * 1.5),
            s = Math.sin(k * 1.5)
          him.body.group.position.x = at + 0.5 + k * 1.4 * (at > 3 ? 0.3 : 1)
          him.anim.P.forEach((p, n) => {
            const [x, y, z] = rest[n]
            p[0] = x * c - y * s
            p[1] = Math.max(0.1, x * s + y * c)
            p[2] = z
          })
          if (i === flight) m.f[1].state = 'down'
          again.record(1, 0)
          if (again.ready(m, 1 / 60)) break
        }
        again.start()
        let n = 0
        while (again.on && n++ < 900) again.update(1 / 60)
        assert.ok(!again.on, 'it ends')
        assert.match(log.join(' '), /^(shot blow ?){1,2}(shot dust)?$/)
        assert.ok(log.filter((w) => w === 'shot').length >= 2, 'at least two shots')
        if (flight > 130) assert.ok(!log.includes('dust'), 'a fall that comes too late is not shown')
        assert.deepEqual(
          sounds,
          fovs.map((f) => CUTS.find((c) => c.fov === f).cue),
        )
        assert.equal(fovs[0], CUTS[poor && flight < 130 ? 1 : 0].fov)
      }
  CUTS[0].want = want
})
