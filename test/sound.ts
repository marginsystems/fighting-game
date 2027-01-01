import { createEvents, type HitEvent, type EventMap } from '../src/events.ts'
import { Match } from '../src/sim/match.ts'
import type { Handle, PlayOptions, Desk } from '../src/audio/mixer.ts'

interface Voice extends Handle, Omit<PlayOptions, 'at' | 'group' | 'loop'> {
  way: number[]
  over?: boolean
  stop?: number
}

interface Monitor extends Desk {
  sounds: Voice[]
  levels: { name: string; v: number; at?: number }[]
  last: Record<string, Voice>
  played: string[]
  far: boolean
  live: Set<Handle>
  play: (name: string, options?: PlayOptions) => Voice
}
export function desk(names?: Set<string>): Monitor {
  const sounds: Voice[] = [],
    levels: { name: string; v: number; at?: number }[] = [],
    last: Record<string, Voice> = {},
    played: string[] = [],
    M = {
      sounds,
      levels,
      last,
      played,
      live: new Set<Handle>(),
      far: false,
      r: () => 0.5,
      has: (n: string) => names?.has(n) ?? true,
      length: () => 1,
      duck() {},
      free() {},
      pace() {},
      away(on: boolean) {
        M.far = on
      },
      play(name: string, options: PlayOptions = {}) {
        if (names && !names.has(name)) throw new Error(`there is no sound "${name}"`)
        const at = options.at ?? 0,
          h: Voice = {
            ...options,
            name,
            at,
            group: options.group ?? '',
            loop: options.loop ?? false,
            end: at + 1,
            word: at + 1,
            way: [],
            src: { playbackRate: { setTargetAtTime() {} } },
          }
        last[name] = h
        played.push(name)
        sounds.push(h)
        return h
      },
      stop(h: Voice | null | undefined, t?: number) {
        if (!h) return
        h.stop = t
        h.over = true
      },
      move(h: Voice | null | undefined, pan: number) {
        h?.way.push(pan)
      },
      level(h: Voice | null | undefined, v: number, at?: number) {
        if (h) levels.push({ name: h.name, v, at })
      },
    }
  return M satisfies Desk
}

export function impact(extra: Partial<HitEvent> = {}): HitEvent {
  return { x: 0, y: 1, dir: 1, dmg: 34, kind: 'light', by: 0, side: 1, combo: 1, ...extra }
}

export function knockout(side: number, match: boolean): EventMap['ko'] {
  return { x: 0, y: 1, side, by: 1 - side, fallen: [side], match, double: false }
}
export function fighting(second = 'mako'): Match {
  const m = new Match('sable', second, createEvents())
  m.phase = 'fight'
  m.time = 5940
  for (const f of m.f) f.hp = f.max = 100
  return m
}
