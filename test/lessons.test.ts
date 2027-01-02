import { present } from './present.ts'
import type { Visit } from '../src/game/visits.ts'
import type { Coach, Passed } from '../src/ui/contracts.ts'
import type { GameEvent } from '../src/events.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { IN } from '../src/sim/limits.ts'
import { Match } from '../src/sim/match.ts'
import { FIGHTERS, FREE_RULES } from '../src/sim/moves.ts'
import { createEvents, named } from '../src/events.ts'
import { first } from '../src/game/ladder.ts'
import { createHints } from '../src/game/hints.ts'
import { rowOf } from '../src/ui/rows.ts'
import { createReads } from '../src/game/reads.ts'
import { createMemory } from '../src/game/settings.ts'
import { createLesson, lessonsFor, nextLesson, LESSON_IDS } from '../src/game/lessons.ts'
import { plain } from '../src/names.ts'

const { L, R, D, A, B, C, S, G } = IN
const ANSWERS = ['punish', 'space', 'air', 'confirm'] as const
type Answer = (typeof ANSWERS)[number]
interface Input {
  age: number
  b: number
  h: number
  j: number
  cue: string
  demo: number
}
type Drive = (state: Input) => number
function match(who: string, free: boolean) {
  const events = createEvents()
  return { events, m: new Match(who, first(who), events, { training: true, ...(free && FREE_RULES) }) }
}
function topics(who: string, free: boolean) {
  const [p, q] = match(who, free).m.f
  return lessonsFor(p.kit, q.kit)
}
function play(who: string, free: boolean, id: string, drive: Drive, rand = 0.9, watch = false) {
  const { m, events } = match(who, free)
  const used: string[] = [],
    reads = createReads(m, 0, { use: (id) => used.push(id) })
  const shown: Coach[] = [],
    won: string[] = [],
    speeds: number[] = [],
    rep: Parameters<Visit['rep']>[] = [],
    seen: unknown[][] = []
  let finished: Passed | undefined,
    t = 0,
    contact = -1,
    jumped = -1,
    blocked = -1,
    age = -1
  events.on('round', () => {
    contact = jumped = blocked = age = -1
  })
  const drill = createLesson(id, m, {
    show: (d) => shown.push(d),
    random: () => rand,
    label: (a) => a,
    watch,
    done: (d) => {
      finished = d
    },
    visit: { start: (k) => assert.equal(k, id), rep: (...args) => rep.push(args) },
  })
  const observe = (...event: GameEvent) => {
    reads.hear(...event)
    drill.hear(...event)
  }
  events.on('*', (...heard) => {
    const [type, e] = named(...heard)
    if (type === 'block' || type === 'parry') blocked = t
    if (type === 'hit' && e.by === 0 && e.combo === 1) contact = t
    if (type === 'jump') jumped = t
    if (type === 'hit' || type === 'block' || type === 'parry' || type === 'swing')
      seen.push([t, type, e.side, e.move, 'punish' in e && e.punish])
    observe(...named(...heard))
  })
  for (; t < 2400 && !finished && rep.length < 5; t++) {
    const elapsed = (at: number) => (at < 0 ? -1 : t - at)
    const a = drive({
      age,
      b: elapsed(blocked),
      h: elapsed(contact),
      j: elapsed(jumped),
      cue: present(shown.at(-1)).state,
      demo: age < 0 ? 0 : drill.demo(),
    })
    if (age === 0) speeds.push(drill.speed)
    age++
    const pair = drill.inputs(a)
    reads.input(pair[0])
    m.step(...pair)
    drill.after()
    if (rep.length > won.length) won.push(present(shown.at(-1)).line)
  }
  return { rep, speeds, won, finished, seen, used, shown }
}
for (const who of Object.keys(FIGHTERS))
  for (const free of [false, true]) {
    test(who + (free ? ' fallback' : ' shipped') + ' can earn the four answers with actual match inputs', () => {
      for (const id of ANSWERS) {
        const runs: Record<Answer, Drive> = {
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
          x.used.filter((credit) => credit === id),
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
  ] satisfies [Answer, Drive, number][]) {
    const x = play('sable', false, id, drive, rand)
    assert.equal(x.finished, undefined)
    assert.ok(x.rep.every(([, ok]) => !ok))
  }
})

const tapped: Drive = ({ age, demo }) => demo || (age < 2 ? R : 0)
for (const who of Object.keys(FIGHTERS))
  for (const free of [false, true])
    test(who + (free ? ' fallback' : ' shipped') + ' passes every lesson by doing what the demonstration shows', () => {
      const list = topics(who, free)
      assert.equal(list.length, 8)
      for (const { id } of list)
        for (const rand of [0, 0.4, 0.99]) {
          const x = play(who, free, id, tapped, rand)
          assert.deepEqual(x.finished, { id, attempts: 3 }, `${id} ${rand} ${JSON.stringify(x.won)}`)
          assert.equal(x.speeds.length, 3)
          assert.ok(x.rep.every(([name, ok], i) => name === id && ok && x.rep[i][2] === (i === 2)))
        }
    })

test('every fighter has a lesson for the skill on back and special, named like the move', () => {
  const own = Object.keys(FIGHTERS).map((who) => {
    const skill = topics(who, false)[3],
      { bS, bSS } = FIGHTERS[who].moves
    assert.equal(skill.name.toLowerCase(), plain((bSS ?? bS).name ?? '').toLowerCase())
    return skill.id
  })
  assert.equal(new Set(own).size, own.length)
  for (const id of LESSON_IDS) assert.match(id, /^[a-z]{2,12}$/)
})

test('a lesson in Dawn Mage matches teaches to leave a grab, since nobody can break it there', () => {
  const names = (who: string, rival: string) => lessonsFor(who, rival).map((topic) => topic.name)
  assert.ok(names('ranger', 'mako').includes('Avoid a throw'))
  assert.ok(names('grok', 'ranger').includes('Avoid a throw'))
  assert.ok(names('grok', 'sable').includes('Break a throw'))
})

test('the wrong answer fails with its reason and never counts as a rep', () => {
  const walkThen =
    (keys: number, at: number): Drive =>
    ({ age }) =>
      age >= at && age < at + 3 ? keys : age < at ? R : 0
  for (const [who, id, drive, reason] of [
    ['sable', 'guard', ({ age }) => (age < 2 ? L | D : D), /came in low/],
    ['sable', 'guard', () => L, /stay on your spot/],
    ['sable', 'guard', ({ age }) => (age < 4 ? L | D : L | D | A), /Only block/],
    ['sable', 'throw', walkThen(A, 20), /They block that/],
    ['sable', 'throw', walkThen(G, 3), /Too far away/],
    ['sable', 'escape', ({ age }) => (age < 2 ? R : 0), /Too late/],
    ['ranger', 'dodge', ({ age }) => (age < 2 ? R : 0), /Grabbed/],
    ['mako', 'forge', ({ age }) => (age === 2 ? S : 0), /Hold \[L\] first/],
    ['flint', 'headstone', ({ age }) => (age > 0 && age < 3 ? L | S : age === 30 ? A : 0), /Wait until/],
    ['bram', 'dragline', ({ age }) => (age > 0 && age < 3 ? L | S : 0), /Strike with/],
    ['ranger', 'ball', ({ age }) => (age > 0 && age < 3 ? L | S : 0), /quick bolt|until the ball/],
    ['grok', 'foresight', ({ age }) => (age < 2 ? R : age === 4 ? L | S : 0), /Too early/],
    ['grok', 'foresight', ({ age }) => (age < 2 ? R : 0), /Too late/],
  ] satisfies [string, string, Drive, RegExp][]) {
    const x = play(who, false, id, drive)
    assert.equal(x.finished, undefined, id)
    assert.ok(
      x.rep.every(([, ok]) => !ok),
      id,
    )
    assert.match(x.won[0], reason)
  }
})

test('Foresight against the throw in the last rep of its lesson fails and says why', () => {
  let round = 0
  const x = play('grok', false, 'foresight', (now) => {
    if (now.age === -1) round++
    return round === 3 && now.cue === 'now' ? L | S : tapped(now)
  })
  assert.deepEqual(
    x.rep.slice(0, 3).map(([, ok]) => ok),
    [true, true, false],
  )
  assert.match(x.won[2], /straight through Foresight/)
})

test('the demonstration plays first without counting, a strike skips it and three misses bring it back', () => {
  const x = play('sable', false, 'vanish', ({ cue, age }) => (cue !== 'watch' && age === 2 ? L | S : 0), 0.5, true)
  assert.equal(x.shown[0].state, 'watch')
  assert.ok(x.shown.some((d) => d.line === 'Now you.' && d.wins === 0 && d.attempts === 0))
  assert.deepEqual(x.finished, { id: 'vanish', attempts: 3 })
  const skipped = play('sable', false, 'vanish', ({ age }) => (age < 3 ? A : 0), 0.5, true)
  assert.ok(!skipped.shown.some((d) => d.line === 'Now you.'))
  const lost = play('sable', false, 'vanish', ({ cue, age }) => (cue !== 'watch' && age === 2 ? A : 0), 0.5, true)
  const states = lost.shown.map((d) => d.state).filter((state, i, all) => state !== all[i - 1])
  assert.equal(states.filter((state) => state === 'watch').length, 2)
  assert.equal(states.slice(0, states.lastIndexOf('watch')).filter((state) => state === 'retry').length, 3)
})

test('three misses in a row also show a lesson again that was passed before', () => {
  const lost = play('sable', false, 'vanish', ({ cue, age }) => (cue !== 'watch' && age === 2 ? A : 0), 0.5, false)
  const states = lost.shown.map((d) => d.state).filter((state, i, all) => state !== all[i - 1])
  assert.notEqual(states[0], 'watch')
  assert.equal(states.slice(0, states.indexOf('watch')).filter((state) => state === 'retry').length, 3)
})

test('the way back from all lessons finds its row also when no lesson is left', () => {
  const rows = (...texts: string[]) => texts.map((text) => ({ text }))
  assert.equal(rowOf(rows('Next lesson', 'All lessons', 'Free training'), 'All lessons'), 1)
  assert.equal(rowOf(rows('All lessons', 'Free training'), 'All lessons'), 0)
  assert.equal(rowOf(rows('Resume lesson', 'Next lesson', 'All lessons'), 'All lessons'), 2)
  assert.equal(rowOf(rows('Resume lesson', 'Next lesson'), ''), 0)
})

function school(drive: (age: number, t: number) => number, steps: number, watch = false, id = 'vanish') {
  const { m, events } = match('sable', false),
    shown: Coach[] = [],
    lit: string[] = []
  const lesson = createLesson(id, m, {
    show: (d) => shown.push(d),
    held: (labels) => lit.push(labels.join('+')),
    label: (action) => (action === 'G' ? 'L] [M' : action),
    random: () => 0.5,
    watch,
    done: () => {},
  })
  events.on('*', (...heard) => lesson.hear(...named(...heard)))
  let since = 0
  const states: string[] = []
  for (let t = 0; t < steps; t++) {
    since = m.p === 0 ? 0 : since + 1
    m.step(...lesson.inputs(drive(since, t)))
    lesson.after()
    states.push(present(shown.at(-1)).state)
  }
  return { lesson, shown, lit, states }
}

test('the keys light while they are held, in the demonstration and by the player', () => {
  assert.ok(school(() => 0, 200, true).lit.includes('L+S'))
  const own = school((_, t) => (t >= 20 && t < 30 ? L : 0), 60)
  assert.deepEqual(own.lit, ['L', ''])
  const grab = school(() => 0, 300, true, 'throw')
  assert.ok(grab.lit.includes('L+M'), 'a grab on glass lights both of its buttons')
  assert.match(present(grab.shown[0]).line, /\[L\] \[M\]/)
})

test('a miss stays readable for two seconds, a new strike goes on sooner', () => {
  const pressed = (times: readonly number[]) =>
    school((_, t) => (times.some((at) => t >= at && t < at + 3) ? A : 0), 400).states
  const patient = pressed([20]).filter((state) => state === 'retry').length
  assert.ok(patient >= 120 && patient <= 135, `${patient} steps`)
  const quick = pressed([20, 80]).filter((state) => state === 'retry').length
  assert.ok(quick >= 40 && quick < 70, `${quick} steps`)
  const early = pressed([20, 30]).filter((state) => state === 'retry').length
  assert.equal(early, patient)
})

test('show me again starts the demonstration also in the middle of an attempt', () => {
  const { lesson, shown } = school((_, t) => (t >= 20 && t < 30 ? L : 0), 60)
  assert.notEqual(present(shown.at(-1)).state, 'watch')
  lesson.again()
  assert.equal(present(shown.at(-1)).state, 'watch')
})

test('passed lessons of every fighter survive a reload, unknown names do not', () => {
  const kept: Record<string, string> = {},
    store = {
      getItem: (key: string) => kept[key] ?? null,
      setItem: (key: string, value: string) => {
        kept[key] = value
      },
    }
  const memory = createMemory(store)
  memory.data.skills.push(...LESSON_IDS, 'nonsense')
  memory.data.applied.push('foresight', 'nonsense')
  memory.save()
  const next = createMemory(store)
  assert.deepEqual([...next.data.skills].sort(), [...LESSON_IDS].sort())
  assert.deepEqual(next.data.applied, ['foresight'])
})

test('the next lesson follows the one just passed and comes back to what was left out', () => {
  const list = topics('mako', false),
    ids = list.map((topic) => topic.id)
  assert.equal(present(nextLesson(list, [])).id, 'guard')
  assert.equal(present(nextLesson(list, ['guard', 'throw'], 'throw')).id, 'escape')
  assert.equal(present(nextLesson(list, ['confirm'], 'confirm')).id, 'guard')
  assert.equal(nextLesson(list, ids, 'guard'), undefined)
})

test('a lost fight suggests what it showed: a low guard, a throw, leaving a grab or the own skill', () => {
  const need = (...heard: GameEvent[]) => {
    const { m } = match('grok', false),
      reads = createReads(m, 0)
    m.start()
    m.fight()
    for (const event of heard) reads.hear(...event)
    return reads.suggest([])
  }
  const at = { x: 0, y: 1 },
    sweep: GameEvent = [
      'hit',
      { ...at, side: 0, by: 1, dmg: 40, kind: 'solid', combo: 1, dir: 1, level: 'low', move: 'dB' },
    ],
    blocked: GameEvent = ['block', { ...at, side: 1, by: 0, kind: 'light', dir: 1, move: 'A' }]
  assert.equal(need(), 'foresight')
  assert.equal(need(sweep), 'guard')
  assert.equal(need(blocked, blocked), 'throw')
  assert.equal(need(['throw', { ...at, side: 1 }]), 'escape')
})

test('breaking a throw and leaving a grab are two skills, passing one leaves the other open', () => {
  const ids = (who: string, rival = '', dodges = false) => lessonsFor(who, rival, dodges).map((topic) => topic.id)
  assert.ok(ids('ranger', 'mako').includes('dodge') && !ids('ranger', 'mako').includes('escape'))
  assert.ok(ids('sable', 'mako').includes('escape') && !ids('sable', 'mako').includes('dodge'))
  assert.ok(ids('sable', 'mako', true).includes('escape') && ids('sable', 'mako', true).includes('dodge'))
  const list = lessonsFor('sable', 'mako', true)
  assert.equal(
    present(
      nextLesson(
        list,
        ids('sable', 'mako', true).filter((id) => id !== 'escape'),
      ),
    ).id,
    'escape',
  )
  const { m } = match('sable', false),
    mage = new Match('sable', 'ranger', createEvents(), {})
  for (const [fight, lesson] of [
    [m, 'escape'],
    [mage, 'dodge'],
  ] as const) {
    fight.start()
    fight.fight()
    const reads = createReads(fight, 0)
    reads.hear('throw', { x: 0, y: 1, side: 1 })
    assert.equal(reads.suggest([]), lesson)
  }
  assert.equal(play('sable', false, 'dodge', tapped).finished?.id, 'dodge')
})

test('the use of a passed skill is seen in a fight for every fighter', () => {
  for (const who of Object.keys(FIGHTERS)) {
    const id = topics(who, false)[3].id,
      x = play(who, false, id, tapped)
    assert.ok(
      x.used.filter((credit) => credit === id).length >= (id === 'foresight' ? 2 : 3),
      who + ' ' + x.used.join(),
    )
  }
  for (const id of ['guard', 'throw', 'escape'])
    assert.equal(play('sable', false, id, tapped).used.filter((credit) => credit === id).length, 3, id)
})

test('striking a grab of Dawn Mage before it lands counts as leaving it, striking anything else does not', () => {
  const used = (keys: number, free: boolean) => {
    const events = createEvents(),
      m = new Match('sable', 'ranger', events, { training: true, ...(free && FREE_RULES) }),
      ids: string[] = [],
      reads = createReads(m, 0, { use: (id) => ids.push(id) })
    events.on('*', (...heard) => reads.hear(...named(...heard)))
    let struck = 0
    events.on('hit', (e) => {
      if (e.by === 0) struck++
    })
    for (let late = 0; late < 9 && !ids.includes('dodge'); late++) {
      m.start()
      m.fight()
      m.f[0].x = m.f[0].prevX = -0.45
      m.f[1].x = m.f[1].prevX = 0.45
      for (let t = 0; t < 60; t++) m.step(t >= late && t < late + 2 ? A : 0, t >= 6 && t < 8 ? keys : 0)
    }
    return { dodged: ids.includes('dodge'), struck }
  }
  for (const free of [false, true]) {
    assert.equal(used(G, free).dodged, true, 'free ' + free)
    const other = used(C, free)
    assert.ok(other.struck > 0)
    assert.equal(other.dodged, false)
  }
})

test('whoever is thrown in a Dawn Mage match is told to jump, nobody can break free there', () => {
  for (const [who, foe, line] of [
    ['ranger', 'mako', /^\[U\] Jump before/],
    ['grok', 'ranger', /^\[U\] Jump before/],
    ['grok', 'sable', /Break free/],
  ] as const) {
    const m = new Match(who, foe, createEvents(), {}),
      said: string[] = [],
      hints = createHints({ say: (text) => said.push(text), label: (action) => action, memory: createMemory(null) })
    m.start()
    m.fight()
    hints.on = true
    hints.update(2, m)
    hints.hear('throw', { x: 0, y: 1, side: 1 })
    hints.update(1, m)
    assert.match(present(said.at(-1)), line)
  }
})
