import type { Events } from '../events.ts'
import type { Mixer } from './mixer.ts'
import type { StageSound } from './conductor.ts'
import type { Recording, RecordOptions, OutputOptions } from './record.ts'
import type { Match } from '../sim/match.ts'
import type { SoundStage } from './place.ts'
import type { Bank, Invite } from './bank.ts'
import { createCast, loadBank } from './bank.ts'
import { createMixer } from './mixer.ts'
import { createStageSound } from './conductor.ts'
import { createMenus } from './menus.ts'
import { heard } from './heard.ts'
import { activeStage } from '../stage/choice.ts'

const env = import.meta.env || {},
  HOME = () => new URL((env.BASE_URL || './') + 'audio/', document.baseURI).href
type BankLoad = Promise<Bank>
interface LoadOptions {
  small?: boolean
  onProgress?: (progress: number) => void
}
const held: Partial<Record<number, BankLoad | null>> = {},
  touched = () => matchMedia('(pointer: coarse)').matches,
  listOf = (arena: string) => (arena === 'shrine' ? 'shrine.json' : null)
let also = listOf(activeStage() ?? 'foundry')
export const load = ({ small = touched(), onProgress }: LoadOptions = {}): BankLoad => {
  const mine: BankLoad = (held[Number(small)] ||= loadBank({ base: HOME(), also, small, onProgress }).catch((e) => {
    if (held[Number(small)] === mine) delete held[Number(small)]
    throw e
  }))
  return mine
}
export const host = (bank: Bank, kits: readonly string[]): Promise<void> => createCast(HOME())(bank, kits)
const other = (arena: string, small = touched()) => {
  const next = listOf(arena),
    was = held[Number(small)]
  return next === also
    ? load({ small })
    : Promise.resolve(was)
        .catch(() => null)
        .then((from) => loadBank({ base: HOME(), also: next, small, from }))
}

const guest = () => window.parent !== window && matchMedia('(pointer: coarse)').matches,
  page = !!globalThis.document?.getElementById('first') && !new URLSearchParams(location.search).has('muted'),
  ahead = () => {
    load().catch(() => {})
  }
if (page) {
  if (!guest() || heard.quiet === false) ahead()
  else heard.wakers.add(ahead)
}

export interface Audio {
  readonly muted: boolean
  readonly ready: Promise<void>
  readonly context: AudioContext | null
  readonly mixer: Mixer | null
  wake(): void
  setMuted(on: boolean): void
  volume(kind: string, amount: number): void
  music(name?: string | null): void
  pause(on?: boolean): void
  say(name: string): void
  duck(amount?: number, seconds?: number): void
  slow(k: number): void
  update(match: Match | null, real: number, stage?: SoundStage): void
  ahead(id: string): void
  arena(id: string): Promise<void>
  record(options?: RecordOptions): Promise<void>
  recorded(options?: OutputOptions): Promise<AudioBuffer | ArrayBuffer | undefined>
}

export function createAudio(events: Events, { muted = false }: { muted?: boolean } = {}): Audio {
  const volumes: Record<string, number> = {},
    wish: { song?: string | null } = {}
  let next: { id: string; bank: BankLoad } | null = null,
    ctx: AudioContext | null = null,
    bank: BankLoad | null = null,
    M: Mixer | null = null,
    show: StageSound | null = null,
    woken = false,
    fed = -1e9,
    told = false,
    building = false,
    still = false,
    off: ReturnType<typeof setTimeout> | undefined,
    film: Recording | null = null,
    invite: Invite | null = null,
    guests = '',
    hosted: Bank | null = null
  const welcome = (kits: readonly string[]) => {
    const key = kits.join()
    if (!M || !key || (key === guests && M.bank === hosted)) return
    guests = key
    hosted = M.bank
    invite ||= createCast(HOME(), touched())
    invite(hosted, kits).catch((e: unknown) => console.warn('these fighters keep the voices they had', e))
  }
  const fetchAll = (): BankLoad => {
      const mine: BankLoad = (bank ||= load().catch((e) => {
        if (bank === mine) bank = null
        console.warn('sound could not be loaded', e)
        throw e
      }))
      return mine
    },
    latest = async () => {
      for (;;) {
        const mine = fetchAll(),
          b = await mine
        if (!bank || bank === mine) return b
      }
    }
  const phone = guest(),
    unheard = () => muted || (phone && heard.quiet === true),
    waits = () => unheard() || (phone && heard.quiet === null)
  if (!waits()) fetchAll().catch(() => {})
  if (phone)
    heard.wakers.add(() => {
      if (woken) A.wake()
    })
  const safe = (fn: () => void) => {
    try {
      return fn()
    } catch (e) {
      if (!told) {
        told = true
        console.warn('sound', e)
      }
    }
  }
  type Play = (show: StageSound, at: number) => void
  const tape = (fn: Play) => {
    const recording = film
    if (recording) safe(() => fn(recording.show, recording.t))
  }
  const live = (fn: Play) => {
    const output = show,
      audio = ctx
    if (output && audio) safe(() => fn(output, audio.currentTime))
  }
  const build = (b: Bank) => {
    if (!ctx) return
    M = createMixer(ctx, b, { seed: (Date.now() & 0xffff) | 1 })
    show = createStageSound(M)
    for (const [k, v] of Object.entries(volumes)) M.volume(k, v)
    M.out.gain.value = 0
    M.mute(muted)
    show.start(ctx.currentTime + 0.05)
    if (wish.song !== undefined) show.song(wish.song, ctx.currentTime + 0.05)
    setTimeout(() => {
      if (!muted && ctx?.state === 'running' && menus.open === 'title') A.say('title')
    }, 600)
  }

  const A: Audio = {
    get muted() {
      return muted
    },
    get ready() {
      return waits()
        ? Promise.resolve()
        : fetchAll().then(
            () => {},
            () => {},
          )
    },
    get context() {
      return ctx
    },
    get mixer() {
      return M
    },
    wake() {
      woken = true
      if (unheard() || document.hidden) return
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext
        try {
          ctx = new AC({ latencyHint: 'interactive', sampleRate: 48000 })
        } catch {
          ctx = new AC()
        }
        ctx.addEventListener?.('statechange', () => {
          if (ctx && !document.hidden && !unheard() && String(ctx.state) === 'interrupted')
            ctx.resume()?.catch?.(() => {})
        })
      }
      if (!M && !building) {
        building = true
        latest()
          .then(
            (b) => {
              if (!M) safe(() => build(b))
            },
            () => {},
          )
          .finally(() => {
            building = false
          })
          .catch((error: unknown) => console.warn('sound', error))
      }
      if (ctx.state !== 'running') ctx.resume()?.catch?.(() => {})
    },
    setMuted(on) {
      muted = !!on
      clearTimeout(off)
      if (M) M.mute(muted)
      if (!muted) {
        if (woken) A.wake()
        else if (!waits()) fetchAll().catch(() => {})
      } else if (ctx)
        off = setTimeout(() => {
          ctx?.suspend()?.catch(() => {})
        }, 120)
    },
    volume(kind: string, amount: number) {
      volumes[kind] = amount
      if (M) M.volume(kind, amount)
    },
    music(name) {
      const song = (wish.song = name || null)
      live((s, t) => s.song(song, t))
      tape((s, t) => s.song(song, t))
    },
    pause(on = true) {
      if (M && still !== !!on) {
        still = !!on
        M.still(still)
      }
    },
    say(name: string) {
      live((s, t) => s.say(name, t))
      tape((s, t) => s.say(name, t))
    },
    duck(amount = 0.5, seconds = 0.5) {
      if (M && ctx)
        for (const g of ['music', 'place', 'crowd', 'body', 'hits'])
          M.duck(g, -22 * amount, ctx.currentTime, seconds, 0.4)
    },
    slow(k: number) {
      live((s, t) => s.slow(k, t))
      tape((s, t) => s.slow(k, t))
    },
    update(match, real, stage) {
      fed = performance.now()
      if (match) welcome(match.f.map((f) => f.kit))
      if (show && ctx?.state === 'running') live((s, t) => s.update(match, t, stage))
      if (film) {
        film.t += real || 0
        tape((s, t) => s.update(match, t, stage))
      }
    },
    ahead(id: string) {
      next = null
      if (!bank) return
      const mine = (next = { id, bank: other(id) })
      mine.bank.catch(() => {})
    },
    async arena(id: string) {
      const mine = next?.id === id ? next.bank : bank && other(id),
        small = touched(),
        old = bank,
        had = also
      next = null
      also = listOf(id)
      if (!mine) {
        delete held[Number(small)]
        return
      }
      held[Number(small)] = bank = mine
      try {
        const b = await mine
        if (bank !== mine || !M) return
        const mixer = M
        live((s, t) => {
          mixer.swap(b)
          s.arena(t)
        })
      } catch (e) {
        console.warn('the sounds of this arena do not come', e)
        if (bank !== mine) return
        held[Number(small)] = bank = old
        also = had
        if (M) live((s, t) => s.arena(t))
      }
    },
    async record(o) {
      const { createRecord } = await import('./record.ts')
      const whole = await load({ small: false }),
        kits = window.game?.current?.f.map((f) => f.kit) ?? []
      await host(whole, kits).catch(() => {})
      const f = createRecord(whole, o)
      f.show.start(0)
      if (wish.song !== undefined) f.show.song(wish.song, 0)
      f.show.update(window.game?.current ?? null, 0, window.world?.stage)
      film = f
    },
    async recorded(o) {
      const f = film
      film = null
      return f?.done(o)
    },
  }
  if (typeof window !== 'undefined') window.sound = A
  const early = () => wish.song === undefined && !!window.game?.flow
  events?.on('*', (data, name) => {
    if (early()) return
    if (show && ctx?.state === 'running') live((s, t) => s.hear(name, data, t))
    tape((s, t) => s.hear(name, data, t))
  })
  for (const n of ['pointerup', 'touchend', 'click', 'keydown'])
    addEventListener(
      n,
      () => {
        if (!M || ctx?.state !== 'running') A.wake()
      },
      { passive: true, capture: true },
    )
  let followFrame = 0
  const stopFollow = () => {
    if (!followFrame) return
    globalThis.cancelAnimationFrame?.(followFrame)
    followFrame = 0
  }
  const startFollow = () => {
    if (followFrame || document.hidden || typeof requestAnimationFrame === 'undefined') return
    followFrame = requestAnimationFrame(follow)
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stopFollow()
      ctx?.suspend()?.catch(() => {})
    } else {
      startFollow()
      if (ctx && !unheard()) ctx.resume()?.catch?.(() => {})
    }
  })
  addEventListener('pagehide', () => {
    stopFollow()
    ctx?.suspend()?.catch(() => {})
  })
  addEventListener('pageshow', () => {
    if (document.hidden) return
    startFollow()
    if (ctx && !unheard()) ctx.resume()?.catch?.(() => {})
  })
  const menus = createMenus(globalThis.document?.getElementById('ui'), (what, d) => {
    if (what === 'versus') welcome(d?.names ?? [])
    if (show && ctx?.state === 'running') live((s, t) => s.menu(what, d, t))
    tape((s, t) => s.menu(what, d, t))
  })
  const follow = () => {
    followFrame = 0
    if (document.hidden) return
    safe(() => menus.update())
    if (!early()) {
      if (show && ctx?.state === 'running')
        live((s, t) => {
          s.music.idle(window.game?.current ?? null, t)
          if (window.game) A.pause(window.game.paused)
        })
      if (show && performance.now() - fed > 400 && ctx?.state === 'running')
        live((s, t) => s.update(window.game?.paused ? null : (window.game?.current ?? null), t, window.world?.stage))
    }
    if (!document.hidden) followFrame = requestAnimationFrame(follow)
  }
  startFollow()
  return A
}
