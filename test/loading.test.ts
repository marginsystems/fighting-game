import test from 'node:test'
import assert from 'node:assert/strict'
import { arrived, flight, pageLook, turned, watchFiles } from '../src/ui/first.ts'
import { introduced, LINES } from '../src/ui/facts.ts'
import { createHold } from '../src/ui/hold.ts'

const HOLD = 4600,
  FADE = 320

const shown = (i: number, pages: number, ms: number) => {
  const looks = pageLook(i, pages, false),
    at = (ms % (pages * HOLD)) / (pages * HOLD),
    next = looks.findIndex((k) => Number(k.offset) > at),
    a = looks[next - 1],
    b = looks[next],
    k = (at - Number(a.offset)) / (Number(b.offset) - Number(a.offset))
  return Number(a.opacity) + (Number(b.opacity) - Number(a.opacity)) * k
}

test('the loading screen shows one thing after the other, never two', () => {
  for (const pages of [2, 5, 7]) {
    for (let i = 0; i < pages; i++) {
      const offsets = pageLook(i, pages, false).map((k) => Number(k.offset))
      assert.equal(offsets[0], 0)
      assert.equal(offsets.at(-1), 1)
      assert.ok(
        offsets.every((o, n) => !n || o >= offsets[n - 1]),
        'a browser takes no steps back',
      )
    }
    for (let ms = 1; ms < pages * HOLD; ms += 97) {
      const there = Array.from({ length: pages }, (_, i) => shown(i, pages, ms)).filter((o) => o > 0.001)
      assert.ok(there.length <= 1, `${there.length} at ${ms}`)
      if (ms % HOLD > FADE && ms % HOLD < HOLD - FADE) assert.deepEqual(there, [1])
    }
  }
})
test('a tap brings the next page: the old one leaves first, and a tap while it leaves does not skip one', () => {
  for (const now of [0, 10, 900, HOLD - FADE - 1]) assert.equal(turned(now, 3), HOLD - FADE)
  assert.equal(turned(HOLD - FADE + 5, 3), HOLD)
  assert.equal(turned(2 * HOLD + 900, 3), 3 * HOLD - FADE)
  assert.equal(turned(7 * HOLD + 900, 3), 8 * HOLD - FADE, 'also in a later round')
})
test('with less motion the pages stand still', () => {
  assert.ok(pageLook(1, 3, true).every((k) => k.transform === 'translateY(0px)'))
})
test('a spark starts where it was struck, falls in the end and goes out', () => {
  const way = flight(300, 200, -Math.PI / 2, 500, 0.8, 1200),
    height = way.map((k) => Number(/,(-?[\d.]+)px/.exec(String(k.transform))?.[1]))
  assert.match(String(way[0].transform), /^translate\(300\.0px,200\.0px\)/)
  assert.ok(Math.min(...height) < 180 && height[8] > Math.min(...height))
  assert.equal(way[8].opacity, 0)
  assert.ok(way.every((k) => !/NaN|Infinity/.test(String(k.transform))))
})
test('while the game loads every fighter who can be chosen is told of once, each time another one first', () => {
  const ids = Object.keys(LINES),
    label = (a: string) => a.toLowerCase(),
    told = introduced([...ids, 'nobody'], label, 0.5)
  assert.deepEqual(told.map((t) => t.line).sort(), ids.map((id) => LINES[id].line).sort())
  assert.notEqual(told[0].line, LINES[ids[0]].line)
  assert.ok(
    told.every((t) => t.name && /^(\[l\] \+ )?\[s\] (Hold: )?[A-Z]/.test(t.odd)),
    JSON.stringify(told),
  )
  assert.ok(told.some((t) => t.odd.startsWith('[l] + [s] ')))
  assert.deepEqual(introduced([], label, 0.9), [])
})
test('a pause also holds a rehearsal that starts only after it was asked for', async () => {
  const hold = createHold(),
    log: string[] = [],
    play = async () => {
      for (const step of ['one', 'two', 'three']) {
        await hold.wait()
        log.push(step)
        if (step === 'two') hold.set(true)
      }
    },
    turn = () => new Promise((go) => setImmediate(go))
  hold.set(true)
  const all = play()
  await turn()
  assert.deepEqual(log, [])
  hold.set(true)
  hold.set(false)
  await turn()
  assert.deepEqual(log, ['one', 'two'])
  hold.set(false)
  await all
  assert.deepEqual(log, ['one', 'two', 'three'])
  await hold.wait()
})
test('the bar follows the files that are there, and more of them than expected make no jump', () => {
  const way = Array.from({ length: 130 }, (_, n) => arrived(n, 100, 0.1, 0.8))
  assert.equal(way[0], 0.1)
  assert.ok(Math.abs(way[50] - 0.45) < 1e-9)
  assert.ok(way.every((x, n) => !n || x >= way[n - 1]))
  assert.equal(way[100], 0.8)
  assert.equal(way[129], 0.8)
})
test('files are counted from before the call to the end, and then no longer', () => {
  const told: number[] = [],
    asked: PerformanceObserverInit[] = []
  let give = (_: number) => {},
    watched = true
  class Eyes {
    constructor(see: (list: Pick<PerformanceObserverEntryList, 'getEntries'>) => void) {
      give = (n) => {
        if (watched) see({ getEntries: () => Array.from({ length: n }, () => performance.mark('file')) })
      }
    }
    observe(what: PerformanceObserverInit) {
      asked.push(what)
    }
    disconnect() {
      watched = false
    }
  }
  const stop = watchFiles((n) => told.push(n), Eyes)
  assert.deepEqual(asked, [{ type: 'resource', buffered: true }])
  give(9)
  give(1)
  give(4)
  assert.deepEqual(told, [9, 10, 14])
  stop()
  give(5)
  assert.deepEqual(told, [9, 10, 14])
})
