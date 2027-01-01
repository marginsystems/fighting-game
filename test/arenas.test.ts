// @ts-nocheck
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createArenas } from '../src/game/arenas.ts'
import { createRoam, floorAt, standOn } from '../src/game/roam.ts'
import { activeStage, address, arenaName, mountChoice, reload, remember } from '../src/stage/choice.ts'
import { createStageSound } from '../src/audio/conductor.ts'
import { loadBank } from '../src/audio/bank.ts'
import { createMixer } from '../src/audio/mixer.ts'
import { table } from './table.ts'

const soon = () => new Promise((go) => setImmediate(go))
function hall(t, { free = () => true, from = 'foundry' } = {}) {
  const before = activeStage()
  t.after(() => mountChoice(before))
  mountChoice(from)
  const jobs = [],
    entered = [],
    gone = [],
    told = [],
    notes = [],
    kept = [],
    heard = [],
    warmed = []
  const world = {
    arrive: (id, wanted) =>
      new Promise((go, no) =>
        jobs.push({ id, wanted, come: () => go({ id, dispose: () => gone.push(id) }), give: () => go(null), fail: no }),
      ),
    enter(stage, id) {
      entered.push(id)
      assert.equal(stage.id, id)
    },
    update() {},
    sketch() {},
    ahead: { dry: (f) => f() },
  }
  const arenas = createArenas({
    world,
    free,
    match: () => ({}),
    keep: (id) => kept.push(id),
    later: (ms, go) => {
      const t = setImmediate(go)
      return () => clearImmediate(t)
    },
    cinema: {
      settle() {},
      over: [],
      warm: (m, draw, only) => {
        warmed.push(only)
        draw()
      },
    },
    audio: { ahead: (id) => heard.push('ahead ' + id), arena: (id) => heard.push(id) },
    ui: { arena: (d) => told.push(d), toast: (text) => notes.push(text) },
  })
  return { arenas, jobs, entered, gone, told, notes, kept, heard, warmed }
}

test('an arena that was chosen comes in once it is built and nobody fights', async (t) => {
  let fights = true
  const h = hall(t, { free: () => !fights })
  h.arenas.pick('shrine')
  assert.deepEqual(h.told.at(-1).wish, 'shrine')
  h.jobs[0].come()
  await soon()
  h.arenas.update()
  assert.deepEqual(h.entered, [], 'not in the middle of a fight')
  assert.equal(h.arenas.here, 'foundry')
  fights = false
  h.arenas.update()
  assert.deepEqual(h.entered, ['shrine'])
  assert.equal(h.arenas.here, 'shrine')
  assert.equal(h.arenas.wish, null)
  assert.deepEqual(h.kept, ['shrine'])
  assert.deepEqual(h.heard, ['ahead shrine', 'shrine'])
  assert.equal(h.told.at(-1).here, 'shrine')
})

test('the last wish counts, and what was built for another one is thrown away', async (t) => {
  const h = hall(t)
  h.arenas.pick('shrine')
  h.arenas.pick('night-market')
  assert.equal(h.jobs.length, 1, 'one at a time')
  assert.equal(h.jobs[0].wanted(), false)
  h.jobs[0].come()
  await soon()
  assert.deepEqual(h.gone, ['shrine'])
  assert.equal(h.jobs[1].id, 'night-market')
  h.jobs[1].come()
  await soon()
  h.arenas.update()
  assert.deepEqual(h.entered, ['night-market'])
})

test('a press on the arena that stands there takes the wish back', async (t) => {
  const h = hall(t)
  h.arenas.pick('shrine')
  h.arenas.pick('foundry')
  assert.equal(h.arenas.wish, null)
  h.jobs[0].give()
  await soon()
  h.arenas.update()
  assert.deepEqual(h.entered, [])
  assert.equal(h.jobs.length, 1)
  h.arenas.pick('shrine')
  h.jobs[1].come()
  await soon()
  h.arenas.pick('foundry')
  h.arenas.update()
  assert.deepEqual([h.entered, h.gone], [[], ['shrine']], 'also when it is already built')
})

test('an arena that does not come leaves the old one, says so, and can be asked for again', async (t) => {
  const warn = console.warn
  console.warn = () => {}
  t.after(() => {
    console.warn = warn
  })
  const h = hall(t)
  h.arenas.pick('shrine')
  h.jobs[0].fail(new Error('no line'))
  await soon()
  assert.equal(h.arenas.wish, null)
  assert.equal(h.notes.at(-1), 'The Shrine could not load. Try again.')
  h.arenas.pick('shrine')
  assert.equal(h.jobs.length, 2)
  h.jobs[1].fail(Object.assign(new Error('the card was away'), { again: true }))
  await soon()
  await soon()
  assert.equal(h.jobs.length, 3, 'a card that was away is no reason to give up')
  h.jobs[2].come()
  await soon()
  h.arenas.update()
  assert.deepEqual(h.entered, ['shrine'])
})

test('the finishers that need a machine are prepared when the first arena with one comes', async (t) => {
  const go = async (h, id) => {
    h.arenas.pick(id)
    h.jobs.at(-1).come()
    await soon()
    h.arenas.update()
  }
  const h = hall(t, { from: 'night-market' })
  await go(h, 'shrine')
  await go(h, 'foundry')
  assert.deepEqual(h.warmed, [['gears', 'furnace', 'breaker']], 'once')
  const other = hall(t)
  await go(other, 'shrine')
  assert.deepEqual(other.warmed, [])
})

test('a fight waits for the arena that was chosen, and goes on without one that takes too long', async (t) => {
  const h = hall(t)
  assert.equal(h.arenas.settled(), null)
  h.arenas.pick('shrine')
  let over = false
  h.arenas.settled().then(() => {
    over = true
  })
  assert.equal(h.notes.at(-1), 'The Shrine is on the way')
  await soon()
  await soon()
  await soon()
  assert.ok(over)
  assert.equal(h.arenas.wish, null)
  assert.equal(h.notes.at(-1), '')
})

test('Fight right after a tab: the names wait, then the fight begins in the new arena', async (t) => {
  const before = activeStage()
  t.after(() => mountChoice(before))
  mountChoice('foundry')
  const g = table()
  let come
  const entered = []
  Object.assign(g.world, {
    arrive: () =>
      new Promise((go) => {
        come = () => go({ dispose() {} })
      }),
    enter: (s, id) => entered.push(id),
  })
  const old = Object.getOwnPropertyDescriptor(globalThis, 'location')
  Object.defineProperty(globalThis, 'location', { value: { href: 'http://game/', search: '' }, configurable: true })
  t.after(() => {
    if (old) Object.defineProperty(globalThis, 'location', old)
    else delete globalThis.location
  })
  g.g.start()
  g.g.act('arena', { id: 'shrine' })
  assert.equal(g.g.arenas.wish, 'shrine')
  g.g.act('play', { mode: 'ladder' })
  g.g.act('pick', { p1: 'sable', p2: 'mako', mode: 'ladder' })
  await soon()
  g.run(1)
  assert.equal(g.g.flow.place, 'names')
  come()
  await soon()
  g.run(0.1)
  await soon()
  assert.deepEqual(entered, ['shrine'])
  assert.equal(g.g.flow.place, 'fight')
  g.g.act('arena', { id: 'foundry' })
  assert.equal(g.g.arenas.wish, null, 'only the title has the tabs')
})

test('the address keeps the arena for the next start, also where a page may not write it', () => {
  assert.equal(address('shrine', 'http://game/?quality=low'), 'http://game/?quality=low&stage=shrine')
  assert.equal(address('foundry', 'http://game/?stage=shrine&muted='), 'http://game/?muted=')
  const page = (closed) => {
    const p = {
      done: [],
      location: { href: 'http://game/?a=1', reload: () => p.done.push('reload'), replace: (u) => p.done.push(u) },
      history: {
        state: null,
        replaceState(s, n, url) {
          if (closed) throw new Error('closed')
          p.location.href = url
        },
      },
    }
    return p
  }
  const open = page(false)
  remember('shrine', open)
  reload(open)
  assert.deepEqual([open.location.href, open.done], ['http://game/?a=1&stage=shrine', ['reload']])
  const shut = page(true)
  remember('night-market', shut)
  reload(shut)
  assert.deepEqual(shut.done, ['http://game/?a=1&stage=night-market'])
  shut.done.length = 0
  shut.location.href = 'http://game/?a=1'
  remember('foundry', shut)
  reload(shut)
  assert.deepEqual(shut.done, ['reload'])
})

test('one place sinks away while the next one rises, and the music goes on', (t) => {
  const before = activeStage()
  t.after(() => mountChoice(before))
  mountChoice('foundry')
  const sounds = JSON.parse(readFileSync('public/audio/bank.json', 'utf8')).sounds,
    calls = [],
    stopped = [],
    live = new Set()
  const M = {
    live,
    r: () => 0.5,
    has: (name) => name in sounds,
    stop: (h) => {
      if (h) stopped.push(h.name)
    },
    free() {},
    duck() {},
    length: () => 1,
    level() {},
    play(name, o) {
      const h = { name, ...o }
      calls.push(h)
      live.add(h)
      return h
    },
  }
  const show = createStageSound(M),
    { music } = show
  show.start(0)
  M.play('clang', { at: 4.9, group: 'place' })
  M.play('jab', { at: 4.9, group: 'hits' })
  const own = calls.filter((c) => c.loop || c.name === 'clang').map((c) => c.name)
  calls.length = 0
  mountChoice('night-market')
  show.arena(5)
  assert.deepEqual(
    [...new Set(stopped)].sort(),
    [...new Set(own)].sort(),
    'everything that belongs to the place is over, and the blow rings on',
  )
  assert.ok(calls.some((c) => c.name === 'rain' && c.loop))
  assert.equal(show.music, music)
})

test('the sounds both arenas have are not loaded twice', async (t) => {
  const lists = {
      'bank.json': {
        mark: 0,
        files: [
          { name: 'blows', url: 'b', v: '1', bytes: 1 },
          { name: 'crowd2', url: 'c', v: '1', bytes: 1 },
        ],
        sounds: { jab: [['blows', 0, 1]], ooh: [['crowd2', 0, 1]] },
      },
      'shrine.json': {
        mark: 0,
        without: ['crowd2'],
        files: [{ name: 'place', url: 'p', v: '1', bytes: 1 }],
        sounds: { bird: [['place', 0, 1]] },
      },
    },
    asked = []
  const old = globalThis.window
  globalThis.window = {
    OfflineAudioContext: class {
      decodeAudioData(d, ok) {
        ok({ sampleRate: 48000, numberOfChannels: 1, getChannelData: () => new Float32Array(9) })
      }
    },
  }
  t.after(() => {
    globalThis.window = old
  })
  t.mock.method(globalThis, 'fetch', async (url) => {
    asked.push(url.split('?')[0])
    return { ok: true, json: async () => structuredClone(lists[url]), arrayBuffer: async () => new ArrayBuffer(4) }
  })
  const one = await loadBank({ base: '' })
  asked.length = 0
  const two = await loadBank({ base: '', also: 'shrine.json', from: one })
  assert.deepEqual(
    asked.filter((u) => u.length === 1),
    ['p'],
  )
  assert.equal(two.files.blows, one.files.blows)
  assert.deepEqual(Object.keys(two.sounds).sort(), ['bird', 'jab'])
  assert.equal(two.sounds.jab[0].buffer, one.sounds.jab[0].buffer)
})

test('whoever has walked in one arena is put on the floor of the next one', (t) => {
  t.after(() => standOn('foundry'))
  standOn('foundry')
  const roam = createRoam(),
    { me } = roam
  roam.enter()
  me.x = 11
  me.z = 7
  roam.enter()
  assert.deepEqual([me.x, me.z], [11, 7], 'in the same one everybody stays where they were')
  standOn('crossing')
  roam.enter()
  assert.ok(Math.abs(me.z) <= 1.32 && Math.abs(me.x) <= 4.68, `${me.x} ${me.z}`)
  assert.equal(floorAt(me.x, me.z), 0)
})

test('every arena is called by its name', () => {
  assert.deepEqual(['foundry', 'shrine', 'night-market', 'crossing'].map(arenaName), [
    'The Foundry',
    'The Shrine',
    'The Night Market',
    'The Crossing',
  ])
})

test('the room comes back, however quickly the arenas change', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const made = [],
    param = () => ({
      value: 1,
      cancelScheduledValues() {},
      setTargetAtTime(v) {
        this.value = v
      },
      setValueAtTime() {},
      linearRampToValueAtTime() {},
    })
  const node = () => {
    const n = { connect() {}, start() {}, buffer: null }
    for (const k of ['gain', 'frequency', 'Q', 'offset', 'threshold', 'ratio', 'attack', 'release', 'knee'])
      n[k] = param()
    made.push(n)
    return n
  }
  const ctx = new Proxy(
    {
      currentTime: 0,
      sampleRate: 48000,
      destination: {},
      createBuffer: (c, length) => ({ length, copyToChannel() {}, getChannelData: () => new Float32Array(length) }),
    },
    { get: (o, k) => (k in o ? o[k] : /^create/.test(k) ? node : undefined) },
  )
  const piece = (start) => [
      {
        buffer: { sampleRate: 48000, numberOfChannels: 1, getChannelData: () => new Float32Array(48000) },
        start,
        length: 0.1,
      },
    ],
    [hall, wood, none] = [{ hall: piece(0) }, { hall: piece(0.5) }, {}].map((sounds) => ({ sounds }))
  const M = createMixer(ctx, hall),
    wet = made[made.indexOf(M.hall) + 1].gain,
    first = M.hall.buffer
  M.swap(wood)
  assert.equal(wet.value, 0)
  M.swap(hall)
  assert.equal(wet.value, 1)
  t.mock.timers.tick(400)
  assert.equal(M.hall.buffer, first)
  M.swap(wood)
  M.swap(none)
  assert.equal(wet.value, 1)
  M.swap(wood)
  t.mock.timers.tick(400)
  assert.notEqual(M.hall.buffer, first)
  assert.equal(wet.value, 1)
})
