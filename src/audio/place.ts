import type { Desk, Handle } from './mixer.ts'
import { clamp } from '../math.ts'
import { activeStage } from '../stage/choice.ts'

export interface SoundStage {
  props?: { hammer?: { height: number } | null }
  layout?: { sun?: number[]; hammer?: { at: number[] }; pools?: number[][] } | null
}
type Soundscape = Record<string, [from: number, to: number, db: number, pan: number]>
const FOUNDRY: Soundscape = {
  hammer: [9, 17, -8, 0.5],
  clang: [5, 13, -7, 0.8],
  steam: [8, 19, -5, 0.8],
  hoist: [16, 34, -6, 0.7],
  groan: [18, 40, -6, 0.6],
  pour: [24, 50, -5, 0.4],
  thunder: [38, 80, -2, 0.3],
}
const HALL = { works: -0.32, furnace: 0.34, rain: 0 }
const STORM: Soundscape = { thunder: [24, 58, -4, 0.64] },
  STREET = { rain: 0 }
const FOREST: Soundscape = { bird: [7, 17, -3, 0.85], leaves: [9, 22, -2, 0.7] },
  SPRING = { falls: -0.14, mill: -0.04, forest: 0 }
export const outdoors = (M: Pick<Desk, 'has'>): boolean => !!M.has?.('falls')

export interface Place {
  beds: Record<string, Handle | null>
  start(t: number): void
  run(until: number): void
  hush(t: number, time?: number): void
  machines(stage: SoundStage | undefined, t: number, centre?: number, mine?: boolean): void
  rain(v: number, t: number, time?: number): void
  level(name: string, v: number, t: number, time?: number): void
}

export function createPlace(M: Desk): Place {
  const wild = outdoors(M),
    market = !wild && activeStage() === 'night-market'
  const rail = !wild && activeStage() === 'crossing'
  let joint = 0
  function wheels(until: number) {
    while (joint < until) {
      M.play('latch', { at: joint, rate: 0.74, last: 0.14, db: -17, low: 1900, pan: -0.15, group: 'place' })
      M.play('latch', { at: joint + 0.1, rate: 0.67, last: 0.13, db: -20, low: 1400, pan: 0.09, group: 'place' })
      joint += 0.5
    }
  }
  const FAR: Soundscape = rail ? {} : wild ? FOREST : market ? STORM : FOUNDRY,
    BEDS: Record<string, number> = rail ? {} : wild ? SPRING : market ? STREET : HALL
  const next: Record<string, number> = {},
    beds: Record<string, Handle | null> = {},
    ram = { y: 1, top: 0, up: true, at: -9 }
  let on = false,
    still = 0,
    song: Handle | null = null
  return {
    beds,
    start(t: number) {
      if (on) return
      on = true
      if (rail) {
        joint = t + 0.15
        beds.works = M.play('works', { at: t, group: 'place', loop: true, rise: 1, rate: 0.72, low: 690, db: -3 })
        beds.wind = M.play('rain', { at: t, group: 'place', loop: true, rise: 1, rate: 0.55, low: 1320, db: -6 })
        return
      }
      for (const [name, pan] of Object.entries(BEDS))
        beds[name] = M.play(name, { at: t, group: 'place', loop: true, rise: 1.6, from: M.r() * 8, pan })
      for (const [name, [a, b]] of Object.entries(FAR)) next[name] = t + 1.5 + (M.r() * (a + b)) / 2
    },
    run(until: number) {
      if (!on) return
      if (rail) return wheels(until)
      for (const [name, [a, b, db, side]] of Object.entries(FAR))
        while (next[name] < until) {
          if (name === 'bird' && next.bird < still) {
            next.bird = still + M.r() * 5
            continue
          }
          const h = M.play(name, {
            at: next[name],
            group: 'place',
            db: db + (M.r() - 0.5) * 4,
            rate: 0.92 + M.r() * 0.16,
            pan: (M.r() * 2 - 1) * side,
          })
          if (name === 'bird') song = h
          next[name] += a + (b - a) * M.r()
        }
    },
    hush(t: number, time = 6) {
      if (!wild || !on) return
      still = Math.max(still, t + time)
      if (song && song.end > t) M.stop(song, t, 0.15)
      song = null
      M.level(beds.forest, 0.25, t, 0.3)
      M.level(beds.forest, 1, still, 5)
    },
    machines(stage: SoundStage | undefined, t: number, centre = 0, mine = false) {
      if (market || rail) return
      const y = stage?.props?.hammer?.height
      if (y === undefined || !(y >= 0)) return
      next.hammer = Infinity
      const x = stage?.layout?.hammer?.at?.[0] ?? 3,
        side = clamp((x - centre * 0.5) / 5, -1, 1) * 0.75
      ram.top = Math.max(ram.top, y)
      if (y < 0.02 && ram.y >= 0.02 && ram.top > 0.3) {
        if (!mine)
          M.play('hammer', {
            at: t,
            group: 'place',
            db: -8.5 + (ram.top - 0.85) * 14,
            rate: (wild ? 0.78 : 0.97) + M.r() * 0.06,
            pan: side,
            low: wild ? 1100 : 0,
          })
        Object.assign(ram, { top: 0, up: false, at: t })
      } else if (!ram.up && y > 0.03 && t - ram.at > 0.7) {
        ram.up = true
        if (!mine && !wild) M.play('steam', { at: t, group: 'place', db: -9, rate: 1.1 + M.r() * 0.1, pan: side })
      }
      ram.y = y
    },
    rain(v: number, t: number, time = 0.5) {
      M.level(beds.rain || beds.falls, v, t, time)
    },
    level(name: string, v: number, t: number, time?: number) {
      M.level(beds[name], v, t, time)
    },
  }
}
