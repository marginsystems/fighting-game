// @ts-nocheck
import {
  add,
  sub,
  mad,
  mix3,
  dot,
  cross,
  len,
  unit,
  qaxis,
  clamp,
  lerp,
  qmul,
  qinv,
  nlerp,
  rot,
  smooth,
  RAD,
} from '../../math.ts'
import { curve, wayOf } from './way.ts'
import { MocapRig } from './rig.ts'
import { Feet } from './feet.ts'
import { legs, mirrored, narrow, stiff } from './takes.ts'
import { low } from './low.ts'
import { shapeArms } from './arms.ts'

const HALF = [0, 1, 0, 0]
const TRAIL = [
  ['LeftArm', 'LeftForeArm', 0.62],
  ['RightArm', 'RightForeArm', 0.44],
  ['LeftForeArm', 'LeftHand', 0.34],
  ['RightForeArm', 'RightHand', 0.5],
  ['LeftUpLeg', 'LeftLeg', 0.2],
  ['RightUpLeg', 'RightLeg', 0.3],
  ['LeftLeg', 'LeftFoot', 0.36],
  ['RightLeg', 'RightFoot', 0.22],
  ['Neck', 'Head', 0.16],
]
const PUNCH = {
  jab: 'LR',
  cross2: 'LR',
  right_hook: 'LR',
  hook_body: 'LR',
  uppercut: 'LR',
  a_uppercut: 'LR',
  a_brutal: 'LR',
  combo_quad: 'LR',
  roar: 'LR',
  win_box: 'LR',
}
const SPRINGS = {
  root: [[], 0.3, 0.5],
  turn: [['Hips'], 0.29, 0.36],
  waist: [['Spine'], 0.34, 0.32],
  chest: [['Spine1', 'Spine2'], 0.4, 0.28],
  neck: [['Neck'], 0.46, 0.28],
  head: [['Head'], 0.52, 0.26],
  lead: [['LeftForeArm'], 0.48, 0.52],
  rear: [['RightForeArm'], 0.48, 0.52],
}

const LOOSE = [
  [/^(Left|Right)Hand/, 2, 1.75, 2.3],
  [/ForeArm$/, 2, 1.6, 1.7],
  [/^(Left|Right)Arm$/, 2, 1.4, 1.1, 1.5],
  [/Shoulder$/, 2, 1.25, 0],
  [/^Head$/, 1, 1.55, 1.5],
  [/^Neck$/, 1, 1.4, 0.9, 0.8],
  [/^Spine[12]$/, 0, 1.2, 0.45],
  [/^Spine$/, 0, 1.12, 0.3],
]
const CALM = 0.6
const HEFT = {
  stop: 0.62,
  start: 0.24,
  s: 0.165,
  z: 0.46,
  most: 9,
  on: { Spine: 0.36, Spine1: 0.3, Spine2: 0.24, Neck: -0.22, Head: -0.3 },
}
const DRAG = 0.46,
  SETTLE = 0.56,
  FAR = 0.24

export class Player {
  constructor(bones, takes, score) {
    const n = (this.n = bones.length)
    this.bones = bones
    this.takes = takes
    this.index = new Map(bones.map((b, i) => [b.name, i]))
    this.clips = {}
    this.t = bones.map((b) =>
      b.up < 0
        ? [0, 0, 0]
        : rot(
            qinv(bones[b.up].q),
            [0, 1, 2].map((k) => b.p[k] - bones[b.up].p[k]),
          ),
    )
    this.home = bones.map((b) => qinv(b.q))
    this.rest = bones.map((b) => b.q)
    this.tall = bones[0].p[1]
    this.pair = bones.map((b) => {
      const m = b.name.startsWith('Left')
        ? 'Right' + b.name.slice(4)
        : b.name.startsWith('Right')
          ? 'Left' + b.name.slice(5)
          : b.name
      return this.index.get(m) ?? this.index.get(b.name)
    })
    this.q = new Float32Array(n * 4)
    this.raw = new Float32Array(n * 4)
    this.next = new Float32Array(n * 4)
    this.off = new Float32Array(n * 3)
    this.vel = new Float32Array(n * 3)
    this.spin = new Float32Array(n * 3)
    this.hip = [0, 1, 0]
    this.rawHip = [0, 0, 0]
    this.nextHip = [0, 0, 0]
    this.hipOff = [0, 0, 0]
    this.hipVel = [0, 0, 0]
    this.hipSpin = [0, 0, 0]
    this.P = bones.map((b) => b.p.slice())
    this.R = bones.map((b) => b.q.slice())
    this.D = bones.map(() => [0, 0, 0, 1])
    this.key = null
    this.age = 1
    this.blend = 1
    this.look = 0
    this.low = { to: 0, now: 0, rate: 0.11, bone: -1, sink: 0, tilt: 0 }
    this.lane = 0
    this.push = {}
    this.fast = {}
    for (const k in SPRINGS) {
      this.push[k] = [0, 0, 0]
      this.fast[k] = [0, 0, 0]
    }
    this.extra = new Map()
    for (const [k, [list]] of Object.entries(SPRINGS))
      for (const b of list) if (this.index.has(b)) this.extra.set(this.index.get(b), [k, 1 / list.length])
    this.trail = new Map(
      TRAIL.map(([a, b, k]) => [this.index.get(a), [this.index.get(b), k]]).filter(
        ([a, [b]]) => a !== undefined && b !== undefined,
      ),
    )
    this.wind = [0, 0]
    this.lean = 0
    this.heft = { a: 0, v: 0, was: null }
    this.carry = new Map(
      Object.entries(HEFT.on)
        .map(([name, k]) => [this.index.get(name), k])
        .filter(([b]) => b !== undefined),
    )
    this.tempo = bones.map((b) => {
      const x = LOOSE.find(([r]) => r.test(b.name))
      return x
        ? {
            group: x[1] === 2 && b.name.startsWith('Right') ? 3 : x[1],
            melt: x[2],
            late: /Hand./.test(b.name) ? 0 : x[3],
            body: x[4] || 0,
          }
        : null
    })
    this.late = bones.map((_, i) => i).filter((i) => this.tempo[i]?.late)
    this.loose = [0, 0, 0, 0]
    this.own = [0, 0, 0, 0]
    this.drag = new Float32Array(n * 3)
    this.dragV = new Float32Array(n * 3)
    this.top = this.index.get('Spine2') ?? -1
    this.was = [0, 0, 0, 1]
    this.sway = [0, 0, 0]
    this.step = 0
    this.feet = new Feet(this)
    this.sole = [0, 0, 0, 0]
    this.soleOff = [0, 0, 0, 0]
    this.footing = 0
    this.score = score
    this.tracks = {}
    this.eyes = [this.index.get('Head'), this.index.get('Neck')]
    this.fingers = ['Left', 'Right'].map((s) =>
      bones
        .map((b, i) => (new RegExp(`^${s}Hand(Thumb|Index|Middle|Ring|Pinky)[123]$`).test(b.name) ? i : -1))
        .filter((i) => i >= 0),
    )
    this.fist = [0, 0]
    for (const [name, d] of Object.entries(score))
      (Array.isArray(d) ? d.map((x, i) => [`${name}:${i}`, x]) : [[name, d]]).forEach(([id, x]) => {
        this.clips[id] = this.prepare(id, x, this.take(x.take))
      })
  }
  take(name) {
    if (name.endsWith('~')) return ((this.turned ||= {})[name] ||= mirrored(this, this.take(name.slice(0, -1))))
    const t = this.takes[name]
    if (t) return ((this.shaped ||= Object.create(null))[name] ||= shapeArms(this, t))
    const told = (this.told ||= new Set())
    if (!told.has(name)) {
      told.add(name)
      console.warn('this pack has no take', name)
    }
    const [idle] = [this.score.idle].flat(),
      stance = this.takes[idle?.take] || Object.values(this.takes)[0]
    if (!stance) throw new Error('a pack without a single take')
    return stance
  }
  prepare(name, d, take) {
    if (d.narrow) take = narrow(take, d.narrow)
    if (d.low) take = low(this, take, d.low)
    if (d.stiff) take = stiff(this, take, d.stiff)
    const keys = d.keys || [
      [0, 0],
      [(take.n - 1) * 2, take.n - 1],
    ]
    if (d.legs) {
      const map = curve(keys),
        pic = curve(d.legs.keys),
        on = curve(d.legs.on || [[0, 1]]),
        step = (i) => {
          let a = 0,
            b = keys.at(-1)[0]
          for (let k = 0; k < 16; k++) {
            const m = (a + b) / 2
            if (map(m) < i) a = m
            else b = m
          }
          return a
        }
      take = legs(
        this,
        take,
        this.take(d.legs.take),
        (i) => pic(step(i)),
        (i) => on(step(i)),
      )
    }
    const c = {
      name,
      strikes: [],
      ...d,
      take,
      map: curve(keys),
      end: keys.at(-1)[0],
      rise: d.rise && curve(d.rise),
      turn: d.turn && curve(d.turn),
      tip: d.tip && curve(d.tip),
    }
    c.way = wayOf(take, c)
    if (d.strikes && keys.length > 3 && !d.how && d.go !== true) {
      const [t0, p0] = keys.at(-2),
        [t1, p1] = keys.at(-1),
        to = Math.min(p1, p0 + CALM * (t1 - t0))
      if (to < p1 - 0.5) {
        c.calm = curve([...keys.slice(0, -1), [t1, to]])
        c.rest = p1 - to
      }
    }
    return c
  }

  get rig() {
    return (this.view ||= new MocapRig(this))
  }
  get closed() {
    if (this.grip) return this.grip
    const { n, fingers, bones, rest } = this,
      q = new Float32Array(n * 4),
      hip = [0, 0, 0],
      best = [0, 0]
    this.grip = new Map()
    if (!fingers[0].length) return this.grip
    const home = bones.map((b, i) => (b.up < 0 ? rest[i] : qmul(qinv(rest[b.up]), rest[i])))
    for (const name of [...Object.keys(PUNCH), 'idle_box', 'idle_mma']) {
      const take = this.takes[name]
      if (!take) continue
      for (let f = 0; f < take.n; f += 4) {
        this.sample(take, f, q, hip, false)
        fingers.forEach((list, s) => {
          let sum = 0
          for (const i of list)
            if (!bones[i].name.includes('Thumb')) {
              const h = home[i],
                k = i * 4
              sum +=
                2 * Math.acos(Math.min(1, Math.abs(h[0] * q[k] + h[1] * q[k + 1] + h[2] * q[k + 2] + h[3] * q[k + 3])))
            }
          if (sum > best[s]) {
            best[s] = sum
            for (const i of list) this.grip.set(i, [q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]])
          }
        })
      }
    }
    let way = null
    for (const list of fingers)
      for (const i of list) {
        const g = this.grip.get(i)
        if (!g) continue
        const thumb = bones[i].name.includes('Thumb'),
          k = +bones[i].name.at(-1),
          d = qmul(g, qinv(home[i])),
          s = d[3] < 0 ? -1 : 1,
          l = Math.hypot(d[0], d[1], d[2]),
          a = (2 * Math.atan2(l, Math.abs(d[3]))) / RAD,
          to = thumb ? (k === 3 ? 58 : 0) : [0, 82, 106, 76][k]
        let u = l > 0.02 ? [(d[0] * s) / l, (d[1] * s) / l, (d[2] * s) / l] : null
        if (thumb && k === 3 && a < 40) u = way
        way = u
        if (u && a < to) {
          const h = (to * RAD) / 2,
            r = Math.sin(h)
          this.grip.set(i, qmul([u[0] * r, u[1] * r, u[2] * r, Math.cos(h)], home[i]))
        }
      }
    for (const s of ['LeftHand', 'RightHand']) {
      const H = this.index.get(s),
        at = (name) => {
          const chain = []
          for (let i = this.index.get(s + name); i !== H; i = bones[i].up) chain.unshift(i)
          let p = [0, 0, 0],
            r = [0, 0, 0, 1]
          for (const b of chain) {
            p = add(p, rot(r, this.t[b]))
            r = qmul(r, this.grip.get(b) || home[b])
          }
          return p
        }
      if (!['Thumb1', 'Thumb4', 'Index1', 'Middle2', 'Middle3'].every((x) => this.index.has(s + x))) continue
      const root = this.index.get(s + 'Thumb1'),
        a = at('Thumb1'),
        m = mix3(at('Middle2'), at('Middle3'), 0.5),
        goal = mad(m, unit(sub(m, mix3([0, 0, 0], at('Index1'), 0.55))), 0.02)
      const x = unit(sub(at('Thumb4'), a)),
        y = unit(sub(goal, a)),
        c = cross(x, y),
        l = len(c),
        w = Math.min(0.95, Math.atan2(l, dot(x, y)))
      if (l > 0.01 && this.grip.has(root)) this.grip.set(root, qmul(qaxis(...unit(c), w), this.grip.get(root)))
    }
    return this.grip
  }
  cut() {
    this.key = null
    this.heft.a = this.heft.v = 0
    this.heft.was = null
    this.lean = 0
    this.wind.fill(0)
    this.fist.fill(0)
    this.low.to = this.low.now = 0
    this.off.fill(0)
    this.vel.fill(0)
    this.hipOff.fill(0)
    this.hipVel.fill(0)
    this.spin.fill(0)
    this.hipSpin.fill(0)
    this.drag.fill(0)
    this.dragV.fill(0)
    this.loose.fill(0)
    this.look = 0
    for (const k in SPRINGS) {
      this.push[k].fill(0)
      this.fast[k].fill(0)
    }
  }
  kick(parts) {
    for (const [k, list] of Object.entries(parts)) {
      const s = SPRINGS[k]
      if (s)
        list.forEach((a, i) => {
          if (a) this.fast[k][i] += a * s[1] * Math.exp(s[2] * 1.3)
        })
    }
  }
  brace(power, parry) {
    this.kick(
      parry
        ? { lead: [14, 8, 18], rear: [-4, -4, -5] }
        : { lead: [0, -9 * power, 3 * power], rear: [0, -7 * power, -3 * power] },
    )
  }
  slow(b, tuck) {
    if (tuck) {
      const name = this.bones[b].name
      if (name === 'LeftUpLeg') return 4
      if (name === 'LeftLeg' || name === 'LeftFoot') return 2
    }
    const t = this.tempo[b]
    return t ? 1 + (t.melt - 1) * this.own[t.group] : 1
  }
  trails(free, df) {
    const { loose, late, tempo, spin, drag, dragV } = this
    for (let g = 0; g < 4; g++) {
      const to = free ? free[g] : 0
      loose[g] += (to - loose[g]) * (1 - Math.exp(-(to < loose[g] ? 0.9 : 0.22) * df))
    }
    for (const b of late) {
      const { group, late: steps, body } = tempo[b],
        j = b * 3
      let x = -steps * loose[group] * spin[j],
        y = -steps * loose[group] * spin[j + 1],
        z = -steps * loose[group] * spin[j + 2]
      if (body && this.top >= 0) {
        const v = rot(qinv(this.R[this.bones[b].up]), this.sway),
          k = -body * loose[group]
        x += v[0] * k
        y += v[1] * k
        z += v[2] * k
      }
      const m = Math.hypot(x, y, z),
        k = m > 1e-5 ? (FAR * Math.tanh(m / FAR)) / m : 1,
        to = [x * k, y * k, z * k]
      for (let left = df; left > 1e-4; left -= 0.5) {
        const h = Math.min(0.5, left)
        for (let i = 0; i < 3; i++) {
          dragV[j + i] += (DRAG * DRAG * (to[i] - drag[j + i]) - 2 * SETTLE * DRAG * dragV[j + i]) * h
          drag[j + i] += dragV[j + i] * h
        }
      }
    }
  }
  weigh(speed, free, df) {
    const h = this.heft
    if (!free || speed === null) {
      h.was = null
      speed = null
    }
    const dv = speed === null || h.was === null ? 0 : speed - h.was
    h.was = speed
    if (dv) {
      const on = free[0],
        same = Math.abs(speed) < Math.abs(speed - dv)
      h.v -= dv * (same ? HEFT.stop : HEFT.start) * on
    }
    for (let left = df; left > 1e-4; left -= 0.5) {
      const u = Math.min(0.5, left)
      h.v += (-HEFT.s * HEFT.s * h.a - 2 * HEFT.z * HEFT.s * h.v) * u
      h.a += h.v * u
    }
  }
  swing(df) {
    for (let left = df; left > 1e-4; left -= 0.5) {
      const h = Math.min(0.5, left)
      for (const k in SPRINGS) {
        const [, s, z] = SPRINGS[k],
          a = this.push[k],
          v = this.fast[k]
        for (let i = 0; i < 3; i++) {
          v[i] += (-s * s * a[i] - 2 * z * s * v[i]) * h
          a[i] += v[i] * h
        }
      }
    }
  }

  sample(take, f, q, hip, loop) {
    const N = take.n,
      B = this.n,
      Q = take.q,
      P = take.p,
      last = N - 1
    let i, a, b, c, d
    if (loop) {
      f = ((f % last) + last) % last
      i = Math.floor(f)
      a = (i - 1 + last) % last
      b = i
      c = (i + 1) % last
      d = (i + 2) % last
    } else {
      f = clamp(f, 0, last)
      i = Math.min(last - 1, Math.floor(f))
      a = Math.max(0, i - 1)
      b = i
      c = i + 1
      d = Math.min(last, i + 2)
    }
    const ga = loop && i < 1 ? -1 : 0,
      gc = loop && i + 1 >= last ? 1 : 0,
      gd = loop && i + 2 >= last ? 1 : 0,
      u = f - i,
      u2 = u * u,
      u3 = u2 * u,
      wa = -0.5 * u3 + u2 - 0.5 * u,
      wb = 1.5 * u3 - 2.5 * u2 + 1,
      wc = -1.5 * u3 + 2 * u2 + 0.5 * u,
      wd = 0.5 * u3 - 0.5 * u2
    a *= B * 4
    b *= B * 4
    c *= B * 4
    d *= B * 4
    for (let k = 0; k < B * 4; k += 4) {
      const s = (x) =>
          Q[b + k] * Q[x + k] +
            Q[b + k + 1] * Q[x + k + 1] +
            Q[b + k + 2] * Q[x + k + 2] +
            Q[b + k + 3] * Q[x + k + 3] <
          0
            ? -1
            : 1,
        sa = wa * s(a),
        sc = wc * s(c),
        sd = wd * s(d)
      const x = Q[a + k] * sa + Q[b + k] * wb + Q[c + k] * sc + Q[d + k] * sd,
        y = Q[a + k + 1] * sa + Q[b + k + 1] * wb + Q[c + k + 1] * sc + Q[d + k + 1] * sd,
        z = Q[a + k + 2] * sa + Q[b + k + 2] * wb + Q[c + k + 2] * sc + Q[d + k + 2] * sd,
        w = Q[a + k + 3] * sa + Q[b + k + 3] * wb + Q[c + k + 3] * sc + Q[d + k + 3] * sd,
        l = 1 / Math.hypot(x, y, z, w)
      q[k] = x * l
      q[k + 1] = y * l
      q[k + 2] = z * l
      q[k + 3] = w * l
    }
    a = (a / B / 4) * 3
    b = (b / B / 4) * 3
    c = (c / B / 4) * 3
    d = (d / B / 4) * 3
    for (let k = 0; k < 3; k++) {
      const L = k === 1 ? 0 : P[last * 3 + k] - P[k]
      hip[k] = (P[a + k] + ga * L) * wa + P[b + k] * wb + (P[c + k] + gc * L) * wc + (P[d + k] + gd * L) * wd
    }
  }
  picture(c, t) {
    return c.loop
      ? t * (c.rate ?? 0.5)
      : c.swing
        ? lerp(c.swing[0], c.swing[1], 0.5 - 0.5 * Math.cos((t * 6.2832) / c.swing[2]))
        : (c.calm || c.map)(clamp(t, 0, c.end))
  }
  read(c, f, q, hip) {
    this.sample(c.take, f, q, hip, c.loop)
    const w = c.way.at(f)
    hip[0] -= w[0]
    hip[2] -= w[1]
    if (c.turn) this.stand(q, hip, [0, 0, c.turn(f), 0, 0])
  }

  stoop(deep, strikes = null, n = 9) {
    const s = this.low
    s.to = deep
    s.rate = deep ? 3.2 / Math.max(3, n) : 0.11
    if (strikes)
      s.bone =
        this.index.get(
          strikes.includes('RightFoot') || strikes.includes('RightLeg')
            ? 'RightUpLeg'
            : strikes.includes('LeftFoot') || strikes.includes('LeftLeg')
              ? 'LeftUpLeg'
              : 'Spine',
        ) ?? -1
  }

  stand(q, hip, [x, z, h, ox, oz]) {
    const c = Math.cos(h * RAD),
      s = Math.sin(h * RAD),
      a = hip[0] - ox,
      b = hip[2] - oz
    hip[0] = x + a * c - b * s
    hip[2] = z + a * s + b * c
    if (!h) return
    const o = [0, 0, 0, 1]
    mulTo([0, Math.sin((-h * RAD) / 2), 0, Math.cos((h * RAD) / 2)], q, o)
    q[0] = o[0]
    q[1] = o[1]
    q[2] = o[2]
    q[3] = o[3]
  }

  play({
    name,
    t,
    pic,
    key,
    blend = 5,
    df = 1,
    contact = false,
    atStrike = false,
    tuck = false,
    y = 0,
    how = 'floor',
    look = 0,
    wind = null,
    free = null,
    fell = 0,
  }) {
    const g = this.tracks[name]?.at(t),
      c = g ? g.clip : this.clips[name] || this.clips.idle,
      n = this.n,
      { q, raw, next, off, vel, spin } = this,
      f = g ? g.pic : (pic ?? this.picture(c, t)),
      f2 = g ? g.pic2 : pic === undefined ? this.picture(c, t + 0.5) : pic + 0.25
    if (g) {
      if (key + g.key !== this.key && this.key?.startsWith?.(key)) blend = g.melt
      key += g.key
      how = g.how
      y = g.y
    }
    this.clip = c
    this.pic = f
    this.tilt = c.tip ? c.tip(clamp(t, 0, c.end)) : c.tilt || 0
    if (key !== this.key) this.lean -= 360 * Math.round(this.lean / 360)
    this.read(c, f, raw, this.rawHip)
    if (g) this.stand(raw, this.rawHip, g.go)
    else this.rawHip[2] += this.lane
    if (how === 'air')
      this.rawHip[1] = this.tall * 0.985 + y + (c.lift || 0) + (c.rise ? c.rise(clamp(t, 0, c.end)) : 0)
    this.how = how
    this.y = y
    {
      const falls = !g && c.fall && how === 'low'
      if (falls && key !== this.key) this.off0 = this.key === null ? this.tall : this.P[0][1] - y
      this.falls = falls ? { from: this.off0, to: this.lies(c), u: fell } : null
    }
    const sole = this.feet.ok ? this.feet.read(c, f, [0, 0, 0, 0]) : [0, 0, 0, 0],
      firm = how === 'air' || y > 0.02 ? 0 : 1
    if (key !== this.key) {
      const melt = this.key !== null && blend > 0
      for (let i = 0; i < 4; i++) this.soleOff[i] = melt ? this.sole[i] - sole[i] : 0
      if (!melt) this.footing = firm
    }
    if (key !== this.key) {
      if (this.key !== null && blend > 0) {
        this.read(c, f2, next, this.nextHip)
        if (g) this.stand(next, this.nextHip, g.go)
        else this.nextHip[2] += this.lane
        if (how === 'air') this.nextHip[1] = this.rawHip[1]
        for (let i = 0; i < 4; i++) this.own[i] = free && !g ? Math.min(1, free[i] * 2) : 0
        for (let b = 0; b < n; b++) {
          const k = b * 4,
            j = b * 3
          log(q, raw, k, off, j)
          log(next, raw, k, vel, j)
          let m = 0
          for (let i = 0; i < 3; i++) {
            vel[j + i] = spin[j + i] - vel[j + i] * 2
            m += vel[j + i] * vel[j + i]
          }
          m = Math.sqrt(m) * blend * this.slow(b, tuck) * 0.148
          if (m > 0.5) for (let i = 0; i < 3; i++) vel[j + i] *= 0.5 / m
        }
        for (let i = 0; i < 3; i++) {
          this.hipOff[i] = this.hip[i] - this.rawHip[i]
          this.hipVel[i] = clamp(this.hipSpin[i] - (this.nextHip[i] - this.rawHip[i]) * 2, -0.05, 0.05)
        }
        this.age = contact ? df : 0
        this.blend = blend
      } else {
        off.fill(0)
        vel.fill(0)
        this.hipOff.fill(0)
        this.hipVel.fill(0)
        this.age = 1
        this.blend = 1
        this.feet.drop()
      }
      this.key = key
    } else this.age += df
    if (atStrike) this.age = Math.max(this.age, this.blend)
    const u = Math.min(1, this.age / this.blend),
      h0 = (2 * u - 3) * u * u + 1,
      h1 = ((u - 2) * u + 1) * u * this.blend,
      old = (this.old ||= new Float32Array(n * 4))
    old.set(q)
    for (let b = 0; b < n; b++) {
      const k = b * 4,
        j = b * 3,
        z = this.slow(b, tuck)
      let a0 = h0,
        a1 = h1
      if (z !== 1) {
        const w = Math.min(1, this.age / (this.blend * z))
        a0 = (2 * w - 3) * w * w + 1
        a1 = ((w - 2) * w + 1) * w * this.blend * z
      }
      exp(off[j] * a0 + vel[j] * a1, off[j + 1] * a0 + vel[j + 1] * a1, off[j + 2] * a0 + vel[j + 2] * a1, raw, q, k)
    }
    const was = this.hip.slice()
    for (let i = 0; i < 3; i++) this.hip[i] = this.rawHip[i] + this.hipOff[i] * h0 + this.hipVel[i] * h1
    if (df > 0.01) {
      for (let b = 0; b < n; b++) {
        log(q, old, b * 4, spin, b * 3)
        for (let i = 0; i < 3; i++) spin[b * 3 + i] /= df
      }
      for (let i = 0; i < 3; i++) this.hipSpin[i] = (this.hip[i] - was[i]) / df
      this.trails(g ? null : free, df)
      this.weigh(wind && y < 0.02 ? wind[0] : null, g ? null : free, df)
      this.step = df
    }
    for (let i = 0; i < 4; i++) this.sole[i] = sole[i] + this.soleOff[i] * h0
    this.footing += (firm - this.footing) * (1 - Math.exp(-(firm ? 0.5 : 0.3) * df))
    this.look += (look - this.look) * (1 - Math.exp(-0.16 * df))
    this.lean += (this.tilt - this.lean) * (1 - Math.exp(-(c.roll ?? 0.4) * df))
    {
      const [vx, vy] = c.drag && wind ? wind : [0, 0],
        v = Math.hypot(vx, vy),
        k = v > 0.01 ? (-c.drag * Math.min(1, v / 5)) / v : 0,
        m = 1 - Math.exp(-0.16 * df)
      this.wind[0] += (vx * k - this.wind[0]) * m
      this.wind[1] += (vy * k - this.wind[1]) * m
    }
    {
      const hands = c.fist ?? (PUNCH[g ? g.take : ''] || '')
      for (let i = 0; i < 2; i++)
        this.fist[i] +=
          ((hands.includes('LR'[i]) || (c.fist === undefined && c.strikes.includes(i ? 'RightHand' : 'LeftHand'))
            ? 1
            : 0) -
            this.fist[i]) *
          (1 - Math.exp(-0.55 * df))
    }
    this.swing(df)
    {
      const s = this.low
      s.now += (s.to - s.now) * (1 - Math.exp(-s.rate * df))
      s.sink = Math.min(s.now * 0.6, 0.24)
      s.tilt = Math.asin(clamp((s.now - s.sink) / 0.75, 0, 0.45))
    }
    this.solve()
    if (g?.planted) this.feet.hold(this.sole, this.footing, df)
    else this.feet.drop()
    return this
  }

  show([a, b, w]) {
    const { P, D, n } = this
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) P[i][k] = a.P[i * 3 + k] + (b.P[i * 3 + k] - a.P[i * 3 + k]) * w
      const j = i * 4,
        s = a.D[j] * b.D[j] + a.D[j + 1] * b.D[j + 1] + a.D[j + 2] * b.D[j + 2] + a.D[j + 3] * b.D[j + 3] < 0 ? -w : w
      let l = 0
      for (let k = 0; k < 4; k++) {
        D[i][k] = a.D[j + k] * (1 - w) + b.D[j + k] * s
        l += D[i][k] ** 2
      }
      l = 1 / Math.sqrt(l)
      for (let k = 0; k < 4; k++) D[i][k] *= l
    }
  }

  solve() {
    const { n, q, P, R, D, bones, t, home, extra, push, wind, fist } = this,
      w = push.root,
      blows = Math.abs(wind[0]) + Math.abs(wind[1]) > 0.01,
      shut = fist[0] > 0.01 || fist[1] > 0.01 ? this.closed : null
    for (let b = 0; b < n; b++) {
      const up = bones[b].up,
        k = b * 4,
        o = R[b]
      let l = [q[k], q[k + 1], q[k + 2], q[k + 3]]
      if (this.tempo[b]?.late) {
        const j = b * 3
        exp(this.drag[j], this.drag[j + 1], this.drag[j + 2], l, l, 0)
      }
      const g = shut?.get(b)
      if (g) l = nlerp(l, g, fist[bones[b].name[0] === 'R' ? 1 : 0])
      if (up < 0) {
        P[b][0] = this.hip[0] + w[0]
        P[b][1] = this.hip[1] + w[1]
        P[b][2] = this.hip[2]
        if (this.lean) {
          const h = (-this.lean * RAD) / 2
          mulTo([0, 0, Math.sin(h), Math.cos(h)], l, o)
        } else {
          o[0] = l[0]
          o[1] = l[1]
          o[2] = l[2]
          o[3] = l[3]
        }
      } else {
        mulTo(R[up], l, o)
        const v = rot(R[up], t[b])
        P[b][0] = P[up][0] + v[0]
        P[b][1] = P[up][1] + v[1]
        P[b][2] = P[up][2] + v[2]
      }
      if (b === this.low.bone && this.low.tilt > 1e-4) {
        const h = -this.low.tilt / 2,
          r = qmul([0, 0, Math.sin(h), Math.cos(h)], o)
        o[0] = r[0]
        o[1] = r[1]
        o[2] = r[2]
        o[3] = r[3]
      }
      const l2 = blows && this.trail.get(b)
      if (l2) {
        const d = rot(o, t[l2[0]]),
          h = (l2[1] * (d[0] * wind[1] - d[1] * wind[0])) / (Math.hypot(...d) || 1) / 2,
          r = qmul([0, 0, Math.sin(h), Math.cos(h)], o)
        o[0] = r[0]
        o[1] = r[1]
        o[2] = r[2]
        o[3] = r[3]
      }
      const e = extra.get(b)
      if (e) {
        const a = push[e[0]],
          s = e[1] * RAD,
          eye = b === this.eyes[0] ? 0.5 : b === this.eyes[1] ? 0.3 : 0,
          x = a[2] * s,
          y = a[0] * s,
          z = -a[1] * s + this.look * eye * RAD,
          m = Math.hypot(x, y, z)
        if (m > 1e-5) {
          const h = Math.sin(m / 2) / m,
            r = qmul([x * h, y * h, z * h, Math.cos(m / 2)], o)
          o[0] = r[0]
          o[1] = r[1]
          o[2] = r[2]
          o[3] = r[3]
        }
      }
      const c = this.carry.get(b)
      if (c && Math.abs(this.heft.a) > 0.01) {
        const h = (-HEFT.most * Math.tanh(this.heft.a / HEFT.most) * c * RAD) / 2,
          r = qmul([0, 0, Math.sin(h), Math.cos(h)], o)
        o[0] = r[0]
        o[1] = r[1]
        o[2] = r[2]
        o[3] = r[3]
      }
      mulTo(o, home[b], D[b])
    }
    if (this.step && this.top >= 0) {
      const now = R[this.top],
        d = [0, 0, 0]
      log(now, this.was, 0, d, 0)
      const fast = Math.hypot(...d) / this.step
      for (let i = 0; i < 3; i++) this.sway[i] = fast < 0.6 ? d[i] / this.step : 0
      for (let i = 0; i < 4; i++) this.was[i] = now[i]
      this.step = 0
    }
    let low = Infinity
    for (const [b, r] of (this.soles ||= this.points())) low = Math.min(low, P[b][1] - r)
    if (this.feet.ok) {
      const give = this.how === 'low' ? 0 : 0.06 * this.footing * smooth(0.3, 0.44, P[0][1] / this.tall)
      for (const l of this.feet.legs) low = Math.min(low, this.feet.sole(l) + give)
    }
    const lift = this.falls
      ? Math.max(
          lerp(
            this.y + lerp(this.falls.from, this.falls.to, this.falls.u) - P[0][1],
            this.y - low,
            smooth(0.55, 1, this.falls.u),
          ),
          -low,
        )
      : this.how === 'low'
        ? this.y - low
        : this.how === 'air'
          ? 0
          : Math.max(0, -0.012 - low)
    if (lift) {
      for (let b = 0; b < n; b++) P[b][1] += lift
    }
    this.lifted = lift
    this.feet.plant(this.sole, this.footing)
  }
  lies(c) {
    const known = (this.lying ||= new Map()).get(c)
    if (known !== undefined) return known
    const { n, bones, rest, t } = this,
      q = new Float32Array(n * 4),
      P = [],
      R = [],
      turn = (-(c.tip ? c.tip(c.end) : c.tilt || 0) * RAD) / 2
    this.read(c, this.picture(c, c.end), q, [0, 0, 0])
    for (let b = 0; b < n; b++) {
      const up = bones[b].up,
        k = b * 4,
        l = [q[k], q[k + 1], q[k + 2], q[k + 3]]
      if (up < 0) {
        P[b] = [0, 0, 0]
        R[b] = qmul([0, 0, Math.sin(turn), Math.cos(turn)], l)
      } else {
        R[b] = qmul(R[up], l)
        P[b] = add(P[up], rot(R[up], t[b]))
      }
    }
    let low = 0
    for (const [b, r] of (this.soles ||= this.points())) low = Math.min(low, P[b][1] - r)
    if (this.feet.ok)
      for (const l of this.feet.legs)
        for (const [b, o] of l.soles) low = Math.min(low, P[b][1] + rot(qmul(R[b], qinv(rest[b])), o)[1])
    this.lying.set(c, -low)
    return -low
  }
  points() {
    const r = {
        Hips: 0.13,
        Spine2: 0.13,
        Head: 0.06,
        HeadTop_End: 0.03,
        ...(this.feet.ok ? {} : { Toe_End: 0.02, ToeBase: 0.025, Foot: 0.09 }),
        Hand: 0.03,
        HandMiddle3: 0.02,
        ForeArm: 0.045,
        Leg: 0.055,
        Arm: 0.07,
      },
      out = []
    for (const [n, x] of Object.entries(r))
      for (const s of ['', 'Left', 'Right']) {
        const i = this.index.get(s + n)
        if (i !== undefined) out.push([i, x])
      }
    return out
  }

  flip() {
    const { n, bones, rest } = this,
      D = [],
      W = []
    turned(this, [], D)
    for (let b = 0; b < n; b++) W[b] = qmul(D[b], rest[b])
    for (let b = 0; b < n; b++) {
      const up = bones[b].up,
        l = up < 0 ? W[b] : qmul(qinv(W[up]), W[b])
      this.q.set(l, b * 4)
    }
    this.hip[0] *= -1
    this.sole = [1, 0, 3, 2].map((i) => this.sole[i])
    this.spin.fill(0)
    this.hipSpin.fill(0)
    this.drag.fill(0)
    this.dragV.fill(0)
    this.heft.a = this.heft.v = 0
    this.heft.was = null
    for (const k in SPRINGS) {
      this.push[k].fill(0)
      this.fast[k].fill(0)
    }
    this.key = 'flip'
  }
}

export function turned({ n, P: from, D: turns, pair }, P, D) {
  for (let b = 0; b < n; b++) {
    const p = from[pair[b]],
      d = turns[pair[b]]
    P[b] = [-p[0], p[1], p[2]]
    D[b] = qmul([d[0], -d[1], -d[2], d[3]], HALF)
  }
}

function mulTo(a, b, o) {
  const x = a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    y = a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    z = a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    w = a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]
  o[0] = x
  o[1] = y
  o[2] = z
  o[3] = w
}
function log(A, B, k, o, j) {
  const ax = A[k],
    ay = A[k + 1],
    az = A[k + 2],
    aw = A[k + 3],
    bx = -B[k],
    by = -B[k + 1],
    bz = -B[k + 2],
    bw = B[k + 3]
  let x = aw * bx + ax * bw + ay * bz - az * by,
    y = aw * by - ax * bz + ay * bw + az * bx,
    z = aw * bz + ax * by - ay * bx + az * bw,
    w = aw * bw - ax * bx - ay * by - az * bz
  if (w < 0) {
    x = -x
    y = -y
    z = -z
    w = -w
  }
  const s = Math.hypot(x, y, z),
    m = s < 1e-6 ? 2 : (2 * Math.atan2(s, w)) / s
  o[j] = x * m
  o[j + 1] = y * m
  o[j + 2] = z * m
}
function exp(x, y, z, B, o, k) {
  const a = Math.hypot(x, y, z),
    s = a < 1e-6 ? 0.5 : Math.sin(a / 2) / a,
    w = Math.cos(a / 2)
  x *= s
  y *= s
  z *= s
  const bx = B[k],
    by = B[k + 1],
    bz = B[k + 2],
    bw = B[k + 3]
  const X = w * bx + x * bw + y * bz - z * by,
    Y = w * by - x * bz + y * bw + z * bx,
    Z = w * bz + x * by - y * bx + z * bw,
    W = w * bw - x * bx - y * by - z * bz,
    l = 1 / Math.hypot(X, Y, Z, W)
  o[k] = X * l
  o[k + 1] = Y * l
  o[k + 2] = Z * l
  o[k + 3] = W * l
}
