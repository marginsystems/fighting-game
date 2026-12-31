// The open world on the screen: a name over everybody's head and one line with what Space does right now. Both can be tapped as well.
import { move, SNAP, SOFT, HIT } from './spring.js'
import { el, clamp } from './dom.js'
import { words } from './controls.js'

const LIFT = 1.05, FREE = { wide: .05, tall: .07, low: .125, mini: .19 }          // names that would cover each other stand this much higher, in lines. No name goes above FREE, 0 top to 1 bottom of the picture: in the flat frames the pause button and the line are there

const TIP = {
  walk: (L, device) => device === 'touch' ? 'Move with the stick · Tap ↑ to jump' : `${device === 'pad' ? 'Left stick' : 'WASD or arrows'} to move · ${L.T} to jump`,
  play: (L) => `Hit with ${L.A} ${L.B} ${L.C}, dance with ${L.S}`,
}

// free(left, top, right, bottom): no thumb needs this place, so a name there can be tapped
// labels(): what is written on the buttons right now
export function createFloorSigns({ root, act, labels, free = () => true }) {
  const tags = new Map(), layer = el('div.heads'), head = words('head_', 'Open world'), line = el('div.meet-line', { role: 'status' }), meet = el('div.meet', head.box, line), box = el('div.floor', layer, meet), shown = move(box, { o: 0 })
  root.append(box); let on = false, key = '', now = null, last = 0

  // ---- names
  function tag(g) {
    const hot = el('b.hot', { 'aria-hidden': 'true' }, g.name), inner = el('span.peer_', g.name, hot), e = el('div.peer', { role: 'button', tabindex: '-1', 'aria-label': `Challenge ${g.name}`, onclick: (ev) => { ev.stopPropagation(); if (on) act('meet', { id: g.id }) } }, inner)
    layer.append(e); // a name that changes its place at once (a body has come, or goes) glides there
    let was = null, ox = 0, oy = 0; const go = (x, y, far, calm) => { if (was && Math.hypot(x - was[0], y - was[1]) > far) { ox += was[0] - x; oy += was[1] - y } was = [x, y]; ox *= calm; oy *= calm; e.style.transform = `translate3d(${(x + ox).toFixed(1)}px,${(y + oy).toFixed(1)}px,0)` }
    return { e, go, hot: move(hot, { o: 0 }), m: move(inner, { y: 10, o: 0, s: .9 }), w: inner.offsetWidth + 14, h: inner.offsetHeight }
  }
  const leave = (id, t) => { tags.delete(id); t.e.style.pointerEvents = 'none'; t.m.to({ y: -14, o: 0, s: .9 }, SOFT).then(() => t.e.remove()) }
  function names(list, w, h) {
    const shape = root.dataset.shape || 'wide', top = h * FREE[shape], time = performance.now(), calm = Math.exp(-(time - last) / 110); last = time
    const here = new Set(list.map((g) => g.id)), put = []; for (const [id, t] of [...tags]) if (!here.has(id)) leave(id, t)
    // the one who can be challenged keeps the place right over the head, the others make room
    for (const g of [...list].sort((a, b) => b.hot - a.hot || b.near - a.near)) {
      if (!g.at) continue; let t = tags.get(g.id); if (!t) tags.set(g.id, t = tag(g))
      const half = t.w / 2, x = clamp(g.at[0] * w, half + 8, w - half - 8), y = clamp((1 - g.at[1]) * h, top + t.h, h * .8), out = g.at[0] < 0 || g.at[0] > 1; let up = 0
      while (up < 5 && put.some((p) => Math.abs(p.x - x) < p.half + half && Math.abs(p.y - (y - up * LIFT * t.h)) < t.h * .98)) up++
      // no room left under the fight display, or in the smallest box: this name waits until there is
      const full = y - (up + 1) * LIFT * t.h < top - t.h * .1 || shape === 'mini' && !g.near && !g.hot, foot = y - up * LIFT * t.h, dead = full || !free(x - half, foot - t.h, x + half, foot); if (dead !== t.dead) t.e.toggleAttribute('data-dead', t.dead = dead); if (!full) { put.push({ x, y: y - up * LIFT * t.h, half }); t.go(x, y, h * .06, calm) }
      const look = `${up} ${g.near} ${g.away} ${g.hot} ${out} ${full}`; if (look === t.look) continue
      if (g.hot && !t.was) t.m.kick({ s: 2.2 }, HIT); t.was = g.hot; t.look = look
      t.m.to({ y: -up * LIFT * t.h, s: g.near ? 1.08 : 1, o: full ? 0 : g.hot || g.near ? 1 : g.away || out ? .42 : .74 }, SNAP); t.hot.to({ o: g.hot ? 1 : 0 }, SNAP)
    }
  }

  // ---- what the button does. The old line leaves upward while the new one arrives
  const cap = (text) => text && el('span.key', text), button = (name, go, sign, text) => el('button.' + name, { type: 'button', tabindex: '-1', onclick: (e) => { e.stopPropagation(); e.currentTarget.blur(); go() } }, sign, el('span', text))
  function fill({ what, action, name, id, text }, device) {
    const yes = cap(device === 'touch' ? '' : device === 'pad' ? 'View' : 'Space'), no = cap(device === 'keys' ? 'Back' : ''), go = (word) => button('meet-go', () => act('meet', { id }), yes, word), back = (word) => button('meet-no', () => act('refuse'), no, word)
    if (what === 'asked') return [el('b', name), el('span.does', 'wants to fight'), go('Fight'), back('Not now')]
    if (what === 'wait') return [el('span.does', 'Waiting for'), el('b', name), back('Take back')]
    if (what === 'near') return [go(`Fight ${name}`)]
    if (action) return [button('meet-go', () => act('find'), yes,
      action === 'find' ? 'Find opponent' : 'Cancel search')]
    return [el('span', what === 'off' ? text : 'Nobody else is here yet. Look around until somebody drops in.')]
  }
  function say(d, device) {
    const next = [d.what, d.action, d.id, d.text, device].join(); if (next === key) return; key = next
    if (now) { const { e, m } = now; e.inert = true; e.style.pointerEvents = 'none'; m.to({ y: -12, o: 0 }, SNAP).then(() => e.remove()) }
    const e = el('div.meet-say', fill(d, device)); e.dataset.what = d.what; line.append(e); now = { e, m: move(e, { y: 14, o: 0 }) }; now.m.to({ y: 0, o: 1, }, SNAP); if (d.what === 'asked') now.m.kick({ y: -160 }, HIT)
  }

  return {
    box,
    // d: what createFloor().look() gives, with at: [x, y] of every name in the picture (0 to 1, y up), or null while there is nothing to show
    set(d, device, w, h) {
      if (!!d !== on) { on = !!d; box.toggleAttribute('data-on', on); root.toggleAttribute('data-floor', on); shown.to({ o: on ? 1 : 0 }, on ? SOFT : SNAP) }
      if (!d) return; head.set(d.action === 'search' ? 'Searching for an opponent…' : TIP[d.tip]?.(labels(device), device) || d.head); say(d, device); names(d.tags, w, h)
    },
    clear() { for (const [id, t] of [...tags]) leave(id, t) },
  }
}
