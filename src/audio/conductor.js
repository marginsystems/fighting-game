// Brings the parts of the sound together. Everything takes the time it happens at, so a live fight and a rendered film sound the same.
import { activeStage, arenaOnly, needsMachine } from '../stage/choice.js'
import { createFight, soundOf } from './fight.js'
import { createPlace, outdoors } from './place.js'
import { createMusic } from './music.js'
import { createCrowd } from './crowd.js'
import { createFlock } from './flock.js'
import { createVoice } from './voice.js'
import { createScene } from './scene.js'

// pace, seconds it holds, seconds to come back: as in src/game/pace.js
const knows = (e) => (e?.who || e?.presentation) && (e.side === 0 || e.side === 1)
const SLOW = { ko: [.13, .85, .75], counter: [.2, .42, .32], super: [.55, .05, .35], last: [.15, .5, .45], finish: [.3, .5, .6] }

export function createStageSound(M) {
  const fight = createFight(M), music = createMusic(M), around = () => { place = createPlace(M); crowd = outdoors(M) ? createFlock(M, place) : createCrowd(M, music) }; let place, crowd; around()
  const voice = createVoice(M, fight), scene = createScene(M, fight, voice, { say: (...a) => crowd.say(...a) }), parts = () => [music, crowd, voice]; let steered = false, pace = 1, away = false
  const S = {
    fight, music, voice, scene, M, get place() { return place }, get crowd() { return crowd },
    start(t) { place.start(t); crowd.start(t) },
    // another arena stands there (src/stage/choice.js), and the desk has its sounds: one place sinks away while the next one rises. The music goes on
    arena(t) { for (const h of M.live) if (h.group === 'place' || h.group === 'crowd') M.stop(h, t, 1.4); around(); fight.lay(); S.start(t) },
    // with the menu piece the fight in the picture is only a backdrop: far away, and nobody announces it
    song(name, t) { music.ask(name, t); if (away !== (name === 'menu')) { away = !away; M.away(away, t); voice.mute(away) } },
    // what menus.js heard
    menu(what, d, t) {
      const ui = (name, o) => M.play(name, { at: t, group: 'ui', ...o })
      if (what === 'move') ui('ui_move', { rate: .96 + M.r() * .08 }); else if (what === 'ok') ui('ui_ok'); else if (what === 'back') ui('ui_back')
      else if (what === 'look' && d.who === 'ranger') ui('sparks', { db: -8, rate: 1.48, high: 1100, pan: -.25, last: .33, fall: .15 })
      else if (what === 'look') ui(d.who === 'mako' ? 'chain' : 'slide', { db: d.who === 'mako' ? -7 : 2, pan: -.25 })
      else if (what === 'screen') { if (d.name === 'pause') ui('ui_ok', { db: -3 }); else if (d.name === 'title' || d.name === 'select') ui('whip', { db: -10 }) }
      // two names fly in from both sides and meet, the announcer reads them
      else if (what === 'versus') { ui('whoosh_heavy', { pan: -.8, to: -.1 }); ui('whoosh_heavy', { at: t + .09, pan: .8, to: .1 }); ui('ui_start', { at: t + .27 }); voice.names(d.names, t + .34) }
    },
    say(name, t) { voice.call(name, t) },
    // a scene slows its picture down for long stretches. Its sound sinks only a third as far, so every blow in it keeps its edge
    slow(k, t) { steered = true; if (scene.runs && k < 1) k = 1 - (1 - k) * .35; if (Math.abs(k - pace) < .015 && k !== 1) return; if (k === pace) return; const at = pace - k > .3 ? t + .04 : t; pace = k; M.pace(k, at, k < 1 ? .06 : .12) },          // the crack of a blow that stops time stays bright
    hear(name, e, t) {
      if (knows(e)) fight.cast[e.side] = soundOf(e)
      // The arena camera shows a fall here. Keep the gasp and music hit
      // without calling the machine's name or starting a recorded cue plan.
      if (name === 'finisher' && needsMachine(e.id) && arenaOnly(activeStage())) {
        scene.hear('cinemaEnd', e, t)
        music.first = 0
        music.hear(name, e, t)
        crowd.hear(name, e, t)
        return
      }
      if (!scene.hear(name, e, t) && !(name === 'ko' && scene.on)) fight.on[name]?.(e, t); if (name === 'finisher') music.first = scene.first; for (const p of parts()) p.hear(name, e, t)
      if (name === 'slow' && SLOW[e.why] && !(steered && e.why !== 'super')) { const [k, hold, back] = SLOW[e.why], at = t + (e.why === 'super' ? 0 : .05); M.pace(k, at, .08); M.pace(1, at + hold, back) }      // the crack of the blow stays bright
      if (name === 'super') for (const [g, db] of [['place', -14], ['crowd', -10], ['music', -9], ['body', -8]]) M.duck(g, db, t, .55, .5)
    },
    update(m, t, stage) { place.machines(stage, t, fight.centre, scene.on); place.run(t + .4); if (m) fight.steps(m, t, stage); scene.update(m, t); for (const p of parts()) p.update(m, t) },
  }
  return S
}
