import type { PlayOptions } from '../src/audio/mixer.ts'
import { load } from '../src/audio/index.ts'
import { createRecord } from '../src/audio/record.ts'
import { ORDER, PIECES, BAR } from './trailer.ts'

const LOUD = 4.5,
  PIC = 1 / 60,
  bars = (n: number) => n * BAR * PIC
export const STARTS: Record<string, number> = Object.fromEntries(
  (() => {
    let t = 0
    return ORDER.map((n): [string, number] => {
      const at = t
      t += PIECES[n].len * PIC
      return [n, at]
    })
  })(),
)
export const LENGTH = ORDER.reduce((t, n) => t + PIECES[n].len * PIC, 0)

export async function score(): Promise<string> {
  const f = createRecord(await load({ small: false }), { seconds: LENGTH + 1, seed: 11 }),
    M = f.M,
    S = STARTS,
    at = (piece: string, picture = 0) => S[piece] + picture * PIC
  const song = (t0: number, t1: number, from: number, loud: number[], fall = 0.05) =>
    loud.map((v, i) => {
      if (!v) return null
      const h = M.play(`fight_${i + 1}`, {
        at: t0,
        from: bars(from),
        group: 'music',
        loop: true,
        db: 20 * Math.log10(v) + LOUD,
        rise: 0.004,
      })
      M.stop(h, t1, fall)
      return h
    })
  const hit = (name: string, t: number, db = 0, o: PlayOptions = {}) =>
      M.play(name, { at: Math.max(0, t), group: 'cue', db, ...o }),
    room = (name: string, t: number, db: number, last: number, o: PlayOptions = {}) =>
      M.play(name, { at: t, group: 'crowd', db, last, fall: 0.8, rise: 0.5, ...o })

  hit('boom', at('hook', 4), 0)
  hit('hit_super', at('hook', 4), -3)
  hit('whip', at('hook', 22), -3)
  hit('heart', at('hook', 72), -3, { last: 1.3, fall: 0.2 })
  song(at('hook', 69), at('title'), 17, [0.6, 0, 0, 0, 0], 0.1)
  hit('rise', at('title') - 1.62, -1, { from: 0.68 })
  hit('whip', at('title') - 0.12, -4)
  hit('hit_fight', at('title'), 0)
  hit('boom', at('title'), -3)
  song(at('title'), at('lastlight'), 0, [1, 1, 1, 0, 0])
  hit('whip', at('sable'), -4)
  hit('whip', at('mako'), -4)
  song(at('rush'), at('lastlight'), 2, [0, 0, 0, 1, 1])
  song(at('lastlight'), at('ko', 100), 8, [1, 1, 1, 1, 1], 0.3)
  hit('hit_finisher', at('gears', 37), -2, { from: 1.6 })
  hit('boom', at('gears', 37), -2)
  song(at('gears'), at('furnace'), 16, [1, 1, 1, 0.9, 0.9])
  hit('rise', at('furnace') - 2.3, -3)
  hit('boom', at('furnace'), -1)
  song(at('furnace'), at('end'), 24, [1, 1, 1, 1, 1])
  hit('hit_fight', at('end'), 0)
  hit('boom', at('end'), -3)
  song(at('end'), at('end', 200), 0, [1, 1, 1, 0.8, 0], 0.12)
  hit('hit_round', at('end', 200), 0)
  hit('boom', at('end', 200), -2)

  const say = (name: string, t: number, take = -1, db = 0) => M.play(name, { at: t, group: 'call', take, db })
  say('call_rites', at('title', 6), 0)
  say('call_sable', at('sable', 2), 0)
  say('call_mako', at('mako', 2), 1)
  say('call_title', at('end', 212), 0, 3)

  M.play('murmur', { at: 0, group: 'crowd', loop: true, db: -8, rise: 0.6 })
  M.play('works', { at: 0, group: 'place', loop: true, db: -6, rise: 0.6 })
  room('gasp', at('hook', 124), -3, 1.6)
  room('cheer', at('title', 4), -5, 2.6)
  room('roar', at('rush', 14), -7, 5)
  room('cheer', at('heavy', 24), -6, 3)
  room('ooh', at('parry', 20), -6, 1.6)
  room('cheer', at('parry', 52), -7, 2.6)
  room('ooh', at('toss', 74), -6, 1.6)
  room('ooh', at('drop', 78), -5, 2)
  room('roar', at('lastlight', 160), -6, 4)
  room('roar', at('steelmill', 150), -6, 3)
  room('roar', at('ko', 102), -3, 5.5)
  room('gasp', at('gears', 165), -4, 2.2)
  room('gasp', at('cuts', 76), -4, 2.2)
  room('ooh', at('breaker', 14), -5, 2)
  room('ooh', at('breaker', 67), -5, 2)
  room('gasp', at('breaker', 230), -3, 2.2)
  room('roar', at('furnace', 190), -4, 6)
  room('chant', at('end', 20), -9, 4)
  f.t = LENGTH
  const wav = await f.done()
  if (!(wav instanceof ArrayBuffer)) throw new Error('Missing score')
  const bytes = new Uint8Array(wav)
  let s = ''
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768))
  return btoa(s)
}
