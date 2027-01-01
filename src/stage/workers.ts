import type { CrowdType } from './people.ts'
import type { StageLight } from './light.ts'
import type layoutPlan from './layout.json'
import { clamp } from '../math.ts'
import type { ColorRepresentation } from 'three'
import * as THREE from 'three'

export const MORE = 16,
  GAIN = 17,
  TWO = 18,
  WIDE = 19
export const chance =
  (seed: number): (() => number) =>
  () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
const hex = (h: ColorRepresentation, k = 1) => {
  const c = new THREE.Color(h),
    l = c.r * 0.25 + c.g * 0.65 + c.b * 0.1
  return [l + (c.r - l) * k, l + (c.g - l) * k, l + (c.b - l) * k]
}
const SKIN: Record<string, string[]> = {
    big: ['#b98a70', '#a87860', '#74503a'],
    shirt: ['#a97e62', '#8d6449', '#b98d72'],
    old: ['#c0937a', '#b58268', '#a9775e'],
    woman: ['#b88a70', '#a3755a', '#7c5640'],
    thin: ['#6b4632', '#b98d72', '#7c563e', '#c29478'],
  },
  HAIR = ['#3a2e27', '#4a3a2e', '#5d4a38', '#7d766e', '#97928a']
const JACKET = [
    '#4d5963',
    '#3c4655',
    '#624d3c',
    '#705844',
    '#565858',
    '#6b6f73',
    '#8b8678',
    '#76583e',
    '#42504a',
    '#7f878c',
    '#805840',
    '#45413e',
  ],
  SHIRT = ['#8c8b86', '#7d6752', '#64727d', '#80695e', '#70755f', '#515864'],
  SILVER = '#9b9d9e',
  LEATHER = ['#5b3f2b', '#6a4a31', '#4a3527', '#3b3a38', '#5d5a50'],
  TROUSERS = ['#3a4049', '#46403a', '#4d4b48', '#343d4a', '#544a3d', '#3a3836', '#5a5246'],
  HELMET = ['#a8872f', '#b08a2a', '#9a5230', '#a19c90', '#8f8b82', '#43607c', '#7d3528', '#6a6e70', '#aba79c'],
  GLOVE = ['#8a6b4c', '#9c7e56', '#4a4440', '#74603f', '#a88f64'],
  SCARF = ['#7d3a2e', '#565c63', '#7a7062', '#4a5a50', '#8f7044'],
  VEST = ['#b0642a', '#aa5f28', '#7a8240'],
  WOOL = ['#3e4243', '#4a453c', '#33393f'],
  GREY = ['#59626a', '#474f52', '#6a6b66', '#3d4753', '#545c52'],
  warm = (h: string) => parseInt(h.slice(1, 3), 16) - parseInt(h.slice(5), 16) > 30
const faded = (c: number[], k: number, least: number) => {
  const add = Math.max(0, least - k * (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]))
  return c.map((v: number) => v * k + add)
}
type WorkerLayout = Omit<typeof layoutPlan, 'crowd'> & {
  crowd: ((typeof layoutPlan.crowd)[number] & { bar?: number[] })[]
}
export type WorkerLight = Pick<StageLight, 'rows' | 'reach' | 'people'>
export interface Worker {
  row: string
  dice?: number
  gone?: boolean
  path?: [number, number]
  dir: number
  lit: number
  near: boolean
  side: number
  rail: boolean
  type: number
  x: number
  y: number
  z: number
  yaw: number
  face: number
  reach: number
  bar: number
  lean: number
  keen: number
  r: number
  r2: number
  point: number
  size: number
  flip: number
  pace: number
  bent: number[]
  look: number
  tilt: number
  push: number
  pushed: number
  skull: number[]
  flare?: boolean
  light?: boolean
  suit?: boolean
  covered?: boolean
}
interface Outfit {
  types: CrowdType[]
  parts: string[]
  wears: Record<string, boolean>[]
  layout: WorkerLayout
  rand: () => number
  light?: WorkerLight
}
const CLEAR: Record<string, string> = {
  helm: 'both',
  gasp: 'no',
  ward: 'no',
  mouth: 'stand',
  call: 'rail',
  box: 'fist',
}
export const clear = (m: Pick<Worker, 'covered'>, name: string): string => (m.covered && CLEAR[name]) || name

const CLEAR_OF = 0.5,
  DIE = [3.5, 5.3]
export function place(
  layout: WorkerLayout,
  types: CrowdType[],
  rand: () => number,
  { low = false, fine = false }: { low?: boolean; fine?: boolean } = {},
): Worker[] {
  const people: Worker[] = [],
    shared = rand
  let last = -1,
    first = 0
  for (const row of layout.crowd) {
    const rand = row.dice ? chance(row.dice) : shared
    const kind = row.name.split(' ')[0],
      n = low ? Math.ceil(row.n * 0.62) : row.n,
      wall = kind === 'left' || kind === 'right',
      rail = !/2$/.test(row.name),
      face =
        kind === 'left'
          ? Math.PI / 2
          : kind === 'right'
            ? -Math.PI / 2
            : kind === 'gallery' || kind === 'pits'
              ? Math.PI
              : 0,
      [reach, bar] =
        row.bar ||
        (wall ? [0.68, 1.1] : kind === 'front' ? [0.765, 1.43] : kind === 'gallery' ? [0.75, 1.05] : [0.32, 1.05])
    for (let i = 0; i < n; i++) {
      const u = n > 1 ? i / (n - 1) : 0.5,
        p = row.from.map((v: number, k) => v + (row.to[k] - v) * u),
        step = Math.hypot(row.to[0] - row.from[0], row.to[2] - row.from[2]) / Math.max(1, n - 1)
      let type: number
      do type = Math.floor(rand() * types.length)
      while (type === last || (types[type].name === 'woman' && rand() < 0.35))
      last = type
      const off = (rand() - 0.5) * step * 0.42,
        deep = (rand() - 0.5) * (rail ? 0.1 : 0.26)
      if (wall) {
        p[2] += off
        p[0] += deep
      } else {
        p[0] += off
        p[2] += deep
      }
      people.push({
        row: row.name,
        dir: 0,
        lit: 0,
        dice: row.dice || 0,
        gone:
          (wall && rail && Math.abs(p[2]) < CLEAR_OF) ||
          (row.name === 'walkway right' && p[0] > DIE[0] && p[0] < DIE[1]),
        near: fine && wall && rail,
        side: kind === 'left' ? -1 : kind === 'right' ? 1 : 0,
        rail,
        type,
        x: p[0],
        y: p[1],
        z: p[2],
        yaw: Math.atan2(row.look[0] * 0.6 + p[0] * 0.12 - p[0], row.look[2] - p[2]) + (rand() - 0.5) * 0.34,
        face,
        reach,
        bar,
        lean: 0,
        keen: 0.62 + rand() * 0.2,
        r: rand(),
        r2: rand(),
        point: first + Math.round(u * (row.n - 1)),
        size: (types[type].size || 1) * (0.965 + rand() * 0.07),
        flip: rand() < 0.5 ? -1 : 1,
        pace: 0.88 + rand() * 0.26,
        bent: [(rand() - 0.3) * 0.16, (rand() - 0.5) * 0.22, (rand() - 0.5) * 0.13],
        look: 0,
        tilt: 0,
        push: 0,
        pushed: 0,
        skull: [0.95 + rand() * 0.1, 0.95 + rand() * 0.09, 0.96 + rand() * 0.08],
      })
    }
    first += row.n
  }
  const own = chance(20261226)
  for (const p of layout.patrol || []) {
    const type = Math.max(
        0,
        types.findIndex((t) => t.name === p.body),
      ),
      dir = own() < 0.5 ? -1 : 1,
      yaw = (dir * Math.PI) / 2
    people.push({
      row: p.name,
      path: [p.from[0], p.to[0]],
      lit: p.lit,
      dir,
      near: false,
      side: 0,
      rail: false,
      type,
      x: p.from[0] + (p.to[0] - p.from[0]) * p.at,
      y: p.from[1],
      z: p.from[2],
      yaw,
      face: yaw,
      reach: 0,
      bar: 0,
      lean: 0,
      keen: 0.5,
      r: own(),
      r2: own(),
      point: first,
      size: (types[type].size || 1) * (0.98 + own() * 0.05),
      flip: own() < 0.5 ? -1 : 1,
      pace: 0.94 + own() * 0.12,
      bent: [(own() - 0.3) * 0.1, 0, (own() - 0.5) * 0.08],
      look: 0,
      tilt: 0,
      push: 0,
      pushed: 0,
      skull: [0.97 + own() * 0.06, 0.97 + own() * 0.06, 0.97 + own() * 0.05],
    })
    first += p.lit
  }
  return people
}

export function gain(light: WorkerLight | undefined, row: number, side: number, near: boolean): number {
  const px = light?.people?.image.data,
    o = Math.min(row, (light?.rows || 1) - 1) * 48,
    from = side
      ? [
          [side < 0 ? 0 : 1, 1.2],
          [4, 0.8],
          [2, 0.3],
        ]
      : [
          [4, 1.2],
          [0, 0.35],
          [1, 0.35],
          [2, 0.3],
        ]
  if (!px || !light) return 1
  let sum = 0,
    all = 0
  for (const [s, w] of from) {
    all += w
    for (const c of [0, 6])
      for (const [j, k] of [
        [0, 0.25],
        [1, 0.65],
        [2, 0.1],
      ])
        sum += w * k * (px[o + (s + c) * 4 + j] / 255) ** 2.5 * light.reach
  }
  return clamp(side ? (2.4 / (sum / all + 0.05)) ** 0.8 : (1.5 / (sum / all + 0.05)) ** 0.6, near ? 0.42 : 0.7, 4.5)
}

export function dress(people: Worker[], { types, parts, wears, layout, rand: dice, light }: Outfit): Float32Array {
  const PART = Object.fromEntries(parts.map((n, i) => [n, i])),
    look = new Float32Array(WIDE * people.length * 4)
  let flares = 0,
    lights = 0
  const common = chance(20261225),
    own: Record<string, () => number> = {}
  let brown = ''
  people.forEach((m, i: number) => {
    const mine = m.dice ? (own[m.dice] ||= chance(m.dice * 7919)) : null,
      later = mine || common,
      rand = mine || (m.path ? later : dice),
      choose = (a: string[]) => a[Math.floor(later() * a.length) % a.length],
      pick = (a: string[]) => a[Math.floor(rand() * a.length) % a.length],
      k = types[m.type].name,
      has = wears[m.type],
      put = (part: string, c: number[], on = true, v = 1) =>
        look.set([c[0] * v, c[1] * v, c[2] * v, on ? 1 : -1], (i * WIDE + PART[part]) * 4),
      v = () => 0.8 + rand() * 0.4,
      seen = /front|walk|gallery/.test(m.row)
    m.flare = has.stick && rand() < 0.36 && flares < 8 && m.r2 > 0.25 && !m.path
    if (m.flare) flares++
    const shield = has.mask && !m.flare && rand() < 0.34 && !m.path
    m.light = has.lamp && (m.path ? true : rand() < 0.5 && lights < 14 && seen)
    if (m.light) lights++
    const skin = hex(pick(SKIN[k] || SKIN.old)),
      bright = 1 + rand() * 0.22
    put('head', skin, true, bright)
    put('skin', skin, true, bright * 0.9)
    put('hair', hex(k === 'old' ? pick(HAIR.slice(2)) : pick(HAIR.slice(0, 4))), k !== 'woman' && rand() < 0.62)
    if (rand() < 0.3) put('hand', skin, true, bright * 0.8)
    else put('hand', hex(pick(GLOVE), 0.7), true, v() * 0.66)
    let worn = pick(k === 'shirt' ? SHIRT : JACKET)
    if (warm(worn) && brown === m.row) worn = GREY[i % GREY.length]
    brown = warm(worn) ? m.row : ''
    const near = Math.hypot(m.x - layout.pour.lip[0], m.z - layout.pour.lip[2]) < 4.5
    put('top', faded(hex(near ? WOOL[i % WOOL.length] : worn, 0.48), v() * 0.95, 0.085))
    put('legs', faded(hex(pick(TROUSERS), 0.7), v(), 0.06))
    put('boot', hex('#463b34'), true, v())
    put('helmet', hex(pick(HELMET), 0.66), true, 0.75 + rand() * 0.3)
    put('mask', [1, 1, 1], shield)
    put('stick', hex('#8a2a1c'), m.flare)
    put('scarf', hex(pick(SCARF), 0.75), rand() < 0.42, v())
    put('lamp', [1, 1, 1], m.light)
    put('goggles', [1, 1, 1], !shield && !m.light && rand() < 0.45)
    put('vest', hex(pick(VEST), 0.72), rand() < (k === 'shirt' ? 0.4 : 0.16), 0.75 + rand() * 0.3)
    const at = (n: string) => (i * WIDE + PART[n]) * 4,
      on = (n: string) => look[at(n) + 3] > 0,
      tone = (n: string) => [...look.subarray(at(n), at(n) + 3)],
      top = tone('top'),
      dyed = later(),
      dark = later(),
      shade = 0.8 + later() * 0.3
    const two =
      k === 'shirt'
        ? tone('legs')
        : k === 'old'
          ? hex(choose(LEATHER), 0.8)
          : dyed > 0.6
            ? top
            : faded(top, (dark < 0.68 ? 0.42 : 1.75) * shade, 0.035)
    m.suit =
      has.hood &&
      !m.flare &&
      (/^pits/.test(m.row) || Math.hypot(m.x - layout.pour.lip[0], m.z - layout.pour.lip[2]) < 5.6)
    m.covered = m.suit || (has.mask && shield)
    put('collar', later() < 0.3 ? two : top, has.collar && !(has.scarf && on('scarf')) && !m.suit)
    put('hood', hex(SILVER), m.suit)
    look.set([...two, +m.suit], (i * WIDE + TWO) * 4)
    if (m.suit) {
      for (const n of ['head', 'hair', 'helmet', 'mask', 'scarf', 'lamp', 'goggles', 'vest']) look[at(n) + 3] = -1
      put('hand', hex('#5c5a55'))
    }
    look.set([gain(light, m.point, m.side, near) * (/^pits/.test(m.row) ? 0.4 : 1), 0, 0, 0], (i * WIDE + GAIN) * 4)
    const old = rand() < 0.22 ? 0.55 + rand() * 0.45 : 0,
      stripes = later() < 0.28 ? 0.6 + later() * 0.4 : 0
    look.set([0, old || stripes, m.y, m.point], (i * WIDE + MORE) * 4)
  })
  return look
}
