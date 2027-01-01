import type { World } from '../src/view/world.ts'
import type { Game } from '../src/game/game.ts'
import type { Move } from '../src/sim/types.ts'
import type { Fighter } from '../src/sim/fighter.ts'
import type { Match } from '../src/sim/match.ts'
import type { CastMember } from '../src/fighter/cast.ts'
import type { CameraShot } from '../src/cinema/shots.ts'
import { canvasOf, context, controls, hiddenUI, silent, recorded } from './page.ts'
import { createEvents } from '../src/events.ts'
import { createWorld } from '../src/view/world.ts'
import { createGame } from '../src/game/game.ts'
import { beginMove } from '../src/sim/attack.ts'
import { EDGE, IN } from '../src/sim/limits.ts'
import { chance } from '../src/math.ts'
import { nearest } from '../src/anim/mocap/apart.ts'
import { limbs } from '../src/anim/mocap/aim.ts'

const ask = new URLSearchParams(location.search),
  canvas = canvasOf(),
  sheet = canvasOf('sheet'),
  pen = context(sheet),
  events = createEvents(),
  held = [0, 0]
interface Setup {
  wall?: boolean | number
  guard?: boolean | number
  gap?: number
  side?: number
  cell?: number
}
interface Blows extends Setup {
  keep?: boolean
  at?: number[]
}
interface Whole extends Setup {
  every?: number
  cols?: number
  rows?: number
}
type Each = (step: number, m: Match, before?: boolean) => number | boolean | undefined
type Gap = [number, number] | null
interface Timing {
  lands: number[]
  over: number
}
interface Hits extends Timing {
  gaps: Gap[]
  feet: number
}
let world: World,
  game: Game,
  ids: string[] = [],
  view: CameraShot,
  near = 0,
  CELL = 260
const eye = { yaw: 0, d: 4.6, y: 0.97 },
  LAND = [-4, -1, 0, 3, 8, 14],
  STEP = 4

async function pair(a: string, b: string) {
  if (ids[0] === a && ids[1] === b) return
  const apply = await world.preparePair([a, b])
  if (!apply()) throw new Error('another pair came in between')
  ids = [a, b]
}
function look() {
  const f = game.match.f,
    x = f[near].x + Math.max(-0.8, Math.min(0.8, (f[1 - near].x - f[near].x) / 2)),
    a = (eye.yaw * Math.PI) / 180
  view = { eye: [x + Math.sin(a) * eye.d, eye.y + 0.25, Math.cos(a) * eye.d], at: [x, eye.y, 0], fov: 32, roll: 0 }
}
function step(draw = false) {
  const f = world.render
  if (!draw) world.render = () => {}
  look()
  game.tick(1 / 60)
  world.render = f
  if (draw) {
    world.post.motion?.cut()
    world.render()
  }
}
function fresh(side: number, wall: Setup['wall'], gap: number) {
  near = side
  world.director.stop?.(0)
  game.cinema.stop(0)
  Math.random = chance(5)
  held[0] = held[1] = 0
  game.begin({ who: ids })
  const m = game.match,
    dir = side ? -1 : 1
  m.start(1)
  m.fight()
  const o = wall ? EDGE * dir : (gap / 2) * dir,
    p = o - gap * dir
  m.f.forEach((f, i) => {
    f.x = f.prevX = i === side ? p : o
    f.face = i === side ? dir : -dir
    f.meter = 2
  })
  world.cast.forEach((h, i) => {
    h.face = m.f[i].face
  })
  world.reset(m)
  look()
  world.director.film(() => view, 0)
  for (let i = 0; i < 30; i++) step()
  return m
}
function far(o: Fighter, d: Move) {
  let x = (d.step || 0) + (d.hits[0]?.box[2] ?? d.reach ?? 1.2) + o.d.wide * 0.6
  const end = d.hits[0]?.to ?? d.at?.[1] ?? 0
  for (const [a, b, v] of d.drive || []) x += (Math.max(0, Math.min(b, end) - a) * v) / 60
  return Math.min(2.6, Math.max(0.8, x * 0.88))
}
const measure = (m: Match, side: number): Gap => {
  const h = world.cast[side],
    e = world.cast[1 - side]
  if (!h.mocap || !e.mocap || !h.clip) return null
  const c = h.anim.clips[h.clip]
  if (!c?.strikes?.length) return null
  for (const x of [h, e]) x.balls.put(x.body.group.position.x, x.face)
  const n = nearest(h.balls, e.balls, m.f[side].face, limbs(c, m.f[side].hitDone - 1))
  return n ? [+n[0].toFixed(3), +n[1].toFixed(3)] : null
}
function feet(h: CastMember) {
  const { anim } = recorded(h)
  const heights = ['LeftToeBase', 'RightToeBase', 'LeftFoot', 'RightFoot'].map((b) => {
    const i = anim.index.get(b)
    if (i === undefined) throw new Error(h.who + ' lacks ' + b)
    return anim.P[i][1]
  })
  return +Math.min(...heights).toFixed(3)
}
function put(col: number, row: number, text: string) {
  const s = Math.min(canvas.width, canvas.height)
  pen.drawImage(
    canvas,
    (canvas.width - s) / 2,
    (canvas.height - s) / 2,
    s,
    s,
    col * CELL,
    row * CELL,
    CELL - 2,
    CELL - 2,
  )
  pen.font = '12px ui-monospace, monospace'
  pen.fillStyle = '#000a'
  pen.fillRect(col * CELL, row * CELL, pen.measureText(text).width + 8, 17)
  pen.fillStyle = '#fff'
  pen.fillText(text, col * CELL + 4, row * CELL + 12)
}
function run(side: number, id: string, { wall, guard, gap }: Setup, each?: Each): Timing {
  const m0 = game.match,
    d = m0.f[side].d.moves[id],
    m = fresh(side, wall, gap ?? far(m0.f[1 - side], d)),
    f = m.f[side],
    o = m.f[1 - side],
    lands: number[] = [],
    off = (['hit', 'block', 'throw'] as const).map((n) =>
      events.on(n, () => {
        if (lands.at(-1) !== t) lands.push(t)
      }),
    )
  let t = 0,
    over = 0
  each?.(0, m)
  beginMove(m, f, id)
  for (t = 1; t < 220; t++) {
    if (guard) {
      held[1 - side] = o.face > 0 ? IN.L : IN.R
      o.backAt = -99
    }
    step(!!each?.(t, m, true))
    each?.(t, m)
    if (!over && f.id !== id && !m.cinema) over = t
    if (over && t > over + 14) break
  }
  held[0] = held[1] = 0
  off.forEach((x) => x?.())
  return { lands, over }
}
const label = (kit: string, id: string, side: number, o: Setup, t: string) =>
  `${kit} ${id}${side ? ' left' : ''}${o.wall ? ' wall' : ''} ${t}`
async function ready(kit: string, foe: string, side: number) {
  await pair(side ? foe : kit, side ? kit : foe)
  game.begin({ who: ids })
}
let row = 0
const clear = (rows: number, cols: number, cell: number) => {
  CELL = cell
  sheet.width = cols * CELL
  sheet.height = rows * CELL
  pen.fillStyle = '#222'
  pen.fillRect(0, 0, sheet.width, sheet.height)
  row = 0
}

const blows = async (
  kit: string,
  foe: string,
  list: string[],
  { side = 0, keep = false, at = LAND, cell = 260, ...o }: Blows = {},
) => {
  const out: Record<string, Hits> = {}
  await ready(kit, foe, side)
  const jobs = list.map<[string, Timing]>((id) => [id, run(side, id, o)])
  if (!keep)
    clear(
      jobs.reduce((n, [, r]) => n + Math.max(1, r.lands.length), 0),
      at.length,
      cell,
    )
  for (const [id, r] of jobs) {
    const moments = r.lands.length ? r.lands : [Math.round(r.over / 2)],
      said: Hits = { lands: r.lands, over: r.over, gaps: [], feet: 9 }
    out[id] = said
    run(side, id, o, (t, m, before) => {
      const hits = moments.flatMap((l, i) => at.flatMap((x, c) => (l + x === t ? [[i, c, x]] : [])))
      if (before) return hits.length
      if (moments.includes(t)) said.gaps.push(measure(m, side))
      said.feet = Math.min(said.feet, feet(world.cast[side]))
      for (const [i, c, x] of hits)
        put(c, row + i, label(kit, id, side, o, `${x > 0 ? '+' : ''}${x} f${m.f[side].f.toFixed(0)}`))
    })
    row += moments.length
  }
  return out
}
const whole = async (
  kit: string,
  foe: string,
  list: string[],
  { side = 0, every = STEP, cols = 9, rows = 2, cell = 173, ...o }: Whole = {},
) => {
  const out: Record<string, Timing & { low: number }> = {}
  await ready(kit, foe, side)
  clear(list.length * rows, cols, cell)
  for (const id of list) {
    let low = 9
    const r = run(side, id, o, (t, m, before) => {
      const n = t / every,
        on = t % every === 0 && n < cols * rows
      if (before) return on
      low = Math.min(low, feet(world.cast[side]))
      if (on && t) put(n % cols, row + Math.floor(n / cols), label(kit, id, side, o, `f${m.f[side].f.toFixed(0)}`))
    })
    out[id] = { ...r, low }
    row += rows
  }
  return out
}
Object.assign(window, { blows, whole, eye: (o: Partial<typeof eye>) => Object.assign(eye, o) })
window.ready = (async () => {
  const first = (ask.get('pair') || 'sable,mako').split(',')
  world = await createWorld({ canvas, quality: ask.get('quality') || 'high', pair: first })
  ids = first
  game = createGame({
    world,
    ui: hiddenUI(),
    audio: silent,
    events,
    input: controls(held),
  })
  world.size(400, 400, 1)
  game.begin({ who: ids })
  game.match.start(1)
  game.match.fight()
  step(true)
  Object.assign(window, { world, game })
  return true
})()
