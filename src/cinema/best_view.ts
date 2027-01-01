// @ts-nocheck
import { RAD, add, clamp, cross, dot, lerp, mix3, rot, smooth, sub, unit } from '../math.ts'

const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  PARTS = [
    ['Hips', 'Spine2', 0.15],
    ['Spine2', 'Neck', 0.14],
    ['Neck', 'Head', 0.07],
  ]
for (const s of ['Left', 'Right'])
  PARTS.push(
    [s + 'Arm', s + 'ForeArm', 0.055],
    [s + 'ForeArm', s + 'Hand', 0.045],
    [s + 'UpLeg', s + 'Leg', 0.09],
    [s + 'Leg', s + 'Foot', 0.065],
  )

export function bodyOf(index, slot) {
  const { P, D, x, y, face } = slot,
    at = (n) => {
      const i = index.get(n) * 3
      return [x + face * P[i], y + P[i + 1], P[i + 2]]
    },
    j = index.get('Head') * 4,
    q = [D[j], D[j + 1], D[j + 2], D[j + 3]],
    turn = (v) => {
      const r = rot(q, v)
      return [r[0] * face, r[1], r[2]]
    }
  const k = index.get('Hips') * 4,
    h = rot([D[k], D[k + 1], D[k + 2], D[k + 3]], [1, 0, 0]),
    leg = (s) => unit(sub(at(s + 'Leg'), at(s + 'UpLeg')))
  return {
    head: add(at('Head'), turn([0.01, 0.1, 0])),
    face: turn([1, 0, 0]),
    front: [h[0] * face, h[1], h[2]],
    legs: [leg('Left'), leg('Right')],
    hips: at('Hips'),
    chest: at('Spine2'),
    feet: [at('LeftFoot'), at('RightFoot')],
    parts: PARTS.map(([a, b, r]) => [at(a), at(b), r]),
  }
}
export function gap(a, b, c, d) {
  const u = sub(b, a),
    v = sub(d, c),
    w = sub(a, c),
    A = dot(u, u) || 1e-9,
    B = dot(u, v),
    C = dot(v, v) || 1e-9,
    d1 = dot(u, w),
    e = dot(v, w),
    n = A * C - B * B
  let s = n > 1e-9 ? clamp((B * e - C * d1) / n) : 0,
    t = clamp((B * s + e) / C)
  s = clamp((B * t - d1) / A)
  const p = add(a, scale(u, s)),
    q = add(c, scale(v, t))
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])
}
export function open(eye, p, bodies, near = 0.2) {
  const w = sub(p, eye),
    l = Math.hypot(...w) || 1,
    end = add(eye, scale(w, Math.max(0, l - near) / l))
  let k = 1
  for (const b of bodies)
    for (const [c, d, r] of b.parts) {
      k = Math.min(k, smooth(r - 0.02, r + 0.09, gap(eye, end, c, d)))
      if (!k) return 0
    }
  return k
}

export function fit(way, points, tv, th, safe = 0.82) {
  const right = unit(cross([0, 1, 0], way)),
    up = cross(way, right)
  let c = scale(
      points.reduce((s, p) => add(s, p), [0, 0, 0]),
      1 / points.length,
    ),
    d = 1
  for (let k = 0; k < 6; k++) {
    d = 0.6
    let x0 = 9,
      x1 = -9,
      y0 = 9,
      y1 = -9
    const seen = points.map((p) => {
      const v = sub(p, c),
        x = dot(v, right),
        y = dot(v, up),
        z = dot(v, way),
        r = p[3] ?? 0.1
      d = Math.max(d, z + (Math.abs(x) + r) / (th * safe), z + (Math.abs(y) + r) / (tv * safe))
      return [x, y, z, r]
    })
    if (k === 5) break
    for (const [x, y, z, r] of seen) {
      const m = d / Math.max(0.2, d - z)
      x0 = Math.min(x0, (x - r) * m)
      x1 = Math.max(x1, (x + r) * m)
      y0 = Math.min(y0, (y - r) * m)
      y1 = Math.max(y1, (y + r) * m)
    }
    c = add(c, add(scale(right, (x0 + x1) / 2), scale(up, (y0 + y1) / 2)))
  }
  return { at: c, far: d, right }
}
export const wayTo = (az, el, dir) => [
  -dir * Math.sin(az * RAD) * Math.cos(el * RAD),
  Math.sin(el * RAD),
  Math.cos(az * RAD) * Math.cos(el * RAD),
]

export function rude(E, b) {
  if (!b.legs) return 0
  const w = unit(sub(E, b.hips)),
    [l, r] = b.legs,
    wide = Math.acos(clamp(dot(l, r), -1, 1)) / RAD
  return Math.max(
    smooth(0.15, 0.75, -dot(w, b.front)),
    smooth(0.4, 0.85, dot(w, unit(add(l, r)))) * smooth(25, 70, wide),
  )
}

export function judge(E, right, look, hit) {
  let s = 0
  for (const { a, b } of look) {
    const both = [a, b]
    s +=
      (3 * open(E, hit, both, 0.26) +
        2 * open(E, b.head, both, 0.16) +
        1.3 * open(E, a.head, both, 0.16) +
        1.7 * smooth(-0.45, 0.55, dot(b.face, unit(sub(E, b.head)))) +
        0.7 * smooth(-0.5, 0.5, dot(a.face, unit(sub(E, a.head)))) +
        1.3 * smooth(0.1, 0.55, Math.abs(dot(sub(a.chest, b.chest), right)))) /
      look.length
  }
  return s
}
export function bestView({ moments, hit, dir, cut, aspect, edge, not = null }) {
  const inside = (e) => [clamp(e[0], -edge - 0.25, edge + 0.25), Math.max(0.16, e[1]), e[2]]
  const tv = Math.tan((cut.fov * RAD) / 2),
    th = tv * aspect,
    half = moments.length / 2,
    key = moments.filter((m) => Math.abs(m.t - (cut.mark || 0)) <= 7),
    look = key.length ? key : moments
  let best = null
  const points = (list) =>
    list.flatMap(({ a, b, t }) =>
      cut.fall
        ? [[...b.head, 0.2], [...b.chest, 0.2], [...b.hips, 0.18], ...b.feet.map((p) => [...p, 0.12])]
        : [
            [...a.head, 0.17],
            [...b.head, 0.17],
            [...a.chest, 0.16],
            [...b.chest, 0.16],
            [...b.hips, 0.1],
            ...(Math.abs(t) < 9 ? [[...hit, 0.16]] : []),
            ...(cut.whole ? [...a.feet, ...b.feet].map((p) => [...p, 0.06]) : []),
          ],
    )
  for (const az of cut.az)
    for (const el of cut.el) {
      const way = wayTo(az, el, dir),
        one = fit(way, points(moments.slice(0, Math.ceil(half + 0.5))), tv, th),
        two = fit(way, points(moments.slice(Math.floor(half))), tv, th),
        eye = (f) => inside(add(f.at, scale(way, f.far))),
        E = eye(one)
      let s =
        judge(E, one.right, look, hit) -
        (4.5 * moments.reduce((q, m) => q + (m.a.skirt ? rude(E, m.a) : 0) + (m.b.skirt ? rude(E, m.b) : 0), 0)) /
          moments.length
      const moved = Math.hypot(...sub(E, add(one.at, scale(way, one.far))))
      s -=
        0.3 * Math.max(0, one.far - 3.4) +
        3 * moved +
        0.01 * Math.abs(az - cut.want[0]) +
        0.016 * Math.abs(el - cut.want[1]) +
        0.05 * Math.max(0, el - 14)
      if (not) s -= 2.5 * smooth(0.86, 0.96, dot(way, not))
      if (cut.fall)
        for (const [f, { a }] of [
          [one, moments[0]],
          [two, moments[moments.length - 1]],
        ]) {
          const e = eye(f),
            ahead = unit(sub(f.at, e)),
            across = unit(cross(ahead, [0, 1, 0])),
            up = cross(across, ahead),
            five = [a.head, a.chest, a.hips, ...a.feet]
          let there = 0
          for (const p of five) {
            const w = sub(p, e),
              z = dot(w, ahead)
            if (z > 0.3)
              there +=
                (1 - smooth(0.88, 1.06, Math.max(Math.abs(dot(w, across)) / th, Math.abs(dot(w, up)) / tv) / z)) /
                five.length
          }
          s -= 7 * there * (1 - there)
        }
      if (!best || s > best.score) best = { score: s, way, az, el, one, two }
    }
  const { one, two, way } = best,
    side = one.right,
    w = (u) => smooth(0.25, 0.95, u)
  best.at = (u) => mix3(one.at, two.at, w(u))
  best.eye = (u) => {
    const far = lerp(one.far, two.far, w(u)) * lerp(1.07, 1, u),
      e = add(best.at(u), add(scale(way, far), scale(side, (u - 0.5) * 0.1 * far)))
    return inside(e)
  }
  return best
}
