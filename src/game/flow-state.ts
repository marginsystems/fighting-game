import type { Lesson } from './lessons.ts'
import type { Duel, Opponent } from './online.ts'
import type { Run } from './ladder.ts'
import type { Tape, TapeData, TapeRecorder } from './replay.ts'
import type { Result } from '../ui/contracts.ts'

export type ApplyPair = () => boolean
export interface Coming {
  ids: string[]
  there: boolean
  go: Promise<ApplyPair | null>
}

export class FlowState {
  place = 'off'
  kind: string | null = null
  mode = 'ladder'
  run: Run | null = null
  ending: Result | null = null
  declare pair: string[]
  offered: string[] = []
  sets = [0, 0]
  keys = 0
  turn = 0
  loading = 0
  coming: Coming | null = null
  lesson: Lesson | null = null
  session: Duel | null = null
  seek: Duel | null = null
  room = ''
  side = 0
  invite = ''
  changed = false
  searching = false
  quickDuel = false
  soloPair: string[] | null = null
  kept: Pick<Run, 'rung' | 'streak' | 'falls'> | null = null
  hall = false
  leaving = false
  players: Opponent[] = []
  over = false
  tape: TapeRecorder | null = null
  last: TapeData | null = null
  player: Tape | null = null

  constructor(pair: string[]) {
    this.pair = pair
  }
}

export const PEOPLE: Record<string, boolean[]> = {
  school: [true, false],
  online: [true, true],
  world: [true, false],
  ladder: [true, false],
  training: [true, false],
  versus: [true, true],
}
export const safe = <T>(fn: () => T): T | undefined => {
  try {
    return fn()
  } catch (e) {
    console.warn('flow', e)
  }
}
export function report(error: unknown): void {
  console.warn('flow', error)
}

export function present(fn: () => Promise<void> | void): void {
  const pending = safe(fn)
  if (pending instanceof Promise) pending.catch(report)
}
