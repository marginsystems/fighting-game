import { ACTIONS, DEFAULT_KEYS, keyToShow } from './keys.ts'
import type { Action, Device, KeyMap } from './keys.ts'
import { isList, isRecord, readStored, safe } from '../data.ts'
import type { SaveStore } from '../data.ts'
import { IN } from '../sim/limits.ts'
export { ACTIONS, DEFAULT_KEYS } from './keys.ts'

interface InputEvents {
  pause: { by: 'keys' | 'pad'; seat?: number }
  device: Device
  pad: { on: boolean; seat?: number; name: string }
  meet: void
  refuse: void
}
type Listener<K extends keyof InputEvents> = (data: InputEvents[K]) => void
type Layout = Pick<ReadonlyMap<string, string>, 'get'>
type KeyTarget = Pick<Window, 'addEventListener' | 'removeEventListener'>
type Visibility = Pick<Document, 'hidden' | 'addEventListener' | 'removeEventListener'> &
  Partial<Pick<Document, 'hasFocus'>>

interface Pad extends Pick<Gamepad, 'index' | 'id' | 'axes' | 'connected'> {
  buttons: readonly Pick<GamepadButton, 'pressed' | 'value'>[]
  vibrationActuator?: {
    playEffect(type: 'dual-rumble', params: GamepadEffectParameters): Promise<GamepadHapticsResult | void>
  }
}
interface InputOptions {
  store?: SaveStore | null
  pads?: () => (Pad | null)[]
  page?: Visibility | null
  touch?: boolean
}
interface Stick {
  raw: number
  wait: number
  bits: number
}
interface Controller extends Stick {
  seat: number
  name: string
  start: boolean
  view?: boolean
  pad?: Pad
}
interface Seat {
  device: Device
  by: Map<Stick | string, number>
  due: Partial<Record<number, number>>
  last: number
}
export interface Input {
  active: boolean
  together: boolean
  rumble: boolean
  readonly device: Device
  readonly pads: { name: string; seat: number }[]
  readonly ready: Promise<void>
  read(i: number): number
  update(): void
  clear(): void
  touch(bits?: number): void
  deviceFor(i: number): Device
  keys(i: number): KeyMap
  listen(i: number, action: string): Promise<string | null>
  stopListening(): void
  change(i: number, action: string, code: string): boolean
  reset(): void
  label(i: number, action: string, on?: Device): string
  name(code: string): string
  shake(i: number, strong: number, weak: number, ms: number): void
  on<K extends keyof InputEvents>(what: K, fn: Listener<K>): () => boolean
  dispose(): void
}

const KEEP = 'last-rites-controls',
  VERSION = 1
const PAD: Record<number, number> = {
    2: IN.A,
    3: IN.B,
    1: IN.C,
    0: IN.S,
    7: IN.T,
    5: IN.T,
    6: IN.G,
    4: IN.G,
    12: IN.U,
    13: IN.D,
    14: IN.L,
    15: IN.R,
  },
  START = 9,
  VIEW = 8,
  DEAD = 0.42,
  BITS = Object.values(IN),
  WAYS = IN.L | IN.R | IN.U | IN.D
export const PAD_NAMES = { A: 'X', B: 'Y', C: 'B', S: 'A', T: 'RT', G: 'LB', L: '←', R: '→', U: '↑', D: '↓' }
export const TOUCH_NAMES = { A: 'L', B: 'M', C: 'H', S: 'S', T: 'Fire', G: 'L] [M', L: '←', R: '→', U: '↑', D: '↓' }
const SIGNS: Record<string, string> = {
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  ArrowDown: '↓',
  Comma: ',',
  Period: '.',
  Slash: '/',
  Semicolon: ';',
  Quote: "'",
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Minus: '-',
  Equal: '=',
  Backquote: '`',
  Space: 'Space',
  ShiftRight: 'Shift',
  ShiftLeft: 'Shift',
  ControlLeft: 'Ctrl',
  ControlRight: 'Ctrl',
  AltLeft: 'Alt',
  AltRight: 'Alt',
  Enter: 'Enter',
  Tab: 'Tab',
  CapsLock: 'Caps',
}

const isAction = (name: string): name is Action => Object.hasOwn(DEFAULT_KEYS[0], name)
const validMap = (value: unknown): value is KeyMap =>
  isRecord(value) &&
  ACTIONS.every((name) => {
    const codes = value[name]
    return isList(codes) && codes.length > 0 && codes.every((c) => typeof c === 'string' && c.length > 0)
  })
function copy(keys: KeyMap[]): KeyMap[] {
  return keys.map((k, i) => {
    const next = { ...DEFAULT_KEYS[i] }
    for (const action of ACTIONS) next[action] = [...k[action]]
    return next
  })
}
function typing({ target }: KeyboardEvent) {
  return Boolean(
    target &&
    (('tagName' in target && /^(INPUT|TEXTAREA|SELECT)$/.test(String(target.tagName))) ||
      ('isContentEditable' in target && target.isContentEditable)),
  )
}
function layoutMap() {
  const nav: Navigator & { keyboard?: { getLayoutMap(): Promise<Layout> } } = globalThis.navigator
  return nav?.keyboard?.getLayoutMap?.()
}

export function createInput(
  target: KeyTarget | null = globalThis.window,
  {
    store = safe(() => globalThis.localStorage),
    pads = () => safe(() => globalThis.navigator?.getGamepads?.()) || [],
    page = globalThis.document,
    touch = !!safe(() => globalThis.matchMedia('(pointer: coarse)').matches),
  }: InputOptions = {},
): Input {
  let keys = copy(DEFAULT_KEYS),
    rumbles = true,
    active = true,
    away = false,
    together = true,
    wish: ((code: string | null) => void) | null = null,
    layout: Layout | null = null,
    device: Device = touch ? 'touch' : 'keys'
  const seat = (): Seat => ({ device: 'keys', by: new Map(), due: {}, last: 0 }),
    seats = [seat(), seat()],
    down = new Map<string, { s: Seat; bit: number }>(),
    pad = new Map<number, Controller>(),
    fingers = { raw: 0, wait: 0, bits: 0 },
    hears: { [K in keyof InputEvents]: Set<Listener<K>> } = {
      pause: new Set(),
      device: new Set(),
      pad: new Set(),
      meet: new Set(),
      refuse: new Set(),
    }
  const tell = <K extends keyof InputEvents>(name: K, data: InputEvents[K]) => {
      for (const fn of hears[name]) fn(data)
    },
    use = (name: Device) => {
      if (device !== name) {
        device = name
        tell('device', name)
      }
    }

  const load = () => {
    const kept = readStored(store, KEEP)
    if (kept?.v !== VERSION) return
    if (isList(kept.keys) && kept.keys.length === 2 && kept.keys.every(validMap)) keys = copy(kept.keys)
    if (typeof kept.rumble === 'boolean') rumbles = kept.rumble
  }
  const save = () => safe(() => store?.setItem(KEEP, JSON.stringify({ v: VERSION, keys, rumble: rumbles })))
  load()

  const heldBy = (s: Seat) => {
    let held = 0
    for (const bits of s.by.values()) held |= bits
    return held
  }
  const press = (s: Seat, who: string | Stick, bits: number) => {
    const fresh = bits & ~heldBy(s)
    s.by.set(who, (s.by.get(who) || 0) | bits)
    for (const b of BITS) if (fresh & b) s.due[b] = Math.min(2, (s.due[b] || 0) + 1)
  }
  const release = (s: Seat, who: string | Stick, bits: number) => {
    const left = (s.by.get(who) || 0) & ~bits
    if (left) s.by.set(who, left)
    else s.by.delete(who)
  }
  const hear = (o: Stick, s: Seat, raw: number) => {
    o.raw = raw
    if (!active || away) {
      o.wait = raw & ~WAYS
      return
    }
    o.wait &= raw
    const bits = raw & ~o.wait,
      gone = o.bits & ~bits,
      more = bits & ~o.bits
    o.bits = bits
    if (gone) release(s, o, gone)
    if (more) press(s, o, more)
  }
  const clear = () => {
    for (const s of seats) {
      s.by.clear()
      s.due = {}
    }
    down.clear()
    for (const o of [fingers, ...pad.values()]) {
      o.bits = 0
      o.wait = o.raw & ~WAYS
    }
  }
  const whose = (i: number) => seats[together ? 0 : i],
    find = (code: string) => {
      for (const i of [0, 1])
        for (const a of ACTIONS) if (keys[i][a].includes(code)) return { i, action: a, bit: IN[a] }
    }
  const meant = (e: KeyboardEvent) =>
    find(e.code) || (/^Key/.test(e.code) && /^[a-z]$/i.test(e.key) ? find('Key' + e.key.toUpperCase()) : undefined)

  const uses = (name: string) => keys.some((k) => ACTIONS.some((a) => k[a].some((c) => c.startsWith(name))))
  const onDown = (e: KeyboardEvent) => {
    away = false
    if (wish) {
      e.preventDefault()
      e.stopPropagation?.()
      if (e.repeat || e.metaKey || e.key === 'Meta') return
      const w = wish
      wish = null
      w(e.code === 'Escape' ? null : e.code)
      return
    }
    if (e.repeat || typing(e)) {
      if (active && meant(e) && !typing(e)) e.preventDefault()
      return
    }
    if (e.metaKey || e.key === 'Meta') {
      clear()
      return
    }
    if (!active) return
    if (e.code === 'Escape' || e.code === 'Pause') {
      e.preventDefault()
      tell('pause', { by: 'keys' })
      return
    }
    const k = meant(e),
      wish2 = !k && (e.code === 'Space' ? 'meet' : e.code === 'Backspace' ? 'refuse' : '')
    if (wish2 && hears[wish2].size) {
      e.preventDefault()
      use('keys')
      tell(wish2, undefined)
      return
    }
    if (!k || (e.ctrlKey && !uses('Control')) || (e.altKey && !uses('Alt'))) return
    e.preventDefault()
    use('keys')
    const s = whose(k.i)
    s.device = 'keys'
    down.set(e.code, { s, bit: k.bit })
    press(s, e.code, k.bit)
  }
  const onUp = (e: KeyboardEvent) => {
    if (e.key === 'Meta') return clear()
    const k = down.get(e.code)
    if (!k) return
    down.delete(e.code)
    release(k.s, e.code, k.bit)
  }
  const onBlur = () => {
      away = true
      clear()
    },
    onFocus = () => {
      away = false
    },
    onHide = () => (page?.hidden ? onBlur() : onFocus())
  target?.addEventListener('keydown', onDown)
  target?.addEventListener('keyup', onUp)
  target?.addEventListener('blur', onBlur)
  target?.addEventListener('focus', onFocus)
  page?.addEventListener?.('visibilitychange', onHide)

  function look(p: Pad) {
    let bits = 0
    for (const key in PAD) {
      const n = Number(key)
      if (p.buttons[n]?.pressed || p.buttons[n]?.value > 0.35) bits |= PAD[n]
    }
    const x = p.axes[0] || 0,
      y = p.axes[1] || 0,
      far = Math.hypot(x, y)
    if (far > DEAD) {
      const a = (Math.atan2(-y, x) / Math.PI) * 180
      if (Math.abs(a) < 67.5) bits |= IN.R
      if (Math.abs(a) > 112.5) bits |= IN.L
      if (a > 27.5 && a < 152.5) bits |= IN.U
      if (a < -22.5 && a > -157.5) bits |= IN.D
    }
    return bits
  }
  function update() {
    if (away && page?.hasFocus?.()) away = false
    const list = pads().filter((p): p is Pad => p !== null && p.connected !== false),
      here = new Set(list.map((p) => p.index))
    for (const [id, p] of pad)
      if (!here.has(id)) {
        release(owner(p), p, p.bits)
        pad.delete(id)
        tell('pad', { on: false, seat: p.seat, name: p.name })
      }
    for (const g of list) {
      let p = pad.get(g.index)
      if (!p) {
        p = { bits: 0, raw: 0, wait: 0, seat: -1, start: false, name: g.id }
        pad.set(g.index, p)
        tell('pad', { on: true, name: g.id })
      }
      const raw = look(g),
        start = !!g.buttons[START]?.pressed,
        view = !!g.buttons[VIEW]?.pressed
      p.pad = g
      if (view && !p.view && active && hears.meet.size) {
        use('pad')
        tell('meet', undefined)
      }
      p.view = view
      if ((raw || start) && p.seat < 0) {
        const taken = [...pad.values()].map((o) => o.seat)
        p.seat = !together && list.length === 1 ? 1 : !taken.includes(0) ? 0 : 1
      }
      if (raw & ~p.raw) {
        use('pad')
        owner(p).device = 'pad'
      }
      hear(p, owner(p), raw)
      if (start && !p.start && active) tell('pause', { by: 'pad', seat: together ? 0 : p.seat })
      p.start = start
    }
  }
  const owner = (p: Controller) => seats[together ? 0 : Math.max(0, p.seat)]

  return {
    read(i: number) {
      const s = seats[i],
        held = heldBy(s)
      let out = 0
      for (const b of BITS) {
        const due = s.due[b]
        if (!due) out |= held & b
        else if (!(s.last & b)) {
          out |= b
          s.due[b] = due - 1
        }
      }
      if ((out & 3) === 3) out &= ~3
      if ((out & 12) === 12) out &= ~IN.D
      return (s.last = out)
    },
    update,
    clear,
    touch(bits = 0) {
      if (bits & ~fingers.raw) {
        away = false
        use('touch')
        seats[0].device = 'touch'
      }
      hear(fingers, seats[0], bits)
    },
    get active() {
      return active
    },
    set active(on) {
      if (on !== active) {
        active = on
        clear()
      }
    },
    get together() {
      return together
    },
    set together(on) {
      if (on !== together) {
        together = on
        clear()
        for (const p of pad.values()) p.seat = -1
      }
    },
    get device() {
      return device
    },
    deviceFor(i: number) {
      if (together) return device === 'pad' && !pad.size ? (touch ? 'touch' : 'keys') : device
      const on = seats[i].device
      return on === 'pad' && ![...pad.values()].some((p) => p.seat === i) ? 'keys' : on
    },
    keys: (i: number) => copy(keys)[i],
    async listen(i: number, action: string) {
      wish?.(null)
      clear()
      const code = await new Promise<string | null>((done) => {
        wish = done
      })
      if (code) this.change(i, action, code)
      return code
    },
    stopListening() {
      const w = wish
      wish = null
      w?.(null)
    },
    change(i: number, action: string, code: string) {
      if (!isAction(action) || !code || code === 'Escape') return false
      const old = keys[i][action],
        had = find(code)
      if (had) {
        const a = had.action,
          list = keys[had.i][a]
        if (had.i === i && a === action) return true
        list.splice(list.indexOf(code), 1)
        if (!list.length) list.push(...old.slice(0, 1))
      }
      keys[i][action] = [code]
      clear()
      save()
      return true
    },
    reset() {
      keys = copy(DEFAULT_KEYS)
      clear()
      save()
    },
    label(i: number, action: string, on = device) {
      if (!isAction(action)) return ''
      if (on === 'pad') return PAD_NAMES[action]
      if (on === 'touch') return TOUCH_NAMES[action]
      const code = keyToShow(keys[i][action]) || ''
      return name(code, layout)
    },
    name: (code) => name(code, layout),
    get rumble() {
      return rumbles
    },
    set rumble(on) {
      rumbles = !!on
      save()
    },
    shake(i: number, strong: number, weak: number, ms: number) {
      if (rumbles)
        for (const p of pad.values())
          if (p.seat === i || (together && i === 0 && p.seat >= 0))
            safe(() => {
              p.pad?.vibrationActuator
                ?.playEffect?.('dual-rumble', {
                  duration: ms,
                  strongMagnitude: Math.min(1, strong),
                  weakMagnitude: Math.min(1, weak),
                })
                .catch(() => undefined)
            })
    },
    get pads() {
      return [...pad.values()].map((p) => ({ name: p.name, seat: p.seat }))
    },
    on<K extends keyof InputEvents>(what: K, fn: Listener<K>) {
      hears[what].add(fn)
      return () => hears[what].delete(fn)
    },
    dispose() {
      target?.removeEventListener('keydown', onDown)
      target?.removeEventListener('keyup', onUp)
      target?.removeEventListener('blur', onBlur)
      target?.removeEventListener('focus', onFocus)
      page?.removeEventListener?.('visibilitychange', onHide)
      this.stopListening()
    },
    ready: Promise.resolve(safe(layoutMap)).then(
      (map) => {
        layout = map || null
      },
      () => undefined,
    ),
  }
}
function name(code: string, layout: Layout | null) {
  if (!code) return ''
  const own = layout?.get?.(code)
  if (own) return own.length === 1 ? own.toUpperCase() : own
  return (
    SIGNS[code] ||
    code
      .replace(/^Key/, '')
      .replace(/^Digit/, '')
      .replace(/^Numpad(\d)$/, 'Num $1')
      .replace(/^Numpad/, 'Num ')
  )
}
