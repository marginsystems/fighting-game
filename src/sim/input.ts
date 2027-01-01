import type { ButtonKey, Fighter } from './fighter.ts'
import type { Match } from './match.ts'
import type { MoveId, Move } from './types.ts'
import { BARS, IN, BUFFER, TAP } from './limits.ts'

const BUTTONS: [key: ButtonKey, bit: number][] = [
  ['T', IN.T],
  ['G', IN.G],
  ['S', IN.S],
  ['C', IN.C],
  ['B', IN.B],
  ['A', IN.A],
]
const SIDES = [
  [IN.L, -1],
  [IN.R, 1],
]

export function readInput(match: Match, f: Fighter, input: number): void {
  if ((input & 3) === 3) input &= ~3
  if ((input & 12) === 12) input &= ~IN.D
  const press = input & ~f.input,
    now = match.beat
  f.input = input
  const ordered = f.kit === 'ranger' && !f.air && match.phase === 'fight'
  if (ordered) readChain(match, f, press)
  if (press) {
    for (const [bit, dir] of SIDES)
      if (press & bit) {
        const k = dir > 0 ? 1 : 0
        if (now - f.taps[k] < TAP) {
          f.tap = dir
          f.tapT = now
        }
        f.taps[k] = now
        if (dir !== f.face) {
          if (now - f.backTap > 18) f.backAt = now
          f.backTap = now
        }
        f.trail.push([dir === f.face ? 'fwd' : 'back', now])
      }
    if (press & IN.U) f.trail.push(['up', now])
    if (press & IN.D) f.trail.push(['down', now])
    if (ordered) {
      for (const [name, bit] of BUTTONS) if (press & bit) f.trail.push([name, now])
    } else if ((press & IN.A && input & IN.B) || (press & IN.B && input & IN.A)) f.buf.push(['G', now, input])
    else
      for (const [n, bit] of BUTTONS)
        if (press & bit) {
          f.buf.push([n, now, input])
          f.trail.push([n, now])
          break
        }
    if (f.trail.length > 8) f.trail.splice(0, f.trail.length - 8)
  }
  if (!ordered) while (f.buf.length && now - f.buf[0][1] > BUFFER) f.buf.shift()
}

function readChain(match: Match, f: Fighter, press: number): void {
  const ready = f.free || f.state === 'dash' || (f.state === 'attack' && !f.stall)
  const queue = f.buf
  if (!ready && f.state !== 'guard' && f.state !== 'land') queue.length = 0
  while (queue.length && match.beat - queue[0][1] > (ready ? 36 : BUFFER)) queue.shift()
  for (const n of ['A', 'B', 'C', 'S', 'T', 'G'] as ButtonKey[])
    if (press & IN[n]) {
      if (n === 'G' || !ready) queue.length = 0
      const tail = queue.at(-1)
      if (tail?.[0] === n && !((tail[2] ^ f.input) & (IN.L | IN.R | IN.D))) continue
      const end = n === 'S' && (f.id || '') + queue.map(([k]) => k).join('') === 'ABC'
      if (queue.length < (f.state === 'attack' ? 2 : 3) || end) queue.push([n, match.beat, f.input])
    }
}

export const holds = (f: Fighter, way: 'fwd' | 'back'): boolean =>
  !!(f.input & ((way === 'fwd') === f.face > 0 ? IN.R : IN.L))

export const wants = (f: Fighter, button: string): boolean => f.buf.some(([key]) => key === button)

function moveFor(f: Fighter, n: string, held: number): string {
  const fwd = held & (f.face > 0 ? IN.R : IN.L),
    down = held & IN.D,
    back = !fwd && held & (IN.L | IN.R),
    hot = f.meter >= 1 ? '+' : ''
  if (f.air) return n === 'T' ? 'jS' + hot : 'j' + n
  if (n === 'T')
    return f.meter >= BARS && !down ? 'T' : (down ? 'dS' : fwd ? 'fS' : back && f.d.moves['bS+'] ? 'bS' : 'S') + hot
  if (n === 'G') return fwd && f.d.moves.fG ? 'fG' : 'G'
  if (n === 'S') return down ? 'dS' : fwd ? 'fS' : f.d.moves.bS && back ? 'bS' : 'S'
  return down ? 'd' + n : fwd && f.state !== 'attack' && f.d.moves['f' + n] ? 'f' + n : n
}

export function nextMove(match: Match, f: Fighter, ok: (d: Move, id: MoveId, key: string) => unknown): MoveId | null {
  const ordered = f.kit === 'ranger' && !f.air && match.phase === 'fight'
  if (!f.buf.length) return null
  for (let i = ordered ? 0 : f.buf.length - 1; i >= 0; i--) {
    const [n, , held] = f.buf[i]
    let id = moveFor(f, n, held)
    if (ordered && id === 'A' && f.id === 'A' && f.f <= 16) id = 'AA'
    let d: Move
    while ((d = f.d.moves[id])?.one && hasShotOut(match, f, d)) id = d.one
    if (d && ok(d, id, n)) {
      if (ordered) f.buf.shift()
      else f.buf.length = 0
      f.press = n
      f.easy = false
      return id
    }
  }
  return null
}

export function hasShotOut(match: Match, f: Fighter, d: Move): boolean {
  return match.shots.some((s) => s.side === f.side && !s.gone && (!d.each || !!s.ball === !!d.shots[0].ball))
}

export function nextGroundMove(match: Match, f: Fighter): string | null {
  const all = match.phase === 'fight'
  return nextMove(match, f, (d) => !d.air && (all || !(d.super || d.grab)))
}
