// The arenas on the title. The one that stands there is marked, and the mark glides to the next one when that has come. A line under the wanted one says how far it is.
import { springs, SNAP } from './spring.js'
import { el } from './dom.js'

const GLIDE = { f: 4.2, z: .92 }, OK = ['Enter', 'NumpadEnter', 'Space'], px = (n) => n.toFixed(2) + 'px'

export function createArenaTabs({ arenas, pick }) {
  const here = el('i.here', { 'aria-hidden': 'true' }), way = el('i.way', { 'aria-hidden': 'true' })
  const tabs = arenas.map(({ id, name }) => el('button.tab', {
    type: 'button',
    // whoever has used a finger or the mouse goes on with the menu: the next Space belongs to that
    onclick: (e) => { if (e.detail) e.currentTarget.blur(); pick(id) },
    // the title listens for these as well, to start a fight
    onkeydown: (e) => { if (!OK.includes(e.code)) return; e.stopPropagation(); if (e.repeat) e.preventDefault() },
  }, name))
  const box = el('nav.tabs.arenas', { 'data-stage-choice': '', 'aria-label': 'Arena' }, el('span.what', 'Stage'), tabs, here, way)
  const mark = springs({ x: 0, y: 0, w: 0, h: 0 }, ({ x, y, w, h }) => { here.style.transform = `translate3d(${px(x)},${px(y)},0)`; here.style.width = px(w); here.style.height = px(h) })
  const line = springs({ x: 0, y: 0, w: 0, p: 0, o: 0 }, ({ x, y, w, p, o }) => { way.style.transform = `translate3d(${px(x)},${px(y)},0) scaleX(${Math.max(0, w * p).toFixed(3)})`; way.style.opacity = Math.max(0, Math.min(1, o)).toFixed(3) })
  let now = { here: arenas[0].id, wish: null, share: 0 }, placed = false
  const tab = (id) => tabs[arenas.findIndex((a) => a.id === id)], spot = (t) => ({ x: t.offsetLeft, y: t.offsetTop, w: t.offsetWidth, h: t.offsetHeight }), foot = (t) => { const { x, y, w, h } = spot(t); return { x, y: y + h - 2, w } }
  const me = {
    box,
    // here: the one that stands there, wish: the one that is on its way, or null, share: how far it is
    set(next) {
      const was = now; now = { ...now, ...next }
      tabs.forEach((t, i) => { const { id } = arenas[i]; if (id === now.here) t.setAttribute('aria-current', 'true'); else t.removeAttribute('aria-current'); if (id === now.wish) t.setAttribute('aria-busy', 'true'); else t.removeAttribute('aria-busy') })
      if (!placed) return
      if (now.here !== was.here) mark.to(spot(tab(now.here)), GLIDE)
      if (!now.wish) { if (was.wish) { line.to({ p: now.here === was.wish ? 1 : line.at('p') }, SNAP); line.to({ o: 0 }, { f: 2, z: 1 }) } return }
      if (now.wish !== was.wish) { const at = foot(tab(now.wish)); if (line.at('o') < .05) line.set({ ...at, p: 0 }); else { line.to(at, GLIDE); line.to({ p: 0 }, SNAP) } line.to({ o: 1 }, SNAP) }
      // the files come first, and nobody knows how long they take: the line creeps on meanwhile
      line.to({ p: now.share }, now.share > .5 ? { f: 1.1, z: 1 } : { f: .13, z: 1 })
    },
    // where the words are now: when the title comes, and after a change of the window
    size() { if (!tabs[0].offsetWidth) return; placed = true; mark.set(spot(tab(now.here))); if (now.wish) line.set({ ...foot(tab(now.wish)), o: 1 }) },
  }
  me.set({}); return me
}
