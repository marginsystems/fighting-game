import type { TestContext } from 'node:test'
import type { ArenaState } from '../src/ui/contracts.ts'
import { present } from './present.ts'
import { installWindow } from './flow-round.ts'
import { desk, fighting } from './sound.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createArenas } from '../src/game/arenas.ts'
import { createRoam, floorAt, standOn } from '../src/game/roam.ts'
import { activeStage, address, arenaName, mountChoice, reload, remember } from '../src/stage/choice.ts'
import { createStageSound } from '../src/audio/conductor.ts'
import { loadBank, validIndex, type BankIndex, type Bank } from '../src/audio/bank.ts'
import { createReverb, type Desk } from '../src/audio/mixer.ts'
import { table } from './table.ts'

const soon = () => new Promise((go) => setImmediate(go))
interface HallJob {
  id: string
  wanted: () => boolean
  come(): void
  give(): void
  fail(error: Error): void
}
function hall(t: TestContext, { free = () => true, from = 'foundry' }: { free?: () => boolean; from?: string } = {}) {
  const before = activeStage()
  t.after(() => mountChoice(before))
  mountChoice(from)
  const jobs: HallJob[] = [],
    entered: string[] = [],
    gone: string[] = [],
    told: ArenaState[] = [],
    notes: string[] = [],
    kept: string[] = [],
    heard: string[] = [],
    warmed: string[][] = []
  const world: Parameters<typeof createArenas<{ id: string; dispose(): void }>>[0]['world'] = {
    arrive: (id, wanted = () => true) =>
      new Promise((go, no) =>
        jobs.push({ id, wanted, come: () => go({ id, dispose: () => gone.push(id) }), give: () => go(null), fail: no }),
      ),
    enter(stage, id) {
      entered.push(id)
      assert.equal(stage.id, id)
    },
    update() {},
    sketch() {},
    ahead: { dry: async (f) => f() },
  }
  const arenas = createArenas({
    world,
    free,
    match: () => fighting(),
    keep: (id) => kept.push(id),
    later: (ms, go) => {
      const t = setImmediate(go)
      return () => clearImmediate(t)
    },
    cinema: {
      settle() {},
      over: [],
      warm: async (_m, draw, only) => {
        warmed.push(present(only))
        await draw(1)
      },
    },
    audio: {
      ahead: (id) => heard.push('ahead ' + id),
      arena: (id) => {
        heard.push(id)
        return Promise.resolve()
      },
    },
    ui: {
      arena: (d) => told.push(d),
      toast: (text) => {
        notes.push(text)
        return Promise.resolve()
      },
    },
  })
  return { arenas, jobs, entered, gone, told, notes, kept, heard, warmed }
}

test('an arena that was chosen comes in once it is built and nobody fights', async (t) => {
  let fights = true
  const h = hall(t, { free: () => !fights })
  h.arenas.pick('shrine')
  assert.deepEqual(present(h.told.at(-1)).wish, 'shrine')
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
  assert.equal(present(h.told.at(-1)).here, 'shrine')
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
  const go = async (h: ReturnType<typeof hall>, id: string) => {
    h.arenas.pick(id)
    present(h.jobs.at(-1)).come()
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
  const settled = present(h.arenas.settled()).then(() => {
    over = true
  })
  assert.equal(h.notes.at(-1), 'The Shrine is on the way')
  await soon()
  await soon()
  await soon()
  assert.ok(over)
  await settled
  assert.equal(h.arenas.wish, null)
  assert.equal(h.notes.at(-1), '')
})

test('Fight right after a tab: the names wait, then the fight begins in the new arena', async (t) => {
  const before = activeStage()
  t.after(() => mountChoice(before))
  mountChoice('foundry')
  const g = table()
  let come: (() => void) | undefined
  const entered: string[] = []
  Object.assign(g.world, {
    arrive: () =>
      new Promise((go) => {
        come = () => go({ dispose() {} })
      }),
    enter: (_s: object, id: string) => entered.push(id),
  })
  const old = Object.getOwnPropertyDescriptor(globalThis, 'location')
  Object.defineProperty(globalThis, 'location', { value: { href: 'http://game/', search: '' }, configurable: true })
  t.after(() => {
    if (old) Object.defineProperty(globalThis, 'location', old)
    else Reflect.deleteProperty(globalThis, 'location')
  })
  g.g.start()
  g.g.act('arena', { id: 'shrine' })
  assert.equal(g.g.arenas.wish, 'shrine')
  g.g.act('play', { mode: 'ladder' })
  g.g.act('pick', { p1: 'sable', p2: 'mako', mode: 'ladder' })
  await soon()
  g.run(1)
  assert.equal(g.g.flow.place, 'names')
  present(come)()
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
  const page = (closed: boolean) => {
    const done: string[] = []
    const p = {
      done,
      location: {
        href: 'http://game/?a=1',
        reload: () => done.push('reload'),
        replace: (u: string | URL) => done.push(String(u)),
      },
      history: {
        state: null,
        replaceState(_s: unknown, _n: string, url: string) {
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
  const bank: unknown = JSON.parse(readFileSync('public/audio/bank.json', 'utf8'))
  assert.ok(validIndex(bank))
  const spoken = desk(),
    calls = spoken.sounds,
    stopped: string[] = []
  const M: Desk = {
    ...spoken,
    has: (name) => name in bank.sounds,
    stop(h) {
      if (h) stopped.push(h.name)
    },
    play(name, options) {
      const h = spoken.play(name, options)
      spoken.live.add(h)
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
  const lists: Record<string, BankIndex> = {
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
    asked: string[] = []
  t.after(
    installWindow({
      OfflineAudioContext: class {
        decodeAudioData(_d: ArrayBuffer, ok: (buffer: AudioBuffer) => void) {
          ok(buffer(1, 9, 48000))
        }
      },
    }),
  )
  t.mock.method(globalThis, 'fetch', (url: string) => {
    asked.push(url.split('?')[0])
    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve(structuredClone(lists[url])),
      arrayBuffer: () => Promise.resolve(new ArrayBuffer(4)),
    })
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

function buffer(numberOfChannels: number, length: number, sampleRate: number): AudioBuffer {
  const data = Array.from({ length: numberOfChannels }, () => new Float32Array(length))
  return {
    numberOfChannels,
    length,
    sampleRate,
    duration: length / sampleRate,
    getChannelData: (i) => data[i],
    copyFromChannel(out, ch, offset = 0) {
      out.set(data[ch].subarray(offset, offset + out.length))
    },
    copyToChannel(source, ch, offset = 0) {
      data[ch].set(source, offset)
    },
  }
}

test('the room comes back, however quickly the arenas change', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const wet = {
    value: 1,
    cancelScheduledValues() {},
    setTargetAtTime(v: number) {
      this.value = v
    },
  }
  const ctx = { currentTime: 0, sampleRate: 48000, createBuffer: buffer }
  const piece = (start: number): Bank => ({
    files: {},
    sounds: {
      hall: [
        {
          buffer: buffer(1, 48000, 48000),
          start,
          length: 0.1,
          file: 'room',
          word: 0.1,
          loop: false,
        },
      ],
    },
  })
  const hall = piece(0),
    wood = piece(0.5),
    none: Bank = { sounds: {}, files: {} }
  const convolver: Pick<ConvolverNode, 'buffer'> = { buffer: null }
  const swap = createReverb(ctx, convolver, wet, hall),
    first = convolver.buffer
  swap(wood)
  assert.equal(wet.value, 0)
  swap(hall)
  assert.equal(wet.value, 1)
  t.mock.timers.tick(400)
  assert.equal(convolver.buffer, first)
  swap(wood)
  swap(none)
  assert.equal(wet.value, 1)
  swap(wood)
  t.mock.timers.tick(400)
  assert.notEqual(convolver.buffer, first)
  assert.equal(wet.value, 1)
})
