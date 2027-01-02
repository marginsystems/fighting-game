import { STYLE } from '../sim/moves.ts'

export const ROSTER = Object.freeze(Object.keys(STYLE))
export function styleOf(id: string): string {
  if (!Object.hasOwn(STYLE, id)) throw new RangeError('Unknown fighter')
  return STYLE[id]
}

export interface RosterManifest {
  fighters: Record<string, { file: string; light?: string; takes?: string; tall?: number; big?: number }>
}
export const bodyFile = (own: RosterManifest['fighters'][string], quality: string): string =>
  (quality === 'low' && own.light) || own.file

export const needsStage = (id: string): boolean => id === 'ranger'
export const bulk = (id: string): number => (id === 'ranger' ? 2 : 1)

export function installedRoster(
  manifest?: { fighters: Record<string, Partial<RosterManifest['fighters'][string]>> } | null,
): string[] {
  return ROSTER.filter((id) => id === 'ranger' || styleOf(id) === id || manifest?.fighters?.[id]?.file)
}

interface Loadable {
  id: string
  body: { dispose(): void }
}
interface LoaderOptions {
  keep?: number
  most?: number
  fetch?: (id: string) => void
  ahead?: boolean
  takes?: (id: string) => number
  hurry?: (waiting: boolean) => void
  lost?: () => boolean
}
type Apply = () => boolean
interface Job<T> {
  id: string
  card: number
  actor: Promise<T>
  failed: boolean
  used?: Promise<unknown>
  fit?: true | Promise<void>
}
interface Request<T> {
  ids: string[]
  jobs: Job<T>[]
  answer?: Promise<Apply>
  go: Apply | null
  quiet: boolean
  again?: () => void
  over?: () => void
}
type Pending<T> = Pick<Request<T>, 'jobs'> | null

interface PairLoader {
  preparePair: (ids: string[]) => Promise<Apply>
  cancel: () => void
  forget: (shown?: ((apply: Apply) => void) | null) => void
  soon: (ids: string[]) => void
  thin: (room?: number) => void
  hold: (on: boolean) => void
  waiting: () => string[]
}
export function pairLoader<T extends Loadable>(
  cast: T[],
  load: (id: string) => T | Promise<T>,
  swap: (pair: T[], removed: T[], made: T[], kept: T[]) => void,
  ready: ((bodies: T['body'][], wanted: () => boolean, free?: () => Promise<void>) => Promise<void>) | null = null,
  settle = 250,
  { keep = 0, most = Infinity, fetch, ahead = true, takes = () => 1, hurry = () => {}, lost }: LoaderOptions = {},
): PairLoader {
  let current: Request<T> | null = null
  const spare: Job<T>[] = [],
    waits: (() => void)[] = []
  let early: Job<T> | null = null,
    wishes: string[] = [],
    round: string[] = [],
    working = false,
    closed = false,
    held = false,
    places = keep
  let awaited: Request<T> | null = null
  const wait = (mine: Request<T> | null) => {
    if (!mine !== !awaited) hurry(!!mine)
    awaited = mine
  }
  let card = 0,
    show: ((apply: Apply) => void) | null = null,
    aside: Request<T> | null = null
  const born = new WeakMap<T, number>(),
    worn = (h: T) => (born.get(h) || 0) !== card,
    good = (j: Job<T>) => !j.failed && j.card === card
  const job = (id: string): Job<T> => {
    const at = card,
      j = {
        id,
        card: at,
        actor: (async () => {
          const h = await load(id)
          born.set(h, at)
          return h
        })(),
        failed: false,
      }
    j.actor.catch(() => {
      j.failed = true
    })
    return j
  }
  const end = (j: Job<T>) => {
    j.actor
      .then(
        async (h) => {
          await j.used
          h.body.dispose()
        },
        () => {},
      )
      .catch((error: unknown) => console.warn('Releasing fighter', error))
  }
  const filled = () => spare.reduce((sum, j) => sum + takes(j.id), 0)
  const trim = (room = places) => {
    while (spare.length && filled() > room) {
      const twin = spare.findIndex((j, i) => spare.some((k, n) => n > i && k.id === j.id)),
        most = Math.max(...spare.map((j) => takes(j.id)))
      end(spare.splice(twin < 0 ? spare.findIndex((j) => takes(j.id) === most) : twin, 1)[0])
    }
  }
  const rest = (jobs: Job<T>[]) => {
    for (const j of jobs)
      if (closed || !places || !good(j)) end(j)
      else spare.push(j)
    trim()
  }
  function cancel() {
    aside = null
    if (!current) return
    const { jobs, over } = current
    current = null
    over?.()
    wait(null)
    rest(jobs)
  }

  const preparePair = (ids: string[]) => {
    aside = null
    return pick(ids)
  }
  function pick(ids: string[], quiet = false): Promise<Apply> {
    if (!Array.isArray(ids) || ids.length !== 2 || !ROSTER.includes(ids[0]) || !ROSTER.includes(ids[1])) {
      cancel()
      return Promise.reject(new RangeError('Invalid fighter pair'))
    }
    if (current?.answer && ids.every((id, i) => id === current?.ids[i])) {
      current.quiet = false
      return current.answer
    }
    const old = current,
      mine: Request<T> = { ids: ids.slice(), jobs: [], go: null, quiet }
    current = mine
    old?.over?.()
    return (mine.answer = made(mine, old))
  }

  const made = (mine: Request<T>, old: Pending<T>) => {
    wait(mine)
    return bring(mine, old).finally(() => {
      if (awaited === mine) wait(null)
    })
  }
  async function bring(mine: Request<T>, old: Pending<T>) {
    while (!(mine.go = await attempt(mine, old))) old = { jobs: mine.jobs.splice(0) }
    return () => {
      if (mine.go) return mine.go()
      if (current === mine) cancel()
      else if (aside === mine) aside = null
      return false
    }
  }

  async function attempt(mine: Request<T>, old: Pending<T>): Promise<Apply | null> {
    const { ids, jobs } = mine,
      at = card,
      away = new Promise<void>((go) => {
        mine.again = go
      }),
      past = cast.filter(worn),
      stock = cast.filter((h: T) => !worn(h)),
      left = old ? old.jobs.filter(good) : [],
      cut = () => current === mine && card !== at
    if (old) for (const j of old.jobs) if (!j.failed && !good(j)) end(j)
    try {
      const seats = ids.map((id) => {
        const at = stock.findIndex((h) => h.id === id)
        return at >= 0 ? stock.splice(at, 1)[0] : id
      })
      const take = (list: Job<T>[], id: string) => {
        const at = list.findIndex((j) => j.id === id && good(j))
        return at < 0 ? null : list.splice(at, 1)[0]
      }
      const seat = seats.map((h) => {
        if (typeof h !== 'string') return null
        let j = take(left, h) || take(spare, h)
        if (!j && early?.id === h && good(early)) {
          j = early
          early = null
          wake()
        }
        if (j) jobs.push(j)
        return j
      })
      rest(left)
      const missing = seats.filter((h, i) => typeof h === 'string' && !seat[i]).length
      if (missing) trim(Math.min(places, most - cast.length - jobs.length - missing))
      if (old && missing) {
        await new Promise((go) => setTimeout(go, settle))
        if (current !== mine) return () => false
        if (cut()) return null
      }
      const pair = await Promise.race([
        away,
        Promise.all(
          seats.map((h, i) => {
            if (typeof h !== 'string') return Promise.resolve(h)
            if (!seat[i]) jobs.push((seat[i] = job(h)))
            return seat[i].actor
          }),
        ),
      ])
      if (cut()) return null
      if (!pair) return () => false
      const made = pair.filter((_, i) => seat[i]),
        raw = seat.filter((j): j is Job<T> => !!j && !j.fit)
      if (ready && current === mine && raw.length) {
        const run = ready(
          pair.filter((_, i) => seat[i] && raw.includes(seat[i])).map((h) => h.body),
          () => current === mine || (keep > 0 && !closed),
        )
        for (const j of raw) {
          j.used = Promise.allSettled([j.used, run])
          j.fit = run
        }
      }
      if (current === mine) await Promise.race([away, Promise.all(seat.map((j) => Promise.resolve(j?.fit)))])
      if (cut()) return null
      return () => {
        if (current !== mine) return false
        current = null
        if (pair.some((h, i) => h !== cast[i])) {
          const kept = closed ? [] : stock.slice(0, places)
          swap(pair, [...past, ...stock.filter((h) => !kept.includes(h))], made, kept)
          rest(
            kept.map((h: T) => ({
              id: h.id,
              card: born.get(h) || 0,
              actor: Promise.resolve(h),
              failed: false,
              fit: true,
            })),
          )
        }
        work().catch((error: unknown) => console.warn('Preparing fighters', error))
        return true
      }
    } catch (error) {
      if (current === mine && lost?.())
        await Promise.race([
          away,
          new Promise<void>((go) => {
            mine.over = go
          }),
        ])
      if (cut()) return null
      if (current === mine) cancel()
      throw error
    }
  }

  function forget(shown: typeof show = null) {
    card++
    show = shown
    for (const j of spare.splice(0)) end(j)
    if (early) {
      end(early)
      early = null
      wake()
    }
    if (current && !current.go) return current.again?.()
    if (current) {
      aside = current
      current = null
      aside.go = null
      for (const j of aside.jobs.splice(0)) end(j)
    }
    renew().catch((error: unknown) => console.warn('Restoring fighters', error))
  }
  const active = () => current
  async function renew() {
    if (current || !cast.some(worn)) return
    try {
      const coming = pick(
          cast.map((h) => h.id),
          true,
        ),
        mine = active(),
        apply = await coming
      if (active() === mine && mine?.quiet) {
        if (show) show(apply)
        else apply()
      }
    } catch (e) {
      console.warn('the fighters stay without their pictures:', e)
    }
    if (aside && !current) {
      const mine = (current = aside)
      aside = null
      made(mine, null).catch((e) => console.warn('the next fighter does not come:', e))
    }
  }

  const here = (id: string) => cast.some((h) => h.id === id) || spare.some((j) => j.id === id && good(j))
  function soon(ids: string[]) {
    if (closed) return
    places = keep
    if (!ahead) {
      const id = ids.find((id: string) => ROSTER.includes(id) && !here(id))
      if (id) fetch?.(id)
      return
    }
    let room = keep
    wishes = ids
      .filter((id: string, i) => ROSTER.includes(id) && ids.indexOf(id) === i && !cast.some((h) => h.id === id))
      .sort((a, b) => takes(a) - takes(b))
      .filter((id) => (room -= takes(id)) >= 0)
    round = wishes.slice()
    work().catch((error: unknown) => console.warn('Preparing fighters', error))
  }
  async function work() {
    if (working) return
    working = true
    try {
      while (wishes.length && !current && !closed && !held) {
        const id = wishes.shift()
        if (!id || here(id)) continue
        const full = Math.min(keep, most - cast.length) - takes(id)
        while (filled() > full && spare.some((j) => !round.includes(j.id)))
          end(
            spare.splice(
              spare.findIndex((j) => !round.includes(j.id)),
              1,
            )[0],
          )
        if (filled() > full) break
        const j = (early = job(id)),
          then = wishes.find((k: string) => !here(k))
        if (then) fetch?.(then)
        try {
          const h = await j.actor
          await free(j)
          if (early === j && ready) {
            const run = ready(
              [h.body],
              () => !closed,
              () => free(j),
            )
            j.used = Promise.allSettled([run])
            j.fit = run
            await run
          }
        } catch {
          if (early === j) early = null
          continue
        }
        if (early === j) {
          early = null
          j.fit = true
          rest([j])
        }
      }
    } finally {
      working = false
    }
  }
  function hold(on: boolean) {
    if (held === !!on) return
    held = !!on
    if (held) return
    wake()
    work().catch((error: unknown) => console.warn('Preparing fighters', error))
  }
  function wake() {
    for (const go of waits.splice(0)) go()
  }
  async function free(j: Job<T>) {
    while (held && !closed && early === j) await new Promise<void>((go) => waits.push(go))
  }
  function thin(room = -1) {
    wishes = []
    places = Math.max(0, room)
    if (room < 0) {
      closed = true
      hold(false)
      if (early) end(early)
      early = null
      cancel()
    }
    trim()
  }
  return {
    preparePair,
    cancel() {
      cancel()
      renew().catch((error: unknown) => console.warn('Restoring fighters', error))
    },
    forget,
    soon,
    thin,
    hold,
    waiting: () => spare.map((j) => j.id),
  }
}
