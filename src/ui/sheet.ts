import type { Menu } from './controls.ts'
import type { Motion } from './spring.ts'
import type { Command, Navigation } from './nav.ts'
import type { Pause, School, Selection, Result } from './contracts.ts'
import type { WordSpec } from './forge.ts'
import { move, later, SOFT } from './spring.ts'
import { el } from './dom.ts'

const AWAY = { f: 9, z: 1 }
export type ScreenData = Pause | School | Selection | Partial<Result>
interface Offset {
  x: number
  y: number
  wait: number
}
interface Part extends Offset {
  m: Motion
}
interface SheetOptions {
  label?: string
  scrim?: string
}

export interface Sheet {
  name: string
  box: HTMLElement
  dark: Motion
  parts: Part[]
  list?: Menu
  wait?: number
  for?: string
  who?: string
  glass?: boolean
  words: () => WordSpec[]
  put(e: HTMLElement | SVGSVGElement, options?: Partial<Offset>): Motion
  come(part: Part, after?: number): void
  enter(after?: number): void
  leave(done?: () => void): void
  cut(): void
  on(command: Command, info: Partial<Navigation>): boolean
  size(): void
  fill(data?: ScreenData): void
  came?(): void
  went?(): void
  fit?(): void
  say?(text: string): void
  opponent?(state: string): void
}

export function createSheet(layer: HTMLElement, name: string, { label, scrim = '' }: SheetOptions = {}): Sheet {
  const dark = el('i.scrim' + (scrim && '.' + scrim)),
    box = el('section.screen.' + name, { role: 'region', 'aria-label': label, hidden: true }, dark),
    d = move(dark, { o: 0 })
  layer.append(box)
  let turn = 0
  const s: Sheet = {
    name,
    box,
    dark: d,
    parts: [],
    words: () => [],
    fill() {},
    put(e, o = {}) {
      const m = move(e, { x: o.x ?? -26, y: o.y ?? 0, o: 0 })
      s.parts.push({ m, x: o.x ?? -26, y: o.y ?? 0, wait: o.wait || 0 })
      return m
    },
    come(p, after = 0) {
      p.m.set({ x: p.x, y: p.y })
      p.m.to({ x: 0, y: 0, o: 1 }, SOFT, p.wait + after)
    },
    enter(after = 0) {
      turn++
      box.hidden = false
      d.to({ o: 1 }, { f: 1.8, z: 1 })
      for (const p of s.parts) s.come(p, after)
      s.list?.enter((s.wait || 0.06) + after)
      s.came?.()
    },
    leave(done) {
      const mine = ++turn
      d.to({ o: 0 }, { f: 2.2, z: 1 })
      for (const p of s.parts) p.m.to({ x: p.x * 0.6, y: p.y * 0.6, o: 0 }, AWAY)
      s.list?.leave()
      s.went?.()
      later(0.42, () => {
        if (mine === turn) box.hidden = true
        done?.()
      })
    },
    cut() {
      s.leave()
      turn++
      box.hidden = true
      d.set({ o: 0 })
      for (const p of s.parts) p.m.set({ x: p.x, y: p.y, o: 0 })
    },
    on(cmd, info) {
      return s.list ? s.list.on(cmd, info) : true
    },
    size() {
      s.list?.size()
      s.fit?.()
    },
  }
  return s
}
