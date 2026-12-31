// The small parts of the flow: slow motion, size of the picture, the ladder, what is remembered, the first hints.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createPace } from '../src/game/pace.js'
import { createQuality } from '../src/game/quality.js'
import { createRun, rung, RUNGS } from '../src/game/ladder.js'
import { createMemory, DEFAULTS } from '../src/game/settings.js'
import { createHints } from '../src/game/hints.js'
import { createTape, readTape } from '../src/game/replay.js'
import { table } from './table.js'

const shelf = (kept = {}) => ({ kept, getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v } })

test('slow motion bends time and gives it back, at any picture rate', () => {
  for (const rate of [30, 60, 120]) for (const why of ['counter', 'super', 'ko', 'last', 'finish']) { const p = createPace(); assert.equal(p.update(1 / rate), 1); p.bend(why); let least = 1, last = p.k, t = 0; while (p.update(1 / rate) < 1 && t < 5) { assert.ok(p.k >= last - 1e-9, 'never jumps back'); last = p.k; least = Math.min(least, p.k); t += 1 / rate } assert.ok(least < .6, `${why} ${least}`); assert.ok(t > .2 && t < 2.2, `${why} takes ${t} seconds`) }
  const p = createPace(); p.bend('ko'); p.bend('counter'); assert.ok(p.k < .2, 'a counter does not end the slow knock-out'); p.reset(); assert.equal(p.k, 1)
})
// a machine that needs so long for a full picture, on a screen with so many pictures a second
const machine = (cost, hz = 60) => { const said = []; let k = 1, least = 1, turns = 0; const q = createQuality((v) => { k = v; turns++ }, { told: (v) => said.push(v) }), out = { q, said, get k() { return k }, get least() { return least }, get turns() { return turns }, run(seconds, c = cost, free = true) { let t = 0, sum = 0, n = 0; while (t < seconds) { least = Math.min(least, k); const need = q.looking ? 0 : c * (.2 + .8 * k * k), real = Math.max(1, Math.ceil(need * hz - 1e-6)) / hz; q.tick(real, free); t += real; sum += real; n++ } return n / sum } }; return out }
test('a machine that holds 60 always keeps the full picture', () => {
  for (const [cost, hz] of [[.004, 60], [.0155, 60], [.007, 120], [.004, 240]]) { const m = machine(cost, hz); m.run(120); assert.equal(m.k, 1, `${cost} at ${hz}`); assert.equal(m.said.length, 0) }
  const m = machine(.012); for (let i = 0; i < 40; i++) { m.run(2); m.q.tick(.2); m.q.tick(.09); m.q.tick(3) } assert.equal(m.k, 1, 'single stops are not the machine')
})
test('a slow machine gets a smaller picture until it holds 60, and hears about it once', () => {
  for (const cost of [.02, .026, .034]) { const m = machine(cost); m.run(25); assert.ok(m.k < 1 && m.k >= .5, `${m.k}`); assert.ok(m.run(30) > 58, `${cost}`); assert.equal(m.said.length, 1) }
  const late = machine(.03); late.run(30); const small = late.k; late.run(200, .010); assert.ok(late.k > small, 'room again, larger again'); assert.equal(late.k, 1)
})
test('a very slow machine has its size within seconds, and does not go back to the full one because of a stop here and there', () => {
  // about .09 s for the full picture and .036 s for the smallest: the rule used to count pictures, forty-five at a time, and saw none of them longer than .05 s
  const m = machine(.09); m.run(9, .09, false); assert.equal(m.k, .5, 'nine seconds are enough'); assert.ok(m.turns <= 3, `${m.turns} steps`); m.run(120); assert.ok(m.k < .6, `the smaller picture has helped, so the large one does not come back when nobody fights: ${m.k}`)
  const worse = machine(.16); worse.run(12, .16, false); assert.ok(worse.k < .75, `${worse.k}`); worse.run(60); assert.ok(worse.k < .75, `${worse.k}`)
  // a good machine that stops now and then is not a slow one, whether the stop was short or the page was away
  const good = machine(.012); for (let i = 0; i < 60; i++) { good.run(1.5); for (const stop of [.05, .3, .12, 8]) good.q.tick(stop) } assert.equal(good.least, 1); assert.equal(good.k, 1)
})
test('nobody sees the picture change its size in the middle of a fight', () => {
  const m = machine(.026); m.run(25, .026, false); const { k, turns } = m; assert.ok(k < 1); m.run(240, .026, false); assert.equal(m.turns, turns, 'nothing is tried while two fight'); assert.equal(m.k, k)
  m.run(20, .010, false); assert.equal(m.k, k, 'also not when there is room'); m.run(60, .010); assert.equal(m.k, 1, 'between two fights it is')
  const slow = machine(.05); slow.run(9, .05, false); assert.ok(slow.turns <= 3, `a very slow machine gets there in ${slow.turns} steps`); assert.ok(slow.run(60, .05, false) > 29); const least = slow.k; slow.run(60, .05, false); assert.equal(slow.k, least, 'the way back waits too'); assert.ok(slow.run(30, .05) > 29, 'and goes to the last size that helped'); assert.ok(slow.k > least && slow.k < 1, `${slow.k}`)
})
test('a screen that only shows 30 or 50 pictures keeps the full size, and a fixed choice is never touched', () => {
  for (const hz of [24, 30, 50]) { const m = machine(.005, hz); m.run(90); assert.equal(m.least, 1, `${hz}: never smaller, not even for a moment`); assert.equal(m.said.length, 0) }
  const m = machine(.05); m.q.choose('full'); m.run(30); assert.equal(m.k, 1); m.q.choose('.7'); m.run(10); assert.equal(m.k, .7); m.q.choose('auto'); m.run(20); assert.ok(m.k < 1)
})
test('a machine no size is small enough for is told about the light picture, once', () => {
  const tell = (cost) => { let n = 0, k = 1; const q = createQuality((v) => { k = v }, { weak: () => n++ }); for (let i = 0; i < 12; i++) q.tick(1 / 60); for (let t = 0; t < 90;) { const real = Math.max(1, Math.ceil(cost * (.5 + .5 * k * k) * 60 - 1e-6)) / 60; q.tick(real, false); t += real } return n }
  assert.equal(tell(.012), 0); assert.equal(tell(.024), 0, 'a smaller picture is enough'); assert.equal(tell(.06), 1); assert.equal(tell(.2), 1)
  const s = shelf(), a = createMemory(s); a.set('quality', 'light'); assert.equal(createMemory(s).settings.quality, 'light')
  const m = machine(.05); m.q.choose('light'); m.run(25); assert.ok(m.k < 1, 'the light picture gets smaller by itself as well')
})
test('the ladder rises, then goes on for ever, and the streak counts', () => {
  for (let n = 1; n < RUNGS.length; n++) assert.ok(rung(n).level >= rung(n - 1).level); assert.equal(rung(0).level, 1); assert.equal(rung(RUNGS.length - 1).level, 5)
  for (let n = RUNGS.length; n < RUNGS.length + 60; n++) { const r = rung(n); assert.equal(r.level, 5); assert.ok(r.endless && r.hp >= 1 && r.hp <= 1.5); assert.deepEqual(r, rung(n)) }
  const scores = [], memory = createMemory(shelf()), run = createRun({ memory, score: (v) => scores.push(v) }); for (let i = 0; i < 10; i++) run.won(); assert.equal(run.rung, 10); assert.equal(memory.data.best, 10); run.end(); run.end(); assert.deepEqual(scores, [10], 'sent once')
  run.again(); assert.equal(run.streak, 0); assert.equal(run.rung, 10); run.end(); assert.deepEqual(scores, [10], 'nothing won, nothing sent')
})
test('what is remembered survives, and broken memory does not break the game', () => {
  const s = shelf(), a = createMemory(s); a.set('music', .3); a.set('blood', false); a.set('quality', 'full'); a.data.best = 4; a.save(); const b = createMemory(s); assert.equal(b.settings.music, .3); assert.equal(b.settings.blood, false); assert.equal(b.settings.quality, 'full'); assert.equal(b.data.best, 4)
  for (const text of ['', '{', '[]', 'null', '{"v":1,"settings":{"music":"loud","blood":7,"quality":"huge","camera":99},"best":-3,"taught":[1,{}],"who":"x"}']) { const m = createMemory(shelf({ 'last-rites': text })); assert.equal(m.settings.music, DEFAULTS.music); assert.equal(m.settings.quality, 'auto'); assert.ok(m.settings.camera <= 1); assert.equal(m.data.best, 0); assert.equal(m.data.who, 'sable') }
  const none = createMemory(null); none.set('music', .2); assert.equal(none.settings.music, .2); const full = createMemory({ getItem() { throw new Error('no') }, setItem() { throw new Error('full') } }); full.set('music', .2); assert.equal(full.settings.music, .2)
})
test('a hint stays until it is done or closed, and each comes only once', () => {
  const memory = createMemory(shelf()), said = []; const h = createHints({ say: (t) => said.push(t), label: (a) => a, memory }), m = { phase: 'fight', f: [{ state: 'idle', face: 1, meter: 0 }] }, run = (s) => { for (let i = 0; i < s * 60; i++) h.update(1 / 60, m) }
  h.on = true; run(30); assert.match(said.at(-1), /Walk/); m.f[0].state = 'walk'; run(1); m.f[0].state = 'idle'; run(2); assert.match(said.at(-1), /Strike/); run(60); assert.match(said.at(-1), /Strike/, 'a minute later it is still there')
  h.hear('hit', { by: 1, combo: 1 }); run(2); assert.match(said.at(-1), /Strike/, 'the other one landed it'); h.hear('hit', { by: 0, combo: 1, move: 'A' }); run(2); assert.match(said.at(-1), /Keep/); h.close(); run(2); assert.match(said.at(-1), /block/); assert.ok(!memory.data.taught.includes('walk') === false)
  const again = createHints({ say: (t) => said.push(t), label: (a) => a, memory }); again.on = true; for (let i = 0; i < 200; i++) again.update(1 / 60, m); assert.match(said.at(-1), /block/, 'goes on where it was'); again.again(); for (let i = 0; i < 200; i++) again.update(1 / 60, m); assert.match(said.at(-1), /Walk/); again.on = false; assert.equal(said.at(-1), '')
})
test('the hint about back and special comes only for those who have the move, and goes when it is done', () => {
  for (const [kit, word, done] of [['sable', /Vanish/, 'vanish'], ['flint', /Stone double/, 'statue'], ['vesper', /Low arrow/, 'shot'], ['mako', null]]) {
    const memory = createMemory(shelf()), said = []; memory.data.taught.push('walk', 'strike', 'string', 'block', 'special'); const h = createHints({ say: (t) => said.push(t), label: (a) => a, memory }), m = { phase: 'fight', f: [{ kit, state: 'idle', face: 1, meter: 0 }] }, run = (s) => { for (let i = 0; i < s * 60; i++) h.update(1 / 60, m) }
    h.on = true; run(3); if (word) { assert.match(said.at(-1), word); assert.match(said.at(-1), /^\[L\] \+ \[S\]/); h.hear(done, { side: 1, look: 'arrow' }); run(3); assert.match(said.at(-1), word); h.hear(done, { side: 0, look: 'arrow' }); run(3) }
    assert.match(said.at(-1), /Throw/)
  }
})
test('a tape is small and gives back every step', () => {
  const t = createTape({ who: ['sable', 'mako'], rules: { rounds: 2 } }), all = []; for (let i = 0; i < 4000; i++) { const a = (i >> 5) & 3, b = (i >> 7) & 1 ? 16 : 0; if (i % 900 === 0) t.mark('m' + i); all.push([a, b]); t.step(a, b) }
  const text = JSON.stringify(t.data); assert.ok(text.length < 2500, `${text.length}`); const r = readTape(text), marks = []; for (const want of all) { for (const x of r.marks()) marks.push(x); assert.deepEqual(r.keys(), want) } assert.ok(r.over); assert.deepEqual(r.keys(), [0, 0]); assert.deepEqual(marks, ['m0', 'm900', 'm1800', 'm2700', 'm3600']); for (const more of [{ steps: undefined }, { steps: '9' }, { steps: -1 }, { who: ['mako', 'mako'] }, { who: ['sable'] }, { who: ['constructor', 'mako'] }, { keys: [1, 'x', 2] }, { marks: 3 }, { marks: [null] }, { marks: [3] }, { marks: [[1.5, 'fight']] }, { marks: [[0, 7]] }, { marks: [[500, 'fight'], [0, 'start']] }, { keys: [1, 2, -1] }, { v: 2 }]) assert.throws(() => readTape({ ...t.data, ...more }), JSON.stringify(more)); assert.throws(() => readTape('{}'))
})
test('a new player lands a blow within five seconds, and beats the first opponent more often than not by trying four buttons and stepping back', async () => {
  let wins = 0; const n = 12
  for (let i = 0; i < n; i++) {
    const t = table(), { g, until, key, run } = t; t.memory.data.fights = i % 3; g.start(); run(i * .37); await t.enter('ladder', i % 2 ? 'mako' : 'sable'); until(() => g.match.phase === 'fight', 8); let first = 0, time = 0; t.events.on('hit', (e) => { if (e.by === 0 && !first) first = time })
    // walks toward the other one and presses something, about four times a second, and after three blows steps back for a moment
    let blows = 0; const tap = ['KeyJ', 'KeyJ', 'KeyK', 'KeyL', 'KeyJ', 'KeyU']
    while (!(g.match.phase === 'ending' && g.match.match) && g.match.phase !== 'daze' && time < 240) { const [p, q] = g.match.f, far = Math.abs(p.x - q.x) > 1.25, way = q.x > p.x ? 'KeyD' : 'KeyA'; if (far) { key(way); run(.12); key(way, false) } const hit = tap[blows++ % tap.length]; key(hit); run(.06); key(hit, false); run(.18); time += far ? .36 : .24; if (blows % 3 === 0) { const back = way === 'KeyD' ? 'KeyA' : 'KeyD'; key(back); run(.3); key(back, false); time += .3 } }
    assert.ok(first > 0 && first < 5, `first blow after ${first.toFixed(1)} seconds`); if (g.match.winner === 0) wins++
  }
  assert.ok(wins > n * .6, `${wins} of ${n}`)
})
