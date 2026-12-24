// The sound: every name the code asks for is in the bank, and every word a scene may send means the right thing.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { sense, NAMES, CUES, PLANS } from '../src/audio/scene.js'
import { CINEMA } from '../src/sim/moves.js'
import { createEvents } from '../src/events.js'
import { silentGame } from '../src/audio/silent.js'
import { createStageSound } from '../src/audio/conductor.js'
import { water } from '../src/audio/fight.js'
import { createAI } from '../src/game/ai.js'

const LAYOUT = JSON.parse(readFileSync('src/stage/layout.json', 'utf8'))

const bank = JSON.parse(readFileSync('public/audio/bank.json', 'utf8')), names = new Set(Object.keys(bank.sounds))

test('every sound the code plays is in the bank, and every file of the bank is there', () => {
  for (const f of readdirSync('src/audio').filter((f) => f.endsWith('.js'))) {
    const text = readFileSync('src/audio/' + f, 'utf8'); for (const [, n] of text.matchAll(/(?:M\.play|sting)\('(\w+)'/g)) assert.ok(names.has(n), `${f} plays ${n}`)
  }
  for (const f of bank.files) assert.ok(existsSync('public/audio/' + f.url), f.url)
})

test('the supers only use sounds that exist, inside their time', () => {
  const alone = ['silence', 'chain', 'leap', 'release', 'freeze']; for (const n of NAMES) assert.ok(names.has(n) || alone.includes(n), n)
  for (const [word, list] of Object.entries(CUES)) for (const [n] of list) assert.ok(NAMES.includes(n), `${word}: ${n}`)
  for (const [id, plan] of Object.entries(PLANS)) { let last = 0; for (const [step, word] of plan) { assert.ok(CUES[word] || NAMES.includes(word), word); assert.ok(step >= last && step < CINEMA[id].len, `${id} ${word} at ${step}`); last = step } }
})

for (const [side, id] of [[0, 'lastlight'], [1, 'steelmill']]) test(`the match for a sound file plays ${id} with its cues, in order`, () => {
  const events = createEvents(), log = [], game = silentGame({ who: ['sable', 'mako'], events }); events.on('*', (e, name) => log.push([name, e]))
  for (let i = 0; i < 400 && game.match.phase !== 'fight'; i++) game.tick(1 / 60)
  const m = game.match, f = m.f[side], o = m.f[1 - side]; assert.equal(m.phase, 'fight'); f.x = f.prevX = o.x + (side ? 1.2 : -1.2); f.meter = 3; m.begin(f, 'T')
  let time = 0; for (let i = 0; i < 60 * 12 && !log.some(([n]) => n === 'cinemaEnd'); i++) { game.tick(1 / 60); time += 1 / 60 }
  const words = log.filter(([n]) => n === 'cue').map(([, e]) => e.name); assert.deepEqual(words, Object.keys(CUES).filter((k) => k.startsWith(id))); assert.ok(time > 6 && time < 12, `${time.toFixed(1)} s`)      // the scene stretches time, so does the file
})

// a mixer that makes no sound and writes down what it is asked for
function paper() {
  const played = [], M = { played, far: false, groups: {}, live: new Set(), ctx: { currentTime: 0 }, r: () => .5, has: (n) => names.has(n), length: () => 1, bent: true, now: 0, away(on) { M.far = on }, stop() {}, level() {}, duck() {}, free() {}, pace() {}, volume() {}, still() {},
    play(n, o = {}) { assert.ok(names.has(n), `there is no sound "${n}"`); played.push(n); return { name: n, at: o.at ?? 0, end: (o.at ?? 0) + 1, loop: o.loop, amp: {}, src: {} } } }; return M
}

test('the whole sound hears a match on the real stage without an error', () => {
  const M = paper(), show = createStageSound(M), events = createEvents(), brains = [createAI(3), createAI(4)], stage = { layout: LAYOUT, floor: { lay() {}, update() {} }, props: { hammer: { height: 1 } } }; let t = 0; show.start(0); events.on('*', (e, name) => show.hear(name, e, t))
  const game = silentGame({ who: ['sable', 'mako'], events, read: (i, m) => brains[i].read(m.f[i], m.f[1 - i], m) }); for (let i = 0; i < 60 * 45; i++) { t += 1 / 60; game.tick(1 / 60); stage.props.hammer.height = Math.max(0, 1 - (t % 7)); show.update(game.match, t, stage) }
  for (const n of ['blow_solid', 'step_mako', 'step_sable', 'call_fight', 'fight_1', 'murmur', 'hammer']) assert.ok(M.played.includes(n), `${n} was never heard`)
  assert.equal(water(stage, 0), 0); assert.ok(water(stage, -1.95) > .3)
})

test('from the title to the rematch: the right piece at the right moment, and nobody announces the fight behind a menu', () => {
  const M = paper(), show = createStageSound(M), heard = () => M.played.splice(0), hear = (n, e = {}) => show.hear(n, e, t); let t = 0, list; show.start(0); heard()
  show.song('menu', t); hear('round', { n: 1 }); hear('fight'); hear('ko', { side: 0, by: 1 }); list = heard(); assert.ok(M.far); assert.deepEqual(list.filter((n) => /^(menu|call_|fight_|hit_|tension)/.test(n)), ['menu'])
  show.menu('versus', { names: ['sable', 'mako'] }, t); assert.deepEqual(heard().filter((n) => n.startsWith('call_')), ['call_sable', 'call_mako'])
  t = 5; show.song('fight', t); assert.ok(!M.far); assert.deepEqual(heard(), ['tension'])
  hear('round', { n: 1 }); list = heard(); assert.ok(list.includes('hit_round') && list.includes('call_round1') && !list.includes('fight_1')); t = 8; hear('fight'); list = heard(); assert.ok(list.includes('hit_fight') && list.includes('fight_1') && list.includes('call_fight'))
  t = 40; hear('ko', { side: 0, by: 1, match: true }); assert.ok(heard().includes('hit_ko')); t = 42; hear('finish', { side: 1 }); assert.ok(heard().includes('tension')); t = 50; hear('win', { side: 1 }); show.song('victory', t); assert.equal(heard().filter((n) => n === 'victory').length, 1)
  t = 70; show.song('fight', t); hear('round', { n: 1 }); assert.deepEqual(heard().filter((n) => /^(tension|hit_round|victory|menu)$/.test(n)), ['tension', 'hit_round'])
})

test('words of a scene', () => {
  const want = { rain_stop: 'freeze', time_stop: 'freeze', rain_start: 'release', time_start: 'release', hanging_drops: 'drops', hammer_drop: 'press', hammer_rise: 'rise', hammer_release: 'latch', furnace_door: 'door', furnace_roar: 'blaze', bone_crack: 'snap', heartbeat: 'heart', silence: 'silence', last_cut: 'cut', slash: 'line', all_cuts_open: 'open', sheathe: 'sheathe', impact_big: 'boom', chain_hook: 'hook', gears_jam: 'jam', crane: 'crane', bell: 'bell', shatter: 'burst', lever: 'latch', footstep: 'stomp', camera_whoosh: 'whip', chain: 'chain', 'cuts.walk': 'stomp', 'furnace.door': 'door', 'gears.jam': 'jam', throat: 'grab', draw_blade: 'draw' }
  for (const [word, name] of Object.entries(want)) assert.equal(sense(word), name, word); assert.equal(sense('zzz'), undefined)
})
