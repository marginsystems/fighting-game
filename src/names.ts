import { FIGHTERS } from './sim/moves.ts'

export function plain(name?: string | null): string {
  const t = name ?? ''
  return t.slice(0, 1).toUpperCase() + t.slice(1).toLowerCase()
}

export function NAME(who = ''): string {
  return (FIGHTERS[who]?.name || who).split(' ').map(plain).join(' ')
}
