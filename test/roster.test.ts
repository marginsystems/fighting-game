import { present } from './present.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { LOOKS } from '../src/fighter/actor/looks.ts'
import { ROSTER, bulk, styleOf, installedRoster, pairLoader, needsStage } from '../src/fighter/roster.ts'

const actor = (id: string) => ({
  id,
  body: {
    disposed: 0,
    dispose() {
      this.disposed++
    },
  },
})
type Actor = ReturnType<typeof actor>
type Load = (id: string) => Actor | Promise<Actor>
type Pair = Parameters<typeof pairLoader<Actor>>
type Ready = NonNullable<Pair[3]>
function ring(load: Load = actor, ready?: Ready) {
  const cast = ['sable', 'mako'].map(actor)
  const loader = pairLoader(
    cast,
    load,
    (next, retired) => {
      cast.splice(0, 2, ...next)
      for (const h of retired) h.body.dispose()
    },
    ready,
    20,
  )
  return { cast, ...loader }
}

test('only installed bodies are listed, while combat always uses the two original styles', () => {
  assert.deepEqual(installedRoster(null), ['sable', 'mako', 'ranger'])
  assert.deepEqual(installedRoster({ fighters: { flint: { file: 'flint.glb' } } }), [
    'sable',
    'mako',
    'flint',
    'ranger',
  ])
  const old = { sable: { file: 'a' }, mako: { file: 'b' }, vesper: { file: 'c' }, flint: { file: 'd' } }
  assert.deepEqual(installedRoster({ fighters: old }), ['sable', 'mako', 'vesper', 'flint', 'ranger'])
  assert.deepEqual(installedRoster({ fighters: { ...old, wren: {}, bram: { takes: 'e' } } }), [
    'sable',
    'mako',
    'vesper',
    'flint',
    'ranger',
  ])
  assert.deepEqual(
    installedRoster({ fighters: { ...old, wren: { file: 'e' }, bram: { file: 'f' }, grok: { file: 'g' } } }),
    [...ROSTER],
  )
  assert.deepEqual(ROSTER.map(styleOf), ['sable', 'mako', 'sable', 'mako', 'sable', 'mako', 'mako', 'sable'])
  assert.throws(() => styleOf('constructor'), RangeError)
})

test('all pairings are independent, change atomically and reuse live bodies on either side', async () => {
  const { cast, preparePair } = ring()
  for (const a of ROSTER)
    for (const b of ROSTER) {
      const old = cast.slice(),
        apply = await preparePair([a, b])
      assert.deepEqual(cast, old)
      assert.equal(apply(), true)
      assert.equal(apply(), false)
      assert.deepEqual(
        cast.map((h) => h.id),
        [a, b],
      )
      assert.notEqual(cast[0].body, cast[1].body)
      const stock = old.slice()
      for (const h of cast) {
        const i = stock.findIndex((prev) => prev.id === h.id)
        if (i >= 0) assert.equal(h, stock.splice(i, 1)[0])
        assert.equal(h.body.disposed, 0)
      }
      for (const h of stock) assert.equal(h.body.disposed, 1)
    }
})

test('late downloads and unapplied requests can never replace the newest pair', async () => {
  const slow = actor('flint'),
    fast = actor('vesper')
  let finish: ((actor: Actor) => void) | undefined
  const setup = ring((id) =>
    id === 'flint'
      ? new Promise((resolve) => {
          finish = resolve
        })
      : fast,
  )
  const { cast, preparePair } = setup,
    cancel = setup.cancel.bind(setup)
  const pending = preparePair(['vesper', 'flint'])
  const fresh = await preparePair(['mako', 'sable'])
  assert.ok(fresh())
  present(finish)(slow)
  assert.equal((await pending)(), false)
  assert.equal(slow.body.disposed, 1)
  assert.equal(fast.body.disposed, 1)
  assert.deepEqual(
    cast.map((h) => h.id),
    ['mako', 'sable'],
  )
  const stale = await preparePair(['sable', 'mako'])
  cancel()
  assert.equal(stale(), false)
})

test('a failed load leaves the active cast playable and the failed slot can be retried', async () => {
  const spare = actor('vesper')
  let offline = true
  const { cast, preparePair } = ring((id) => {
    if (offline && id === 'flint') return Promise.reject(new Error('network'))
    return Promise.resolve(offline ? spare : actor(id))
  })
  await assert.rejects(preparePair(['vesper', 'flint']), /network/)
  assert.equal(spare.body.disposed, 1)
  await assert.rejects(preparePair(['sable', 'unknown']), RangeError)
  assert.deepEqual(
    cast.map((h) => h.body.disposed),
    [0, 0],
  )
  offline = false
  assert.ok((await preparePair(['vesper', 'flint']))())
})

test('newcomers are made ready while the live pair goes on, and a choice that was given up does not come', async () => {
  const asked: [number, () => boolean][] = []
  let go: (() => void) | undefined
  const { cast, preparePair } = ring(actor, (bodies, wanted) => {
    asked.push([bodies.length, wanted])
    return new Promise((done) => {
      go = done
    })
  })
  const pending = preparePair(['sable', 'vesper'])
  await new Promise((done) => setTimeout(done))
  assert.deepEqual(
    cast.map((h) => h.id),
    ['sable', 'mako'],
  )
  assert.equal(asked[0][0], 1)
  assert.equal(asked[0][1](), true)
  const next = preparePair(['mako', 'sable'])
  assert.equal(asked[0][1](), false)
  assert.ok((await next)())
  assert.equal(asked.length, 1)
  present(go)()
  assert.equal((await pending)(), false)
  assert.deepEqual(
    cast.map((h) => h.id),
    ['mako', 'sable'],
  )
})

test('who is on the way already is not loaded twice, and running past names loads only the last one', async () => {
  const asked: string[] = [],
    { cast, preparePair } = ring((id) => {
      asked.push(id)
      return actor(id)
    }),
    stand = () => cast.map((h) => h.id)
  const looked = preparePair(['vesper', 'mako']),
    picked = preparePair(['vesper', 'mako'])
  assert.equal(looked, picked)
  const apply = await picked
  assert.deepEqual(asked, ['vesper'])
  const both = await preparePair(['vesper', 'flint'])
  assert.equal(apply(), false)
  assert.deepEqual(asked, ['vesper', 'flint'])
  assert.ok(both())
  assert.deepEqual(stand(), ['vesper', 'flint'])
  assert.ok(cast.every((h) => h.body.disposed === 0))
  asked.length = 0
  const past = [preparePair(['sable', 'flint']), preparePair(['mako', 'flint']), preparePair(['sable', 'mako'])],
    all = await Promise.all(past)
  assert.deepEqual(
    all.slice(0, 2).map((f) => f()),
    [false, false],
  )
  assert.ok(all[2]())
  assert.deepEqual(stand(), ['sable', 'mako'])
  assert.deepEqual(asked.slice(-2).sort(), ['mako', 'sable'])
  assert.ok(asked.length <= 3)
  assert.ok(cast.every((h) => h.body.disposed === 0))
})

test('a body that is given up while it is made ready is thrown away only afterwards', async () => {
  const vesper = actor('vesper')
  let go: (() => void) | undefined
  const { cast, preparePair } = ring(
      (id) => (id === 'vesper' ? vesper : actor(id)),
      () =>
        new Promise((done) => {
          go = done
        }),
    ),
    soon = () => new Promise((done) => setTimeout(done))
  const given = preparePair(['sable', 'vesper'])
  await soon()
  assert.ok((await preparePair(['mako', 'sable']))())
  await soon()
  assert.equal(vesper.body.disposed, 0, 'still in the hands of ready()')
  present(go)()
  assert.equal((await given)(), false)
  await soon()
  assert.equal(vesper.body.disposed, 1)
  assert.deepEqual(
    cast.map((h) => h.id),
    ['mako', 'sable'],
  )
})

const kept = (opts: Pair[5], load: Load = actor, ready: Pair[3] = null) => {
  const cast = [actor('sable'), actor('mako')],
    all = [...cast],
    asked: string[] = []
  const loader = pairLoader(
    cast,
    (id) => {
      asked.push(id)
      const h = load(id)
      void Promise.resolve(h).then(
        (h) => all.push(h),
        () => {},
      )
      return h
    },
    (next, gone) => {
      for (const h of gone) h.body.dispose()
      cast.splice(0, 2, ...next)
    },
    ready,
    1,
    opts,
  )
  return {
    cast,
    asked,
    all,
    alive: () => all.filter((h) => !h.body.disposed).length,
    stand: () => cast.map((h) => h.id).join(' '),
    calm: async () => {
      for (let i = 0; i < 40; i++) await new Promise((done) => setTimeout(done))
    },
    go: async (...ids: string[]) => (await loader.preparePair(ids))(),
    ...loader,
  }
}

test('a finished fighter waits unseen and comes back without being made again', async () => {
  const r = kept({ keep: 6 })
  assert.ok(await r.go('vesper', 'sable'))
  assert.deepEqual(r.asked, ['vesper'])
  assert.deepEqual(r.waiting(), ['mako'])
  assert.ok(await r.go('sable', 'mako'))
  assert.ok(await r.go('vesper', 'mako'))
  assert.equal(r.stand(), 'vesper mako')
  assert.deepEqual(r.asked, ['vesper'])
  assert.ok(r.all.every((h) => !h.body.disposed))
  assert.deepEqual(r.waiting(), ['sable'])
  const bodies = r.cast.map((h) => h.body)
  assert.ok(await r.go('mako', 'mako'))
  assert.notEqual(r.cast[0].body, r.cast[1].body, 'a mirror match has two bodies')
  assert.ok(
    r.cast.some((h) => h.body === bodies[1]),
    'one of them is the body that already stood there',
  )
})

test('a heavy fighter is made ahead only where there is room for all, and leaves before the others', async () => {
  const takes = (id: string) => (id === 'grok' ? 4 : bulk(id)),
    others = ['grok', 'vesper', 'flint', 'wren', 'bram', 'ranger'],
    light = ['bram', 'flint', 'ranger', 'vesper', 'wren'],
    fill = async (keep: number, ids: string[]) => {
      const r = kept({ keep, takes })
      r.soon(ids)
      for (let i = 0; i < 12; i++) await r.calm()
      return r
    }
  const small = await fill(6, others)
  assert.deepEqual(small.waiting().sort(), light)
  assert.ok(!small.asked.includes('grok'))
  assert.ok(await small.go('grok', 'mako'))
  assert.equal(small.stand(), 'grok mako')
  assert.ok(await small.go('vesper', 'mako'))
  assert.ok(!small.waiting().includes('grok'), 'he makes room again')
  assert.ok(small.waiting().includes('flint'))
  assert.deepEqual((await fill(6, ['grok'])).waiting(), ['grok'], 'the next one of a ladder comes all the same')
  assert.deepEqual((await fill(10, others)).waiting().sort(), [...others].sort())
  assert.deepEqual((await fill(2, ['grok'])).waiting(), [], 'two units are never enough for him')
})

test('the weight of a fighter follows the size of his pictures, and a computer with 8 GB has room for all', () => {
  for (const [id, { size = 2048 }] of Object.entries(LOOKS)) assert.equal(bulk(id), (size / 2048) ** 2, id)
  const resting = ROSTER.filter((id) => !['sable', 'mako'].includes(id) && (id === 'ranger' || id in LOOKS))
  assert.ok(resting.includes('grok'))
  assert.equal(
    resting.reduce((sum, id) => sum + bulk(id), 0),
    7,
  )
})

test('those who may be chosen next are made one after the other, and a choice comes first', async () => {
  const doors: Record<string, () => void> = {},
    r = kept(
      { keep: 6 },
      (id) =>
        new Promise<Actor>((done) => {
          doors[id] = () => done(actor(id))
        }),
    )
  r.soon(['sable', 'vesper', 'flint', 'wren'])
  await r.calm()
  assert.deepEqual(r.asked, ['vesper'], 'one at a time, and nobody who is here')
  const picked = r.go('vesper', 'sable')
  await r.calm()
  doors.vesper()
  assert.ok(await picked)
  assert.equal(r.stand(), 'vesper sable')
  assert.equal(r.asked.filter((id) => id === 'vesper').length, 1, 'the pick takes the one who is on the way')
  await r.calm()
  assert.deepEqual(r.asked, ['vesper', 'flint'], 'then it goes on')
  doors.flint()
  await r.calm()
  doors.wren()
  await r.calm()
  assert.deepEqual(r.waiting().sort(), ['flint', 'mako', 'wren'])
  r.asked.length = 0
  assert.ok(await r.go('wren', 'flint'))
  assert.deepEqual(r.asked, [])
})

test('a phone makes nobody ahead, never has more than three bodies for one choice, and none waits during a fight', async () => {
  const files: string[] = [],
    r = kept({ keep: 1, most: 3, ahead: false, fetch: (id) => files.push(id) })
  let top = 0
  for (const ids of [
    ['vesper', 'mako'],
    ['flint', 'mako'],
    ['flint', 'sable'],
    ['wren', 'sable'],
  ]) {
    r.soon(['bram', 'flint', 'wren'])
    await r.calm()
    assert.ok(await r.go(...ids))
    top = Math.max(top, r.alive())
    assert.ok(r.waiting().length <= 1)
  }
  assert.equal(top, 3)
  assert.deepEqual([...new Set(files)], ['bram'], 'only the files of the next one come')
  assert.ok(!r.asked.includes('bram'), 'nobody is made ahead')
  const made = r.asked.length
  assert.ok(await r.go('flint', 'sable'))
  assert.equal(r.asked.length, made, 'who stood there last comes back at once')
  r.thin(0)
  await r.calm()
  assert.equal(r.alive(), 2)
  assert.ok(await r.go('sable', 'vesper'))
  await r.calm()
  assert.equal(r.alive(), 2, 'nor afterwards')
  r.soon(['bram'])
  await r.calm()
  assert.deepEqual(r.waiting(), [])
})

test('one who cannot be made ahead is asked for again when somebody wants him, and a closed ring keeps nobody', async () => {
  let offline = true
  const r = kept({ keep: 6 }, (id) => {
    if (offline) return Promise.reject(new Error('offline'))
    return Promise.resolve(actor(id))
  })
  r.soon(['vesper'])
  await r.calm()
  assert.deepEqual(r.waiting(), [])
  offline = false
  assert.ok(await r.go('vesper', 'sable'))
  assert.equal(r.asked.length, 2)
  r.soon(['flint', 'wren'])
  r.thin()
  await r.calm()
  assert.deepEqual(r.waiting(), [])
  assert.equal(r.alive(), 2)
})

test('nobody is made ahead while somebody fights, one who is half done waits, and a choice does not wait for the end of the fight', async () => {
  const doors: Record<string, () => void> = {},
    dressed = [],
    r = kept(
      { keep: 6 },
      (id) =>
        new Promise<Actor>((done) => {
          doors[id] = () => done(actor(id))
        }),
      (bodies) => {
        dressed.push(bodies.length)
        return Promise.resolve()
      },
    )
  r.soon(['vesper', 'flint', 'wren'])
  await r.calm()
  assert.deepEqual(r.asked, ['vesper'])
  r.hold(true)
  doors.vesper()
  await r.calm()
  assert.deepEqual(r.asked, ['vesper'], 'nobody new')
  assert.equal(dressed.length, 0, 'and no shaders for the one who is there')
  const mine = r.go('vesper', 'sable')
  await r.calm()
  assert.ok(await mine, 'chosen: at once')
  assert.equal(r.stand(), 'vesper sable')
  assert.equal(dressed.length, 1)
  await r.calm()
  assert.deepEqual(r.asked, ['vesper'])
  r.hold(false)
  await r.calm()
  assert.deepEqual(r.asked, ['vesper', 'flint'], 'after the fight it goes on')
  r.hold(true)
  doors.flint()
  await r.calm()
  r.hold(false)
  await r.calm()
  assert.deepEqual(r.asked, ['vesper', 'flint', 'wren'])
  doors.wren()
  await r.calm()
  assert.deepEqual(r.waiting().sort(), ['flint', 'mako', 'wren'])
  r.soon(['bram'])
  await r.calm()
  r.hold(true)
  doors.bram()
  await r.calm()
  r.thin()
  await r.calm()
  assert.deepEqual(r.waiting(), [], 'the ring can be closed in the middle of a fight')
  assert.equal(r.alive(), 2)
})

test('shaders that were begun before the fight stop between two steps, and go on at once for whoever is chosen', async () => {
  const steps: number[] = [],
    ready: Ready = async (_bodies, _wanted, free) => {
      for (let i = 0; i < 6; i++) {
        steps.push(i)
        await new Promise((done) => setTimeout(done, 1))
        await free?.()
      }
    },
    r = kept({ keep: 6 }, actor, ready),
    some = async (n: number) => {
      while (steps.length < n) await new Promise((done) => setTimeout(done))
    }
  r.soon(['vesper'])
  await some(2)
  r.hold(true)
  await r.calm()
  const at = steps.length
  assert.ok(at < 6)
  await r.calm()
  assert.equal(steps.length, at, 'it waits in the middle')
  assert.deepEqual(r.waiting(), [])
  assert.ok(await r.go('vesper', 'sable'), 'chosen in the fight')
  assert.equal(steps.length, 6)
  assert.equal(r.stand(), 'vesper sable')
  r.hold(false)
  r.soon(['flint'])
  await some(8)
  r.hold(true)
  await r.calm()
  r.hold(false)
  await some(12)
  await r.calm()
  assert.ok(r.waiting().includes('flint'), 'after the fight it is finished')
  r.soon(['wren'])
  await some(14)
  r.hold(true)
  await r.calm()
  r.thin()
  await r.calm()
  assert.equal(r.alive(), 2, 'closed in the middle: nobody is left behind')
})

const calm = async (n = 40) => {
  for (let i = 0; i < n; i++) await new Promise((done) => setTimeout(done))
}
test('after a lost card everybody is made again: who stands there, who waits, and nobody twice', async () => {
  const r = kept({ keep: 2 }),
    old = r.cast.slice()
  r.forget()
  assert.deepEqual(r.cast, old, 'the old ones stay until the new ones are there')
  await r.calm()
  assert.equal(r.stand(), 'sable mako')
  assert.ok(r.cast.every((h) => !old.includes(h) && !h.body.disposed))
  assert.ok(old.every((h) => h.body.disposed === 1))
  assert.deepEqual(r.asked, ['sable', 'mako'])
  assert.ok(await r.go('vesper', 'mako'))
  assert.deepEqual(r.waiting(), ['sable'])
  const now = r.cast.slice()
  r.forget()
  assert.deepEqual(r.waiting(), [], 'a waiting body has lost its pictures too')
  await r.calm()
  assert.equal(r.stand(), 'vesper mako')
  assert.ok(r.cast.every((h) => !now.includes(h)))
  assert.equal(r.alive(), 2)
})
test('a choice that is on its way when the card goes starts over by itself, also when the card is still away', async () => {
  let away = false,
    stuck: Promise<void> | null = null
  const made: Actor[] = [],
    cast = ['sable', 'mako'].map(actor)
  const loader = pairLoader(
    cast,
    async (id) => {
      if (away) throw new Error('no card')
      if (stuck) await stuck
      const h = actor(id)
      made.push(h)
      return h
    },
    (next, retired) => {
      cast.splice(0, 2, ...next)
      for (const h of retired) h.body.dispose()
    },
    null,
    5,
    { keep: 1, lost: () => away },
  )
  stuck = new Promise(() => {})
  const hangs = loader.preparePair(['vesper', 'mako'])
  await calm(5)
  stuck = null
  loader.forget()
  assert.ok((await hangs)())
  await calm()
  assert.deepEqual(
    cast.map((h) => h.id),
    ['vesper', 'mako'],
  )
  away = true
  const fails = loader.preparePair(['flint', 'mako'])
  await calm(10)
  away = false
  loader.forget()
  assert.ok((await fails)())
  await calm()
  assert.deepEqual(
    cast.map((h) => h.id),
    ['flint', 'mako'],
  )
  assert.ok(cast.every((h) => !h.body.disposed))
  assert.equal(made.filter((h) => !h.body.disposed).length, 2)
  away = true
  const given = loader.preparePair(['bram', 'mako'])
  await calm(10)
  loader.cancel()
  assert.equal(
    await Promise.race([
      given.then(
        () => 'done',
        () => 'done',
      ),
      calm().then(() => 'still waits'),
    ]),
    'done',
    'a choice that is given up does not wait for the card',
  )
})
test('a card lost between the answer and the change, and a choice that is given up', async () => {
  const r = kept({ keep: 2 }),
    first = r.cast.slice(),
    apply = await r.preparePair(['vesper', 'mako'])
  r.forget()
  await r.calm()
  assert.equal(r.stand(), 'sable mako')
  assert.ok(
    r.cast.every((h) => !first.includes(h)),
    'who stands there comes first',
  )
  assert.ok(apply(), 'and the choice that waited is there again')
  await r.calm()
  assert.equal(r.stand(), 'vesper mako')
  assert.ok(r.cast.every((h) => !h.body.disposed))
  assert.deepEqual(r.waiting(), ['sable'])
  assert.equal(r.alive(), 3)
  const early = await r.preparePair(['flint', 'mako'])
  r.forget()
  assert.equal(early(), false, 'used too early: the others stay')
  await r.calm()
  assert.equal(r.stand(), 'vesper mako')
  assert.equal(r.alive(), 2)
  assert.equal(early(), false)
  const old = r.cast.slice()
  r.forget()
  const other = r.preparePair(['bram', 'wren'])
  r.cancel()
  await r.calm()
  assert.equal((await other)(), false)
  assert.equal(r.stand(), 'vesper mako')
  assert.ok(
    r.cast.every((h) => !old.includes(h) && !h.body.disposed),
    'the old pair was asked for once more',
  )
  let shown = 0
  r.forget((put) => {
    shown++
    assert.ok(put())
  })
  await r.calm()
  assert.equal(shown, 1)
})
test('somebody waits only for the choice that counts now, also when an older one never arrives', async () => {
  const said: boolean[] = [],
    doors: Record<string, () => void> = {},
    cast = ['sable', 'mako'].map(actor),
    rest = () => new Promise((go) => setTimeout(go, 5)),
    load: Load = (id) =>
      new Promise<Actor>((go) => {
        doors[id] = () => go(actor(id))
      })
  const p = pairLoader(
    cast,
    load,
    (next) => {
      cast.splice(0, 2, ...next)
    },
    null,
    0,
    { keep: 6, hurry: (on) => said.push(on) },
  )
  const prior = p.preparePair(['vesper', 'mako'])
  await rest()
  assert.deepEqual(said, [true])
  const go = p.preparePair(['flint', 'mako'])
  await rest()
  assert.deepEqual(said, [true], 'one choice after the other is one wait')
  doors.flint()
  assert.ok((await go)())
  assert.deepEqual(said, [true, false], 'vesper still hangs, and nobody waits for her')
  const cancelled = p.preparePair(['wren', 'mako'])
  await rest()
  p.cancel()
  assert.deepEqual(said, [true, false, true, false])
  doors.wren?.()
  doors.vesper()
  assert.equal((await prior)(), false)
  assert.equal((await cancelled)(), false)
  await rest()
  assert.equal(said.length, 4)
})
test('after a lost card the fighters come as fast as they can, and then nobody waits any more', async () => {
  const said: boolean[] = [],
    r = kept({ keep: 2, hurry: (on) => said.push(on) })
  r.forget()
  assert.deepEqual(said, [true])
  await r.calm()
  assert.deepEqual(said, [true, false])
  await r.preparePair(['vesper', 'mako'])
  r.forget()
  await r.calm()
  assert.equal(said.filter((on) => on).length, said.filter((on) => !on).length)
  assert.equal(said.at(-1), false)
})
test('only the mage of the dawn needs the place before she can be made', () => {
  assert.deepEqual(ROSTER.filter(needsStage), ['ranger'])
})
