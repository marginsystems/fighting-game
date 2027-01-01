// @ts-nocheck
import test from 'node:test'
import assert from 'node:assert/strict'
import { IN } from '../src/sim/limits.ts'
import { Match } from '../src/sim/match.ts'
import { FIGHTERS, FREE_RULES } from '../src/sim/moves.ts'
import { createEvents } from '../src/events.ts'
import { first } from '../src/game/ladder.ts'
import { createReads } from '../src/game/reads.ts'
import { createLesson, LESSONS } from '../src/game/lessons.ts'

const { L, D, A, B, C } = IN
function play(who, free, id, drive, rand = 0.9) {
  const events = createEvents(),
    m = new Match(who, first(who), events, { training: true, ...(free && FREE_RULES) })
  const used = [],
    reads = createReads(m, 0, { use: (id) => used.push(id) })
  const shown = [],
    won = [],
    speeds = [],
    rep = [],
    seen = []
  let finished,
    t = 0,
    contact,
    jumped,
    blocked,
    age
  events.on('round', () => {
    contact = jumped = blocked = age = -1
  })
  const drill = createLesson(id, m, {
    show: (d) => shown.push(d),
    random: () => rand,
    label: (a) => a,
    done: (d) => {
      finished = d
    },
    visit: { start: (k) => assert.equal(k, id), rep: (...args) => rep.push(args) },
  })
  events.on('*', (e, type) => {
    if (type === 'block' || type === 'parry') blocked = t
    if (type === 'hit' && e.by === 0 && e.combo === 1) contact = t
    if (type === 'jump') jumped = t
    if (['hit', 'block', 'parry', 'swing'].includes(type)) seen.push([t, type, e.side, e.move, e.punish])
    reads.hear(type, e)
    drill.hear(type, e)
  })
  for (; t < 1200 && !finished && rep.length < 5; t++) {
    const elapsed = (at) => (at < 0 ? -1 : t - at)
    const a = drive({ age, b: elapsed(blocked), h: elapsed(contact), j: elapsed(jumped), cue: shown.at(-1).state })
    if (age === 0) speeds.push(drill.speed)
    age++
    const pair = drill.inputs(a)
    reads.input(pair[0])
    m.step(...pair)
    drill.after()
    if (rep.length > won.length) won.push(shown.at(-1).line)
  }
  return { rep, speeds, won, finished, seen, used }
}
for (const who of Object.keys(FIGHTERS))
  for (const free of [false, true]) {
    test(who + (free ? ' fallback' : ' shipped') + ' can earn all four lessons with actual match inputs', () => {
      for (const id in LESSONS) {
        const runs = {
          punish: ({ b }) => (b < 0 ? L | D : b === 22 ? D | A : D),
          space: ({ age }) => (age < 21 ? L : age === 21 ? (who === 'ranger' ? D | B : B) : 0),
          air: ({ j }) => (j === 16 ? D | C : D),
          confirm: ({ age, h }) => (age === 0 ? A : h === 7 ? B : 0),
        }
        const x = play(who, free, id, runs[id])
        assert.deepEqual(x.finished, { id, attempts: 3 }, id + ' ' + JSON.stringify(x))
        assert.deepEqual(x.rep, [
          [id, true, false],
          [id, true, false],
          [id, true, true],
        ])
        assert.deepEqual(x.speeds, [0.55, 0.8, 1])
        if (id === 'confirm') assert.equal(new Set(x.won).size, 2)
        assert.deepEqual(
          x.used,
          id === 'confirm' ? ['confirm', 'confirm'] : [id, id, id],
          id + ' ' + JSON.stringify(x.seen),
        )
      }
    })
  }
test('a single jab on the first step after the block cue works for every fighter', () => {
  for (const who of Object.keys(FIGHTERS))
    for (const free of [false, true]) {
      const x = play(who, free, 'punish', ({ b, cue }) => (b < 0 ? D | L : cue === 'now' ? D | A : D))
      assert.deepEqual(x.finished, { id: 'punish', attempts: 3 }, who + JSON.stringify(x.won))
    }
})

test('a buffered medium, mashing on block and guessing ahead of a jump cannot earn a rep', () => {
  for (const [id, drive, rand] of [
    ['confirm', ({ age }) => (age === 0 ? A : age === 2 ? B : 0), 0.9],
    ['confirm', ({ age, b }) => (age === 0 ? A : b === 6 ? B : 0), 0.1],
    ['air', () => D | C, 0.6],
    ['punish', () => D | L | A, 0.6],
    ['space', ({ age }) => (age === 1 ? B : L), 0.6],
  ]) {
    const x = play('sable', false, id, drive, rand)
    assert.equal(x.finished, undefined)
    assert.ok(x.rep.every(([, ok]) => !ok))
  }
})
