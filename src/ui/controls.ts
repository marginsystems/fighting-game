import type { Command, Nav, Navigation } from './nav.ts'
import type { Motion, Springs } from './spring.ts'
import { move, springs, wheels, later, SNAP, SOFT } from './spring.ts'
import { el, clamp, element } from './dom.ts'
import { keyName } from './glyphs.ts'
import { marker } from './mark.ts'

export interface Words {
  box: HTMLElement
  readonly text: string
  readonly now: HTMLElement
  set: (text: string) => void
}

type Fragment = (Node | string)[] | Node | string
interface Turning {
  box: HTMLElement
  set(name: string, make: () => Fragment): void
}

export function words(className: string, first = ''): Words {
  const a = el('span.w', first),
    b = el('span.w'),
    box = el('span.words.' + className, a, b),
    m = [move(a, { y: 0, o: 1 }), move(b, { y: 8, o: 0 })]
  let on = 0,
    was = first
  return {
    box,
    get text() {
      return was
    },
    get now() {
      return on ? b : a
    },
    set(text: string) {
      if (text === was) return
      was = text
      m[on].to({ y: -8, o: 0 }, SNAP)
      on = 1 - on
      ;(on ? b : a).textContent = text
      m[on].set({ y: 9 }).to({ y: 0, o: 1 }, SNAP)
    },
  }
}

export function turning(className: string): Turning {
  const box = el('span.turning.' + className)
  let now: { name: string; e: HTMLElement; m: Motion } | null = null
  return {
    box,
    set(name: string, make: () => Fragment) {
      if (now?.name === name) return
      const old = now,
        e = el('span.turn', make()),
        m = move(e, old ? { y: 9, o: 0 } : { y: 0, o: 1 })
      now = { name, e, m }
      box.append(e)
      if (!old) return
      old.e.classList.add('gone')
      old.e.setAttribute('aria-hidden', 'true')
      old.m.to({ y: -8, o: 0 }, SNAP, 0, () => old.e.remove())
      m.to({ y: 0, o: 1 }, SNAP)
    },
  }
}

let mouse = ''
const spot = (e: PointerEvent) => e.screenX + ',' + e.screenY
addEventListener(
  'pointermove',
  (e) => {
    mouse = spot(e)
  },
  { passive: true },
)

type Value = string | boolean | number | string[]
interface ItemBase {
  text: string
  name?: string
  fold?: boolean
}
interface Link extends ItemBase {
  kind?: 'act'
  note?: string
  role?: string
  go(): void
  why?: string
}
interface Toggle extends ItemBase {
  kind: 'switch'
  value: boolean
  change(value: boolean): void
}
interface Range extends ItemBase {
  kind: 'slide'
  value: number
  change(value: number): void
}
interface Choice extends ItemBase {
  kind: 'pick'
  value: string
  options: [value: string, label: string | HTMLElement][]
  change(value: string): void
}
interface Binding extends ItemBase {
  kind: 'keys'
  values: string[]
  change(index: number, code: string): void
}
interface Head extends ItemBase {
  kind: 'head'
  cells?: string[]
}

export type Item = Link | Toggle | Range | Choice | Binding | Head
export type Items = (Item | false | null | undefined | '')[]

interface ListOptions {
  label: string
  items: Items
  nav: Nav
  onBack?: () => void
  role?: string
  focus?: number
  dx?: number
  moved?: () => void
}

interface Control {
  box: HTMLElement
  dead?: boolean
  size?(): void
  light?(on: boolean): void
  target?(): HTMLElement
  say?(note: string): void
  set?(value: Value): void
  ok?(): void
  left?(): void
  right?(): void
}

interface Row extends Control {
  name?: string
  fold: boolean
  shut: boolean
  m: Motion
  dim?: Motion
  high?: Springs
}

const kinds = {
  act(o: Link) {
    const box = el(
      'div.row.act' + (o.fold ? '.fold_' : ''),
      { role: o.role || 'menuitem', tabindex: '-1' },
      el('span.label', o.text),
      o.note && el('span.note', o.note),
    )
    return { box, ok: () => o.go?.() }
  },
  switch(o: Toggle) {
    const knob = el('i.knob'),
      hot = el('i.hot'),
      note = words('note'),
      say = words('state', o.value ? 'On' : 'Off'),
      box = el(
        'div.row',
        { role: 'switch', tabindex: '-1', 'aria-checked': String(!!o.value), 'aria-label': o.text },
        el('span.label', o.text),
        el('span.rt', note.box, say.box, el('span.flick', el('span.rail', hot), knob)),
      ),
      m = move(knob, { x: 0 }),
      h = move(hot, { o: 0 })
    let v = !!o.value
    const put = (now?: boolean) => {
      const x = v ? 1 : 0
      if (now) {
        m.set({ x: x * me.far })
        h.set({ o: x })
      } else {
        m.to({ x: x * me.far }, SNAP)
        h.to({ o: x }, SOFT)
      }
      say.set(v ? 'On' : 'Off')
      box.setAttribute('aria-checked', String(v))
    }
    const turn = (to = !v) => {
        if (to === v) return
        v = to
        put()
        o.change?.(v)
      },
      me = {
        box,
        far: 14,
        say: note.set,
        ok: () => turn(),
        left: () => turn(false),
        right: () => turn(true),
        set(to: Value) {
          v = !!to
          put()
        },
        size() {
          me.far = element(knob.parentNode).clientWidth - knob.offsetWidth - 4
          put(true)
        },
      }
    put(true)
    return me
  },
  slide(o: Range) {
    const fill = el('i.sfill'),
      grip = el('i.grip'),
      rail = el('span.track', el('span.rail', fill), grip),
      num = el('span.value'),
      box = el(
        'div.row',
        { role: 'slider', tabindex: '-1', 'aria-label': o.text, 'aria-valuemin': '0', 'aria-valuemax': '100' },
        el('span.label', o.text),
        el('span.rt', num, rail),
      ),
      n = wheels(num, 3, { how: { f: 6, z: 1 }, align: 'right' }),
      f = move(fill, { xp: -100 }),
      g = move(grip, { x: 0 })
    let v = clamp(o.value ?? 1),
      wide = 120
    const put = (now?: boolean) => {
      const a = { xp: (v - 1) * 100 },
        b = { x: v * wide }
      if (now) {
        f.set(a)
        g.set(b)
      } else {
        f.to(a, SNAP)
        g.to(b, SNAP)
      }
      n.set(Math.round(v * 100), now)
      box.setAttribute('aria-valuenow', String(Math.round(v * 100)))
    }
    const turn = (to: number) => {
        to = Math.round(clamp(to) * 100) / 100
        if (to === v) return
        v = to
        put()
        o.change?.(v)
      },
      at = (e: PointerEvent) => {
        const r = rail.getBoundingClientRect()
        turn((e.clientX - r.left) / r.width)
      }
    rail.addEventListener('pointerdown', (e) => {
      rail.setPointerCapture(e.pointerId)
      at(e)
      e.stopPropagation()
    })
    rail.addEventListener('pointermove', (e) => {
      if (rail.hasPointerCapture(e.pointerId)) at(e)
    })
    rail.addEventListener('click', (e) => e.stopPropagation())
    put(true)
    return {
      box,
      left: () => turn(v - 0.05),
      right: () => turn(v + 0.05),
      set(to: Value) {
        if (typeof to !== 'number') return
        v = clamp(to)
        put()
      },
      size() {
        wide = rail.clientWidth
        n.size()
        put(true)
      },
    }
  },
  pick(o: Choice) {
    const plate = el('i.plate'),
      note = words('note'),
      opts = o.options.map(([value, label]) =>
        el('span.opt', { role: 'radio', 'aria-checked': 'false', tabindex: '-1' }, label ?? value),
      ),
      lights = opts.map((q) => move(q, { o: 0.58 })),
      set = el('span.opts', { role: 'radiogroup', 'aria-label': o.text }, plate, opts),
      box = el('div.row' + (opts.length > 4 ? '.broad' : ''), el('span.label', o.text), el('span.rt', note.box, set)),
      p = springs({ x: 0, y: 0, w: 1 }, ({ x, y, w }) => {
        plate.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) scaleX(${(w / 100).toFixed(4)})`
      })
    let i = Math.max(
      0,
      o.options.findIndex(([v]) => v === o.value),
    )
    const put = (now?: boolean) => {
      const e = opts[i]
      opts.forEach((q, k) => {
        q.setAttribute('aria-checked', String(k === i))
        lights[k][now ? 'set' : 'to']({ o: k === i ? 1 : 0.58 })
      })
      p[now ? 'set' : 'to']({ x: e.offsetLeft, y: e.offsetTop, w: e.offsetWidth }, SNAP)
    }
    const turn = (to: number) => {
      to = clamp(to, 0, opts.length - 1)
      if (to === i) return
      i = to
      put()
      if (document.activeElement?.closest?.('.opts') === set) opts[i].focus({ preventScroll: true })
      o.change?.(o.options[i][0])
    }
    opts.forEach((e, k: number) =>
      e.addEventListener('click', (ev) => {
        ev.stopPropagation()
        turn(k)
      }),
    )
    return {
      box,
      say: note.set,
      target: () => opts[i],
      ok: () => turn((i + 1) % opts.length),
      left: () => turn(i - 1),
      right: () => turn(i + 1),
      set(v: Value) {
        const k = o.options.findIndex(([q]) => q === v)
        if (k >= 0) {
          i = k
          put()
        }
      },
      size() {
        put(true)
      },
    }
  },
  keys(o: Binding, nav: Nav) {
    const caps = o.values.map((v) => words('cap', keyName(v))),
      cells = caps.map((c, i) =>
        el(
          'span.spot_',
          { role: 'button', tabindex: '-1', 'aria-label': `${o.text}, player ${i + 1}: ${keyName(o.values[i])}` },
          c.box,
        ),
      ),
      box = el('div.row', el('span.label', o.text), el('span.rt', cells)),
      light = cells.map((c: SVGSVGElement | HTMLSpanElement) => move(c, { o: 0.8 }))
    let i = 0,
      busy = false
    const put = () => light.forEach((l, k: number) => l.to({ o: k === i && me.on ? 1 : 0.8 })),
      face = (k: number) => {
        caps[k].set(keyName(o.values[k]))
        cells[k].setAttribute('aria-label', `${o.text}, player ${k + 1}: ${keyName(o.values[k])}`)
      }
    const turn = (k: number) => {
      k = clamp(k, 0, cells.length - 1)
      if (k === i || busy) return
      i = k
      put()
      cells[i].focus({ preventScroll: true })
    }
    const ask = () => {
      if (busy) return
      busy = true
      const k = i
      caps[k].set('Press a key')
      nav.next((code) => {
        busy = false
        if (code) {
          o.values[k] = code
          o.change?.(k, code)
        }
        face(k)
      })
    }
    cells.forEach((c, k) =>
      c.addEventListener('click', (e) => {
        e.stopPropagation()
        if (busy) return
        box.dispatchEvent(new Event('focusin'))
        i = k
        put()
        c.focus({ preventScroll: true })
        ask()
      }),
    )
    const me = {
      box,
      on: false,
      target: () => cells[i],
      ok: ask,
      left: () => turn(i - 1),
      right: () => turn(i + 1),
      light(on: boolean) {
        me.on = on
        put()
      },
      set(v: Value) {
        if (!Array.isArray(v)) return
        o.values = [...v]
        if (!busy) o.values.forEach((_, k: number) => face(k))
      },
    }
    return me
  },
  head(o: Head) {
    return {
      box: el(
        'h3.head',
        el('span', o.text),
        o.cells &&
          el(
            'span.rt',
            o.cells.map((c) => el('span.spot_', c)),
          ),
      ),
      dead: true,
    }
  },
}

function control(item: Item, nav: Nav): Control {
  switch (item.kind) {
    case 'switch':
      return kinds.switch(item)
    case 'slide':
      return kinds.slide(item)
    case 'pick':
      return kinds.pick(item)
    case 'head':
      return kinds.head(item)
    case 'keys':
      return kinds.keys(item, nav)
    default:
      return kinds.act(item)
  }
}

export interface Menu {
  box: HTMLElement
  rows: Row[]
  side: number
  readonly at: number
  pick(index: number, by?: string): void
  on(command: Command, info?: Partial<Navigation>): boolean
  size(): void
  enter(wait?: number): void
  leave(): void
  unfold(name: string, on: boolean): void
  value(name: string, value: Value): void
}

export function list({ label, items, onBack, nav, role = 'group', focus = 0, dx = -22, moved }: ListOptions): Menu {
  const rows: Row[] = []
  for (const item of items) {
    if (!item) continue
    const row = control(item, nav)
    rows.push({ ...row, name: item.name, fold: !!item.fold, shut: !!item.fold, m: move(row.box, { x: dx, o: 0 }) })
  }
  const box = el(
      'div.list',
      { role, 'aria-label': label },
      rows.map((r) => r.box),
    ),
    go = rows.filter((r) => !r.dead)
  let at = Math.min(focus, go.length - 1),
    open = false,
    turn = 0
  rows.forEach((r) => {
    if (r.dead) return
    const q = r.box.querySelector<HTMLElement>('.rt')
    if (q) r.dim = move(q, { o: 0.84 })
  })
  for (const r of rows)
    if (r.fold) {
      Object.assign(r.box.style, { height: 0, visibility: 'hidden' })
      r.high = springs({ h: 0 }, ({ h }) => {
        if (h < 0) h = 0
        const full = !r.shut && r.high && r.high.goal('h') > 0 && Math.abs(h - r.high.goal('h')) < 0.3
        r.box.style.height = full ? '' : h.toFixed(2) + 'px'
        r.box.style.visibility = r.shut && h < 0.5 ? 'hidden' : ''
        if (open) plate.size()
        moved?.()
      })
    }
  const plate = marker(
      box,
      go.map((r) => r.box.querySelector('.label')),
    ),
    scroll = springs({ y: 0 }, ({ y }) => {
      if (box.parentElement?.classList.contains('scroll') && open) box.parentElement.scrollTop = y
    })
  const pick = (i: number, by = 'nav') => {
    const old = go[at]
    at = i
    const r = go[at]
    if (!r) return
    if (old && old !== r) {
      old.dim?.to({ o: 0.84 })
      old.light?.(false)
    }
    r.dim?.to({ o: 1 })
    r.light?.(true)
    plate.to(i, by === 'now')
    for (const q of go) (q.target?.() || q.box).tabIndex = q === r ? 0 : -1
    const t = r.target?.() || r.box
    if (by !== 'focus' && document.activeElement !== t) t.focus({ preventScroll: true })
    const s = box.parentElement
    if ((by === 'nav' || by === 'now') && s?.classList.contains('more')) {
      const y = r.box.offsetTop,
        h = r.box.offsetHeight,
        top = s.scrollTop,
        room = s.clientHeight,
        pad = Math.min(40, room * 0.2),
        want = y - pad < top ? y - pad : y + h + pad > top + room ? y + h + pad - room : top
      if (Math.abs(want - top) > 1) {
        scroll.set({ y: top })
        scroll.to({ y: clamp(want, 0, s.scrollHeight - room) }, SOFT)
      }
    }
  }
  const press = (r: Row) => {
    plate.flash()
    r?.ok?.()
  }
  go.forEach((r, i: number) => {
    r.box.addEventListener('pointermove', (e: PointerEvent) => {
      if (e.pointerType !== 'touch' && at !== i && open && mouse && mouse !== spot(e)) pick(i, 'mouse')
    })
    r.box.addEventListener('focusin', () => {
      if (at !== i && open) pick(i, 'focus')
    })
    r.box.addEventListener('click', () => {
      if (!open) return
      if (at !== i) pick(i, 'mouse')
      press(r)
    })
  })
  const me = {
    nav,
    side: 1,
    box,
    rows,
    plate,
    get at() {
      return at
    },
    pick,
    on(cmd: Command, { repeat }: Partial<Navigation> = {}) {
      const r = go[at]
      if (cmd === 'up' || cmd === 'down') {
        const by = cmd === 'up' ? -1 : 1
        let n = at + by
        while (go[n]?.shut) n += by
        if (n < 0 || n >= go.length) {
          if (repeat) return true
          pick((n + go.length) % go.length)
        } else pick(n)
        return true
      }
      if (cmd === 'back') {
        onBack?.()
        return true
      }
      if (cmd === 'ok') {
        press(r)
        return true
      }
      r?.[cmd]?.()
      return true
    },
    size() {
      for (const r of rows) r.size?.()
      plate.size()
    },
    enter(wait = 0) {
      const mine = ++turn
      open = true
      me.size()
      rows.forEach((r, i: number) => {
        r.m.set({ x: dx * me.side })
        r.m.to({ x: 0, o: r.shut ? 0 : 1 }, SOFT, wait + Math.min(i, 14) * 0.022)
      })
      plate.show(false)
      later(wait + 0.1, () => {
        if (mine === turn && open) {
          pick(at, 'now')
          plate.show(true)
        }
      })
    },
    leave() {
      turn++
      open = false
      plate.show(false)
      rows.forEach((r, i: number) => r.m.to({ x: dx * 0.6 * me.side, o: 0 }, { f: 9, z: 1 }, Math.min(i, 8) * 0.005))
    },
    unfold(name: string, on: boolean) {
      const r = rows.find((q) => q.name === name)
      if (!r?.high || r.shut === !on) return
      const { style } = r.box
      r.shut = !on
      if (!open) {
        r.high.set({ h: on ? 99 : 0 })
        return
      }
      if (on) {
        style.height = ''
        const h = r.box.offsetHeight
        r.high.set({ h: 0 })
        r.high.to({ h }, SOFT)
      } else r.high.set({ h: r.box.offsetHeight }).to({ h: 0 }, SOFT)
      r.m.to({ x: 0, o: on ? 1 : 0 }, SOFT)
    },
    value(name: string, v: Value) {
      rows.find((r) => r.name === name)?.set?.(v)
    },
  }
  return me
}
