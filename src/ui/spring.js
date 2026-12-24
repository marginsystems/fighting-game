// The one spring of the interface: real velocity and damping, solved exactly, so every picture rate gives the same movement.
// Nothing on screen changes its place, size or light without it. It writes transform and opacity only.

const live = new Set(), waits = new Set()
let raf = 0, last = 0
// ?still: nothing runs by itself, pictures are made one by one with drive(seconds)
export const still = typeof location !== 'undefined' && new URLSearchParams(location.search).has('still')
const wake = () => { if (!raf && !still && typeof requestAnimationFrame === 'function') { last = performance.now(); raf = requestAnimationFrame(turn) } }
// the next picture is booked first, so whatever starts during this one never books a second
function turn(t) { raf = requestAnimationFrame(turn); const dt = Math.min(.05, Math.max(0, (t - last) / 1000)); last = t; tick(dt); if (!live.size && !waits.size) { cancelAnimationFrame(raf); raf = 0 } }
function tick(dt) {
  for (const w of [...waits]) if ((w.t -= dt) <= 1e-6) { waits.delete(w); w.go() }
  for (const a of [...live]) if (a.step(dt) === false) live.delete(a)
}
export function drive(dt) { if (still) tick(dt) }
export const loop = (step) => { const a = { step }; live.add(a); wake(); return () => live.delete(a) }
// later: do something after so many seconds of this clock. after: the same as a promise
export const later = (seconds, go) => { waits.add({ t: seconds, go }); wake() }
export const after = (seconds) => new Promise((go) => later(seconds, go))
// the next picture; a page that nobody looks at goes on without pictures
export const picture = () => new Promise((go) => (still || document.hidden ? setTimeout(go) : requestAnimationFrame(() => go())))

// how things move: f = swings a second, z = damping (1 = no overshoot)
export const SNAP = { f: 6.5, z: .82 }, SOFT = { f: 3.2, z: .95 }, SLOW = { f: 1.5, z: 1 }, HIT = { f: 9, z: .55 }, COOL = { f: .75, z: 1 }

export function advance(s, t) {
  const w = s.f * 6.283185, d = s.x - s.to, v = s.v
  if (s.z >= 1) { const a = v + w * d, e = Math.exp(-w * t); s.x = s.to + (d + a * t) * e; s.v = (v - a * w * t) * e; return }
  const k = s.z * w, b = w * Math.sqrt(1 - s.z * s.z), e = Math.exp(-k * t), c = Math.cos(b * t), n = Math.sin(b * t), a = (v + k * d) / b
  s.x = s.to + (d * c + a * n) * e; s.v = (v * c - (k * a + b * d) * n) * e
}

// A set of named numbers that move together. `write(now)` gets them whenever they changed.
let order = 0
const FINE = { x: .04, y: .04, xp: .01, yp: .01, r: .01, k: .01 }
export function springs(at, write) {
  const s = {}; let on = false, held = []
  for (const n in at) s[n] = { x: at[n], to: at[n], v: 0, ...SNAP }
  const now = () => { const o = {}; for (const n in s) o[n] = s[n].x; return o }
  const me = {
    step(dt) {
      let busy = false
      for (const n in s) { const a = s[n]; if (a.x === a.to && a.v === 0) continue; advance(a, dt); const e = FINE[n] || .0008; if (Math.abs(a.x - a.to) < e && Math.abs(a.v) < e * 18) { a.x = a.to; a.v = 0 } else busy = true }
      write(now()); if (!busy) { on = false; const h = held; held = []; for (const go of h) go() } return busy
    },
  }
  const start = () => { if (!on) { on = true; live.add(me); wake() } }
  const api = {
    now, at: (n) => s[n].x, goal: (n) => s[n].to,
    set(v) { for (const n in v) { const a = s[n] ||= { ...SNAP }; a.x = a.to = v[n]; a.v = 0; a.n = ++order } write(now()); return api },
    // resolves when everything stands still. wait: it begins so many seconds later, unless something newer was said about the same names by then
    to(v, how = SNAP, wait = 0) {
      const mine = ++order; for (const n in v) (s[n] ||= { x: v[n], to: v[n], v: 0, ...SNAP }).n = mine
      const begin = (go) => { let any = false; for (const n in v) { const a = s[n]; if (a.n !== mine) continue; a.to = v[n]; a.f = how.f; a.z = how.z; any = true } if (!any) return go(); held.push(go); start() }
      return new Promise((go) => (wait > 0 ? later(wait, () => begin(go)) : begin(go)))
    },
    kick(v, how) { for (const n in v) { s[n].v += v[n]; if (how) { s[n].f = how.f; s[n].z = how.z } } start(); return api },
    stop() { live.delete(me); on = false },
  }
  write(now()); return api
}

// The same for one element: x y (px), xp yp (percent of itself), s sx sy (scale), r (degrees), k (slant), o (light)
export function move(el, at = {}) {
  let t0 = '', o0 = -1, hid = null
  return Object.assign(springs(at, (v) => {
    let t = ''
    if (v.x !== undefined || v.y !== undefined) t += `translate3d(${(v.x || 0).toFixed(2)}px,${(v.y || 0).toFixed(2)}px,0)`
    if (v.xp !== undefined || v.yp !== undefined) t += `translate(${(v.xp || 0).toFixed(3)}%,${(v.yp || 0).toFixed(3)}%)`
    if (v.r) t += `rotate(${v.r.toFixed(3)}deg)`
    if (v.k) t += `skewX(${v.k.toFixed(3)}deg)`
    const sx = (v.s ?? 1) * (v.sx ?? 1), sy = (v.s ?? 1) * (v.sy ?? 1); if (v.s !== undefined || v.sx !== undefined || v.sy !== undefined) t += `scale(${sx.toFixed(4)},${sy.toFixed(4)})`
    if (t !== t0) el.style.transform = t0 = t
    if (v.o !== undefined) { const o = Math.max(0, Math.min(1, v.o)), a = o < .004; if (Math.abs(o - o0) > .0015 || (o === 0 && o0) || (o === 1 && o0 !== 1)) el.style.opacity = o0 = +o.toFixed(3); if (a !== hid) { hid = a; el.style.visibility = a ? 'hidden' : '' } }
  }), { el })
}

// Lists and layout: do a change, then let everything travel from where it was
export function flow(box, change, how = SOFT) {
  const kids = [...box.children], was = new Map(kids.map((k) => [k, k.getBoundingClientRect()])); change()
  for (const k of box.children) { const a = was.get(k); if (!a) continue; const b = k.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top; if (Math.abs(dx) + Math.abs(dy) < .5) continue; const m = k.flow ||= move(k, { x: 0, y: 0 }); m.set({ x: m.at('x') + dx, y: m.at('y') + dy }); m.to({ x: 0, y: 0 }, how) }
}

// A number on wheels: every digit rolls to its place. `places` cells, empty ones fade away.
// align 'left' or 'right': the digits also close up to their real widths (call size() once the typeface is there), without it they keep fixed places
export function wheels(box, places, { how = { f: 5, z: .72 }, lead = false, align = '', air = 0 } = {}) {
  const cells = Array.from({ length: places }, () => {
    const c = document.createElement('span'), strip = document.createElement('i'); c.className = 'wheel'; for (let d = 0; d <= 10; d++) { const g = document.createElement('b'); g.textContent = d % 10; strip.append(g) } c.append(strip); box.append(c)
    return { c, light: move(c, { o: 0, x: 0 }), roll: springs({ p: 0 }, ({ p }) => { strip.style.transform = `translateY(${(-(((p % 10) + 10) % 10) / 11 * 100).toFixed(3)}%)` }), at: 0 }
  })
  let was = null, W = 0, wide = null
  const me = {
    cells,
    // measures the digits the way they are set. air: room between them, in sizes of the type
    size() { if (!align) return; const c = cells[0].c, more = parseFloat(getComputedStyle(c).fontSize) * air, r = document.createRange(); W = c.offsetWidth; const k = c.getBoundingClientRect().width / W || 1; wide = Array.from(c.firstChild.children).slice(0, 10).map((b) => { r.selectNodeContents(b); return r.getBoundingClientRect().width / k + more }); if (was != null) { const n = was; was = null; me.set(n, true) } },
    // returns how much narrower the number is than its cells, in px
    set(n, now = false) {
      if (n === was) return me.slack || 0; const text = String(Math.max(0, Math.round(n))).padStart(lead ? places : 1, '0').slice(-places), skip = places - text.length, how2 = now ? 'set' : 'to'; was = n
      let run = 0; const spot = wide && [...text].map((g) => { const a = wide[+g], x = run + (a - W) / 2; run += a; return x }); me.slack = wide ? places * W - run : 0
      cells.forEach((cell, i) => {
        const g = text[i - skip], on = g !== undefined, x = spot && on ? spot[i - skip] - i * W + (align === 'right' ? me.slack : 0) : 0; if (on && cell.light.at('o') < .02) cell.light.set({ x }); cell.light[how2]({ o: on ? 1 : 0, ...(on ? { x } : {}) }, SNAP); if (!on) { cell.at = 0; cell.roll[how2]({ p: 0 }, how); return }
        const d = +g, cur = ((cell.at % 10) + 10) % 10; let by = d - cur; if (by > 5) by -= 10; if (by < -5) by += 10; cell.at += by; now ? cell.roll.set({ p: cell.at }) : cell.roll.to({ p: cell.at }, how)
      })
      return me.slack
    },
  }
  return me
}
