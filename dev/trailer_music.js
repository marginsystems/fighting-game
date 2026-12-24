// The music of the trailer (dev/trailer.js): the fight piece of the game, cut so that its strong bars fall on the cuts, single blows, the crowd and the hall.
// Runs in the page of the trailer: `await (await import('/dev/trailer_music.js')).score()` gives the sound as base64.
import { load } from '../src/audio/index.js'
import { createRecord } from '../src/audio/record.js'
import { ORDER, PIECES, BAR } from './trailer.js'

// in the game the music steps back behind the blows, in the film it leads (dB)
const LOUD = 6.5, PIC = 1 / 60, bars = (n) => n * BAR * PIC
// where every piece begins, in seconds
export const STARTS = Object.fromEntries((() => { let t = 0; return ORDER.map((n) => { const at = t; t += PIECES[n].len * PIC; return [n, at] }) })())
export const LENGTH = ORDER.reduce((t, n) => t + PIECES[n].len * PIC, 0)

export async function score() {
  const f = createRecord(await load({ small: false }), { seconds: LENGTH + 1, seed: 11 }), M = f.M, S = STARTS, at = (piece, picture = 0) => S[piece] + picture * PIC
  // the five layers from bar `from` of the piece, between two moments of the film. loud: how loud every layer is
  const song = (t0, t1, from, loud, fall = .05) => loud.map((v, i) => { if (!v) return null; const h = M.play(`fight_${i + 1}`, { at: t0, from: bars(from), group: 'music', loop: true, db: 20 * Math.log10(v) + LOUD, rise: .004 }); M.stop(h, t1, fall); return h })
  const hit = (name, t, db = 0, o = {}) => M.play(name, { at: Math.max(0, t), group: 'cue', db, ...o }), room = (name, t, db, last, o = {}) => M.play(name, { at: t, group: 'crowd', db, last, fall: .8, rise: .5, ...o })

  // the last cut, at once, and she rushes past. Then it is quiet: her closed eyes, a heart, only the low layer, and the piece climbs to the title
  hit('boom', at('hook', 4), 0); hit('hit_super', at('hook', 4), -3); hit('whip', at('hook', 22), -3); hit('heart', at('hook', 72), -3, { last: 1.3, fall: .2 }); song(at('hook', 69), at('title'), 17, [.6, 0, 0, 0, 0], .1); hit('rise', at('title') - 1.62, -1, { from: .68 }); hit('whip', at('title') - .12, -4)
  // the title and the two faces
  hit('hit_fight', at('title'), 0); hit('boom', at('title'), -3)
  song(at('title'), at('lastlight'), 0, [1, 1, 1, 0, 0])
  hit('whip', at('sable'), -4); hit('whip', at('mako'), -4)
  // the fight: the two high layers come in with the first round
  song(at('rush'), at('lastlight'), 2, [0, 0, 0, 1, 1])
  // the two supers begin on the strongest bar
  song(at('lastlight'), at('ko', 100), 8, [1, 1, 1, 1, 1], .3)
  // the finishers: the quiet part of the piece, it grows back and breaks out with the last one
  hit('hit_finisher', at('gears', 37), -2, { from: 1.6 }); hit('boom', at('gears', 37), -2)
  song(at('gears'), at('furnace'), 16, [1, 1, 1, .9, .9])
  hit('rise', at('furnace') - 2.3, -3)
  hit('boom', at('furnace'), -1); song(at('furnace'), at('end'), 24, [1, 1, 1, 1, 1])
  // the end card: two bars, one last blow, and the hall rings
  hit('hit_fight', at('end'), 0); hit('boom', at('end'), -3); song(at('end'), at('end', 200), 0, [1, 1, 1, .8, 0], .12); hit('hit_round', at('end', 200), 0); hit('boom', at('end', 200), -2)

  // the announcer: the title, both names, and the title once more, whispered, when the hall has gone quiet
  const say = (name, t, take = -1, db = 0) => M.play(name, { at: t, group: 'call', take, db })
  say('call_rites', at('title', 6), 0); say('call_sable', at('sable', 2), 0); say('call_mako', at('mako', 2), 1); say('call_title', at('end', 212), 0, 3)

  // people and machines under everything
  M.play('murmur', { at: 0, group: 'crowd', loop: true, db: -8, rise: .6 }); M.play('works', { at: 0, group: 'place', loop: true, db: -6, rise: .6 })
  room('gasp', at('hook', 124), -3, 1.6); room('cheer', at('title', 4), -5, 2.6); room('roar', at('rush', 14), -7, 5); room('cheer', at('heavy', 24), -6, 3); room('ooh', at('parry', 20), -6, 1.6); room('cheer', at('parry', 52), -7, 2.6); room('ooh', at('toss', 74), -6, 1.6); room('ooh', at('drop', 78), -5, 2); room('roar', at('lastlight', 160), -6, 4); room('roar', at('steelmill', 150), -6, 3)
  room('roar', at('ko', 102), -3, 5.5); room('gasp', at('gears', 165), -4, 2.2); room('gasp', at('cuts', 76), -4, 2.2); room('ooh', at('breaker', 14), -5, 2); room('ooh', at('breaker', 67), -5, 2); room('gasp', at('breaker', 230), -3, 2.2); room('roar', at('furnace', 190), -4, 6); room('chant', at('end', 20), -9, 4)
  f.t = LENGTH; const wav = await f.done(), bytes = new Uint8Array(await new Response(wav).arrayBuffer()); let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768))
  return btoa(s)
}
