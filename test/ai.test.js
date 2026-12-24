// The computer opponent: the same seed gives the same fight, it never sees sooner than a person, better levels win, no trick beats it for ever.
import test from 'node:test'
import assert from 'node:assert/strict'
import { Match, IN } from '../src/sim/match.js'
import { createAI, STYLES, LEVELS } from '../src/game/ai.js'
import { duel } from './duel.js'

const { L, R, U, D, A, B, C, G, S } = IN, foe = (who) => (who === 'sable' ? 'mako' : 'sable')
const wins = (n, a, b) => { let w = 0; for (let i = 0; i < n; i++) if (duel({ ...a, seed: i * 2 + 1 }, { ...b, seed: i * 7 + 3 }).winner === 0) w++; return w / n }

test('a plain number is a seed, and it plays without being told about the match', () => {
  const keys = (...o) => { const m = new Match('sable', 'mako', { send() {} }), ai = createAI(...o), out = []; m.start(1); m.fight(); for (let i = 0; i < 1500 && m.phase === 'fight'; i++) { const k = o[1] ? ai.read(m.f[0], m.f[1]) : ai.read(m.f[0], m.f[1], m); out.push(k); m.step(k, i % 5 < 2 ? A : i % 160 < 40 ? L : 0) } return out }          // the other one walks in and never stops pressing
  assert.deepEqual(keys(9), keys({ seed: 9 })); assert.deepEqual(keys(9, true), keys(9)); assert.notDeepEqual(keys(9), keys(10))
})
test('the same seed plays the same fight, another seed another one', () => {
  const run = (seed) => { let sum = 7; duel({ who: 'sable', level: 4, seed }, { who: 'mako', level: 4, seed: seed + 9 }, { watch: (m) => { for (const f of m.f) sum = (Math.imul(sum, 31) + Math.round(f.x * 1e4) + f.hp) | 0 } }); return sum }
  assert.equal(run(3), run(3)); assert.notEqual(run(3), run(4))
})
test('it understands what it sees only after a human reaction time', () => {
  // two worlds are the same until something happens in one of them: the computer must go on alike for its whole reaction time.
  // special: the other one uses a move from afar (Sable's flying blade, Mako's blow into the floor); a run would be seen by the place alone. grab: they reach out with G. blade: a blade is simply in the air, with nothing to see before it.
  // often: S again, after it has met it ten times
  const PRESS = { special: S, grab: G, blade: 0, often: S }, press = (sight, who) => PRESS[sight] | (PRESS[sight] === S && foe(who) === 'mako' ? IN.D : 0)
  let seen = 0; for (const sight of Object.keys(PRESS)) for (const who of ['sable', 'mako']) for (let level = 1; level <= 5; level++) for (let seed = 1; seed <= 12; seed++) {
    const world = () => { const m = new Match(foe(who), who, { send() {} }, { training: true }); m.start(1); m.fight(); m.f[0].x = m.f[0].prevX = -2; m.f[1].x = m.f[1].prevX = 2; return { m, ai: createAI({ seed, level }) } }, a = world(), b = world(), at = 2 + seed, sudden = sight === 'blade'; let same = 0, felt = false
    if (sight === 'often') for (let i = 0; i < 900; i++) { const k = i % 90 === 0 ? press('often', who) : 0; for (const w of [a, b]) w.m.step(k, w.ai.read(w.m.f[1], w.m.f[0], w.m)) } for (const w of [a, b]) { w.m.f[0].x = w.m.f[0].prevX = -2; w.m.f[1].x = w.m.f[1].prevX = 2 }
    for (let i = 0; i < at + 60; i++) {
      const ka = a.ai.read(a.m.f[1], a.m.f[0], a.m), kb = b.ai.read(b.m.f[1], b.m.f[0], b.m); if (ka !== kb) { felt = ['hit', 'guard', 'float'].includes(b.m.f[1].state); break }
      if (i === at && sudden) b.m.shots.push({ side: 0, who: foe(who), look: 'blade', x: -1.4, prevX: -1.4, y: 1.2, dir: 1, v: 5, r: .2, t: 0, life: 3, dmg: 60, stop: 6, stun: 20, guard: 15, push: 2, kind: 'solid', level: 'mid', id: 900 })
      if (i > at) same++; a.m.step(0, ka); b.m.step(i === at ? press(sight, who) : 0, kb)
    }
    // two steps less at most: nobody reacts equally fast every time. A blow that lands is felt at once, that is no matter of seeing
    if (!felt) seen++; assert.ok(felt || same >= Math.max(9, LEVELS[level].delay - 2), `${sight}: ${who} level ${level} seed ${seed} knew it after ${same} steps`)
  }
  assert.ok(seen > 280, `only ${seen} of 480 end by seeing, the others by being struck`)
})
test('a higher level wins, with either fighter', () => {
  for (const who of ['sable', 'mako']) for (let level = 2; level <= 5; level++) { const w = wins(40, { who, level }, { who: foe(who), level: level - 1 }); assert.ok(w >= .6, `${who} level ${level} wins only ${Math.round(w * 100)}% against level ${level - 1}`) }
})
test('every way to play ends its matches', () => {
  for (const style of Object.keys(STYLES)) for (const who of ['sable', 'mako']) for (let seed = 1; seed <= 4; seed++) { const m = duel({ who, level: 3, style, seed }, { who: foe(who), level: 3, seed: seed + 50 }); assert.ok(m.match, `${who} ${style}`) }
})

// people who found one thing that works and do nothing else. f, b: toward and away
const TRICKS = {
  jump: (me, o, t, f) => (me.y > 0 ? (me.vy < 1 && t % 3 === 0 ? C : 0) : me.free ? U | f : 0),
  sweep: (me, o, t, f) => (Math.abs(o.x - me.x) > 1.6 ? f : t % 3 === 0 ? D | B : D),
  rush: (me, o, t, f) => (t % 4 === 0 ? f | S : Math.abs(o.x - me.x) > 2.2 ? f : 0),
  throw: (me, o, t, f) => (Math.abs(o.x - me.x) > me.d.throwReach - .05 ? f : t % 3 === 0 ? G : 0),
  shots: (me, o, t, f, b) => (Math.abs(o.x - me.x) < 1.6 ? b : t % 4 === 0 ? S : 0),
  mash: (me, o, t, f) => (Math.abs(o.x - me.x) > 1.5 ? f : t % 5 < 2 ? A : 0),
  heavy: (me, o, t, f) => (Math.abs(o.x - me.x) > 2.1 ? f : t % 5 < 2 ? C : 0),
}
const player = (trick, who) => ({ who, play: (me, o, m) => { const f = o.x > me.x ? R : L; return m.phase === 'fight' ? TRICKS[trick](me, o, m.tick, f, f === R ? L : R) : 0 } })
test('level 5 beats every one-trick player', () => {
  for (const who of ['sable', 'mako']) for (const trick of Object.keys(TRICKS)) { let w = 0; for (let i = 0; i < 12; i++) if (duel(player(trick, who), { who: foe(who), level: 5, seed: i * 7 + 5 }).winner === 1) w++; assert.ok(w >= 7, `${who} wins by ${trick}: ${12 - w} of 12`) }
})
test('level 1 lets a beginner win who only knows one button', () => {
  for (const who of ['sable', 'mako']) { let w = 0; for (let i = 0; i < 12; i++) if (duel(player('mash', who), { who: foe(who), level: 1, seed: i * 7 + 1 }).winner === 0) w++; assert.ok(w >= 8, `${who} won ${w} of 12`) }
})
