// The four finishers with recorded takes. They use the machines that stand in the hall: C(x, y, z) is a true place in the world, everything else is seen from the one who acts.
// Each starts with a hard cut to a face; the last picture stays until the result is over.
import { cam, go, ease, out, flow, wide } from './shots.js'
import { canCircle, passes } from './circle.js'
import { pair, travel } from './takes.js'
import { Pieces, clearing } from './recorded_pieces.js'
import { blade, inHand } from './props.js'
import { lerp, smooth, clamp, add, sub, mad, unit, dot, cross, mix3 } from '../math.js'
import { FIT as HIS, knee } from './recorded_mako.js'

const ROOM = 2.4, RAD = Math.PI / 180, FLOOR = -.45          // the hall lies lower than the ring
const way = (h) => [Math.cos(h * RAD), Math.sin(h * RAD)]
const face = (s, a, b, fov = 33, roll = 0) => ({ u }) => { const h = s.p('a', 'head', [.04, .07, 0]); return go(cam(add(h, a), add(h, [.02, -.05, 0]), fov, roll, h), cam(add(h, b), add(h, [.02, -.02, 0]), fov - 4, roll * .4, h), out(u)) }
// seen from the one who acts, so everything is mirrored when they stand on the other side. Where to cut a standing body: neck, across the chest, the belt, between the legs, both thighs
const CUT = [['neck', .03, [-.22, 1, .12]], ['chest', 0, [.62, .80, .16]], ['spine', -.02, [-.42, .9, -.14]], ['root', 0, [.12, 0, 1]], ['shinR', .16, [.3, 1, .2]]], CUTS = (h) => CUT.map(([n, y, v]) => { const p = h.body.where(n); return [[p[0], p[1] + y, p[2]], [-v[0] * h.face, v[1], v[2]]] })
const PARTS = [[[0, 1]], [[0, -1], [1, 1]], [[1, -1], [2, 1]], [[2, -1], [3, 1], [4, 1]], [[2, -1], [3, -1], [4, 1]], [[4, -1], [3, 1]], [[4, -1], [3, -1]]]
// the last picture stays behind the result. On an upright screen the words stand below, so the camera shows winner and loser in the upper half
const high = (s, shot, tall) => go(shot, tall, 1 - wide(s))
const wet = (s) => s.world.blood !== false, rnd = (k = 1) => (Math.random() - .5) * 2 * k

/* THOUSAND CUTS. The rain stops in the air. She runs past him again and again, the blade in his body each time, and he does not know it yet.
   She lands and stays low, one line after another lights up. She shuts her eyes, behind her he comes apart, and only when he lies there does she rise */
function cuts(s) {
  s.x = clamp(s.x, -ROOM, ROOM); const X = 1.2, h = s.B.h, K = s.kit, P = (K.pieces ||= new Pieces(s.world, h, { count: 7 })), knife = (K.knife ||= blade(.27, .03)), CALM = 186, OPEN = 212, RISE = OPEN + 36, SIDE = .92
  const circle = canCircle(s.world)
  if (circle) s.x = clamp(s.x + s.face * X, -.75, .75) - s.face * X
  // from, to, which way she runs, the take, which cut, how long the picture stands still. She runs along the line of sight, so that he stands beside her and not behind her
  const DASH = [[48, 60, 160, 'stab_double', 35, 47, 1, .15], [70, 80, 280, 'stab_double', 72, 84, 2, .12], [89, 97, 88, 'stab_double', 35, 47, 4, .11], [105, 112, 298, 'stab_double', 72, 84, 3, .11], [120, 129, 102, 'stab_double', 35, 47, 0, .30]]
  const RUN = DASH.map(([t0, t1, a, , , , k]) => { const d = way(a); return { t0, t1, on: (t0 + t1) / 2, k, d, r: [-d[1], d[0]], v: 4.8 / (t1 - t0) } }), LINE = (i) => 150 + i * 9
  const dash = DASH.map(([t0, t1, a, take, f0, f1], i) => { const { d, r, v } = RUN[i]; return [t0, { take, keys: [[t0, f0], [t1, f1], [t1 + 20, f1 + 4]], at: [X - r[0] * SIDE - d[0] * 2.4, -r[1] * SIDE - d[1] * 2.4, a], melt: 0, way: (t) => [d[0] * v * (t - t0), d[1] * v * (t - t0)] }] })
  // where the point of the blade is when she is `m` metres past him. It stays in the cut; the one between the legs comes from below
  const tip = (g, c, m) => { const [, y, n] = CUT[g.k], l = clamp(m, -.34, .34), deep = g.k ? .05 : .10; return [c[0] + g.d[0] * m + g.r[0] * deep, c[1] + y + (g.k === 3 ? .10 + l * .9 : -(n[0] * g.d[0] + n[2] * g.d[1]) * l / n[1]), c[2] + g.d[1] * m + g.r[1] * deep] }
  // the hand that points a blade along b while the palm looks to p (the blade leans by half a radian in the fist)
  const fist = (b, p) => { const z = unit(mad(p, b, -dot(p, b))).map((v) => -v), o = cross(z, b), x = add(b.map((v) => v * Math.cos(.5)), o.map((v) => v * Math.sin(.5))); return { dir: cross(x, z), palm: z.map((v) => -v) } }
  return {
    len: 348, stay: true, wide: true, enter: 0, mood: 'finish', deep: .35, melt: 0,
    a: [[0, { take: 'taunt_wrist', keys: [[0, 20], [36, 46], [47, 52]], at: [0, 0, 0], melt: 0 }], ...dash, [138, { take: 'jump_land', keys: [[138, 34], [152, 42], [OPEN + 16, 46.5], [RISE + 8, 62]], at: [X - .95, .85, 62], melt: 0 }], [RISE + 6, { take: 'win_box', keys: [[RISE + 6, 2], [RISE + 50, 22], [RISE + 98, 40]], at: [X - .95, .85, 62], melt: 18 }]],
    b: [[0, { take: 'stunned', keys: [[0, 18], [36, 24], [47, 24.4], [48, 24.5], [348, 24.5]], at: [X, 0, 180], melt: 0 }]],
    pace: [[0, 1], [34, .9], [140, .8], [CALM, .8], [CALM + 4, .5], [OPEN - 1, .5], [OPEN + 4, .16], [OPEN + 13, .24], [OPEN + 22, .72], [OPEN + 32, 1], [348, 1]], holds: [...DASH.map(([a, b, , , , , , rest]) => [(a + b) / 2, rest]), [OPEN, .22]],          // every strike stands still for a moment, then they fall with their weight
    fix(q, t) {
      for (const g of RUN) if (t > g.on) { const [bone, a] = [['neck', 13], ['chest', 9], ['waist', 7], ['root', 0], ['root', 3]][g.k], w = a * RAD * (1 - Math.exp(-(t - g.on) / 2.4)); if (w) q.B.bend(bone, [g.d[1], 0, -g.d[0]], w) }          // every cut pushes him a little further, and there he stays
      const g = RUN.find((g) => t >= g.t0 && t <= g.t1); if (g) {
        const c = q.B.at(CUT[g.k][0]), m = g.v * (t - g.on), k = smooth(1.25, .55, Math.abs(m)), b = unit([g.r[0] * .88 - g.d[0] * .36, g.k === 3 ? .5 : 0, g.r[1] * .88 - g.d[1] * .36]), p = tip(g, c, m)
        q.A.hand('R', mad(p, b, -.33), { k, lean: 46, ...fist(b, unit([g.d[0] * .7, .7, g.d[1] * .7])) }); q.A.look(q.B.at('chest'), .7 * k, 60)
      }
      if (t >= 36 && t < RISE) inHand(q.A, 'R', knife, { along: .06, turn: -.5 }); else knife.visible = false
    },
    each(q, t) {
      q.world.stage.props?.flood?.dust(t < 36 ? 1 : .45); const E = P.u.uEdge.value; if (t >= 134 && !P.on) P.cut(CUTS(h), PARTS); P.u.uSoak.value.w = P.on && wet(q) ? .02 + .98 * smooth(OPEN - 2, OPEN + 34, t) : 0          // blood off: dark inside, no flesh
      if (P.on && !P.free) { const seen = [0, 0, 0, 0, 0]; RUN.forEach((g, i) => { seen[g.k] = smooth(LINE(i), LINE(i) + 5, t) }); P.lines(seen); E.set(1, .0036, 0, .35 + .9 * Math.max(...RUN.map((_, i) => (t > LINE(i) ? Math.exp(-(t - LINE(i)) * .16) : 0))) + 1.4 * smooth(CALM + 6, OPEN, t)) }
      if (P.free) E.x = 1 - smooth(OPEN + 2, OPEN + 16, t)
      if (t >= OPEN && P.on && !P.free) { const f = q.face; P.push((i) => { const k = [[-.5, 1.0, .5], [.9, .5, -.2], [-.7, .15, .35], [.35, .1, .8], [-.2, .1, -.7], [.5, .5, .9], [-.4, .4, -.9]][i]; return [[k[0] * f, k[1], k[2]], [k[2] * 1.6, k[0] * .8, -k[0] * f * 2.4]] }) }
      const hits = P.update(q.dt, 0); if (wet(q)) for (const [x, z, v] of hits.slice(0, 2)) q.world.fx.blood?.({ at: [x, .06, z], dir: [0, 1, 0], power: Math.min(.5, v * .12) })
    },
    stop(q) { P.hide(); knife.visible = false; q.world.fx.rain?.(null); q.world.stage.props?.flood?.dust(1) },
    shots: [
      [0, face(s, [.92, -.16, .86], [.70, -.04, .70], 34, -5)], [36, ({ r }) => passes(X, r, circle), 'both'],
      [138, ({ u, r }) => go(cam([X + .15, .42, 3.65], [X - .35, 1.02, .3], 36, -4), cam([X + .25, .60, 3.35], [X - .35, 1.10, .3], 33, -1.5), ease(u * .9) + r * .02), 'both'],
      // her face, and behind it he stands. The lens goes from her to him just before he opens, then the camera itself goes, past her, and sees him fall
      [CALM, ({ t, r, s: q, mem }) => {
        const h = mem.h ||= q.p('a', 'head', [.04, .05, 0]), near = go(cam(add(h, [-.16, -.12, 1.08]), add(h, [.27, .02, 0]), 40, 1), cam(add(h, [-.10, -.13, .92]), add(h, [.27, .03, 0]), 40, -2), Math.min(1, r * .6)); if (t >= OPEN) mem.from ??= r
        const since = mem.from === undefined ? 0 : r - mem.from, to = cam([X + .55, .84, 1.95], [X + .22, .46, 0], 43, 2), c = go(near, to, smooth(.25, 1.65, since)); c.at = mix3(near.at, to.at, smooth(.10, 1.10, since)); c.at[1] = lerp(near.at[1] + .06 * smooth(0, .8, since), to.at[1], smooth(OPEN + 9, OPEN + 29, t))          // the look goes ahead, so she is gone before the camera is there, and sinks with what falls
        return { ...c, focus: mix3(h, [X, 1, 0], smooth(OPEN - 7, OPEN - 1, t)), lamp: 1.25 }
      }],
      // Leave room for the fist inside the letterbox, then move in as the bars clear.
      [RISE, ({ u, r }) => {
        const lift = go(cam([X - .3, .84, 4.5], [X - .45, .99, 0], 36), cam([X - .3, .92, 5.42], [X - .45, 1.16, 0], 38), out(u))
        const portrait = cam([X - .3, .92, 4.68], [X - .45, 1.13, 0], 35)
        return high(s, go(lift, portrait, smooth(1.7, 3.2, r)), cam([X - .42, .95, 6.1], [X - .46, .42, 0], 44))
      }],
    ],
    grade: [[0, { sat: .95, con: 1.02, vig: .36 }], [36, { exp: 1, sat: .74, con: 1.07, vig: .40 }], [CALM, { exp: .94, sat: .72, con: 1.11, vig: .44 }, 'cut'], [OPEN, { exp: .94, sat: .72, con: 1.11, vig: .44 }], [OPEN + 6, { exp: .96, sat: 1, con: 1.10, vig: .42 }], [RISE, { exp: 1, sat: 1.03, con: 1.07, vig: .38 }, 'cut']],
    cues: [
      [1, (q) => { q.world.fx.rain?.(0, { amount: 1 }); q.cue('drops'); q.feel('a', 'rage', .85) }], [33, (q) => { q.world.fx.rain?.(1, { amount: 1 }); q.cue('freeze') }], ...RUN.map((g) => [g.on, (q) => { const c = q.p('b', CUT[g.k][0]); q.cue('line'); q.world.fx.beam?.(q.w(tip(g, c, -.62)), q.w(tip(g, c, .30)), { power: .4, colour: [1, .86, .7], seconds: .2, wide: .012 }) }]), ...RUN.map((_, i) => [LINE(i), (q) => q.cue('line')]),
      [132, (q) => q.feel('a', 'neutral')], [CALM - 4, (q) => { q.cue('silence', 0, { time: .8 }); q.feel('a', 'shut', .92) }], [OPEN, (q) => { q.world.fx.rain?.(0, { amount: 1, red: wet(q) ? 1 : 0 }); q.cue('open'); q.cue('gore'); q.world.stage.crowd?.('gasp', 1); q.kick(.8); for (const [n, d] of [['neck', [-.3, 1, .4]], ['chest', [.8, .5, .5]], ['spine', [-.7, .4, .6]], ['thighR', [.4, .3, .9]], ['shinL', [-.4, .3, -.6]]]) q.blood(q.p('b', n), d, 1.3) }],
      [OPEN + 20, (q) => q.feel('a', 'neutral')], [RISE + 40, (q) => q.world.stage.crowd?.('cheer', 1)],
    ],
  }
}

/* INTO THE GEARS. A kick carries him over the heads of the workers into the turning wheels. They jam, strain, and win */
function gears(s) {
  s.x = clamp(s.x, -ROOM, ROOM); const g = s.world.stage.props?.gears, at = g?.at || [-2.98, 2.52, -8.75], L = (x) => (x - s.x) * s.face, C = (x, y, z) => [L(x), y, z], N = C(...at), H = Math.atan2(N[2], N[0] - .4) / RAD, d = way(H), her = s.A.h.anim, K = s.kit, P = (K.pieces ||= new Pieces(s.world, s.B.h, { count: 2 }))
  const HIT = 62, IN = 108, GO = 226, OFF = 286, HER = 350, tr = travel(her, 'spin_back', 48.4, 56, H), A = [0, .5], a = [A[0] + tr[0], A[1] + tr[1]], B = [a[0] + d[0] * 1.02, a[1] + d[1] * 1.02], home = clearing(s.world, [at[0] - 2.2, at[0] + 2.4], [-7.2, -5]), S = [L(at[0] + 1.25), -3.1]; let from = null
  const back = (turn, far, y) => { const w = way(H + 180 + turn); return [w[0] * far, y, w[1] * far] }          // a place behind her as she kicks, turned toward the side of her face
  // the teeth have his arm, and he hangs from it. They pull him up by it, first in jerks, then for good
  const lift = (t) => .05 * smooth(IN + 14, IN + 18, t) + .05 * smooth(IN + 44, IN + 47, t) + .06 * smooth(IN + 72, IN + 75, t) + 1.40 * smooth(GO, OFF, t) ** 1.2, bite = (t) => [N[0] + .03, N[1] + .06 + (t > GO ? lift(t) - lift(GO) : 0), N[2] + .06]
  const hang = (t) => { const j = g?.strain ?? .5, k = t < GO ? .008 + .014 * j : .03; return [N[0] - .13 + k * Math.sin(t * 2.1), N[1] - .84 + lift(t) + k * .6 * Math.sin(t * 3.3), N[2] + .36 - .28 * smooth(GO, GO + 18, t)] }
  return {
    len: 404, stay: true, wide: true, enter: 0, mood: 'finish', deep: .3, melt: 0,
    a: [[0, { take: 'bow', keys: [[0, 52], [34, 72]], at: [0, 0, 0], melt: 0 }], [34, { take: 'spin_back', keys: [[34, 48.4], [42, 49.2], [48, 50.5], [HIT, 56], [84, 68], [120, 84]], at: [A[0], A[1], H], melt: 0 }], [190, { take: 'taunt_wrist', keys: [[190, 14], [222, 34], [GO, 38], [318, 66]], at: [S[0], S[1], 82], melt: 0 }], [HER, { take: 'bow', keys: [[HER, 4], [404, 46]], at: [S[0], S[1], 78], melt: 0 }]],
    b: [[0, { take: 'stunned', keys: [[0, 18], [34, 30], [HIT - 1, 40]], at: [B[0], B[1], H + 180], melt: 0 }], [HIT, { take: 'hit_stomach', keys: [[HIT, 8], [HIT + 4, 14], [IN, 19]], at: [B[0], B[1], H + 180], melt: 2, how: 'air' }], [IN, { take: 'v_strangle', keys: [[IN, 246], [150, 262], [190, 286], [GO, 304], [OFF, 330]], at: [N[0], N[2] + .3, 90], melt: 7 }]],
    pace: [[0, 1], [34, .95], [56, .7], [HIT, .10], [68, .35], [84, .7], [IN - 8, .7], [IN, .5], [120, .9], [GO - 4, .9], [GO + 8, .8], [262, .6], [OFF, .7], [OFF + 12, .95], [404, 1]], holds: [[HIT, .26], [IN, .14]],
    fix(q, t) { if (t < HIT) { from = null; return } from ||= q.B.at('spine'); const u = clamp((t - HIT - 3) / (IN - HIT - 3)), to = hang(IN), fold = smooth(HIT + 1, HIT + 14, t) * (1 - smooth(IN - 9, IN + 3, t))
      if (fold > 0) { const over = [d[1], 0, -d[0]]; q.B.swing(over, .95 * fold, q.B.at('root')); for (const n of 'LR') { q.B.bend('shin' + n, over, (n === 'L' ? .30 : .55) * fold); q.B.hand(n, add(q.B.at('arm' + n), [-d[0] * .52, n === 'L' ? -.10 : .06, -d[1] * .52]), { k: .85 * fold }) } }          // he folds round the foot and flies hips first, hands and feet still where the kick was
      if (t < IN) q.B.hang('spine', [lerp(from[0], to[0], u), lerp(from[1], to[1], u) + 3.3 * u * (1 - u), lerp(from[2], to[2], u)]); else q.B.hang('spine', hang(Math.min(t, OFF)))
      const k = smooth(IN - 7, IN + 1, t); if (k) {          // caught by the left arm, the right hand tears at it, the legs kick
        const w = 1 - smooth(GO + 6, GO + 40, t), m = bite(Math.min(t, OFF)); q.B.swing([0, 0, 1], k * w * (.09 * Math.sin(t * .17) + .03 * Math.sin(t * .61)), m); for (const [n, f] of [['L', 0], ['R', 2.4]]) { q.B.bend('thigh' + n, [1, 0, 0], -k * w * (.22 + .42 * Math.sin(t * .30 + f))); q.B.bend('shin' + n, [1, 0, 0], k * w * (.38 + .36 * Math.sin(t * .30 + f - 1.1))) }
        q.B.look(m, .85 * k, 58); q.B.hand('L', m, { k }); q.B.hand('R', q.B.at('foreL', [0, -.10, .03]), { k: k * .92 })
      }
    },
    each(q, t, real) {
      q.world.stage.props?.flood?.dust(t < 72 ? 1 : (t >= 190 && t < GO + 6) || t >= HER ? .45 : .12, true)          // right at the wheels the air is clear, or he would hang there like a ghost
      if (g && t >= IN && t < GO && !g.jammed) g.jam(); if (g && t >= GO && g.jammed) g.spin(2.1)
      const line = [at[0], N[1] + .10, at[2]]; if (t >= GO && t < 330 && !P.on) { P.cut([[line, [0, 1, 0]], [q.B.h.body.where('root'), [1, 0, 0]]], [[[0, -1], [1, 1]], [[0, -1], [1, -1]]]); P.u.uEdge.value.set(0, .004, 0, 1); P.lines([1, 0]) } P.u.uSoak.value.w = P.on && wet(q) ? 1 : 0
      if (P.on && !P.free) { P.follow(); P.slide(1, q.B.h.body.where('root')) }
      if (t >= OFF && P.on && !P.free) { P.list.forEach((x, i) => { x.points = ['shin', 'foot', 'toe'].map((n) => x.at.clone().set(...q.B.h.body.where(n + ((i === 0) === (q.face > 0) ? 'L' : 'R')))); x.mid.set(0, 0, 0); for (const p of x.points) x.mid.addScaledVector(p, 1 / 3); x.at.copy(x.mid) }); P.push((i) => [[i ? -1.15 : -.50, -1.2, 2.5 - i * .4], [2.2 + i, .5, i ? 1.8 : -1.5]]) }
      for (const [x, z, v] of P.update(q.dt, FLOOR).slice(0, 2)) if (wet(q)) q.world.fx.blood?.({ at: [x, FLOOR + .08, z], dir: [0, 1, 0], power: Math.min(.6, v * .1) })
      K.t = (K.t || 0) - real; if (t > IN + 2 && t < OFF + 14 && K.t <= 0) { K.t = .08; const p = q.w([N[0], N[1] + .02, N[2] + .28]), hard = t >= GO; q.world.fx.sparks?.(p, [rnd(.7), hard ? 1 : .5, .9], hard ? 1.1 : .7, .1); if (hard && wet(q)) q.world.fx.blood?.({ at: p, dir: [rnd(.6), .8, 1], power: 1.1 }) }
    },
    stop() { P.hide(); g?.spin(1); home(); s.world.stage.props?.flood?.dust(1) },
    shots: [
      [0, face(s, [.95, -.10, .80], [.72, .02, .62], 33, 4)],
      // from the side she turns her face to, so that the leg is seen from the hip to the foot, and round toward her back until the wheels come into the picture
      [34, ({ u, r }) => { const c = [(a[0] + B[0]) / 2, 0, (a[1] + B[1]) / 2], k = ease(u) * .85 + r * .06; return cam(add(c, back(lerp(66, 46, k), lerp(2.5, 3.1, smooth(0, .7, k)), lerp(1.50, 1.02, k))), add(c, [d[0] * lerp(-.35, .1, k), lerp(1.36, 1.06, smooth(0, .7, k)), d[1] * lerp(-.35, .1, k)]), 40, 4 - 4 * k) }, 'both'],
      [72, ({ t, s: q }) => { const p = q.p('b', 'spine'), w = smooth(72, IN, t); return { ...go(cam(add(p, back(30, 2.7, .30)), add(p, [d[0] * .5, .05, d[1] * .5]), 42, 7), cam(add(p, back(16, 2.9, -.35)), add(p, [d[0] * .4, .1, d[1] * .4]), 44, -3), w), lamp: 1.7 } }],
      [IN, ({ u, r }) => ({ ...go(cam(C(-2.3, 1.45, -5.0), add(N, [-.05, -.58, 0]), 42, 4), cam(C(-2.5, 1.70, -5.9), add(N, [-.02, -.42, 0]), 40, 1), ease(u) + r * .02), lamp: 1.7 })],
      [152, ({ r }) => ({ ...cam(add(N, [-.95 + r * .10, .95, 1.30]), add(N, [-.02, -.22, .16]), 44, -10 + r * 3), lamp: 1.5 })],
      [190, ({ u, r }) => { const k = ease(u) + r * .02, p = s.p('a', 'chest'); return go(cam([S[0] + .55 * s.face * 0 + .30, 1.28, S[1] + 1.75], [p[0] - .45 * s.face * 1, 1.42, S[1] - 1], 40, 2, p), cam([S[0] + .22, 1.36, S[1] + 1.55], [p[0] - .42 * s.face, 1.50, S[1] - 1], 38, 0, p), k) }],
      [GO + 6, ({ u, r }) => ({ ...go(cam(C(-2.5, 1.35, -5.6), add(N, [0, -.35, 0]), 42, -4), cam(C(-2.75, 1.55, -5.9), add(N, [0, -.45, 0]), 42, 2), ease(u) + r * .03), lamp: 1.7 })],
      [OFF - 6, ({ t, r }) => { const f = Math.max(0, t - OFF) / 60, y = Math.max(-.12, N[1] - .55 - 1.1 * f - 4.2 * f * f), k = smooth(OFF, OFF + 40, t); return cam(C(-2.72 - k * .12, 1.55 - k * .20, -5.35 + k * .15 + r * .02), C(at[0] + .02 - k * .50, y, at[2] + .5 + k * 1.05), 44 + 6 * k, 3 - 3 * k) }],          // after the legs, down to the floor
      [HER, ({ u, r }) => { const p = [S[0], 1.2, S[1]]; return high(s, go(cam([p[0] + .30, 1.22, p[2] + 1.75], [p[0] - .42 * s.face, 1.42, p[2] - 1], 40, 0, p), cam([p[0] + .38, 1.26, p[2] + 2.25], [p[0] - .42 * s.face, 1.46, p[2] - 1], 38, 0, p), out(u) + r * .01), cam([p[0] + .20, 1.10, p[2] + 2.5 + r * .02], [p[0], 1.04, p[2]], 40, 0, p)) }],
    ],
    grade: [[0, { sat: 1, con: 1.02, vig: .36 }], [72, { exp: .92, sat: 1.05, con: 1.10, vig: .42 }, 'cut'], [190, { exp: 1, sat: 1.02, con: 1.05, vig: .38 }, 'cut'], [GO + 6, { exp: .90, sat: 1.08, con: 1.11, vig: .42 }, 'cut'], [HER, { exp: 1, sat: 1.04, con: 1.05, vig: .38 }, 'cut'], [404, { sat: 1.04, con: 1.03, vig: .38 }]],
    cues: [[2, (q) => q.feel('a', 'rage', .8)], [HIT - 1, (q) => { q.inkFor(.07) }], [HIT, (q) => { q.feel('a', 'neutral'); q.hit(add(q.p('a', 'footR'), [0, .05, 0]), 'heavy', 1); q.cue('whip'); q.kick(1.2); q.world.stage.crowd?.('gasp', 1) }], [IN, (q) => { q.cue('gears'); q.cue('jam'); q.world.director.quake(1); q.world.fx.sparks?.(q.w(add(N, [0, 0, .3])), [0, .6, 1], 1.4, .16) }], [GO, (q) => { q.cue('grind'); q.world.stage.crowd?.('gasp', 1) }], [262, (q) => { q.cue('gore'); q.world.director.quake(.6) }], [HER + 12, (q) => q.world.stage.crowd?.('cheer', 1)]],
  }
}

/* FURNACE. He lifts her by the throat into the falling steel. What he sets down is a casting; he knocks on it once */
function furnace(s) {
  s.x = clamp(s.x, -ROOM, ROOM); const L = (x) => (x - s.x) * s.face, C = (x, y, z) => [L(x), y, z], X = L(.12), Z = -10.2, h = s.B.h, K = s.kit, P = (K.skin ||= new Pieces(s.world, h, { count: 1 })), F = (K.steel ||= new Pieces(s.world, h, { count: 7, steel: true })), UP = 36, POUR = 100, BACK = 196, KNOCK = 250, BURST = 322, home = clearing(s.world, [-2.6, 2.8], [-7.5, -5]), E = 1.02
  return {
    len: 390, stay: true, wide: true, enter: 0, mood: 'finish', deep: .3, melt: 0,
    a: [[0, { take: 'taunt_chest', keys: [[0, 34], [UP, 50]], at: [0, 0, 40], melt: 0 }], [UP, { take: 'a_choke', keys: [[UP, 30], [52, 42], [80, 74], [POUR, 84]], at: [0, 0, 0], melt: 0 }], [POUR, { take: 'a_choke', keys: [[POUR, 84], [150, 100], [BACK, 112]], at: [X, Z + .92, 270], y: FLOOR, melt: 0 }], [BACK, { take: 'jab', keys: [[BACK, 4], [236, 10], [KNOCK, 17], [264, 24]], at: [.12, 0, 0], melt: 0 }], [276, { take: 'roar', keys: [[276, 2], [BURST, 14], [390, 34]], at: [-.18, .95, 96], melt: 0 }]],
    b: [[0, { take: 'stunned', keys: [[0, 18], [UP, 34]], at: [1.1, 0, 180], melt: 0 }], [UP, { take: 'v_strangle', keys: [[UP, 226], [58, 238], [POUR, 268]], at: [.85, 0, 180], melt: 0 }], [POUR, { take: 'v_strangle', keys: [[POUR, 268], [124, 290], [150, 300], [390, 300]], at: [X, Z, 90], melt: 0 }], [BACK, { take: 'v_strangle', keys: [[BACK, 300], [390, 300]], at: [E, 0, 180], melt: 0 }]],
    pace: [[0, 1], [UP, .9], [56, .8], [84, .8], [POUR, .8], [122, .55], [150, .5], [172, .7], [BACK, .8], [KNOCK - 6, .6], [KNOCK + 4, .7], [276, .9], [BURST - 4, .7], [BURST + 2, .22], [332, .5], [346, .85], [390, 1]], holds: [[KNOCK, .20], [BURST, .16]],
    fix(q, t) {
      if (t >= POUR && t < BACK) q.A.hand('R', C(.09, 1.84, -9.97), { k: 1 })          // the arm stretched out, so that she hangs in the stream itself
      if (t >= 50 && t < BACK) { const palm = q.A.at('handR', [.02, -.09, 0]), k = smooth(50, 60, t); q.B.hang('neck', add(palm, [t < POUR ? .05 : 0, .015, t < POUR ? 0 : -.05]), [.03, .02, 0], t < POUR ? k : 1); if (t < 128) { const w = q.A.at('foreR', [0, -.20, 0]); q.B.hand('R', add(w, [0, 0, .04]), { k: k * .95 }); q.B.hand('L', add(w, [0, .02, -.05]), { k: k * .95 }) } if (t >= POUR) q.A.look(q.B.at('head'), .85, 62) }
      if (t >= BACK) { const low = Math.min(q.B.at('footR')[1], q.B.at('footL')[1]); q.B.shift([0, .085 - low, 0]); const k = smooth(KNOCK - 10, KNOCK, t) * (1 - smooth(KNOCK + 5, KNOCK + 16, t)); if (k > 0) q.A.hand('L', add(q.B.at('head'), [-.15, .06, .02]), { k }) }
    },
    each(q, t, real) {
      const U = F.u, hot = (a, b = 0, y = -99) => U.uHeat.value.set(a, b, y, F.scale), W = (n) => q.B.h.body.where(n), top = W('head')[1] + .22, low = Math.min(W('footR')[1], W('footL')[1]) - .12, front = lerp(top + .08, low, smooth(112, 170, t)), over = [[W('root')[0], front + .02, Z], [0, 1, 0]]          // tongues of steel run ahead of the front, what is under them still burns
      if (t >= 111 && t < BACK) { if (!F.on) { P.cut([over], [[[0, -1]]]); F.cut([], [[]]) } P.follow(); F.follow(); P.slide(0, over[0]); P.u.uSoak.value.set(.012, .008, .006, 1); hot(lerp(1.04, .80, smooth(140, BACK, t)), (K.run = (K.run || 0) + q.dt), front) }
      if (t >= BACK && t < BURST && K.whole !== q.key) { K.whole = q.key; P.hide(); F.cut([], [[]]); K.wait = 2 } if (t >= BACK && K.wait > 0) { F.follow(); if (--K.wait === 0) { F.cut(CUTS(h), PARTS); F.lines([0, 0, 0, 0, 0]) } }          // whole until the new pose stands, then ready to break
      const warm = t < 111 ? 0 : t < BACK ? smooth(111, 150, t) : .55 * (1 - smooth(BACK, KNOCK - 10, t)); if (warm > .02) { const p = W('chest'); q.world.fx.lamp?.([p[0], p[1] - .05, p[2]], [1, .46, .13], 5.5 * warm, 4.5) }          // what glows like this lights whoever stands next to it
      if (t >= BACK) { hot(lerp(.66, .13, smooth(BACK, KNOCK - 6, t) ** .7)); const c = smooth(KNOCK, KNOCK + 24, t); F.lines([c, c, c, c, c]); U.uEdge.value.set(c * (1 - .8 * smooth(BURST + 14, BURST + 50, t)), .0045, 1, lerp(.35 + .75 * smooth(286, BURST, t), .62, smooth(BURST + 6, 390, t))) }
      if (t >= BURST && !F.free) { if (!F.on) F.cut(CUTS(h), PARTS); const m0 = W('spine'); F.push((i, m) => { const v = sub(m, m0), l = Math.hypot(...v) || 1; return [[v[0] / l * 3.3 - .5 * q.face, 1.9 + v[1] * 2.6, v[2] / l * 2.8 + (i % 2 ? .8 : -.6)], [(i - 3) * 1.7, i % 2 ? 2 : -2, (3 - i) * 1.3]] }) }
      for (const [x, z, v] of F.update(q.dt, 0, .06).slice(0, 2)) q.world.fx.sparks?.([x, .05, z], [0, 1, 0], Math.min(1, v * .2), .08)
      K.t = (K.t || 0) - real; if (t > 108 && t < BACK && K.t <= 0) { K.t = .1; q.world.fx.sparks?.([.12, Math.min(top, front + .15), Z + .06], [rnd(.8), .9, .8], .8, .1) } if (t >= BACK && t < BURST && K.t <= 0) { K.t = .5; const p = W('chest'); q.world.fx.steam?.([p[0], p[1] + .3, p[2]], [0, 1, 0], { amount: .22, seconds: .3, size: .5 }) }
    },
    start(q) { K.whole = null; K.wait = 0; K.run = 0; q.world.stage.props?.furnace?.heat?.(1) }, stop(q) { P.hide(); F.hide(); home(); q.world.stage.props?.furnace?.heat?.(0) },
    shots: [
      [0, face(s, [.95, -.30, .95], [.74, -.16, .76], 34, -5)], [UP, ({ t }) => flow([[UP, cam([.35, 1.15, 3.1], [.45, 1.20, 0], 38, 0)], [84, cam([.85, .55, 2.8], [.50, 1.45, 0], 44, -5)], [POUR, cam([.95, .5, 2.7], [.50, 1.50, 0], 44, -6)]], t), 'both'],
      [POUR, ({ u, r }) => ({ ...go(cam(C(2.35, .85, -8.75), C(-.02, 1.28, -9.72), 47, 4 * s.face), cam(C(2.05, 1.05, -8.9), C(.0, 1.42, -9.78), 43, 0), ease(u) + r * .015), lamp: .3 })],
      [150, ({ u, r }) => { const p = s.p('b', 'head', [0, .05, 0]); return { ...go(cam(add(p, [L(.12 + .75) - X, -.05, 1.35]), add(p, [0, -.16, 0]), 40, -5), cam(add(p, [L(.12 + .55) - X, .06, 1.15]), add(p, [0, -.10, 0]), 36, -1), ease(u) + r * .02), lamp: .2 } }],
      [BACK, ({ u, r }) => go(cam([.50, 1.30, 3.2], [.60, 1.10, 0], 36, 0), cam([.60, 1.42, 2.4], [.62, 1.30, 0], 32, 0), ease(u) + r * .02), 'both'],
      [276, ({ u, r }) => go(cam([.50, .95, 3.9], [.42, 1.16, .3], 38, 2), cam([.58, 1.0, 3.6], [.42, 1.18, .3], 37, 0), ease(u) + r * .01), 'both'],
      [346, ({ u, r }) => high(s, go(cam([.5, .85, 4.2], [.4, 1.08, 0], 36, 0), cam([.45, .98, 4.7], [.4, 1.05, 0], 34, 0), out(u) + r * .01), cam([.52, .95, 5.9 + r * .02], [.46, .42, 0], 44))],
    ],
    // An arm's length from the stream it is many times brighter than in the ring. The lens closes there, or the steel goes white and the hall behind it milky
    grade: [[0, { sat: 1, con: 1.02, vig: .36 }], [POUR, { exp: .65, sat: 1.06, con: 1.10, vig: .34 }, 'cut'], [150, { exp: .60, sat: 1.06, con: 1.10, vig: .34 }, 'cut'], [BACK, { sat: 1, con: 1.02, vig: .36 }, 'cut']],
    cues: [[50, (q) => { q.cue('hook'); q.feel('b', 'fear') }], [84, (q) => q.world.stage.crowd?.('gasp', 1)], [112, (q) => { q.cue('blaze'); q.world.director.quake(.4) }], [BACK, (q) => q.cue('silence')], [KNOCK, (q) => { q.cue('bell', .9); q.kick(.35) }], [BURST, (q) => { q.cue('burst'); q.world.director.quake(1.1); q.kick(1); const p = q.p('b', 'chest'); q.world.fx.hit?.({ x: q.w(p)[0], y: p[1], z: p[2], dir: q.face, kind: 'solid', power: .9, who: q.foe, what: 'steel', scene: 'furnace' }) }], [356, (q) => q.world.stage.crowd?.('cheer', 1)]],
  }
}

/* BONEBREAKER. Two blows with a look inside. The second one, an uppercut, sends her over the rope onto the anvil of the drop hammer, and his boot shakes the latch loose */
function breaker(s) {
  s.x = clamp(s.x, -ROOM, ROOM); const ram = s.world.stage.props?.hammer, L = (x) => (x - s.x) * s.face, C = (x, y, z) => [L(x), y, z], top = ram?.at || [3.15, 1.66, -7.5], T = [L(top[0]), top[1] + .13, top[2] + .06], home = clearing(s.world, [top[0] - 2.4, top[0] + 2.2], [-7.4, -5]), K = s.kit, P = (K.arms ||= new Pieces(s.world, s.B.h, { count: 2 })), slim = () => 1 - wide(s)          // slim: 1 on an upright screen
  const ONE = 54, TWO = 122, FLY = 138, LAND = 186, STAMP = 224, BLOW = STAMP + 39, LAST = BLOW + 52, SX = top[0] - 1.2, FRONT = top[2] + .57          // FRONT: the front of the ram
  const Q = pair(s.A.h.anim, s.B.h.anim, 'brutal', HIS.brutal, { from: 26, at: [-.55, 0], aim: 40 }), up = (turn) => pair(s.A.h.anim, s.B.h.anim, 'uppercut', HIS.uppercut, { from: 16, at: [0, 0], aim: 34, turn })
  const U = (() => { const u = up(0), a = u.v(36), b = u.v(58), d = Math.atan2(T[2] - a[1], T[0] - a[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]); return up(clamp(Math.atan2(Math.sin(d), Math.cos(d)) / RAD, -34, 34)) })(), V0 = U.v(37), fly = unit([T[0] - V0[0], 0, T[2] - V0[1]]); let from = null          // both are turned so that the blow drives her toward the hammer
  return {
    len: 420, stay: true, wide: true, enter: 0, mood: 'finish', deep: .3, melt: 0,
    a: [[0, { take: 'roar', keys: [[0, 132], [28, 146]], at: [0, 0, 40], melt: 0 }], [28, Q.A([[28, 26], [ONE, 39], [86, 56]], { melt: 0 })], [86, U.A([[86, 16], [110, 29], [TWO, 33.6], [FLY, 36.5], [156, 42], [LAND, 58]], { melt: 0 })], [LAND + 8, { take: 'stomp', keys: [[LAND + 8, 6], [STAMP - 12, 18], [STAMP, 28], [STAMP + 32, 36], [420, 54]], at: [L(SX), -3.4, 90], melt: 0 }], [LAST, { take: 'win_box', keys: [[LAST, 8], [420, 62]], at: [L(SX + .1), -3.3, 84], melt: 0 }]],
    b: [[0, { take: 'stunned', keys: [[0, 18], [28, 30]], at: [1.2, 0, 180], melt: 0 }], [28, Q.V([[28, 26], [ONE, 39], [86, 56]], { melt: 0, way: (t) => [.05 + .10 * smooth(ONE - 3, ONE + 1, t), 0] })], [86, U.V([[86, 16], [110, 29], [TWO, 33.6], [FLY, 36.5], [160, 45], [LAND - 2, 57], [LAND + 12, 70], [LAND + 30, 84], [420, 96]], { melt: 0 })]],
    pace: [[0, 1], [28, .95], [48, .5], [ONE, .10], [62, .22], [74, .9], [112, .9], [118, .5], [TWO, .10], [131, .20], [FLY, .5], [146, .75], [LAND - 8, .75], [LAND, .4], [LAND + 10, .9], [STAMP, .8], [BLOW - 14, .8], [BLOW - 4, .45], [BLOW, .35], [BLOW + 8, .7], [LAST, .8], [420, 1]], holds: [[ONE, .24], [TWO, .26], [LAND, .12], [STAMP, .08], [BLOW, .24]],
    fix(q, t) {
      if (t < 86) knee(q, smooth(43, 51, t) * (1 - smooth(60, 74, t)))
      if (t >= 86 && t < FLY) { const k = smooth(TWO - 7, TWO - .5, t) * (1 - smooth(TWO + 2, TWO + 9, t)); if (k > 0) q.A.hand('R', add(q.B.at('head'), [-.05, -.10, .03]), { k }) }
      if (t < FLY) { from = null; return } from ||= q.B.at('spine'); const u = clamp((t - FLY) / (LAND - FLY)), down = smooth(LAND - 2, LAND + 16, t)
      const at = u < 1 ? [lerp(from[0], T[0], u), lerp(from[1], T[1], u) + 3.9 * u * (1 - u), lerp(from[2], T[2], u)] : T; q.B.hang('spine', at); q.B.swing([0, 1, 0], Math.PI * ease(clamp(u * 1.15)), at)          // she turns in the air and comes down on her back, head and arms toward us
      if (down > 0) for (const [n, k] of [['L', -1], ['R', 1]]) q.B.hand(n, [T[0] + .30 * k + .03 * Math.sin(t * .09 + k), lerp(T[1] - .02, T[1] - .34, smooth(LAND + 4, LAND + 24, t)), FRONT + .14], { k: down })          // her arms hang over the edge of the anvil
    },
    each(q, t, real) {
      const b = q.body('b'), one = smooth(ONE - 4, ONE + 1, t) * (1 - smooth(70, 80, t)), two = (t < TWO + 1 ? 0 : 1) * (1 - smooth(FLY - 4, FLY, t)), x = Math.max(one, two); if (x > 0 || K.x > 0) b.xray?.(x, t < 104 ? 'chest' : 'head'); K.x = x
      if (t >= ONE && !K.one) { K.one = true; b.crack?.('chest', 1) } if (t >= TWO && !K.two) { K.two = true; b.crack?.('head', .45) }
      if (ram && t >= 28 && !K.up) { K.up = true; ram.lift() } if (ram && t >= STAMP && K.up !== 'gone') { K.up = 'gone'; ram.drop() }
      // what lies under the ram is gone, what hangs over the edge falls to the floor
      if (t >= BLOW && !P.on && !P.free) { const c = (x) => [top[0] + x, top[1], FRONT]; P.cut([[c(0), [0, 0, 1]], [c(-.15), [1, 0, 0]], [c(.15), [1, 0, 0]]], [[[0, 1], [1, -1]], [[0, 1], [2, 1]]]); P.u.uEdge.value.set(0, .004, 0, 1); P.push((i) => [[i ? .4 : .05, -2.1, i ? .35 : .95], [3.4 - i, rnd(.8), i ? -2.6 : 1.6]]); if (wet(q)) P.u.uSoak.value.w = 1 }
      K.t = (K.t || 0) - real; if (t > BLOW && t < BLOW + 30 && K.t <= 0 && wet(q)) { K.t = .05; const k = 1 - (t - BLOW) / 34; q.world.fx.blood?.({ at: [top[0] + rnd(.5), top[1] - .03, FRONT + .03], dir: [rnd(.5), .3 * k, 1], power: 1.1 * k }) }          // it runs out from under the ram
      for (const [px, pz, v] of P.update(q.dt, FLOOR).slice(0, 2)) if (wet(q)) q.world.fx.blood?.({ at: [px, FLOOR + .08, pz], dir: [0, 1, 0], power: Math.min(.6, v * .1) })
    },
    start() { K.up = K.one = K.two = false; K.x = 0 }, stop(q) { P.hide(); q.body('b').group.visible = true; q.body('b').xray?.(0); home(); if (ram && K.up === true) ram.drop() },
    shots: [
      [0, face(s, [.95, -.34, .95], [.74, -.20, .76], 34, 5)], [28, ({ t, s: q, r }) => { const c = q.p('b', 'chest'); return go(cam([c[0] - .6, 1.05, 3.2], [c[0] - .25, 1.10, 0], 38, 2), cam([c[0] - .15, 1.05, 2.15], add(c, [-.12, -.02, 0]), 36, -4), smooth(30, ONE, t) + r * .01) }, 'both'],
      [ONE + 1, ({ t, u, s: q, r }) => { const c = q.p('b', 'chest'); const k = smooth(66, 84, t); return { ...go(go(cam(add(c, [.30, .06, 1.15]), add(c, [-.02, -.04, 0]), 34, 7), cam(add(c, [.10, .0, .95]), add(c, [0, -.05, 0]), 32, 2), ease(u) + r * .01), cam(add(c, [.05, .20, 3.0]), add(c, [-.15, .28, 0]), 38, -2), k), lamp: .8 * (1 - k) } }],
      [86, ({ t, r }) => { const w = slim(); return go(cam([.75, .60, 2.9 + 1.5 * w], [.55, 1.05, 0], 40, -6), cam([.85, .80, 2.15 + 1.4 * w], [.75, 1.25, 0], 38, 3), smooth(90, TWO, t) + r * .01) }, 'both'],
      // from under his arm: the fist drives into the jaw
      [TWO + 1, ({ u, s: q, r }) => { const c = q.p('b', 'head', [.02, .04, 0]), a = q.p('a', 'waist'), w = Math.atan2(a[2] - c[2], a[0] - c[0]) - .58, d = [Math.cos(w), 0, Math.sin(w)], from_ = (k, y) => add(c, [d[0] * k, y, d[2] * k]); return { ...go(cam(from_(1.12, -.12), add(c, [0, -.04, 0]), 34, -7), cam(from_(.92, -.02), add(c, [0, .02, 0]), 33, -2), ease(u) + r * .01), lamp: .8 } }],
      // on the line of her flight: she goes away from us, over the rope, to the hammer that waits
      [FLY, ({ t, s: q, r }) => { const p = q.p('b', 'spine'), u = smooth(FLY, LAND, t), on = (k, y) => [V0[0] + fly[0] * k, y, V0[1] + fly[2] * k]; return go(cam(on(-3.3, .72), mix3(p, T, .15), 46, 4), cam(on(1.7, 1.25), mix3(p, T, .5), 34, -1), u + r * .01) }],
      [LAND - 1, ({ u, r }) => go(cam(C(top[0] - .85, 1.50, -4.95), add(T, [0, .10, .2]), 42, 5), cam(C(top[0] - .70, 1.42, -5.15), add(T, [0, .02, .2]), 40, 2), out(u) + r * .02)],
      [LAND + 14, ({ u, r }) => { const f = C(SX, .1, -3.4); return { ...go(cam([f[0] + .75, .20, f[2] + 1.6], [f[0], .42, f[2] + .1], 40, -4), cam([f[0] + .60, .14, f[2] + 1.35], [f[0], .30, f[2] + .1], 40, 0), ease(u) + r * .02), lamp: .12 } }],
      [STAMP + 8, ({ t, r }) => go(cam(C(top[0] - .60, 1.28, -5.00), add(T, [0, .55, 0]), 46, 3), cam(C(top[0] - .42, 1.34, -5.30), add(T, [0, .08, .1]), 38, 0), smooth(STAMP + 8, BLOW - 2, t) + r * .02)],
      // what hung over the edge comes down in front of us
      [BLOW + 8, ({ u, r }) => { const x = top[0] - .42 * slim(); return { ...go(cam(C(x - .75, FLOOR + .22, -4.75), C(x, .62, -6.7), 42, -3), cam(C(x - .62, FLOOR + .20, -4.95), C(x + .02, FLOOR + .30, -6.3), 38, 0), ease(clamp(u * 1.9)) + r * .02), lamp: .25 } }],
      [LAST, ({ u, r }) => { const f = C(SX + .1, 1.2, -3.3), o = .40 * s.face * wide(s); return go(cam([f[0] + .3, .85, f[2] + 2.6], [f[0] + o, 1.45, f[2] - 1], 44, 1, f), cam([f[0] + .35, .95, f[2] + 3.2], [f[0] + o, 1.58, f[2] - 1], 42, 0, f), out(u) + r * .01) }],
    ],
    grade: [[0, { sat: 1, con: 1.02, vig: .36 }], [ONE, { sat: .72, con: 1.04, vig: .42 }], [80, { sat: 1, con: 1.02, vig: .36 }], [TWO, { sat: .72, con: 1.04, vig: .42 }], [FLY, { sat: 1, con: 1.02, vig: .36 }], [BLOW, { sat: 1.05, con: 1.03, vig: .38 }]],
    cues: [
      [ONE, (q) => { q.hit(q.p('b', 'spine', [.1, .05, 0]), 'heavy', .9); q.cue('snap'); q.kick(1); q.feel('b', 'pain') }], [TWO, (q) => { q.hit(q.p('b', 'head', [.06, -.06, 0]), 'heavy', .9); q.cue('snap'); q.kick(1); q.feel('b', 'pain') }], [FLY, (q) => { q.cue('whip'); q.world.stage.crowd?.('gasp', 1) }],
      [LAND, (q) => { q.cue('press', 2); q.world.director.quake(1); q.world.fx.sparks?.(q.w(add(T, [0, -.12, .25])), [0, .8, 1], 1, .1); q.world.fx.steam?.(q.w(add(T, [0, -.05, .15])), [0, 1, .2], { amount: .9, seconds: 1.1, size: 1 }) }], [STAMP, (q) => { const p = q.p('a', 'footR'); q.cue('stomp'); q.cue('latch'); q.world.director.quake(1); q.world.fx.dust({ x: q.w(p)[0], z: p[2], dir: 0, power: .7, kind: 'land' }) }],
      [BLOW, (q) => { q.cue('boom'); q.cue('gore'); q.world.director.quake(1.8); const w = q.w(T); for (let i = 0; i < 9; i++) if (wet(q)) q.world.fx.blood?.({ at: [w[0] + (i - 4) * .11, w[1] - .10, FRONT + .04], dir: [(i - 4) * .3, .35 + .1 * (i % 3), 1], power: 1.4 }); q.world.fx.sparks?.([w[0], w[1] - .1, FRONT + .04], [0, .5, 1], 1.4, .2); q.world.fx.steam?.([w[0], w[1], FRONT], [0, .6, 1], { amount: 1, seconds: 1.4, size: 1.3 }) }], [LAST + 8, (q) => q.world.stage.crowd?.('cheer', 1)],
    ],
  }
}

export const FINISH = { cuts, gears, furnace, breaker }
