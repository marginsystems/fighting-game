// The sound: every name the code asks for is in the bank, and every word a scene may send means the right thing.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { sense } from '../src/audio/scene.js'

const bank = JSON.parse(readFileSync('public/audio/bank.json', 'utf8')), names = new Set(Object.keys(bank.sounds))

test('every sound the code plays is in the bank, and every file of the bank is there', () => {
  for (const f of readdirSync('src/audio').filter((f) => f.endsWith('.js'))) {
    const text = readFileSync('src/audio/' + f, 'utf8'); for (const [, n] of text.matchAll(/(?:M\.play|sting)\('(\w+)'/g)) assert.ok(names.has(n), `${f} plays ${n}`)
  }
  for (const f of bank.files) assert.ok(existsSync('public/audio/' + f.url), f.url)
})

test('words of a scene', () => {
  const want = { rain_stop: 'freeze', time_stop: 'freeze', rain_start: 'release', time_start: 'release', hanging_drops: 'drops', hammer_drop: 'press', hammer_rise: 'rise', hammer_release: 'latch', furnace_door: 'door', furnace_roar: 'blaze', bone_crack: 'snap', heartbeat: 'heart', silence: 'silence', last_cut: 'cut', slash: 'line', all_cuts_open: 'open', sheathe: 'sheathe', impact_big: 'boom', chain_hook: 'hook', gears_jam: 'jam', crane: 'crane', bell: 'bell', shatter: 'burst', lever: 'latch', footstep: 'stomp', camera_whoosh: 'whip', chain: 'chain' }
  for (const [word, name] of Object.entries(want)) assert.equal(sense(word), name, word); assert.equal(sense('zzz'), undefined)
})
