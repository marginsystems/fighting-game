// Finds the place from which a blow is seen best. The poses of both fighters are known for the whole shot, so the camera can look ahead: it tries a fan of directions, stands for each of them just as far
// away as both bodies need, and asks what it would see. Is the place of the blow open? Are the heads in front of everything? Does the one who is hit look this way? Do the two stand clear of each other?
// And two manners: it never leans over the barrier, and it does not look at somebody in a short skirt from behind or between the legs.
import { RAD, add, clamp, cross, dot, lerp, mix3, rot, smooth, sub, unit } from '../math.js'

const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k], PARTS = [['Hips', 'Spine2', .15], ['Spine2', 'Neck', .14], ['Neck', 'Head', .07]]
for (const s of ['Left', 'Right']) PARTS.push([s + 'Arm', s + 'ForeArm', .055], [s + 'ForeArm', s + 'Hand', .045], [s + 'UpLeg', s + 'Leg', .09], [s + 'Leg', s + 'Foot', .065])

// one body out of a kept pose (again.js), in the world: skull, where the face looks, and the limbs as thick lines
export function bodyOf(index, slot) {
  const { P, D, x, y, face } = slot, at = (n) => { const i = index.get(n) * 3; return [x + face * P[i], y + P[i + 1], P[i + 2]] }, j = index.get('Head') * 4, q = [D[j], D[j + 1], D[j + 2], D[j + 3]], turn = (v) => { const r = rot(q, v); return [r[0] * face, r[1], r[2]] }
  const k = index.get('Hips') * 4, h = rot([D[k], D[k + 1], D[k + 2], D[k + 3]], [1, 0, 0]), leg = (s) => unit(sub(at(s + 'Leg'), at(s + 'UpLeg')))
  return { head: add(at('Head'), turn([.01, .10, 0])), face: turn([1, 0, 0]), front: [h[0] * face, h[1], h[2]], legs: [leg('Left'), leg('Right')], hips: at('Hips'), chest: at('Spine2'), feet: [at('LeftFoot'), at('RightFoot')], parts: PARTS.map(([a, b, r]) => [at(a), at(b), r]) }
}
// closest distance between two straight lines a-b and c-d
export function gap(a, b, c, d) {
  const u = sub(b, a), v = sub(d, c), w = sub(a, c), A = dot(u, u) || 1e-9, B = dot(u, v), C = dot(v, v) || 1e-9, d1 = dot(u, w), e = dot(v, w), n = A * C - B * B
  let s = n > 1e-9 ? clamp((B * e - C * d1) / n) : 0, t = clamp((B * s + e) / C); s = clamp((B * t - d1) / A); const p = add(a, scale(u, s)), q = add(c, scale(v, t)); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])
}
// 1: nothing stands between the lens and p, 0: it is hidden. The last piece before p does not count, that is the thing itself
export function open(eye, p, bodies, near = .2) { const w = sub(p, eye), l = Math.hypot(...w) || 1, end = add(eye, scale(w, Math.max(0, l - near) / l)); let k = 1; for (const b of bodies) for (const [c, d, r] of b.parts) { k = Math.min(k, smooth(r - .02, r + .09, gap(eye, end, c, d))); if (!k) return 0 } return k }

// stands in the direction `way` (from the bodies to the lens) as near as possible, so that all points [x, y, z, room] are in the picture. tv, th: half the height and width of the picture at 1 m
export function fit(way, points, tv, th, safe = .82) {
  const right = unit(cross([0, 1, 0], way)), up = cross(way, right); let c = scale(points.reduce((s, p) => add(s, p), [0, 0, 0]), 1 / points.length), d = 1
  for (let k = 0; k < 6; k++) {
    d = .6; let x0 = 9, x1 = -9, y0 = 9, y1 = -9; const seen = points.map((p) => { const v = sub(p, c), x = dot(v, right), y = dot(v, up), z = dot(v, way), r = p[3] ?? .1; d = Math.max(d, z + (Math.abs(x) + r) / (th * safe), z + (Math.abs(y) + r) / (tv * safe)); return [x, y, z, r] })
    if (k === 5) break; for (const [x, y, z, r] of seen) { const m = d / Math.max(.2, d - z); x0 = Math.min(x0, (x - r) * m); x1 = Math.max(x1, (x + r) * m); y0 = Math.min(y0, (y - r) * m); y1 = Math.max(y1, (y + r) * m) }
    c = add(c, add(scale(right, (x0 + x1) / 2), scale(up, (y0 + y1) / 2)))
  }
  return { at: c, far: d, right }
}
// az: degrees from the front toward the one who strikes, el: degrees above. dir: +1 or -1, the way the blow drives the other one
export const wayTo = (az, el, dir) => [-dir * Math.sin(az * RAD) * Math.cos(el * RAD), Math.sin(el * RAD), Math.cos(az * RAD) * Math.cos(el * RAD)]

// how much a lens at E sees of what nobody wants to be shown from, 0 to 1: the back of the hips, or straight between two open legs
export function rude(E, b) { if (!b.legs) return 0; const w = unit(sub(E, b.hips)), [l, r] = b.legs, wide = Math.acos(clamp(dot(l, r), -1, 1)) / RAD; return Math.max(smooth(.15, .75, -dot(w, b.front)), smooth(.40, .85, dot(w, unit(add(l, r)))) * smooth(25, 70, wide)) }

// what a lens at E sees of these moments, 0 to 10. right: the direction that is right in its picture
export function judge(E, right, look, hit) {
  let s = 0; for (const { a, b } of look) { const both = [a, b]; s += (3 * open(E, hit, both, .26) + 2 * open(E, b.head, both, .16) + 1.3 * open(E, a.head, both, .16) + 1.7 * smooth(-.45, .55, dot(b.face, unit(sub(E, b.head)))) + .7 * smooth(-.5, .5, dot(a.face, unit(sub(E, a.head)))) + 1.3 * smooth(.10, .55, Math.abs(dot(sub(a.chest, b.chest), right)))) / look.length }
  return s
}
/* moments: [{ t, a, b }], the bodies of the striking and of the struck one, t in steps from the blow. hit: where it lands. cut: { fov, az: [], el: [], want: [az, el] }
   cut.fall: the one who goes down fills the picture alone, the other one may stand behind. cut.mark: the step that counts, when it is not the blow. not: a direction the shot before used: this one has to look from somewhere else. Gives { eye(u), at(u), way, score }, u from 0 to 1 over the shot */
export function bestView({ moments, hit, dir, cut, aspect, edge, not = null }) {
  // the lens stays inside the barriers at the sides: on them lie the hands of the crowd
  const inside = (e) => [clamp(e[0], -edge - .25, edge + .25), Math.max(.16, e[1]), e[2]]
  const tv = Math.tan(cut.fov * RAD / 2), th = tv * aspect, half = moments.length / 2, key = moments.filter((m) => Math.abs(m.t - (cut.mark || 0)) <= 7), look = key.length ? key : moments; let best = null
  const points = (list) => list.flatMap(({ a, b, t }) => cut.fall ? [[...b.head, .20], [...b.chest, .20], [...b.hips, .18], ...b.feet.map((p) => [...p, .12])] : [[...a.head, .17], [...b.head, .17], [...a.chest, .16], [...b.chest, .16], [...b.hips, .1], ...(Math.abs(t) < 9 ? [[...hit, .16]] : []), ...(cut.whole ? [...a.feet, ...b.feet].map((p) => [...p, .06]) : [])])
  for (const az of cut.az) for (const el of cut.el) {
    const way = wayTo(az, el, dir), one = fit(way, points(moments.slice(0, Math.ceil(half + .5))), tv, th), two = fit(way, points(moments.slice(Math.floor(half))), tv, th), eye = (f) => inside(add(f.at, scale(way, f.far))), E = eye(one)
    let s = judge(E, one.right, look, hit) - 4.5 * moments.reduce((q, m) => q + (m.a.skirt ? rude(E, m.a) : 0) + (m.b.skirt ? rude(E, m.b) : 0), 0) / moments.length; const moved = Math.hypot(...sub(E, add(one.at, scale(way, one.far)))); s -= .30 * Math.max(0, one.far - 3.4) + 3 * moved + .010 * Math.abs(az - cut.want[0]) + .016 * Math.abs(el - cut.want[1]) + .05 * Math.max(0, el - 14); if (not) s -= 2.5 * smooth(.86, .96, dot(way, not))
    if (cut.fall) for (const [f, { a }] of [[one, moments[0]], [two, moments[moments.length - 1]]]) {          // whoever stands behind is in the picture or out of it, never half
      const e = eye(f), ahead = unit(sub(f.at, e)), across = unit(cross(ahead, [0, 1, 0])), up = cross(across, ahead), five = [a.head, a.chest, a.hips, ...a.feet]; let there = 0
      for (const p of five) { const w = sub(p, e), z = dot(w, ahead); if (z > .3) there += (1 - smooth(.88, 1.06, Math.max(Math.abs(dot(w, across)) / th, Math.abs(dot(w, up)) / tv) / z)) / five.length } s -= 7 * there * (1 - there)
    }
    if (!best || s > best.score) best = { score: s, way, az, el, one, two }
  }
  const { one, two, way } = best, side = one.right, w = (u) => smooth(.25, .95, u)
  // a slow push toward the blow and a few degrees around it, so that the picture lives while time stands still
  best.at = (u) => mix3(one.at, two.at, w(u)); best.eye = (u) => { const far = lerp(one.far, two.far, w(u)) * lerp(1.07, 1, u), e = add(best.at(u), add(scale(way, far), scale(side, (u - .5) * .10 * far))); return inside(e) }
  return best
}
