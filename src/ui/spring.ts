import { clamp } from '../math.ts'

type Tick = (dt: number) => boolean | void
type Done = () => void
type Values = Record<string, number>

interface Spring {
  f: number
  z: number
  x: number
  v: number
  to: number
  n?: number
}

const live = new Set<{ step: Tick }>(),
  waits = new Set<{ t: number; go: Done }>()
let raf = 0,
  last = 0
export const still = typeof location !== 'undefined' && new URLSearchParams(location.search).has('still')
const wake = () => {
  if (!raf && !still && typeof requestAnimationFrame === 'function') {
    last = performance.now()
    raf = requestAnimationFrame(turn)
  }
}
function turn(t: number) {
  raf = requestAnimationFrame(turn)
  const dt = Math.min(0.05, Math.max(0, (t - last) / 1000))
  last = t
  tick(dt)
  if (!live.size && !waits.size) {
    cancelAnimationFrame(raf)
    raf = 0
  }
}
function tick(dt: number) {
  for (const w of [...waits])
    if ((w.t -= dt) <= 1e-6) {
      waits.delete(w)
      w.go()
    }
  for (const a of [...live]) if (a.step(dt) === false) live.delete(a)
}
export function drive(dt: number): void {
  if (still) tick(dt)
}
export const loop = (step: Tick): (() => boolean) => {
  const a = { step }
  live.add(a)
  wake()
  return () => live.delete(a)
}
export const later = (seconds: number, go: Done): void => {
  waits.add({ t: seconds, go })
  wake()
}
export const after = (seconds: number): Promise<void> => new Promise<void>((go) => later(seconds, go))
export const picture = (): Promise<void> =>
  new Promise<void>((go) => (still || document.hidden ? setTimeout(go) : requestAnimationFrame(() => go())))

export const SNAP = { f: 6.5, z: 0.82 },
  SOFT = { f: 3.2, z: 0.95 },
  HIT = { f: 9, z: 0.55 },
  COOL = { f: 0.75, z: 1 }

function advance(s: Spring, t: number): void {
  const w = s.f * 6.283185,
    d = s.x - s.to,
    v = s.v
  if (s.z >= 1) {
    const a = v + w * d,
      e = Math.exp(-w * t)
    s.x = s.to + (d + a * t) * e
    s.v = (v - a * w * t) * e
    return
  }
  const k = s.z * w,
    b = w * Math.sqrt(1 - s.z * s.z),
    e = Math.exp(-k * t),
    c = Math.cos(b * t),
    n = Math.sin(b * t),
    a = (v + k * d) / b
  s.x = s.to + (d * c + a * n) * e
  s.v = (v * c - (k * a + b * d) * n) * e
}

let order = 0
const FINE: Values = { x: 0.04, y: 0.04, xp: 0.01, yp: 0.01, r: 0.01, k: 0.01 }
export interface Springs {
  now(): Values
  at(name: string): number
  goal(name: string): number
  set(values: Values): Springs
  to(values: Values, how?: typeof SNAP, wait?: number, done?: Done): void
  kick(values: Values, how?: typeof HIT): Springs
  stop(): void
}
export interface Motion extends Springs {
  el: HTMLElement | SVGSVGElement
}
export function springs(at: Values, write: (state: Values) => void): Springs {
  const s: Record<string, Spring> = {}
  let on = false,
    held: Done[] = []
  for (const n in at) s[n] = { x: at[n], to: at[n], v: 0, ...SNAP }
  const now = () => {
    const o: Values = {}
    for (const n in s) o[n] = s[n].x
    return o
  }
  const me = {
    step(dt: number) {
      let busy = false
      for (const n in s) {
        const a = s[n]
        if (a.x === a.to && a.v === 0) continue
        advance(a, dt)
        const e = FINE[n] || 0.0008
        if (Math.abs(a.x - a.to) < e && Math.abs(a.v) < e * 18) {
          a.x = a.to
          a.v = 0
        } else busy = true
      }
      write(now())
      if (!busy) {
        on = false
        const h = held
        held = []
        for (const go of h) go()
      }
      return busy
    },
  }
  const start = () => {
    if (!on) {
      on = true
      live.add(me)
      wake()
    }
  }
  const api = {
    now,
    at: (n: string) => s[n].x,
    goal: (n: string) => s[n].to,
    set(v: Values) {
      for (const n in v) {
        const a = (s[n] ||= { ...SNAP, x: v[n], to: v[n], v: 0 })
        a.x = a.to = v[n]
        a.v = 0
        a.n = ++order
      }
      write(now())
      return api
    },
    to(v: Values, how = SNAP, wait = 0, done?: Done) {
      const mine = ++order
      for (const n in v) (s[n] ||= { x: v[n], to: v[n], v: 0, ...SNAP }).n = mine
      const begin = () => {
        let active = false
        for (const n in v) {
          const a = s[n]
          if (a.n !== mine) continue
          a.to = v[n]
          a.f = how.f
          a.z = how.z
          active = true
        }
        if (!active) return done?.()
        if (done) held.push(done)
        start()
      }
      if (wait > 0) later(wait, begin)
      else begin()
    },
    kick(v: Values, how?: typeof HIT) {
      for (const n in v) {
        s[n].v += v[n]
        if (how) {
          s[n].f = how.f
          s[n].z = how.z
        }
      }
      start()
      return api
    },
    stop() {
      live.delete(me)
      on = false
    },
  }
  write(now())
  return api
}

export function move(el: HTMLElement | SVGSVGElement, at: Values = {}): Motion {
  let t0 = '',
    o0 = -1,
    hid: boolean | null = null
  return Object.assign(
    springs(at, (v) => {
      let t = ''
      if (v.x !== undefined || v.y !== undefined)
        t += `translate3d(${(v.x || 0).toFixed(2)}px,${(v.y || 0).toFixed(2)}px,0)`
      if (v.xp !== undefined || v.yp !== undefined)
        t += `translate(${(v.xp || 0).toFixed(3)}%,${(v.yp || 0).toFixed(3)}%)`
      if (v.r) t += `rotate(${v.r.toFixed(3)}deg)`
      if (v.k) t += `skewX(${v.k.toFixed(3)}deg)`
      const sx = (v.s ?? 1) * (v.sx ?? 1),
        sy = (v.s ?? 1) * (v.sy ?? 1)
      if (v.s !== undefined || v.sx !== undefined || v.sy !== undefined) t += `scale(${sx.toFixed(4)},${sy.toFixed(4)})`
      if (t !== t0) el.style.transform = t0 = t
      if (v.o !== undefined) {
        const o = clamp(v.o),
          a = o < 0.004
        if (Math.abs(o - o0) > 0.0015 || (o === 0 && o0) || (o === 1 && o0 !== 1))
          el.style.opacity = String((o0 = +o.toFixed(3)))
        if (a !== hid) {
          hid = a
          el.style.visibility = a ? 'hidden' : ''
        }
      }
    }),
    { el },
  )
}

interface WheelOptions {
  how?: typeof SNAP
  lead?: boolean
  align?: string
  air?: number
}
interface Wheels {
  size(): void
  set(n: number, now?: boolean): number
}
export function wheels(
  box: HTMLElement,
  places: number,
  { how = { f: 5, z: 0.72 }, lead = false, align = '', air = 0 }: WheelOptions = {},
): Wheels {
  const cells = Array.from({ length: places }, () => {
    const c = document.createElement('span'),
      strip = document.createElement('i')
    c.className = 'wheel'
    for (let d = 0; d <= 10; d++) {
      const g = document.createElement('b')
      g.textContent = String(d % 10)
      strip.append(g)
    }
    c.append(strip)
    box.append(c)
    return {
      c,
      strip,
      light: move(c, { o: 0, x: 0 }),
      roll: springs({ p: 0 }, ({ p }) => {
        strip.style.transform = `translateY(${((-(((p % 10) + 10) % 10) / 11) * 100).toFixed(3)}%)`
      }),
      at: 0,
    }
  })
  let was: number | null = null,
    W = 0,
    wide: number[] | null = null
  const me = {
    cells,
    slack: 0,
    size() {
      if (!align) return
      const c = cells[0].c,
        more = parseFloat(getComputedStyle(c).fontSize) * air,
        r = document.createRange()
      W = c.offsetWidth
      const k = c.getBoundingClientRect().width / W || 1
      wide = Array.from(cells[0].strip.children)
        .slice(0, 10)
        .map((b) => {
          r.selectNodeContents(b)
          return r.getBoundingClientRect().width / k + more
        })
      if (was != null) {
        const n = was
        was = null
        me.set(n, true)
      }
    },
    set(n: number, now: boolean | undefined = false) {
      if (n === was) return me.slack || 0
      const text = String(Math.max(0, Math.round(n)))
          .padStart(lead ? places : 1, '0')
          .slice(-places),
        skip = places - text.length,
        how2 = now ? 'set' : 'to'
      was = n
      let run = 0
      const widths = wide
      const spot =
        widths &&
        [...text].map((g) => {
          const a = widths[+g],
            x = run + (a - W) / 2
          run += a
          return x
        })
      me.slack = wide ? places * W - run : 0
      cells.forEach((cell, i) => {
        const g = text[i - skip],
          on = g !== undefined,
          x = spot && on ? spot[i - skip] - i * W + (align === 'right' ? me.slack : 0) : 0
        if (on && cell.light.at('o') < 0.02) cell.light.set({ x })
        cell.light[how2]({ o: on ? 1 : 0, ...(on ? { x } : {}) }, SNAP)
        if (!on) {
          cell.at = 0
          cell.roll[how2]({ p: 0 }, how)
          return
        }
        const d = +g,
          cur = ((cell.at % 10) + 10) % 10
        let by = d - cur
        if (by > 5) by -= 10
        if (by < -5) by += 10
        cell.at += by
        if (now) cell.roll.set({ p: cell.at })
        else cell.roll.to({ p: cell.at }, how)
      })
      return me.slack
    },
  }
  return me
}
