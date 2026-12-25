// Mako's finisher FURNACE. The chain bites round an ankle and he walks to the fire without looking back. In they go; one hand comes out again, then his boot, then a ton of iron door.
// Somebody beats on the glass. Then the crane draws what is left out of the sand: a steel casting. He rings it like a bell, flicks it with one finger, and it bursts.
import { cam, go, ease, out, into, follow, wide } from './shots.js'
import { lerp, smooth, add, sub, mix3, len, clamp, RAD } from '../math.js'
import { Chain } from './props.js'
import { Porthole, Crane, stand, clearing } from './machines.js'
import { piecesOf } from './pieces.js'
import { walk } from './track.js'

const X = 1.05, DRAG = 50, FIRE = 138, LETGO = 188, OUT = 196, BOOT = 220, GLASS = 250, CAST = 326, COLD = 388, RING = 468, RING2 = 494, FLICK = 526
const AT = [5.5, 1.75, -9.6], TURN = -24, LOW = -.45, DECK = .35, PIN = 'shinR'          // DECK: the steel plate in front of the furnace of the hall
// who beats where on the glass: frame, x, y, turn, which hand
const BEATS = [[256, -.12, .06, .22, 0], [262, .12, .09, -.18, 1], [270, -.07, .13, .05, 0], [275, .14, -.01, -.30, 1], [285, -.13, -.02, .28, 0], [299, .05, .05, -.08, 1]]

export function furnace(s) {
  const kit = s.kit, chain = kit.chain ||= new Chain(s.world.scene, { links: 88, size: .062, wire: .0092 }), port = kit.port ||= new Porthole(.30), flask = kit.flask ||= new Crane(), P = piecesOf(s.B.h), gore = s.gore, big = s.foe === 'mako' ? 1.12 : 1, props = s.world.stage.props || {}, oven = Number.isFinite(props.furnace?.at?.x) ? props.furnace : null, crane = Number.isFinite(props.crane?.hook?.x) ? props.crane : null
  chain.hide(); chain.mesh.material.color.set(0x9a968e); let room = null, back = () => {}, shut = false, burst = false, beat = 0, leaf = null; const claw = {}
  // places at the furnace: u to the right along the door, y up, v out into the hall
  const Y = TURN * s.face, c = Math.cos(Y * RAD), n = Math.sin(Y * RAD), at = (u, y, v) => [u * c + v * n, y, AT[2] - u * n + v * c], ga = (u, v, h) => { const p = at(u, 0, v); return [p[0], p[2], h - Y] }, gb = (u, v, h) => { const p = at(u, 0, v); return [p[0], p[2], h + Y] }, right = [c, 0, -n], free = (u, y, v) => at(u * s.face, y, v)          // free: the hall is not mirrored with the scene, so where the lens has room does not change with the side
  const track = (k) => [-.20 + .10 * Math.sin(k * 3), -.95 - 2.55 * k], pull = (t) => clamp((t - DRAG) / 88), HOOK = [1.0, 0, -.6], OUTSIDE = [.26, 0, .26], UP = 2.33 * big, DOWN = .27, rise = (t) => lerp(.53, UP, ease((t - CAST) / 62)) - DOWN * ease((t - 440) / 26)
  const hook = (q) => { if (crane) return [(crane.hook.x - q.x) * q.face, crane.hook.y - .13, crane.hook.z]; const k = ease((q.t - 392) / 56); return [lerp(HOOK[0], OUTSIDE[0], k), rise(q.t) - .13, lerp(HOOK[2], OUTSIDE[2], k)] }
  // the ankle: two turns of chain above the boot
  const RX = .066, RZ = .066, TURNS = 2.4, ROUND = Math.PI * 2 * RX, wrap = (q, u) => { const a = (60 + 360 * u) * RAD; return q.B.at(PIN, [Math.cos(a) * RX - .004, -.30 * big - u * .020, Math.sin(a) * RZ]) }
  function links(q, t) {
    const hand = q.A.at('handR', [0, -.09, -.02]); let fn, long
    if (t >= CAST) { const h = hook(q), w = mix3(q.B.at('handR', [0, .02, 0]), q.B.at('handL', [0, .02, 0]), .5), T = .10; long = T + 1.5; fn = (x) => { if (x < T) return mix3(h, add(w, [0, .06, 0]), x / T); const u = (x - T) / .52, a = u * Math.PI * 2; return add(w, [Math.cos(a) * .085, .05 - u * .035, Math.sin(a) * .062]) } }
    else if (t < 9) { const a = (-100 - Math.max(0, t) ** 1.4 * 11) * RAD, o = smooth(0, 7, t); long = .15 + 1.1 * o; fn = (x) => { const b = a + x * .6 * o; return [hand[0] + Math.cos(b) * x, Math.max(.03, hand[1] + Math.sin(b) * x), hand[2] + .1 * Math.sin(x * 2)] } }
    else {
      const first = wrap(q, 0), D = len(sub(first, hand)), fly = smooth(9, 16, t), round = clamp((t - 15) / 5), loose = (1 - smooth(15, 21, t)) * .22, F = Math.max(D, D + (t > 24 ? .10 : 0)), sag = t > FIRE ? 0 : .30 * Math.sqrt(Math.max(0, F * F - D * D)); long = F * lerp(.5, 1, fly) + round * ROUND * TURNS
      fn = (x) => { if (x > F) return wrap(q, (x - F) / ROUND); const u = x / F, p = mix3(hand, first, u), e = Math.sin(Math.PI * u); return [p[0], Math.max(.03, p[1] + Math.sin(u * 9 - t * .9) * loose * e - sag * e + Math.sin(u * 23 + t * 2.3) * .012 * e), p[2] + Math.cos(u * 7 - t * .7) * loose * .6 * e] }
    }
    chain.along((x) => q.w(fn(x)), long); q.body('a').chain?.(false)          // it is off his forearm while it swings
  }
  const stride = (p, f, k) => { const w = Math.cos(p * Math.PI * 2) * .02, o = f === 'L' ? 1 : -1; return { root: [.04, -.13 - w, 0], turn: [o * 6 * Math.cos(p * Math.PI) - 14, 20, 0], waist: [0, 6, 0], chest: [-8, 8, 0], neck: [0, -12, 0], head: [6, -4, 0], aR: [.92, -40, 150, 40], hR: ['fist', 60, 0, 0], aL: [.84, -62 + 14 * o * Math.cos(p * Math.PI), -20 * o, 50], hL: ['fist', 40, 0, 0] } }
  const HANG = { aL: [.94, 74, -30, 40], hL: ['relax', 20, 0, 0], aR: [.94, 78, 34, 40], hR: ['relax', 20, 0, 0] }, PRAY = { aL: [.985, 84, 10, 40], hL: ['cup', 40, 0, 0], aR: [.985, 84, -10, 40], hR: ['cup', 40, 0, 0] }
  const lying = { tip: 90, waist: [0, -12, 0], chest: [0, -20, 0], neck: [0, -30, 0], head: [0, -34, 0], kL: [.94, -94, -6, 40, 10], kR: [.985, -90, 4, 60, 4] }
  return {
    len: 576, stay: true, near: X, room: [-.8, 1.9], enter: .45, leave: .5, melt: 10, wide: true, moveAt: FIRE, stand: () => AT[0],
    a: { loose: 1, keys: [
      [0, { root: [-.02, -.24, 0], turn: [62, 6, 0], aR: [.94, -30, 150, 40], hR: ['fist', 30, 0, 0], aL: [.78, -6, 0, 56], hL: ['fist', 58, 0, 0] }],
      [5, { root: [.02, -.18, 0], turn: [44, 0, 0], chest: [6, -4, 0], aR: [.95, 80, 96, 40], pL: [.44, -.16, 16, 0, 0, 20], pR: [-.38, .2, 60, 0, 20, 20] }, 'lin'],
      [11, { root: [.14, -.26, 0], turn: [4, 26, 0], waist: [-8, 6, 0], chest: [-24, 10, 0], neck: [0, -12, 0], head: [12, 10, 0], aR: [1, -30, 4, 60], hR: ['fist', 40, 0, 0], aL: [.86, -20, -130, 40], pL: [.54, -.16, 14, 0, 0, 24], pR: [-.44, .2, 48, 0, 52, 14] }, 'whip'],
      [20, { root: [.10, -.28, 0], turn: [12, 20, 0], chest: [-14, 8, 0], aR: [.96, -26, 14, 60] }, 'io'],
      [27, { root: [-.18, -.30, 0], turn: [80, -14, 0], waist: [6, -4, 0], chest: [24, -6, 0], neck: [0, 6, 0], head: [-4, 10, 0], aR: [.80, 4, 158, 70], aL: [.70, 10, 60, 60], hL: ['fist', 60, 0, 0], pL: [.46, -.16, 18, 0, -8, 18], pR: [-.46, .2, 64, 0, 0, 28] }, 'whip'],
      [38, { root: [-.12, -.24, 0], turn: [70, 6, 0], waist: [2, 4, 0], chest: [12, 4, 0], neck: [0, -6, 0], head: [10, 10, 0], aR: [.90, -36, 130, 50], aL: [.80, -50, 30, 50], hL: ['fist', 40, 0, 0], pL: [.40, -.16, 18, 0, 0, 20], pR: [-.42, .2, 64, 0, 0, 24] }, 'io'],
      ...walk({ from: DRAG, to: FIRE - 1, steps: 5, wide: .13, lift: .06, roll: 24, mid: true, first: 'L', path: track, pose: stride }).map((k, i) => (i ? k : [k[0], k[1], 'cut'])),
      // in front of the fire, seen from inside it
      [FIRE, { go: ga(-.06, 1.10, -90), root: [0, -.10, 0], turn: [-6, -2, 0], waist: [0, 0, 0], chest: [-8, -4, 0], neck: [0, 0, 0], head: [16, 4, 0], aR: [.97, 62, 24, 40], hR: ['fist', 0, 0, 0], aL: [.86, -60, -40, 50], hL: ['fist', 40, 0, 0], pL: [.16, -.26, -10, 0, 0, 14], pR: [-.12, .24, 14, 0, 0, 14] }, 'cut'],
      [164, { root: [0, -.08, 0], turn: [-10, -6, 0], chest: [-12, -8, 0], head: [22, 10, 0], aR: [.98, 70, 26, 40] }, 'io'],
      [177, { root: [-.14, -.18, 0], turn: [-34, -10, 0], waist: [-6, -4, 0], chest: [-22, -8, 0], head: [30, 0, 0], aR: [.98, 40, 100, 40], aL: [.94, -10, -20, 50], hL: ['spread', 0, 0, 0], pL: [.30, -.26, -8, .03, -8, 16], pR: [-.22, .24, 26, 0, 0, 26] }, 'io'],
      [LETGO, { root: [.24, -.18, 0], turn: [30, 24, 0], waist: [6, 8, 0], chest: [22, 12, 0], neck: [0, -16, 0], head: [-14, -4, 0], aR: [1, 24, -6, 40], hR: ['spread', 0, 30, 0], aL: [.90, -30, -120, 40], pL: [.44, -.24, -8, 0, 0, 26], pR: [-.30, .24, 16, 0, 56, 14] }, 'whip'],
      [OUT - 1, { root: [.26, -.20, 0], turn: [34, 28, 0], aR: [.96, -6, -20, 40] }, 'out'],
      // outside: whoever comes out again meets his boot
      [OUT, { go: ga(.86, .69, -136), root: [0, -.10, 0], turn: [20, 2, 0], waist: [0, 2, 0], chest: [6, 2, 0], neck: [0, -4, 0], head: [0, 8, 0], aL: [.80, -40, -30, 60], hL: ['fist', 60, 0, 0], aR: [.84, -50, 60, 50], hR: ['fist', 60, 0, 0], pL: [.18, -.18, 10, 0, 0, 14], pR: [-.20, .18, 40, 0, 0, 16] }, 'cut'],
      [210, { root: [-.02, -.12, 0], turn: [10, -2, 0], head: [6, 14, 0], pR: [-.22, .18, 40, 0, 20, 18] }, 'io'],
      [215, { root: [-.04, -.04, 0], turn: [-20, -16, 0], waist: [-4, -6, 0], chest: [-8, -8, 0], neck: [0, 14, 0], head: [14, 14, 0], aL: [.86, -30, -70, 50], aR: [.90, -30, 80, 50], kR: [.62, 0, 6, 20, 20] }, 'in'],
      [BOOT, { root: [.10, -.05, 0], turn: [-40, -24, 0], waist: [-6, -8, 0], chest: [-10, -8, 0], head: [30, 20, 0], kR: [.99, -2, 0, 0, 4], pL: [.14, -.12, 24, 0, 10, 6] }, 'whip'],
      [226, { root: [.10, -.05, 0], turn: [-42, -24, 0], kR: [.98, -3, 0, 0, 4] }, 'out'],
      [240, { root: [0, -.12, 0], turn: [20, 4, 0], waist: [0, 2, 0], chest: [4, 2, 0], neck: [0, -4, 0], head: [0, 0, 0], pR: [-.18, .18, 40, 0, 0, 16], pL: [.18, -.18, 10, 0, 0, 16], aL: [.80, -50, -30, 50], aR: [.84, -56, 60, 50] }, 'io'],
      // his ear at the door
      [GLASS, { go: ga(-.80, .80, 0), root: [0, -.12, 0], turn: [-4, 10, -6], waist: [0, 2, 0], chest: [-6, 4, -4], neck: [0, 0, 0], head: [10, 6, -8], aL: [.70, 40, -46, 60], hL: ['flat', 0, -30, 0], aR: [.90, -78, 40, 40], hR: ['relax', 40, 0, 0], pL: [.16, -.14, -8, 0, 0, 14], pR: [-.22, .18, 24, 0, 0, 12] }, 'cut'],
      [282, { turn: [-6, 12, -8], head: [4, 10, -14] }, 'io'], [303, { head: [6, 12, -16] }, 'io'], [CAST - 1, { turn: [0, 6, -4], head: [30, 2, -4] }, 'io'],
      // the cast is drawn, he comes to look at his work
      [CAST, { go: [-2.3, .90, -8], root: [0, -.12, 0], turn: [40, 4, 0], waist: [0, 0, 0], chest: [0, 0, 0], neck: [0, 0, 0], head: [10, 8, 0], aL: [.90, -74, -10, 40], hL: ['fist', 40, 0, 0], aR: [.90, -78, 60, 40], pL: [.14, -.18, 12, 0, 0, 12], pR: [-.16, .18, 40, 0, 0, 12] }, 'cut'],
      ...walk({ from: COLD + 2, to: 454, steps: 4, wide: .13, lift: .06, roll: 22, mid: true, first: 'L', path: (k) => [-2.3 + 2.14 * k, .90 - .70 * smooth(0, 1, k)], pose: (p, f) => ({ root: [.02, -.11, 0], turn: [(f === 'L' ? 1 : -1) * 8 * Math.cos(p * Math.PI) + 6, 6, 0], waist: [0, 2, 0], chest: [0, 0, 0], neck: [0, -2, 0], head: [-2, 12, 0], aL: [.88, -78 + (f === 'L' ? 14 : -14) * Math.cos(p * Math.PI), -10, 40], hL: ['fist', 40, 0, 0], aR: [.88, -78 - (f === 'L' ? 14 : -14) * Math.cos(p * Math.PI), 40, 40], hR: ['fist', 40, 0, 0] }) }),
      [462, { root: [0, -.12, 0], turn: [36, -2, 0], chest: [8, -2, 0], neck: [0, 0, 0], head: [-6, 10, 0], aR: [.60, 14, 60, 70], hR: ['fist', 60, 0, 0], aL: [.84, -70, -20, 50] }, 'io'],
      [RING, { root: [.05, -.13, 0], turn: [14, 4, 0], chest: [-6, 2, 0], head: [0, 8, 0], aR: [.78, 12, 14, 70] }, 'whip'], [474, { root: [.01, -.12, 0], turn: [24, -2, 0], head: [2, 12, 8], aR: [.66, 14, 40, 70] }, 'out'], [487, { turn: [40, -4, 0], chest: [10, -4, 0], head: [-6, 14, 10], aR: [.58, 18, 74, 74] }, 'io'],
      [RING2, { root: [.07, -.14, 0], turn: [8, 8, 0], chest: [-10, 4, 0], head: [2, 6, 4], aR: [.80, 10, 10, 70] }, 'whip'], [501, { root: [0, -.11, 0], turn: [28, -4, 0], head: [-4, 14, 0], aR: [.66, 12, 44, 70] }, 'out'],
      // one finger
      [516, { root: [.07, -.12, 0], turn: [14, 5, 0], chest: [0, 0, 0], neck: [0, 0, 0], head: [-2, 10, 4], aR: [.76, 26, 12, 60], hR: ['pinch', 80, 0, 0] }, 'io'], [FLICK - 2, { head: [-2, 12, 6] }, 'io'], [FLICK, { aR: [.78, 26, 12, 60], hR: ['point', 80, 0, 0] }, 'snap'],
      [540, { root: [-.02, -.12, 0], turn: [28, -4, 0], chest: [4, -4, 0], head: [-2, 16, 4], aR: [.70, 0, 30, 60], hR: ['relax', 60, 0, 0] }, 'io'],
      [568, { go: [-.04, .24, 62], root: [0, -.12, 0], turn: [10, 0, 0], waist: [0, 0, 0], chest: [0, -2, 0], neck: [0, -2, 0], head: [0, 2, 0], aL: [.88, -78, -30, 40], aR: [.88, -78, 60, 40], hR: ['fist', 40, 0, 0], pL: [.14, -.22, 4, 0, 0, 14], pR: [-.14, .22, 22, 0, 0, 14] }, 'io'], [640, { head: [0, -4, 0], chest: [0, 0, 0] }, 'io'],
    ] },
    b: { base: 'hurt', loose: 1.6, jolts: [[32, { hp: 30, apR: 40, apL: 50, cp: 12 }, 3.6, 6], [BOOT, { hp: -40, apR: 40, apL: 40 }, 3.4, 6]], keys: [
      [0, { go: [X], root: [-.02, -.13, 0], turn: [58, 8, 4], waist: [0, 6, 0], chest: [0, 12, 3], neck: [0, 6, 0], head: [26, 26, 14], aL: [.93, -80, 20, 20], hL: ['relax', 30, 0, 0], aR: [.93, -84, 70, 20], hR: ['relax', 30, 0, 0] }],
      [16, { head: [16, 30, 6], pR: [-.02, .10, 40, 0, 0, 6] }, 'io'], [21, { root: [0, -.11, 0], head: [0, 34, 0], neck: [0, 12, 0] }, 'io'],
      // the ankle goes, the rest follows
      [27, { go: [.98], root: [.10, -.04, 0], turn: [40, -20, 0], tip: -18, chest: [0, -4, 0], head: [6, 0, 0], aL: [.96, 40, -50, 40], hL: ['spread', 10, 0, 0], aR: [.96, 44, 60, 40], hR: ['spread', 10, 0, 0], kR: [.98, 10, 0, 30, 4], kL: [.92, -70, -6, 40, 14] }, 'whip'],
      [32, { go: [.94], root: [0, -.76 * big, 0], turn: [20, 0, 0], tip: -90, waist: [0, -2, 0], chest: [0, 4, 0], neck: [0, 12, 0], head: [6, 14, 0], aL: [.94, 20, -70, 40], aR: [.94, 24, 74, 40], kR: [.98, -64, 0, 40, 6], kL: [.88, -60, -8, 40, 18] }, 'in'],
      [42, { go: [.70], root: [0, -.77 * big, 0], neck: [0, 4, 0], head: [16, 0, 8], kR: [.985, -80, 0, 50, 5], kL: [.90, -84, -8, 40, 14] }, 'io'],
      // dragged on their front, fingers in the floor
      [DRAG, { go: [0, 0, 0], ...lying, root: [0, -.80 * big, 0], turn: [0, 0, 0], aL: [.80, 96, -30, 50], hL: ['claw', 0, 60, 0], aR: [.86, 100, 34, 50], hR: ['claw', 0, 60, 0] }, 'cut'],
      [FIRE - 1, { head: [0, -30, 0] }, 'lin'],
      // upside down before the fire
      [FIRE, { go: gb(.30, .72, -90), root: [0, .40, 0], tip: 180, turn: [0, 0, 0], waist: [0, 8, 0], chest: [0, 10, 0], neck: [0, 6, 0], head: [0, 20, 0], ...HANG, kL: [.80, -60, -24, 40, 40], kR: [.985, -90, 2, 60, 3] }, 'cut'],
      [152, { waist: [0, 24, 0], chest: [0, 22, 0], head: [0, 30, 0], aL: [.86, 40, -20, 40], hL: ['claw', 0, 0, 0], aR: [.86, 44, 30, 40], hR: ['claw', 0, 0, 0], kL: [.84, -40, -20, 40, 30] }, 'io'], [168, { waist: [0, 2, 0], chest: [0, 0, 0], head: [0, 4, 0], ...HANG, kL: [.80, -66, -24, 40, 40] }, 'io'],
      [LETGO, { waist: [0, -8, 0], chest: [0, -12, 0], neck: [0, -8, 0], head: [0, -16, 0], aL: [.96, 90, -40, 40], hL: ['spread', 0, 0, 0], aR: [.96, 94, 44, 40], hR: ['spread', 0, 0, 0], kL: [.90, -80, -20, 40, 20] }, 'io'], [OUT - 1, { waist: [0, 4, 0], chest: [0, 8, 0], head: [0, 0, 0] }, 'lin'],
      // out again, over the sill
      [OUT, { go: gb(.02, -.9, 0), ...lying, root: [0, 0, 0], turn: [0, 0, 0], waist: [0, -4, 0], chest: [0, -10, 0], neck: [0, -20, 0], head: [0, -20, 0], aL: [.74, 80, -20, 60], hL: ['claw', 0, 40, 0], aR: [.96, 100, 10, 50], hR: ['spread', 0, 60, 0] }, 'cut'],
      [214, { chest: [0, -24, 0], waist: [0, -14, 0], neck: [0, -26, 0], head: [6, -34, 0] }, 'io'], [219.5, { head: [2, -36, 0] }, 'io'], [224, { chest: [0, -40, 0], neck: [0, -30, 0], head: [10, -50, 0], aL: [.9, 120, -60, 40], aR: [.9, 120, 60, 40] }, 'snap'],
      // steel
      [CAST, { go: [HOOK[0], HOOK[2], -14], tip: 0, root: [0, .5, 0], turn: [6, -4, 0], waist: [0, -4, 0], chest: [0, -8, 0], neck: [0, -8, 0], head: [6, -22, 8], ...PRAY, kL: [.93, -96, -6, 60, 12], kR: [.96, -84, 6, 60, 8] }, 'cut'], [700, {}, 'lin'],
    ] },
    pace: [[0, 1], [15, .8], [24, .9], [31, .6], [36, 1], [DRAG, .95], [FIRE - 1, 1], [FIRE, .7], [165, .62], [180, 1], [LETGO, .7], [OUT - 1, .55], [OUT, .9], [BOOT - 2, 1], [BOOT + 1, .5], [228, 1], [GLASS, .95], [CAST - 1, .85], [CAST, 1], [COLD, 1], [RING, .9], [RING2 - 6, .9], [RING2 + 3, .7], [516, .75], [FLICK, .8], [FLICK + 3, .32], [550, .40], [568, 1]],
    holds: [[32.4, .06], [BOOT + .4, .12], [RING + .3, .05], [RING2 + .3, .08]],
    // in both shots with the open oven, from inside (FIRE) and from the door (OUT), the lens is closed, or the bricks glare and the hall has no dark left. At 228 the door comes down and it opens in two steps, the second at GLASS
    grade: [[0, {}], [DRAG, { con: 1.08, vig: .42 }], [FIRE - 1, { con: 1.08, vig: .42 }], [FIRE, { exp: .64, con: 1.10, vig: .36, sat: 1.10 }, 'cut'], [228, { exp: .88, con: 1.09, vig: .40, sat: 1.10 }, 'cut'], [GLASS, { con: 1.12, vig: .46 }, 'cut'], [CAST, { con: 1.06, vig: .36 }], [600, { con: 1.06, vig: .38 }]],
    start: (q) => { P.off(); q.feel('a', 'effort', .3); q.feel('b', 'pain', .6); oven?.door(.8, 2.4); oven?.heat(.8) },
    stop: (q) => { back(); P.off(); chain.hide(); q.body('a').chain?.(true); port.group.removeFromParent(); port.group.visible = false; q.body('b').group.visible = true; q.body('b').burn?.(0); room?.off(); room = null; oven?.door(.35, 2); oven?.heat(0); crane?.park?.(3) },
    cues: [
      [4, (q) => q.cue('chain', 0)], [10, (q) => q.cue('whip', 0)], [16, (q) => { q.cue('hook', X); const p = q.p('b', PIN, [0, -.3, 0]); q.sparks(p, [-.4, .6, .5], .8, .2); q.kick(.35) }], [24, (q) => { q.cue('hook', X); q.feel('b', 'fear', 1); q.kick(.4) }],
      [32, (q) => { q.cue('boom', X); q.hit(q.p('b', 'chest', [-.1, 0, 0]), 'solid', .8); q.slam([X, 0, 0], .8); q.dust([X + .3, 0, .1], .9); q.feel('b', 'pain', 1) }],
      [DRAG, (q) => { q.cue('drag', 0); q.feel('b', 'fear', 1); q.feel('a', 'neutral', 1); back = clearing(q.world, [2.4, 8.9], [-7, -5]) }],
      [FIRE, (q) => { chain.hide(); q.world.fx.fire?.(q.w(at(-.75, .74, -.75)), { size: .8, seconds: 1.6, power: 1.1 }); q.world.fx.fire?.(q.w(at(.95, .74, -.9)), { size: .9, seconds: 1.6, power: 1.2 }); q.cue('blaze', 0); q.feel('a', 'effort', .6); crane?.move(HOOK[0] * q.face, .53, HOOK[2], 2.4) }],
      [178, (q) => { q.cue('whip', 0); q.feel('a', 'effort', 1); q.feel('b', 'fear', 1) }],
      [OUT, (q) => { q.cue('blaze', 0); q.kick(.7); q.world.fx.fire?.(q.w(at(-.35, .86, .02)), { size: 1.3, seconds: 1.3, power: 1.5 }); q.world.fx.fire?.(q.w(at(.45, .86, -.1)), { size: 1.2, seconds: 1.2, power: 1.4 }); q.sparks(at(0, 1.1, .3), [n, .7, c], 2, .5); q.body('b').burn?.(.5, {}); q.feel('b', 'pain', 1) }],
      [BOOT, (q) => { const p = q.p('b', 'head', [.05, .05, 0]); q.cue('boom', 0); q.hit(p, 'solid', .9); q.sparks(p, [-.2, .7, -.4], 1.4, .3); if (gore) q.blood(p, [.3, .7, .5], .8); q.kick(.9) }], [BOOT + 1, () => oven?.door(0, .2)], [BOOT + 14, (q) => slam(q)],
      [GLASS, (q) => { q.cue('fists', 0); q.body('b').group.visible = false; leaf = q.world.stage.group?.getObjectByName?.('furnace_door') || null; if (leaf?.isObject3D) { port.group.position.set(0, -.28, .392); port.group.rotation.set(0, 0, 0); port.group.scale.set(q.face, 1, 1); leaf.add(port.group) } port.group.visible = true; q.feel('a', 'neutral', 1) }],
      [312, (q) => q.cue('silence', 0, { time: .8 })],
      [CAST, (q) => { chain.hide(); port.group.removeFromParent(); port.group.visible = false; q.x = 0; q.body('b').group.visible = true; q.body('b').burn?.(0); P.show(true, 'steel'); P.look({ steel: 1, heat: 1 }); room = stand(q, [flask]); flask.group.position.set(HOOK[0], 0, HOOK[2]); flask.hook.visible = !crane; crane?.move(HOOK[0] * q.face, UP, HOOK[2], 1.15); q.cue('crane', HOOK[0]); q.world.fx.steam?.(q.w([HOOK[0], .35, HOOK[2]]), [0, 1, .2], { amount: .35, seconds: .7, size: .7 }) }],
      [350, (q) => q.sparks([HOOK[0], .9, HOOK[2] + .1], [0, -.3, 1], 1, .8)], [392, (q) => { q.cue('crane', HOOK[0]); crane?.move(OUTSIDE[0] * q.face, UP, OUTSIDE[2], .95) }], [441, () => crane?.move(OUTSIDE[0] * s.face, UP - DOWN, OUTSIDE[2], .42)], [RING, (q) => ring(q, .8)], [RING2, (q) => ring(q, 1.2)], [RING2 + 4, (q) => q.cue('grind', HOOK[0])], [FLICK, (q) => { q.cue('bell', HOOK[0]) }], [FLICK + 2, (q) => breaks(q)],
    ],
    each(q, t, real) {
      if (room) room.place(); port.update(real, .85 + .15 * Math.sin(q.real * 9) * Math.sin(q.real * 23)); if (t >= GLASS && t < CAST) beats(q, t); if (t >= OUT && !shut && oven && oven.open < .03) slam(q)
      if (t >= CAST) {
        const hot = 1 - smooth(CAST + 24, COLD + 26, t), y = .33; P.look({ steel: 1, heat: burst ? 0 : Math.max(hot * .62, .24 * smooth(RING2 + 2, RING2 + 14, t) * (1 - smooth(FLICK, FLICK + 30, t))) }); if (!burst) P.edge(t < 402 ? [0, -1, 0] : null, -y); if (!crane) { const h = hook(q); flask.move(h[0] - HOOK[0], h[1] + .13, h[2] - HOOK[2]) }
        if (!burst && t > RING2 + 2) { const k = smooth(RING2 + 3, 520, t); for (const [i, name] of P.names.entries()) P.cut(name, clamp(k * 1.5 - i * .04), .05) }
        if (burst) P.step(q.dt, { floor: 0, gravity: 9.8 })
      }
    },
    fix(q, t) {
      const { A, B } = q
      if (t < DRAG && t > 26) B.hang(PIN, mix3(B.at(PIN, [0, -.3 * big, 0]), [.62, .16, .04], .8 * smooth(26, 32, t)), [0, -.3 * big, 0], smooth(42, 32, t) * .4)
      if (t >= DRAG && t < FIRE) {
        // face down, head to us, the ankle on the chain behind him; the hands hold on to the floor until the arm is out
        const [x, z] = track(pull(t)); B.swing([0, 1, 0], Math.PI / 2, B.at('waist')); B.shift(sub([x + .10 + .05 * Math.sin(t * .13), .10, z + .98], B.at(PIN, [0, -.3 * big, 0])))
        for (const [i, h] of ['R', 'L'].entries()) { const T = 21, w = (t - DRAG) / T + i * .5, e = Math.floor(w), p = w - e, sh = B.at('arm' + h), me = claw[h] ||= { e: -1 }; if (me.e !== e) { me.old = me.at || add(sh, [i ? -.05 : .05, 0, .3]); me.e = e; me.at = [sh[0] + (i ? -.10 : .10), .035, sh[2] + .16]; me.told = false } const up = smooth(0, .26, p), g = mix3(me.old, me.at, up); g[1] = .035 + Math.sin(Math.PI * clamp(p / .26)) * .13; const gx = g[0] - sh[0], gz = g[2] - sh[2], far = Math.hypot(gx, gz), most = .40 * big; if (far > most) { g[0] = sh[0] + gx / far * most; g[2] = sh[2] + gz / far * most } B.hand(h, g, { dir: [i ? .05 : -.05, -.45, 1], palm: [0, -1, .1], pole: [i ? -1 : 1, .6, 0] }); if (p > .55 && !me.told) { me.told = true; q.sparks(add(me.at, [0, 0, .06]), [0, .5, 1], .35, .25) } }
        B.look(add(B.at('head'), [-.12, .30, 1.2]), .9, 50); A.hand('R', A.at('chest', [-.02, .16, .20]), { k: .9 }); q.sparked = (q.sparked || 0) + q.dt; if (q.sparked > .11) { q.sparked = 0; q.sparks(mix3(A.at('handR'), B.at(PIN), .82).map((v, i) => (i === 1 ? .03 : v)), [0, .5, .8], .3, .1) }
      }
      if (t >= FIRE && t < OUT) {
        const hold = A.at('handR', [0, -.09, -.02]), a = 22 * Math.sin((t - FIRE) * .16) * (1 - smooth(FIRE, 168, t)) * .4 - 38 * smooth(164, 177, t) + 118 * smooth(177, LETGO, t) + 30 * smooth(LETGO, OUT, t), fly = smooth(LETGO - 1, OUT + 2, t), way = add(mix3(hold, at(-.78, 1.62, -1.9), fly), [0, .12 * Math.sin(Math.PI * fly), 0])          // past the lens, not into it
       
        if (t < LETGO) q.last = hold; const pin = t < LETGO ? hold : mix3(q.last, way, clamp((t - LETGO) / 3)); B.hang('footR', pin, [0, .05, 0]); B.swing(right, a * RAD, pin); if (t < 180) A.look(B.at('chest'), .5, 30)
      }
      // on the plate. From the hard cut to the glass on only his head, shoulder and hand are in the picture, and they are as high as the glass
      if (t >= OUT && t < CAST) A.shift([0, oven && t < GLASS ? DECK : LOW, 0])
      if (t >= OUT && t < GLASS) {
        const inn = smooth(BOOT, 230, t); B.swing([0, 1, 0], Math.PI / 2 + Y * RAD, B.at('waist')); B.shift(sub(add(at(.02, .90, lerp(-.62, .02, smooth(OUT, 211, t)) - 1.4 * inn), [0, .16 * inn, 0]), B.at('chest', [.10, 0, 0])))
        const g = smooth(OUT + 2, 208, t) * (1 - smooth(BOOT, BOOT + 3, t)); B.hand('R', at(.26, .73, .14), { k: g, dir: [n, -.5, c], palm: [0, -1, 0] }); B.hand('L', at(-.24, .73, .05), { k: g, dir: [n, -.2, c], palm: [0, -1, 0] })
        if (t < BOOT + 1) q.kicked = B.at('head', [.10, .07, 0]); A.foot('R', q.kicked, { k: smooth(BOOT - 4, BOOT, t) * (1 - smooth(BOOT + 3, 231, t)), off: [.02, -.09, 0] }); if (t < BOOT + 6) A.look(B.at('head'), .7, 40)
      }
      if (t >= GLASS && t < CAST) A.hand('L', at(-.47, 1.46, .44), { k: 1 - smooth(303, 314, t), dir: [-.3 * c, 1, .3 * n], palm: [-n, 0, -c] })
      if (t >= CAST) {
        // the casting hangs on its own wrists and turns a little with the rope
        const h = hook(q), shiver = Math.exp(-Math.max(0, t - RING) / 9) * (t > RING ? 1 : 0) + 1.4 * Math.exp(-Math.max(0, t - RING2) / 12) * (t > RING2 ? 1 : 0); if (burst) P.still(); else { B.hang('handR', h, [0, .0, -.04]); B.swing([0, 1, 0], (.10 * Math.sin((t - CAST) * .022) + shiver * .012 * Math.sin(t * 2.9)), h); B.swing([0, 0, 1], .035 * Math.sin((t - CAST) * .05) * Math.exp(-(t - CAST) / 130) + shiver * .008 * Math.sin(t * 3.7), h) }
        const tap = Math.max(smooth(RING - 4, RING, t) * (1 - smooth(RING + 1, RING + 5, t)), smooth(RING2 - 4, RING2, t) * (1 - smooth(RING2 + 1, RING2 + 5, t))); if (!burst) { A.hand('R', knock(q), { k: tap, off: [0, -.115, 0], lean: 14 }); A.hand('R', B.at('head', [.128, .062, 0]), { lean: 20, k: smooth(506, 516, t) * (1 - smooth(FLICK + 1, FLICK + 8, t)), off: [0, -.17, 0] }); A.look(B.at('head'), .75 * smooth(COLD, COLD + 20, t), 45) }
      }
      if (t < FIRE || t >= CAST && !burst) links(q, t); else { chain.hide(); q.body('a').chain?.(true) }
    },
    shots: [
      [0, ({ u, s: q }) => go(cam([-.55, .95, 3.0], [.62 + q.off * .5, 1.0, 0], 37, 0), cam([.05, .34, 2.15], [.66 + q.off * .8, .62, 0], 46, -4), ease(u))],
      [24, ({ u, r }) => go(cam([1.95, .26, 1.55], [.62, .52, 0], 46, 5), cam([2.05, .20, 1.35], [.58, .40, 0], 47, 1), out(r / .9 + u * .1))],
      // the floor, ten fingers, and his back
      [DRAG, (k) => { const h = follow(k, 'h', k.s.p('b', 'head', [0, .08, 0]), 9); return go(cam(add(h, [.34, .06, 1.02]), add(h, [-.10, .26, -.6]), 52, 4, h), cam(add(h, [-.16, .12, 1.22]), add(h, [-.04, .36, -.8]), 50, -2, h), ease(k.u)) }],
      // out of the fire. The lens ducks when the body comes flying
      [FIRE, ({ u, t }) => { const d = smooth(176, LETGO, t); return go(cam(at(.42, 1.42 - .16 * d, -1.70), at(.02, 1.72 - .08 * d, .8), 60, 4), cam(at(.16 + .10 * d, 1.36 - .16 * d, -1.42 - .25 * d), at(.08, 1.70 - .08 * d, .8), 57, -2), ease(u)) }],
      [OUT, ({ u, r }) => go(cam(at(-1.30, 1.10, 1.44), at(.34, 1.30, .22), 58, -5), cam(at(-1.12, 1.02, 1.30), at(.32, 1.26, .20), 57, -2), ease(u * .8 + r * .1))],
      // from the free floor in front of the plate: his back, and the door that comes down before him
      [228, ({ r }) => go(cam(free(.74, .52, 3.05), at(.26, 1.40, .2), 50, 3), cam(free(.66, .46, 2.85), at(.22, 1.44, .2), 49, 0), out(r / .8))],
      [GLASS, ({ u }) => go(cam(at(.42, 1.50, 1.95), at(-.16, 1.45, .35), 33, 1), cam(at(.24, 1.48, 1.40), at(-.10, 1.46, .35), 32, -1), ease(u))],
      // up out of the sand
      // the lens goes up with the face and the hands
      [CAST, (k) => { const h = follow(k, 'h', k.s.p('b', 'head', [.05, .05, 0]), 14); return go(cam([.02, .62, .62], [HOOK[0], Math.max(.62, h[1]), HOOK[2]], 44, 4, h), cam([.24, Math.max(.60, h[1] - .02), .50], [HOOK[0], Math.max(.62, h[1] + .135), HOOK[2]], 36, -2, h), ease(k.u * 1.5)) }],
      [COLD, ({ u }) => go(cam([1.55, .42, 2.95], [.24, 1.26, -.15], 44, -3), cam([1.00, .60, 3.10], [-.10, 1.24, .20], 40, 0), ease(u))],
      [460, (k) => { const m = mix3(follow(k, 'h', k.s.p('b', 'head', [.05, .02, 0]), 9), follow(k, 'a', k.s.p('a', 'head', [.05, .05, 0]), 5), .45); return go(cam(add(m, [-.12, .06, 1.50]), add(m, [0, .06, 0]), 36, 0, m), cam(add(m, [.04, .12, 1.16]), add(m, [.02, .07, 0]), 35, -2, m), ease(k.u)) }],
      [506, (k) => { const m = mix3(follow(k, 'h', k.s.p('b', 'head', [.06, .04, 0]), 9), follow(k, 'a', k.s.p('a', 'head', [.05, .05, 0]), 5), .52); return go(cam(add(m, [.34, .16, .84]), add(m, [0, .01, 0]), 34, 2, m), cam(add(m, [.26, .12, .70]), add(m, [.01, .01, 0]), 31, 0, m), ease(k.u)) }],
      [FLICK + 4, ({ r }) => go(cam([-1.15, .70, 3.10], [.02, 1.14, .25], 44, -4), cam([-1.00, .52, 3.35], [-.04, 1.00, .30], 44, 0), out(r / 4))],
      [562, (k) => { const n = wide(k.s); return go(cam([.04, .62, 3.20], [-.02 - .54 * n, 1.18, .30], 42, 0), cam([.20, .98, 2.60], [-.02 - .60 * n, 1.40, .30], 40, 1), ease(k.r / 3.5)) }],
    ],
  }
  function slam(q) { if (shut) return; shut = true; const p = at(0, .72, .35); q.cue('door', 0); q.kick(1.5); q.slam([p[0], 0, p[2]], 1); for (const u of [-.9, -.3, .3, .9]) { q.sparks(at(u, .74, .36), [n + u * .3, .4, c], .8, .25); q.world.fx.steam?.(q.w(at(u, .75, .36)), [n, .25, c], { amount: .5, seconds: .6, size: .6 }) } }
  // palms and a head behind the glass
  function beats(q, t) {
    const u = port.glass.uniforms; for (const h of [0, 1]) { const b = BEATS.filter((x) => x[0] <= t + 2 && x[4] === h).at(-1), v = u.uHand.value[h]; if (!b) { v.w = 0; continue } const last = b === BEATS.at(-1), d = t - b[0]; v.set(b[1], b[2] - (last ? .34 * smooth(6, 24, d) : .02 * smooth(0, 10, d)), b[3], last ? smooth(-2, 0, d) * (1 - smooth(14, 26, d)) : d < 0 ? smooth(-2, 0, d) : 1 - .62 * smooth(3, 10, d)) }
    const k = smooth(GLASS, 268, t), gone = smooth(296, 316, t); u.uHead.value.set(.02 + .05 * Math.sin(t * .11), .02 + .03 * Math.sin(t * .17) - .26 * gone, 0, (.30 + .45 * k) * (1 - gone)); u.uSoot.value = .5 * gone
    while (beat < BEATS.length && BEATS[beat][0] <= t) { beat++; q.cue('fists', 0); q.kick(beat > 4 ? .12 : .3); q.world.fx.dust?.({ x: q.w(at(0, 0, .5))[0], z: at(0, 0, .5)[2], dir: 0, power: .16, kind: 'step' }) }
  }
  // where the knuckles land: on the raised arm of the casting
  function knock(q) { return add(mix3(q.B.at('armR'), q.B.at('foreR'), .42), [-.058, 0, .02]) }
  function ring(q, k) { const p = knock(q); q.cue('bell', HOOK[0]); q.sparks(p, [-.7, .3, .5], .25 * k, .1); q.kick(.35 * k); crane?.sway?.(.16 * k * q.face, .02); q.dust([OUTSIDE[0], 0, OUTSIDE[2]], .3 * k); q.world.stage.crowd?.('gasp', .4 * k) }
  function breaks(q) {
    if (burst) return; burst = true; const p = q.p('b', 'chest'); q.cue('burst', HOOK[0]); P.edge(null); P.split((name) => { const h = /head/.test(name) ? [.6, 2.2, .6] : /R$/.test(name) ? [.7, 1.5, 1.5] : /L$/.test(name) ? [.8, 1.3, -1.3] : [1.2, .6, .2]; return q.way(h) }, 7); P.look({ steel: 1, heat: 0 }); chain.hide(); q.sparks(p, [.6, .4, .6], 2, .3); q.sparks(p, [.6, .5, -.4], 1.6, .3); q.dust([OUTSIDE[0], 0, OUTSIDE[2]], 1); q.kick(1.1); crane?.sway?.(.5 * q.face, .1); q.feel('a', 'effort', .3)
  }
}
void into
