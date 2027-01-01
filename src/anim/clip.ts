import type { ClipDef, ClipLibrary, Ease, Flow } from './pose.ts'
import { clamp, ease as easeInOut, lerp } from '../math.ts'
import { N, IX, SIDES, write } from './rig.ts'

const E = {
  lin: (t: number) => t,
  io: null,
  soft: null,
  out: (t: number) => 1 - (1 - t) ** 2.4,
  snap: (t: number) => 1 - (1 - t) ** 4.5,
  in: (t: number) => t ** 2.1,
  whip: (t: number) => t ** 3.4,
  back: (t: number) => {
    const c = 1.9,
      u = t - 1
    return 1 + (c + 1) * u * u * u + c * u * u
  },
  hold: (t: number) => (t < 1 ? 0 : 1),
}
const arms = (s: string) => ['ar', 'ap', 'ay', 'as', 'tw'].map((c) => c + s),
  hand = (s: string) => ['hf', 'hd'].map((c) => c + s),
  kick = (s: string) => ['km', 'kr', 'kp', 'ky'].map((c) => c + s),
  foot = (s: string) => ['fx', 'fy', 'fz', 'fp', 'ft', 'ks', 'tb'].map((c) => c + s)
const HIPS = ['x', 'y', 'z', 'yaw', 'pitch', 'roll'],
  WAIST = ['wy', 'wp', 'wr'],
  CHEST = ['cy', 'cp', 'cr'],
  NECK = ['ny', 'np', 'nr'],
  HEAD = ['hy', 'hp', 'hr']
type Timing = 'hips' | 'waist' | 'chest' | 'neck' | 'head' | 'arm' | 'free' | 'hand' | 'leg' | 'foot'
type Leads = Partial<Record<Timing, number>>
const FLOW: Record<Flow, Leads> = {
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
const LIMBS = ['R', 'L', 'kR', 'kL'] as const
export type Limb = (typeof LIMBS)[number]
const spot = (v: Float32Array, s: string, k: boolean) => {
  const r = v[IX[(k ? 'kr' : 'ar') + s]],
    a = (v[IX[(k ? 'kp' : 'ap') + s]] * Math.PI) / 180,
    b = (v[IX[(k ? 'ky' : 'ay') + s]] * Math.PI) / 180
  return [r * Math.cos(a) * Math.cos(b), r * Math.sin(a), r * Math.cos(a) * Math.sin(b), r]
}

export type Poses = Record<string, Float32Array>
export function makePoses(defs: ClipLibrary['POSES']): Poses {
  const out: Poses = {}
  for (const [name, d] of Object.entries(defs)) out[name] = write(d.from ? out[d.from].slice() : new Float32Array(N), d)
  return out
}

interface Key {
  f: number
  v: Float32Array
  m: Float32Array
  e: ((t: number) => number) | null
  ease: Ease
}

interface ChannelGroup {
  lead: number
  list: number[]
}

export class Clip {
  declare keys: Key[]
  declare end: number
  declare loop: boolean
  declare strikes: Limb[]
  declare groups: ChannelGroup[]
  constructor(def: ClipDef, poses: Poses) {
    this.loop = !!def.loop
    let v = poses[def.base || 'stance']
    this.keys = def.keys.map(([f, d, ease = 'io']) => {
      if (!(ease in E)) throw new Error('ease ' + ease)
      v = write((d.from ? poses[d.from] : v).slice(), d)
      return { f, v, m: new Float32Array(N), e: E[ease], ease }
    })
    if (this.keys[0].f > 0)
      this.keys.unshift({ f: 0, v: poses[def.base || 'stance'], m: new Float32Array(N), e: null, ease: 'io' })
    this.end = this.keys[this.keys.length - 1].f
    this.slopes()
    this.parts(def.flow ?? (this.loop ? 'loop' : 'strike'))
  }
  slopes(): void {
    const k = this.keys,
      n = k.length
    k.forEach((key, i: number) => {
      const m = key.m.fill(0)
      if (!this.loop && (i === 0 || i === n - 1)) return
      const a = i > 0 ? k[i - 1] : k[n - 2],
        here = i > 0 ? key : k[n - 1],
        b = i < n - 1 ? k[i + 1] : k[1],
        from = i < n - 1 ? key : k[0]
      if (!a || !b || here.e || b.e) return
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
  parts(kind: Flow): void {
    const far = { R: 0, L: 0, kR: 0, kL: 0 },
      k = this.keys
    if (kind === 'strike')
      k.forEach((key, i: number) => {
        if (!i || (key.ease !== 'snap' && key.ease !== 'whip')) return
        for (const id of LIMBS) {
          const s = id.slice(-1),
            leg = id.length > 1
          if (leg && key.v[IX['km' + s]] < 0.5) continue
          const a = spot(k[i - 1].v, s, leg),
            b = spot(key.v, s, leg)
          if (b[3] > 0.88)
            far[id] = Math.max(far[id], Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * (leg ? 1.6 : 1))
        }
      })
    const top = Math.max(...Object.values(far)),
      hits = (id: Limb) => top <= 0 || far[id] > top * 0.7,
      F = FLOW[kind],
      groups = new Map<number, number[]>(),
      group = (lead: number) => {
        let list = groups.get(lead)
        if (!list) {
          list = []
          groups.set(lead, list)
        }
        return list
      },
      put = (list: string[], lead = 0) => {
        const channels = group(lead)
        for (const c of list) channels.push(IX[c])
      },
      seen = new Set<number>()
    this.strikes = LIMBS.filter((id) => top > 0 && far[id] > top * 0.7)
    put(HIPS, F.hips)
    put(WAIST, F.waist)
    put(CHEST, F.chest)
    put(NECK, F.neck)
    put(HEAD, F.head)
    for (const s of SIDES) {
      put(arms(s), hits(s) ? F.arm : F.free)
      put(hand(s), F.hand)
      put(kick(s), F.leg)
      put(foot(s), F.foot)
    }
    for (const l of groups.values()) for (const c of l) seen.add(c)
    for (let c = 0; c < N; c++) if (!seen.has(c)) group(0).push(c)
    this.groups = [...groups].map(([lead, list]) => ({ lead, list }))
  }
  at(t: number, out: Float32Array): Float32Array {
    for (const g of this.groups)
      this.part(t + g.lead * (t <= 0 && !this.loop ? 0 : Math.min(1, this.loop ? 1 : t / 2)), g.list, out)
    return out
  }
  part(t: number, list: number[], out: Float32Array): void {
    const k = this.keys
    if (this.loop) t = ((t % this.end) + this.end) % this.end
    if (t >= this.end) {
      const v = k[k.length - 1].v
      for (const c of list) out[c] = v[c]
      return
    }
    let i = 1
    while (i < k.length - 1 && k[i].f <= t) i++
    const a = k[i - 1],
      b = k[i],
      h = b.f - a.f,
      u = h > 0 ? clamp((t - a.f) / h) : 1
    if (b.e) {
      const w = b.e(u)
      for (const c of list) out[c] = lerp(a.v[c], b.v[c], w)
      return
    }
    const s = 1 - u,
      h01 = easeInOut(u),
      h10 = u * s * s * h,
      h11 = -u * u * s * h
    for (const c of list) out[c] = lerp(a.v[c], b.v[c], h01) + a.m[c] * h10 + b.m[c] * h11
  }
}
export const ease = { ...E, io: easeInOut, soft: (t: number): number => 0.5 - 0.5 * Math.cos(Math.PI * t) }
