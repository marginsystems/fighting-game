import { isRecord, safe } from '../data.ts'
import { createTally, type Seats } from './tally.ts'

interface FrameLocation {
  hostname: string
  origin?: string
  ancestorOrigins?: ArrayLike<string>
}

export interface ParentReply {
  source: unknown
  origin: string
  data: unknown
}
export interface ArcadeFrame {
  parent: Pick<Window, 'postMessage'>
  location: FrameLocation
  addEventListener(type: 'message', fn: (event: ParentReply) => void): void
}
export function arcadeOrigins(location: FrameLocation): { local: boolean; origins: string[] } {
  const origins = ['https://openwebarcade.com', 'https://last-rites.openwebarcade.com']
  const local = ['localhost', '127.0.0.1'].includes(location.hostname)
  if (local && location.origin) origins.push(location.origin)
  return { local, origins }
}

type VisitFrame = ArcadeFrame & {
  document: Pick<Document, 'hidden' | 'addEventListener'> & Partial<Pick<Document, 'referrer'>>
  addEventListener(type: 'pagehide', fn: () => void): void
}

type Step =
  | 'boot'
  | 'ready'
  | 'school'
  | 'play'
  | 'solo'
  | 'duel'
  | 'again'
  | 'result'
  | 'offer'
  | 'available'
  | 'queue'
  | 'matched'
  | 'cancel'
  | 'lesson'
  | 'rep'
  | 'learned'
  | 'applied'
  | 'invited'
type Screen = 'world' | 'solo' | 'online' | 'practice' | 'menu' | 'boot' | 'result' | 'queue'

export interface Visit {
  readonly guide: boolean
  mark(name: Step): void
  ready(): void
  begin(kind: string, seats?: Seats): void
  input(kind: string): void
  tick(inPlay: boolean, inMenu?: boolean): void
  choose(fighters: string[]): void
  count(what: 'supers' | 'finishers'): void
  finish(won: boolean): void
  result(offer: boolean): void
  queue(): void
  paired(): void
  cancel(screen?: Screen): void
  start(id: string): void
  rep(id: string, won: boolean, cleared: boolean): void
  use(id: string): void
}

const modes: Partial<Record<string, Screen>> = {
  world: 'world',
  ladder: 'solo',
  online: 'online',
  school: 'practice',
  training: 'practice',
  versus: 'solo',
}

export function createVisit(win: VisitFrame = globalThis.window, now = () => performance.now()): Visit | null {
  if (!win?.parent || Object.is(win.parent, win)) return null
  const { origins } = arcadeOrigins(win.location)
  let target = win.location.ancestorOrigins?.[0]
  const referrer = win.document.referrer
  if (!target && referrer) target = safe(() => new URL(referrer).origin) ?? undefined
  if (target && !origins.includes(target)) return null
  const start = now(),
    steps: Partial<Record<Step, number>> = { boot: 0 },
    n: Partial<Record<string, number>> = { active: 0 },
    tally = createTally()
  let at: Screen = 'boot',
    arm: 'guide' | 'menu' | null = null,
    last = start,
    hidden = !!win.document.hidden,
    seen = 0,
    lastPlay = -Infinity
  let active = 0,
    update = 0,
    played = false,
    matched = false,
    queued: number | null = null,
    publicDuel = false
  const seconds = () => Math.min(21600, Math.floor(seen / 1000))
  function time() {
    const t = now(),
      elapsed = Math.max(0, t - last)
    if (!hidden) seen += elapsed
    last = t
    return seconds()
  }
  function send(boot = false) {
    const s = time()
    update = s
    if (!target && !boot) return
    safe(() => {
      win.parent.postMessage(
        {
          owa: 'play-log',
          log: { v: 'school-1', at, arm, s, n: { ...n }, steps: { ...steps }, play: tally.report() },
        },
        target || '*',
      )
    })
  }
  const add = (name: string) => {
    n[name] = Math.min(9999, (n[name] || 0) + 1)
  }
  function mark(name: Step) {
    if (steps[name] !== undefined) return
    steps[name] = time()
    send()
  }
  function assigned({ source, origin, data }: ParentReply) {
    if (source !== win.parent || !origins.includes(origin) || !isRecord(data) || data.owa !== 'school-1') return
    target = origin
    if ((data.arm === 'menu' || data.arm === 'guide') && steps.result === undefined && !arm) arm = data.arm
  }
  win.addEventListener('message', assigned)
  win.document.addEventListener('visibilitychange', () => {
    time()
    hidden = win.document.hidden
    if (hidden) {
      lastPlay = -Infinity
      send()
    }
  })
  win.addEventListener('pagehide', () => send())
  send(true)
  return {
    get guide() {
      return arm !== 'menu'
    },
    mark,
    ready() {
      at = 'menu'
      mark('ready')
    },
    begin(kind: string, seats: Seats = {}) {
      played = false
      publicDuel = !!seats.quick
      tally.sit(kind, seats)
      lastPlay = -Infinity
      at = modes[kind] || 'menu'
    },
    input(kind: string) {
      if (hidden) return
      lastPlay = now()
      if (played) return
      played = true
      tally.start()
      mark('play')
      if (kind === 'ladder') {
        add('solos')
        mark('solo')
      }
      if (kind === 'online' && publicDuel && matched) mark('duel')
      if (steps.result !== undefined && (kind === 'ladder' || kind === 'online')) mark('again')
    },
    tick(inPlay: boolean, inMenu = false) {
      const previous = last,
        s = time(),
        step = Math.min(250, last - previous)
      if (!hidden && inPlay && last - lastPlay <= 8000) {
        active += step
        n.active = Math.min(s, Math.floor(active / 1000))
        tally.spend(step)
      } else if (!hidden && inMenu && steps.ready !== undefined) tally.rest(step)
      if (!hidden && s - update >= 5) send()
    },
    choose: tally.choose,
    count(what: 'supers' | 'finishers') {
      if (tally.fighting) add(what)
    },
    finish: tally.finish,
    result(offer: boolean) {
      at = 'result'
      if (played) {
        add('ends')
        mark('result')
      }
      if (offer) mark('offer')
      send()
    },
    queue() {
      at = 'queue'
      matched = false
      queued = time()
      mark('queue')
    },
    paired() {
      if (queued === null) return
      matched = true
      n.wait ??= time() - queued
      queued = null
      mark('matched')
    },
    cancel(screen = 'result') {
      at = screen
      if (queued !== null) mark('cancel')
      queued = null
    },
    start(id: string) {
      add(id + 'Start')
      mark('lesson')
      send()
    },
    rep(id: string, won: boolean, cleared: boolean) {
      add(id + 'Try')
      if (won) add(id + 'Win')
      if (cleared) add(id + 'Clear')
      mark('rep')
      if (cleared) mark('learned')
      send()
    },
    use(id: string) {
      if (!n[id + 'Clear']) return
      add(id + 'Use')
      mark('applied')
      send()
    },
  }
}
