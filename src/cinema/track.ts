// @ts-nocheck
import { N, IX, write } from '../anim/rig.ts'
import { ease as E } from '../anim/clip.ts'
import { RAD } from '../math.ts'

const FEET = ['R', 'L'].map((s) => ({
    x: IX['fx' + s],
    z: IX['fz' + s],
    t: IX['ft' + s],
    y: IX['fy' + s],
    p: IX['fp' + s],
    k: IX['km' + s],
  })),
  FOOT = new Int8Array(N).fill(-1)
FEET.forEach((f, i) => {
  for (const c of ['x', 'z', 't', 'y', 'p']) FOOT[f[c]] = i
})
const CUT = (u) => (u < 1 ? 0 : 1)
const LATE = new Float32Array(N)
for (const [c, k] of Object.entries({
  cy: 0.5,
  cp: 0.5,
  cr: 0.5,
  ny: 0.9,
  np: 0.9,
  nr: 0.9,
  hy: 1.1,
  hp: 1.1,
  hr: 1.1,
}))
  LATE[IX[c]] = k
for (const s of ['R', 'L']) {
  for (const c of ['ar', 'ap', 'ay', 'as']) LATE[IX[c + s]] = 0.8
  for (const c of ['tw', 'hf', 'hd']) LATE[IX[c + s]] = 1.3
  for (let i = 0; i < 16; i++) LATE[IX[`f${i}${s}`]] = 1.5
}

const AIR = Object.entries({ cp: -2.2, wp: 0.5, np: 1.1, y: 0.004, apR: 1.2, apL: 1.2, arR: -0.004, arL: -0.004 }).map(
  ([c, x]) => [IX[c], x],
)

export function place(v, [x = 0, z = 0, h = 0], m) {
  const o = v.slice(),
    c = Math.cos(h * RAD),
    s = Math.sin(h * RAD),
    set = (ix, iz) => {
      const a = v[ix],
        b = v[iz]
      o[ix] = m * x + a * c - b * s
      o[iz] = z + a * s + b * c
    }
  set(IX.x, IX.z)
  for (const f of FEET) {
    set(f.x, f.z)
    o[f.t] = v[f.t] + h
  }
  o[IX.spin] = v[IX.spin] + h
  return o
}

export class Track {
  constructor(poses, keys, { m = 1, loose = 0, jolts = [], base = 'stance', breath = 0 } = {}) {
    let v = poses[base],
      go = [0, 0, 0]
    this.loop = false
    this.loose = loose
    this.breath = breath
    this.keys = keys.map(([f, d, e = 'io']) => {
      if (d.from && !poses[d.from]) throw new Error('no pose ' + d.from)
      v = write((d.from ? poses[d.from] : v).slice(), d)
      if (d.ch) for (const [c, x] of Object.entries(d.ch)) v[IX[c]] = x
      if (d.go) go = d.go.map((x, i) => x ?? go[i])
      while (go.length < 3) go.push(0)
      if (e !== 'flow' && e !== 'cut' && !E[e]) throw new Error('ease ' + e)
      return {
        f,
        v: place(v, go, m),
        e: e === 'flow' ? null : e === 'cut' ? CUT : E[e],
        flow: e === 'flow',
        cut: e === 'cut',
      }
    })
    for (let i = 1; i < this.keys.length; i++)
      if (this.keys[i].f <= this.keys[i - 1].f) throw new Error('keys out of order at ' + this.keys[i].f)
    for (let i = 1; i < this.keys.length; i++)
      this.keys[i].step = this.steps(this.keys[i - 1], this.keys[i], keys[i][2] === 'snap')
    this.cuts = this.keys.filter((k) => k.cut).map((k) => k.f)
    this.end = this.keys.at(-1).f
    this.slope = this.keys.map((k, i, all) => {
      const a = all[i - 1],
        b = all[i + 1]
      if (!a || !b || !k.flow || !b.flow) return null
      const o = new Float32Array(N)
      for (let c = 0; c < N; c++) o[c] = (b.v[c] - a.v[c]) / (b.f - a.f)
      return o
    })
    this.jolts = jolts.map(([f, ch, hz = 5, die = 7]) => ({
      f,
      ch: Object.entries(ch).map(([c, x]) => {
        if (IX[c] === undefined) throw new Error('channel ' + c)
        return [IX[c], x]
      }),
      hz,
      die,
    }))
  }
  steps(a, b, struck) {
    if (b.flow || b.cut || struck) return null
    const way = FEET.map((f) =>
        a.v[f.k] > 0.5 || b.v[f.k] > 0.5 || a.v[f.y] > 0.012 || b.v[f.y] > 0.012
          ? 0
          : Math.hypot(b.v[f.x] - a.v[f.x], b.v[f.z] - a.v[f.z]),
      ),
      on = way.map((d) => d > 0.03)
    if (!on[0] && !on[1]) return null
    const dx = b.v[IX.x] - a.v[IX.x],
      dz = b.v[IX.z] - a.v[IX.z],
      back = FEET.map((f) => a.v[f.x] * dx + a.v[f.z] * dz),
      first = back[0] <= back[1] ? 0 : 1,
      both = on[0] && on[1]
    return FEET.map((f, i) =>
      on[i]
        ? {
            a: both ? (i === first ? 0 : 0.5) : 0.08,
            b: both ? (i === first ? 0.5 : 1) : 0.92,
            up: Math.min(0.1, 0.025 + way[i] * 0.16),
            heel: Math.min(30, 60 * way[i]),
          }
        : null,
    )
  }
  find(t) {
    const k = this.keys
    let i = 1
    while (i < k.length - 1 && k[i].f <= t) i++
    return i
  }
  one(c, t) {
    const k = this.keys
    if (k.length < 2 || t <= k[0].f) return k[0].v[c]
    if (t >= this.end) return k.at(-1).v[c]
    const i = this.find(t),
      a = k[i - 1],
      b = k[i],
      h = b.f - a.f,
      u = (t - a.f) / h
    if (b.flow) {
      const m0 = this.slope[i - 1] ? this.slope[i - 1][c] * h : 0,
        m1 = this.slope[i] ? this.slope[i][c] * h : 0,
        u2 = u * u,
        u3 = u2 * u
      return a.v[c] * (2 * u3 - 3 * u2 + 1) + m0 * (u3 - 2 * u2 + u) + b.v[c] * (3 * u2 - 2 * u3) + m1 * (u3 - u2)
    }
    const n = FOOT[c],
      st = n >= 0 && b.step?.[n]
    if (st) {
      const f = FEET[n],
        w = Math.max(0, Math.min(1, (u - st.a) / (st.b - st.a))),
        e = w * w * (3 - 2 * w),
        arc = Math.sin(Math.PI * w)
      return a.v[c] + (b.v[c] - a.v[c]) * e + (c === f.y ? st.up * arc : c === f.p ? st.heel * arc * (1 - w) : 0)
    }
    return a.v[c] + (b.v[c] - a.v[c]) * b.e(u)
  }
  at(t, out) {
    const L = this.loose
    let since = -1e9
    for (const f of this.cuts) if (f <= t) since = f
    for (let c = 0; c < N; c++) out[c] = this.one(c, L && LATE[c] ? Math.max(since, t - L * LATE[c]) : t)
    for (const j of this.jolts) {
      const u = (t - j.f) / 60
      if (u < 0 || u > 1.4) continue
      const w = (1 - Math.exp(-u * 55)) * Math.exp(-u * j.die) * Math.cos(u * j.hz * 6.2832)
      for (const [c, x] of j.ch) out[c] += x * w
    }
    if (this.breath && t > this.end - 30) {
      const u = t - this.end + 30,
        w = this.breath * Math.min(1, u / 60),
        b = Math.sin(u * 0.042)
      for (const [c, x] of AIR) out[c] += x * w * b
    }
    return out
  }
}

export function walk({
  from,
  to,
  path,
  steps,
  wide = 0.07,
  lift = 0.07,
  toe = 6,
  roll = 26,
  pose = () => ({}),
  first = 'L',
  ends = true,
  mid = false,
}) {
  const keys = [],
    at = (k) => path(Math.max(0, Math.min(1, k))),
    dir = (k) => {
      const a = at(k - 0.02),
        b = at(k + 0.02)
      return Math.atan2(b[1] - a[1], b[0] - a[0])
    }
  const spot = (n, s) => {
    const k = n / steps,
      [x, z] = at(k),
      h = dir(k),
      o = s === 'R' ? wide : -wide
    return { x: x - Math.sin(h) * o, z: z + Math.cos(h) * o, h: h / RAD }
  }
  let h0 = null
  const un = (h) => {
    if (h0 !== null) h -= Math.round((h - h0) / 360) * 360
    h0 = h
    return h
  }
  const T = (to - from) / steps,
    feet = {},
    other = { L: 'R', R: 'L' }
  feet[first] = spot(0, first)
  feet[other[first]] = spot(0, other[first])
  let swing = first
  for (let n = 0; n < steps; n++) {
    const stand = other[swing],
      a = { ...feet[swing] },
      last = n === steps - 1 && ends,
      b = spot(last ? steps : n + 1, swing),
      sf = feet[stand]
    b.h = a.h + ((((b.h - a.h) % 360) + 540) % 360) - 180
    for (const p of n ? [0.18, 0.5, 0.82, 1] : [0, 0.18, 0.5, 0.82, 1]) {
      const k = (mid ? (n ? n - 0.5 + p : p * p * (2 - p) * 0.5) : n + p) / steps,
        [x, z] = at(k),
        h = un(dir(k) / RAD),
        e = p < 0.12 ? 0 : p > 0.9 ? 1 : (p - 0.12) / 0.78,
        w = e * e * (3 - 2 * e),
        up = Math.sin(Math.PI * e)
      const c = Math.cos(h * RAD),
        s = Math.sin(h * RAD),
        own = (q) => {
          const dx = q.x - x,
            dz = q.z - z
          return [dx * c + dz * s, -dx * s + dz * c]
        }
      const sw = own({ x: a.x + (b.x - a.x) * w, z: a.z + (b.z - a.z) * w }),
        st = own(sf),
        heel =
          p < 0.12
            ? roll * 0.8
            : p < 0.5
              ? roll * (1 - (p - 0.12) / 0.55)
              : -10 * Math.min(1, (p - 0.5) / 0.3) * (p > 0.95 ? 0.2 : 1)
      const o = swing === 'R' ? 1 : -1,
        d = { go: [x, z, h], root: [0, -0.03 - 0.022 * Math.cos(p * Math.PI * 2), 0], ...pose(p, swing, k) }
      d['p' + swing] = [sw[0], sw[1], a.h + (b.h - a.h) * w - h + toe * o, lift * up, heel, 6]
      d['p' + stand] = [st[0], st[1], sf.h - h - toe * o, 0, p > 0.62 ? (roll * 0.8 * (p - 0.62)) / 0.38 : 0, 5]
      keys.push([from + (n + p) * T, d, 'lin'])
    }
    feet[swing] = b
    swing = stand
  }
  return keys
}

export function curve(pts, fine = 24) {
  const at = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))],
    list = []
  for (let i = 0; i < pts.length - 1; i++)
    for (let j = 0; j < fine; j++) {
      const u = j / fine,
        [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
      list.push(
        [0, 1].map(
          (n) =>
            0.5 *
            (2 * b[n] +
              (c[n] - a[n]) * u +
              (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * u * u +
              (3 * b[n] - a[n] - 3 * c[n] + d[n]) * u ** 3),
        ),
      )
    }
  list.push(pts.at(-1))
  const len = [0]
  for (let i = 1; i < list.length; i++)
    len.push(len[i - 1] + Math.hypot(list[i][0] - list[i - 1][0], list[i][1] - list[i - 1][1]))
  const full = len.at(-1)
  const f = (k) => {
    const l = Math.max(0, Math.min(1, k)) * full
    let i = 1
    while (i < len.length - 1 && len[i] < l) i++
    const u = (l - len[i - 1]) / (len[i] - len[i - 1] || 1)
    return [0, 1].map((n) => list[i - 1][n] + (list[i][n] - list[i - 1][n]) * u)
  }
  f.long = full
  return f
}
