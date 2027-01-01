import type { Device } from '../game/keys.ts'
import { loop } from './spring.ts'

export type Source = Device | 'mouse'
export type Command = 'up' | 'down' | 'left' | 'right' | 'ok' | 'back'
export interface Navigation {
  player: number
  device: Source
  repeat: boolean
}
interface Target {
  name: string
  on(cmd: Command, info: Navigation): void
}
type Grab = (code: string | null) => void
type Watch = (source: Source) => void
const KEYS: Record<string, [Command, number]> = {
  KeyW: ['up', 0],
  KeyS: ['down', 0],
  KeyA: ['left', 0],
  KeyD: ['right', 0],
  KeyJ: ['ok', 0],
  Space: ['ok', 0],
  KeyK: ['back', 0],
  ArrowUp: ['up', 1],
  ArrowDown: ['down', 1],
  ArrowLeft: ['left', 1],
  ArrowRight: ['right', 1],
  Enter: ['ok', 1],
  NumpadEnter: ['ok', 1],
  Numpad1: ['ok', 1],
  Numpad2: ['back', 1],
  Escape: ['back', -1],
  Backspace: ['back', -1],
}
const KEPT =
  /^(Tab|F\d+|(Meta|OS|Control|Alt)(Left|Right)?|ContextMenu|CapsLock|NumLock|ScrollLock|PrintScreen|Pause|Fn.*|Power|Sleep|WakeUp|(Audio|Browser|Launch|Media).*|Unidentified|)$/
export interface Nav {
  readonly device: Source
  readonly typed: boolean
  watch(fn: Watch): void
  use(source: Source): void
  set(screen: Target | null): void
  aside(fn: (() => void) | null): void
  next(fn: Grab): void
  dispose(): void
}
export function createNav(): Nav {
  let top: Target | null = null,
    stop: (() => boolean) | null = null,
    grab: Grab | null = null,
    side: (() => void) | null = null,
    device: Source = 'keys',
    since = 0,
    typed = false
  const held = new Map<number, Record<string, number | null>>(),
    pressed = new Map<string, number>(),
    said = new Set<Watch>()
  const tell = (d: Source) => {
    if (d !== device) {
      device = d
      for (const f of said) f(d)
    }
  }
  const send = (cmd: Command, player: number, from: Source, repeat = false) => {
    tell(from)
    if (grab) {
      drop()
      if (cmd === 'back' || cmd === 'ok') return
    }
    const to = top
    if (to) setTimeout(() => to === top && to.on(cmd, { player, device: from, repeat }))
  }
  const drop = () => {
    const g = grab
    grab = null
    g?.(null)
  }
  const down = (e: KeyboardEvent) => {
    if (!e.repeat) pressed.set(e.code, e.timeStamp)
    typed ||= !!e.code
    if (e.timeStamp < since) return
    if (e.repeat && (grab || (top && (pressed.get(e.code) ?? -1) < since))) return e.preventDefault()
    if (grab) {
      if (KEPT.test(e.code)) return void (e.code === 'Tab' && e.preventDefault())
      const g = grab
      grab = null
      g(e.code === 'Escape' ? null : e.code)
      e.preventDefault()
      return
    }
    const k = KEYS[e.code] || (/^Key/.test(e.code) && KEYS['Key' + String(e.key).toUpperCase()])
    if (!top || !k || e.ctrlKey || e.metaKey || e.altKey) return
    if (e.repeat && (k[0] === 'ok' || k[0] === 'back')) return e.preventDefault()
    e.preventDefault()
    send(k[0], k[1], 'keys', e.repeat)
  }
  const here = (): Gamepad[] => {
    try {
      return [...(navigator.getGamepads?.() || [])].filter((p): p is Gamepad => !!p && p.connected !== false)
    } catch {
      return []
    }
  }
  const seat = (p: Gamepad, all: Gamepad[]) => (all.length === 1 ? 1 : all.indexOf(p))
  const pads = (first: boolean) => {
    const all = here()
    for (const i of [...held.keys()]) if (!all.some((p) => p.index === i)) held.delete(i)
    for (const p of all) {
      const b = (i: number) => !!p.buttons[i]?.pressed,
        [x = 0, y = 0] = p.axes,
        now = {
          up: b(12) || y < -0.6,
          down: b(13) || y > 0.6,
          left: b(14) || x < -0.6,
          right: b(15) || x > 0.6,
          ok: b(0),
          start: b(9),
          back: b(1),
          view: b(8),
        },
        was = held.get(p.index) || {}
      for (const c of ['up', 'down', 'left', 'right', 'ok', 'start', 'back', 'view'] as const) {
        if (!now[c]) was[c] = null
        else if (first) was[c] = 1e9
        else if (was[c] == null) {
          was[c] = 0.36
          if (c === 'view') {
            if (!top) side?.()
          } else send(c === 'start' ? (top?.name === 'pause' ? 'back' : 'ok') : c, seat(p, all), 'pad')
        }
      }
      held.set(p.index, was)
    }
  }
  const who = (i: number) => {
    const all = here(),
      p = all.find((q) => q.index === i)
    return p ? seat(p, all) : 0
  }
  const poll = (dt: number) => {
    pads(false)
    for (const [i, was] of held)
      for (const c of ['up', 'down', 'left', 'right'] as const)
        if (was[c] != null && (was[c] -= dt) <= 0) {
          was[c] = 0.085
          send(c, who(i), 'pad', true)
        }
    if (!top && !side) {
      stop = null
      return false
    }
  }
  const point = (e: PointerEvent) => {
    drop()
    tell(e.pointerType === 'touch' ? 'touch' : 'mouse')
  }
  addEventListener('keydown', down)
  addEventListener('pointerdown', point, true)
  return {
    get device() {
      return device
    },
    get typed() {
      return typed
    },
    watch(f: Watch) {
      said.add(f)
    },
    use: tell,
    set(screen: Target | null) {
      drop()
      top = screen
      since = performance.now()
      if (screen) {
        pads(true)
        stop ||= loop(poll)
      }
    },
    aside(fn: (() => void) | null) {
      side = fn
      if (fn && !top) {
        pads(true)
        stop ||= loop(poll)
      }
    },
    next(fn: Grab) {
      grab = fn
    },
    dispose() {
      drop()
      removeEventListener('keydown', down)
      removeEventListener('pointerdown', point, true)
      stop?.()
      stop = side = top = null
      said.clear()
    },
  }
}
