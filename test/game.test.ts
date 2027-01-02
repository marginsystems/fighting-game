import { present } from './present.ts'
import { impact } from './sound.ts'
import { Match } from '../src/sim/match.ts'
import type { EventMap, HitEvent } from '../src/events.ts'
import type { Memory } from '../src/game/settings.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { createPace } from '../src/game/pace.ts'
import { createQuality } from '../src/game/quality.ts'
import { createRun, rung, RUNGS } from '../src/game/ladder.ts'
import { createMemory, DEFAULTS } from '../src/game/settings.ts'
import { createHints, createAdvice, opening } from '../src/game/hints.ts'
import { createInput } from '../src/game/input.ts'
import { createTape, readTape } from '../src/game/replay.ts'
import { FIGHTERS } from '../src/sim/moves.ts'
import { IN } from '../src/sim/limits.ts'
import { table } from './table.ts'

const shelf = (kept: Record<string, string> = {}) => ({
  kept,
  getItem: (k: string) => kept[k] ?? null,
  setItem: (k: string, v: string) => {
    kept[k] = v
  },
})

test('slow motion bends time and gives it back, at any picture rate', () => {
  for (const rate of [30, 60, 120])
    for (const why of ['counter', 'super', 'ko', 'last', 'finish']) {
      const p = createPace()
      assert.equal(p.update(1 / rate), 1)
      p.bend(why)
      let least = 1,
        last = p.k,
        t = 0
      while (p.update(1 / rate) < 1 && t < 5) {
        assert.ok(p.k >= last - 1e-9, 'never jumps back')
        last = p.k
        least = Math.min(least, p.k)
        t += 1 / rate
      }
      assert.ok(least < 0.6, `${why} ${least}`)
      assert.ok(t > 0.2 && t < 2.2, `${why} takes ${t} seconds`)
    }
  const p = createPace()
  p.bend('ko')
  p.bend('counter')
  assert.ok(p.k < 0.2, 'a counter does not end the slow knock-out')
  p.reset()
  assert.equal(p.k, 1)
})
const machine = (cost: number, hz = 60) => {
  const said: number[] = []
  let k = 1,
    least = 1,
    turns = 0
  const q = createQuality(
      (v) => {
        k = v
        turns++
      },
      { told: (v) => said.push(v) },
    ),
    out = {
      q,
      said,
      get k() {
        return k
      },
      get least() {
        return least
      },
      get turns() {
        return turns
      },
      run(seconds: number, c = cost, free = true) {
        let t = 0,
          sum = 0,
          n = 0
        while (t < seconds) {
          least = Math.min(least, k)
          const need = q.looking ? 0 : c * (0.2 + 0.8 * k * k),
            real = Math.max(1, Math.ceil(need * hz - 1e-6)) / hz
          q.tick(real, free)
          t += real
          sum += real
          n++
        }
        return n / sum
      },
    }
  return out
}
test('a machine that holds 60 always keeps the full picture', () => {
  for (const [cost, hz] of [
    [0.004, 60],
    [0.0155, 60],
    [0.007, 120],
    [0.004, 240],
  ]) {
    const m = machine(cost, hz)
    m.run(120)
    assert.equal(m.k, 1, `${cost} at ${hz}`)
    assert.equal(m.said.length, 0)
  }
  const m = machine(0.012)
  for (let i = 0; i < 40; i++) {
    m.run(2)
    m.q.tick(0.2)
    m.q.tick(0.09)
    m.q.tick(3)
  }
  assert.equal(m.k, 1, 'single stops are not the machine')
})
test('a slow machine gets a smaller picture until it holds 60, and hears about it once', () => {
  for (const cost of [0.02, 0.026, 0.034]) {
    const m = machine(cost)
    m.run(25)
    assert.ok(m.k < 1 && m.k >= 0.5, `${m.k}`)
    assert.ok(m.run(30) > 58, `${cost}`)
    assert.equal(m.said.length, 1)
  }
  const late = machine(0.03)
  late.run(30)
  const small = late.k
  late.run(200, 0.01)
  assert.ok(late.k > small, 'room again, larger again')
  assert.equal(late.k, 1)
})
test('a very slow machine has its size within seconds, and does not go back to the full one because of a stop here and there', () => {
  const m = machine(0.09)
  m.run(9, 0.09, false)
  assert.equal(m.k, 0.5, 'nine seconds are enough')
  assert.ok(m.turns <= 3, `${m.turns} steps`)
  m.run(120)
  assert.ok(m.k < 0.6, `the smaller picture has helped, so the large one does not come back when nobody fights: ${m.k}`)
  const worse = machine(0.16)
  worse.run(12, 0.16, false)
  assert.ok(worse.k < 0.75, `${worse.k}`)
  worse.run(60)
  assert.ok(worse.k < 0.75, `${worse.k}`)
  const good = machine(0.012)
  for (let i = 0; i < 60; i++) {
    good.run(1.5)
    for (const stop of [0.05, 0.3, 0.12, 8]) good.q.tick(stop)
  }
  assert.equal(good.least, 1)
  assert.equal(good.k, 1)
})
test('while a chosen fighter is being made the picture keeps its size, and a slow machine still gets its own afterwards', () => {
  const m = machine(0.012),
    make = (q: ReturnType<typeof createQuality>, n = 90) => {
      for (let i = 0; i < n; i++) q.tick(i % 3 ? 0.034 : 0.11, true, true)
    }
  m.run(3)
  make(m.q)
  assert.equal(m.k, 1)
  m.q.tick(0.7)
  m.run(20)
  assert.equal(m.least, 1, 'a phone that holds 60 begins with the whole picture')
  const slow = machine(0.09)
  make(slow.q)
  assert.equal(slow.turns, 0)
  slow.run(9, 0.09, false)
  assert.ok(slow.k < 0.6, `${slow.k}`)
})
test('nobody sees the picture change its size in the middle of a fight', () => {
  const m = machine(0.026)
  m.run(25, 0.026, false)
  const { k, turns } = m
  assert.ok(k < 1)
  m.run(240, 0.026, false)
  assert.equal(m.turns, turns, 'nothing is tried while two fight')
  assert.equal(m.k, k)
  m.run(20, 0.01, false)
  assert.equal(m.k, k, 'also not when there is room')
  m.run(60, 0.01)
  assert.equal(m.k, 1, 'between two fights it is')
  const slow = machine(0.05)
  slow.run(9, 0.05, false)
  assert.ok(slow.turns <= 3, `a very slow machine gets there in ${slow.turns} steps`)
  assert.ok(slow.run(60, 0.05, false) > 29)
  const least = slow.k
  slow.run(60, 0.05, false)
  assert.equal(slow.k, least, 'the way back waits too')
  assert.ok(slow.run(30, 0.05) > 29, 'and goes to the last size that helped')
  assert.ok(slow.k > least && slow.k < 1, `${slow.k}`)
})
test('a screen that only shows 30 or 50 pictures keeps the full size, and a fixed choice is never touched', () => {
  for (const hz of [24, 30, 50]) {
    const m = machine(0.005, hz)
    m.run(90)
    assert.equal(m.least, 1, `${hz}: never smaller, not even for a moment`)
    assert.equal(m.said.length, 0)
  }
  const m = machine(0.05)
  m.q.choose('full')
  m.run(30)
  assert.equal(m.k, 1)
  m.q.choose('.7')
  m.run(10)
  assert.equal(m.k, 0.7)
  m.q.choose('auto')
  m.run(20)
  assert.ok(m.k < 1)
})
test('Safari shows a page in a frame thirty times a second until the first tap: the game asks for more afterwards', () => {
  const m = machine(0.024, 30)
  for (let i = 0; i < 12; i++) {
    m.q.tick(1 / 30)
    m.q.beat(1 / 30)
  }
  m.run(6)
  assert.equal(m.k, 1, 'thirty is all the page gets')
  for (let i = 0; i < 40; i++) m.q.beat(1 / 60)
  for (let t = 0; t < 30;) {
    const real = Math.max(1, Math.ceil(0.024 * (0.2 + 0.8 * m.k * m.k) * 60 - 1e-6)) / 60
    m.q.tick(real, real < 1 / 50)
    t += real
  }
  assert.ok(m.k < 1, String(m.k))
})
test('a screen that stutters is not taken for a quicker one', () => {
  const m = machine(0.012)
  m.run(2)
  for (let i = 0; i < 60; i++) m.q.beat(i % 3 ? 1 / 30 : 1 / 200)
  m.run(10)
  assert.equal(m.k, 1)
})
test('a machine no size is small enough for is told about the light picture, once', () => {
  const tell = (cost: number) => {
    let n = 0,
      k = 1
    const q = createQuality(
      (v) => {
        k = v
      },
      { weak: () => n++ },
    )
    for (let i = 0; i < 12; i++) q.tick(1 / 60)
    for (let t = 0; t < 90;) {
      const real = Math.max(1, Math.ceil(cost * (0.5 + 0.5 * k * k) * 60 - 1e-6)) / 60
      q.tick(real, false)
      t += real
    }
    return n
  }
  assert.equal(tell(0.012), 0)
  assert.equal(tell(0.024), 0, 'a smaller picture is enough')
  assert.equal(tell(0.06), 1)
  assert.equal(tell(0.2), 1)
  const s = shelf(),
    a = createMemory(s)
  a.set('quality', 'light')
  assert.equal(createMemory(s).settings.quality, 'light')
  const m = machine(0.05)
  m.q.choose('light')
  m.run(25)
  assert.ok(m.k < 1, 'the light picture gets smaller by itself as well')
})
function phone(cost: number, even = true) {
  let k = 1
  const gaps: number[] = []
  const q = createQuality((v) => (k = v), { even })
  return {
    q,
    get k() {
      return k
    },
    run(seconds: number, c = cost, free = false) {
      gaps.length = 0
      for (let t = 0; t < seconds; t += gaps[gaps.length - 1]) {
        const need = q.looking ? 0 : c * (0.7 + 0.3 * k * k)
        gaps.push(Math.max(q.every, Math.ceil(need * 60 - 1e-6)) / 60)
        q.tick(gaps[gaps.length - 1], free)
      }
      return gaps
    },
  }
}
test('a phone that cannot hold 60 shows an even 30 instead, as large as it can', () => {
  const p = phone(0.03)
  p.run(20)
  assert.equal(p.q.every, 2)
  const gaps = p.run(20)
  assert.ok(
    gaps.every((gap) => Math.abs(gap - 1 / 30) < 1e-9),
    'every picture stands equally long',
  )
  for (let i = 0; i < 12; i++) {
    p.run(6, 0.03, true)
    p.run(2)
  }
  assert.ok(p.k > 0.9, `${p.k}`)
  const strong = phone(0.014)
  strong.run(60)
  assert.deepEqual([strong.q.every, strong.k], [1, 1])
})
test('a phone that has cooled down gets its 60 back between two fights, a hot one hardly notices the try', () => {
  const p = phone(0.03)
  p.run(20)
  const hot = p.run(65).concat(p.run(1, 0.03, true), p.run(20))
  assert.equal(p.q.every, 2)
  assert.ok(hot.filter((gap) => gap > 0.034).length < 5)
  p.run(150, 0.012)
  assert.equal(p.q.every, 2, 'not in the middle of a fight')
  p.run(2, 0.012, true)
  p.run(20, 0.012)
  assert.equal(p.q.every, 1)
  for (let i = 0; i < 40; i++) p.run(8, 0.012, true)
  assert.equal(p.k, 1)
})
test('a computer is never held at 30, and neither is somebody who chose the size himself', () => {
  const desk = phone(0.03, false)
  desk.run(60)
  assert.equal(desk.q.every, 1)
  const p = phone(0.03)
  p.run(20)
  p.q.choose('full')
  p.run(20)
  assert.deepEqual([p.q.every, p.k], [1, 1])
})
function worked(q: ReturnType<typeof createQuality>, seconds: number, work: number, card = 0) {
  const vsync = (need: number) => Math.max(1, Math.ceil(need * 60 - 1e-6)) / 60
  let pictures = 0
  let turns = 0
  for (let t = 0, last = 0, sent = -1; t < seconds;) {
    let turn = 1 / 60
    if (++turns >= q.every && t - sent >= card) {
      turns = 0
      sent = t
      const gap = t - last
      last = t
      pictures++
      q.tick(gap, false)
      turn = q.looking ? turn : vsync(work)
    }
    t += turn
    q.beat(turn)
  }
  return pictures / seconds
}
test('a phone held back by its processor keeps every turn, for a turn left out would only be lost', () => {
  const q = createQuality(() => {}, { even: true })
  worked(q, 30, 0.03)
  assert.equal(q.every, 1)
  assert.ok(worked(q, 10, 0.03) > 29)
})
test('a phone at every second turn goes back to every turn once its processor slows down', () => {
  const q = createQuality(() => {}, { even: true })
  worked(q, 30, 0.008, 0.025)
  assert.equal(q.every, 2)
  const slow = worked(q, 2, 0.03)
  assert.equal(q.every, 1)
  assert.ok(slow > 22, `${slow}`)
  assert.ok(worked(q, 20, 0.03) > 29)
})
test('the ladder rises, then goes on for ever, and the streak counts', () => {
  for (let n = 1; n < RUNGS.length; n++) assert.ok(rung(n).level >= rung(n - 1).level)
  assert.equal(rung(0).level, 1)
  assert.equal(rung(RUNGS.length - 1).level, 5)
  for (let n = RUNGS.length; n < RUNGS.length + 60; n++) {
    const r = rung(n)
    assert.equal(r.level, 5)
    assert.ok(r.endless && r.hp >= 1 && r.hp <= 1.5)
    assert.deepEqual(r, rung(n))
  }
  const scores: number[] = [],
    memory = createMemory(shelf()),
    run = createRun({ memory, score: (v) => scores.push(v) })
  for (let i = 0; i < 10; i++) run.won()
  assert.equal(run.rung, 10)
  assert.equal(memory.data.best, 10)
  run.end()
  run.end()
  assert.deepEqual(scores, [10], 'sent once')
  run.again()
  assert.equal(run.streak, 0)
  assert.equal(run.rung, 10)
  run.end()
  assert.deepEqual(scores, [10], 'nothing won, nothing sent')
})
test('what is remembered survives, and broken memory does not break the game', () => {
  const s = shelf(),
    a = createMemory(s)
  a.set('music', 0.3)
  a.set('blood', false)
  a.set('quality', 'full')
  a.data.best = 4
  a.save()
  const b = createMemory(s)
  assert.equal(b.settings.music, 0.3)
  assert.equal(b.settings.blood, false)
  assert.equal(b.settings.quality, 'full')
  assert.equal(b.data.best, 4)
  for (const text of [
    '',
    '{',
    '[]',
    'null',
    '{"v":1,"settings":{"music":"loud","blood":7,"quality":"huge","camera":99},"best":-3,"taught":[1,{}],"who":"x"}',
  ]) {
    const m = createMemory(shelf({ 'last-rites': text }))
    assert.equal(m.settings.music, DEFAULTS.music)
    assert.equal(m.settings.quality, 'auto')
    assert.ok(m.settings.camera <= 1)
    assert.equal(m.data.best, 0)
    assert.equal(m.data.who, 'sable')
  }
  const none = createMemory(null)
  none.set('music', 0.2)
  assert.equal(none.settings.music, 0.2)
  const full = createMemory({
    getItem() {
      throw new Error('no')
    },
    setItem() {
      throw new Error('full')
    },
  })
  full.set('music', 0.2)
  assert.equal(full.settings.music, 0.2)
})
function practice(kit: string, foe: string) {
  const m = new Match(kit, foe, { send() {} })
  m.start(1)
  m.fight()
  m.f.forEach((f, i) => {
    f.x = f.prevX = i ? 0.6 : -0.6
    f.face = i ? -1 : 1
    f.meter = 0
  })
  return m
}
function swingOf(m: Match, side: number, id: string): EventMap['swing'] {
  const f = m.f[side]
  f.id = id
  return { side, who: f.who, kit: f.kit, x: f.x, y: f.y, id, move: id, hot: false, special: !!present(f.def).special }
}
function blockOf(side: number, id: string): EventMap['block'] {
  return { side, by: 1 - side, move: id, x: 0, y: 1, kind: 'light', dir: 1 }
}
interface LessonOptions {
  kit?: string
  foe?: string
  knows?: string[]
  memory?: Memory
}
function lessons({ kit = 'sable', foe = 'mako', knows = [], memory = createMemory(shelf()) }: LessonOptions = {}) {
  memory.data.taught.push(...knows)
  const said = [''],
    h = createHints({ say: (t) => said.push(t), label: (a) => a, memory })
  const m = practice(kit, foe),
    run = (s: number) => {
      for (let i = 0; i < s * 60; i++) h.update(1 / 60, m)
    },
    now = () => present(said.at(-1))
  const swing = (side: number, id: string) => h.hear('swing', swingOf(m, side, id)),
    lands = (side: number, id: string, combo = 1) => {
      swing(side, id)
      h.hear('hit', impact({ side: 1 - side, by: side, dmg: 30, combo, move: id }))
    },
    stopped = (side: number, id: string) => {
      swing(side, id)
      h.hear('block', blockOf(1 - side, id))
    }
  return { memory, said, h, m, run, now, swing, lands, stopped, knows: (id: string) => memory.data.taught.includes(id) }
}
const PATH = ['walk', 'strike', 'string', 'special', 'skill', 'block', 'throw']
test('a hint stays until it is done or closed, and each comes only once', () => {
  const t = lessons(),
    { h, m, run, now } = t
  h.on = true
  run(30)
  assert.match(now(), /Walk/)
  m.f[0].state = 'walk'
  run(1)
  m.f[0].state = 'idle'
  run(2)
  assert.match(now(), /Strike/)
  run(60)
  assert.match(now(), /Strike/, 'a minute later it is still there')
  t.lands(1, 'A')
  run(2)
  assert.match(now(), /Strike/, 'the other one landed it')
  t.lands(0, 'A')
  run(2)
  assert.match(now(), /Keep/)
  h.close()
  run(2)
  assert.match(now(), /Special/)
  assert.ok(t.knows('walk'))
  const again = lessons({ memory: t.memory })
  again.h.on = true
  again.run(3)
  assert.match(again.now(), /Special/, 'goes on where it was')
  again.h.again()
  again.run(3)
  assert.match(again.now(), /Walk/)
  again.h.on = false
  assert.equal(again.now(), '')
})
const skillOf = (kit: string) => {
  const { moves } = FIGHTERS[kit],
    key = moves.bS?.keep?.[1],
    kept = key ? moves[key] : null
  return kept ? `hold: ${kept.name}` : moves.bS?.name
}
test('every fighter comes to the end of the path, and the skill on back and special has its name from the moves', () => {
  for (const kit of Object.keys(FIGHTERS)) {
    const t = lessons({ kit, foe: kit === 'vesper' ? 'sable' : 'vesper', knows: ['walk', 'strike', 'string'] }),
      { h, m, run, now } = t,
      name = skillOf(kit)
    h.on = true
    run(3)
    assert.match(now(), /^\[S\] Special$/)
    t.swing(0, 'S')
    run(3)
    if (name) {
      assert.equal(now().toLowerCase(), `[l] + [s] ${name.toLowerCase()}`)
      m.f[0].face = -1
      run(0.1)
      assert.match(now(), /^\[R\]/, 'back is on the other side now')
      m.f[0].face = 1
      t.swing(1, 'bS')
      t.swing(0, 'S')
      run(2)
      assert.match(now(), /\+ \[S\]/, 'that was not it')
      t.swing(0, 'bS')
      if (FIGHTERS[kit].moves.bS.keep) {
        run(2)
        assert.match(now(), /Hold/, 'a tap is only the bolt')
        h.hear('grow', { side: 0, x: 0, y: 1, kit, id: 'bS' })
      }
      run(3)
    }
    assert.match(now(), /block/, kit)
    t.stopped(1, 'A')
    run(3)
    assert.match(now(), /Throw/)
    h.hear('throw', { x: 0, y: 1, side: 0 })
    run(3)
    assert.equal(now(), '')
    assert.ok(!t.said.some((x) => /undefined|null/.test(x)))
  }
})
test('who is hit twice reads how to block at once, and what was there before comes back', () => {
  const t = lessons(),
    { h, run, now } = t
  h.on = true
  run(2)
  assert.match(now(), /Walk/)
  t.lands(1, 'A')
  run(5)
  t.lands(1, 'A')
  run(0.1)
  assert.match(now(), /Walk/, 'one blow now and then is no beating')
  run(1)
  t.lands(1, 'B')
  run(0.1)
  assert.match(now(), /^\[L\] Hold back to block/)
  assert.notEqual(t.said.at(-2), '', 'one line follows the other, without a gap')
  run(40)
  assert.match(now(), /block/, 'stays')
  assert.ok(!t.knows('walk'))
  t.stopped(1, 'A')
  run(2)
  assert.match(now(), /Walk/)
  t.lands(1, 'A')
  t.lands(1, 'A')
  run(2)
  assert.match(now(), /Walk/, 'known by now')
})
test('one block by accident is not learned, four are', () => {
  const t = lessons(),
    { h, run, now } = t
  h.on = true
  run(2)
  t.stopped(1, 'A')
  assert.ok(!t.knows('block'))
  assert.match(now(), /Walk/)
  for (let i = 0; i < 3; i++) t.stopped(1, 'A')
  assert.ok(t.knows('block'))
})
test('only a low blow against somebody who stands brings the hint about low blows, and only a low block teaches it', () => {
  const t = lessons({ knows: ['block'] }),
    { h, m, run, now } = t
  assert.ok(FIGHTERS.mako.moves.dB.hits.some((x) => x.level === 'low'))
  h.on = true
  run(2)
  m.f[0].input = IN.L
  t.lands(1, 'A')
  t.lands(1, 'C')
  h.hear('hit', impact({ side: 0, by: 1, dmg: 30, combo: 1, move: 'shot', level: 'low' }))
  run(1)
  assert.match(now(), /Walk/, 'he has low blows, but these were none')
  m.f[0].input = IN.L | IN.D
  t.lands(1, 'dB')
  run(1)
  assert.match(now(), /Walk/, 'crouched already')
  for (let i = 0; i < 9; i++) t.stopped(1, 'A')
  assert.ok(!t.knows('low'), 'a high block is not it')
  t.stopped(1, 'dB')
  assert.ok(t.knows('low'))
})
test('each of the others comes at its moment, only then, and goes when it is done', () => {
  const back = IN.L,
    down = IN.D
  type Moment = (t: ReturnType<typeof lessons>) => void
  const moments: [string, RegExp, Moment, Moment][] = [
    [
      'throw',
      /Throw a blocker/,
      (t) => {
        t.stopped(0, 'A')
        t.run(1)
        t.stopped(0, 'A')
      },
      (t) => t.h.hear('throw', { x: 0, y: 1, side: 0 }),
    ],
    [
      'low',
      /\[D\] \+ \[L\] Block low/,
      (t) => {
        t.m.f[0].input = back
        t.lands(1, 'dB')
      },
      (t) => {
        t.m.f[0].input = back | down
        t.stopped(1, 'dB')
      },
    ],
    [
      'tech',
      /Break free/,
      (t) => t.h.hear('throw', { x: 0, y: 1, side: 1 }),
      (t) => t.h.hear('parry', { x: 0, y: 1, side: 0, tech: true }),
    ],
    [
      'close',
      /\[R\] Too far/,
      (t) => {
        t.m.f[0].x = -2
        for (let i = 0; i < 3; i++) t.swing(0, 'A')
      },
      (t) => {
        t.m.f[0].x = -0.4
        t.lands(0, 'A')
      },
    ],
    [
      'super',
      /\[T\] Super: Last light/,
      (t) => {
        t.m.f[0].meter = 3
      },
      (t) => {
        t.m.f[0].meter = 0
        t.h.hear('super', { side: 0, x: 0, kit: t.m.f[0].kit, who: t.m.f[0].who })
      },
    ],
  ]
  for (const [id, word, moment, done] of moments) {
    const t = lessons({ knows: PATH.filter((x) => x !== id && x !== 'walk') }),
      { h, m, run, now } = t
    h.on = true
    run(20)
    assert.match(now(), /Walk/)
    moment(t)
    run(0.1)
    assert.match(now(), word, id)
    run(30)
    assert.match(now(), word, id + ' stays')
    if (id !== 'throw' && id !== 'super') {
      m.phase = 'ending'
      run(1)
      assert.equal(now(), '')
      m.phase = 'fight'
      run(1)
      assert.match(now(), /Walk/)
      assert.ok(!t.knows(id))
      moment(t)
      run(0.1)
      assert.match(now(), word, id + ' again')
    }
    done(t)
    run(2)
    assert.match(now(), /Walk/, id + ' is done')
    assert.ok(t.knows(id))
    moment(t)
    run(1)
    assert.match(now(), /Walk/, id + ' comes once')
  }
})
test('what is needed now is not chased away by the next need, that one waits its turn', () => {
  const t = lessons(),
    { h, run, now } = t
  h.on = true
  run(2)
  h.hear('throw', { x: 0, y: 1, side: 1 })
  run(1)
  assert.match(now(), /Break free/)
  t.lands(1, 'A')
  t.lands(1, 'A')
  run(1)
  assert.match(now(), /Break free/)
  h.close()
  run(0.1)
  assert.match(now(), /block/)
  const u = lessons()
  u.h.on = true
  u.run(2)
  u.h.hear('throw', { x: 0, y: 1, side: 1 })
  u.run(1)
  u.lands(1, 'A')
  u.lands(1, 'A')
  u.run(10)
  u.h.close()
  u.run(2)
  assert.match(u.now(), /Walk/, 'by then nobody needs it any more')
})
test('a tape is small and gives back every step', () => {
  const t = createTape({ who: ['sable', 'mako'], rules: { rounds: 2 } }),
    all = []
  for (let i = 0; i < 4000; i++) {
    const a = (i >> 5) & 3,
      b = (i >> 7) & 1 ? 16 : 0
    if (i % 900 === 0) t.mark('m' + i)
    all.push([a, b])
    t.step(a, b)
  }
  const text = JSON.stringify(t.data)
  assert.ok(text.length < 2500, `${text.length}`)
  const r = readTape(text),
    marks = []
  for (const want of all) {
    for (const x of r.marks()) marks.push(x)
    assert.deepEqual(r.keys(), want)
  }
  assert.ok(r.over)
  assert.deepEqual(r.keys(), [0, 0])
  assert.deepEqual(marks, ['m0', 'm900', 'm1800', 'm2700', 'm3600'])
  for (const more of [
    { steps: undefined },
    { steps: '9' },
    { steps: -1 },
    { who: ['mako', 'mako'] },
    { who: ['sable'] },
    { who: ['constructor', 'mako'] },
    { keys: [1, 'x', 2] },
    { marks: 3 },
    { marks: [null] },
    { marks: [3] },
    { marks: [[1.5, 'fight']] },
    { marks: [[0, 7]] },
    {
      marks: [
        [500, 'fight'],
        [0, 'start'],
      ],
    },
    { keys: [1, 2, -1] },
    { v: 2 },
  ])
    assert.throws(() => readTape({ ...t.data, ...more }), JSON.stringify(more))
  assert.throws(() => readTape('{}'))
})
test('a new player lands a blow within five seconds, and beats the first opponent more often than not by trying four buttons and stepping back', async () => {
  let wins = 0
  const n = 12
  for (let i = 0; i < n; i++) {
    const t = table(),
      { g, until, key, run } = t
    t.memory.data.fights = i % 3
    g.start()
    run(i * 0.37)
    await t.enter('ladder', i % 2 ? 'mako' : 'sable')
    until(() => g.match.phase === 'fight', 8)
    let first = 0,
      time = 0
    t.events.on('hit', (e) => {
      if (e.by === 0 && !first) first = time
    })
    let blows = 0
    const tap = ['KeyJ', 'KeyJ', 'KeyK', 'KeyL', 'KeyJ', 'KeyU']
    while (!(g.match.phase === 'ending' && g.match.match) && g.match.phase !== 'daze' && time < 240) {
      const [p, q] = g.match.f,
        far = Math.abs(p.x - q.x) > 1.25,
        way = q.x > p.x ? 'KeyD' : 'KeyA'
      if (far) {
        key(way)
        run(0.12)
        key(way, false)
      }
      const hit = tap[blows++ % tap.length]
      key(hit)
      run(0.06)
      key(hit, false)
      run(0.18)
      time += far ? 0.36 : 0.24
      if (blows % 3 === 0) {
        const back = way === 'KeyD' ? 'KeyA' : 'KeyD'
        key(back)
        run(0.3)
        key(back, false)
        time += 0.3
      }
    }
    assert.ok(first > 0 && first < 5, `first blow after ${first.toFixed(1)} seconds`)
    if (g.match.winner === 0) wins++
  }
  assert.ok(wins > n * 0.6, `${wins} of ${n}`)
})
function lostFight({ kit = 'sable', foe = 'mako', advice = createAdvice({ label: (a) => a }) } = {}) {
  const m = practice(kit, foe),
    hear = advice.hear.bind(advice),
    times = (n: number, fn: (i: number) => void) => {
      for (let i = 0; i < n; i++) fn(i)
    }
  advice.start(m)
  const takes = (id: string, e: Partial<HitEvent> = {}) => {
      m.f[1].id = id
      hear('hit', impact({ side: 0, by: 1, dmg: 50, combo: 1, move: id, ...e }))
    },
    blocks = (side: number, id = 'A') => {
      m.f[1 - side].id = id
      hear('block', blockOf(side, id))
    },
    swings = (id: string, x = -0.6) => {
      m.f[0].x = x
      hear('swing', swingOf(m, 0, id))
    }
  return { advice, m, hear, times, takes, blocks, swings, tell: () => advice.tell('Mako') }
}
test('a lost fight ends with the one thing that would have helped most, and the number it comes from', () => {
  type Loss = ReturnType<typeof lostFight>
  const says = (play: (t: Loss) => void, text: RegExp, why: RegExp, more?: Parameters<typeof lostFight>[0]) => {
    const t = lostFight(more)
    t.swings('bS')
    play(t)
    const { text: a, why: b } = present(t.tell())
    assert.match(a, text)
    assert.match(b, why)
    assert.ok(!/undefined|NaN|\n/.test(a + b))
  }
  says(
    (t) => {
      t.times(9, () => {
        t.takes('A')
        t.takes('A', { combo: 2 })
      })
      t.blocks(0)
    },
    /^\[L\] Hold back/,
    /^You blocked 1 of 10 attacks$/,
  )
  says(
    (t) => {
      t.m.f[0].input = IN.L
      t.times(4, () => t.takes('dB'))
      t.takes('A')
    },
    /^\[D\] \+ \[L\] Crouch/,
    /^4 low blows/,
  )
  says(
    (t) => {
      t.times(3, () => {
        t.hear('throw', { x: 0, y: 1, side: 1 })
        t.takes('G', { scene: 'throwMako', combo: 1, dmg: 120 })
      })
      t.takes('A')
    },
    /^\[G\] Break free/,
    /^Mako threw you 3 times$/,
  )
  says(
    (t) => {
      t.times(3, () => t.takes('S', { move: 'shot' }))
      t.takes('A')
    },
    /^\[U\] Jump over/,
    /^3 shots/,
  )
  says(
    (t) => {
      t.times(5, () => t.takes('A', { counter: true }))
      t.takes('A')
    },
    /Block first/,
    /^5 attacks hit you while you struck$/,
  )
  says(
    (t) => {
      t.times(5, () => t.takes('A', { air: true }))
      t.takes('A')
    },
    /Jump less/,
    /^5 attacks hit you in the air$/,
  )
  const evenly = (t: Loss) => {
    t.takes('A')
    t.takes('S', { move: 'shot' })
    t.takes('A', { air: true })
    t.takes('A', { counter: true })
  }
  says(
    (t) => {
      evenly(t)
      t.times(8, () => t.blocks(1))
      t.hear('hit', impact({ side: 1, by: 0, dmg: 9, combo: 1, move: 'A' }))
    },
    /^\[G\] Throw a blocker$/,
    /^Mako blocked 8 of your 9 attacks$/,
  )
  says(
    (t) => {
      evenly(t)
      t.times(9, () => t.swings('A', -3))
      t.swings('A')
    },
    /^\[R\] Step closer/,
    /^9 of your 10 attacks were too far away$/,
  )
  says(
    (t) => {
      evenly(t)
      t.m.f[0].meter = 3
      t.times(600, () => t.advice.update(1 / 60))
    },
    /^\[T\] Super: \w/,
    /^Your meter was full for 10 seconds$/,
  )
})
test('the second loss teaches something else, and the skill of the fighter is what is left', () => {
  const t = lostFight(),
    play = () => {
      t.advice.start(t.m)
      t.swings('bS')
      t.times(5, () => t.takes('A'))
      t.times(3, () => t.takes('A', { counter: true }))
    }
  play()
  assert.match(present(t.tell()).text, /Hold back/)
  play()
  assert.match(present(t.tell()).text, /Block first/)
  play()
  assert.match(present(t.tell()).text, /Hold back/)
  for (const kit of Object.keys(FIGHTERS)) {
    const u = lostFight({ kit, foe: kit === 'mako' ? 'sable' : 'mako' }),
      tip = u.tell(),
      name = skillOf(kit)
    if (name) assert.equal(present(tip).text.toLowerCase(), `[l] + [s] ${name.toLowerCase()}`)
    else assert.equal(tip, null, 'nothing happened, nothing to say')
  }
})
test("a super of the rival is nobody's mistake, and what comes after the round does not count", () => {
  const t = lostFight()
  t.swings('bS')
  t.hear('super', { side: 1, x: 0, kit: t.m.f[1].kit, who: t.m.f[1].who })
  t.m.f[1].id = 'T'
  t.hear('hit', impact({ side: 0, by: 1, dmg: 0, combo: 1, opener: true, move: 'T' }))
  t.times(9, () => t.takes('T', { scene: 'steelmill', dmg: 90 }))
  t.m.phase = 'ending'
  t.times(5, () => t.takes('A'))
  assert.equal(t.tell(), null)
  const u = createAdvice({ label: (a) => a })
  u.start(null)
  u.hear('hit', impact({ side: 0, by: 1 }))
  u.update(1)
  assert.equal(u.tell('Mako'), null, 'no fight against the computer')
})
test('the loading picture tells the first keys as they are for this player, and only what is not understood yet', () => {
  const memory = createMemory(null),
    keys = (o: { touch: boolean }) => {
      const input = createInput(null, { store: null, pads: () => [], page: null, ...o })
      return (a: string) => input.label(0, a)
    }
  assert.deepEqual(opening({ label: keys({ touch: false }), memory }), [
    '[A] [D] Walk',
    '[J] Strike',
    '[A] Hold back to block',
  ])
  assert.deepEqual(opening({ label: keys({ touch: true }), memory }), [
    '[←] [→] Walk',
    '[L] Strike',
    '[←] Hold back to block',
  ])
  memory.data.taught.push('walk', 'strike')
  assert.deepEqual(opening({ label: (a) => a, memory }), ['[L] Hold back to block'])
  memory.set('hints', false)
  assert.deepEqual(opening({ label: (a) => a, memory }), [])
  memory.set('hints', true)
  memory.data.taught.push('block')
  assert.deepEqual(opening({ label: (a) => a, memory }), [])
})
