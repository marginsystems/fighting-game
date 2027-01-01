// @ts-nocheck
import { bodyOf, gap, open } from '../src/cinema/best_view.ts'
import { CINEMA_RECORDED, CINEMA, FIGHTERS, FREE_RULES } from '../src/sim/moves.ts'
import { IN } from '../src/sim/limits.ts'
import { styleOf } from '../src/fighter/roster.ts'

const LIMBS = {
    handR: ['foreR', 'handR', 0.05],
    handL: ['foreL', 'handL', 0.05],
    footR: ['shinR', 'footR', 0.06],
    footL: ['shinL', 'footL', 0.06],
  },
  WATCH = ['root', 'chest', 'head', 'handL', 'handR', 'footL', 'footR', 'toeL', 'toeR', 'shinL', 'shinR'],
  r3 = (v) => v.map((x) => Math.round(x * 1e4) / 1e4)
const slot = (h) => ({
  P: Float32Array.from(h.anim.P.flat()),
  D: Float32Array.from(h.anim.D.flat()),
  x: h.body.group.position.x,
  y: h.body.group.position.y,
  face: h.face,
})
let c = null,
  hits = []
events.on('hit', (e) =>
  hits.push({
    scene: e.scene || null,
    move: e.move,
    opener: !!e.opener,
    at: [e.x, e.y, e.z || 0],
    kind: e.kind,
    last: !!e.last,
  }),
)
const press = (m, side, name) => {
  const f = m.f[side],
    fwd = f.face > 0 ? IN.R : IN.L
  let k = 0
  for (const ch of name) k |= ch === 'f' ? fwd : ch === 'd' ? IN.D : IN[ch] || 0
  game.tap(side, k)
}

window.check = {
  lines: [],
  get table() {
    return world.mocap ? CINEMA_RECORDED : CINEMA
  },
  async begin({ scene, side = 0, x = -0.6, gap: g = 1.2, keys = ['T'], pair = null }) {
    const own = scene === 'lastlight' ? 'sable' : 'mako',
      [who, foe] = pair || [own, own === 'sable' ? 'mako' : 'sable'],
      face = side ? -1 : 1,
      ids = side ? [foe, who] : [who, foe]
    if (styleOf(who) !== own) throw new Error(`${who} has no ${scene}`)
    game.cinema.stop(0)
    if (world.preparePair && world.cast.map((h) => h.id || h.who).join() !== ids.join())
      (await world.preparePair(ids))()
    game.begin({ who: ids, rules: { rounds: 1e9 } })
    const m = game.match
    m.start(1)
    m.fight()
    const f = m.f[side],
      o = m.f[1 - side]
    f.x = f.prevX = x * face
    o.x = o.prevX = (x + g) * face
    f.face = face
    o.face = -face
    world.reset(m)
    hits.length = 0
    const draw = world.render
    world.render = () => {}
    for (let k = 0; k < 20; k++) game.tick(1 / 60)
    world.render = draw
    c = { scene, side, keys: [...keys], n: 0, was: null, ended: 0, started: false, wait: 0 }
    this.lines = []
    f.meter = 3
    return who
  },
  next(n = 1, draw = 2) {
    const real = world.render
    for (let k = 0; k < n; k++) {
      world.render = k >= n - draw ? real : () => {}
      this.step()
    }
    world.render = real
    const s = game.cinema.now()
    return {
      t: s ? +s.t.toFixed(2) : null,
      shot: s ? s.shot : -1,
      state: game.match.f.map((f) => f.state + (f.move ? ':' + f.move : '')),
      stop: game.match.stop,
      n: c.n,
      done: c.ended > 50 || c.n > 1500,
    }
  },
  step() {
    const m = game.match,
      f = m.f[c.side],
      o = m.f[1 - c.side]
    f.meter = Math.max(f.meter, c.started ? 0 : 3)
    if (!c.started && c.keys.length && (c.n === 0 || f.landed === 'hit') && (c.last !== f.count || c.n === 0)) {
      c.last = f.count
      press(m, c.side, c.keys.shift())
    }
    game.tick(1 / 60)
    c.n++
    const s = game.cinema.now()
    if (s) c.started = true
    else if (c.started) c.ended++
    const two = [c.side, 1 - c.side].map((i) => world.cast[i]),
      line = {
        n: c.n,
        t: s ? s.t : null,
        tick: m.tick,
        shot: s ? s.shot : -1,
        hold: s ? s.hold : 0,
        pace: game.cinema.pace,
        stop: m.stop,
        state: [f.state, o.state],
        x: [f.x, o.x],
        bodies: two.map((h) => Object.fromEntries(WATCH.map((b) => [b, r3(h.body.where(b))]))),
      }
    const [A, B] = two.map((h) => bodyOf(h.anim.index, slot(h))),
      eye = world.director.cam.position.toArray(),
      at = (p) => world.director.toScreen(...p).map((v) => Math.round(v * 1e3) / 1e3)
    line.gaps = Object.fromEntries(
      Object.entries(LIMBS).map(([n, [a, b, r]]) => {
        const p = two[0].body.where(a),
          q = two[0].body.where(b)
        let best = [9, '']
        B.parts.forEach(([u, v, w], i) => {
          const d = gap(p, q, u, v) - w - r
          if (d < best[0]) best = [d, i]
        })
        const h = two[0].body.where(b),
          d = Math.hypot(...h.map((x, i) => x - B.head[i])) - 0.11 - r
        if (d < best[0]) best = [d, 'head']
        return [n, [Math.round(best[0] * 1e3) / 1e3, best[1]]]
      }),
    )
    line.eye = r3(eye)
    line.fov = Math.round(world.director.cam.fov * 10) / 10
    line.seen = { a: at(A.head), b: at(B.head), feet: [...A.feet, ...B.feet].map(at) }
    if (hits.length) {
      line.hits = hits.splice(0).map((h) => ({
        ...h,
        at: r3(h.at),
        seen: at(h.at),
        open: Math.round(open(eye, h.at, [A, B], 0.2) * 100) / 100,
        face: Math.round(open(eye, B.head, [A, B], 0.16) * 100) / 100,
      }))
    }
    this.lines.push(line)
  },
}
void FIGHTERS
void FREE_RULES
