// @ts-nocheck
import { N, IX, write } from './rig.ts'

const E = {
  lin: (t) => t,
  io: null,
  soft: null,
  out: (t) => 1 - (1 - t) ** 2.4,
  snap: (t) => 1 - (1 - t) ** 4.5,
  in: (t) => t ** 2.1,
  whip: (t) => t ** 3.4,
  back: (t) => {
    const c = 1.9,
      u = t - 1
    return 1 + (c + 1) * u * u * u + c * u * u
  },
  hold: (t) => (t < 1 ? 0 : 1),
}
const arms = (s) => ['ar', 'ap', 'ay', 'as', 'tw'].map((c) => c + s),
  hand = (s) => ['hf', 'hd'].map((c) => c + s),
  kick = (s) => ['km', 'kr', 'kp', 'ky'].map((c) => c + s),
  foot = (s) => ['fx', 'fy', 'fz', 'fp', 'ft', 'ks', 'tb'].map((c) => c + s)
const HIPS = ['x', 'y', 'z', 'yaw', 'pitch', 'roll'],
  WAIST = ['wy', 'wp', 'wr'],
  CHEST = ['cy', 'cp', 'cr'],
  NECK = ['ny', 'np', 'nr'],
  HEAD = ['hy', 'hp', 'hr']
const FLOW = {
  strike: { hips: 1.5, waist: 1.1, chest: 0.7, neck: 0, head: -0.8, arm: 0, free: -1.4, hand: -0.6, leg: 0, foot: 1.2 },
  react: {
    hips: -1.4,
    waist: -1,
    chest: -0.5,
    neck: 0,
    head: 0,
    arm: -2.4,
    free: -2.4,
    hand: -3.4,
    leg: -1,
    foot: -0.6,
  },
  walk: { hips: 0, waist: -1, chest: -2.2, neck: -2.6, head: -1, arm: -3.5, free: -3.5, hand: -6, leg: 0, foot: 0 },
  loop: { hips: 0, waist: -2, chest: -4.5, neck: -6, head: -3, arm: -8, free: -8, hand: -12, leg: 0, foot: 0 },
  air: { hips: 2, waist: 1, chest: 0, neck: 0, head: -2, arm: -5, free: -5, hand: -8, leg: 0, foot: 0 },
  none: {},
}
const spot = (v, s, k) => {
  const r = v[IX[(k ? 'kr' : 'ar') + s]],
    a = (v[IX[(k ? 'kp' : 'ap') + s]] * Math.PI) / 180,
    b = (v[IX[(k ? 'ky' : 'ay') + s]] * Math.PI) / 180
  return [r * Math.cos(a) * Math.cos(b), r * Math.sin(a), r * Math.cos(a) * Math.sin(b), r]
}

export function makePoses(defs) {
  const out = {}
  for (const [name, d] of Object.entries(defs)) out[name] = write(d.from ? out[d.from].slice() : new Float32Array(N), d)
  return out
}

export class Clip {
  constructor(def, poses) {
    this.name = def.name
    this.loop = !!def.loop
    this.def = def
    let v = poses[def.base || 'stance']
    this.keys = def.keys.map(([f, d, ease = 'io']) => {
      if (!(ease in E)) throw new Error('ease ' + ease)
      v = write((d.from ? poses[d.from] : v).slice(), d)
      return { f, v, e: E[ease], ease }
    })
    if (this.keys[0].f > 0) this.keys.unshift({ f: 0, v: poses[def.base || 'stance'], e: null, ease: 'io' })
    this.end = this.keys.at(-1).f
    this.slopes()
    this.parts(
      def.flow ||
        (this.loop
          ? /^walk/.test(def.name)
            ? 'walk'
            : 'loop'
          : /^hit/.test(def.name)
            ? 'react'
            : /^(jump|float)/.test(def.name)
              ? 'air'
              : /^(down|rise|wall)/.test(def.name)
                ? 'none'
                : 'strike'),
    )
  }
  slopes() {
    const k = this.keys,
      n = k.length
    k.forEach((key, i) => {
      const m = (key.m = new Float32Array(N)),
        before = i > 0 ? k[i] : this.loop ? k[n - 1] : null,
        a = i > 0 ? k[i - 1] : this.loop ? k[n - 2] : null,
        here = i > 0 ? key : this.loop ? k[n - 1] : null,
        b = i < n - 1 ? k[i + 1] : this.loop ? k[1] : null,
        from = i < n - 1 ? key : this.loop ? k[0] : null
      if (!a || !b || before.e || b.e) return
      const h0 = here.f - a.f,
        h1 = b.f - from.f
      if (h0 <= 0 || h1 <= 0) return
      for (let c = 0; c < N; c++) {
        const d0 = (here.v[c] - a.v[c]) / h0,
          d1 = (b.v[c] - from.v[c]) / h1
        if (d0 * d1 > 0) {
          const w0 = 2 * h1 + h0,
            w1 = h1 + 2 * h0
          m[c] = (w0 + w1) / (w0 / d0 + w1 / d1)
        }
      }
    })
  }
  parts(kind) {
    const far = { R: 0, L: 0, kR: 0, kL: 0 },
      k = this.keys
    if (kind === 'strike')
      k.forEach((key, i) => {
        if (!i || (key.ease !== 'snap' && key.ease !== 'whip')) return
        for (const id in far) {
          const s = id.at(-1),
            leg = id.length > 1
          if (leg && key.v[IX['km' + s]] < 0.5) continue
          const a = spot(k[i - 1].v, s, leg),
            b = spot(key.v, s, leg)
          if (b[3] > 0.88)
            far[id] = Math.max(far[id], Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * (leg ? 1.6 : 1))
        }
      })
    const top = Math.max(...Object.values(far)),
      hits = (id) => top <= 0 || far[id] > top * 0.7,
      F = FLOW[kind],
      groups = new Map(),
      put = (list, lead = 0) => {
        if (!groups.has(lead)) groups.set(lead, [])
        for (const c of list) groups.get(lead).push(IX[c])
      },
      seen = new Set()
    this.kind = kind
    this.strikes = Object.keys(far).filter((id) => top > 0 && far[id] > top * 0.7)
    put(HIPS, F.hips)
    put(WAIST, F.waist)
    put(CHEST, F.chest)
    put(NECK, F.neck)
    put(HEAD, F.head)
    for (const s of ['R', 'L']) {
      put(arms(s), hits(s) ? F.arm : F.free)
      put(hand(s), F.hand)
      put(kick(s), F.leg)
      put(foot(s), F.foot)
    }
    for (const l of groups.values()) for (const c of l) seen.add(c)
    for (let c = 0; c < N; c++)
      if (!seen.has(c)) {
        if (!groups.has(0)) groups.set(0, [])
        groups.get(0).push(c)
      }
    this.groups = [...groups].map(([lead, list]) => ({ lead, list }))
  }
  at(t, out) {
    for (const g of this.groups)
      this.part(t + g.lead * (t <= 0 && !this.loop ? 0 : Math.min(1, this.loop ? 1 : t / 2)), g.list, out)
    return out
  }
  part(t, list, out) {
    const k = this.keys
    if (this.loop) t = ((t % this.end) + this.end) % this.end
    if (t >= this.end) {
      const v = k.at(-1).v
      for (const c of list) out[c] = v[c]
      return
    }
    let i = 1
    while (i < k.length - 1 && k[i].f <= t) i++
    const a = k[i - 1],
      b = k[i],
      h = b.f - a.f,
      u = h > 0 ? Math.max(0, Math.min(1, (t - a.f) / h)) : 1
    if (b.e) {
      const w = b.e(u)
      for (const c of list) out[c] = a.v[c] + (b.v[c] - a.v[c]) * w
      return
    }
    const s = 1 - u,
      h01 = u * u * (3 - 2 * u),
      h10 = u * s * s * h,
      h11 = -u * u * s * h
    for (const c of list) out[c] = a.v[c] + (b.v[c] - a.v[c]) * h01 + a.m[c] * h10 + b.m[c] * h11
  }
}
export const ease = { ...E, io: (t) => t * t * (3 - 2 * t), soft: (t) => 0.5 - 0.5 * Math.cos(Math.PI * t) }
