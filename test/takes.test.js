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

// a body with real legs, recorded by somebody whose legs were 3 cm longer
const LEGS = [['Hips', -1, [0, 1, 0]], ['Spine', 0, [0, 1.2, 0]], ['Head', 1, [0, 1.6, 0]]]; for (const [s, z] of [['Left', -.1], ['Right', .1]]) { const n = LEGS.length; LEGS.push([s + 'UpLeg', 0, [0, .95, z]], [s + 'Leg', n, [.02, .52, z]], [s + 'Foot', n + 1, [0, .09, z]], [s + 'ToeBase', n + 2, [.13, .02, z]]) }
const body = LEGS.map(([name, up, p]) => ({ name, up, p, q: one })), thigh = body.findIndex((b) => b.name === 'LeftUpLeg')
const danced = (n, high, lift = () => 0) => { const q = new Float32Array(n * body.length * 4), p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { p[i * 3 + 1] = high; for (let b = 0; b < body.length; b++) { const a = b === thigh ? lift(i) / 2 : 0; q[(i * body.length + b) * 4 + 2] = Math.sin(a); q[(i * body.length + b) * 4 + 3] = Math.cos(a) } } return { n, q, p } }

test('feet stand on the floor, and a kick stays as it was kicked', (t) => {
  t.mock.method(console, 'warn', () => {}); const up = (i) => 1.4 * Math.max(0, 1 - Math.abs(i - 23) / 12), C = SCORE.sable.C, player = new Player(body, { [SCORE.sable.idle.take]: danced(40, 1.03), [C.take]: danced(60, 1.03, up) }, SCORE.sable), h = { who: 'sable', anim: player, clock: 0, cycle: 0 }, sole = () => player.feet.legs.map((l) => player.feet.sole(l))
  const f = { who: 'sable', d: FIGHTERS.sable, count: 1, f: 0, pf: 0, x: 0, prevX: 0, y: 0, prevY: 0, vy: 0, vy0: 0, top: 0, face: 1, walkDir: 0, jumpX: 0, level: 'mid', heavy: 0, stunAll: 0, lag: 0, state: 'idle' }, step = () => { f.f++; f.pf = f.f; const o = choose(h, f, 1, 1, f); player.play({ ...o, df: 1 }); return sole() }
  let now; for (let i = 0; i < 40; i++) now = step(); assert.ok(now.every((y) => Math.abs(y) < .004), `the stance hovers: ${now}`)
  Object.assign(f, { state: 'attack', move: 'C', id: 'C', def: FIGHTERS.sable.moves.C, f: 0 }); f.count++; let top = 0, old = now, jump = 0
  for (let i = 0; i < 40; i++) { now = step(); top = Math.max(top, now[0]); jump = Math.max(jump, Math.abs(now[1] - old[1])); old = now; assert.ok(Math.min(...now) > -.006, `a foot sinks ${now}`); assert.ok(Math.abs(now[1]) < .015, `the standing foot leaves the floor at ${i}: ${now[1]}`) }
  assert.ok(top > .35, `the kick lost its height: ${top}`); assert.ok(jump < .008, `the standing foot jumps by ${jump}`)
})
