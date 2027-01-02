import test from 'node:test'
import assert from 'node:assert/strict'
import { createLine, createRoom } from '../src/view/line.ts'

const card = (cost: number, hz = 60) => {
  let now = 0,
    free = 0,
    marks = 0,
    lost = false
  const c = {
    SYNC_GPU_COMMANDS_COMPLETE: 1,
    SYNC_STATUS: 2,
    UNSIGNALED: 3,
    SIGNALED: 4,
    flush() {},
    deleteSync() {
      marks--
    },
    fenceSync() {
      if (lost) return null
      marks++
      return { at: free }
    },
    getSyncParameter(m: { at: number }) {
      return lost ? null : m.at <= now ? 4 : 3
    },
  }
  const line = createLine({ getContext: () => c }, { clock: () => now }),
    out = {
      line,
      get marks() {
        return marks
      },
      lose() {
        lost = true
      },
      back() {
        lost = false
        free = now
      },
      run(ms: number) {
        const end = now + ms,
          lag = []
        let sent = 0,
          left = 0,
          dry = 0
        for (; now < end; now += 1000 / hz) {
          if (line.full()) {
            left++
            continue
          }
          if (sent && free < now) dry += now - free
          free = Math.max(free, now) + cost
          lag.push(free - now)
          line.sent()
          sent++
        }
        lag.sort((a, b) => a - b)
        return { sent, left, dry, lag: lag[lag.length >> 1] }
      },
    }
  return out
}
test('no more than three pictures wait for a slow card, and it never runs dry', () => {
  for (const cost of [25, 40, 55, 90]) {
    const r = card(cost).run(6000)
    assert.ok(r.lag <= cost * 3 + 1, `${cost}: ${r.lag}`)
    assert.equal(Math.round(r.dry), 0)
    assert.ok(Math.abs(r.sent - 6000 / cost) < 5, `${cost}: ${r.sent} pictures`)
  }
})
test('a card that keeps up never loses a picture to it', () => {
  for (const [cost, hz] of [
    [2, 60],
    [8, 60],
    [12, 60],
    [16, 60],
    [8, 120],
    [6.5, 144],
    [4, 240],
  ]) {
    const r = card(cost, hz).run(4000)
    assert.equal(r.left, 0, `${cost} ms at ${hz}`)
  }
})
test('the line knows how long the card took for a picture', () => {
  const quick = card(8)
  quick.run(2000)
  const soon = quick.line.took()
  assert.ok(soon > 0 && soon < 18, `${soon}`)
  assert.equal(quick.line.took(), 0, 'told once')
  const slow = card(40)
  slow.run(4000)
  const long = slow.line.took()
  assert.ok(long > 40 && long < 140, `${long}`)
})
test('a slow card keeps its place even when a picture takes longer than half a second', () => {
  for (const cost of [250, 750, 1500, 5000]) {
    const m = card(cost),
      r = m.run(360000)
    assert.ok(Math.abs(r.sent - 360000 / cost) <= 6, `${cost} ms: ${r.sent} pictures`)
    assert.ok(r.lag <= cost * 3 + 1, `${cost} ms: ${r.lag} ms in line`)
    assert.ok(m.marks <= 6)
  }
})
test('after half a second without an answer only one picture goes through, then retries slow down', () => {
  const m = card(Infinity)
  assert.equal(m.run(500).sent, 6)
  assert.equal(m.run(500).sent, 1)
  assert.equal(m.run(500).sent, 0)
  const retries = m.run(60000).sent
  assert.ok(retries > 1 && retries < 60)
  assert.equal(m.marks, 6)
  m.lose()
  assert.equal(m.run(100).left, 0)
  assert.equal(m.marks, 0)
})
test('one stop does not make a slow machine, and three in the line for a moment are none', () => {
  let now = 0,
    deaf = false
  const line = createLine(
      { fenceSync: () => ({}), getSyncParameter: () => (deaf ? 3 : 4), deleteSync() {}, flush() {}, UNSIGNALED: 3 },
      { clock: () => now },
    ),
    run = (n: number, ms: number) => {
      let out = 0
      for (let i = 0; i < n; i++) {
        now += ms
        if (line.full()) out++
        else line.sent()
      }
      return out
    }
  assert.equal(run(200, 1000 / 60), 0)
  now += 300
  deaf = true
  assert.equal(run(5, 1000 / 60), 0, 'a stop, and then the card needs a moment')
  deaf = false
  assert.equal(run(100, 1000 / 60), 0)
  run(60, 42)
  deaf = true
  assert.ok(run(6, 1000 / 60) > 0, 'a machine that is slow all the time')
})
test('a card that is taken away does not stop the game, and nothing is left lying about', () => {
  const m = card(60)
  m.run(1000)
  m.lose()
  assert.equal(m.run(500).left, 0)
  m.back()
  assert.ok(m.run(3000).sent > 40)
  assert.ok(m.marks <= 3, `${m.marks}`)
  let now = 0
  const deaf = createLine(
    { fenceSync: () => ({}), getSyncParameter: () => 3, deleteSync() {}, flush() {}, UNSIGNALED: 3 },
    { clock: () => now },
  )
  for (let i = 0; i < 40; i++) {
    deaf.sent()
    now += 40
  }
  assert.ok(deaf.full())
  now += 501
  assert.ok(!deaf.full(), 'half a second without an answer is enough')
  const old = createLine({})
  old.sent()
  assert.ok(!old.full())
})
test('while the game is built the page waits for the card without holding anything up', async () => {
  let now = 0,
    lost = false
  interface Fence {
    done: boolean
  }
  const way: Fence[] = [],
    c = {
      SYNC_STATUS: 2,
      UNSIGNALED: 3,
      fenceSync: () => {
        if (lost) return null
        const mark = { done: false }
        way.push(mark)
        return mark
      },
      getSyncParameter: (m: Fence) => (lost ? null : m.done ? 4 : 3),
      deleteSync() {},
      flush() {},
    },
    room = createRoom({ getContext: () => c }, { clock: () => now, later: (go) => setImmediate(go) }),
    asked = async (most: number) => {
      let over = false
      const wait = room(most).then(() => {
        over = true
      })
      await new Promise((go) => setImmediate(go))
      await new Promise((go) => setImmediate(go))
      return { wait, over: () => over }
    }
  assert.ok((await asked(1)).over(), 'one may always be on its way, so the card never runs dry')
  const second = await asked(1)
  assert.ok(!second.over(), 'not two')
  way[0].done = true
  await second.wait
  const all = await asked(0)
  way[1].done = true
  await new Promise((go) => setImmediate(go))
  assert.ok(!all.over(), 'everything has to be done')
  way[2].done = true
  await all.wait
  const silent = await asked(0)
  assert.ok(!silent.over())
  now += 10001
  await silent.wait
  const away = await asked(0)
  lost = true
  await away.wait
  await room(0)
  await createRoom({})(0)
})
