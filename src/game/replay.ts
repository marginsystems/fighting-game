import { isList, isRecord } from '../data.ts'
import type { MatchOptions } from '../sim/types.ts'
import type { Rival } from './ladder.ts'
import { ROSTER, styleOf } from '../fighter/roster.ts'
import { FIGHTERS, FREE } from '../sim/moves.ts'
import { REVISION } from '../sim/limits.ts'

export const RULES = (() => {
  let h = 7
  for (const c of JSON.stringify([REVISION, FIGHTERS, FREE])) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0
  return (h >>> 0).toString(36)
})()

type ReplayRules = Omit<MatchOptions, 'fighters' | 'scenes'>
type Mark = [step: number, what: string]
interface TapeOptions {
  who: string[]
  pair?: string[]
  rules?: ReplayRules
  name?: Rival
  free?: boolean
}
export interface TapeData extends Pick<TapeOptions, 'who' | 'pair' | 'free'> {
  v: 1
  rules?: string
  match?: ReplayRules
  name?: object
  steps: number
  keys: number[]
  marks: Mark[]
}

export interface TapeRecorder {
  data: TapeData
  step(a: number, b: number): void
  mark(what: string): void
}
export function createTape({ who, pair, rules, name, free = false }: TapeOptions): TapeRecorder {
  const data: TapeData = {
      v: 1,
      rules: RULES,
      who: [...who],
      ...(pair && { pair: [...pair] }),
      match: { ...rules },
      free,
      name: name ?? {},
      steps: 0,
      keys: [],
      marks: [],
    },
    k = data.keys
  return {
    data,
    step(a: number, b: number) {
      const n = k.length
      if (n && k[n - 3] === a && k[n - 2] === b) k[n - 1]++
      else k.push(a, b, 1)
      data.steps++
    },
    mark(what: string) {
      if (what === 'start' && !data.marks.length && data.steps > 1) {
        const now = k.slice(-3, -1)
        k.length = 0
        k.push(...now, 1)
        data.steps = 1
      }
      data.marks.push([data.steps, what])
    },
  }
}

const whole = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0
const validMarks = (marks: unknown): marks is Mark[] => {
  if (!isList(marks)) return false
  let step = 0
  for (const mark of marks) {
    if (!isList(mark) || !whole(mark[0]) || mark[0] < step || typeof mark[1] !== 'string') return false
    step = mark[0]
  }
  return true
}

function validRules(match: unknown): match is ReplayRules {
  if (!isRecord(match) || 'fighters' in match || 'scenes' in match) return false
  for (const key of ['time', 'rounds']) if (match[key] !== undefined && !Number.isFinite(match[key])) return false
  for (const key of ['training', 'finishers', 'guidedFinish', 'meets'])
    if (match[key] !== undefined && typeof match[key] !== 'boolean') return false
  const hp = match.hp
  return hp === undefined || (isList(hp) && hp.length === 2 && hp.every(Number.isFinite))
}

function validTape(data: unknown): data is TapeData {
  if (!isRecord(data) || !isList(data.who)) return false
  const { who, pair } = data
  if (
    pair !== undefined &&
    (!isList(pair) ||
      pair.length !== 2 ||
      !pair.every((id, i) => typeof id === 'string' && ROSTER.includes(id) && styleOf(id) === who[i]))
  ) {
    throw new Error('Invalid fighter pair')
  }
  return (
    data.v === 1 &&
    who.length === 2 &&
    who.every((id) => typeof id === 'string' && Object.hasOwn(FIGHTERS, id)) &&
    (who[0] !== who[1] || pair !== undefined) &&
    isList(data.keys) &&
    data.keys.every(whole) &&
    validMarks(data.marks) &&
    whole(data.steps) &&
    (data.free === undefined || typeof data.free === 'boolean') &&
    (data.name === undefined || isRecord(data.name)) &&
    (data.rules === undefined || typeof data.rules === 'string') &&
    (data.match === undefined || validRules(data.match))
  )
}

export interface Tape {
  data: TapeData
  old: boolean
  readonly over: boolean
  marks(): string[]
  keys(): [number, number]
}
export function readTape(source: unknown): Tape {
  const data: unknown = typeof source === 'string' ? JSON.parse(source) : source
  if (!validTape(data)) throw new Error('this is not a tape of a fight')
  let step = 0,
    at = 0,
    left = data.keys[2] || 0,
    next = 0
  return {
    data,
    old: data.rules !== RULES,
    get over() {
      return step >= data.steps
    },
    marks() {
      const out: string[] = []
      while (next < data.marks.length && data.marks[next][0] <= step) out.push(data.marks[next++][1])
      return out
    },
    keys(): [number, number] {
      if (step >= data.steps) return [0, 0]
      while (left <= 0) {
        at += 3
        left = data.keys[at + 2] || 1
      }
      left--
      step++
      return [data.keys[at] || 0, data.keys[at + 1] || 0]
    },
  }
}
