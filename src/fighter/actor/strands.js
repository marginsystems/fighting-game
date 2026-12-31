// Loose hair. The hair of a recorded fighter is a smooth shell with one clean edge, like a helmet. Here grow locks that break up that edge, and single strands that stand off the shell.
// Both follow the painted way of the strands and become part of the hair mesh, so they get its colour, its light and its movement.
//   a lock is a flat tapering strip; a strand is a line that the vertex program widens toward the camera (attribute strand: way * (1 + rank), half width with its side as sign).
//   Strands only show in close pictures, those with a low rank first: thinner than a pixel they would flicker
import * as THREE from 'three'
import { weld } from '../shared/load.js'
import { add, sub, mad, dot, cross, unit, len, clamp, lerp, smooth, chance } from '../../math.js'

const GRID = 1024, STEP = .004, DOWN = [0, -1, 0]

/* part: the hair from splitActor, way: { data, size } bytes of the mask picture (r, g = cos and sin of twice the angle, a = 1/2 marks hair), head: the joint of the head
   o: { top: no loose edge above this height over the joint, locks: millimetres between two locks, thin: strands along the edges, slim: width of the locks (1), down: short soft hairs along the edges, fly: strands anywhere, ears: [x, y, z, r] a ball around one ear, counted from the joint, for both sides: loose hair stays short there, seed } */
export function growStrands(part, way, head, o = {}) {
  const { top = .15, locks = 3, thin = 520, slim = 1, down = 0, fly = 760, ears = null, seed = 7 } = o, g = part.geometry, P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv.array, I = g.index.array, rnd = chance(seed), id = part.twin.id
  const at = (A, i, w = 3) => (w === 3 ? [A[i * 3], A[i * 3 + 1], A[i * 3 + 2]] : [A[i * 2], A[i * 2 + 1]]), bell = () => (rnd() + rnd() + rnd()) / 1.5 - 1

  // which triangle lies at a place of the picture, and what the body is like there
  const grid = new Int32Array(GRID * GRID).fill(-1)
  const share = (t, u, v) => { const [a, b, c] = [0, 1, 2].map((k) => at(U, I[t + k], 2)), d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]) || 1e-12, x = ((b[1] - c[1]) * (u - c[0]) + (c[0] - b[0]) * (v - c[1])) / d, y = ((c[1] - a[1]) * (u - c[0]) + (a[0] - c[0]) * (v - c[1])) / d; return [x, y, 1 - x - y] }
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => at(U, I[t + k], 2)), lo = (k) => Math.max(0, Math.floor(Math.min(a[k], b[k], c[k]) * GRID)), hi = (k) => Math.min(GRID - 1, Math.ceil(Math.max(a[k], b[k], c[k]) * GRID))
    for (let y = lo(1); y <= hi(1); y++) for (let x = lo(0); x <= hi(0); x++) { const w = share(t, (x + .5) / GRID, (y + .5) / GRID); if (Math.min(...w) > -.02) grid[y * GRID + x] = t }
  }
  const spot = (t, u, v) => {
    let w = share(t, u, v).map((x) => Math.max(x, 0)); const s = w[0] + w[1] + w[2]; w = w.map((x) => x / s); let p = [0, 0, 0], n = [0, 0, 0]; for (let k = 0; k < 3; k++) { p = mad(p, at(P, I[t + k]), w[k]); n = mad(n, at(N, I[t + k]), w[k]) }
    return { t, u, v, p, n: unit(n) }
  }
  const find = (u, v) => { const x = Math.floor(u * GRID), y = Math.floor(v * GRID), t = x < 0 || y < 0 || x >= GRID || y >= GRID ? -1 : grid[y * GRID + x]; return t < 0 ? null : spot(t, u, v) }
  // the way of the strands: as a step in the picture, and as metres on the body for one whole picture
  const along = ({ t, u, v }) => {
    const x = clamp(Math.floor(u * way.size), 0, way.size - 1), y = clamp(Math.floor(v * way.size), 0, way.size - 1), k = (y * way.size + x) * 4; if (way.data[k + 3] > 190) return null
    const a = .5 * Math.atan2(way.data[k + 1] / 127.5 - 1, way.data[k] / 127.5 - 1), d = [Math.cos(a), Math.sin(a)], [A, B, C] = [0, 1, 2].map((j) => at(P, I[t + j])), [a2, b2, c2] = [0, 1, 2].map((j) => at(U, I[t + j], 2))
    const s1 = b2[0] - a2[0], t1 = b2[1] - a2[1], s2 = c2[0] - a2[0], t2 = c2[1] - a2[1], q = 1 / (s1 * t2 - s2 * t1 || 1e-12), e1 = sub(B, A), e2 = sub(C, A), pu = mad([0, 0, 0], sub(mad([0, 0, 0], e1, t2), mad([0, 0, 0], e2, t1)), q), pv = mad([0, 0, 0], sub(mad([0, 0, 0], e2, s1), mad([0, 0, 0], e1, s2)), q)
    return { d, way: add(mad([0, 0, 0], pu, d[0]), mad([0, 0, 0], pv, d[1])) }
  }
  // follows the strands over the shell, first: which way to start
  function trace(from, first, long) {
    const out = [from]; let now = from, last = first
    for (let s = 0; s < long; s += STEP) { const w = along(now); if (!w) break; const l = len(w.way); if (l < 1e-6) break; const k = dot(w.way, last) < 0 ? -1 : 1, next = find(now.u + w.d[0] * k * STEP / l, now.v + w.d[1] * k * STEP / l); if (!next || len(sub(next.p, now.p)) > STEP * 3) break; last = mad([0, 0, 0], w.way, k / l); out.push(next); now = next }
    return out
  }
  // from the last place on the shell on through the air: it goes on, sinks and turns a little to the side
  // On the picture it goes back over the shell, on a short path in shorter steps: two rows in one place would leave the drawing program without a way of the strands, and it would draw glaring dots
  function fall(path, long, { sink = .5, turn = 0, out = .12 } = {}, rows = 4) {
    const n = path.length, end = path[n - 1], pace = Math.min(1, (n - 1) / rows), there = (x) => { const i = Math.min(n - 2, Math.floor(x)), a = path[i], b = path[i + 1]; return { t: x - i < .5 ? a.t : b.t, u: lerp(a.u, b.u, x - i), v: lerp(a.v, b.v, x - i) } }; let d = unit(sub(end.p, path[Math.max(0, n - 3)].p)), p = end.p; const side = unit(cross(end.n, d)), list = path.slice()
    for (let k = 1; k <= rows; k++) { d = unit(add(add(mad(mad([0, 0, 0], d, 1), DOWN, sink * k / rows * .7), mad([0, 0, 0], side, turn / rows)), mad([0, 0, 0], end.n, out / rows))); p = mad(p, d, long / rows); list.push({ p, n: end.n, ...there(n - 1 - k * pace), free: k / rows }) }
    return list
  }

  const V = { p: [], n: [], u: [], s: [], i: [] }, base = P.length / 3
  // a flat strip that starts under the shell, comes out of it and ends in a point
  function lock(all, half, lift) {
    const n = Math.min(all.length, 9), path = Array.from({ length: n }, (_, k) => all[Math.round(k * (all.length - 1) / (n - 1))]), first = base + V.p.length / 3
    path.forEach((q, k) => {
      const a = path[Math.max(0, k - 1)].p, b = path[Math.min(n - 1, k + 1)].p, d = unit(sub(b, a)), side = unit(cross(q.n, d)), x = k / (n - 1), w = half * smooth(0, .35, x) * (1 - (q.free || 0) ** 1.6), up = lerp(-.0008, lift, smooth(0, .5, x)), back = along(q)
      for (const s of [-1, 1]) { V.p.push(...mad(mad(q.p, q.n, up), side, w * s)); V.n.push(...unit(mad(q.n, side, s * .45))); let u = q.u, v = q.v; if (back) { const l = len(back.way) || 1, k2 = w * s / l; u -= back.d[1] * k2; v += back.d[0] * k2 } V.u.push(u, v); V.s.push(0, 0, 0, 0) }
      if (k) { const [a0, a1, b0, b1] = [first + k * 2 - 2, first + k * 2 - 1, first + k * 2, first + k * 2 + 1]; V.i.push(a0, b0, a1, a1, b0, b1) }
    })
  }
  // a line, both of its edges in the same place. rank 0 shows first, 1 only from very near
  function strand(all, half, rank, lift, off = [0, 0, 0], most = 7) {
    const n = Math.min(all.length, most), path = Array.from({ length: n }, (_, k) => all[Math.round(k * (all.length - 1) / (n - 1))]), first = base + V.p.length / 3
    path.forEach((q, k) => {
      const a = path[Math.max(0, k - 1)].p, b = path[Math.min(n - 1, k + 1)].p, d = mad([0, 0, 0], unit(sub(b, a)), 1 + rank), x = k / (n - 1), w = k === n - 1 ? 0 : half * (1 - .55 * x), p = add(mad(q.p, q.n, lift(x)), mad([0, 0, 0], off, 1 - .7 * x))
      for (const s of [-1, 1]) { V.p.push(...p); V.n.push(...q.n); V.u.push(q.u, q.v); V.s.push(...d, w * s) }
      if (k) { const [a0, a1, b0, b1] = [first + k * 2 - 2, first + k * 2 - 1, first + k * 2, first + k * 2 + 1]; V.i.push(a0, b0, a1, a1, b0, b1) }
    })
  }

  // the free edges of the shell: sides of only one triangle
  const edges = new Map(); for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) { const a = I[t + k], b = I[t + (k + 1) % 3], x = Math.min(id[a], id[b]) * part.twin.count + Math.max(id[a], id[b]), e = edges.get(x); if (e) e.many++; else edges.set(x, { many: 1, t, a, b, c: I[t + (k + 2) % 3] }) }
  const rim = [...edges.values()].filter((e) => e.many === 1).map((e) => { const a = at(P, e.a), b = at(P, e.b), c = at(P, e.c), l = len(sub(b, a)), d = unit(sub(b, a)); let out = sub(mad(a, d, dot(sub(c, a), d)), c); out = unit(out); return { ...e, l, out, y: (a[1] + b[1]) / 2 - head[1] } }).filter((e) => e.l > 1e-4 && e.y < top)
  const onEdge = (e, x) => { const a = at(U, e.a, 2), b = at(U, e.b, 2), c = at(U, e.c, 2), k = .03; return spot(e.t, lerp(lerp(a[0], b[0], x), c[0], k), lerp(lerp(a[1], b[1], x), c[1], k)) }
  // a path that comes out over the edge there, or nothing if the strands run along it
  const over = (e, x, inner, free, how, least = .35) => { const q = onEdge(e, x), w = along(q); if (!w) return null; const d = unit(w.way), k = dot(d, e.out); if (Math.abs(k) < least) return null; const back = trace(q, mad([0, 0, 0], d, k > 0 ? -1 : 1), inner).reverse(); return back.length < 3 ? null : fall(back, free, how) }

  // beside the ear only a stub: it covers the clean edge of the shell and never lies across the ear
  const short = (e, x, inner, free, how, least) => { const path = over(e, x, inner, free, how, least); return path && ears && path.some((q) => q.free && Math.hypot(q.p[0] - head[0] - ears[0], q.p[1] - head[1] - ears[1], Math.abs(q.p[2] - head[2]) - ears[2]) < ears[3]) ? over(e, x, inner, .0035, how, least) : path }

  let left = 0, count = { locks: 0, thin: 0, down: 0, fly: 0 }
  for (const e of rim) for (left += e.l; left > 0; left -= locks * .001 * (.6 + .8 * rnd())) { const path = short(e, clamp(1 - left / e.l), .020 + rnd() * .022, .004 + .012 * rnd() ** 1.8, { sink: .2 + rnd() * .3, turn: bell() * .8, out: .06 }, .14); if (path) { lock(path, (.0005 + .0016 * rnd() ** 1.6) * slim, .0004 + rnd() * .0010); count.locks++ } }
  const whole = rim.reduce((s, e) => s + e.l, 0), any = () => { let x = rnd() * whole; for (const e of rim) { if ((x -= e.l) <= 0) return e } return rim[0] }
  for (let k = 0; rim.length && k < thin; k++) {
    const path = short(any(), rnd(), .02 + rnd() * .03, .006 + .026 * rnd() ** 2, { sink: .1 + rnd() * .6, turn: bell() * 1.3, out: .1 + rnd() * .4 }, .08); if (!path) continue; const many = 1 + Math.floor(rnd() ** 2 * 3.5), up = .0006 + rnd() * .0018
    for (let j = 0; j < many; j++) { strand(path, .00018 + rnd() * .00020, rnd(), (x) => lerp(-.0006, up, smooth(0, .5, x)), [bell() * .002, bell() * .002, bell() * .002]); count.thin++ }
  }
  // short soft hairs close to the skin fill the gaps between the points of the locks. They lie flat and all go nearly the same way
  for (let k = 0; rim.length && k < down; k++) { const path = short(any(), rnd(), .012 + rnd() * .012, .004 + .009 * rnd() ** 1.4, { sink: .1 + rnd() * .3, turn: bell() * .5, out: -.05 }, .08); if (path) { strand(path, .00012 + rnd() * .00014, rnd() * .6, () => -.0002, [0, 0, 0], 4); count.down++ } }
  // strands that stand off anywhere, more of them from the larger triangles
  const size = []; let sum = 0; for (let t = 0; t < I.length; t += 3) { sum += len(cross(sub(at(P, I[t + 1]), at(P, I[t])), sub(at(P, I[t + 2]), at(P, I[t])))); size.push(sum) }
  for (let k = 0; k < fly; k++) {
    const x = rnd() * sum, t = Math.max(0, size.findIndex((s) => s >= x)) * 3; let a = rnd(), b = rnd(); if (a + b > 1) { a = 1 - a; b = 1 - b } const [A, B, C] = [0, 1, 2].map((j) => at(U, I[t + j], 2)), q = spot(t, A[0] + (B[0] - A[0]) * a + (C[0] - A[0]) * b, A[1] + (B[1] - A[1]) * a + (C[1] - A[1]) * b), w = along(q); if (!w) continue
    const d = unit(w.way), path = trace(q, mad([0, 0, 0], d, (d[1] < 0 ? 1 : -1) * (rnd() < .8 ? 1 : -1)), .020 + rnd() * .045); if (path.length < 5) continue
    const high = .0012 + .010 * rnd() ** 2.6, end = rnd() < .45 ? 1.5 : 2.6; strand(path, .00016 + rnd() * .00016, rnd(), (s) => -.0005 + high * Math.sin(s * end), [bell() * .001, 0, bell() * .001]); count.fly++
  }

  // everything into one mesh. All of it hangs on the head
  const more = V.p.length / 3, joint = o.joint, A = g.attributes, join = (name, w, extra, Kind = Float32Array) => { const old = A[name]?.array, out = new Kind((base + more) * w); if (old) out.set(old); out.set(extra, base * w); g.setAttribute(name, new THREE.BufferAttribute(out, w)) }
  // strips look outward on their front
  for (let i = 0; i < V.i.length; i += 3) { const q = [0, 1, 2].map((k) => (V.i[i + k] - base) * 3), p = q.map((k) => [V.p[k], V.p[k + 1], V.p[k + 2]]), n = [V.n[q[0]], V.n[q[0] + 1], V.n[q[0] + 2]]; if (dot(cross(sub(p[1], p[0]), sub(p[2], p[0])), n) < 0) [V.i[i + 1], V.i[i + 2]] = [V.i[i + 2], V.i[i + 1]] }
  join('position', 3, V.p); join('normal', 3, V.n); join('uv', 2, V.u); join('strand', 4, V.s); const si = [], sw = []; for (let i = 0; i < more; i++) { si.push(joint, 0, 0, 0); sw.push(1, 0, 0, 0) } join('skinIndex', 4, si, Uint16Array); join('skinWeight', 4, sw)
  const ix = new Uint32Array(I.length + V.i.length); ix.set(I); ix.set(V.i, I.length); g.setIndex(new THREE.BufferAttribute(ix, 1)); part.twin = weld(g.attributes.position.array); return count
}

// the parts of the drawing program: strands turn toward the camera and show by nearness (vNear from looks.js)
export const STRAND = {
  vtop: '#ifndef CASTER\nattribute vec4 strand; varying vec4 vStrand;\n#endif',
  vertex: /* glsl */`#ifndef CASTER
vStrand = vec4(0.);
if (dot(strand.xyz, strand.xyz) > .5) {
  float rank = length(strand.xyz) - 1., show = smoothstep(rank * 1.5 + .85, rank * 1.5 + 1.25, vNear); vec4 q = texelFetch(uPose, ivec2(int(skinIndex.x + .5), 0), 0);
  vec3 along = turn(q, normalize(strand.xyz)), eye = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz - transformed; transformed += normalize(cross(along, eye)) * sign(strand.w) * max(abs(strand.w), .0009 / vNear * step(1e-7, abs(strand.w))) * show; vStrand = vec4((modelViewMatrix * vec4(along, 0.)).xyz, 1.);
}
#endif`,
  top: '#ifndef CASTER\nvarying vec4 vStrand;\n#endif',
}
