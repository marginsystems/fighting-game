import type { Foundry, WordStyle, Slot, Start, Text, WordSpec } from './forge.ts'
import { later } from './spring.ts'

interface Options extends WordStyle {
  align?: 'left' | 'mid' | 'right'
  px?: 'high'
}

type Show = (slot: Slot) => void
export function unseen<T>(box: HTMLElement, look: () => T): T {
  const was = box.hidden
  box.hidden = false
  box.style.visibility = 'hidden'
  try {
    return look()
  } finally {
    box.style.visibility = ''
    box.hidden = was
  }
}

interface Casting {
  readonly slot: Slot | null
  text: Text
  spec(text?: Text): WordSpec
  show(start?: Start, then?: Show): Slot | null
  size(): void
  hide(options?: { f?: number; x?: number }): void
}

export function casting(
  foundry: Foundry | null,
  place: HTMLElement,
  text: Text,
  { align = 'mid', px, ...o }: Options,
  start?: Start,
  set?: Show,
): Casting {
  let slot: Slot | null = null,
    was: ReturnType<typeof box> | null = null
  const box = () => {
    const u = place.closest('.ui'),
      w = place.offsetWidth,
      h = place.offsetHeight
    let x = 0,
      y = 0
    for (let e: Element | null = place; e instanceof HTMLElement && e !== u; e = e.offsetParent) {
      x += e.offsetLeft
      y += e.offsetTop
    }
    if (!u) throw new Error('Missing UI parent')
    x -= u.clientWidth / 2
    return { l: x, r: x + w, y: u.clientHeight / 2 - y - h / 2, w, h }
  }
  type Bounds = ReturnType<typeof box>
  const stand = (p: Bounds) => {
    if (!slot || !foundry) return
    const ratio = foundry.forge.ratio
    const [half, up] = slot.word.inner.map((n: number) => n / ratio)
    slot.x = align === 'left' ? p.l + half : align === 'right' ? p.r - half : (p.l + p.r) / 2
    slot.y = block(me.text) ? p.y - p.h / 2 + up : px === 'high' ? p.y : p.y + p.h / 2 - up
  }
  const block = (text: Text) =>
    Array.isArray(text) && text.length < 3 && getComputedStyle(place).getPropertyValue('--block').trim() === '1'
  const form = (p: Bounds, text: Text): WordSpec => ({
    dark: 0.35,
    ...o,
    wide: p.w,
    ...(block(text)
      ? { text, px: p.w, lead: 0.06 }
      : { text: Array.isArray(text) ? text.join(' ') : text, px: px === 'high' ? p.h / 0.8 : p.w, lead: undefined }),
  })
  const me: Casting = {
    get slot() {
      return slot
    },
    text,
    spec: (text: Text = me.text) => form(box(), text),
    show(from = start, then = set) {
      if (slot || !foundry) return slot
      const p = (was = box())
      slot = foundry.put(form(p, me.text), from)
      stand(p)
      then?.(slot)
      return slot
    },
    size() {
      if (!slot) return
      const p = box()
      if (!was || Math.abs(p.w - was.w) + Math.abs(p.h - was.h) > 1) {
        was = p
        slot.recast(form(p, me.text))
      }
      stand(p)
    },
    hide({ f = 3, x = 0 }: { f?: number; x?: number } = {}) {
      const s = slot
      if (!s) return
      slot = null
      s.v.to({ fade: 0 }, { f, z: 1 })
      if (x) s.v.to({ x }, { f: 2, z: 1 })
      else s.v.to({ slide: 26, open: 4 }, { f: 2.4, z: 1 })
      later(0.6, s.free)
    },
  }
  return me
}
