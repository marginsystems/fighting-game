import { RULES } from './replay.ts'
import { arcadeOrigins } from './visits.ts'
import type { ArcadeFrame, ParentReply } from './visits.ts'
import { finite, isList, isRecord } from '../data.ts'

const SERVER = 'wss://rt.openwebarcade.com/v1/last-rites'
export const roomCode = (value: string | null | undefined): string => {
  const code = (value || '').trim().toUpperCase()
  return /^[A-Z0-9]{8}$/.test(code) ? code : ''
}
export const inviteLink = (code: string): string => 'https://last-rites.openwebarcade.com/?room=' + roomCode(code)

export interface Profile {
  handle: string
  fighter?: string
}

export interface GameSocket {
  readonly url?: string
  readonly readyState: number
  send(message: string): void
  close(): void
  onopen?: ((event: Event) => void) | null
  onerror?: ((event: Event) => void) | null
  onclose?: ((event: CloseEvent) => void) | null
  onmessage?: ((event: MessageEvent<unknown>) => void) | null
}

interface ArcadeWindow extends ArcadeFrame {
  WebSocket: new (server: string) => GameSocket
  removeEventListener(type: 'message', fn: (event: ParentReply) => void): void
}
export interface ArcadeHost {
  profile?(action: string, fighter?: string): Promise<Profile | null>
  room(code: string): void
  connect(): Promise<{ socket: GameSocket; ticket: string }>
}

let requestId = 0
export function arcadeHost(win: ArcadeWindow = globalThis.window): ArcadeHost | null {
  if (!win?.parent || Object.is(win.parent, win)) return null
  const { local, origins } = arcadeOrigins(win.location)
  const ask = (owa: string, fields?: { action: string; fighter?: string }) =>
    new Promise<Record<string, unknown>>((resolve, reject) => {
      const id = 'lr-' + ++requestId
      const finish = (reply?: Record<string, unknown>) => {
        clearTimeout(timer)
        win.removeEventListener('message', receive)
        if (reply?.ok === true) resolve(reply)
        else reject(new Error('Open Web Arcade could not connect. Try again.'))
      }
      const receive = ({ source, origin, data }: ParentReply) => {
        if (source !== win.parent || !origins.includes(origin)) return
        if (isRecord(data) && data.owa === owa && data.id === id) finish(data)
      }
      const timer = setTimeout(() => finish(), 12000)
      win.addEventListener('message', receive)
      win.parent.postMessage({ owa, id, ...fields }, '*')
    })
  return {
    async profile(action, fighter) {
      const { profile } = await ask('fighter-profile', { action, fighter })
      if (!isRecord(profile) || typeof profile.handle !== 'string') return null
      const { handle } = profile
      return typeof profile.fighter === 'string' ? { handle, fighter: profile.fighter } : { handle }
    },
    room: (room) => win.parent.postMessage({ owa: 'room', room }, '*'),
    async connect() {
      const { server, ticket } = await ask('realtime-ticket')
      if (
        (server !== SERVER && !(local && server === 'ws://127.0.0.1:8798/v1/last-rites')) ||
        typeof ticket !== 'string' ||
        !ticket
      )
        throw new Error('Invalid match service.')
      return { socket: new win.WebSocket(server), ticket }
    },
  }
}

type Step = (a: number, b: number) => void
interface FrameStream {
  add(packet: unknown): boolean
  read(dt: number, step: Step): number
}
type Frame = [left: number, right: number]
const mask = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 4095
const validFrame = (row: unknown): row is Frame => isList(row) && row.length === 2 && row.every(mask)

export function frameStream(): FrameStream {
  const pending: Frame[] = []
  let next = 0,
    elapsed = 0,
    primed = false
  return {
    add(packet) {
      if (!isRecord(packet)) return false
      const { tick, frames } = packet
      if (
        typeof tick !== 'number' ||
        !Number.isSafeInteger(tick) ||
        tick < 0 ||
        tick > next ||
        !isList(frames) ||
        !frames.length
      )
        return false
      if (tick + frames.length <= next) return true
      const fresh = frames.slice(next - tick)
      if (pending.length + fresh.length > 10800 || !fresh.every(validFrame)) return false
      pending.push(...fresh)
      next += fresh.length
      return true
    },
    read(dt, step) {
      if (!primed && !pending.length) return 0
      primed = true
      elapsed = Math.min(4, elapsed + dt * 60)
      const count = Math.min(
        pending.length,
        Math.max(12, pending.length >> 4),
        Math.max(Math.floor(elapsed), pending.length - 3),
      )
      for (let i = 0; i < count; i++) {
        const frame = pending.shift()
        if (frame) step(...frame)
      }
      elapsed = Math.max(0, elapsed - count)
      return Math.min(1, elapsed)
    },
  }
}

export interface Opponent {
  name: string
  fighter: string
  x?: string
}

export interface FloorPlayer extends Opponent {
  id: string
  at: number[]
  rules?: string
}
export interface FloorState {
  id: string
  players: FloorPlayer[]
}

export interface FloorPosition {
  p: number[]
  s: number
}

export interface FloorAction {
  x: number
  d: number
  k: number[]
}
export type FloorMessage = (FloorPosition & { t: 'at' }) | (FloorAction & { t: 'do' })

export interface DuelOptions {
  mode: 'watch' | 'world' | 'quick' | 'create' | 'join'
  fighter: string
  roster: readonly string[]
  at?: () => number[]
  code?: string
}

export interface DuelCallbacks {
  end(reason: string, code?: string): void
  available?(waiting: boolean): void
  wait?(code: string): void
  floor?(state: FloorState): void
  came?(player: FloorPlayer): void
  gone?(id: string): void
  at?(d: FloorPosition & { id: string }): void
  did?(d: FloorAction & { id: string }): void
  asked?(id: string, ms: number): void
  unasked?(id: string): void
  refused?(id: string, why: 'late' | 'version' | ''): void
  load?(match: { side: 0 | 1; players: [Opponent, Opponent] }): void | Promise<void>
  start?(): void
}

export interface Duel {
  close(): void
  readonly roams: boolean
  say(message: FloorMessage): void
  ask(to: string): void
  unask(): void
  yes(to: string): void
  no(to: string): void
  input(value: number, now?: number): void
  read(dt: number, step: Step): number
  result(): void
  rematch(): void
}

interface Hello extends Omit<DuelOptions, 'roster' | 'at'> {
  t: 'hello'
  v: 1
  ticket: string
  at?: number[]
  rules: string
}
type FloorPacket = FloorMessage | { t: 'ask' | 'yes' | 'no'; to: string } | { t: 'unask' }
type ClientPacket = FloorPacket | Hello | { t: 'ready' | 'rematch' } | { t: 'input'; seq: number; keys: number }
type Stage = 'connecting' | 'floor' | 'waiting' | 'watch' | 'loading' | 'ready' | 'playing' | 'result' | 'rematch'

function opponent(raw: unknown): Opponent | null {
  if (!isRecord(raw)) return null
  const { name, fighter, x } = raw
  if (typeof name !== 'string' || name.length > 24 || typeof fighter !== 'string') return null
  return typeof x === 'string' ? { name, fighter, x } : { name, fighter }
}

const place = (p: unknown): p is number[] => isList(p) && p.length === 5 && p.every(finite)

const errors: Record<string, string> = {
  missing: 'Room closed. Check the code or ask for a new invite.',
  full: 'That room already has two fighters.',
  busy: 'You’re already connected. Close your other fight first.',
  timeout: 'Room expired. Start a new fight.',
  version: 'Reload Last Rites for the latest version.',
  rate: 'Too many requests. Try again in a moment.',
}
const met: Record<string, string> = { ...errors, timeout: 'Loading took too long. Search again.' }
const reasons: Partial<Record<DuelOptions['mode'], Record<string, string>>> = {
  quick: met,
  world: { ...met, busy: 'You are already here in three other windows.' },
}
export function duel(host: ArcadeHost, options: DuelOptions, callbacks: DuelCallbacks): Duel {
  let socket: GameSocket | undefined,
    closed = false,
    stream: FrameStream | undefined,
    timer: ReturnType<typeof setTimeout> | undefined,
    stage: Stage = 'connecting',
    seq = 0,
    keys = -1,
    sent = -Infinity
  const send = (message: ClientPacket) => {
    if (!closed && socket?.readyState === 1) socket.send(JSON.stringify(message))
  }
  function close(reason?: string, code?: string) {
    if (closed) return
    closed = true
    clearTimeout(timer)
    socket?.close()
    if (options.mode !== 'watch' && options.mode !== 'quick') host.room('')
    if (reason) callbacks.end(reason, code)
  }
  const lost = () => close('Connection lost. Try another fight.')
  const timeout = (ms: number) => {
    clearTimeout(timer)
    timer = setTimeout(lost, ms)
  }
  function receive({ data }: MessageEvent<unknown>) {
    if (closed) return
    if (typeof data !== 'string') return lost()
    let d: unknown
    try {
      d = JSON.parse(data)
    } catch {
      return lost()
    }
    if (!isRecord(d)) return lost()
    if (d.t === 'error') {
      const code = typeof d.code === 'string' ? d.code : ''
      const reason = reasons[options.mode] ?? errors
      return close(Object.hasOwn(reason, code) ? reason[code] : 'Could not join. Try again.', code)
    }
    if (d.t === 'leave') return close('Your opponent left.', 'left')
    if (options.mode === 'watch') {
      if (d.t !== 'available' || typeof d.waiting !== 'boolean') return lost()
      if (stage === 'connecting') {
        stage = 'watch'
        timeout(122000)
      }
      callbacks.available?.(d.waiting)
      return
    }
    if (d.t === 'floor' && stage === 'connecting' && options.mode === 'world') {
      if (typeof d.id !== 'string' || !isList(d.players)) return lost()
      stage = 'floor'
      clearTimeout(timer)
      callbacks.floor?.({ id: d.id, players: d.players.map(known).filter((p) => p !== null) })
    } else if (stage === 'floor' && d.t !== 'match') hall(d)
    else if (d.t === 'waiting' && stage === 'connecting') {
      stage = 'waiting'
      timeout(310000)
      const code = roomCode(typeof d.code === 'string' ? d.code : '')
      if (code && options.mode !== 'quick') host.room(code)
      callbacks.wait?.(code)
    } else if (d.t === 'match' && ['connecting', 'waiting', 'floor', 'rematch'].includes(stage)) {
      const { side, players } = d
      if ((side !== 0 && side !== 1) || !isList(players) || players.length !== 2) return lost()
      const [left, right] = players.map(opponent)
      if (!left || !right) return lost()
      if (!options.roster.includes(left.fighter) || !options.roster.includes(right.fighter))
        return close(errors.version)
      stage = 'loading'
      timeout(125000)
      Promise.resolve()
        .then(() => {
          if (!closed) return callbacks.load?.({ side, players: [left, right] })
        })
        .then(() => {
          if (!closed) {
            stage = 'ready'
            send({ t: 'ready' })
          }
        })
        .catch(() => close('Could not load both fighters. Try again.'))
    } else if (d.t === 'start' && stage === 'ready') {
      stream = frameStream()
      seq = 0
      keys = -1
      sent = -Infinity
      stage = 'playing'
      timeout(10000)
      callbacks.start?.()
    } else if (d.t === 'frames' && stage === 'playing') {
      if (!stream?.add(d)) return lost()
      timeout(10000)
    } else if (d.t !== 'frames' || !['result', 'rematch'].includes(stage)) lost()
  }

  function known(raw: unknown): FloorPlayer | null {
    if (!isRecord(raw)) return null
    const player = opponent(raw)
    const { id, at, rules } = raw
    if (!player || !options.roster.includes(player.fighter) || typeof id !== 'string' || !place(at)) return null
    return { ...player, id, at, rules: typeof rules === 'string' ? rules : undefined }
  }
  function hall(d: Record<string, unknown>) {
    if (d.t === 'came') {
      const player = known(d.player)
      if (player) callbacks.came?.(player)
      return
    }
    const { id, p, s, x, k, d: distance } = d
    if (typeof id !== 'string') return
    if (d.t === 'gone') callbacks.gone?.(id)
    else if (d.t === 'at') {
      if (place(p) && finite(s)) callbacks.at?.({ id, p, s })
    } else if (d.t === 'do') {
      if (isList(k) && k.every(finite) && finite(x) && finite(distance)) callbacks.did?.({ id, x, d: distance, k })
    } else if (d.t === 'ask') callbacks.asked?.(id, Number(d.ms) || 20000)
    else if (d.t === 'unask') callbacks.unasked?.(id)
    else if (d.t === 'no') callbacks.refused?.(id, d.late === true ? 'late' : d.version === true ? 'version' : '')
  }
  const floor = (message: FloorPacket) => {
    if (stage === 'floor') send(message)
  }
  timeout(18000)
  host
    .connect()
    .then(({ socket: ws, ticket }) => {
      if (closed) return ws.close()
      socket = ws
      ws.onclose = ws.onerror = lost
      ws.onmessage = receive
      ws.onopen = () => {
        const { mode, fighter, code, at } = options
        send({ t: 'hello', v: 1, ticket, mode, fighter, code, at: at?.(), rules: RULES })
      }
    })
    .catch(lost)
  return {
    close: () => close(),
    get roams() {
      return stage === 'floor'
    },
    say: floor,
    ask: (to) => floor({ t: 'ask', to }),
    unask: () => floor({ t: 'unask' }),
    yes: (to) => floor({ t: 'yes', to }),
    no: (to) => floor({ t: 'no', to }),
    input(value: number, now = performance.now()) {
      if (stage !== 'playing' || (keys === value && now - sent < 150)) return
      keys = value
      sent = now
      send({ t: 'input', seq: seq++, keys })
    },
    read: (dt, step) => (stage === 'playing' && stream ? stream.read(dt, step) : 0),
    result() {
      clearTimeout(timer)
      stage = 'result'
    },
    rematch() {
      if (stage !== 'result') return
      stage = 'rematch'
      timeout(90000)
      send({ t: 'rematch' })
    },
  }
}
