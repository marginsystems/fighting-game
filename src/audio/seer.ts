import type { AudioEvents } from './contracts.ts'
import type { Desk, Handle } from './mixer.ts'

const STEPS: Record<string, number> = { T: 0, T2: 2, T3: 4, T4: 7, T5: 9 }

export function seerSwing(M: Desk, e: AudioEvents['swing'], t: number, pan: number): (Handle | null)[] {
  if (e.move === 'bS')
    return [
      M.play('draw', { at: t, db: -8, rate: 1.3, pan, last: 0.5, fall: 0.2 }),
      M.play('bell', { at: t + 0.04, db: -16, rate: 2.1, pan, high: 900, last: 0.7, fall: 0.4 }),
    ]
  if (e.move === 'T6') M.play('swell', { at: t, take: 0, db: -8, rate: 1.8, pan: 0 })
  if (e.move === 'T') M.play('freeze', { at: t, db: -8, rate: 1.5, pan: 0, last: 1.2, fall: 0.5 })
  return []
}

export function seerCaught(M: Desk, e: AudioEvents['parry'], t: number, pan: number): void {
  const known = e.read === 'known'
  for (const g of ['music', 'place', 'crowd']) M.duck(g, known ? -22 : -16, t, 0.7, 0.5)
  M.play('freeze', { at: t, db: known ? -3 : -6, rate: 1.6, pan: pan * 0.4, last: 1.6, fall: 0.5 })
  M.play('bell', { at: t + 0.02, db: known ? -8 : -12, rate: known ? 1.5 : 1.8, pan, last: 1.4, fall: 0.7 })
  M.play('debris', { at: t + 0.03, db: -6, rate: 1.7, pan, high: 1500, last: 0.5, fall: 0.2 })
}

export function seerHit(M: Desk, e: AudioEvents['hit'], id: string, t: number, pan: number): void {
  if (e.armor || e.scene || e.move === 'shot') return
  const move = e.move ?? ''
  if (/^r(High|Mid|Low)$/.test(move)) {
    const known = id.includes('!')
    M.play('cut', { at: t, db: known ? -5 : -9, rate: 1.15, pan: pan * 0.5, last: 1, fall: 0.4 })
    M.play('boom', { at: t + 0.02, db: known ? -6 : -10, rate: 1.1, pan, low: 1400, last: 0.9, fall: 0.4 })
    M.play('debris', { at: t + 0.05, db: -5, rate: 1.6, pan, high: 1200 })
    if (known) M.play('snap', { at: t + 0.06, db: -4, rate: 1.05, pan })
  } else if (move === 'T6') {
    M.play('snap', { at: t + 0.08, db: -3, pan })
    M.play('cut', { at: t + 0.33, db: -4, rate: 1, pan: 0 })
    M.play('burst', { at: t + 0.35, db: -6, rate: 1.05, pan: pan * 0.4, last: 1.8, fall: 0.8 })
    M.play('bell', { at: t + 0.4, db: -9, rate: 1.2, pan: 0, last: 2, fall: 1 })
  } else if (move in STEPS) {
    M.play('blow_heavy', { at: t, db: -6, rate: 1 + STEPS[move] * 0.01, pan })
    M.play('bell', { at: t + 0.02, db: -15, rate: 1.6 * 2 ** (STEPS[move] / 12), pan, high: 700, last: 0.6, fall: 0.3 })
  } else if (/^(S|fS|dS|jS)$/.test(move)) {
    M.play('boom', { at: t + 0.02, db: e.hot ? -10 : -14, rate: 1.2, pan, low: 1200, last: 0.6, fall: 0.3 })
    M.play('debris', { at: t + 0.04, db: -10, rate: 1.7, pan, high: 1500, last: 0.4, fall: 0.2 })
  }
}
