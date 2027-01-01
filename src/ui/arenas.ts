import { springs, SNAP } from './spring.ts'
import type { ArenaState } from './contracts.ts'
import type { ARENAS } from '../stage/choice.ts'
import { el, clamp } from './dom.ts'

const GLIDE = { f: 4.2, z: 0.92 },
  OK = ['Enter', 'NumpadEnter', 'Space'],
  px = (n: number) => n.toFixed(2) + 'px'

interface ArenaTabs {
  box: HTMLElement
  set(state: Partial<ArenaState>): void
  size(): void
}

export function createArenaTabs({ arenas, pick }: { arenas: typeof ARENAS; pick: (id: string) => void }): ArenaTabs {
  const here = el('i.here', { 'aria-hidden': 'true' }),
    way = el('i.way', { 'aria-hidden': 'true' })
  const tabs = arenas.map(({ id, name }) =>
    el(
      'button.tab',
      {
        type: 'button',
        onclick: (e) => {
          if (e.detail && e.currentTarget instanceof HTMLElement) e.currentTarget.blur()
          pick(id)
        },
        onkeydown: (e) => {
          if (!OK.includes(e.code)) return
          e.stopPropagation()
          if (e.repeat) e.preventDefault()
        },
      },
      name,
    ),
  )
  const box = el(
    'nav.tabs.arenas',
    { 'data-stage-choice': '', 'aria-label': 'Arena' },
    el('span.what', 'Stage'),
    tabs,
    here,
    way,
  )
  const mark = springs({ x: 0, y: 0, w: 0, h: 0 }, ({ x, y, w, h }) => {
    here.style.transform = `translate3d(${px(x)},${px(y)},0)`
    here.style.width = px(w)
    here.style.height = px(h)
  })
  const line = springs({ x: 0, y: 0, w: 0, p: 0, o: 0 }, ({ x, y, w, p, o }) => {
    way.style.transform = `translate3d(${px(x)},${px(y)},0) scaleX(${Math.max(0, w * p).toFixed(3)})`
    way.style.opacity = clamp(o).toFixed(3)
  })
  let now: ArenaState = { here: arenas[0].id, wish: null, share: 0 },
    placed = false
  const tab = (id: string) => tabs[arenas.findIndex((a) => a.id === id)],
    spot = (t: HTMLElement) => ({ x: t.offsetLeft, y: t.offsetTop, w: t.offsetWidth, h: t.offsetHeight }),
    foot = (t: HTMLElement) => {
      const { x, y, w, h } = spot(t)
      return { x, y: y + h - 2, w }
    }
  const me = {
    box,
    set(next: Partial<ArenaState>) {
      const was = now
      now = { ...now, ...next }
      tabs.forEach((t, i) => {
        const { id } = arenas[i]
        if (id === now.here) t.setAttribute('aria-current', 'true')
        else t.removeAttribute('aria-current')
        if (id === now.wish) t.setAttribute('aria-busy', 'true')
        else t.removeAttribute('aria-busy')
      })
      if (!placed) return
      if (now.here !== was.here) mark.to(spot(tab(now.here)), GLIDE)
      if (!now.wish) {
        if (was.wish) {
          line.to({ p: now.here === was.wish ? 1 : line.at('p') }, SNAP)
          line.to({ o: 0 }, { f: 2, z: 1 })
        }
        return
      }
      if (now.wish !== was.wish) {
        const at = foot(tab(now.wish))
        if (line.at('o') < 0.05) line.set({ ...at, p: 0 })
        else {
          line.to(at, GLIDE)
          line.to({ p: 0 }, SNAP)
        }
        line.to({ o: 1 }, SNAP)
      }
      line.to({ p: now.share }, now.share > 0.5 ? { f: 1.1, z: 1 } : { f: 0.13, z: 1 })
    },
    size() {
      if (!tabs[0].offsetWidth) return
      placed = true
      mark.set(spot(tab(now.here)))
      if (now.wish) line.set({ ...foot(tab(now.wish)), o: 1 })
    },
  }
  me.set({})
  return me
}
