// The flow of a match: time, rounds, slow motion, and who hears about what.
import { Match, DT } from '../sim/match.js'
import { createInput } from './input.js'
import { createAI } from './ai.js'
import { createCinema } from '../cinema/index.js'

const POWER = { light: .35, solid: .6, heavy: 1, crush: 1.2, lash: .4 }

export function createGame({ world, ui, audio, events, input = createInput(), players = 1, cinema = createCinema({ world, events }) }) {
  const m = new Match(world.cast[0].who, world.cast[1].who, events), brains = [createAI(11), createAI(5)], slow = { k: 1, to: 1, hold: 0, back: 4 }
  // cinema hears supers and throws by itself; finishers, entrances and win poses: cinema.play(id, side, m)
  let left = 0, wait = 0; input.together = players < 2
  events.on('finisher', (e) => { if (cinema.has(e.id)) cinema.play(e.id, e.side, m).then(() => m.phase === 'finisher' && m.finished()) })
  const slowTo = (k, hold, back) => { slow.k = slow.to = k; slow.hold = hold; slow.back = back }
  events.on('hit', (e) => { const p = POWER[e.kind] || .5; world.fx.hit({ ...e, z: .1, power: p, who: m.f[e.side].who }); world.cast[e.side].body.hurt({ at: [e.x, e.y, 0], dir: e.dir || 1, power: p, kind: e.kind }); if (p > .5) world.director.blow(e.dir || 1, p) })
  events.on('block', (e) => world.fx.block({ ...e, who: m.f[e.side].who })); events.on('parry', (e) => world.fx.parry(e))
  events.on('slam', (e) => { world.fx.slam(e); world.stage.slam(e); world.director.quake(e.power) }); events.on('wall', (e) => { world.fx.wall({ ...e, power: 1 }); world.stage.wall({ side: e.dir, y: e.y, power: 3 }); world.director.quake(1) })
  events.on('land', (e) => world.fx.dust({ x: e.x, z: 0, dir: 0, power: e.heavy ? 1 : .4, kind: 'land' })); events.on('dash', (e) => world.fx.dust({ x: e.x, z: 0, dir: -e.dir, power: .6, kind: 'dash' })); events.on('burst', (e) => world.fx.burst(e))
  events.on('combo', (e) => ui.hud.combo(e.side ? 'p2' : 'p1', e.hits, e.dmg)); events.on('slow', ({ why }) => (why === 'ko' ? slowTo(.12, .9, 1.6) : why === 'counter' ? slowTo(.35, .12, 6) : null))
  const game = {
    match: m, cinema, players, paused: false, demo: false,
    start() { for (const f of m.f) f.wins = 0; m.start(1); world.reset(m); wait = 70 },
    // one picture. real: seconds since the last one
    tick(real) {
      input.update?.(); if (this.paused) return
      if (slow.hold > 0) slow.hold -= real; else slow.k = Math.min(1, slow.k + real * slow.back * (slow.k + .1))
      const held = m.stop > 0 && !cinema.own, pace = held ? 1 : cinema.own ? cinema.pace : slow.k * cinema.pace; left = Math.min(left + real * pace, DT * 5); let steps = 0
      while (left >= DT) {
        left -= DT; if (cinema.own) continue                                 // a scene with its own clock: the rules wait
        steps++
        const read = (i) => (this.demo || i >= this.players ? brains[i].read(m.f[i], m.f[1 - i], m) : input.read(i)); m.step(read(0), read(1))
        if (m.phase === 'ready' && m.p > wait) m.fight()
        if (m.phase === 'finisher' && m.p > 60) m.finished()          // only without its scene, which ends it by itself
        if (m.phase === 'ending' && m.p > 150 && (!m.match || m.done)) { if (m.match) for (const f of m.f) { f.wins = 0; f.meter = 0 } m.start(m.match ? 1 : m.round + 1); world.reset(m) }
      }
      const df = steps ? steps : 0, a = left / DT, side = (f) => ({ who: f.who, name: f.d.name, hp: f.hp / (f.max || 1), meter: f.meter, wins: f.wins })
      const dt = held ? 0 : real * pace; cinema.update(dt, real, m, a); world.update(m, a, dt * 60, dt, real, cinema.over); world.fx.shots(m.shots); void df
      ui.hud.set({ time: m.time / 60, round: m.round, p1: side(m.f[0]), p2: side(m.f[1]) }); world.render()
    },
  }
  return game
}
