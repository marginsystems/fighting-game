import type { Match } from '../sim/match.ts'
import type { SoundEvent } from './contracts.ts'
import type { Desk, Handle } from './mixer.ts'
import type { Music } from './music.ts'
import { soundOf } from './fight.ts'

export interface Crowd {
  start(t: number): void
  say: (name: string, t: number, options?: Cheer) => void
  readonly mood: number
  readonly singing: number
  hear(...[name, e, t]: SoundEvent): void
  update(m: Match | null, t: number): void
}
interface Cheer {
  db?: number
  wait?: number
  rest?: number
  odds?: number
}
export function createCrowd(M: Desk, music: Music): Crowd {
  let mood = 0,
    last = 0,
    murmur: Handle | null = null,
    chant: Handle | null = null,
    singing = 0,
    free: Record<string, number> = {},
    chain = 0,
    hurt = 1,
    open = true,
    bed = 0,
    called = '',
    turned = 0
  const say = (name: string, t: number, { db = 0, wait = 0.16, rest = 1.6, odds = 1 }: Cheer = {}) => {
    if (t < (free[name] || 0) || t < (free.all || 0) || M.r() > odds) return
    free[name] = t + rest
    free.all = t + 0.55
    const p = (M.r() - 0.5) * 0.5
    M.play(name, {
      at: t + wait + M.r() * 0.09,
      group: 'crowd',
      db: db + mood * 3 - 1.5,
      rate: 0.95 + M.r() * 0.1,
      pan: p,
    })
  }
  const stir = (v: number, t: number) => {
    mood = Math.min(1, mood + v)
    last = t
  }
  const hush = (t: number) => {
    if (chant) {
      M.stop(chant, t, 0.7)
      chant = null
    }
    singing = 0
  }
  return {
    start(t: number) {
      murmur = M.play('murmur', { at: t, group: 'crowd', loop: true, rise: 1.8, from: M.r() * 12 })
    },
    say,
    get mood() {
      return mood
    },
    get singing() {
      return singing
    },
    hear(...[name, e, t]: SoundEvent) {
      switch (name) {
        case 'round':
          hush(t)
          open = true
          hurt = 1
          stir(0.35, t)
          say('cheer', t, { db: e.final ? 0 : -4, wait: 0.5, rest: 3 })
          break
        case 'fight':
          stir(0.2, t)
          break
        case 'hit': {
          const big = e.kind === 'crush' ? 2 : e.kind === 'heavy' ? 1 : 0
          stir([0.03, 0.11, 0.22][big] + (e.counter ? 0.12 : 0), t)
          if (e.dead) return
          if (e.last || big === 2) say('gasp', t, { db: 0, rest: 2.2, odds: 0.85, wait: 0.1 })
          else if (e.punish) say('cheer', t, { db: -5, rest: 2.6, wait: 0.1 })
          else if (big || e.counter) say('ooh', t, { db: e.counter ? 0 : -2.5, rest: 1.8, odds: e.counter ? 0.9 : 0.5 })
          break
        }
        case 'combo':
          if (e.hits) chain = e.hits
          else {
            if (chain >= 5) say('cheer', t, { db: Math.min(0, chain - 9), rest: 3, wait: 0.1 })
            chain = 0
          }
          break
        case 'parry':
          stir(0.15, t)
          say('ooh', t, { db: -1, odds: 0.8 })
          break
        case 'wall':
        case 'slam':
          stir(0.15, t)
          say('ooh', t, { db: -1, odds: 0.75 })
          break
        case 'super':
          stir(0.5, t)
          free.all = 0
          say('gasp', t, { db: 0, wait: 0.12, rest: 2 })
          break
        case 'cinemaEnd':
          say('cheer', t, { db: 0, rest: 3 })
          break
        case 'ko':
          stir(1, t)
          hush(t)
          free = {}
          open = false
          say(e.double ? 'gasp' : 'roar', t, { wait: 0.22, rest: 5 })
          if (e.match) M.play('cheer', { at: t + 3.4, group: 'crowd', db: 0, pan: -0.3 })
          break
        case 'timeup':
          stir(0.4, t)
          hush(t)
          free = {}
          open = false
          say(e.by >= 0 ? 'cheer' : 'boo', t, { wait: 0.3, rest: 4 })
          break
        case 'extra':
          stir(0.4, t)
          say('cheer', t, { rest: 3 })
          break
        case 'finish':
          stir(1, t)
          free = {}
          open = true
          hurt = 0
          say('cheer', t, { db: 1, rest: 3 })
          break
        case 'finisher':
          hush(t)
          free = {}
          open = false
          say('gasp', t, { wait: 0.3, rest: 3 })
          break
        case 'win':
          stir(0.6, t)
          free = {}
          say('cheer', t, { wait: 0.2, rest: 3 })
          M.play('clap', { at: t + 0.8, group: 'crowd' })
          break
      }
    },
    update(m: Match | null, t: number) {
      const past = Math.min(0.5, Math.max(0, t - last))
      last = t
      mood = Math.max(0, mood - past / 9)
      if (m && open && (m.phase === 'fight' || m.phase === 'daze'))
        hurt = m.phase === 'daze' ? 0 : Math.min(...m.f.map((f) => f.hp / (f.max || 1)))
      const v = 0.75 + mood * 1.5
      if (murmur && Math.abs(v - bed) > 0.05) M.level(murmur, (bed = v), t, 0.8)
      const k = open && hurt < 0.33 && music.song !== 'menu' ? 0.35 + 0.65 * (1 - hurt / 0.33) : 0
      const share = m?.f?.map((f) => f.hp / (f.max || 1)),
        ahead = m && share && Math.abs(share[0] - share[1]) > 0.08 ? soundOf(m.f[share[0] > share[1] ? 0 : 1]) : '',
        call = ahead && M.has('chant_' + ahead) ? 'chant_' + ahead : 'chant'
      if (k && (!chant || (call !== called && t > turned)) && M.has(call)) {
        const at = music.song === 'fight' ? music.nextBar(t, 2) : t
        if (chant) M.stop(chant, at, 0.2)
        chant = M.play(call, { at, group: 'crowd', loop: true, db: -80 })
        called = call
        turned = t + 5
        singing = 0
      }
      if (chant && Math.abs(k - singing) > 0.04) {
        singing = k
        if (k) M.level(chant, k, Math.max(t, chant.at), 2)
        else hush(t)
      }
    },
  }
}
