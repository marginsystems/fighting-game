import type { Crowd } from './crowd.ts'
import type { Match } from '../sim/match.ts'
import type { SoundEvent } from './contracts.ts'
import type { Desk } from './mixer.ts'
import type { Place } from './place.ts'

export function createFlock(M: Desk, place: Place): Crowd {
  let free = 0,
    mood = 0,
    last = 0
  const side = () => (M.r() * 2 - 1) * 0.6
  const rustle = (t: number, db: number, wait = 0.12) => {
    if (t < free) return
    free = t + 1.4
    M.play('leaves', { at: t + wait, db, rate: 1.1 + M.r() * 0.3, pan: side(), group: 'crowd', last: 2.4, fall: 1.4 })
  }
  const rise = (t: number, db: number) => {
    free = t + 3
    place.hush(t, 9)
    M.play('flock', { at: t + 0.14, db, pan: -0.35, to: 0.5, group: 'crowd' })
    M.play('flock', { at: t + 0.5, db: db - 5, rate: 0.9, pan: 0.5, to: -0.2, group: 'crowd' })
  }
  const toll = (t: number, db: number) => M.play('temple', { at: t, db, group: 'crowd' })
  const stir = (v: number, t: number) => {
    mood = Math.min(1, mood + v)
    last = t
  }
  return {
    start() {},
    get mood() {
      return mood
    },
    get singing() {
      return 0
    },
    say(name: string, t: number) {
      if (name === 'roar') rise(t, 0)
      else if (name === 'gasp') {
        place.hush(t)
        rustle(t, -1)
      }
    },
    hear(...[name, e, t]: SoundEvent) {
      switch (name) {
        case 'round':
          toll(t + 0.1, -5)
          break
        case 'hit':
          {
            const big = e.kind === 'crush' ? 2 : e.kind === 'heavy' ? 1 : 0
            stir([0.03, 0.11, 0.22][big], t)
            if (e.dead) return
            if (big || e.last) place.hush(t, big === 2 ? 7 : 4)
            if (big === 2 || e.last) rustle(t, 1)
          }
          break
        case 'wall':
        case 'slam':
          stir(0.15, t)
          place.hush(t)
          rustle(t, 2)
          break
        case 'super':
          stir(0.5, t)
          place.hush(t, 8)
          break
        case 'finisher':
          place.hush(t, 14)
          break
        case 'ko':
          stir(1, t)
          rise(t, 1)
          if (e.match) toll(t + 1.6, 0)
          break
        case 'timeup':
          toll(t + 0.2, -1)
          break
      }
    },
    update(_m: Match | null, t: number) {
      const past = Math.min(0.5, Math.max(0, t - last))
      last = t
      mood = Math.max(0, mood - past / 9)
    },
  }
}
