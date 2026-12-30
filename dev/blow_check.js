// Measures a plain blow while it plays in dev/cinema.html?still: await import('/dev/blow_check.js'), then await blow.begin({ who, foe, side, gap, keys, guard }) and blow.step() for every picture.
// Every step leaves one line in blow.lines: how far the striking limb is from the other body (below zero: inside it), and how deep the two bodies are inside each other. Both are read from the joints that are drawn, whatever rig they belong to.
import { IN } from '../src/sim/match.js'

// from, to, thickness at both ends in metres, and how far the first joint is moved up
const BODY = [['head', 'head', .095, .09, .095], ['neck', 'head', .06, .06, 0], ['chest', 'neck', .13, .115, 0], ['waist', 'chest', .13, .13, 0], ['root', 'waist', .13, .13, 0]]
const LIMBS = ['R', 'L'].flatMap((s) => [['arm' + s, 'fore' + s, .054, .044, 0], ['fore' + s, 'hand' + s, .042, .034, 0], ['thigh' + s, 'shin' + s, .084, .06, 0], ['shin' + s, 'foot' + s, .055, .042, 0]])
const TIPS = { handR: ['handR', 'middle1R', .042], handL: ['handL', 'middle1L', .042], footR: ['footR', 'toeR', .042], footL: ['footL', 'toeL', .042], shinR: ['shinR', 'footR', .05], shinL: ['shinL', 'footL', .05] }
const sub = (a, b) => a.map((x, i) => x - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t), len = (a) => Math.sqrt(dot(a, a))
function parts(h, list) { const w = (b, up) => { const p = h.body.where(b); return [p[0], p[1] + up, p[2]] }; return list.map(([a, b, r0, r1, up]) => ({ name: a, a: w(a, up), b: w(b, a === b ? up : b === 'head' ? .03 : 0), r0, r1 })) }
// the distance between two rounded sticks, looked at in small pieces
function apart(p, q) { let best = Infinity; for (let i = 0; i <= 6; i++) { const u = mix(p.a, p.b, i / 6), d = sub(q.b, q.a), l = dot(d, d) || 1e-9, t = Math.min(1, Math.max(0, dot(sub(u, q.a), d) / l)); best = Math.min(best, len(sub(u, mix(q.a, q.b, t))) - (p.r0 + (p.r1 - p.r0) * i / 6) - (q.r0 + (q.r1 - q.r0) * t)) } return best }
let c = null, heard = []
for (const name of ['hit', 'block', 'parry']) events.on(name, (e) => heard.push({ name, move: e.move, by: e.by, side: e.side, at: [e.x, e.y, e.z || 0], kind: e.kind, dmg: e.dmg }))

window.blow = {
  lines: [],
  async begin({ who, foe, side = 0, x = -.45, gap = 1.1, keys = ['A'], guard = false }) {
    const ids = side ? [foe, who] : [who, foe], face = side ? -1 : 1; game.cinema.stop(0); if (world.cast.map((h) => h.id || h.who).join() !== ids.join()) (await world.preparePair(ids))(); game.begin({ who: ids, rules: { rounds: 1e9 } }); const m = game.match; m.start(1); m.fight(); const f = m.f[side], o = m.f[1 - side]
    f.x = f.prevX = x * face; o.x = o.prevX = (x + gap) * face; f.face = face; o.face = -face; world.reset(m); const draw = world.render; world.render = () => {}; for (let k = 0; k < 24; k++) game.tick(1 / 60); world.render = draw; heard.length = 0; c = { side, keys: [...keys], n: 0, guard, was: null, last: null }; this.lines = []; return ids
  },
  // all of it at once, nothing drawn
  run(most) { let s, n = 0; do { s = this.step(false); n++ } while (!s.done && n < most); return n },
  step(draw = true) {
    const m = game.match, f = m.f[c.side], o = m.f[1 - c.side], face = f.face, real = world.render
    if (c.keys.length && (c.n === 0 || (f.state === 'attack' && f.landed && m.stop <= 0 && c.last !== f.count))) { c.last = f.count; let k = 0; for (const ch of c.keys.shift()) k |= ch === 'f' ? (face > 0 ? IN.R : IN.L) : ch === 'b' ? (face > 0 ? IN.L : IN.R) : ch === 'd' ? IN.D : ch === '3' ? 0 : IN[ch]; game.tap(c.side, k) }
    if (c.guard) game.tap(1 - c.side, o.face > 0 ? IN.L : IN.R)
    if (!draw) world.render = () => {}; game.tick(1 / 60); world.render = real; c.n++
    const A = world.cast[c.side], B = world.cast[1 - c.side], mine = parts(A, [...BODY, ...LIMBS]), his = parts(B, [...BODY, ...LIMBS]), tips = {}
    for (const [n, [a, b, r]] of Object.entries(TIPS)) { const t = { a: A.body.where(a), b: A.body.where(b), r0: r, r1: r }; let best = [Infinity, '']; for (const q of his) { const d = apart(t, q); if (d < best[0]) best = [d, q.name] } tips[n] = [Math.round(best[0] * 1000) / 10, best[1]] }
    let deep = 0; for (const p of mine.slice(0, 5)) for (const q of his.slice(0, 5)) deep = Math.max(deep, -apart(p, q))          // heads and trunks
    let all = 0; for (const p of mine) for (const q of his) all = Math.max(all, -apart(p, q))
    const line = { n: c.n, stop: m.stop, state: [f.state + (f.id ? ':' + f.id : ''), o.state], f: +f.f.toFixed(2), x: [f.x, o.x], tips, trunk: Math.round(deep * 1000) / 10, any: Math.round(all * 1000) / 10, head: B.body.where('head').map((v) => +v.toFixed(3)), chest: B.body.where('chest').map((v) => +v.toFixed(3)), hand: [A.body.where('middle1L'), A.body.where('middle1R')].map((p) => p.map((v) => +v.toFixed(3))) }
    if (heard.length) line.heard = heard.splice(0); this.lines.push(line); return { n: c.n, stop: m.stop, state: line.state, f: line.f, tips, done: c.n > 14 && f.free && !c.keys.length && m.stop <= 0 && o.state !== 'float' }
  },
}
