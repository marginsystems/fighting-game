import { where } from './page.ts'
import { bodyOf, gap, open } from '../src/cinema/best_view.ts'
import type { CastMember } from '../src/fighter/cast.ts'
import type { Match } from '../src/sim/match.ts'
import type { HitEvent } from '../src/events.ts'
import { jointOf } from '../src/anim/mocap/joints.ts'
import { CINEMA_RECORDED, CINEMA } from '../src/sim/moves.ts'
import { IN } from '../src/sim/limits.ts'
import { styleOf } from '../src/fighter/roster.ts'

export interface SceneBegin {
  scene: string
  side?: number
  x?: number
  gap?: number
  keys?: string[]
  pair?: string[] | null
}
interface Sequence {
  side: number
  keys: string[]
  n: number
  last?: number
  ended: number
  started: boolean
}
interface Strike extends Pick<HitEvent, 'move' | 'kind'> {
  scene: string | null
  opener: boolean
  at: number[]
  last: boolean
}
interface Progress {
  t: number | null
  shot: number
  state: string[]
  stop: number
  n: number
  done: boolean
}
interface Frame {
  n: number
  t: number | null
  tick: number
  shot: number
  hold: number
  pace: number
  stop: number
  state: string[]
  x: number[]
  bodies: Record<string, number[]>[]
  gaps: Record<string, [number, string | number]>
  eye: number[]
  fov: number
  seen: { a: number[]; b: number[]; feet: number[][] }
  hits?: (Strike & { seen: number[]; open: number; face: number })[]
}
const { game, world, events } = window
const LIMBS: Record<string, [string, string, number]> = {
    handR: ['foreR', 'handR', 0.05],
    handL: ['foreL', 'handL', 0.05],
    footR: ['shinR', 'footR', 0.06],
    footL: ['shinL', 'footL', 0.06],
  },
  WATCH = ['root', 'chest', 'head', 'handL', 'handR', 'footL', 'footR', 'toeL', 'toeR', 'shinL', 'shinR'],
  r3 = (v: number[]) => v.map((x) => Math.round(x * 1e4) / 1e4)
function body(h: CastMember) {
  const { x, y } = h.body.group.position
  const pos = { x, y, face: h.face, craft: [], gone: false }
  if (h.tape) {
    const slot = h.tape.slot()
    h.tape.keep(slot)
    return bodyOf(h.tape.index, { ...slot, ...pos })
  }
  const [index, p, d] = h.mocap
    ? ([h.anim.index, h.anim.P, h.anim.D] as const)
    : ([new Map([...h.anim.rig.ix].map(([name, i]) => [jointOf(name), i])), h.anim.rig.p, h.anim.rig.q] as const)
  return bodyOf(index, { ...pos, P: Float32Array.from(p.flat()), D: Float32Array.from(d.flat()) })
}
let current: Sequence | null = null
const hits: Strike[] = []
events.on('hit', (e) =>
  hits.push({
    scene: e.scene || null,
    move: e.move,
    opener: !!e.opener,
    at: [e.x, e.y, e.z || 0],
    kind: e.kind,
    last: !!e.last,
  }),
)
const inputs: Record<string, number> = IN
const press = (m: Match, side: number, name: string) => {
  const f = m.f[side],
    fwd = f.face > 0 ? IN.R : IN.L
  let k = 0
  for (const ch of name) k |= ch === 'f' ? fwd : ch === 'd' ? IN.D : inputs[ch] || 0
  game.tap(side, k)
}

const lines: Frame[] = []
export const check = {
  lines,
  get table(): typeof CINEMA {
    return world.mocap ? CINEMA_RECORDED : CINEMA
  },
  async begin({ scene, side = 0, x = -0.6, gap: g = 1.2, keys = ['T'], pair = null }: SceneBegin): Promise<string> {
    const own = scene === 'lastlight' ? 'sable' : 'mako',
      [who, foe] = pair || [own, own === 'sable' ? 'mako' : 'sable'],
      face = side ? -1 : 1,
      ids = side ? [foe, who] : [who, foe]
    if (styleOf(who) !== own) throw new Error(`${who} has no ${scene}`)
    game.cinema.stop(0)
    if (world.preparePair && world.cast.map((h) => h.id || h.who).join() !== ids.join())
      (await world.preparePair(ids))()
    game.begin({ who: ids, rules: { rounds: 1e9 } })
    const m = game.match
    m.start(1)
    m.fight()
    const f = m.f[side],
      o = m.f[1 - side]
    f.x = f.prevX = x * face
    o.x = o.prevX = (x + g) * face
    f.face = face
    o.face = -face
    world.reset(m)
    hits.length = 0
    const draw = world.render
    world.render = () => {}
    try {
      for (let k = 0; k < 20; k++) game.tick(1 / 60)
    } finally {
      world.render = draw
    }
    current = { side, keys: [...keys], n: 0, ended: 0, started: false }
    this.lines = []
    f.meter = 3
    return who
  },
  next(n = 1, draw = 2): Progress {
    const c = current
    if (!c) throw new Error('Begin a scene first')
    const real = world.render
    try {
      for (let k = 0; k < n; k++) {
        world.render = k >= n - draw ? real : () => {}
        this.step()
      }
    } finally {
      world.render = real
    }
    const s = game.cinema.now()
    return {
      t: s ? +s.t.toFixed(2) : null,
      shot: s ? s.shot : -1,
      state: game.match.f.map((f) => f.state + (f.move ? ':' + f.move : '')),
      stop: game.match.stop,
      n: c.n,
      done: c.ended > 50 || c.n > 1500,
    }
  },
  step(): void {
    const c = current
    if (!c) throw new Error('Begin a scene first')
    const m = game.match,
      f = m.f[c.side],
      o = m.f[1 - c.side]
    f.meter = Math.max(f.meter, c.started ? 0 : 3)
    if (!c.started && c.keys.length && (c.n === 0 || f.landed === 'hit') && (c.last !== f.count || c.n === 0)) {
      c.last = f.count
      press(m, c.side, c.keys[0])
      c.keys.shift()
    }
    game.tick(1 / 60)
    c.n++
    const s = game.cinema.now()
    if (s) c.started = true
    else if (c.started) c.ended++
    const two = [c.side, 1 - c.side].map((i) => world.cast[i]),
      frame = {
        n: c.n,
        t: s ? s.t : null,
        tick: m.tick,
        shot: s ? s.shot : -1,
        hold: s ? s.hold : 0,
        pace: game.cinema.pace,
        stop: m.stop,
        state: [f.state, o.state],
        x: [f.x, o.x],
        bodies: two.map((h) => Object.fromEntries(WATCH.map((b) => [b, r3(where(h, b))]))),
      }
    const [A, B] = two.map(body),
      eye = world.director.cam.position.toArray(),
      at = (p: number[]) => world.director.toScreen(p[0], p[1], p[2]).map((v) => Math.round(v * 1e3) / 1e3)
    const gaps: Frame['gaps'] = Object.fromEntries(
      Object.entries(LIMBS).map(([n, [a, b, r]]): [string, [number, number | string]] => {
        const p = where(two[0], a),
          q = where(two[0], b)
        let best: [number, number | string] = [9, '']
        B.parts.forEach(([u, v, w], i) => {
          const d = gap(p, q, u, v) - w - r
          if (d < best[0]) best = [d, i]
        })
        const d = Math.hypot(...q.map((x, i) => x - B.head[i])) - 0.11 - r
        if (d < best[0]) best = [d, 'head']
        return [n, [Math.round(best[0] * 1e3) / 1e3, best[1]]]
      }),
    )
    const line: Frame = {
      ...frame,
      gaps,
      eye: r3(eye),
      fov: Math.round(world.director.cam.fov * 10) / 10,
      seen: { a: at(A.head), b: at(B.head), feet: [...A.feet, ...B.feet].map(at) },
    }
    if (hits.length) {
      line.hits = hits.splice(0).map((h) => ({
        ...h,
        at: r3(h.at),
        seen: at(h.at),
        open: Math.round(open(eye, h.at, [A, B], 0.2) * 100) / 100,
        face: Math.round(open(eye, B.head, [A, B], 0.16) * 100) / 100,
      }))
    }
    this.lines.push(line)
  },
}
declare global {
  interface Window {
    check: typeof check
  }
}
window.check = check
