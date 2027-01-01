// @ts-nocheck
import { DEFAULT_KEYS, keyToShow } from './keys.ts'
export { DEFAULT_KEYS } from './keys.ts'
import { IN } from '../sim/limits.ts'

const KEEP = 'last-rites-controls',
  VERSION = 1
export const ACTIONS = ['L', 'R', 'U', 'D', 'A', 'B', 'C', 'S', 'T', 'G']
const PAD = {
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
const SIGNS = {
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

const copy = (keys) => keys.map((k) => Object.fromEntries(ACTIONS.map((a) => [a, [...(k[a] || [])]])))
const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '') || e.target?.isContentEditable

export function createInput(
  target = globalThis.window,
  {
    store = safe(() => globalThis.localStorage),
    pads = () => safe(() => globalThis.navigator?.getGamepads?.()) || [],
    page = globalThis.document,
    touch = !!safe(() => globalThis.matchMedia('(pointer: coarse)').matches),
  } = {},
) {
  let keys = copy(DEFAULT_KEYS),
    rumbles = true,
    active = true,
    away = false,
    together = true,
    wish = null,
    layout = null,
    device = touch ? 'touch' : 'keys'
  const seat = () => ({ device: 'keys', by: new Map(), due: {}, last: 0 }),
    seats = [seat(), seat()],
    down = new Map(),
    pad = new Map(),
    fingers = { raw: 0, wait: 0, bits: 0 },
    hears = { pause: new Set(), device: new Set(), pad: new Set(), meet: new Set(), refuse: new Set() }
  const tell = (name, data) => {
      for (const fn of hears[name]) fn(data)
    },
    use = (name) => {
      if (device !== name) {
        device = name
        tell('device', name)
      }
    }

  const load = () => {
    const kept = safe(() => JSON.parse(store.getItem(KEEP)))
    if (!kept || kept.v !== VERSION) return
    if (
      Array.isArray(kept.keys) &&
      kept.keys.length === 2 &&
      kept.keys.every((k) =>
        ACTIONS.every((a) => Array.isArray(k?.[a]) && k[a].length > 0 && k[a].every((c) => typeof c === 'string' && c)),
      )
    )
      keys = copy(kept.keys)
    if (typeof kept.rumble === 'boolean') rumbles = kept.rumble
  }
  const save = () => safe(() => store.setItem(KEEP, JSON.stringify({ v: VERSION, keys, rumble: rumbles })))
  load()

  const heldBy = (s) => {
    let held = 0
    for (const bits of s.by.values()) held |= bits
    return held
  }
  const press = (s, who, bits) => {
    const fresh = bits & ~heldBy(s)
    s.by.set(who, (s.by.get(who) || 0) | bits)
    for (const b of BITS) if (fresh & b) s.due[b] = Math.min(2, (s.due[b] || 0) + 1)
  }
  const release = (s, who, bits) => {
    const left = (s.by.get(who) || 0) & ~bits
    if (left) s.by.set(who, left)
    else s.by.delete(who)
  }
  const hear = (o, s, raw) => {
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
  const whose = (i) => seats[together ? 0 : i],
    find = (code) => {
      for (const i of [0, 1]) for (const a of ACTIONS) if (keys[i][a].includes(code)) return { i, bit: IN[a] }
    }
  const meant = (e) =>
    find(e.code) || (/^Key/.test(e.code) && /^[a-z]$/i.test(e.key) ? find('Key' + e.key.toUpperCase()) : undefined)

  const uses = (name) => keys.some((k) => ACTIONS.some((a) => k[a].some((c) => c.startsWith(name))))
  const onDown = (e) => {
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
      tell(wish2)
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
  const onUp = (e) => {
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

  function look(p) {
    let bits = 0
    for (const n in PAD) if (p.buttons[n]?.pressed || p.buttons[n]?.value > 0.35) bits |= PAD[n]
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
    const list = [...(pads() || [])].filter((p) => p && p.connected !== false),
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
        tell('meet')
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
  const owner = (p) => seats[together ? 0 : Math.max(0, p.seat)]

  return {
    read(i) {
      const s = seats[i],
        held = heldBy(s)
      let out = 0
      for (const b of BITS)
        if (!s.due[b]) out |= held & b
        else if (!(s.last & b)) {
          out |= b
          s.due[b]--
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
    deviceFor(i) {
      if (together) return device === 'pad' && !pad.size ? (touch ? 'touch' : 'keys') : device
      const on = seats[i].device
      return on === 'pad' && ![...pad.values()].some((p) => p.seat === i) ? 'keys' : on
    },
    keys: (i) => copy(keys)[i],
    async listen(i, action) {
      wish?.(null)
      clear()
      const code = await new Promise((done) => {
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
    change(i, action, code) {
      if (!ACTIONS.includes(action) || !code || code === 'Escape') return false
      const old = keys[i][action],
        had = find(code)
      if (had) {
        const a = ACTIONS.find((n) => IN[n] === had.bit),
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
    label(i, action, on = device) {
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
    shake(i, strong, weak, ms) {
      if (rumbles)
        for (const p of pad.values())
          if (p.seat === i || (together && i === 0 && p.seat >= 0))
            safe(() =>
              p.pad?.vibrationActuator
                ?.playEffect?.('dual-rumble', {
                  duration: ms,
                  strongMagnitude: Math.min(1, strong),
                  weakMagnitude: Math.min(1, weak),
                })
                ?.catch?.(() => {}),
            )
    },
    get pads() {
      return [...pad.values()].map((p) => ({ name: p.name, seat: p.seat }))
    },
    on(what, fn) {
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
    ready: Promise.resolve(safe(() => globalThis.navigator?.keyboard?.getLayoutMap?.())).then(
      (map) => {
        layout = map || null
      },
      () => {},
    ),
  }
}
function name(code, layout) {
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
function safe(fn) {
  try {
    return fn()
  } catch {
    return null
  }
}
