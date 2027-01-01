import type { Memory } from './settings.ts'
import { chance } from '../math.ts'
import { STYLE } from '../sim/moves.ts'

export const first = (who: string): 'mako' | 'sable' => (STYLE[who] === 'sable' ? 'mako' : 'sable')
export const against = (who: string, n: number, roster: readonly string[]): string => {
  const all = [first(who), ...roster.filter((id) => id !== who && id !== first(who))]
  return all[n % all.length]
}

export const RUNGS = [
  { level: 1, style: 'even', hp: 0.85, name: 'First shift' },
  { level: 2, style: 'wall', hp: 1, name: 'The wall' },
  { level: 2, style: 'rush', hp: 1, name: 'No patience' },
  { level: 3, style: 'far', hp: 0.86, name: 'Long arms' },
  { level: 3, style: 'grab', hp: 0.9, name: 'Iron hands' },
  { level: 4, style: 'air', hp: 1, name: 'From above' },
  { level: 4, style: 'rush', hp: 1, name: 'Double shift' },
  { level: 5, style: 'even', hp: 1, name: 'The foreman' },
]
const EASE = 0.08,
  TRIES = 3
const HABITS = ['even', 'rush', 'far', 'grab', 'wall', 'air']

export interface Rival {
  level: number
  style: string
  hp: number
  name: string
  n: number
  last: boolean
  endless: boolean
}
export function rung(n: number, seed = 7): Rival {
  if (n < RUNGS.length) return { n, last: n === RUNGS.length - 1, endless: false, ...RUNGS[n] }
  const more = n - RUNGS.length + 1,
    r = chance(seed + n * 13)
  return {
    n,
    last: false,
    endless: true,
    level: 5,
    style: HABITS[Math.floor(r() * HABITS.length)],
    hp: Math.min(1.5, 1 + more * 0.03),
    name: `Night ${more}`,
  }
}

interface RunOptions {
  memory: Memory
  from?: number
  streak?: number
  falls?: number
  score?: (value: number) => void
}

export interface Run {
  rung: number
  streak: number
  falls: number
  over: boolean
  best: number
  news: boolean
  readonly foe: Rival
  won(): void
  lost(): void
  end(): void
  again(): void
}
export function createRun({ memory, from = 0, streak = 0, falls = 0, score = (): void => {} }: RunOptions): Run {
  const run = {
    rung: from,
    streak,
    falls,
    over: false,
    best: memory.data.best,
    news: false,
    get foe() {
      const foe = rung(run.rung)
      if (!foe.endless) foe.hp -= EASE * Math.min(TRIES, run.falls)
      return foe
    },
    won() {
      run.streak++
      run.rung++
      run.falls = 0
      run.news = run.streak > memory.data.best
      memory.data.rung = Math.max(memory.data.rung, run.rung)
      if (run.news) memory.data.best = run.best = run.streak
      memory.save()
    },
    lost() {
      run.falls++
      run.end()
    },
    end() {
      if (run.over) return
      run.over = true
      if (run.streak > 0) score(run.streak)
    },
    again() {
      run.streak = 0
      run.over = false
      run.news = false
    },
  }
  return run
}
export const arcade = (value: number): void => {
  try {
    globalThis.window?.OWA?.score?.(value, { unit: 'wins', board: 'streak' })
  } catch {}
}
