// @ts-nocheck
import { activeStage, arenaOnly, needsMachine } from '../stage/choice.ts'
import { createFight, soundOf } from './fight.ts'
import { createPlace, outdoors } from './place.ts'
import { createMusic } from './music.ts'
import { createCrowd } from './crowd.ts'
import { createFlock } from './flock.ts'
import { createVoice } from './voice.ts'
import { createScene } from './scene.ts'

const knows = (e) => (e?.who || e?.presentation) && (e.side === 0 || e.side === 1)
const SLOW = {
  ko: [0.13, 0.85, 0.75],
  counter: [0.2, 0.42, 0.32],
  super: [0.55, 0.05, 0.35],
  last: [0.15, 0.5, 0.45],
  finish: [0.3, 0.5, 0.6],
}

export function createStageSound(M) {
  const fight = createFight(M),
    music = createMusic(M),
    around = () => {
      place = createPlace(M)
      crowd = outdoors(M) ? createFlock(M, place) : createCrowd(M, music)
    }
  let place, crowd
  around()
  const voice = createVoice(M, fight),
    scene = createScene(M, fight, voice, { say: (...a) => crowd.say(...a) }),
    parts = () => [music, crowd, voice]
  let steered = false,
    pace = 1,
    away = false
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
    start(t) {
      place.start(t)
      crowd.start(t)
    },
    arena(t) {
      for (const h of M.live) if (h.group === 'place' || h.group === 'crowd') M.stop(h, t, 1.4)
      around()
      fight.lay()
      S.start(t)
    },
    song(name, t) {
      music.ask(name, t)
      if (away !== (name === 'menu')) {
        away = !away
        M.away(away, t)
        voice.mute(away)
      }
    },
    menu(what, d, t) {
      const ui = (name, o) => M.play(name, { at: t, group: 'ui', ...o })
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
        voice.names(d.names, t + 0.34)
      }
    },
    say(name, t) {
      voice.call(name, t)
    },
    slow(k, t) {
      steered = true
      if (scene.runs && k < 1) k = 1 - (1 - k) * 0.35
      if (Math.abs(k - pace) < 0.015 && k !== 1) return
      if (k === pace) return
      const at = pace - k > 0.3 ? t + 0.04 : t
      pace = k
      M.pace(k, at, k < 1 ? 0.06 : 0.12)
    },
    hear(name, e, t) {
      if (knows(e)) fight.cast[e.side] = soundOf(e)
      if (name === 'finisher' && needsMachine(e.id) && arenaOnly(activeStage())) {
        scene.hear('cinemaEnd', e, t)
        music.first = 0
        music.hear(name, e, t)
        crowd.hear(name, e, t)
        return
      }
      if (!scene.hear(name, e, t) && !(name === 'ko' && scene.on)) fight.on[name]?.(e, t)
      if (name === 'finisher') music.first = scene.first
      for (const p of parts()) p.hear(name, e, t)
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
        ])
          M.duck(g, db, t, 0.55, 0.5)
    },
    update(m, t, stage) {
      place.machines(stage, t, fight.centre, scene.on)
      place.run(t + 0.4)
      if (m) fight.steps(m, t, stage)
      scene.update(m, t)
      for (const p of parts()) p.update(m, t)
    },
  }
  return S
}
