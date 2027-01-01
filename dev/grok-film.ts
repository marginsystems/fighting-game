import type { Fighter } from '../src/sim/fighter.ts'
import type { Match } from '../src/sim/match.ts'
import type { Controller } from '../src/game/contracts.ts'
import type { CameraShot } from '../src/cinema/shots.ts'
import type { SceneClip, SceneOverrides } from '../src/cinema/overrides.ts'
import { beginMove } from '../src/sim/attack.ts'
import { keysOf } from '../src/sim/frames.ts'
import { IN } from '../src/sim/limits.ts'
import { createAI } from '../src/game/ai.ts'
import { nearest } from '../src/anim/mocap/apart.ts'
import { limbs } from '../src/anim/mocap/aim.ts'
import { clamp, RAD, type Vec3 } from '../src/math.ts'
import { inspect, initial, type View } from './inspection.ts'
import { install } from '../src/cinema/runner.ts'
import { recorded } from './page.ts'
import { eagerEchoes } from '../src/view/echo.ts'

eagerEchoes()

await window.ready
const { game, world, events } = window
for (const h of world.cast) if (h.mocap) await h.body.inside.preload()
for (let i = 0; i < 400 && world.kindle?.(); i++);

interface Eye {
  yaw?: number
  to?: number
  d?: number
  d1?: number
  y?: number
  pitch?: number
  on?: number
  over?: number
  y1?: number
  dx?: number
}
interface Take {
  pair?: string[]
  x?: number
  gap?: number
  a?: string
  b?: string
  ai?: [number, number, number]
  meter?: number
  hp?: number
  learned?: string[]
  eye?: Eye
  hud?: boolean
  say?: string
  line?: string
  skip?: number
  show?: [clip: string, speed: number]
  title?: boolean
  rate?: number
  hush?: number
  rounds?: number
  scene?: string
  xray?: string
  bare?: boolean
}

const style = document.head.appendChild(document.createElement('style'))
const card = document.body.appendChild(document.createElement('div'))
card.style.cssText =
  'position:fixed;left:0;right:0;bottom:9vh;text-align:center;z-index:60;pointer-events:none;color:#f1f0ed'
const big = card.appendChild(document.createElement('div')),
  small = card.appendChild(document.createElement('div'))
big.style.cssText = 'font:700 3.4vw/1 "LR Display",sans-serif;letter-spacing:.02em;text-shadow:0 .15vw .6vw #000c'
small.style.cssText = 'margin-top:.7vw;font:560 1.45vw/1.2 "LR Text",sans-serif;text-shadow:0 .1vw .4vw #000e'

let hushed = false
const send = events.send.bind(events)
events.send = (name, data) => {
  if (hushed && (name === 'round' || name === 'fight')) return
  send(name, data)
}
let heard: string[] = [],
  log: string[] = [],
  frame = 0,
  landed: { by: number; move: string }[] = []
events.on('hit', (e) => {
  heard.push(`${frame} hit ${e.by} ${e.move} ${e.dmg}${e.counter ? ' counter' : ''}`)
  landed.push({ by: e.by, move: String(e.move) })
})
events.on('block', (e) => heard.push(`${frame} block ${e.by} ${e.move}`))
events.on('parry', (e) => heard.push(`${frame} parry ${e.by} ${e.move} ${e.read ?? ''}`))

type Steps = Generator<number, void, void>
function* hold(k: number, n: number): Steps {
  for (let i = 0; i < n; i++) yield k
}
function* until(test: () => boolean, k = 0, most = 400): Steps {
  for (let i = 0; i < most && !test(); i++) yield k
}
const fwd = (f: Fighter) => (f.face > 0 ? IN.R : IN.L),
  back = (f: Fighter) => (f.face > 0 ? IN.L : IN.R)

function* script(text: string, f: Fighter, o: Fighter, m: Match): Steps {
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const [what, arg = ''] = word.split(':'),
      n = Number(arg)
    if (what === 'w') yield* hold(0, n)
    else if (what === 'go') yield* hold(fwd(f), n)
    else if (what === 'back') yield* hold(back(f), n)
    else if (what === 'duck') yield* hold(IN.D, n)
    else if (what === 'guard') yield* hold(back(f), n)
    else if (what === 'low') yield* hold(back(f) | IN.D, n)
    else if (what === 'near') yield* until(() => Math.abs(f.x - o.x) <= n, fwd(f))
    else if (what === 'dash' || what === 'away') {
      const k = what === 'dash' ? fwd(f) : back(f)
      yield* hold(k, 2)
      yield* hold(0, 2)
      yield* hold(k, 2)
      yield* hold(0, 2)
    } else if (what === 'free') {
      yield 0
      yield* until(() => f.free && !m.cinema)
    } else if (what === 'both') {
      yield 0
      yield* until(() => f.free && o.free && !m.cinema)
    } else if (what === 'is') yield* until(() => f.state === 'attack' && !!f.move?.startsWith(arg))
    else if (what === 'see') yield* until(() => o.state === 'attack' && o.move === arg)
    else if (what === 'shot') yield* until(() => m.shots.some((s) => s.side !== f.side && Math.abs(s.x - f.x) < n))
    else if (what === 'meter') f.meter = n
    else if (what === 'hp') f.hp = f.max * n
    else if (what === 'do') {
      beginMove(m, f, arg)
      yield 0
    } else if (what === 'jump') yield* hold(IN.U | fwd(f), n || 4)
    else if (what === 'up') yield* hold(IN.U, n || 14)
    else if (what === '^') {
      yield* until(() => !!f.landed, 0, 40)
      yield* until(() => f.state !== 'attack', IN.U, 40)
      yield* until(() => f.state === 'jump' && f.y > 0, 0, 30)
      yield* hold(0, n || 0)
    } else {
      const [id, wait] = what.split('@')
      const was = f.count
      yield* hold(keysOf(id, f.face), 2)
      yield* until(() => f.count !== was && f.state === 'attack', 0, 20)
      if (wait !== undefined) {
        yield* until(() => !!f.landed || f.free, 0, 60)
        yield* hold(0, Math.max(1, Number(wait)))
      }
    }
  }
}
function hand(text: string): Controller {
  let run: Steps | null = null
  return {
    read(f, o, m) {
      if (m.phase !== 'fight') return 0
      run ||= script(text, f, o, m)
      const next = run.next()
      return next.done ? 0 : next.value
    },
  }
}

const draw = world.render.bind(world)
let rate = 1,
  fade = 1e9,
  speed = 1,
  shown: SceneClip | null = null
function title(on: boolean) {
  card.style.cssText =
    'position:fixed;z-index:60;pointer-events:none;color:#f1f0ed;' +
    (on
      ? 'left:6vw;bottom:14vh;text-align:left'
      : 'left:0;right:0;bottom:0;padding:6vh 0 3.2vh;text-align:center;background:linear-gradient(transparent,rgba(8,7,6,.72))')
  big.style.fontSize = on ? '10vw' : '3.2vw'
  small.style.fontSize = on ? '2vw' : '1.6vw'
}
let eye: Eye | null = null,
  focus = 0,
  view: CameraShot = initial(),
  lensWas = { ...world.post.lens }
function aim(cut = false) {
  if (!eye) return
  const [p, q] = game.match.f,
    want = eye.on === undefined ? (p.x + q.x) / 2 : game.match.f[eye.on].x
  focus = cut ? want : focus + (want - focus) * 0.08
  const u = clamp(frame / (eye.over || 180)),
    s = u * u * (3 - 2 * u),
    yaw = ((eye.yaw ?? 0) + ((eye.to ?? eye.yaw ?? 0) - (eye.yaw ?? 0)) * s) * RAD,
    d = (eye.d ?? 5) + ((eye.d1 ?? eye.d ?? 5) - (eye.d ?? 5)) * s,
    pitch = (eye.pitch ?? 2) * RAD,
    at: Vec3 = [focus + (eye.dx ?? 0), (eye.y ?? 1.0) + ((eye.y1 ?? eye.y ?? 1.0) - (eye.y ?? 1.0)) * s, 0]
  view = {
    at,
    eye: [
      at[0] + Math.sin(yaw) * Math.cos(pitch) * d,
      at[1] + Math.sin(pitch) * d,
      Math.cos(yaw) * Math.cos(pitch) * d,
    ],
    fov: 32,
    roll: 0,
  }
  world.post.lens.focus = d
  world.post.lens.open = clamp(15 / (d * d + 0.25), 1.6, 13)
}
function tick(show: boolean) {
  if (game.paused) game.flow.resume()
  world.render = show ? draw : () => {}
  aim()
  if (shown) {
    shown.t += speed
    world.update(game.match, 1, 1, 1 / 60, 1 / 60, [shown])
    world.render()
  } else game.tick((1 / 60) * rate)
  world.render = draw
  for (const l of landed) {
    const h = world.cast[l.by],
      e = world.cast[1 - l.by]
    if (!h.mocap || !e.mocap || !h.clip) continue
    const c = h.anim.clips[h.clip]
    if (!c?.strikes.length) continue
    for (const x of [h, e]) x.balls.put(x.body.group.position.x, x.face)
    const n = nearest(h.balls, e.balls, game.match.f[l.by].face, limbs(c, 0))
    if (n) heard.push(`   gap ${l.move} ${(n[0] * 100).toFixed(0)}cm dy ${(n[1] * 100).toFixed(0)}cm`)
  }
  landed = []
}
function hud(on: boolean) {
  style.textContent =
    '#say{display:none!important}' +
    (on ? '#ui .speaker,#ui .hint,#ui .note,#ui .numbers{opacity:0!important}' : '#ui{opacity:0!important}')
}
async function pair(ids: string[]) {
  if (world.cast.map((h) => h.id).join() !== ids.join()) (await world.preparePair(ids))()
}
function release() {
  eye = null
  world.director.stop(0)
  Object.assign(world.post.lens, lensWas)
  world.cast.forEach((h) => (h.body.group.visible = true))
}

let solo: { over: SceneOverrides; t: number } | null = null
const reel = {
  async begin(t: Take) {
    const ids = t.pair || ['grok', 'mako']
    game.cinema.stop(0)
    shown = null
    world.render = () => {}
    for (let i = 0; i < 12; i++) game.tick(0.25)
    world.render = draw
    game.cinema.stop(0)
    release()
    solo = null
    await pair(ids)
    hud(t.hud ?? true)
    big.textContent = t.say || ''
    small.textContent = t.line || ''
    card.style.opacity = '0'
    const hands = t.ai
      ? [createAI({ level: t.ai[1], seed: t.ai[0] * 2 + 1 }), createAI({ level: t.ai[2], seed: t.ai[0] * 7 + 3 })]
      : [hand(t.a || ''), hand(t.b || '')]
    game.begin({ who: ids, hands, rules: { rounds: t.rounds ?? 1e9, finishers: false } })
    const m = game.match
    events.send('replay', { on: true })
    events.send('replay', { on: false })
    hushed = true
    m.start(1)
    m.fight()
    hushed = false
    title(!!t.title)
    const x = t.x ?? 0,
      gap = t.gap ?? 1.2
    m.f.forEach((f, i) => {
      f.x = f.prevX = x + (i ? gap / 2 : -gap / 2)
      f.face = i ? -1 : 1
    })
    m.f[0].meter = t.meter ?? 0
    if (t.hp) m.f[1].hp = m.f[1].max * t.hp
    if (t.learned) m.f[0].learned = [...t.learned]
    world.cast.forEach((h, i) => (h.face = m.f[i].face))
    world.reset(m)
    world.fx.clear(true)
    lensWas = { ...world.post.lens }
    frame = 0
    rate = t.rate ?? 1
    fade = t.hush ?? 1e9
    if (t.eye) {
      eye = t.eye
      aim(true)
      world.director.film(() => view, 0)
    }
    shown = t.show ? { name: t.show[0], t: 0, key: 'show' + t.show[0], blend: 0, y: 0, x: m.f[0].x, face: 1 } : null
    speed = t.show?.[1] ?? 1
    for (let i = 0; i < 20; i++) {
      if (game.paused) game.flow.resume()
      world.update(m, 1, 1, 1 / 60, 1 / 60, shown ? [shown] : [])
    }
    if (t.scene) void game.cinema.play(t.scene, 0, m)
    world.fx.group.visible = !t.bare
    if (t.xray) recorded(world.cast[1]).body.xray(1, t.xray)
    for (let i = 0; i < (t.skip || 0); i++) tick(false)
    heard = []
    log = []
    world.post.motion?.cut()
    return ids
  },
  step(n = 1, show = true) {
    for (let i = 0; i < n; i++) {
      if (show && n > 2 && i === n - 2) world.post.motion?.cut()
      tick(show && i >= n - 2)
      frame++
    }
    card.style.opacity = big.textContent ? String(clamp(frame / 12) * clamp((fade - frame) / 15)) : '0'
    log.push(...heard)
    const now = heard
    heard = []
    const m = game.match
    return {
      frame,
      now,
      state: m.f
        .map((f, i) => {
          const h = world.cast[i],
            x = h.mocap ? h.body.inside : null
          return (
            (f.state === 'attack' ? `${f.id}@${Math.round(f.f)}` : f.state) +
            (x?.amount ? ` x${x.amount.toFixed(1)}` : '') +
            (x && !x.geometry ? ' nogeo' : '') +
            (x?.building ? ' bld' : '')
          )
        })
        .join(' '),
    }
  },
  log: () => log,
  async pose(
    clip: string,
    t: number,
    name: string,
    o: View & { settle?: number; x?: number; face?: number; glow?: number; mood?: string },
  ) {
    await pair(['grok', 'mako'])
    game.cinema.stop(0)
    release()
    hud(false)
    card.style.opacity = '0'
    game.begin({ who: ['grok', 'mako'], hands: [hand(''), hand('')] })
    const m = game.match
    m.start(1)
    m.fight()
    const x = o.x ?? 0,
      face = o.face ?? 1
    const raw = clip.startsWith('g_')
    if (raw)
      install(
        world.cast[0],
        'scene',
        [
          [
            0,
            {
              take: clip,
              keys: [
                [0, 0],
                [400, 200],
              ],
              at: [0, 0, 0],
              melt: 0,
            },
          ],
        ],
        1,
      )
    const over: SceneOverrides = [
      { name: raw ? 'scene' : clip, t: raw ? t * 2 : t, key: 'pose' + clip + t, blend: 0, y: 0, x, face },
      { name: 'idle', t: 0, key: 'away', blend: 0, y: 0, x: x + 4 * face },
    ]
    m.f.forEach((f, i) => {
      f.x = f.prevX = i ? x + 4 * face : x
      f.face = i ? -face : face
    })
    world.reset(m)
    solo = { over, t }
    const h = recorded(world.cast[0])
    for (let i = 0; i < (o.settle ?? 20); i++) world.update(m, 1, 1, 1 / 60, 1 / 60, over)
    view = inspect(h, name, o, x).shot
    world.director.film(() => view, 0)
    const d = Math.hypot(view.eye[0] - view.at[0], view.eye[1] - view.at[1], view.eye[2] - view.at[2])
    world.post.lens.focus = d
    world.post.lens.open = clamp(10 / (d * d + 0.25), 1.2, 8)
    for (let i = 0; i < 3; i++) world.update(m, 1, 1, 1 / 60, 1 / 60, over)
    if (o.mood) {
      h.body.face(o.mood, 1)
      for (let i = 0; i < 30; i++) world.update(m, 1, 1, 1 / 60, 1 / 60, over)
    }
    if (o.glow) h.body.u.uOwn2.value.set(h.body.u.uOwn2.value.x, o.glow, o.glow * 0.3, o.glow)
    world.post.motion?.cut()
    draw()
    draw()
    return view
  },
  turn(name: string, o: View, advance = 1) {
    if (!solo) return
    const first = solo.over[0]
    if (first && !first.tape) first.t += advance
    view = inspect(world.cast[0], name, o).shot
    world.update(game.match, 1, 1, 1 / 60, 1 / 60, solo.over)
    draw()
  },
}
declare global {
  interface Window {
    reel: typeof reel
  }
}
window.reel = reel
