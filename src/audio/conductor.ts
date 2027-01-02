import type { EventName, AnyEvent } from '../events.ts'
import type { Match } from '../sim/match.ts'
import type { AudioEvents, Handlers, SoundEvent } from './contracts.ts'
import type { Desk, PlayOptions } from './mixer.ts'
import type { MenuData } from './menus.ts'
import type { SoundStage } from './place.ts'
import type { Place } from './place.ts'
import type { Crowd } from './crowd.ts'
import { activeStage, arenaOnly, needsMachine } from '../stage/choice.ts'
import { createFight, soundOf } from './fight.ts'
import { createPlace, outdoors } from './place.ts'
import { createMusic } from './music.ts'
import { createCrowd } from './crowd.ts'
import { createFlock } from './flock.ts'
import { createVoice } from './voice.ts'
import { createScene } from './scene.ts'

interface Speaker {
  who?: string
  presentation?: string
  side: number
}
function knows(e: AnyEvent): e is Speaker {
  return (
    (('who' in e && !!e.who) || ('presentation' in e && !!e.presentation)) &&
    'side' in e &&
    (e.side === 0 || e.side === 1)
  )
}
const SLOW: Record<string, [pace: number, hold: number, back: number]> = {
  ko: [0.13, 0.85, 0.75],
  counter: [0.2, 0.42, 0.32],
  read: [0.3, 0.2, 0.28],
  known: [0.24, 0.3, 0.32],
  super: [0.55, 0.05, 0.35],
  last: [0.15, 0.5, 0.45],
  finish: [0.3, 0.5, 0.6],
}

export interface StageSound {
  fight: ReturnType<typeof createFight>
  music: ReturnType<typeof createMusic>
  voice: ReturnType<typeof createVoice>
  scene: ReturnType<typeof createScene>
  M: Desk
  readonly place: Place
  readonly crowd: Crowd
  start(t: number): void
  arena(t: number): void
  song(name: string | null, t: number): void
  menu(what: string, d: MenuData | undefined, t: number): void
  say(name: string, t: number): void
  slow(k: number, t: number): void
  hear: <K extends EventName>(name: K, e: AudioEvents[K], t: number) => void
  update(m: Match | null, t: number, stage?: SoundStage): void
}

const quietCrowd = (): Crowd => ({
  start() {},
  say() {},
  mood: 0,
  singing: 0,
  hear() {},
  update() {},
})

export function createStageSound(M: Desk): StageSound {
  const fight = createFight(M),
    music = createMusic(M),
    around = () => {
      place = createPlace(M)
      crowd = outdoors(M) ? createFlock(M, place) : activeStage() === 'crossing' ? quietCrowd() : createCrowd(M, music)
    }
  let place: Place, crowd: Crowd
  around()
  const voice = createVoice(M, fight),
    scene = createScene(M, fight, voice, { say: (...a: Parameters<Crowd['say']>) => crowd.say(...a) }),
    parts = () => [music, crowd, voice]
  let steered = false,
    pace = 1,
    away = false
  const handlers: Handlers = fight.on
  function dispatch<K extends EventName>(name: K, e: AudioEvents[K], t: number) {
    handlers[name]?.(e, t)
  }
  function hear<K extends EventName>(name: K, e: AudioEvents[K], t: number): void
  function hear(...event: SoundEvent) {
    const [name, e, t] = event
    if (knows(e)) fight.cast[e.side] = soundOf(e)
    if (name === 'finisher' && needsMachine(e.id) && arenaOnly(activeStage() ?? 'foundry')) {
      scene.hear('cinemaEnd', e, t)
      music.first = 0
      music.hear(...event)
      crowd.hear(...event)
      return
    }
    if (!scene.hear(...event) && !(name === 'ko' && scene.on)) dispatch(name, e, t)
    if (name === 'finisher') music.first = scene.first
    for (const p of parts()) p.hear(...event)
    if (name === 'slow' && SLOW[e.why] && !(steered && e.why !== 'super')) {
      const [k, hold, back] = SLOW[e.why],
        at = t + (e.why === 'super' ? 0 : 0.05)
      M.pace(k, at, 0.08)
      M.pace(1, at + hold, back)
    }
    if (name === 'super')
      for (const [g, db] of [
        ['place', -14],
        ['crowd', -10],
        ['music', -9],
        ['body', -8],
      ] as const)
        M.duck(g, db, t, 0.55, 0.5)
  }

  const S = {
    fight,
    music,
    voice,
    scene,
    M,
    get place() {
      return place
    },
    get crowd() {
      return crowd
    },
    start(t: number) {
      place.start(t)
      crowd.start(t)
    },
    arena(t: number) {
      for (const h of M.live) if (h.group === 'place' || h.group === 'crowd') M.stop(h, t, 1.4)
      around()
      fight.lay()
      S.start(t)
    },
    song(name: string | null, t: number) {
      music.ask(name, t)
      if (away !== (name === 'menu')) {
        away = !away
        M.away(away, t)
        voice.mute(away)
      }
    },
    menu(what: string, d: MenuData = {}, t: number) {
      const ui = (name: string, o?: PlayOptions) => M.play(name, { at: t, group: 'ui', ...o })
      if (what === 'move') ui('ui_move', { rate: 0.96 + M.r() * 0.08 })
      else if (what === 'ok') ui('ui_ok')
      else if (what === 'back') ui('ui_back')
      else if (what === 'look' && d.who === 'ranger')
        ui('sparks', { db: -8, rate: 1.48, high: 1100, pan: -0.25, last: 0.33, fall: 0.15 })
      else if (what === 'look') ui(d.who === 'mako' ? 'chain' : 'slide', { db: d.who === 'mako' ? -7 : 2, pan: -0.25 })
      else if (what === 'screen') {
        if (d.name === 'pause') ui('ui_ok', { db: -3 })
        else if (d.name === 'title' || d.name === 'select') ui('whip', { db: -10 })
      } else if (what === 'versus') {
        ui('whoosh_heavy', { pan: -0.8, to: -0.1 })
        ui('whoosh_heavy', { at: t + 0.09, pan: 0.8, to: 0.1 })
        ui('ui_start', { at: t + 0.27 })
        voice.names(d.names ?? [], t + 0.34)
      }
    },
    say(name: string, t: number) {
      voice.call(name, t)
    },
    slow(k: number, t: number) {
      steered = true
      if (scene.runs && k < 1) k = 1 - (1 - k) * 0.35
      if (Math.abs(k - pace) < 0.015 && k !== 1) return
      if (k === pace) return
      const at = pace - k > 0.3 ? t + 0.04 : t
      pace = k
      M.pace(k, at, k < 1 ? 0.06 : 0.12)
    },
    hear,
    update(m: Match | null, t: number, stage?: SoundStage) {
      place.machines(stage, t, fight.centre, scene.on)
      place.run(t + 0.4)
      if (m) fight.steps(m, t, stage)
      scene.update(m, t)
      for (const p of parts()) p.update(m, t)
    },
  }
  return S
}
