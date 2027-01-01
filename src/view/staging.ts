import type { Leave } from './echo.ts'
import type { Rite } from './horizon-doubles.ts'

type Order =
  | { what: 'leave'; how: Leave }
  | { what: 'stand'; how: Leave; clip: string; t: number; x: number; z: number; turn: number }
  | { what: 'break'; x: number; y: number; dir: number; power: number }
  | { what: 'surge'; k: number }

export const staging = {
  side: -1,
  clip: '',
  clock: 0,
  glow: 0,
  reads: 0,
  orders: [] as Order[],
  rite: null as Rite | null,
}

export function stage(side: number, clip: string): void {
  Object.assign(staging, { side, clip, clock: 0, glow: 0, reads: 0, rite: null })
  staging.orders.length = 0
}
export function unstage(): void {
  stage(-1, '')
}
