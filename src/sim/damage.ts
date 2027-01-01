import type { Fighter } from './fighter.ts'
import type { Match } from './match.ts'
import { BARS } from './limits.ts'

export function endCombo(match: Match, attacker: Fighter): void {
  if (attacker.dealt || attacker.comboDamage) match.send('combo', { side: attacker.side, hits: 0 })
  attacker.dealt = 0
  attacker.worn = 0
  attacker.comboDamage = 0
  const victim = match.f[1 - attacker.side]
  victim.juggle = victim.launched = 0
  victim.walled = victim.bounced = victim.stoned = false
  victim.bounceV = 0
}

export function tow(match: Match, f: Fighter, o: Fighter, by: number): void {
  match.send('tow', { side: f.side, from: Math.abs(o.x - f.x), by })
}

export function gainMeter(f: Fighter, x: number): void {
  f.meter = Math.min(BARS, f.meter + x)
}

export function freeze(match: Match, n: number): void {
  match.stop = Math.max(match.stop, Math.round(n))
}

export function chip(o: Fighter, dmg: number): void {
  o.hp = Math.max(Math.min(o.hp, 1), o.hp - dmg)
}

export function takeHealth(
  match: Match,
  f: Fighter,
  o: Fighter,
  dmg: number,
  h: { noKill?: boolean },
  hits = f.dealt,
): void {
  if (match.phase !== 'fight') return
  f.comboDamage += dmg
  o.hp = Math.max(h.noKill || match.training ? Math.min(o.hp, 1) : 0, o.hp - dmg)
  if (hits > 1) match.send('combo', { side: f.side, hits, dmg: f.comboDamage })
}
