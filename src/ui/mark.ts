import { move, springs, SNAP } from './spring.ts'
import { el, element, clamp } from './dom.ts'

const TYPE = [
  'fontFamily',
  'fontSize',
  'fontWeight',
  'fontStretch',
  'letterSpacing',
  'lineHeight',
  'textTransform',
  'padding',
] as const
const FRONT = { f: 7.4, z: 0.94 },
  BACK = { f: 4.4, z: 0.9 }
const MORE = 6

const pen = document.createElement('canvas').getContext('2d')
const middle = (look: CSSStyleDeclaration, high: number) => {
  if (!pen) return high / 2
  pen.font = `${look.fontWeight} ${look.fontSize} ${look.fontFamily}`
  const m = pen.measureText('H'),
    up = Math.round(m.fontBoundingBoxAscent),
    low = Math.round(m.fontBoundingBoxDescent)
  return (high - up - low) / 2 + up - m.actualBoundingBoxAscent / 2
}

interface Marker {
  box: HTMLElement
  readonly at: number
  size(): void
  to(index: number, now?: boolean, part?: number[]): void
  show(on: boolean): void
  nudge(way: number): void
  flash(): void
}
export function marker(host: Element, children: (ChildNode | null)[], { tone = '' }: { tone?: string } = {}): Marker {
  const items = children.map(element),
    hot = el('i.hot'),
    copies = items.map(() => el('span.copy')),
    box = el('div.lay' + (tone && '.' + tone), { 'aria-hidden': 'true', style: `inset:-${MORE}px` }, hot, copies),
    heat = move(hot, { o: 0 })
  let W = 0,
    H = 0,
    spots: ReturnType<typeof spot>[] = [],
    at = -1
  const m = springs({ l: 0, t: 0, r: 0, b: 0, o: 0 }, ({ l, t, r, b, o }) => {
    box.style.clipPath = `inset(${t.toFixed(2)}px ${(W - r).toFixed(2)}px ${(H - b).toFixed(2)}px ${l.toFixed(2)}px round 2px)`
    box.style.opacity = clamp(o).toFixed(3)
  })
  host.append(box)
  const spot = (e: HTMLElement) => {
    let x = 0
    for (let q: Element | null = e; q instanceof HTMLElement && q !== host; q = q.offsetParent) x += q.offsetLeft
    const box_ = e.getBoundingClientRect(),
      y = box_.top - host.getBoundingClientRect().top
    const look = getComputedStyle(e),
      type = parseFloat(look.fontSize),
      em = parseFloat(getComputedStyle(host).fontSize),
      w = e.offsetWidth,
      side = Math.round(type * 0.3 + em * 0.23),
      c = y + middle(look, box_.height),
      want = Math.round(type + em * 0.5),
      high = [want, want + 1].sort(
        (a, b) => Math.abs(Math.round(c - a / 2) + a / 2 - c) - Math.abs(Math.round(c - b / 2) + b / 2 - c),
      )[0],
      t = Math.round(c - high / 2)
    return { x, y, look, l: x - side + MORE, r: x + w + side + MORE, t: t + MORE, b: t + high + MORE }
  }
  const me = {
    box,
    get at() {
      return at
    },
    size() {
      W = host.clientWidth + 2 * MORE
      H = host.clientHeight + 2 * MORE
      spots = items.map(spot)
      copies.forEach((c, i) => {
        const p = spots[i]
        c.textContent = items[i].textContent
        for (const k of TYPE) c.style[k] = p.look[k]
        c.style.transform = `translate3d(${p.x + MORE}px,${p.y + MORE}px,0)`
      })
      if (at >= 0) me.to(at, true)
    },
    to(i: number, now: boolean | undefined = false, part = [0, 1]) {
      const p = spots[i]
      if (!p) return
      const old = at
      at = i
      const w = p.r - p.l,
        goal = { l: p.l + w * part[0], r: p.l + w * part[1], t: p.t, b: p.b }
      if (now || old < 0) {
        m.set(goal)
        if (!now) m.to({ o: 1 }, SNAP)
        return
      }
      for (const [a, b] of [
        ['l', 'r'],
        ['t', 'b'],
      ] as const) {
        const on = goal[a] + goal[b] >= m.goal(a) + m.goal(b)
        m.to({ [a]: goal[a] }, on ? BACK : FRONT)
        m.to({ [b]: goal[b] }, on ? FRONT : BACK)
      }
      m.to({ o: 1 }, SNAP)
    },
    show(on: boolean) {
      m.to({ o: on ? 1 : 0 }, SNAP)
    },
    nudge(way: number) {
      m.kick({ l: 260 * way, r: 260 * way }, { f: 7, z: 0.5 })
    },
    flash() {
      heat.set({ o: 1 }).to({ o: 0 }, { f: 1.5, z: 1 })
    },
  }
  return me
}
