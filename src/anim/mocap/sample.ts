import type { Numbers, Quat } from '../../math.ts'
import type { Take } from './types.ts'
import { clamp } from '../../math.ts'

export function sample(B: number, take: Take, f: number, q: Float32Array, hip: number[], loop: boolean): void {
  const N = take.n,
    Q = take.q,
    P = take.p,
    last = N - 1
  let i: number, a: number, b: number, c: number, d: number
  if (loop) {
    f = ((f % last) + last) % last
    i = Math.floor(f)
    a = (i - 1 + last) % last
    b = i
    c = (i + 1) % last
    d = (i + 2) % last
  } else {
    f = clamp(f, 0, last)
    i = Math.min(last - 1, Math.floor(f))
    a = Math.max(0, i - 1)
    b = i
    c = i + 1
    d = Math.min(last, i + 2)
  }
  const ga = loop && i < 1 ? -1 : 0,
    gc = loop && i + 1 >= last ? 1 : 0,
    gd = loop && i + 2 >= last ? 1 : 0,
    u = f - i,
    u2 = u * u,
    u3 = u2 * u,
    wa = -0.5 * u3 + u2 - 0.5 * u,
    wb = 1.5 * u3 - 2.5 * u2 + 1,
    wc = -1.5 * u3 + 2 * u2 + 0.5 * u,
    wd = 0.5 * u3 - 0.5 * u2
  a *= B * 4
  b *= B * 4
  c *= B * 4
  d *= B * 4
  for (let k = 0; k < B * 4; k += 4) {
    const s = (x: number) =>
        Q[b + k] * Q[x + k] + Q[b + k + 1] * Q[x + k + 1] + Q[b + k + 2] * Q[x + k + 2] + Q[b + k + 3] * Q[x + k + 3] <
        0
          ? -1
          : 1,
      sa = wa * s(a),
      sc = wc * s(c),
      sd = wd * s(d)
    const x = Q[a + k] * sa + Q[b + k] * wb + Q[c + k] * sc + Q[d + k] * sd,
      y = Q[a + k + 1] * sa + Q[b + k + 1] * wb + Q[c + k + 1] * sc + Q[d + k + 1] * sd,
      z = Q[a + k + 2] * sa + Q[b + k + 2] * wb + Q[c + k + 2] * sc + Q[d + k + 2] * sd,
      w = Q[a + k + 3] * sa + Q[b + k + 3] * wb + Q[c + k + 3] * sc + Q[d + k + 3] * sd,
      l = 1 / Math.hypot(x, y, z, w)
    q[k] = x * l
    q[k + 1] = y * l
    q[k + 2] = z * l
    q[k + 3] = w * l
  }
  a = (a / B / 4) * 3
  b = (b / B / 4) * 3
  c = (c / B / 4) * 3
  d = (d / B / 4) * 3
  for (let k = 0; k < 3; k++) {
    const L = k === 1 ? 0 : P[last * 3 + k] - P[k]
    hip[k] = (P[a + k] + ga * L) * wa + P[b + k] * wb + (P[c + k] + gc * L) * wc + (P[d + k] + gd * L) * wd
  }
}

export function mulTo(a: Numbers, b: Numbers, o: Quat): void {
  const x = a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    y = a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    z = a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    w = a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]
  o[0] = x
  o[1] = y
  o[2] = z
  o[3] = w
}
export function log(A: Numbers, B: Numbers, k: number, o: Float32Array | number[], j: number): void {
  const ax = A[k],
    ay = A[k + 1],
    az = A[k + 2],
    aw = A[k + 3],
    bx = -B[k],
    by = -B[k + 1],
    bz = -B[k + 2],
    bw = B[k + 3]
  let x = aw * bx + ax * bw + ay * bz - az * by,
    y = aw * by - ax * bz + ay * bw + az * bx,
    z = aw * bz + ax * by - ay * bx + az * bw,
    w = aw * bw - ax * bx - ay * by - az * bz
  if (w < 0) {
    x = -x
    y = -y
    z = -z
    w = -w
  }
  const s = Math.hypot(x, y, z),
    m = s < 1e-6 ? 2 : (2 * Math.atan2(s, w)) / s
  o[j] = x * m
  o[j + 1] = y * m
  o[j + 2] = z * m
}
export function exp(x: number, y: number, z: number, B: Numbers, o: Float32Array | number[], k: number): void {
  const a = Math.hypot(x, y, z),
    s = a < 1e-6 ? 0.5 : Math.sin(a / 2) / a,
    w = Math.cos(a / 2)
  x *= s
  y *= s
  z *= s
  const bx = B[k],
    by = B[k + 1],
    bz = B[k + 2],
    bw = B[k + 3]
  const X = w * bx + x * bw + y * bz - z * by,
    Y = w * by - x * bz + y * bw + z * bx,
    Z = w * bz + x * by - y * bx + z * bw,
    W = w * bw - x * bx - y * by - z * bz,
    l = 1 / Math.hypot(X, Y, Z, W)
  o[k] = X * l
  o[k + 1] = Y * l
  o[k + 2] = Z * l
  o[k + 3] = W * l
}
