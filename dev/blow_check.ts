import { where as joint } from './page.ts'
import { dot, sub, mix3 as mix, type Vec3 } from '../src/math.ts'
import type { CastMember } from '../src/fighter/cast.ts'
import type { HitEvent } from '../src/events.ts'
import { IN } from '../src/sim/limits.ts'

type Segment = [start: string, end: string, startRadius: number, endRadius: number, height: number]
interface Capsule {
  a: Vec3
  b: Vec3
  r0: number
  r1: number
}
type Near = [distance: number, part: string]
type Sound = Partial<Pick<HitEvent, 'kind' | 'dmg' | 'move' | 'by'>> & { name: string; side: number; at: Vec3 }
export interface BlowLine {
  n: number
  stop: number
  state: [attacker: string, opponent: string]
  f: number
  x: [attacker: number, opponent: number]
  tips: Record<string, Near>
  trunk: number
  any: number
  head: Vec3
  chest: Vec3
  hand: [left: Vec3, right: Vec3]
  heard?: Sound[]
}
export interface BlowSetup {
  who: string
  foe: string
  side?: number
  x?: number
  gap?: number
  keys?: string[]
  guard?: boolean
}
type Result = Pick<BlowLine, 'n' | 'stop' | 'state' | 'f' | 'tips'> & { done: boolean }
interface Sequence {
  side: number
  keys: string[]
  n: number
  guard: boolean
  last: number | null
}
const { game, world, events } = window
const bits: Readonly<Record<string, number>> = IN
const BODY: Segment[] = [
  ['head', 'head', 0.095, 0.09, 0.095],
  ['neck', 'head', 0.06, 0.06, 0],
  ['chest', 'neck', 0.13, 0.115, 0],
  ['waist', 'chest', 0.13, 0.13, 0],
  ['root', 'waist', 0.13, 0.13, 0],
]
const LIMBS = ['R', 'L'].flatMap<Segment>((s) => [
  ['arm' + s, 'fore' + s, 0.054, 0.044, 0],
  ['fore' + s, 'hand' + s, 0.042, 0.034, 0],
  ['thigh' + s, 'shin' + s, 0.084, 0.06, 0],
  ['shin' + s, 'foot' + s, 0.055, 0.042, 0],
])
const TIPS: Record<string, [string, string, number]> = {
  handR: ['handR', 'middle1R', 0.042],
  handL: ['handL', 'middle1L', 0.042],
  footR: ['footR', 'toeR', 0.042],
  footL: ['footL', 'toeL', 0.042],
  shinR: ['shinR', 'footR', 0.05],
  shinL: ['shinL', 'footL', 0.05],
}
function parts(h: CastMember, list: Segment[]) {
  const w = (b: string, up: number): Vec3 => {
    const p = joint(h, b)
    return [p[0], p[1] + up, p[2]]
  }
  return list.map(([a, b, r0, r1, up]) => ({
    name: a,
    a: w(a, up),
    b: w(b, a === b ? up : b === 'head' ? 0.03 : 0),
    r0,
    r1,
  }))
}
function apart(p: Capsule, q: Capsule) {
  let best = Infinity
  for (let i = 0; i <= 6; i++) {
    const u = mix(p.a, p.b, i / 6),
      d = sub(q.b, q.a),
      l = dot(d, d) || 1e-9,
      t = Math.min(1, Math.max(0, dot(sub(u, q.a), d) / l))
    const gap = sub(u, mix(q.a, q.b, t))
    best = Math.min(best, Math.sqrt(dot(gap, gap)) - (p.r0 + ((p.r1 - p.r0) * i) / 6) - (q.r0 + (q.r1 - q.r0) * t))
  }
  return best
}
let sequence: Sequence | null = null
const heard: Sound[] = []
const contacts: ('hit' | 'block' | 'parry')[] = ['hit', 'block', 'parry']
for (const name of contacts)
  events.on(name, (e) =>
    heard.push({
      name,
      move: e.move,
      by: e.by,
      side: e.side,
      at: [e.x, e.y, 'z' in e ? e.z || 0 : 0],
      kind: 'kind' in e ? e.kind : undefined,
      dmg: 'dmg' in e ? e.dmg : undefined,
    }),
  )

function point(actor: CastMember, bone: string): Vec3 {
  const [x, y, z] = joint(actor, bone)
  return [+x.toFixed(3), +y.toFixed(3), +z.toFixed(3)]
}

function stepFrames(count: number, draw: boolean): void {
  const render = world.render
  if (!draw) world.render = () => {}
  try {
    for (let i = 0; i < count; i++) game.tick(1 / 60)
  } finally {
    world.render = render
  }
}

const lines: BlowLine[] = []
export const blow = {
  lines,
  async begin({ who, foe, side = 0, x = -0.45, gap = 1.1, keys = ['A'], guard = false }: BlowSetup): Promise<string[]> {
    const ids = side ? [foe, who] : [who, foe],
      face = side ? -1 : 1
    game.cinema.stop(0)
    if (world.cast.map((h) => h.id || h.who).join() !== ids.join()) (await world.preparePair(ids))()
    game.begin({ who: ids, rules: { rounds: 1e9 } })
    const m = game.match
    m.start(1)
    m.fight()
    const f = m.f[side],
      o = m.f[1 - side]
    f.x = f.prevX = x * face
    o.x = o.prevX = (x + gap) * face
    f.face = face
    o.face = -face
    world.reset(m)
    stepFrames(24, false)
    heard.length = 0
    sequence = { side, keys: [...keys], n: 0, guard, last: null }
    this.lines = []
    return ids
  },
  run(most: number): number {
    let s,
      n = 0
    do {
      s = this.step(false)
      n++
    } while (!s.done && n < most)
    return n
  },
  step(draw = true): Result {
    const c = sequence
    if (!c) throw new Error('Call begin before stepping a blow')
    const m = game.match,
      f = m.f[c.side],
      o = m.f[1 - c.side],
      face = f.face
    if (c.keys.length && (c.n === 0 || (f.state === 'attack' && f.landed && m.stop <= 0 && c.last !== f.count))) {
      c.last = f.count
      let k = 0
      for (const ch of c.keys.shift() ?? '')
        k |=
          ch === 'f'
            ? face > 0
              ? IN.R
              : IN.L
            : ch === 'b'
              ? face > 0
                ? IN.L
                : IN.R
              : ch === 'd'
                ? IN.D
                : ch === '3'
                  ? 0
                  : (bits[ch] ?? 0)
      game.tap(c.side, k)
    }
    if (c.guard) game.tap(1 - c.side, o.face > 0 ? IN.L : IN.R)
    stepFrames(1, draw)
    c.n++
    const A = world.cast[c.side],
      B = world.cast[1 - c.side],
      mine = parts(A, [...BODY, ...LIMBS]),
      his = parts(B, [...BODY, ...LIMBS]),
      tips: Record<string, Near> = {}
    for (const [n, [a, b, r]] of Object.entries(TIPS)) {
      const t = { a: joint(A, a), b: joint(A, b), r0: r, r1: r }
      let best: Near = [Infinity, '']
      for (const q of his) {
        const d = apart(t, q)
        if (d < best[0]) best = [d, q.name]
      }
      tips[n] = [Math.round(best[0] * 1000) / 10, best[1]]
    }
    let deep = 0
    for (const p of mine.slice(0, 5)) for (const q of his.slice(0, 5)) deep = Math.max(deep, -apart(p, q))
    let all = 0
    for (const p of mine) for (const q of his) all = Math.max(all, -apart(p, q))
    const line: BlowLine = {
      n: c.n,
      stop: m.stop,
      state: [f.state + (f.id ? ':' + f.id : ''), o.state],
      f: +f.f.toFixed(2),
      x: [f.x, o.x],
      tips,
      trunk: Math.round(deep * 1000) / 10,
      any: Math.round(all * 1000) / 10,
      head: point(B, 'head'),
      chest: point(B, 'chest'),
      hand: [point(A, 'middle1L'), point(A, 'middle1R')],
    }
    if (heard.length) line.heard = heard.splice(0)
    this.lines.push(line)
    return {
      n: c.n,
      stop: m.stop,
      state: line.state,
      f: line.f,
      tips,
      done: c.n > 14 && f.free && !c.keys.length && m.stop <= 0 && o.state !== 'float',
    }
  },
}

declare global {
  interface Window {
    blow: typeof blow
  }
}
window.blow = blow
