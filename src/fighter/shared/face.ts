import type { Chance, Quat, Vec3 } from '../../math.ts'
import type { BodyPart } from './load.ts'
import { clamp, damp, ease, qy, qz, qmul, chance } from '../../math.ts'

export type Moods = Record<string, Record<string, number>>
export interface Eye {
  mid: Vec3
  r: number
}

export interface Lids {
  edges: [low: number, high: number][]
  from: number
  to: number
  way(turn: number, lift: number): Vec3
}

interface Eyeball {
  back: number
  r: number
  out: number
  wide: number
}

const MOODS: Moods = {
  neutral: {},
  shut: { blinkL: 1, blinkR: 1, brow_down: 0.55, lips_tight: 0.4 },
  focus: { brow_down: 0.46, lips_tight: 0.28, snarl: 0.06, blinkL: 0.12, blinkR: 0.12 },
  weary: { brow_down: 0.3, brow_up: 0.3, jaw: 0.2, mouth_wide: 0.14, blinkL: 0.22, blinkR: 0.22 },
  effort: { brow_down: 0.75, snarl: 0.5, lips_tight: 0.55, cheek_puff: 0.1, blinkL: 0.16, blinkR: 0.16 },
  pain: { brow_down: 0.85, snarl: 0.75, mouth_wide: 0.6, jaw: 0.3, blinkL: 0.78, blinkR: 0.88 },
  shout: { jaw: 0.95, brow_down: 0.65, snarl: 0.45, mouth_wide: 0.35 },
  ko: { jaw: 0.34, blinkL: 0.86, blinkR: 0.8, brow_up: 0.22 },
  rage: { brow_down: 1, snarl: 0.95, jaw: 0.32, mouth_wide: 0.45 },
  grin: { smile: 0.9, brow_down: 0.35, blinkL: 0.14, blinkR: 0.1 },
  fear: { brow_up: 0.95, mouth_wide: 0.42, jaw: 0.34, brow_down: 0.16, open: 0.3 },
  blink: {},
}
export const SHAPES = [
  'blinkL',
  'blinkR',
  'jaw',
  'smile',
  'snarl',
  'brow_up',
  'brow_down',
  'cheek_puff',
  'mouth_wide',
  'lips_tight',
]

export function ballOf(at: number[][], mid: number[], r: number): Eyeball {
  const all = at
    .map((p) => [p[0] - mid[0], p[1] - mid[1], p[2] - mid[2]])
    .filter((d) => {
      const l = Math.hypot(...d)
      return l > r * 0.75 && l < r * 1.2
    })
  let use = all.filter((d) => d[0] < Math.hypot(...d) * 0.85),
    back = 0,
    R = r
  for (const off of [0.0012, 0.0005, 0.0003]) {
    const n = use.length
    let sx = 0,
      sy = 0,
      xx = 0,
      xy = 0
    if (n < 16) break
    for (const d of use) {
      const y = d[0] ** 2 + d[1] ** 2 + d[2] ** 2
      sx += d[0]
      sy += y
      xx += d[0] ** 2
      xy += d[0] * y
    }
    const k = (n * xy - sx * sy) / Math.max(n * xx - sx * sx, 1e-12)
    back = clamp(-k / 2, -0.2 * r, 0.2 * r)
    R = Math.sqrt(Math.max((sy + 2 * back * sx) / n + back * back, r * r * 0.5))
    use = use.filter((d) => Math.abs(Math.hypot(d[0] + back, d[1], d[2]) - R) < off)
  }
  const front = all
      .map((d) => {
        const l = Math.hypot(d[0] + back, d[1], d[2])
        return [Math.acos(clamp((d[0] + back) / l, -1, 1)), l - R]
      })
      .filter(([a, h]) => a < 0.5 && h < r * 0.25),
    out = Math.max(0, ...front.map(([, h]) => h))
  let wide = 0.3
  if (out > 1e-4)
    for (const [a, h] of front) if (h > 5e-5 && h < out * 0.97) wide = Math.max(wide, a / Math.sqrt(1 - h / out))
  return { back, r: R, out, wide: Math.min(0.65, wide * 1.12) }
}

export class Face {
  declare flash: { name: string; amount: number; t: number } | null
  declare readonly moods: Moods
  declare readonly meshes: BodyPart[]
  declare has: boolean
  declare under: [name: string, amount: number] | null
  declare mood: string
  declare look: number[]
  declare wander: number[]
  declare x: Record<string, number>
  declare rand: Chance
  declare t: number
  declare room: number[] | null
  declare level: number
  declare most: number
  declare amount: number
  declare hold: number
  declare next: number
  declare shut: number
  declare deep: number
  declare slow: number
  declare clench: number
  declare rest: number[]
  declare dart: number
  declare tick: number
  declare wide: number
  declare lid: number
  declare pupil: number
  declare open: number
  constructor(meshes: BodyPart[], seed = 1, own: Moods = {}) {
    this.moods = { ...MOODS, ...own }
    this.meshes = meshes.filter((m) => m.dict)
    this.x = Object.fromEntries(SHAPES.map((n) => [n, 0]))
    this.rand = chance(seed)
    this.t = 0
    this.room = null
    this.level = 0
    this.most = 1
    this.has = this.meshes.some((m) => m.dict?.blinkL !== undefined)
    this.reset()
  }
  reset(): void {
    this.under = null
    this.mood = 'neutral'
    this.amount = 0
    this.hold = 0
    this.flash = null
    this.next = 1.5
    this.shut = 1
    this.deep = 1
    this.slow = 1
    this.clench = 0
    this.look = [0, this.level]
    this.wander = [0, 0]
    this.rest = [0, 0]
    this.dart = 0.6
    this.tick = 0.3
    this.wide = 0
    this.lid = 0
    this.pupil = 0.36
    this.open = 0
    for (const n of SHAPES) {
      this.x[n] = 0
    }
  }
  set(name: string, amount = 1): void {
    if (name === 'blink') {
      this.shut = 0
      this.deep = 1
      return
    }
    if (!this.moods[name]) return
    this.mood = name
    this.amount = amount
    this.hold = 1e9
    if (name === 'neutral') this.hold = 0
  }
  stay(name: string, amount = 1): void {
    this.under = this.moods[name] ? [name, amount] : null
  }
  flinch(amount = 1): void {
    this.shut = 0
    this.deep = 1
    this.slow = 1
    this.clench = Math.max(this.clench, 0.1 + 0.22 * amount)
    this.wide = Math.max(this.wide, 0.5 * amount)
    this.next = Math.max(this.next, 0.5)
  }
  react(name: string, amount: number, time: number): void {
    if (!this.moods[name]) return
    if (this.flash && this.flash.amount * clamp(this.flash.t / 0.15) > amount) return
    this.flash = { name, amount, t: time }
  }

  update(dt: number, aim: number[], work: number): void {
    const h = Math.min(dt, 0.05),
      to: Record<string, number> = {}
    this.t += h
    const put = (name: string, k: number) => {
      for (const [n, w] of Object.entries(this.moods[name])) to[n] = Math.max(to[n] || 0, w * k)
    }
    if (this.hold > 0) put(this.mood, this.amount)
    else if (this.under) put(...this.under)
    if (this.hold <= 0 && work > 0.35) put('effort', clamp((work - 0.35) * 1.6) * 0.9)
    if (this.flash) {
      this.flash.t -= h
      if (this.flash.t <= 0) this.flash = null
      else if (this.hold <= 0 || this.flash.name !== 'effort')
        put(this.flash.name, this.flash.amount * clamp(this.flash.t / 0.15))
    }
    to.jaw = Math.max(to.jaw || 0, 0.035 + 0.035 * Math.sin(this.t * 2.4))
    to.brow_down = (to.brow_down || 0) + 0.05 * Math.sin(this.t * 1.7) * Math.sin(this.t * 0.61) + 0.1
    for (const n of SHAPES) {
      const w = clamp(to[n] || 0, 0, 1.1),
        rate = w > this.x[n] ? 26 : n === 'blinkL' || n === 'blinkR' ? 17 : 9
      this.x[n] = damp(this.x[n], w, rate, h)
    }
    this.open = damp(this.open, to.open || 0, 14, h)
    if ((this.next -= h) < 0 && this.shut >= 1) {
      const x = this.rand()
      this.shut = 0
      this.deep = x < 0.22 ? 0.45 + 0.3 * this.rand() : 1
      this.slow = 0.85 + 0.5 * this.rand() * this.rand()
      this.next = x > 0.86 ? 0.12 + 0.1 * this.rand() : 0.9 + 7.5 * this.rand() ** 1.4
    }
    let lid = 0
    if (this.shut < 1) {
      const down = this.shut < 0.34
      if (!down && this.clench > 0) this.clench -= h
      else this.shut += h / (0.19 * this.slow)
      const u = clamp(this.shut)
      lid = u < 0.34 ? u / 0.34 : 1 - (u - 0.34) / 0.66
      lid = ease(lid) * this.deep
    } else this.clench = 0
    if ((this.dart -= h) < 0) {
      const far_ = this.rand() < 0.12 ? 2.4 : 1
      this.dart = 0.25 + 1.5 * this.rand() ** 1.5
      this.rest = [this.rand.range(-0.04, 0.04) * far_, this.rand.range(-0.028, 0.022) * far_]
      if (far_ > 1 && this.rand() < 0.5) this.next = Math.min(this.next, 0.05)
    }
    if ((this.tick -= h) < 0) {
      this.tick = 0.1 + 0.28 * this.rand()
      this.wander = [this.rest[0] + this.rand.range(-0.007, 0.007), this.rest[1] + this.rand.range(-0.005, 0.005)]
    }
    const r = this.room,
      low = r ? r[0] + 0.1 : -0.35,
      high = r ? Math.max(low, r[1] - (r[1] - r[0]) * Math.min(this.x.blinkL, this.x.blinkR) - 0.07) : 0.3
    for (let i = 0; i < 2; i++) {
      const to = clamp((aim[i] || 0) + this.wander[i] + (i ? this.level : 0), i ? low : -0.55, i ? high : 0.55),
        d = to - this.look[i]
      this.look[i] += Math.sign(d) * Math.min(Math.abs(d), Math.max(Math.abs(d) * (1 - Math.exp(-55 * h)), 0.9 * h))
    }
    const lift = this.look[1] - this.level,
      down = clamp(-lift / 0.35) * 0.42,
      up = Math.max(clamp(lift / 0.3) * 0.16, this.open)
    this.wide = Math.max(0, this.wide - h * 0.7)
    this.pupil = damp(
      this.pupil,
      0.35 +
        0.1 * clamp(this.wide + this.x.snarl * 0.3) -
        0.03 * clamp(work) +
        0.012 * Math.sin(this.t * 1.9) +
        0.008 * Math.sin(this.t * 5.3 + 1),
      7,
      h,
    )
    for (const m of this.meshes)
      if (m.weights && m.dict)
        for (const n in m.dict) {
          let x = this.x[n]
          if (x === undefined) continue
          if (n === 'blinkL' || n === 'blinkR')
            x = Math.max(x, lid * (n === 'blinkL' ? 1 : 0.97) * this.most, down) - (lid > 0.02 || x > 0.1 ? 0 : up)
          m.weights[m.dict[n]] = x
        }
    this.lid = this.has ? Math.max(lid, Math.min(this.x.blinkL, this.x.blinkR), down * 0.6) : 0
  }
  fit(lids: (Lids | null)[]): void {
    const m = lids
        .filter((lid) => lid !== null)
        .flatMap((l) => {
          const k = l.edges.length >> 1
          return [l.edges[k - 1], l.edges[k]]
        }),
      n = m.length
    if (!n) return
    this.room = [0, 1].map((i) => m.reduce((a, e) => a + e[i], 0) / n)
    this.level = (this.room[0] + this.room[1]) / 2 + 0.03
    this.look[1] = this.level
    this.most = 0.94
  }
  get gaze(): Quat {
    return qmul(qy(-this.look[0]), qz(this.look[1]))
  }
}
