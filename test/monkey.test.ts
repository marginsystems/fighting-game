// @ts-nocheck
import { endFinisher } from '../src/sim/ending.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { table } from './table.ts'
import { chance } from '../src/math.ts'

const KEYS = [
  'KeyA',
  'KeyD',
  'KeyW',
  'KeyS',
  'KeyJ',
  'KeyK',
  'KeyL',
  'KeyU',
  'KeyI',
  'KeyO',
  'Escape',
  'Enter',
  'KeyP',
  'ArrowLeft',
  'ArrowRight',
  'Numpad1',
  'Numpad2',
]
const scenes = (seconds, all) => {
  let left = 0,
    m = null
  const c = {
    own: false,
    pace: 1,
    over: [],
    has: (id) => /cuts|gears|furnace|breaker/.test(id) || (all && /^(enter|win)_/.test(id)),
    play(id, side, match) {
      c.own = true
      c.on = id
      left = seconds
      m = match
    },
    stop() {
      c.own = false
      c.on = null
    },
    now: () => c.on,
    skip() {
      left = 0
    },
    update(real) {
      if (c.own && (left -= real) <= 0) {
        c.own = false
        if (m.phase === 'finisher') endFinisher(m)
      }
    },
  }
  return c
}

for (let seed = 1; seed <= 12; seed++)
  test(`a monkey cannot get the game stuck, run ${seed}`, async () => {
    const r = chance(seed * 31),
      pick = (list) => list[Math.floor(r() * list.length)],
      t = table({ camera: seed % 3 === 0, cinema: seed % 2 ? scenes(1 + r() * 4, seed % 4 === 1) : null }),
      { g } = t,
      held = new Set(),
      wrong = [],
      [error, warn] = [console.error, console.warn],
      page = (hidden) => {
        t.page.hidden = hidden
        for (const f of t.page.listeners.visibilitychange || []) f()
      }
    console.error = console.warn = (...a) => wrong.push(a.map((x) => x?.stack || x).join(' '))
    const DO = [
      [
        0.34,
        () => {
          const c = pick(KEYS),
            down = !held.has(c)
          held[down ? 'add' : 'delete'](c)
          t.key(c, down)
        },
      ],
      [0.04, () => g.act('play', { mode: pick(['ladder', 'versus', 'training']) })],
      [
        0.05,
        () => {
          const p1 = pick(['sable', 'mako'])
          g.act(pick(['hover', 'pick']), { p1, side: 0 })
        },
      ],
      [0.02, () => g.act('pause')],
      [0.04, () => g.act('resume')],
      [0.005, () => g.act('restart')],
      [0.05, () => g.act('rematch')],
      [0.01, () => g.act(pick(['select', 'title']))],
      [0.005, () => g.act('back', { from: pick(['select', 'pause', 'result']) })],
      [0.02, () => g.act('finisher', { id: pick(['cuts', 'gears', 'furnace', 'breaker']) })],
      [0.02, () => g.act('touch', { held: r() < 0.5 ? 0 : Math.floor(r() * 1024) })],
      [
        0.01,
        () =>
          g.act('train', {
            name: pick(['dummy', 'boxes', 'refill', 'meter']),
            value: pick([true, false, 'stand', 'block', 'jump']),
          }),
      ],
      [0.005, () => page(!t.page.hidden)],
      [
        0.02,
        () => {
          if (g.match?.phase === 'fight') pick(g.match.f).hp = 5
        },
      ],
    ]
    try {
      g.start()
      for (let i = 0; i < 2500; i++) {
        let k = r()
        for (const [share, act] of DO)
          if ((k -= share) < 0) {
            act()
            break
          }
        if (r() < 0.1) await t.soon()
        for (let n = Math.floor(r() * 24); n > 0; n--) g.tick(r() < 0.05 ? 0.2 : 1 / 60)
        for (const f of g.match?.f || []) assert.ok(Number.isFinite(f.x + f.y + f.hp), `${f.who} in ${g.flow.place}`)
      }
      for (const c of held) t.key(c, false)
      g.act('touch', { held: 0 })
      page(false)
      let there = false
      for (let i = 0; i < 160 && !there; i++) {
        const p = g.flow.place
        if (p === 'title') g.act('play', { mode: 'ladder' })
        else if (p === 'select') g.act('pick', { p1: 'sable' })
        else if (p === 'pause') g.act('resume')
        else if (p === 'result') g.act('rematch')
        await t.soon()
        t.run(0.25)
        there =
          g.flow.place === 'fight' && !g.paused && g.match.phase === 'fight' && !['demo', 'show'].includes(g.flow.kind)
      }
      assert.ok(there, `stuck in ${g.flow.place}, ${g.flow.kind}, ${g.match?.phase}`)
      const f = g.match.f[0]
      for (const x of g.match.f) x.hp = x.max
      let hears = false
      for (let i = 0; i < 8 && !hears; i++) {
        const key = i % 2 ? 'KeyA' : 'KeyD'
        t.until(() => f.free || g.match.phase !== 'fight', 6)
        if (g.match.phase !== 'fight') break
        t.key(key)
        for (let n = 0; n < 18 && !hears; n++) {
          t.run(1 / 60)
          hears = f.state === 'walk'
        }
        t.key(key, false)
      }
      assert.ok(hears || g.match.phase !== 'fight', 'the keys do nothing')
    } finally {
      console.error = error
      console.warn = warn
    }
    assert.deepEqual(wrong.slice(0, 3), [], 'nothing was reported')
  })
