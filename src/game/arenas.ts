import type { Audio } from '../audio/index.ts'
import type { Cinema } from '../cinema/index.ts'
import type { Match } from '../sim/match.ts'
import type { Stage } from '../stage/index.ts'
import type { UI } from '../ui/index.ts'
import type { World } from '../view/world.ts'
import { isRecord } from '../data.ts'
import { activeStage, arenaName, arenaOnly, needsMachine, remember } from '../stage/choice.ts'

const MACHINES = ['gears', 'furnace', 'breaker'].filter(needsMachine)
type Arrived = Pick<Stage, 'dispose'>
interface ArenaOptions<S extends Arrived> {
  world: Partial<Pick<World, 'hasMage' | 'sketch'>> & {
    arrive?(...args: Parameters<World['arrive']>): Promise<S | null>
    enter(next: S, id: string): void
    update(...args: Parameters<World['update']>): void
    ahead?: Pick<World['ahead'], 'dry'>
  }
  cinema: Pick<Cinema, 'over'> & Partial<Pick<Cinema, 'warm' | 'settle'>>
  audio: Partial<Pick<Audio, 'ahead' | 'arena'>>
  ui: Partial<Pick<UI, 'arena' | 'toast'>>
  free: () => boolean
  match: () => Match | null
  keep?: (id: string) => void
  later?: (ms: number, go: () => void) => () => void
}

export interface Arenas {
  pick(id: string): void
  show(share?: number): void
  readonly here: string
  readonly wish: string | null
  update(): void
  settled(seconds?: number): Promise<void> | null
}

const warn = (error: unknown) => console.warn('arenas', error)
const safe = (fn: () => void | Promise<unknown>) => {
  try {
    const work = fn()
    if (work instanceof Promise) work.catch(warn)
  } catch (e) {
    warn(e)
  }
}

export function createArenas<S extends Arrived = Stage>({
  world,
  cinema,
  audio,
  ui,
  free,
  match,
  keep = remember,
  later = (ms, go) => {
    const t = setTimeout(go, ms)
    return () => clearTimeout(t)
  },
}: ArenaOptions<S>): Arenas {
  const waits: (() => void)[] = []
  let here = activeStage() ?? 'foundry',
    wish: string | null = null,
    ready: { id: string; stage: S } | null = null,
    busy = false,
    told = false,
    machines = !arenaOnly(here)
  const show = (share = 0) => safe(() => ui.arena?.({ here, wish, share })),
    quiet = () => {
      if (told) {
        told = false
        safe(() => ui.toast?.('', 0))
      }
    }
  const over = () => {
    quiet()
    for (const go of waits.splice(0)) go()
  }
  const drop = () => {
    const r = ready
    ready = null
    if (r) safe(() => r.stage.dispose())
  }
  function off() {
    wish = null
    drop()
    show()
    over()
  }

  function pick(id: string) {
    if (!world.arrive || id === (wish || here)) return
    if (id === here) return off()
    wish = id
    drop()
    show(0.42)
    safe(() => audio.ahead?.(id))
    if (!busy)
      bring().catch((error: unknown) => {
        busy = false
        warn(error)
        off()
      })
  }
  async function bring() {
    busy = true
    let tries = 0
    while (wish && !ready && world.arrive) {
      const id = wish,
        mine = () => wish === id
      try {
        const stage = await world.arrive(id, mine, (k: number) => {
          if (mine()) show(Math.max(0.42, k))
        })
        if (stage) {
          if (mine()) ready = { id, stage }
          else stage.dispose()
        }
      } catch (e) {
        if (!mine()) continue
        if (isRecord(e) && e.again && tries++ < 3) {
          await new Promise<void>((go) => later(700 * tries, go))
          continue
        }
        console.warn('the arena did not come', e)
        off()
        safe(() => ui.toast?.(`${arenaName(id)} could not load. Try again.`, 3))
      }
    }
    busy = false
  }
  function enter() {
    if (!ready) return
    const { id, stage } = ready
    ready = null
    safe(() => cinema.settle?.())
    world.enter(stage, id)
    here = id
    wish = null
    safe(() => audio.arena?.(id))
    safe(() => keep(id))
    show(1)
    if (!machines && !arenaOnly(id) && !world.hasMage) {
      machines = true
      const { ahead } = world,
        m = match()
      if (m && ahead && world.sketch)
        safe(() =>
          ahead.dry(() =>
            cinema.warm?.(
              m,
              () => {
                world.update(m, 1, 1, 1 / 60, 1 / 60, cinema.over)
                world.sketch?.()
              },
              MACHINES,
            ),
          ),
        )
    }
    over()
  }
  return {
    pick,
    show,
    get here() {
      return here
    },
    get wish() {
      return wish
    },
    update() {
      if (ready && free()) enter()
    },
    settled(seconds = 25) {
      if (!wish) return null
      told = true
      safe(() => ui.toast?.(`${arenaName(wish)} is on the way`, seconds + 5))
      const stop = later(seconds * 1000, off)
      return new Promise<void>((go) => waits.push(go)).then(stop)
    },
  }
}
