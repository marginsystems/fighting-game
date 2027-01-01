import { desk, fighting, impact, knockout } from './sound.ts'
import LAYOUT from '../src/stage/layout.json' with { type: 'json' }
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
import { together, validIndex, type BankIndex } from '../src/audio/bank.ts'
import { createAI } from '../src/game/ai.ts'

function readIndex(file: string): BankIndex {
  const data: unknown = JSON.parse(readFileSync(file, 'utf8'))
  assert.ok(validIndex(data))
  return data
}

const bank = readIndex('public/audio/bank.json'),
  names = new Set(Object.keys(bank.sounds))
const own = readIndex('public/audio/shrine.json'),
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
  const recorded = MOVES.CINEMA_RECORDED
  for (const [plans, cues, table] of [
    [PLANS, CUES, MOVES.CINEMA],
    [RECORDED.plans, { ...CUES, ...RECORDED.cues }, recorded],
  ] as const)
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
      const m = fighting()
      m.phase = 'off'
      m.scenes = taken ? {} : MOVES.CINEMA
      m.f[0].x = 0
      m.f[1].x = 1
      m.f[0].hp = m.f[1].hp = 9
      show.update(m, t)
      if (rules)
        show.hear(
          'cinema',
          { id: scene === 'throw' ? 'throwMako' : scene, side: 0, x: 0, face: 1, len: taken ? 999 : 0 },
          t,
        )
      else if (scene.startsWith('win')) show.hear('win', { side: 1, perfect: false }, t)
      else if (scene.startsWith('enter')) show.hear('cue', { x: 0, name: scene === 'enter_mako' ? 'hook' : 'whip' }, t)
      else show.hear('finisher', { id: scene || 'other', name: scene || 'other', side: 0 }, t)
      for (let i = 1; i < Number(nth); i++) show.hear('cue', { x: 0, name }, (t += 0.6))
      t += 4
      M.played.length = 0
      show.hear('cue', { x: 0, name }, t)
      show.update(null, t + 6)
      assert.ok(M.played.length || word === 'silence', `${key} is not heard`)
      if (rules || scene.startsWith('win')) continue
      show.hear('finisher', { id: scene || 'other', name: scene || 'other', side: 0 }, (t += 9))
      show.hear('cue', { x: 0, name }, t)
      show.hear('cinemaEnd', { id: scene || 'other', side: 0 }, t)
      M.played.length = 0
      show.scene.update(null, t + 9)
      assert.deepEqual(M.played, [], `${key} goes on after the end`)
    }
})

for (const id of ['cuts', 'gears', 'furnace', 'breaker', 'enter_sable', 'enter_mako', 'win_sable', 'win_mako'])
  test(`the scene ${id} sends words that the sound knows, one after the other`, async () => {
    const events = createEvents(),
      log: [number, string][] = [],
      side = id === 'cuts' || id === 'gears' || id.endsWith('sable') ? 0 : 1,
      long = !id.includes('_'),
      game = silentGame({ who: ['sable', 'mako'], events })
    assert.ok(game.cinema.has(id), id + ' exists')
    let time = 0
    events.on('cue', (e) => log.push([time, e.name]))
    for (let i = 0; i < 400 && game.match.phase !== 'fight'; i++) game.tick(1 / 60)
    const ended = game.cinema.play(id, side, game.match)
    assert.equal(game.cinema.active, id, 'it runs without a picture')
    for (; time < 25 && game.cinema.active; time += 1 / 60) game.tick(1 / 60)
    assert.ok(time > (long ? 5 : 2) && time < 20, `${time.toFixed(1)} s`)
    assert.equal(game.cinema.active, null)
    await ended
    assert.ok(log.length > (long ? 4 : 2))
    for (const [, n] of log) assert.ok(sense(n), `${id}: nobody knows "${n}"`)
  })

for (const [side, id] of [
  [0, 'lastlight'],
  [1, 'steelmill'],
] as const)
  test(`the match for a sound file plays ${id} with its cues, in order`, () => {
    const events = createEvents(),
      words: string[] = [],
      game = silentGame({ who: ['sable', 'mako'], events })
    let ended = false
    events.on('cue', (e) => words.push(e.name))
    events.on('cinemaEnd', () => {
      ended = true
    })
    for (let i = 0; i < 400 && game.match.phase !== 'fight'; i++) game.tick(1 / 60)
    const m = game.match,
      f = m.f[side],
      o = m.f[1 - side]
    assert.equal(m.phase, 'fight')
    f.x = f.prevX = o.x + (side ? 1.2 : -1.2)
    f.meter = 3
    beginMove(m, f, 'T')
    let time = 0
    for (let i = 0; i < 60 * 12 && !ended; i++) {
      game.tick(1 / 60)
      time += 1 / 60
    }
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
      if (file) {
        assert.ok(file.sec)
        assert.ok(start >= 0.14 && start + length <= file.sec + 0.001, `${n} lies in its file`)
      }
    }
  const heavy = (l: BankIndex) => l.files.reduce((a, f) => a + f.bytes, 0)
  assert.ok(heavy(woods) <= heavy(bank), 'and it is no larger to load')
})

test('in the Shrine water, a wheel and birds are heard, a knockout drives the birds up, and nobody cheers', () => {
  const M = paper(forest),
    show = createStageSound(M),
    m = fighting()
  m.f[0].x = 0
  m.f[1].x = 1
  m.f[0].hp = m.f[0].max = m.f[1].max = 9
  m.f[1].hp = 1
  show.start(0)
  for (const n of ['falls', 'mill', 'forest']) assert.ok(M.played.includes(n), n)
  let t = 0
  const run = (to: number) => {
    for (; t < to; t += 1 / 30) show.update(m, t, { props: { hammer: { height: 1 } }, layout: {} })
  }
  run(60)
  assert.ok(M.played.includes('bird') && M.played.includes('leaves'))
  while (!(M.last.bird?.at > t)) run(t + 1 / 30)
  const planned = M.last.bird
  M.played.length = 0
  show.hear('hit', impact({ side: 0, by: 1, kind: 'crush', x: 1 }), t)
  assert.ok(planned.over, 'nor does the bird that was already planned')
  run(t + 6)
  assert.ok(!M.played.includes('bird'), 'the birds are silent after a heavy blow')
  assert.ok(M.played.includes('leaves'))
  run(t + 40)
  assert.ok(M.played.includes('bird'), 'and sing again')
  M.played.length = 0
  show.hear('ko', knockout(1, true), t)
  run(t + 3)
  assert.ok(M.played.includes('flock') && M.played.includes('temple'))
  M.played.length = 0
  show.hear('crash', { x: 1, y: 0, id: 1, side: 0, hot: false, on: 'floor' }, t)
  assert.ok(M.played.includes('debris') && !M.played.includes('steel'), 'stone slabs do not ring')
  for (const cues of [CUES, RECORDED.cues])
    for (const key of Object.keys(cues)) {
      const [scene, word] = key.includes('.') ? key.split('.') : ['', key]
      show.hear('finisher', { id: scene || 'other', name: scene || 'other', side: 0 }, (t += 9))
      show.hear('cue', { x: 0, name: word }, t)
      show.hear('cinemaEnd', { id: scene || 'other', side: 0 }, t)
    }
  for (const n of WORKERS) assert.ok(!M.played.includes(n), n)
})

const paper = (bankNames = names) => desk(bankNames)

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
    heard = () => M.played.splice(0)
  let t = 0,
    list
  show.start(0)
  heard()
  show.song('menu', t)
  show.hear('round', { n: 1, final: false }, t)
  show.hear('fight', {}, t)
  show.hear('ko', knockout(0, false), t)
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
  show.hear('round', { n: 1, final: false }, t)
  list = heard()
  assert.ok(list.includes('hit_round') && list.includes('call_round1') && !list.includes('fight_1'))
  t = 8
  show.hear('fight', {}, t)
  list = heard()
  assert.ok(list.includes('hit_fight') && list.includes('fight_1') && list.includes('call_fight'))
  t = 40
  show.hear('ko', knockout(0, true), t)
  assert.ok(heard().includes('hit_ko'))
  t = 42
  show.hear('finish', { side: 1 }, t)
  assert.ok(heard().includes('tension'))
  t = 50
  show.hear('win', { side: 1, perfect: false }, t)
  show.song('victory', t)
  assert.equal(heard().filter((n) => n === 'victory').length, 1)
  t = 70
  show.song('fight', t)
  show.hear('round', { n: 1, final: false }, t)
  assert.deepEqual(
    heard().filter((n) => /^(tension|hit_round|victory|menu)$/.test(n)),
    ['tension', 'hit_round'],
  )
})

test('the next match begins without a word about the last one', () => {
  const M = paper(),
    show = createStageSound(M),
    cut: string[] = []
  show.start(0)
  show.fight.cast.splice(0, 2, 'sable', 'mako')
  M.stop = (h) => {
    if (h) cut.push(h.name)
  }
  show.hear('win', { side: 1, perfect: true }, 10)
  show.hear('round', { n: 1, final: false }, 10.5)
  for (const n of ['call_untouched', 'call_makowins', 'mako_win']) assert.ok(cut.includes(n), `${n} is still heard`)
  cut.length = 0
  show.hear('win', { side: 0, perfect: false }, 30)
  show.menu('versus', { names: ['sable', 'mako'] }, 30.4)
  assert.ok(cut.includes('call_sablewins'))
  cut.length = 0
  show.hear('round', { n: 1, final: false }, 32.3)
  assert.ok(!cut.some((n) => n.startsWith('call_')), 'the names may end')
})

test('the last word of a winner waits for his pose, and after a finisher it does not', () => {
  const M = paper(),
    show = createStageSound(M),
    said: Record<string, number> = {},
    play = M.play.bind(M),
    near = (n: string, t: number) => assert.ok(Math.abs(said[n] - t) < 0.01, `${n} at ${said[n]}, not ${t}`)
  show.start(0)
  show.fight.cast.splice(0, 2, 'sable', 'mako')
  M.play = (n, o) => {
    const h = play(n, o)
    said[n] = h.at
    return h
  }
  show.hear('win', { side: 1, perfect: false }, 10)
  near('call_makowins', 10.3)
  near('mako_win', 12.1)
  show.hear('cue', { name: 'rise', x: 0 }, 10.93)
  near('mako_win', 14.1)
  near('call_makowins', 10.3)
  show.hear('round', { n: 1, final: false }, 20)
  show.hear('win', { side: 1, perfect: true }, 30)
  near('call_makowins', 31.8)
  show.hear('cue', { name: 'rise', x: 0 }, 30.93)
  near('call_makowins', 33.3)
  near('mako_win', 35.1)
  show.hear('round', { n: 1, final: false }, 40)
  show.hear('win', { side: 0, perfect: false }, 50)
  show.hear('cue', { name: 'draw', x: 0 }, 50.4)
  near('sable_win', 53.2)
  show.hear('round', { n: 1, final: false }, 60)
  show.hear('win', { side: 0, perfect: false }, 70)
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
    made = (channels: number, length: number, sampleRate: number) => {
      const d = Array.from({ length: channels }, () => new Float32Array(length))
      return { numberOfChannels: channels, length, sampleRate, getChannelData: (c: number) => d[c] }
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
      createBuffer: (channels: number, length: number, sampleRate: number) => {
        const d = new Float32Array(length)
        return { numberOfChannels: channels, length, sampleRate, getChannelData: () => d }
      },
    }
  const out = narrow(
    { numberOfChannels: 2, length: 2, sampleRate: 24000, getChannelData: (c: number) => sides[c] },
    ctx,
  )
  assert.equal(out.numberOfChannels, 1)
  assert.equal(out.sampleRate, 24000)
  assert.deepEqual(
    [...out.getChannelData(0)].map((v) => +v.toFixed(3)),
    [0.4, 0.2],
  )
})
