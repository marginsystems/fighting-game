import type { Match } from '../sim/match.ts'
import type { Fighter } from '../sim/fighter.ts'
import type { GameEvent } from '../events.ts'
import { IN } from '../sim/limits.ts'

export const ATTACK = IN.A | IN.B | IN.C | IN.S | IN.T | IN.G

export interface Desk {
  readonly m: Match
  readonly p: Fighter
  readonly q: Fighter
  readonly wins: number
  readonly age: number
  readonly delay: number
  random(): number
  key(action: string): string
  say(line: string, now?: boolean): void
  end(ok: boolean, text: string): void
}

export interface Plan {
  readonly gap: number
  readonly pace?: readonly number[]
  readonly late: number
  readonly rest?: number
  missed(): string
  fresh(): void
  cue(): string
  starts?(a: number): boolean
  demo(): number
  press(a: number, edge: number): void
  partner(a: number): number
  hear(...event: GameEvent): void
  after?(): void
}
export type Lecture = (desk: Desk) => Plan

export const apart = (d: Desk): number => Math.abs(d.q.x - d.p.x)
