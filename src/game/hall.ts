import type { Events } from '../events.ts'
import type { Fighter } from '../sim/fighter.ts'

type Reaction = 'cheer' | 'gasp'
type Voice = Reaction | 'chant' | 'idle'

interface HallOptions {
  events: Pick<Events, 'on'>
  crowd(name: Voice, amount: number): void
}
interface HallMatch {
  phase: string
  f: Pick<Fighter, 'hp' | 'max'>[]
}
export interface Hall {
  readonly now: Reaction | 'chant' | ''
  reset(): void
  update(real: number, match: HallMatch | null): void
}

const LOW = 1 / 3,
  REST = 1.5

export function createHall({ events, crowd }: HallOptions): Hall {
  let time = 0,
    busy = 0,
    now: Hall['now'] = '',
    size = 0,
    singing = 0,
    open = false
  const free: Record<Reaction, number> = { cheer: 0, gasp: 0 },
    chain = [0, 0]
  const react = (name: Reaction, amount: number, force?: boolean) => {
    if (!force && (time < free[name] || (time < busy && amount <= size))) return
    free[name] = time + REST
    busy = time + (name === 'cheer' ? 2.2 + amount * 1.2 : 2.2)
    now = name
    size = amount
    singing = 0
    crowd(name, amount)
  }
  const cheer = (amount: number, force?: boolean) => react('cheer', amount, force),
    gasp = (amount: number, force?: boolean) => react('gasp', amount, force)
  events.on('round', ({ final }) => {
    open = true
    chain.fill(0)
    cheer(final ? 0.9 : 0.6, true)
  })
  events.on('hit', (e) => {
    if (e.last && !e.scene) return
    if (e.kind === 'crush') gasp(0.75)
    else if (e.counter) gasp(0.55)
    else if (e.punish) cheer(0.4)
  })
  events.on('combo', ({ side, hits }) => {
    if (hits) chain[side] = hits
    else {
      if (chain[side] >= 5) cheer(Math.min(1, 0.3 + chain[side] * 0.06))
      chain[side] = 0
    }
  })
  events.on('parry', (e) => cheer(e.tech ? 0.3 : 0.45))
  events.on('wall', () => gasp(0.6))
  events.on('super', () => gasp(0.95, true))
  events.on('cinemaEnd', (e) => {
    if (!e.tech) cheer(0.8)
  })
  events.on('ko', (e) => {
    open = !!e.match
    if (e.double) gasp(1, true)
    else cheer(1, true)
  })
  events.on('timeup', () => {
    open = false
    cheer(0.5, true)
  })
  events.on('extra', () => cheer(0.8, true))
  events.on('finish', () => {
    open = true
    cheer(1, true)
  })
  events.on('finisher', () => {
    open = false
    gasp(1, true)
  })
  events.on('win', () => {
    open = false
    cheer(1, true)
  })
  return {
    get now() {
      return now
    },
    reset() {
      free.cheer = free.gasp = 0
      busy = singing = 0
      chain.fill(0)
      now = ''
      open = false
      crowd('idle', 0)
    },
    update(real, m) {
      time += real
      if (time < busy) return
      const share =
          open && m && (m.phase === 'fight' || m.phase === 'daze')
            ? m.phase === 'daze'
              ? 0
              : Math.min(...m.f.map((f) => f.hp / (f.max || 1)))
            : 1,
        want = share < LOW ? 0.35 + 0.65 * (1 - share / LOW) : 0
      if (want > singing + 0.12 || (want && !singing)) {
        singing = want
        now = 'chant'
        crowd('chant', want)
      } else if (!want && now) {
        if (now === 'chant') crowd('idle', 0)
        now = ''
        singing = 0
      }
    },
  }
}
