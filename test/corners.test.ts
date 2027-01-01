import type { CornerRow } from '../src/ui/contracts.ts'
import { present } from './present.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { IN } from '../src/sim/limits.ts'
import { table, type Table, type TableOptions } from './table.ts'

const all = ['walk', 'block', 'strike', 'special', 'throw']
function watch(options?: TableOptions) {
  const t = table(options),
    rows: CornerRow[][] = [[], []],
    calls = [0, 0]
  t.ui.corners = (i, list) => {
    rows[i] = list
    calls[i]++
  }
  return {
    ...t,
    calls,
    ids: (i: number) => rows[i].map((r) => r.id),
    keys: (i: number, id: string) => rows[i].find((r) => r.id === id)?.keys,
  }
}
async function start(t: Table, mode = 'versus') {
  await t.enter(mode)
  t.until(() => t.g.match.phase === 'fight', 9)
}

for (const side of [0, 1])
  test(`only player ${side + 1} learns their five keys`, async () => {
    const t = watch(),
      { g, run, ids } = t
    t.memory.data.taught.push(...all)
    await start(t)
    const check = (...left: string[]) => {
      assert.deepEqual(ids(side), left)
      assert.deepEqual(ids(1 - side), all)
    }
    check(...all)
    g.tap(side, side ? IN.R : IN.L)
    run(0.25)
    check('block', 'strike', 'special', 'throw')
    g.tap(side, IN.G)
    run(1)
    t.events.send('parry', { side, tech: true, x: 0, y: 1 })
    run(0.05)
    check('block', 'strike', 'special', 'throw')
    g.tap(side, IN.A)
    run(0.8)
    check('block', 'special', 'throw')
    g.tap(side, IN.S)
    run(2)
    check('block', 'throw')
    t.events.send('block', { side, by: 1 - side, x: 0, y: 1, dir: 1, kind: 'solid', move: null })
    run(0.05)
    check('throw')
    t.until(() => g.match.f.every((f) => f.free && !f.safe && !f.air) && !g.match.stop, 4)
    const [p, q] = g.match.f
    p.x = -0.34
    q.x = 0.34
    g.tap(side, IN.G)
    t.until(() => g.match.cinema, 1)
    assert.deepEqual(ids(1 - side), [])
    t.until(() => !g.match.cinema, 4)
    check()
    assert.deepEqual(t.memory.data.taught, all)
  })

test('a super leaves both strike and special to learn', async () => {
  const t = watch()
  await start(t)
  t.g.match.f[0].meter = 3
  t.g.tap(0, IN.T)
  t.run(0.05)
  assert.equal(present(t.g.match.f[0].def).super, true)
  assert.deepEqual(t.ids(0), all)
})

test('back follows the fighters, buttons follow each seat, pause and film preserve progress', async () => {
  const t = watch(),
    { g, run, keys, ids, calls } = t
  await start(t)
  run(0.3)
  assert.deepEqual(calls, [1, 1])
  assert.deepEqual(keys(0, 'walk'), ['A', 'D'])
  assert.deepEqual(keys(0, 'block'), ['A'])
  assert.deepEqual(keys(1, 'block'), ['→'])
  assert.deepEqual(keys(1, 'strike'), [','])
  g.match.f[0].x = 1.25
  g.match.f[1].x = -1.25
  run(0.1)
  assert.deepEqual(keys(0, 'block'), ['D'])
  assert.deepEqual(keys(1, 'block'), ['←'])
  t.input.deviceFor = (i) => (i ? 'pad' : 'keys')
  run(0.1)
  assert.deepEqual(keys(1, 'throw'), ['LB'])
  assert.deepEqual(keys(0, 'throw'), ['O'])
  assert.deepEqual(calls, [2, 3])
  g.tap(0, IN.A)
  run(0.1)
  g.act('pause')
  run(0.1)
  assert.deepEqual([ids(0), ids(1)], [[], []])
  t.input.deviceFor = () => 'keys'
  t.input.change(1, 'S', 'KeyP')
  g.act('resume')
  run(0.1)
  assert.deepEqual(keys(1, 'special'), ['P'])
  t.events.send('replay', { on: true })
  run(0.1)
  assert.deepEqual([ids(0), ids(1)], [[], []])
  t.events.send('replay', { on: false })
  run(0.1)
  assert.deepEqual(ids(0), ['walk', 'block', 'special', 'throw'])
  assert.deepEqual(ids(1), all)
})

test('both corners leave at the end of round one and stay away for the rematch', async () => {
  const t = watch(),
    { g, run, until, ids } = t
  await start(t)
  const m = g.match
  for (let round = 1; round <= 2; round++) {
    until(() => m.phase === 'fight' && m.round === round, 9)
    m.f[1].hp = 100
    m.time = 1
    run(0.1)
    assert.equal(m.phase, 'ending')
    assert.deepEqual([ids(0), ids(1)], [[], []])
  }
  until(() => t.ui.open === 'result', 9)
  g.act('rematch')
  until(() => g.match !== m && g.match.phase === 'fight', 9)
  assert.deepEqual(t.calls, [2, 2])
})

test('no corners for solo play, touch controls or hints switched off', async () => {
  for (const mode of ['training', 'ladder', 'touch', 'thumbs', 'off']) {
    const t = watch({ touch: mode === 'touch' })
    if (mode === 'thumbs') t.ui.touch = { on: true, show() {} }
    if (mode === 'off') t.memory.set('hints', false)
    await start(t, mode === 'training' || mode === 'ladder' ? mode : 'versus')
    t.run(0.5)
    assert.deepEqual(t.calls, [0, 0], mode)
  }
})
