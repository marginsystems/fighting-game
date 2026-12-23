// The rules must hold with any input, and the same input must give the same fight.
import test from 'node:test'
import assert from 'node:assert/strict'
import { Match, IN, EDGE } from '../src/sim/match.js'
import { FIGHTERS } from '../src/sim/moves.js'
import { chance } from '../src/math.js'
import { Clip, makePoses } from '../src/anim/clip.js'
import { Rig } from '../src/anim/rig.js'
import { skeleton as mako } from '../src/fighter/mako/skeleton.js'
import { skeleton as sable } from '../src/fighter/sable/skeleton.js'
import * as M from '../src/anim/mako.js'
import * as S from '../src/anim/sable.js'

const KEYS = [0, IN.L, IN.R, IN.U, IN.D, IN.A, IN.B, IN.C, IN.S, IN.T, IN.G, IN.R | IN.S, IN.L | IN.S, IN.D | IN.S, IN.D | IN.C, IN.D | IN.B, IN.U | IN.R, IN.U | IN.L]
function run(seed, steps = 60 * 100) {
  const r = chance(seed), heard = {}, m = new Match('sable', 'mako', { send: (n) => { heard[n] = (heard[n] || 0) + 1 } }); m.start(1); m.fight(); let a = 0, b = 0, sum = 0
  for (let i = 0; i < steps && m.phase === 'fight'; i++) {
    if (i % 5 === 0) a = KEYS[Math.floor(r() * KEYS.length)]; if (i % 7 === 0) b = KEYS[Math.floor(r() * KEYS.length)]; m.step(a, b)
    for (const f of m.f) { assert.ok(Number.isFinite(f.x) && Number.isFinite(f.y), 'a place is a number'); assert.ok(Math.abs(f.x) <= EDGE + .001 && f.y >= 0, 'inside the arena'); assert.ok(f.hp >= 0 && f.meter <= 3); sum = (sum * 31 + Math.round(f.x * 1e4) + f.hp) % 1000003 }
  }
  return { sum, heard, m }
}
test('forty fights with random input stay inside the rules', () => { for (let s = 1; s <= 40; s++) run(s) })
test('the same input gives the same fight', () => { assert.equal(run(9).sum, run(9).sum) })
test('blows land and somebody wins', () => { let ko = 0; for (let s = 1; s <= 40; s++) { const { heard } = run(s); assert.ok(heard.hit > 0); if (heard.ko) ko++ } assert.ok(ko > 10) })
test('every move has an animation that solves to real numbers', () => {
  for (const [who, lib, body] of [['mako', M, mako], ['sable', S, sable]]) {
    const poses = makePoses(lib.POSES), rig = new Rig(body), v = new Float32Array(poses.stance.length)
    for (const id of Object.keys(FIGHTERS[who].moves)) assert.ok(lib.CLIPS[id], `${who} has no clip for ${id}`)
    for (const [n, d] of Object.entries(lib.CLIPS)) { const c = new Clip({ name: n, ...d }, poses); for (let t = 0; t <= c.end; t += Math.max(.5, c.end / 24)) { rig.solve(c.at(t, v), 0, 0); for (const p of rig.p) assert.ok(p.every(Number.isFinite), `${who} ${n} ${t}`) } }
  }
})
test('whoever is knocked out on a frame no longer strikes on it', () => {
  const log = [], m = new Match('sable', 'mako', { send: (n, d) => log.push([n, d]) }); m.start(1); m.fight()
  const [p, q] = m.f, h = FIGHTERS.sable.moves.A.hits[0], g = FIGHTERS.mako.moves.A.hits[0]
  p.x = -.45; q.x = .45; q.hp = 1; m.begin(p, 'A'); m.begin(q, 'A'); p.f = h.from; q.f = g.from; m.strike(p, q); m.strike(q, p)
  assert.equal(m.phase, 'ending'); assert.equal(p.state, 'attack'); assert.equal(log.filter(([n]) => n === 'hit').length, 1)
})

test('the loser of a round gets up again and can strike in the next one', () => {
  const log = [], m = new Match('sable', 'mako', { send: (n, d) => log.push([n, d]) }); m.start(1); m.fight()
  const [p, q] = m.f, h = FIGHTERS.sable.moves.A.hits[0], g = FIGHTERS.mako.moves.A.hits[0]
  p.x = -.45; q.x = .45; q.hp = 1; m.begin(p, 'A'); p.f = h.from; m.strike(p, q); assert.ok(q.dead)
  m.start(2); m.fight(); assert.ok(!q.dead); log.length = 0
  p.x = -.45; q.x = .45; m.begin(q, 'A'); q.f = g.from; m.strike(q, p); assert.equal(log.filter(([n]) => n === 'hit').length, 1)
})

test('no blow lands any more once the time is up', () => {
  // the attacker is one step before contact; q is behind, so the clock decides the round
  const run = (time) => {
    const log = [], m = new Match('sable', 'mako', { send: (n, d) => log.push([n, d]) }); m.start(1); m.fight()
    const [p, q] = m.f, h = FIGHTERS.sable.moves.A.hits[0]; p.x = -.45; q.x = .45; q.hp -= 100; m.time = time; m.begin(p, 'A'); p.f = h.from - 1
    for (let i = 0; i < 12; i++) m.step(0, 0)
    return { phase: m.phase, hits: log.filter(([n]) => n === 'hit').length }
  }
  assert.deepEqual(run(600), { phase: 'fight', hits: 1 }); assert.deepEqual(run(1), { phase: 'ending', hits: 0 })
})

test('a blade in the air passes harmlessly once the time is up', () => {
  const shot = () => ({ side: 0, x: 0, y: 1.2, dir: 1, v: 6, r: .12, t: 0, life: 3, dmg: 40, stun: 14, guard: 10, push: 2, stop: 6, kind: 'light' })
  const run = (phase) => { const log = [], m = new Match('sable', 'mako', { send: (n, d) => log.push([n, d]) }); m.start(1); m.fight(); m.phase = phase; m.f[1].x = 1; m.shots.push(shot()); for (let i = 0; i < 30; i++) m.flyShots(); return log.filter(([n]) => n === 'hit').length }
  assert.equal(run('fight'), 1); assert.equal(run('ending'), 0)
})
