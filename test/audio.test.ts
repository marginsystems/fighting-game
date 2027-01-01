// @ts-nocheck
import { beginMove } from '../src/sim/attack.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { sense, NAMES, CUES, PLANS, RECORDED } from '../src/audio/scene.ts'
import * as MOVES from '../src/sim/moves.ts'
import { createEvents } from '../src/events.ts'
import { silentGame } from '../dev/audio/silent.ts'
import { createStageSound } from '../src/audio/conductor.ts'
import { water } from '../src/audio/fight.ts'
import { together } from '../src/audio/bank.ts'
import { createAI } from '../src/game/ai.ts'

const LAYOUT = JSON.parse(readFileSync('src/stage/layout.json', 'utf8'))

const bank = JSON.parse(readFileSync('public/audio/bank.json', 'utf8')),
  names = new Set(Object.keys(bank.sounds))
const own = JSON.parse(readFileSync('public/audio/shrine.json', 'utf8')),
  woods = together(bank, own),
  forest = new Set(Object.keys(woods.sounds)),
  WORKERS = ['murmur', 'cheer', 'roar', 'gasp', 'ooh', 'boo', 'clap', 'chant', 'works', 'furnace', 'rain']

test('every sound the code plays is in the bank, and every file of the bank is there', () => {
  for (const f of readdirSync('src/audio').filter((f) => f.endsWith('.ts'))) {
    const text = readFileSync('src/audio/' + f, 'utf8')
    for (const [, n] of text.matchAll(/(?:M\.play|sting)\('(\w+)'/g))
      assert.ok(names.has(n) || forest.has(n), `${f} plays ${n}`)
  }
  for (const f of [...bank.files, ...own.files]) assert.ok(existsSync('public/audio/' + f.url), f.url)
})

test('the supers keep to their time, with our own bodies and with the recorded ones', () => {
  const recorded = MOVES.CINEMA_RECORDED || {
    lastlight: { len: 300 },
    steelmill: { len: 300 },
    throwSable: { len: 92 },
    throwMako: { len: 96 },
  }
  for (const [plans, cues, table] of [
    [PLANS, CUES, MOVES.CINEMA],
    [RECORDED.plans, { ...CUES, ...RECORDED.cues }, recorded],
  ])
    for (const [id, plan] of Object.entries(plans)) {
      let last = 0
      for (const [step, word] of plan) {
        assert.ok(cues[word] || NAMES.includes(word), word)
        assert.ok(step >= last && step < (table[id]?.len ?? 12), `${id} ${word} at ${step}`)
        last = step
      }
    }
})

test('every word of every scene is heard, and nothing is left of a scene that was skipped', () => {
  for (const cues of [CUES, RECORDED.cues])
    for (const key of [...Object.keys(cues), ...NAMES]) {
      if (cues[key]?.length === 0) continue
      const M = paper(),
        show = createStageSound(M),
        [scene, word, nth = 1] = key.includes('.') ? key.split('.') : ['', key],
        taken = cues === RECORDED.cues,
        rules = scene in MOVES.CINEMA || scene === 'throw',
        name = rules ? key : word
      let t = 1
      show.update(
        {
          f: [
            { who: 'sable', x: 0, hp: 9 },
            { who: 'mako', x: 1, hp: 9 },
          ],
          phase: 'off',
          scenes: taken ? {} : MOVES.CINEMA,
        },
        t,
      )
      if (rules)
        show.hear('cinema', { id: scene === 'throw' ? 'throwMako' : scene, side: 0, len: taken ? 999 : undefined }, t)
      else if (scene.startsWith('win')) show.hear('win', { side: 1 }, t)
      else if (scene.startsWith('enter')) show.hear('cue', { name: scene === 'enter_mako' ? 'hook' : 'whip' }, t)
      else show.hear('finisher', { id: scene || 'other', side: 0 }, t)
      for (let i = 1; i < nth; i++) show.hear('cue', { name }, (t += 0.6))
      t += 4
      M.played.length = 0
      show.hear('cue', { name }, t)
      show.update(null, t + 6)
      assert.ok(M.played.length || word === 'silence', `${key} is not heard`)
      if (rules || scene.startsWith('win')) continue
      show.hear('finisher', { id: scene || 'other', side: 0 }, (t += 9))
      show.hear('cue', { name }, t)
      show.hear('cinemaEnd', {}, t)
      M.played.length = 0
      show.scene.update(null, t + 9)
      assert.deepEqual(M.played, [], `${key} goes on after the end`)
    }
})

for (const id of ['cuts', 'gears', 'furnace', 'breaker', 'enter_sable', 'enter_mako', 'win_sable', 'win_mako'])
  test(`the scene ${id} sends words that the sound knows, one after the other`, (it) => {
    const events = createEvents(),
      log = [],
      side = id === 'cuts' || id === 'gears' || id.endsWith('sable') ? 0 : 1,
      long = !id.includes('_'),
      game = silentGame({ who: ['sable', 'mako'], events })
    if (!game.cinema?.has?.(id)) return it.skip('not in the game yet')
    let time = 0
    events.on('cue', (e) => log.push([time, e.name]))
    for (let i = 0; i < 400 && game.match.phase !== 'fight'; i++) game.tick(1 / 60)
    let end = false
    game.cinema.play(id, side, game.match).then(() => {
      end = true
    })
    assert.equal(game.cinema.active, id, 'it runs without a picture')
    for (; time < 25 && game.cinema.active; time += 1 / 60) game.tick(1 / 60)
    assert.ok(time > (long ? 5 : 2) && time < 20, `${time.toFixed(1)} s`)
    assert.ok(log.length > (long ? 4 : 2))
    for (const [, n] of log) assert.ok(sense(n), `${id}: nobody knows "${n}"`)
  })

for (const [side, id] of [
  [0, 'lastlight'],
  [1, 'steelmill'],
])
  test(`the match for a sound file plays ${id} with its cues, in order`, () => {
    const events = createEvents(),
      log = [],
      game = silentGame({ who: ['sable', 'mako'], events })
    events.on('*', (e, name) => log.push([name, e]))
    for (let i = 0; i < 400 && game.match.phase !== 'fight'; i++) game.tick(1 / 60)
    const m = game.match,
      f = m.f[side],
      o = m.f[1 - side]
    assert.equal(m.phase, 'fight')
    f.x = f.prevX = o.x + (side ? 1.2 : -1.2)
    f.meter = 3
    beginMove(m, f, 'T')
    let time = 0
    for (let i = 0; i < 60 * 12 && !log.some(([n]) => n === 'cinemaEnd'); i++) {
      game.tick(1 / 60)
      time += 1 / 60
    }
    const words = log.filter(([n]) => n === 'cue').map(([, e]) => e.name)
    assert.deepEqual(
      words,
      Object.keys(CUES).filter((k) => k.startsWith(id)),
    )
    assert.ok(time > 6 && time < 12, `${time.toFixed(1)} s`)
  })

test('the Shrine has its own list: what is in both comes from there, and the workers are not even loaded', () => {
  assert.ok(!woods.files.some((f) => f.name === 'crowd2') && woods.files.some((f) => f.name === 'fight1'))
  assert.equal(together(bank, null), bank, 'without a list the arena sounds like the first one')
  for (const n of ['hall', 'step_sable', 'step_mako'])
    assert.ok(names.has(n) && woods.sounds[n].every(([f]) => f.startsWith('place_shrine')), n)
  const there = new Set(woods.files.map((f) => f.name))
  for (const [n, takes] of Object.entries(woods.sounds))
    for (const [f, start, length] of takes) {
      assert.ok(there.has(f), n)
      const file = own.files.find((q) => q.name === f)
      if (file) assert.ok(start >= 0.14 && start + length <= file.sec + 0.001, `${n} lies in its file`)
    }
  const heavy = (l) => l.files.reduce((a, f) => a + f.bytes, 0)
  assert.ok(heavy(woods) <= heavy(bank), 'and it is no larger to load')
})

test('in the Shrine water, a wheel and birds are heard, a knockout drives the birds up, and nobody cheers', () => {
  const M = paper(forest),
    show = createStageSound(M),
    f = [
      { who: 'sable', x: 0, hp: 9, max: 9 },
      { who: 'mako', x: 1, hp: 1, max: 9 },
    ],
    m = { f, phase: 'fight', scenes: MOVES.CINEMA }
  show.start(0)
  for (const n of ['falls', 'mill', 'forest']) assert.ok(M.played.includes(n), n)
  let t = 0
  const run = (to) => {
    for (; t < to; t += 1 / 30) show.update(m, t, { props: { hammer: { height: 1 } }, layout: {} })
  }
  run(60)
  assert.ok(M.played.includes('bird') && M.played.includes('leaves'))
  while (!(M.last.bird?.at > t)) run(t + 1 / 30)
  const planned = M.last.bird
  M.played.length = 0
  show.hear('hit', { side: 0, kind: 'crush', x: 1, y: 1 }, t)
  assert.ok(planned.over, 'nor does the bird that was already planned')
  run(t + 6)
  assert.ok(!M.played.includes('bird'), 'the birds are silent after a heavy blow')
  assert.ok(M.played.includes('leaves'))
  run(t + 40)
  assert.ok(M.played.includes('bird'), 'and sing again')
  M.played.length = 0
  show.hear('ko', { side: 1, match: true }, t)
  run(t + 3)
  assert.ok(M.played.includes('flock') && M.played.includes('temple'))
  M.played.length = 0
  show.hear('crash', { x: 1, on: 'floor' }, t)
  assert.ok(M.played.includes('debris') && !M.played.includes('steel'), 'stone slabs do not ring')
  for (const cues of [CUES, RECORDED.cues])
    for (const key of Object.keys(cues)) {
      const [scene, word] = key.includes('.') ? key.split('.') : ['', key]
      show.hear('finisher', { id: scene || 'other', side: 0 }, (t += 9))
      show.hear('cue', { name: word }, t)
      show.hear('cinemaEnd', {}, t)
    }
  for (const n of WORKERS) assert.ok(!M.played.includes(n), n)
})

const LOUD = names
function paper(names = LOUD) {
  const played = [],
    M = {
      played,
      last: {},
      far: false,
      groups: {},
      live: new Set(),
      ctx: { currentTime: 0 },
      r: () => 0.5,
      has: (n) => names.has(n),
      length: () => 1,
      bent: true,
      now: 0,
      away(on) {
        M.far = on
      },
      stop(h) {
        if (h) h.over = true
      },
      level() {},
      duck() {},
      free() {},
      pace() {},
      volume() {},
      still() {},
      play(n, o = {}) {
        assert.ok(names.has(n), `there is no sound "${n}"`)
        played.push(n)
        return (M.last[n] = { name: n, at: o.at ?? 0, end: (o.at ?? 0) + 1, loop: o.loop, amp: {}, src: {} })
      },
    }
  return M
}

test('the whole sound hears a match on the real stage without an error', () => {
  const M = paper(),
    show = createStageSound(M),
    events = createEvents(),
    brains = [createAI(3), createAI(4)],
    stage = { layout: LAYOUT, floor: { lay() {}, update() {} }, props: { hammer: { height: 1 } } }
  let t = 0
  show.start(0)
  events.on('*', (e, name) => show.hear(name, e, t))
  const game = silentGame({ who: ['sable', 'mako'], events, read: (i, m) => brains[i].read(m.f[i], m.f[1 - i], m) })
  for (let i = 0; i < 60 * 45; i++) {
    t += 1 / 60
    game.tick(1 / 60)
    stage.props.hammer.height = Math.max(0, 1 - (t % 7))
    show.update(game.match, t, stage)
  }
  for (const n of ['blow_solid', 'step_mako', 'step_sable', 'call_fight', 'fight_1', 'murmur', 'hammer'])
    assert.ok(M.played.includes(n), `${n} was never heard`)
  assert.equal(water(stage, 0), 0)
  assert.ok(water(stage, -1.95) > 0.3)
})

test('from the title to the rematch: the right piece at the right moment, and nobody announces the fight behind a menu', () => {
  const M = paper(),
    show = createStageSound(M),
    heard = () => M.played.splice(0),
    hear = (n, e = {}) => show.hear(n, e, t)
  let t = 0,
    list
  show.start(0)
  heard()
  show.song('menu', t)
  hear('round', { n: 1 })
  hear('fight')
  hear('ko', { side: 0, by: 1 })
  list = heard()
  assert.ok(M.far)
  assert.deepEqual(
    list.filter((n) => /^(menu|call_|fight_|hit_|tension)/.test(n)),
    ['menu'],
  )
  show.menu('versus', { names: ['sable', 'mako'] }, t)
  assert.deepEqual(
    heard().filter((n) => n.startsWith('call_')),
    ['call_sable', 'call_mako'],
  )
  t = 5
  show.song('fight', t)
  assert.ok(!M.far)
  assert.deepEqual(heard(), ['tension'])
  hear('round', { n: 1 })
  list = heard()
  assert.ok(list.includes('hit_round') && list.includes('call_round1') && !list.includes('fight_1'))
  t = 8
  hear('fight')
  list = heard()
  assert.ok(list.includes('hit_fight') && list.includes('fight_1') && list.includes('call_fight'))
  t = 40
  hear('ko', { side: 0, by: 1, match: true })
  assert.ok(heard().includes('hit_ko'))
  t = 42
  hear('finish', { side: 1 })
  assert.ok(heard().includes('tension'))
  t = 50
  hear('win', { side: 1 })
  show.song('victory', t)
  assert.equal(heard().filter((n) => n === 'victory').length, 1)
  t = 70
  show.song('fight', t)
  hear('round', { n: 1 })
  assert.deepEqual(
    heard().filter((n) => /^(tension|hit_round|victory|menu)$/.test(n)),
    ['tension', 'hit_round'],
  )
})

test('the next match begins without a word about the last one', () => {
  const M = paper(),
    show = createStageSound(M),
    cut = [],
    hear = (n, t, e = {}) => show.hear(n, e, t)
  show.start(0)
  show.fight.cast.splice(0, 2, 'sable', 'mako')
  M.stop = (h) => {
    if (h) cut.push(h.name)
  }
  hear('win', 10, { side: 1, perfect: true })
  hear('round', 10.5, { n: 1 })
  for (const n of ['call_untouched', 'call_makowins', 'mako_win']) assert.ok(cut.includes(n), `${n} is still heard`)
  cut.length = 0
  hear('win', 30, { side: 0 })
  show.menu('versus', { names: ['sable', 'mako'] }, 30.4)
  assert.ok(cut.includes('call_sablewins'))
  cut.length = 0
  hear('round', 32.3, { n: 1 })
  assert.ok(!cut.some((n) => n.startsWith('call_')), 'the names may end')
})

test('the last word of a winner waits for his pose, and after a finisher it does not', () => {
  const M = paper(),
    show = createStageSound(M),
    said = {},
    play = M.play,
    hear = (n, t, e = {}) => show.hear(n, e, t),
    near = (n, t) => assert.ok(Math.abs(said[n] - t) < 0.01, `${n} at ${said[n]}, not ${t}`)
  show.start(0)
  show.fight.cast.splice(0, 2, 'sable', 'mako')
  M.play = (n, o) => {
    const h = play(n, o)
    said[n] = h.at
    return h
  }
  hear('win', 10, { side: 1 })
  near('call_makowins', 10.3)
  near('mako_win', 12.1)
  hear('cue', 10.93, { name: 'rise', x: 0 })
  near('mako_win', 14.1)
  near('call_makowins', 10.3)
  hear('round', 20, { n: 1 })
  hear('win', 30, { side: 1, perfect: true })
  near('call_makowins', 31.8)
  hear('cue', 30.93, { name: 'rise', x: 0 })
  near('call_makowins', 33.3)
  near('mako_win', 35.1)
  hear('round', 40, { n: 1 })
  hear('win', 50, { side: 0 })
  hear('cue', 50.4, { name: 'draw', x: 0 })
  near('sable_win', 53.2)
  hear('round', 60, { n: 1 })
  hear('win', 70, { side: 0 })
  near('sable_win', 72.1)
})

test('words of a scene', () => {
  const want = {
    rain_stop: 'freeze',
    time_stop: 'freeze',
    rain_start: 'release',
    time_start: 'release',
    hanging_drops: 'drops',
    hammer_drop: 'press',
    hammer_rise: 'rise',
    hammer_release: 'latch',
    furnace_door: 'door',
    furnace_roar: 'blaze',
    bone_crack: 'snap',
    heartbeat: 'heart',
    silence: 'silence',
    last_cut: 'cut',
    slash: 'line',
    all_cuts_open: 'open',
    sheathe: 'sheathe',
    impact_big: 'boom',
    chain_hook: 'hook',
    gears_jam: 'jam',
    crane: 'crane',
    bell: 'bell',
    shatter: 'burst',
    lever: 'latch',
    footstep: 'stomp',
    camera_whoosh: 'whip',
    chain: 'chain',
    'cuts.walk': 'stomp',
    'furnace.door': 'door',
    'gears.jam': 'jam',
    throat: 'grab',
    draw_blade: 'draw',
  }
  for (const [word, name] of Object.entries(want)) assert.equal(sense(word), name, word)
  assert.equal(sense('zzz'), undefined)
})

test('phones: a hall gets its sound at the rate of the context, or the browser refuses it and the whole game stays silent', async () => {
  const { cut } = await import('../src/audio/bank.ts'),
    kept = Float32Array.from({ length: 2400 }, (_, i) => i / 2400),
    made = (channels, length, sampleRate) => {
      const d = Array.from({ length: channels }, () => new Float32Array(length))
      return { numberOfChannels: channels, length, sampleRate, getChannelData: (c) => d[c] }
    }
  for (const [rate, n] of [
    [24000, 1200],
    [48000, 2400],
  ]) {
    const s = {
        start: 0.01,
        length: 0.025,
        buffer: { numberOfChannels: 1, sampleRate: 24000, getChannelData: () => kept },
      },
      out = cut({ sampleRate: rate, createBuffer: made }, s),
      d = out.getChannelData(0)
    assert.equal(out.sampleRate, rate)
    assert.equal(out.length, 0.025 * rate)
    for (const i of [0, n >> 2, 100])
      if (i < d.length) assert.ok(Math.abs(d[i] - (240 + (i * 24000) / rate) / 2400) < 1e-3)
  }
})

test('phones: what surrounds the fight is mixed into one channel, in a buffer the context makes', async () => {
  const { narrow } = await import('../src/audio/bank.ts'),
    sides = [Float32Array.of(0.2, 0.4), Float32Array.of(0.6, 0)],
    ctx = {
      createBuffer: (channels, length, sampleRate) => {
        const d = new Float32Array(length)
        return { numberOfChannels: channels, length, sampleRate, getChannelData: () => d }
      },
    }
  const out = narrow({ numberOfChannels: 2, length: 2, sampleRate: 24000, getChannelData: (c) => sides[c] }, ctx)
  assert.equal(out.numberOfChannels, 1)
  assert.equal(out.sampleRate, 24000)
  assert.deepEqual(
    [...out.getChannelData(0)].map((v) => +v.toFixed(3)),
    [0.4, 0.2],
  )
})
