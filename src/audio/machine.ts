import type { Desk, Handle, PlayOptions } from './mixer.ts'

interface Hum extends PlayOptions {
  name: string
  db: number
  rate: number
  last: number
  glide?: number
  also?: Hum
}

const servo = (db: number, rate: number, last: number, glide: number): Hum => ({
  name: 'crane',
  from: 0.6,
  db,
  rate,
  last,
  glide,
  rise: 0.03,
  fall: 0.08,
  high: 350,
  low: 5000,
})
const crackle = (db: number, last: number): Hum => ({
  name: 'sparks',
  db,
  rate: 1.1,
  last,
  fall: 0.15,
  high: 500,
  low: 6500,
})

const HUMS: Record<string, Hum> = {
  effort_light: servo(0, 1.7, 0.3, 2.1),
  effort_heavy: { ...servo(3, 1.3, 0.5, 1.9), also: { name: 'latch', db: -12, rate: 1.2, last: 0.25 } },
  jump: servo(1, 1.5, 0.4, 2.2),
  pain_light: { ...crackle(1, 0.3), also: { name: 'steel', db: -10, rate: 0.8, last: 0.25 } },
  pain_heavy: { ...crackle(4, 0.7), also: servo(0, 1.6, 0.8, 0.7) },
  land_hurt: { name: 'steel', db: -6, rate: 0.7, last: 0.25 },
  ko: { ...servo(3, 1.5, 1.6, 0.35), fall: 0.6, also: crackle(2, 1.2) },
  shout: { ...servo(3, 0.9, 1.2, 2.2), rise: 0.15, fall: 0.3 },
  win: { ...servo(2, 1.6, 1.2, 0.8), rise: 0.1, fall: 0.4, also: { name: 'latch', db: -8, rate: 0.9, last: 0.25 } },
  breath: crackle(-6, 0.6),
}

interface Hummed {
  h: Handle
  until: number
}

export const isMachine = (kit: string | undefined): boolean => kit === 'grok'

export function hum(M: Desk, kind: string, at: number, db: number, pan: number): Hummed | null {
  const sound = HUMS[kind] ?? HUMS.effort_heavy,
    near = 0.94 + M.r() * 0.12
  const play = ({ name, glide, ...o }: Hum) => {
    const rate = o.rate * near,
      from = o.from && o.last < 1 ? o.from - 0.2 + M.r() * 1.4 : o.from,
      h = M.play(name, { ...o, from, at, db: o.db + db, rate, pan, group: 'voice' })
    if (h && glide) h.src.playbackRate.setTargetAtTime(glide * near, at, o.last / rate / 2.5)
    return h
  }
  const h = play(sound)
  if (!h) return null
  if (sound.also) play(sound.also)
  return { h, until: at + sound.last / (sound.rate * near) }
}

type Mixed = PlayOptions & Required<Pick<PlayOptions, 'at' | 'db' | 'rate'>>

export const wrecks = (kit: string | undefined, name: string): boolean =>
  isMachine(kit) && (name === 'gore' || name === 'spill')

export function wreck(M: Desk, name: string, o: Mixed): void {
  const spill = name === 'spill',
    db = o.db - (spill ? 8 : 2)
  M.play('steel', { ...o, rate: o.rate * (spill ? 1.1 : 0.75), db })
  M.play('latch', { ...o, at: o.at + 0.04, rate: o.rate * 0.8, db: db - 9 })
  M.play('sparks', { ...o, at: o.at + 0.02, db: db + 4, last: 0.6, fall: 0.3 })
  if (spill) M.play('debris', { ...o, at: o.at + 0.06, db: db + 2 })
}
