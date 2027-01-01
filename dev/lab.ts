import type { Vec3 } from '../src/math.ts'
import type { RecordedMember } from '../src/fighter/cast.ts'
import type { TakePlan } from '../src/cinema/takes.ts'
import type { MocapRig } from '../src/anim/mocap/rig.ts'
import type { EventMap } from '../src/events.ts'
import type { Span } from '../src/sim/types.ts'
import { canvasOf, context, controls, hiddenUI, silent, recorded, where as joint, report } from './page.ts'
import { beginMove } from '../src/sim/attack.ts'
import { startDaze } from '../src/sim/ending.ts'
import { createEvents } from '../src/events.ts'
import { createWorld } from '../src/view/world.ts'
import { createGame } from '../src/game/game.ts'
import { press } from '../src/anim/mocap/apart.ts'
import { keysOf } from '../src/sim/frames.ts'

const ask = new URLSearchParams(location.search),
  canvas = canvasOf(),
  sheet = canvasOf('sheet'),
  pen = context(sheet),
  events = createEvents()
interface Setup {
  gap?: number
  x?: number
  y?: number
  hp?: number
}
interface Exchange extends Setup {
  by?: number
  move?: string
  block?: string | number | boolean
  from?: number
  every?: number
  then?: [step: number, side: number, key: string | number][]
  jump?: number
  ahead?: number
  scene?: string
}
interface Strip {
  n?: number
  every?: number
  zoom?: number
  h?: number
}
type Grip = Record<string, string[]>
type Fit = [score: number, x: number, z: number, heading: number]
type Pair = [name: string, a: string, v: string, grip: Grip, from: number, to: number, own?: Fit]
type Role = [name: string, plan: TakePlan]
interface Duo {
  a: Role
  v?: Role
  from: number
  to: number
  track?: boolean
  look?: Vec3
  d?: number
  up?: number
  yaw?: number
  fix?: (a: MocapRig, v: MocapRig, time: number) => void
}
const world = await createWorld({ canvas, quality: ask.get('quality') || 'high' }),
  game = createGame({ world, ui: hiddenUI(), audio: silent, events, input: controls() })
world.listen(events)
let keys = [0, 0]
game.begin({ who: world.cast.map((c) => c.who), hands: [0, 1].map((i) => ({ read: () => keys[i] })) })
const m = game.match
Object.assign(window, { world, game, events, m })
const names = ['hit', 'block', 'parry', 'miss', 'wall', 'land', 'slam'] as const
type Contact = (typeof names)[number]
const log: [Contact, number, EventMap[Contact]][] = []
for (const n of names) events.on(n, (e) => log.push([n, m.tick, e]))

function set({ gap = 1, y = 0, x = -0.2, hp }: Setup) {
  m.start(1)
  m.fight()
  const [p, q] = m.f
  world.reset(m)
  p.x = p.prevX = x - gap / 2
  q.x = q.prevX = x + gap / 2
  for (const f of m.f) {
    f.meter = 3
    f.go('idle')
  }
  if (y) {
    p.y = p.prevY = p.top = y
    p.go('jump')
    p.vy = 0
  }
  if (hp) q.hp = hp
  keys = [0, 0]
  game.tick(1 / 60)
  game.tick(1 / 60)
}
const deep = () => {
  const [a, b] = world.cast.map(recorded),
    x = world.cast.map((h) => h.body.group.position.x)
  a.balls.put(x[0], a.face)
  b.balls.put(x[1], b.face)
  return Math.round(press(a.balls, b.balls, x[1] > x[0] ? 1 : -1) * 100)
}
const exchange = (rows: Exchange[], { n = 12, every = 3, zoom = 1.5, h: tall }: Strip = {}) => {
  const W = innerWidth,
    H = innerHeight,
    h = tall || H / rows.length,
    w = W / n,
    info: string[] = []
  sheet.width = W
  sheet.height = H
  pen.fillStyle = '#101214'
  pen.fillRect(0, 0, W, H)
  document.querySelectorAll('b').forEach((b) => b.remove())
  world.size(W, H, 1)
  rows.forEach((r, j) => {
    log.length = 0
    const { by = 0, move, gap = 1, y = 0, block = 0, from = 0, then = [], every: e = every } = r,
      side = by
    set({ gap, y, hp: r.hp })
    const f = m.f[side],
      o = m.f[1 - side]
    if (move) beginMove(m, f, move)
    const worst: number[] = [],
      cuts: string[] = []
    let t = 0
    for (let i = 0; i < n; i++) {
      const at = from + i * e
      while (t < at) {
        t++
        keys = [0, 0]
        if (block) keys[1 - side] = (o.face > 0 ? 1 : 2) | (block === 'low' ? 8 : 0)
        for (const [a, b, k] of then)
          if (t >= a && t < a + 3) keys[b] |= typeof k === 'string' ? keysOf(k, m.f[b].face) : k
        game.tick(1 / 60)
      }
      worst.push(deep())
      const s = world.cast.map((c) => c.body.group.position.x),
        mid = (s[0] + s[1]) / 2,
        v = world.director.toScreen(mid, 1.0),
        cw = ((W * w) / h / zoom) * (H / W),
        ch = H / zoom,
        sx = v[0] * W - cw / 2,
        sy = (1 - v[1]) * H - ch * 0.52
      pen.drawImage(canvas, sx, sy, cw, ch, i * w, j * h, w - 1, h - 1)
      cuts.push(m.f.map((x) => x.state[0] + Math.round(x.f)).join('/'))
      const b = document.createElement('b')
      b.textContent = i ? `${at} ${m.stop ? '*' : ''}` : `${f.who} ${move || ''} ${gap}`
      b.style.left = i * w + 3 + 'px'
      b.style.top = j * h + 2 + 'px'
      document.body.append(b)
    }
    info.push(
      `${f.who} ${move}: deep ${worst.join(' ')} | ${log
        .filter((x) => x[0] !== 'land')
        .map((x) => x[0] + ('dmg' in x[2] && x[2].dmg ? x[2].dmg : ''))
        .join(' ')} | ${cuts.join(' ')}`,
    )
  })
  return Promise.resolve(info)
}
window.ready = Promise.resolve(true)

const { TakeTrack } = await import('../src/cinema/takes.ts'),
  performer = (who: string) => {
    const found = world.cast.find((c) => c.who === (who === 'K' ? 'sable' : 'mako'))
    if (!found) throw new Error('Missing performer ' + who)
    return recorded(found)
  }
const still = (h: RecordedMember, take: string, f: number) => {
  const p = h.anim
  p.sample(p.takes[take], f, p.q, p.hip, false)
  for (const k in p.push) p.push[k].fill(0)
  p.look = 0
  p.lean = 0
  p.how = 'floor'
  p.solve()
  return h.balls.list.map(([i, j, t, r]) => {
    const a = p.P[i],
      b = p.P[j]
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, r]
  })
}
const fit = (aw: string, at: string, vw: string, vt: string, first: number, grip: Grip, { core = 4 } = {}) => {
  const A = performer(aw),
    V = performer(vw),
    hips = (c: RecordedMember, take: string) => {
      const p = c.anim
      p.sample(p.takes[take], first, p.q, p.hip, false)
      return p.hip.slice()
    },
    oa = hips(A, at),
    ov = hips(V, vt),
    NAME: Record<string, string> = {
      handR: 'RightHand',
      handL: 'LeftHand',
      footR: 'RightFoot',
      footL: 'LeftFoot',
      foreR: 'RightForeArm',
      foreL: 'LeftForeArm',
      shinR: 'RightLeg',
      shinL: 'LeftLeg',
    }
  const F = Object.entries(grip).map(([f, parts]) => ({
    f: +f,
    a: still(A, at, +f).map((b) => [b[0] - oa[0], b[1], b[2] - oa[2], b[3]]),
    v: still(V, vt, +f).map((b) => [b[0] - ov[0], b[1], b[2] - ov[2], b[3]]),
    parts: parts.map((n) => A.balls.list.map((l, i) => (l[4] === NAME[n] ? i : -1)).filter((i) => i >= 0)),
  }))
  const score = (x: number, z: number, h: number) => {
    const c = Math.cos((h * Math.PI) / 180),
      s = Math.sin((h * Math.PI) / 180)
    let sum = 0
    for (const { a, v, parts } of F) {
      const w = v.map((b) => [x + b[0] * c - b[2] * s, b[1], z + b[0] * s + b[2] * c, b[3]])
      for (const list of parts) {
        let m = 9
        for (const i of list)
          for (const b of w)
            m = Math.min(m, Math.hypot(a[i][0] - b[0], a[i][1] - b[1], a[i][2] - b[2]) - a[i][3] - b[3])
        sum += Math.max(0, m) ** 2 * 6
      }
      let deep = 0
      for (const p of a)
        for (const b of w) {
          const d = p[3] + b[3] - Math.hypot(p[0] - b[0], p[1] - b[1], p[2] - b[2])
          if (d > 0.02) deep = Math.max(deep, d)
        }
      sum += deep ** 2 * core
    }
    return sum / F.length
  }
  const list: Fit[] = []
  for (let X = -2; X <= 2.01; X += 0.2)
    for (let Z = -2; Z <= 2.01; Z += 0.2) for (let H = 0; H < 360; H += 30) list.push([score(X, Z, H), X, Z, H])
  list.sort((p, q) => p[0] - q[0])
  const out: Fit[] = []
  for (const first of list.slice(0, 60)) {
    let best = first,
      step = [0.1, 0.1, 12]
    for (let k = 0; k < 80; k++) {
      let improved = false
      for (let i = 0; i < 3; i++)
        for (const d of [-1, 1]) {
          const p: Vec3 = [best[1], best[2], best[3]]
          p[i] += d * step[i]
          const s = score(...p)
          if (s < best[0]) {
            best = [s, ...p]
            improved = true
          }
        }
      if (!improved) step = step.map((q) => q / 2)
      if (step[0] < 0.002) break
    }
    best.forEach((q, i) => {
      best[i] = +q.toFixed(3)
    })
    if (
      !out.some(
        (o) => Math.hypot(o[1] - best[1], o[2] - best[2]) < 0.15 && Math.abs(((o[3] - best[3] + 540) % 360) - 180) < 20,
      )
    )
      out.push(best)
  }
  return out.sort((p, q) => p[0] - q[0]).slice(0, 4)
}
const duo = (rows: Duo[], { n = 12, zoom = 1 } = {}) => {
  const W = innerWidth,
    H = innerHeight,
    h = H / rows.length,
    w = W / n,
    cam = world.director.cam
  sheet.width = W
  sheet.height = H
  document.querySelectorAll('b').forEach((b) => b.remove())
  world.size(W, H, 1)
  set({ gap: 2 })
  rows.forEach((r, j) => {
    const A = performer(r.a[0]),
      V = r.v && performer(r.v[0]),
      O = world.cast.find((c) => c !== A && c !== V)
    A.anim.tracks.lab = new TakeTrack(A.anim, r.a[1])
    if (V && r.v) V.anim.tracks.lab = new TakeTrack(V.anim, r.v[1])
    A.anim.cut()
    V?.anim.cut()
    if (O) O.body.group.visible = false
    let last = 0
    for (let i = 0; i < n; i++) {
      const t = r.from + ((r.to - r.from) * i) / (n - 1)
      while (last < t) {
        last = Math.min(t, last < r.from - 20 ? r.from - 20 : last + 1)
        for (const c of [A, V]) if (c) c.anim.play({ name: 'lab', t: last, key: 'lab', blend: 0, df: 1 })
      }
      for (const c of [A, V])
        if (c) {
          if (!i && !last) c.anim.play({ name: 'lab', t, key: 'lab', blend: 0, df: 1 })
          c.face = 1
          c.body.put(0)
          c.body.setPose(c.anim.rig, 1)
          c.body.update(1 / 60, 1 / 60)
        }
      if (r.fix && V) {
        A.anim.rig.open()
        V.anim.rig.open()
        r.fix(A.anim.rig, V.anim.rig, t)
        A.anim.rig.close()
        V.anim.rig.close()
        A.body.setPose(A.anim.rig, 1)
        V.body.setPose(V.anim.rig, 1)
      }
      const mid = r.track && V ? [A.anim.P[0], V.anim.P[0]] : null,
        at: Vec3 = mid ? [(mid[0][0] + mid[1][0]) / 2, 1, (mid[0][2] + mid[1][2]) / 2] : r.look || [0.5, 1, 0],
        d = (r.d || 5) / zoom,
        yaw = ((r.yaw || 0) * Math.PI) / 180
      cam.position.set(at[0] + Math.sin(yaw) * d, at[1] + (r.up || 0.15), at[2] + Math.cos(yaw) * d)
      cam.fov = 32
      cam.up.set(0, 1, 0)
      cam.lookAt(...at)
      cam.updateProjectionMatrix()
      cam.updateMatrixWorld()
      world.stage.update(1 / 60, 1 / 60, { camera: cam, fighters: [{ x: 0 }, { x: 1 }] })
      world.post.motion?.cut()
      world.render()
      const cw = W * Math.min(1, ((w / h) * H) / W),
        ch = ((cw * h) / w) * 1
      pen.drawImage(canvas, (W - cw) / 2, (H - Math.min(H, ch)) / 2, cw, Math.min(H, ch), i * w, j * h, w - 1, h - 1)
      const b = document.createElement('b')
      b.textContent = String(Math.round(t))
      b.style.left = i * w + 3 + 'px'
      b.style.top = j * h + 2 + 'px'
      document.body.append(b)
    }
    if (O) O.body.group.visible = true
  })
  return Promise.resolve()
}
const pairs = async (list: Pair[], { n = 9, d = 5.2, pick = 0, up = 0.15 } = {}) => {
  const out: Record<string, string[]> = {},
    rows = list.map<Duo>(([name, a, v, grip, from, to, own]) => {
      const all = own ? [own] : fit(a, 'a_' + name, v, 'v_' + name, 0, grip),
        [, X, Z, H] = all[Math.min(pick, all.length - 1)],
        turn = (-Math.atan2(Z, X) * 180) / Math.PI,
        r = Math.hypot(X, Z)
      out[name + a] = all.map((q) => q.join(' '))
      const N = recorded(world.cast[0]).anim.takes['a_' + name].n,
        keys: Span[] = [
          [0, 0],
          [N * 2 - 2, N - 1],
        ]
      return {
        a: [a, [[0, { take: 'a_' + name, keys, at: [0, 0, turn] }]]],
        v: [v, [[0, { take: 'v_' + name, keys, at: [r, 0, H + turn] }]]],
        from: from * 2,
        to: to * 2,
        track: true,
        d,
        up,
      }
    })
  await duo(rows, { n })
  return JSON.stringify(out)
}

const show = (r: Exchange, { n = 20, cols = 5 } = {}) => {
  const W = innerWidth,
    H = innerHeight,
    w = W / cols,
    h = (w * 9) / 16
  sheet.width = W
  sheet.height = H
  pen.fillStyle = '#101214'
  pen.fillRect(0, 0, W, H)
  document.querySelectorAll('b').forEach((b) => b.remove())
  world.size(W, H, 1)
  log.length = 0
  set({ gap: r.gap || 1, x: r.x ?? -0.2, hp: r.hp })
  const f = m.f[r.by || 0],
    o = m.f[1 - (r.by || 0)]
  if (r.jump) {
    f.jumpX = r.ahead ?? 1
    f.go('squat')
    for (let k = 0; k < r.jump; k++) game.tick(1 / 60)
  }
  if (r.move) beginMove(m, f, r.move)
  if (r.scene) {
    m.winner = r.by || 0
    startDaze(m, m.f[0].x, m.f[1].x)
    m.phase = 'finisher'
    for (let k = 0; k < 20; k++) game.tick(1 / 60)
    game.cinema.stop(0)
    game.cinema.play(r.scene, r.by || 0, m).catch(report)
  }
  let t = 0
  const where: string[] = []
  for (let i = 0; i < n; i++) {
    const at = (r.from || 0) + i * (r.every || 6)
    while (t < at) {
      t++
      game.tick(1 / 60)
    }
    pen.drawImage(canvas, 0, 0, W, H, (i % cols) * w, Math.floor(i / cols) * h, w - 1, h - 1)
    const s = game.cinema.now?.(),
      b = document.createElement('b')
    b.textContent = `${at} ${s ? s.id[0] + Math.round(s.t) : f.state + '/' + o.state}`
    b.style.left = (i % cols) * w + 3 + 'px'
    b.style.top = Math.floor(i / cols) * h + 2 + 'px'
    document.body.append(b)
    const P = world.cast.map((c) => {
      const q = joint(c, 'waist')
      return [+q[0].toFixed(2), +q[2].toFixed(2)]
    })
    where.push(`${at}:${P.join(' ')}|${m.f.map((x) => x.x.toFixed(2)).join(' ')}`)
  }
  return Promise.resolve(where.join('\n') + '\n' + log.map((x) => x[0]).join(' '))
}

const view = (list: [eye: Vec3, at: Vec3, fov?: number][], cols = 4, before?: () => void) => {
  const W = innerWidth,
    H = innerHeight,
    w = W / cols,
    h = (w * 9) / 16
  sheet.width = W
  sheet.height = H
  pen.fillStyle = '#101214'
  pen.fillRect(0, 0, W, H)
  document.querySelectorAll('b').forEach((b) => b.remove())
  world.size(W, H, 1)
  before?.()
  list.forEach(([eye, at, fov = 38], i) => {
    world.director.film(() => ({ eye, at, fov, roll: 0 }))
    for (let k = 0; k < 4; k++) game.tick(1 / 60)
    pen.drawImage(canvas, 0, 0, W, H, (i % cols) * w, Math.floor(i / cols) * h, w - 1, h - 1)
    const b = document.createElement('b')
    b.textContent = `${eye.map((x) => +x.toFixed(2)).join(',')} > ${at.map((x) => +x.toFixed(2)).join(',')}`
    b.style.left = (i % cols) * w + 3 + 'px'
    b.style.top = Math.floor(i / cols) * h + 2 + 'px'
    document.body.append(b)
  })
  world.director.stop(0)
  return Promise.resolve()
}
interface PoseOptions {
  turn?: number
  look?: Vec3
  d?: number
  n?: number
}
const poses = (
  list: [string, string, number, number][],
  { turn = 90, look = [0.1, 1.2, 0], d = 3.4, n = 12 }: PoseOptions = {},
) =>
  duo(
    list.map(([w, take, a, b]) => ({
      a: [w, [[0, { take, at: [0, 0, turn] }]]],
      from: a * 2,
      to: b * 2,
      track: false,
      look,
      d,
    })),
    { n },
  )

Object.assign(window, { exchange, fit, duo, pairs, show, view, poses })
