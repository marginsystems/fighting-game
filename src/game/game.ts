import { hullOf, surfaceOf } from '../fx/blows.ts'
import type { GameSession, GameInput } from './contracts.ts'
import type { Memory } from './settings.ts'
import type { Action } from '../ui/contracts.ts'
import type { Cinema } from '../cinema/index.ts'
import { helping } from '../aside/index.ts'
import type { Room } from '../view/line.ts'
import type { Arenas } from './arenas.ts'
import type { Walker } from './roam.ts'
import type { Bout, Controller, GameOptions } from './contracts.ts'
import type { Sender } from '../events.ts'
import type { Fighter } from '../sim/fighter.ts'
import type { Duel } from './online.ts'
import { Match } from '../sim/match.ts'
import { DT, IN } from '../sim/limits.ts'
import { createInput } from './input.ts'
import { createMemory, createBookmark } from './settings.ts'
import { createPace } from './pace.ts'
import { createQuality } from './quality.ts'
import { createRate } from './rate.ts'
import { createPurse, type Purse } from './spent.ts'
import { createShots } from './shots.ts'
import { createHall } from './hall.ts'
import { createBoxes } from './training.ts'
import { createFlow, FINGER } from './flow.ts'
import { createArenas } from './arenas.ts'
import { createCinema } from '../cinema/index.ts'
import { facesMage } from '../cinema/against_mage.ts'
import { CINEMA, CINEMA_RECORDED, FIGHTERS, FREE_RULES } from '../sim/moves.ts'
import { playWith } from '../sim/frames.ts'
import { near } from './roam.ts'
import { reload as again } from '../stage/choice.ts'
import { clamp, lerp } from '../math.ts'

interface Rehearsal {
  brief?: boolean
  room?: Room | null
}

const MOST = 60,
  AT_ONCE = 8
const ROLES: Record<string, string[]> = { ladder: ['YOU', 'CPU'], training: ['YOU', 'CPU'], versus: ['P1', 'P2'] }
const POWER = { light: 0.35, solid: 0.6, heavy: 1, crush: 1.2, lash: 0.4 }
const safe = <T>(fn: () => T): T | undefined => {
  try {
    return fn()
  } catch (e) {
    console.warn('game', e)
  }
}
const told = new Set<string>(),
  keep = (fn: () => void) => {
    try {
      fn()
      return true
    } catch (e) {
      const what = String(e instanceof Error ? e.stack || e.message : e)
        .split('\n', 2)
        .join()
      if (!told.has(what)) {
        told.add(what)
        console.error('game', e)
      }
      return false
    }
  }
const withoutScenes = (): Cinema => ({
  gore: 1,
  active: null,
  own: false,
  pace: 1,
  over: [],
  has: () => false,
  now: () => null,
  play: async () => {},
  update() {},
  skip() {},
  stop() {},
})

export interface Game extends GameSession {
  readonly current: Match | null
  readonly flow: ReturnType<typeof createFlow>
  cinema: Cinema
  demo: boolean
  input: GameInput
  memory: Memory
  readonly pace: number
  start(): void
  warm(said: (share: number) => void, how?: Rehearsal): Promise<void>
  rehearse(said?: (share: number) => void, how?: Rehearsal): Promise<void>
  act: (...args: Action) => void
  beat(real: number): void
  readonly every: number
  readonly spent: Purse
  tick(real: number, gap?: number): void
}
export function createGame({
  world,
  shots: directed,
  ui,
  audio,
  events,
  host = null,
  visit = null,
  input = createInput(),
  memory = createMemory(),
  page = globalThis.document,
  cinema: requested = createCinema({ world, events }),
  bookmark = createBookmark(),
  reload = () => again(),
}: GameOptions): Game {
  const cinema = requested ?? withoutScenes()
  const pace = createPace(),
    { settings } = memory,
    asked = new URLSearchParams(globalThis.location?.search || ''),
    still = asked.has('still'),
    tapped = [0, 0],
    chase: (number | null)[] = [null, null]
  let m: Match | null = null,
    hands: (Controller | null)[] = [null, null],
    finger = 0,
    left = 0,
    heard = 1,
    idle = 0,
    playing = false,
    quiet = 0,
    dirty = true,
    drawn = false,
    stuck = false,
    few = false
  function match(): Match {
    if (!m) throw new Error('A match must begin before it can be played')
    return m
  }
  const wire: Sender = {
    send(name, data) {
      keep(() => events.send(name, data))
    },
  }

  const size = world.size?.bind(world) || (() => {})
  let want: [number, number, number] | null = null,
    tired = false
  const lasts = memory.lasts && bookmark.works
  safe(() => ui.set?.({ light: !!world.light, lasts }))
  const spent = createPurse()
  const rate = createRate(),
    quality = createQuality(
      (k) => {
        if (want) size(want[0], want[1], want[2], k)
        dirty = true
        safe(() => ui.set?.({ size: k }))
      },
      {
        even: !!world.light && input.device === 'touch',
        weak: () => {
          tired = !world.light
          if (tired && lasts) safe(() => ui.set?.({ slow: true }))
        },
      },
    )
  world.size = (w, h, ratio = 1) => {
    want = [w, h, ratio]
    size(w, h, ratio, quality.k)
    dirty = true
  }

  const game = {
    host,
    visit,
    roster: world.roster || ['sable', 'mako'],
    preparePair: world.preparePair,
    cancelPair: world.cancelPair,
    melt: world.melt,
    soon: world.soon,
    settled: () => {
      if (world.light) world.thin?.(0)
    },
    idle: (who: () => string[]) => {
      if (!world.light && world.soon)
        setTimeout(() => {
          if (flow.place === 'title') world.soon?.(who())
        }, 1200)
    },
    get pair() {
      return world.cast.map((h) => h.id || h.who)
    },
    get current() {
      return m
    },
    get match() {
      return match()
    },
    get arenas(): Arenas {
      return arenas
    },
    get flow(): ReturnType<typeof createFlow> {
      return flow
    },
    get free() {
      return !(world.recorded ?? world.mocap)
    },
    cinema,
    bookmark,
    reload,
    paused: false,
    demo: false,
    intro: false,
    input,
    memory,
    get size() {
      return quality.k
    },
    get pace() {
      return pace.k
    },
    start() {
      flow.tell()
      arenas.show()
      if (this.demo || !flow.comeBack(bookmark.was)) flow.go(this.demo ? 'show' : asked.get('go') || 'title')
      if (!this.demo) flow.connectArcade(asked.get('room'))
    },
    begin(o: Bout) {
      if (!o.floor) world.guests?.clear()
      else world.thin?.(world.light ? 0 : 2)
      if ((world.cast[0].id || world.cast[0].who) !== o.who[0]) world.cast.reverse()
      const own = (o.free ?? game.free) ? FREE_RULES : {}
      playWith(own)
      m = new Match(game.pair[0], game.pair[1], wire, {
        scenes: world.mocap === true || facesMage(world.cast) ? CINEMA_RECORDED : CINEMA,
        ...own,
        ...o.rules,
      })
      stuck = false
      hands = o.hands || [null, null]
      left = 0
      tapped.fill(0)
      chase.fill(null)
      pace.reset()
      world.reset(m)
      world.fx.clear(true)
      hall.reset()
      safe(() => ui.hud.fresh?.())
      input.clear?.()
    },
    async warm(said: (share: number) => void, how: Rehearsal = {}) {
      const back = safe(() => world.ahead?.everywhere?.(world.scene))
      try {
        return await this.rehearse(said, how)
      } finally {
        back?.()
        await safe(() => ui.rest?.(false))
      }
    },
    async rehearse(said: (share: number) => void = () => {}, { brief = false, room }: Rehearsal = {}) {
      const breath = () => room?.() ?? new Promise<void>((go) => setTimeout(go)),
        draw = () => {
          world.update(match(), 1, 1, 1 / 60, 1 / 60, cinema.over)
          world.render()
        },
        ahead = world.ahead,
        dry = (f: () => void | Promise<void>, noted = () => true) => safe(() => ahead?.dry(f, noted))
      let n = 0
      const effects = () => world.gl && world.fx.warm?.(world.gl, world.scene, world.director.cam),
        marks = () =>
          world.cast.forEach(({ body }) => {
            if ('wounds' in body) body.wounds?.warm?.(true)
          })
      let fit = () => {}
      const turn = new Promise<void>((go) => (fit = go)),
        looked = Promise.allSettled(
          (brief ? [] : world.cast).map(async ({ body }) => {
            if (!('inside' in body) || !body.inside?.preload) return
            const { inside } = body
            await inside.preload(12, async () => {
              if (!(await helping())) await turn
            })
            inside.warm(true)
            try {
              await dry(draw, () => false)
            } finally {
              inside.warm(false)
            }
          }),
        )
      this.begin({ who: asked.has('pair') ? game.pair : world.cast.map((c) => c.who) })
      match().start(1)
      size(480, 270, 1, 0.9)
      await safe(() => ui.rest?.(true))
      await dry(draw)
      said(0.04)
      await breath()
      await dry(marks)
      await dry(effects)
      said(0.07)
      const early = ahead?.debts?.splice(0) ?? []
      await dry(
        () =>
          cinema.warm?.(match(), async (k: number) => {
            draw()
            if (++n % 6 === 0) {
              said(0.07 + 0.05 * k)
              await breath()
            }
          }),
        () => !!cinema.now(),
      )
      ahead?.debts?.push(...early)
      said(0.12)
      await room?.(0)
      await safe(() => ui.rest?.(false))
      const shown = safe(() => ui.warm?.()),
        letters = Promise.allSettled([safe(() => ui.letters?.())])
      fit()
      let alone = false
      const ready = Promise.resolve(shown)
        .catch(() => {})
        .then(() => {
          alone = true
        })
      safe(() => ahead?.lamps(world.scene, world.director.cam))
      await safe(() =>
        ahead?.ready(
          (k: number) => said(0.12 + 0.5 * k),
          null,
          16,
          () => {
            if (!alone) return false
            draw()
          },
          room,
        ),
      )
      await Promise.resolve(safe(draw))
      said(0.64)
      await breath()
      await Promise.resolve(safe(marks))
      await Promise.resolve(safe(effects))
      said(0.68)
      await breath()
      for (const one of await looked)
        if (one.status === 'rejected') console.warn('a finisher without a look inside:', one.reason)
      await safe(() => ahead?.ready(null, null, 16))
      if (!brief) {
        for (let i = 0; i < 8; i++) {
          await Promise.resolve(safe(effects))
          if (!safe(() => ahead?.some(draw, AT_ONCE)) && !ahead?.behind) break
          await breath()
        }
        for (let i = 0; i < MOST && safe(() => world.open?.()); i++) {
          said(0.68 + (0.24 * i) / MOST)
          await breath()
        }
      }
      await ready
      await shown
      const [words] = await letters
      if (words.status === 'rejected') throw words.reason
      safe(() => ui.hud.gone?.())
      said(1)
      ahead?.playing?.()
      if (brief) world.deepen?.()
      world.harden?.().catch((error: unknown) => console.warn('Preparing effects', error))
      world.stage.reset?.()
      m = null
    },
    async alone() {
      const { guests } = world
      if (!guests?.live?.size) return
      for (let i = 0; i < 12 && guests.live.size; i++) await new Promise((go) => setTimeout(go, 80))
      if (world.light) guests.drop()
      else guests.clear()
    },
    tap(side: number, bit: number) {
      tapped[side] |= bit
    },
    act: (...args: Action) => flow.act(...args),
    spent,
    beat(real: number) {
      quality.beat(real)
      spent.add('turn', real * 1000)
    },
    get every() {
      return quality.every
    },
    tick(real: number, gap = real) {
      if (!m) return
      const { place, kind } = flow
      world.room =
        this.paused || place !== 'fight'
          ? 2
          : kind === 'training' || ['off', 'ready', 'between'].includes(m?.phase)
            ? 1
            : 0
      world.hold?.(
        !this.paused && (place === 'names' || (place === 'fight' && kind !== 'training' && kind !== 'world')),
      )
      const blind = !still && quality.looking
      keep(() => input.update?.())
      if (still) keep(() => ui.update?.(real))
      else
        quality.tick(
          gap,
          this.paused || !m || ['off', 'ready', 'between'].includes(m.phase),
          !!world.awaited || !!arenas.wish || (world.laying > 0 && world.room !== 0),
        )
      if (
        !still &&
        !flow.net &&
        !this.paused &&
        ++quiet % 2 === 0 &&
        (flow.place === 'names' || (flow.place === 'fight' && m?.phase === 'between'))
      )
        safe(() => world.kindle?.((draw) => !!cinema.blot?.(draw)))
      if (tired && this.flow?.place === 'title') {
        tired = false
        safe(() => ui.toast?.('Slow? Settings has a light picture', 4))?.catch((error: unknown) =>
          console.warn('Slow frame warning', error),
        )
      }
      if (!still) {
        const plays = !this.paused && flow.place === 'fight',
          n = rate.tick(gap, plays)
        if (!plays || !playing) spent.take()
        playing = plays
        if (n != null) safe(() => ui.set?.({ ran: rate.ran }))
        if (n != null) {
          const where = spent.take()
          if (settings.rate) safe(() => ui.rate?.(n, where))
        }
        if (flow.place === 'names') rate.clear()
      }
      visit?.tick(!this.paused && flow.playing && m?.phase === 'fight', this.paused || flow.place !== 'fight')
      if (this.paused) {
        finger = 0
        keep(() => flow.update(real))
        keep(signs)
        if (dirty || ++idle % 12 === 0) {
          dirty = false
          keep(() => (flow.strolls ? stroll(0, 0) : world.update(match(), left / DT, 0, 0, 0, cinema.over)))
          const from = performance.now()
          keep(() => world.render())
          spent.add('draw', performance.now() - from)
        }
        return
      }
      keep(() => flow.clock(real))
      if (flow.place === 'names') {
        const keys = input.read(0) | input.read(1) | finger
        finger = 0
        keep(() => flow.hurry(keys, real))
      } else if (cinema.own && m.phase !== 'off') {
        const keys = input.read(0) | input.read(1) | finger
        finger = 0
        keep(() => flow.hurry(keys, real))
      }
      const net = flow.net
      const held = m.stop > 0 && !cinema.own,
        bent = held ? 1 : pace.update(real),
        k = net ? 1 : flow.lesson ? flow.lesson.speed : held ? 1 : cinema.own ? cinema.pace : bent * cinema.pace
      left = Math.min(left + real * k, DT * 5)
      if (!stuck && !keep(net ? () => onlineSteps(net, real) : steps)) {
        stuck = true
        if (flow.place !== 'title') keep(() => flow.title())
      }
      if (Math.abs(k - heard) > 0.02 || (k === 1 && heard !== 1)) {
        heard = k
        safe(() => audio.slow?.(k))
      }
      const dt = m.stop > 0 && !cinema.own ? 0 : real * k
      const side = (f: Fighter) => {
        const m = match()
        const role = m.online ? (f.side === flow.side ? 'YOU' : 'RIVAL') : ROLES[flow.kind ?? '']?.[f.side]
        const key =
          f.meter >= 3 && role && role !== 'CPU' && role !== 'RIVAL'
            ? input.label(m.online ? 0 : f.side, 'T', input.deviceFor?.(m.online ? 0 : f.side))
            : ''
        const picked = world.cast[f.side].id || f.kit
        return {
          who: picked,
          name: FIGHTERS[picked]?.name ?? f.d.name,
          hp: f.hp / (f.max || 1),
          meter: f.meter,
          wins: Math.min(f.wins, 9),
          role,
          key,
        }
      }
      keep(() => arenas.update())
      keep(() => flow.update(real))
      keep(() => hall.update(real, match()))
      keep(() => cinema.update(dt, real, match(), left / DT))
      keep(() => {
        if (world.director) world.director.aside = flow.place === 'title' ? 1 : 0
        world.others = flow.others
        if (world.guests) {
          if (!world.light) few = quality.k < 0.85 || (few && quality.auto)
          world.guests.most = world.light ? 1 : few ? 2 : 4
        }
        if (flow.strolls) return stroll(dt, real)
        world.update(match(), left / DT, dt * 60, dt, real, cinema.over)
        const current = match()
        world.fx.shots(current.shots, current.stop > 0 ? 1 : left / DT)
      })
      keep(signs)
      keep(() => {
        const m = match()
        ui.hud.set({
          time: m.time == null ? m.limit : m.time / 60,
          round: m.round || 1,
          training: m.training,
          localSide: m.online ? flow.side : 0,
          p1: side(m.f[0]),
          p2: side(m.f[1]),
        })
      })
      safe(() => audio.update?.(match(), real, world.stage))
      if (!blind || !drawn) {
        drawn = true
        const from = performance.now()
        keep(() => world.render())
        spent.add('draw', performance.now() - from)
      }
      keep(() => boxes.draw(match()))
    },
  }
  function controls(i: number) {
    const m = match()
    const f = m.f[i],
      foe = m.f[1 - i]
    if (hands[i]) return hands[i].read(f, foe, m) | tapped[i]
    let keys = input.read(i) | tapped[i]
    if (m.phase === 'fight' && f.def?.chase && f.landed === 'hit' && foe.state === 'float' && !(keys & IN.D)) {
      if (m.stop > 0 && keys & IN.U) chase[i] = f.count
      if (chase[i] === f.count) keys |= IN.U
    } else chase[i] = null
    if (!m.stop) chase[i] = null
    return keys
  }
  function onlineSteps(net: Duel, real: number) {
    const side = flow.side
    net.input(input.active ? input.read(0) | tapped[side] : 0)
    tapped.fill(0)
    finger = 0
    left =
      DT *
      net.read(real, (a: number, b: number) => {
        const m = match()
        flow.step(m, a, b)
        flow.record(a, b)
        m.step(a, b)
        flow.after(m)
      })
  }
  function steps() {
    while (left >= DT && !game.paused) {
      const m = match()
      left -= DT
      if (cinema.own && m.phase !== 'off') continue
      const player = flow.player
      let a: number, b: number
      if (player) {
        flow.step(m, 0, 0)
        ;[a, b] = player.keys()
      } else {
        a = controls(0)
        b = controls(1)
        if (flow.lesson) [a, b] = flow.lesson.inputs(a)
        if (flow.strolls) {
          a = flow.stroll(a)
          b = 0
        }
        tapped.fill(0)
        flow.step(m, a | finger, b)
        finger = 0
        flow.record(a, b)
      }
      m.step(a, b)
      flow.after(m)
    }
  }
  let previous: Walker | undefined
  function stroll(dt: number, real: number) {
    const { me } = flow,
      { was } = me,
      a = clamp(left / DT)
    const here = previous ? Object.assign(previous, me) : (previous = { ...me })
    for (const k of ['x', 'y', 'z'] as const) here[k] = lerp(was[k], me[k], a)
    here.yaw = was.yaw + near(was.yaw, me.yaw) * a
    world.wander(match(), here, a, dt * 60, dt, real)
    world.fx.shots([], 1)
  }
  function signs() {
    const d = flow.meets ? flow.look() : null
    if (!ui.floor) return
    if (d)
      for (const g of d.tags) {
        const p = world.guests?.head(g.g) || [0, 1.95, -2]
        g.at = world.director.toScreen(p[0], p[1], p[2])
      }
    ui.floor(d, input.device)
  }
  const boxes = createBoxes((x, y) => world.director.toScreen(x, y)),
    shots = directed ?? createShots(world.director),
    hall = createHall({
      events,
      crowd: (name, amount) =>
        safe(() => {
          if ('crowd' in world.stage) world.stage.crowd(name, amount)
        }),
    })
  const face = (side: number) => {
    const p = world.where?.(side, 'head')
    if (!p) return
    const [x, y] = world.director.toScreen(p[0], p[1] + 0.08, p[2])
    if (x > 0 && x < 1 && y > 0 && y < 1) return x
  }
  const flow = createFlow({ game, ui, audio, events, input, memory, shots, boxes, cinema, face })
  if (ui) ui.onAction = flow.act
  const arenas = createArenas({
    world,
    cinema,
    audio,
    ui,
    match: () => m,
    free: () => ['title', 'select', 'names', 'lobby'].includes(flow.place) && !cinema.own && !cinema.active,
  })

  const LOUD = { master: ['master'], music: ['music'], effects: ['hits', 'place', 'crowd'], voices: ['voices'] },
    apply = (key: string) => {
      if (key === 'master' || key === 'music' || key === 'effects' || key === 'voices')
        for (const group of LOUD[key]) safe(() => audio.volume?.(group, settings[key]))
      else if (key === 'camera') world.director.calm = settings.camera
      else if (key === 'quality') quality.choose(settings.quality)
      else if (key === 'rate') {
        if (!settings.rate) safe(() => ui.rate?.(null))
      } else if (key === 'rumble') input.rumble = settings.rumble
      else if (key === 'hints') flow.hints.on = settings.hints && flow.teaches()
      else if (key === 'blood') {
        world.blood = settings.blood
        world.fx?.gore?.(settings.blood)
        cinema.gore = settings.blood ? 1 : 0
      }
    }
  if (!settings.sound) safe(() => audio.setMuted?.(true))
  for (const k of [...Object.keys(LOUD), 'camera', 'quality', 'blood']) apply(k)
  memory.on(apply)

  world.listen?.(events)
  events.on('hit', (e) => {
    const m = match()
    const p = POWER[e.kind] ?? 0.5,
      attacker = m.f[e.by]
    const stormReady =
      m.phase === 'fight' &&
      e.move === 'C' &&
      attacker?.kit === 'ranger' &&
      attacker.links === 3 &&
      attacker.landed === 'hit' &&
      !m.shots.some((s) => s.side === e.by && !s.gone && !s.ball)
    world.fx.hit({
      ...e,
      stormReady,
      seer: attacker?.kit === 'grok' && !e.scene && e.move !== 'shot',
      what: surfaceOf(world.cast[e.side], e.level),
      z: e.z ?? 0.1,
      power: p,
      who: m.f[e.side].d.presentation ?? m.f[e.side].who,
      presentation: m.f[e.by]?.d.presentation,
    })
    world.cast[e.side].body.hurt({ at: [e.x, e.y, 0], dir: e.dir || 1, power: p, kind: e.kind })
    if (p > 0.5) world.director.blow(e.dir || 1, p)
    input.shake?.(e.side, p * 0.8, p, 60 + p * 110)
    if (p > 0.5) input.shake?.(e.by, p * 0.3, p * 0.5, 50)
  })
  events.on('block', (e) => {
    const m = match()
    world.fx.block({
      ...e,
      what: hullOf(world.cast[e.side]),
      who: m.f[e.side].d.presentation ?? m.f[e.side].who,
      presentation: m.f[e.by]?.d.presentation,
    })
    input.shake?.(e.side, 0.1, 0.35, 45)
  })
  events.on('parry', (e) =>
    world.fx.parry({ ...e, presentation: e.by === undefined ? undefined : match().f[e.by]?.d.presentation }),
  )
  events.on('hit', (e) => {
    if (!e.scene && !e.last) world.director.combo?.(e.combo || 0, e.dir || 1)
  })
  events.on('slam', (e) => {
    world.fx.slam(e)
    world.stage.slam(e)
    world.director.quake(e.power)
  })
  events.on('wall', (e) => {
    world.fx.wall({ ...e, power: 1 })
    world.stage.wall({ side: e.dir, y: e.y, power: 3 })
    world.director.quake(1)
  })
  events.on('petrify', (e) => {
    world.director.quake(0.35)
    input.shake?.(e.side, 0.5, 0.8, 170)
  })
  events.on('crumble', (e) => {
    if (/^(body|touched|shot)$/.test(e.why)) world.director.quake(0.3)
  })
  events.on('appear', (e) => input.shake?.(e.side, 0.15, 0.4, 60))
  events.on('land', (e) => world.fx.dust({ x: e.x, z: 0, dir: 0, power: e.heavy ? 1 : 0.4, kind: 'land' }))
  events.on('dash', (e) => world.fx.dust({ x: e.x, z: 0, dir: -e.dir, power: 0.6, kind: 'dash' }))
  events.on('burst', (e) => world.fx.burst(e))
  events.on('shot', (e) => world.fx.shoot?.(e))
  if (!cinema.scenes) {
    events.on('hit', (e) => {
      if ((e.counter || e.kind === 'crush') && e.dmg && !e.last)
        world.director.lean?.({ x: e.x, y: e.y, power: e.counter ? 1 : 0.7, time: 0.28, dir: e.dir || 0 })
    })
    events.on('ko', (e) => {
      if (e.double) return
      const m = match()
      if (e.match && m.finishers) world.director.lean?.({ x: e.x, y: e.y, power: 1.5, time: 1.1, dir: 0 })
      else
        world.director.knock?.({
          body: () => {
            const f = m.f[e.side]
            return [f.x, f.y + 0.8]
          },
          dir: m.f[e.side].hitDir || 1,
          time: 2.6,
        })
    })
  }
  events.on('combo', (e) => ui.hud.combo(e.side ? 'p2' : 'p1', e.hits, e.dmg))
  events.on('slow', ({ why }) => pace.bend(why))

  const win = globalThis.window,
    lost = () => {
      if (flow.net) {
        input.clear()
        flow.net.input(0)
      } else flow.pause()
    }
  input.on?.('pause', () => (cinema.own ? flow.leave() : game.paused ? flow.resume() : flow.pause()))
  win?.addEventListener?.('keydown', (e) => {
    if (e.code === 'Backspace') flow.hints.close()
  })
  win?.addEventListener?.('pointerdown', () => {
    finger = FINGER
  })
  page?.addEventListener?.('visibilitychange', () => {
    if (page.hidden) {
      flow.hide()
      lost()
    } else flow.wake()
  })
  win?.addEventListener?.('online', () => flow.wake())
  win?.addEventListener?.('pagehide', () => {
    flow.hide()
    if (flow.connected) flow.title()
    else lost()
  })
  if (!still) win?.addEventListener?.('blur', () => (flow.meets ? input.clear() : lost()))
  world.gl?.domElement?.addEventListener?.('webglcontextlost', lost)
  if (globalThis.window) window.replay = (tape) => flow.loadReplay(tape ?? flow.tape)
  return game
}
