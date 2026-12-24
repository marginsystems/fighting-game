// The one mark of what is chosen: a tight steel plate with dark letters. Its front edge runs ahead and its back edge follows, and letters are dark exactly where the plate lies.
import { move, springs, SNAP } from './spring.js'
import { el } from './dom.js'

const TYPE = ['fontFamily', 'fontSize', 'fontWeight', 'fontStretch', 'letterSpacing', 'lineHeight', 'textTransform', 'padding']
const FRONT = { f: 7.4, z: .94 }, BACK = { f: 4.4, z: .90 }
// the layer of the plate reaches so far over the list on every side, otherwise the first and the last row cut its corners
const MORE = 6

// the middle of the capitals of a word, measured from the top of its line, the way the browser sets it
const pen = document.createElement('canvas').getContext('2d')
const middle = (look, high) => { pen.font = `${look.fontWeight} ${look.fontSize} ${look.fontFamily}`; const m = pen.measureText('H'), up = Math.round(m.fontBoundingBoxAscent), low = Math.round(m.fontBoundingBoxDescent); return (high - up - low) / 2 + up - m.actualBoundingBoxAscent / 2 }

// host: the element the plate moves in (it has a position), items: the words it can lie on
export function marker(host, items, { tone = '' } = {}) {
  const hot = el('i.hot'), copies = items.map(() => el('span.copy')), box = el('div.lay' + (tone && '.' + tone), { 'aria-hidden': 'true', style: `inset:-${MORE}px` }, hot, copies), heat = move(hot, { o: 0 })
  let W = 0, H = 0, spots = [], at = -1
  const m = springs({ l: 0, t: 0, r: 0, b: 0, o: 0 }, ({ l, t, r, b, o }) => { box.style.clipPath = `inset(${t.toFixed(2)}px ${(W - r).toFixed(2)}px ${(H - b).toFixed(2)}px ${l.toFixed(2)}px round 2px)`; box.style.opacity = Math.max(0, Math.min(1, o)).toFixed(3) }); host.append(box)
  const spot = (e) => { let x = 0; for (let q = e; q && q !== host; q = q.offsetParent) x += q.offsetLeft; const box_ = e.getBoundingClientRect(), y = box_.top - host.getBoundingClientRect().top; const look = getComputedStyle(e), type = parseFloat(look.fontSize), em = parseFloat(getComputedStyle(host).fontSize), w = e.offsetWidth, side = Math.round(type * .3 + em * .23), c = y + middle(look, box_.height), want = Math.round(type + em * .5), high = [want, want + 1].sort((a, b) => Math.abs(Math.round(c - a / 2) + a / 2 - c) - Math.abs(Math.round(c - b / 2) + b / 2 - c))[0], t = Math.round(c - high / 2); return { x, y, look, l: x - side + MORE, r: x + w + side + MORE, t: t + MORE, b: t + high + MORE } }
  const me = {
    box, get at() { return at },
    // where the words are now: after a change of size or of a word
    size() { W = host.clientWidth + 2 * MORE; H = host.clientHeight + 2 * MORE; spots = items.map(spot); copies.forEach((c, i) => { const p = spots[i]; c.textContent = items[i].textContent; for (const k of TYPE) c.style[k] = p.look[k]; c.style.transform = `translate3d(${p.x + MORE}px,${p.y + MORE}px,0)` }); if (at >= 0) me.to(at, true) },
    // part: [0, .5] lies on the left half only, when two plates share one word
    to(i, now = false, part = [0, 1]) {
      const p = spots[i]; if (!p) return; const old = at; at = i; const w = p.r - p.l, goal = { l: p.l + w * part[0], r: p.l + w * part[1], t: p.t, b: p.b }
      if (now || old < 0) { m.set(goal); if (!now) m.to({ o: 1 }, SNAP); return }
      for (const [a, b] of [['l', 'r'], ['t', 'b']]) { const on = goal[a] + goal[b] >= m.goal(a) + m.goal(b); m.to({ [a]: goal[a] }, on ? BACK : FRONT); m.to({ [b]: goal[b] }, on ? FRONT : BACK) } m.to({ o: 1 }, SNAP)
    },
    show(on) { m.to({ o: on ? 1 : 0 }, SNAP) },
    // it cannot go there: a short push against the wall
    nudge(way) { m.kick({ l: 260 * way, r: 260 * way }, { f: 7, z: .5 }) },
    // just pressed: hot for a moment
    flash() { heat.set({ o: 1 }).to({ o: 0 }, { f: 1.5, z: 1 }) },
  }
  return me
}
