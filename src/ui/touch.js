// Thumbs: a stick under the left thumb, five buttons for the right one, several fingers at once. read() gives the same bits as the keys.
import { move, SNAP, SOFT } from './spring.js'
import { el, clamp } from './dom.js'
import { icon, arrow, FLAME } from './glyphs.js'
import { IN } from '../sim/match.js'

const PLACES = [['A', 'Light', 2.45, .28], ['B', 'Medium', 1.28, .60], ['C', 'Heavy', .16, 1.03], ['S', 'Special', 1.97, 1.51], ['T', 'Fire', .82, 1.94]]        // right and bottom of the corner, in button sizes
// Upright, the blows sit in two rows clear of the stick. Between Light and Medium still throws.
const UPRIGHT = [[2.36, .32], [1.2, .32], [.04, .32], [1.78, 1.41], [.62, 1.41]]
export function createTouch({ root, act, config }) {
  const base = el('i.base'), knob = el('i.knob_'), stick = el('div.stick', { role: 'group', 'aria-label': 'Move, jump and crouch' }, base, ['up', 'right', 'down', 'left'].map(arrow), knob), pads = PLACES.map(([k, name]) => { const hot = el('i.hot'), e = el('div.pad.' + k, { role: 'button', 'aria-label': name }, hot, el('span', k === 'T' ? icon(FLAME) : config.touch[k])); return { k, e, m: move(e, { x: 0, y: 0, s: 1 }), hot: move(hot, { o: 0 }), held: 0, x: 0, y: 0 } }), stop = el('div.hold_', { role: 'button', 'aria-label': 'Pause' }, icon('M7 5h3.4v14H7ZM13.6 5H17v14h-3.4Z')), box = el('div.touch', stick, pads.map((p) => p.e), stop)
  // All the names in one pass share the same measurement. Follow the moving
  // button on the next pass, including the extra 8px hit area of .hold_::after.
  let spot = null
  const held = (l, t, r, b) => {
    if (!spot) {
      const o = box.getBoundingClientRect(), p = stop.getBoundingClientRect()
      spot = [p.left - o.left - 8, p.top - o.top - 8, p.right - o.left + 8, p.bottom - o.top + 8]
      queueMicrotask(() => { spot = null })
    }
    return l < spot[2] && r > spot[0] && t < spot[3] && b > spot[1]
  }
  const quiet = new Set(); root.append(box); const m = { box: move(box, { o: 0 }), knob: move(knob, { x: 0, y: 0 }), stick: move(stick, { x: 0, y: 0, o: .8 }), stop: move(stop, { o: 1 }) }
  let hall = false, on = false, W = 844, H = 390, R = 52, size = 62, home = [0, 0], center = [0, 0], thumb = null, bits = 0, ready = 0, tall = false; const fingers = new Map(), usable = () => matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1
  // the fire button glows a little with one bar of the meter and strongly with all three
  const glow = () => hall ? 0 : (ready >= 3 ? .62 : ready >= 1 ? .26 : 0)
  const tell = () => { let b = 0; if (thumb) b |= thumb.bits; for (const p of pads) if (p.held) b |= IN[p.k]; if (b === bits) return; bits = b; act('touch', { held: b }) }
  const aim = (x, y) => { let dx = (x - center[0]) / R, dy = (y - center[1]) / R; const l = Math.hypot(dx, dy); if (!thumb.fixed && l > 1.35) { center = [x - dx / l * 1.35 * R, y - dy / l * 1.35 * R]; m.stick.to({ x: center[0] - home[0], y: center[1] - home[1] }, { f: 12, z: 1 }); dx *= 1.35 / l; dy *= 1.35 / l } const k = Math.min(1, 1 / (l || 1)); m.knob.to({ x: dx * k * R * .72, y: dy * k * R * .72 }, { f: 16, z: 1 }); thumb.bits = l < .30 ? 0 : (dx > .36 ? IN.R : dx < -.36 ? IN.L : 0) | (dy < -.44 ? IN.U : dy > .40 ? IN.D : 0) }
  // the buttons under a thumb: the nearest one, or light and medium together when it lies between them (that is the throw)
  const under = (x, y) => { const near = pads.map((p) => [Math.hypot(x - p.x, y - p.y) / size, p]).filter(([d]) => d < .74).sort((a, b) => a[0] - b[0]); if (!near.length) return null; const [a, b] = near; return b && 'AB'.includes(a[1].k) && 'AB'.includes(b[1].k) && b[0] - a[0] < .16 ? [a[1], b[1]] : [a[1]] }
  const same = (a, b) => a.length === b.length && a.every((p) => b.includes(p))
  const press = (p, by) => { p.held += by; if (p.held === 1 && by > 0) { p.m.to({ s: .90 }, { f: 9, z: .7 }); p.hot.to({ o: 1 }, { f: 12, z: 1 }); navigator.vibrate?.(8) } else if (!p.held) { p.m.to({ s: 1 }, { f: 5, z: .5 }); p.hot.to({ o: p.k === 'T' ? glow() : 0 }, { f: 3, z: 1 }) } }
  const down = (e) => {
    if (!on || (e.pointerType === 'mouse' && !box.dataset.force)) return
    const x = e.clientX, y = e.clientY
    if (e.target.closest?.('.hold_')) return act('pause')
    const p = under(x, y)
    if (p) { fingers.set(e.pointerId, p); for (const q of p) press(q, 1) }
    else if (x < W * .46 && y > H * .2 && !thumb) {
      // An arrow on the upright stick moves at once. A drag elsewhere still brings the stick to the thumb.
      const fixed = tall && Math.hypot(x - home[0], y - home[1]) <= R * 1.24
      thumb = { id: e.pointerId, bits: 0, fixed }
      center = fixed ? home : [clamp(x, R * 1.1, W * .45), clamp(y, R * 1.3, H - R * .9)]
      m.stick.to({ x: center[0] - home[0], y: center[1] - home[1], o: 1 }, { f: 11, z: 1 }); aim(x, y)
    } else return
    e.preventDefault(); tell()
  }
  const slide = (e) => { if (thumb?.id === e.pointerId) { aim(e.clientX, e.clientY); tell(); return } if (!fingers.has(e.pointerId)) return; const was = fingers.get(e.pointerId), p = under(e.clientX, e.clientY); if (p && !same(p, was)) { for (const q of p) press(q, 1); for (const q of was) press(q, -1); fingers.set(e.pointerId, p); tell() } }
  const up = (e) => { if (thumb?.id === e.pointerId) { thumb = null; m.knob.to({ x: 0, y: 0 }, { f: 5, z: .55 }); m.stick.to({ x: 0, y: 0, o: .8 }, SOFT) } const p = fingers.get(e.pointerId); if (fingers.delete(e.pointerId) && p) for (const q of p) press(q, -1); tell() }
  box.addEventListener('pointerdown', down); addEventListener('pointermove', slide, { passive: true }); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, up)
  const drop = () => { if (thumb) { m.knob.to({ x: 0, y: 0 }, { f: 5, z: .55 }); m.stick.to({ x: 0, y: 0, o: .8 }, SOFT) } thumb = null; fingers.clear(); for (const p of pads) if (p.held) { p.held = 1; press(p, -1) } tell() }; addEventListener('blur', drop)
  // no finger on the glass any more, or the page is away: nothing may stay pressed, whatever the browser forgot to tell
  const none = (e) => { if (!e.touches.length && (thumb || fingers.size)) drop() }, away = () => document.hidden && drop(); addEventListener('touchend', none, { passive: true }); addEventListener('touchcancel', none, { passive: true }); document.addEventListener('visibilitychange', away)

  const me = {
    get usable() { return usable() }, get on() { return on }, read: () => bits,
    show(want = true, force = !!box.dataset.force) { const v = !!want && (force || usable()); if (force) box.dataset.force = '1'; if (v === on) return; on = v; if (!v) drop(); box.style.pointerEvents = v ? 'auto' : 'none'; root.toggleAttribute('data-thumbs', v); m.box.to({ o: v ? 1 : 0 }, SNAP); pads.forEach((p, i) => { if (v) p.m.set({ y: 40 }).to({ y: 0 }, { f: 3, z: .8 }, i * .03) }) },
    // is this place on the glass no thumb's? Something else that can be tapped (left, top, right, bottom) must not take a blow or a step away
    free(l, t, r, b) { return !on || !(l < W * .46 && b > H * .55) && !held(l, t, r, b) && !pads.some((p) => Math.hypot(p.x - clamp(p.x, l, r), p.y - clamp(p.y, t, b)) < size * .74) },
    // Make room for the finisher choices.
    // why: the pause button comes back when nobody needs its place any more
    stop, calm(on = true, why = 'finish') { quiet[on ? 'add' : 'delete'](why); m.stop.to({ o: quiet.size ? 0 : 1 }, SNAP) },
    hall(value) {
      if (hall === value) return
      hall = value
      const t = pads[4]
      t.e.setAttribute('aria-label', hall ? 'Jump' : 'Fire')
      t.e.lastElementChild.replaceChildren(icon(hall ? 'M12 2 2 12l3 3 5-5v11h4V10l5 5 3-3Z' : FLAME))
      stick.setAttribute('aria-label', hall ? 'Move' : 'Move, jump and crouch')
      if (!t.held) t.hot.to({ o: glow() }, SOFT)
    },
    // how many bars are full, or true for all of them
    ready(bars = 3) { bars = bars === true ? 3 : Math.floor(bars) || 0; if (bars === ready) return; const more = bars > ready && bars >= 3; ready = bars; const t = pads[4]; if (!t.held) t.hot.to({ o: glow() }, SOFT); if (more) t.m.kick({ s: 2.2 }, { f: 4, z: .4 }) },
    size(w, h) {
      spot = null
      if (tall !== (h > w)) drop()
      W = w; H = h; tall = h > w
      size = 2 * Math.round((tall ? clamp(Math.min(w * .15, h * .098), 44, 82) : clamp(h * .165, 42, 82)) / 2)
      R = size * (tall ? 1.05 : .92)
      box.style.setProperty('--pad', size + 'px')
      pads.forEach(({ e }, i) => {
        const [x, y] = tall ? UPRIGHT[i] : PLACES[i].slice(2)
        e.style.right = `calc(${Math.round(size * x) + 10}px + var(--safe-r))`
        e.style.bottom = `calc(${Math.round(size * y) + 8}px + var(--safe-b))`
      })
      root.style.setProperty('--under', stop.offsetTop + stop.offsetHeight + 'px')
      home = [stick.offsetLeft + stick.offsetWidth / 2, stick.offsetTop + stick.offsetHeight / 2]
      root.style.setProperty('--thumbs', H - Math.min(stick.offsetTop, ...pads.map((p) => p.e.offsetTop)) + 'px')          // how high the thumbs reach
      for (const p of pads) { p.x = p.e.offsetLeft + p.e.offsetWidth / 2; p.y = p.e.offsetTop + p.e.offsetHeight / 2 }
    },
    dispose() { removeEventListener('pointermove', slide); for (const n of ['pointerup', 'pointercancel']) removeEventListener(n, up); removeEventListener('blur', drop); removeEventListener('touchend', none); removeEventListener('touchcancel', none); document.removeEventListener('visibilitychange', away) },
  }
  return me
}
