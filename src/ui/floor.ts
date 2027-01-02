import type { Act, FloorDisplay, FloorTag, Labels } from './contracts.ts'
import type { Device } from '../game/keys.ts'
import type { Motion } from './spring.ts'
import { move, SNAP, SOFT, HIT } from './spring.ts'
import { el, clamp } from './dom.ts'
import { words } from './controls.ts'

const LIFT = 1.05,
  FREE: Record<string, number> = { wide: 0.05, tall: 0.07, low: 0.125, mini: 0.19 }

const MOVE: Record<Device, string> = {
  touch: 'Move with the stick',
  pad: 'Left stick to move',
  keys: 'WASD or arrows to move',
}
const TIP: Record<string, (labels: Labels, device: Device) => string> = {
  walk: (L, device: string) =>
    device === 'touch'
      ? 'Move with the stick · Tap ↑ to jump'
      : `${device === 'pad' ? 'Left stick' : 'WASD or arrows'} to move · ${L.T} to jump`,
  play: (L) => `Hit with ${L.A} ${L.B} ${L.C}, dance with ${L.S}`,
}

interface FloorOptions {
  root: HTMLElement
  act: Act
  labels: (device: Device) => Labels
  free?: (left: number, top: number, right: number, bottom: number) => boolean
}

interface FloorSigns {
  box: HTMLElement
  set(display: FloorDisplay | null, device: Device, w: number, h: number): void
  clear(): void
}

export function createFloorSigns({ root, act, labels, free = () => true }: FloorOptions): FloorSigns {
  type Tag = ReturnType<typeof tag>
  const tags = new Map<string, Tag>(),
    layer = el('div.heads'),
    head = words('head_', 'Open world'),
    line = el('div.meet-line', { role: 'status' }),
    meet = el('div.meet', head.box, line),
    box = el('div.floor', layer, meet),
    shown = move(box, { o: 0 })
  root.append(box)
  let on = false,
    key = '',
    now: { e: HTMLElement; m: Motion } | null = null,
    last = 0

  function tag(g: FloorTag) {
    const hot = el('b.hot', { 'aria-hidden': 'true' }, g.name),
      inner = el('span.peer_', g.name, hot, g.cpu && el('small', 'Computer')),
      e = el(
        'div.peer',
        {
          role: 'button',
          tabindex: '-1',
          'aria-label': g.cpu ? `Fight ${g.name}, computer` : `Challenge ${g.name}`,
          onclick: (ev) => {
            ev.stopPropagation()
            if (on) act('meet', { id: g.id })
          },
        },
        inner,
      )
    layer.append(e)
    let was: number[] | null = null,
      ox = 0,
      oy = 0
    const go = (x: number, y: number, far: number, calm: number) => {
      if (was && Math.hypot(x - was[0], y - was[1]) > far) {
        ox += was[0] - x
        oy += was[1] - y
      }
      was = [x, y]
      ox *= calm
      oy *= calm
      e.style.transform = `translate3d(${(x + ox).toFixed(1)}px,${(y + oy).toFixed(1)}px,0)`
    }
    return {
      e,
      go,
      dead: false,
      was: false,
      look: '',
      hot: move(hot, { o: 0 }),
      m: move(inner, { y: 10, o: 0, s: 0.9 }),
      w: inner.offsetWidth + 14,
      h: inner.offsetHeight,
    }
  }
  const leave = (id: string, t: Tag) => {
    tags.delete(id)
    t.e.style.pointerEvents = 'none'
    t.m.to({ y: -14, o: 0, s: 0.9 }, SOFT, 0, () => t.e.remove())
  }
  function names(list: FloorTag[], w: number, h: number) {
    const shape = root.dataset.shape || 'wide',
      top = h * FREE[shape],
      time = performance.now(),
      calm = Math.exp(-(time - last) / 110)
    last = time
    const here = new Set(list.map((g) => g.id)),
      put: { x: number; y: number; half: number }[] = []
    for (const [id, t] of [...tags]) if (!here.has(id)) leave(id, t)
    for (const g of [...list].sort((a, b) => Number(b.hot) - Number(a.hot) || Number(b.near) - Number(a.near))) {
      if (!g.at) continue
      let t = tags.get(g.id)
      if (!t) tags.set(g.id, (t = tag(g)))
      const half = t.w / 2,
        x = clamp(g.at[0] * w, half + 8, w - half - 8),
        y = clamp((1 - g.at[1]) * h, top + t.h, h * 0.8),
        out = g.at[0] < 0 || g.at[0] > 1
      let up = 0
      while (
        up < 5 &&
        put.some((p) => Math.abs(p.x - x) < p.half + half && Math.abs(p.y - (y - up * LIFT * t.h)) < t.h * 0.98)
      )
        up++
      const full = y - (up + 1) * LIFT * t.h < top - t.h * 0.1 || (shape === 'mini' && !g.near && !g.hot && !g.cpu),
        foot = y - up * LIFT * t.h,
        dead = full || !free(x - half, foot - t.h, x + half, foot)
      if (dead !== t.dead) t.e.toggleAttribute('data-dead', (t.dead = dead))
      if (!full) {
        put.push({ x, y: y - up * LIFT * t.h, half })
        t.go(x, y, h * 0.06, calm)
      }
      const look = `${up} ${g.near} ${g.away} ${g.hot} ${out} ${full}`
      if (look === t.look) continue
      if (g.hot && !t.was) t.m.kick({ s: 2.2 }, HIT)
      t.was = g.hot
      t.look = look
      t.m.to(
        { y: -up * LIFT * t.h, s: g.near ? 1.08 : 1, o: full ? 0 : g.hot || g.near ? 1 : g.away || out ? 0.42 : 0.74 },
        SNAP,
      )
      t.hot.to({ o: g.hot ? 1 : 0 }, SNAP)
    }
  }

  const cap = (text: string) => text && el('span.key', text),
    button = (name: string, go: () => void, sign: string | HTMLElement, text: string) =>
      el(
        'button.' + name,
        {
          type: 'button',
          tabindex: '-1',
          onclick: (e) => {
            e.stopPropagation()
            if (e.currentTarget instanceof HTMLElement) e.currentTarget.blur()
            go()
          },
        },
        sign,
        el('span', text),
      )
  function fill({ what, action, name, id, text, room }: FloorDisplay, device: Device) {
    const yes = cap(device === 'touch' ? '' : device === 'pad' ? 'View' : 'Space'),
      no = cap(device === 'keys' ? 'Back' : ''),
      go = (word: string) => button('meet-go', () => act('meet', { id }), yes, word),
      back = (word: string) => button('meet-no', () => act('refuse'), no, word)
    if (what === 'asked') return [el('b', name), el('span.does', 'wants to fight'), go('Fight'), back('Not now')]
    if (what === 'wait') return [el('span.does', 'Waiting for'), el('b', name), back('Take back')]
    if (what === 'near' && !action) return [go(`Fight ${name}`)]
    if (action === 'join') return [button('meet-go hot', () => act('find'), yes, 'Opponent waiting: join')]
    if (action === 'find') return [button('meet-go', () => act('find'), yes, 'Find opponent')]
    if (action)
      return [
        button('meet-go', () => act('spar'), yes, name ? `Fight ${name}` : 'Fight the computer'),
        button('meet-no', () => act('find'), no, room ? 'Close room' : 'Cancel search'),
      ]
    return [el('span', what === 'off' ? text : 'Nobody else is here yet.')]
  }
  function say(d: FloorDisplay, device: Device) {
    const next = [d.what, d.action, d.id, d.name, d.text, d.room, device].join()
    if (next === key) return
    key = next
    if (now) {
      const { e, m } = now
      e.inert = true
      e.style.pointerEvents = 'none'
      m.to({ y: -12, o: 0 }, SNAP, 0, () => e.remove())
    }
    const e = el('div.meet-say', fill(d, device))
    e.dataset.what = d.what
    line.append(e)
    now = { e, m: move(e, { y: 14, o: 0 }) }
    now.m.to({ y: 0, o: 1 }, SNAP)
    if (d.what === 'asked') now.m.kick({ y: -160 }, HIT)
  }

  return {
    box,
    set(d: FloorDisplay | null, device: Device, w: number, h: number) {
      if (!!d !== on) {
        on = !!d
        box.toggleAttribute('data-on', on)
        root.toggleAttribute('data-floor', on)
        shown.to({ o: on ? 1 : 0 }, on ? SOFT : SNAP)
      }
      if (!d) return
      const goal = d.goal && d.goal + (d.tip === 'walk' ? ' · ' + MOVE[device] : '')
      head.set(
        d.action === 'search'
          ? d.room
            ? 'The room stays open while you fight'
            : d.long
              ? 'Nobody yet. Invite a friend from the pause menu'
              : 'The search goes on while you fight'
          : d.action === 'join'
            ? 'Somebody is looking for a fight'
            : goal || TIP[d.tip]?.(labels(device), device) || d.head,
      )
      say(d, device)
      names(d.tags, w, h)
    },
    clear() {
      for (const [id, t] of [...tags]) leave(id, t)
    },
  }
}
