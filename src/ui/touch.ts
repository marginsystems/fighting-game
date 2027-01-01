import type { Act, UIConfig } from './contracts.ts'
import { move, SNAP, SOFT } from './spring.ts'
import { el, clamp } from './dom.ts'
import { icon, arrow, FLAME } from './glyphs.ts'
import { IN } from '../sim/limits.ts'

const PLACES: [button: keyof typeof IN, label: string, x: number, y: number][] = [
  ['A', 'Light', 2.45, 0.28],
  ['B', 'Medium', 1.28, 0.6],
  ['C', 'Heavy', 0.16, 1.03],
  ['S', 'Special', 1.97, 1.51],
  ['T', 'Fire', 0.82, 1.94],
]
const UPRIGHT = [
  [2.36, 0.32],
  [1.2, 0.32],
  [0.04, 0.32],
  [1.78, 1.41],
  [0.62, 1.41],
]
export interface Touch {
  readonly usable: boolean
  readonly on: boolean
  read(): number
  show(want?: boolean, force?: boolean): void
  free: (left: number, top: number, right: number, bottom: number) => boolean
  stop: HTMLElement
  calm(on?: boolean, reason?: string): void
  hall(value: boolean): void
  ready(bars?: number | true): void
  size(w: number, h: number): void
  dispose(): void
}

export function createTouch({ root, act, config }: { root: HTMLElement; act: Act; config: UIConfig }): Touch {
  const base = el('i.base'),
    knob = el('i.knob_'),
    stick = el(
      'div.stick',
      { role: 'group', 'aria-label': 'Move, jump and crouch' },
      base,
      ['up', 'right', 'down', 'left'].map(arrow),
      knob,
    ),
    pads = PLACES.map(([k, name]) => {
      const hot = el('i.hot'),
        e = el(
          'div.pad.' + k,
          { role: 'button', 'aria-label': name },
          hot,
          el('span', k === 'T' ? icon(FLAME) : config.touch[k]),
        )
      return { k, e, m: move(e, { x: 0, y: 0, s: 1 }), hot: move(hot, { o: 0 }), held: 0, x: 0, y: 0 }
    }),
    stop = el('div.hold_', { role: 'button', 'aria-label': 'Pause' }, icon('M7 5h3.4v14H7ZM13.6 5H17v14h-3.4Z')),
    box = el(
      'div.touch',
      stick,
      pads.map((p) => p.e),
      stop,
    )
  let spot: number[] | null = null
  const held = (l: number, t: number, r: number, b: number) => {
    if (!spot) {
      const o = box.getBoundingClientRect(),
        p = stop.getBoundingClientRect()
      spot = [p.left - o.left - 8, p.top - o.top - 8, p.right - o.left + 8, p.bottom - o.top + 8]
      queueMicrotask(() => {
        spot = null
      })
    }
    return l < spot[2] && r > spot[0] && t < spot[3] && b > spot[1]
  }
  type Pad = (typeof pads)[number]
  const quiet = new Set<string>()
  root.append(box)
  const m = {
    box: move(box, { o: 0 }),
    knob: move(knob, { x: 0, y: 0 }),
    stick: move(stick, { x: 0, y: 0, o: 0.8 }),
    stop: move(stop, { o: 1 }),
  }
  let hall = false,
    on = false,
    W = 844,
    H = 390,
    R = 52,
    size = 62,
    home = [0, 0],
    center = [0, 0],
    thumb: { id: number; fixed: boolean; bits: number } | null = null,
    bits = 0,
    ready = 0,
    tall = false
  const fingers = new Map<number, Pad[]>(),
    usable = () => matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1
  const glow = () => (hall ? 0 : ready >= 3 ? 0.62 : ready >= 1 ? 0.26 : 0)
  const tell = () => {
    let b = 0
    if (thumb) b |= thumb.bits
    for (const p of pads) if (p.held) b |= IN[p.k]
    if (b === bits) return
    bits = b
    act('touch', { held: b })
  }
  const aim = (x: number, y: number) => {
    if (!thumb) return
    let dx = (x - center[0]) / R,
      dy = (y - center[1]) / R
    const l = Math.hypot(dx, dy)
    if (!thumb.fixed && l > 1.35) {
      center = [x - (dx / l) * 1.35 * R, y - (dy / l) * 1.35 * R]
      m.stick.to({ x: center[0] - home[0], y: center[1] - home[1] }, { f: 12, z: 1 })
      dx *= 1.35 / l
      dy *= 1.35 / l
    }
    const k = Math.min(1, 1 / (l || 1))
    m.knob.to({ x: dx * k * R * 0.72, y: dy * k * R * 0.72 }, { f: 16, z: 1 })
    thumb.bits = l < 0.3 ? 0 : (dx > 0.36 ? IN.R : dx < -0.36 ? IN.L : 0) | (dy < -0.44 ? IN.U : dy > 0.4 ? IN.D : 0)
  }
  const under = (x: number, y: number) => {
    const near = pads
      .map((p) => [Math.hypot(x - p.x, y - p.y) / size, p] as const)
      .filter(([d]) => d < 0.74)
      .sort((a, b) => a[0] - b[0])
    if (!near.length) return null
    const [a, b] = near
    return b && 'AB'.includes(a[1].k) && 'AB'.includes(b[1].k) && b[0] - a[0] < 0.16 ? [a[1], b[1]] : [a[1]]
  }
  const same = (a: Pad[], b: Pad[]) => a.length === b.length && a.every((p) => b.includes(p))
  const press = (p: Pad, by: number) => {
    p.held += by
    if (p.held === 1 && by > 0) {
      p.m.to({ s: 0.9 }, { f: 9, z: 0.7 })
      p.hot.to({ o: 1 }, { f: 12, z: 1 })
      navigator.vibrate?.(8)
    } else if (!p.held) {
      p.m.to({ s: 1 }, { f: 5, z: 0.5 })
      p.hot.to({ o: p.k === 'T' ? glow() : 0 }, { f: 3, z: 1 })
    }
  }
  const down = (e: PointerEvent) => {
    if (!on || (e.pointerType === 'mouse' && !box.dataset.force)) return
    const x = e.clientX,
      y = e.clientY
    if (e.target instanceof Element && e.target.closest('.hold_')) return act('pause')
    const p = under(x, y)
    if (p) {
      fingers.set(e.pointerId, p)
      for (const q of p) press(q, 1)
    } else if (x < W * 0.46 && y > H * 0.2 && !thumb) {
      const fixed = tall && Math.hypot(x - home[0], y - home[1]) <= R * 1.24
      thumb = { id: e.pointerId, bits: 0, fixed }
      center = fixed ? home : [clamp(x, R * 1.1, W * 0.45), clamp(y, R * 1.3, H - R * 0.9)]
      m.stick.to({ x: center[0] - home[0], y: center[1] - home[1], o: 1 }, { f: 11, z: 1 })
      aim(x, y)
    } else return
    e.preventDefault()
    tell()
  }
  const slide = (e: PointerEvent) => {
    if (thumb?.id === e.pointerId) {
      aim(e.clientX, e.clientY)
      tell()
      return
    }
    const was = fingers.get(e.pointerId)
    if (!was) return
    const p = under(e.clientX, e.clientY)
    if (p && !same(p, was)) {
      for (const q of p) press(q, 1)
      for (const q of was) press(q, -1)
      fingers.set(e.pointerId, p)
      tell()
    }
  }
  const up = (e: PointerEvent) => {
    if (thumb?.id === e.pointerId) {
      thumb = null
      m.knob.to({ x: 0, y: 0 }, { f: 5, z: 0.55 })
      m.stick.to({ x: 0, y: 0, o: 0.8 }, SOFT)
    }
    const p = fingers.get(e.pointerId)
    if (fingers.delete(e.pointerId) && p) for (const q of p) press(q, -1)
    tell()
  }
  box.addEventListener('pointerdown', down)
  addEventListener('pointermove', slide, { passive: true })
  for (const n of ['pointerup', 'pointercancel'] as const) addEventListener(n, up)
  const drop = () => {
    if (thumb) {
      m.knob.to({ x: 0, y: 0 }, { f: 5, z: 0.55 })
      m.stick.to({ x: 0, y: 0, o: 0.8 }, SOFT)
    }
    thumb = null
    fingers.clear()
    for (const p of pads)
      if (p.held) {
        p.held = 1
        press(p, -1)
      }
    tell()
  }
  addEventListener('blur', drop)
  const none = (e: TouchEvent) => {
      if (!e.touches.length && (thumb || fingers.size)) drop()
    },
    away = () => document.hidden && drop()
  addEventListener('touchend', none, { passive: true })
  addEventListener('touchcancel', none, { passive: true })
  document.addEventListener('visibilitychange', away)

  const me = {
    get usable() {
      return usable()
    },
    get on() {
      return on
    },
    read: () => bits,
    show(want = true, force = !!box.dataset.force) {
      const v = !!want && (force || usable())
      if (force) box.dataset.force = '1'
      if (v === on) return
      on = v
      if (!v) drop()
      box.style.pointerEvents = v ? 'auto' : 'none'
      root.toggleAttribute('data-thumbs', v)
      m.box.to({ o: v ? 1 : 0 }, SNAP)
      pads.forEach((p, i) => {
        if (v) p.m.set({ y: 40 }).to({ y: 0 }, { f: 3, z: 0.8 }, i * 0.03)
      })
    },
    free(l: number, t: number, r: number, b: number) {
      return (
        !on ||
        (!(l < W * 0.46 && b > H * 0.55) &&
          !held(l, t, r, b) &&
          !pads.some((p) => Math.hypot(p.x - clamp(p.x, l, r), p.y - clamp(p.y, t, b)) < size * 0.74))
      )
    },
    stop,
    calm(on = true, why = 'finish') {
      quiet[on ? 'add' : 'delete'](why)
      m.stop.to({ o: quiet.size ? 0 : 1 }, SNAP)
    },
    hall(value: boolean) {
      if (hall === value) return
      hall = value
      const t = pads[4]
      t.e.setAttribute('aria-label', hall ? 'Jump' : 'Fire')
      t.e.lastElementChild?.replaceChildren(icon(hall ? 'M12 2 2 12l3 3 5-5v11h4V10l5 5 3-3Z' : FLAME))
      stick.setAttribute('aria-label', hall ? 'Move' : 'Move, jump and crouch')
      if (!t.held) t.hot.to({ o: glow() }, SOFT)
    },
    ready(bars: number | true = 3) {
      bars = bars === true ? 3 : Math.floor(bars) || 0
      if (bars === ready) return
      const more = bars > ready && bars >= 3
      ready = bars
      const t = pads[4]
      if (!t.held) t.hot.to({ o: glow() }, SOFT)
      if (more) t.m.kick({ s: 2.2 }, { f: 4, z: 0.4 })
    },
    size(w: number, h: number) {
      spot = null
      if (tall !== h > w) drop()
      W = w
      H = h
      tall = h > w
      size = 2 * Math.round((tall ? clamp(Math.min(w * 0.15, h * 0.098), 44, 82) : clamp(h * 0.165, 42, 82)) / 2)
      R = size * (tall ? 1.05 : 0.92)
      box.style.setProperty('--pad', size + 'px')
      pads.forEach(({ e }, i) => {
        const [x, y] = tall ? UPRIGHT[i] : [PLACES[i][2], PLACES[i][3]]
        e.style.right = `calc(${Math.round(size * x) + 10}px + var(--safe-r))`
        e.style.bottom = `calc(${Math.round(size * y) + 8}px + var(--safe-b))`
      })
      root.style.setProperty('--under', stop.offsetTop + stop.offsetHeight + 'px')
      home = [stick.offsetLeft + stick.offsetWidth / 2, stick.offsetTop + stick.offsetHeight / 2]
      root.style.setProperty('--thumbs', H - Math.min(stick.offsetTop, ...pads.map((p) => p.e.offsetTop)) + 'px')
      for (const p of pads) {
        p.x = p.e.offsetLeft + p.e.offsetWidth / 2
        p.y = p.e.offsetTop + p.e.offsetHeight / 2
      }
    },
    dispose() {
      box.removeEventListener('pointerdown', down)
      removeEventListener('pointermove', slide)
      for (const n of ['pointerup', 'pointercancel'] as const) removeEventListener(n, up)
      removeEventListener('blur', drop)
      removeEventListener('touchend', none)
      removeEventListener('touchcancel', none)
      document.removeEventListener('visibilitychange', away)
    },
  }
  return me
}
