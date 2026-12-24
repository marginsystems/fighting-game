// Recorded fighters without their recordings: a pack that lacks takes still gives a fighter who stands and moves by the rules.
import test from 'node:test'
import assert from 'node:assert/strict'
import { Player } from '../src/anim/mocap/player.js'
import { choose } from '../src/anim/mocap/choose.js'
import { TakeTrack, travel } from '../src/cinema/takes.js'
import { SCORE } from '../src/anim/mocap/score.js'
import { FIGHTERS } from '../src/sim/moves.js'

const one = [0, 0, 0, 1], bones = [['Hips', -1, [0, 1, 0]], ['Spine', 0, [0, 1.2, 0]], ['Head', 1, [0, 1.6, 0]], ['LeftFoot', 0, [0, .1, .1]], ['RightFoot', 0, [0, .1, -.1]]].map(([name, up, p]) => ({ name, up, p, q: one }))
const take = (n) => { const q = new Float32Array(n * bones.length * 4), p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { p[i * 3 + 1] = 1; for (let b = 0; b < bones.length; b++) q[(i * bones.length + b) * 4 + 3] = 1 } return { n, q, p } }
const STATES = ['idle', 'walk', 'crouch', 'squat', 'jump', 'land', 'dash', 'backdash', 'attack', 'guard', 'hit', 'float', 'wall', 'down', 'rise', 'daze', 'held', 'cinema']

for (const who of ['sable', 'mako']) test(`${who}: a pack with nothing but the stance goes through every state`, (t) => {
  const said = []; t.mock.method(console, 'warn', (...a) => said.push(a.join(' '))); const idle = [SCORE[who].idle].flat()[0].take, player = new Player(bones, { [idle]: take(40) }, SCORE[who]), h = { who, anim: player, clock: 0, cycle: 0 }
  const f = { who, d: FIGHTERS[who], count: 1, f: 3, pf: 2, x: 0, prevX: -.02, y: 0, prevY: 0, vy: 1, vy0: 4, top: 1, face: 1, walkDir: 1, jumpX: 0, level: 'mid', heavy: 1, stunAll: 20, lag: 0, move: 'A' }
  for (const state of STATES) for (const dir of [1, -1]) { Object.assign(f, { state, walkDir: dir, jumpX: dir }); f.count++; const o = choose(h, f, 1, 1, f); player.play({ ...o, df: 1 }); assert.ok(player.P.flat().every(Number.isFinite), state) }
  assert.ok(said.length > 5 && new Set(said).size === said.length, 'every missing take is named once')
  const s = new TakeTrack(player, [[0, { take: 'nobody_knows', keys: [[0, 0], [30, 15]], at: [0, 0, 0] }]]); assert.ok(s.at(12).go.every(Number.isFinite)); assert.deepEqual(travel(player, 'nobody_knows', 0, 9), [0, 0])
})
