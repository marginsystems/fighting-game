// Takes the meshes of a recorded fighter apart: one part per material, without anything that dangles. Which triangle belongs where is read from the picture of shares (see paint.js).
import * as THREE from 'three'
import { weld } from '../shared/load.js'

const KIND = ['skin', 'cloth', 'leather', 'metal'], GRID = [[.333, .333], [.05, .05], [.9, .05], [.05, .9], [.48, .48], [.48, .04], [.04, .48], [.2, .6], [.6, .2], [.2, .2]]
// a box [left, top, right, bottom] or an outline [[x, y], [x, y], ...]
const within = (P, u, v) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > v) !== (P[j][1] > v) && u < (P[j][0] - P[i][0]) * (v - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c }
const inside = (boxes, u, v) => boxes?.some((b) => (Array.isArray(b[0]) ? within(b, u, v) : u >= b[0] && v >= b[1] && u <= b[2] && v <= b[3]))

/* actor: from loadActor, plan: from looks.js { off: boxes in the picture that are left out, joints: names whose pieces are left out, eyes, hair: boxes }
   zone: { data, size } the shares as bytes: skin, cloth, leather, metal. All boxes are in 1400 steps over the picture
   One part more, 'under': the outer surface in one piece without anything loose (plan.loose), for the look into the body */
export function splitActor(actor, plan, zone) {
  const drop = new Set((plan.joints || []).map((n) => actor.index.get(n)).filter((i) => i !== undefined)), bags = new Map(), D = zone.data, N = zone.size
  const share = (u, v) => { const x = Math.min(N - 1, Math.max(0, Math.floor(u * N))), y = Math.min(N - 1, Math.max(0, Math.floor(v * N))); return (y * N + x) * 4 }
  actor.parts.forEach((part, k) => {
    const g = part.geometry, uv = g.attributes.uv, ix = g.index.array, si = g.attributes.skinIndex.array, sw = g.attributes.skinWeight
    for (let t = 0; t < ix.length; t += 3) {
      const [a, b, c] = [ix[t], ix[t + 1], ix[t + 2]], u = [uv.getX(a), uv.getX(b), uv.getX(c)], v = [uv.getY(a), uv.getY(b), uv.getY(c)], mu = (u[0] + u[1] + u[2]) / 3 * 1400, mv = (v[0] + v[1] + v[2]) / 3 * 1400
      if (inside(plan.off, mu, mv)) continue
      if (drop.size && [a, b, c].some((i) => [0, 1, 2, 3].some((j) => sw.getComponent(i, j) > .2 && drop.has(si[i * 4 + j])))) continue
      let kinds = null; if (inside(plan.eyes, mu, mv)) kinds = ['eyes']; else if (inside(plan.hair, mu, mv)) kinds = ['hair']; else for (const [kind, boxes] of Object.entries(plan.only || {})) if (inside(boxes, mu, mv)) kinds = [kind]
      if (!kinds) { const seen = new Set(); for (const [p, q] of GRID) { const o = share(u[0] + (u[1] - u[0]) * p + (u[2] - u[0]) * q, v[0] + (v[1] - v[0]) * p + (v[2] - v[0]) * q); let best = 0; for (let j = 1; j < 4; j++) if (D[o + j] > D[o + best]) best = j; seen.add(KIND[best]) } kinds = [...seen] }
      if (kinds[0] !== 'eyes' && kinds[0] !== 'hair' && !inside(plan.loose, mu, mv)) kinds.push('under')
      for (const kind of kinds) { const id = kind + ':' + k; if (!bags.has(id)) bags.set(id, { kind, part, list: [] }); bags.get(id).list.push(a, b, c) }
    }
  })
  // pieces of one kind become one part
  const kinds = new Map(); for (const b of bags.values()) { if (!kinds.has(b.kind)) kinds.set(b.kind, []); kinds.get(b.kind).push(b) }
  return [...kinds].map(([kind, list]) => { const geometry = gather(list), twin = weld(geometry.attributes.position.array); return { name: kind + '_' + actor.who, kind, geometry, twin, shapes: null, dict: null, extras: {}, src: { map: true, color: null, roughness: 1 } } })
}

function gather(list) {
  const P = [], N = [], U = [], S = [], W = [], X = []
  for (const { part, list: tri } of list) {
    const g = part.geometry, a = g.attributes, own = new Map()
    for (const i of tri) {
      let k = own.get(i); if (k === undefined) {
        k = P.length / 3; own.set(i, k); P.push(a.position.getX(i), a.position.getY(i), a.position.getZ(i)); N.push(a.normal.getX(i), a.normal.getY(i), a.normal.getZ(i)); U.push(a.uv.getX(i), a.uv.getY(i))
        let s = 0; for (let j = 0; j < 4; j++) s += a.skinWeight.getComponent(i, j); for (let j = 0; j < 4; j++) { S.push(a.skinIndex.getComponent(i, j)); W.push(s > 0 ? a.skinWeight.getComponent(i, j) / s : j ? 0 : 1) }
      } X.push(k)
    }
  }
  const g = new THREE.BufferGeometry(), put = (n, data, w) => g.setAttribute(n, new THREE.BufferAttribute(data, w)); put('position', new Float32Array(P), 3); put('normal', new Float32Array(N), 3); put('uv', new Float32Array(U), 2); put('skinIndex', new Uint16Array(S), 4); put('skinWeight', new Float32Array(W), 4); g.setIndex(new THREE.BufferAttribute(new Uint32Array(X), 1)); return g
}

// the middle and the size of the ball that points lie on
export function ball(p, own) {
  const m = [0, 0, 0]; for (const i of own) for (let c = 0; c < 3; c++) m[c] += p[i * 3 + c] / own.length
  const A = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], B = [0, 0, 0, 0]
  for (const i of own) { const r = [p[i * 3] - m[0], p[i * 3 + 1] - m[1], p[i * 3 + 2] - m[2], 1], s = r[0] * r[0] + r[1] * r[1] + r[2] * r[2]; for (let a = 0; a < 4; a++) { for (let b = 0; b < 4; b++) A[a][b] += r[a] * r[b]; B[a] += r[a] * s } }
  for (let a = 0; a < 4; a++) { let k = a; for (let b = a + 1; b < 4; b++) if (Math.abs(A[b][a]) > Math.abs(A[k][a])) k = b; [A[a], A[k]] = [A[k], A[a]]; [B[a], B[k]] = [B[k], B[a]]; for (let b = a + 1; b < 4; b++) { const f = A[b][a] / A[a][a]; for (let c = a; c < 4; c++) A[b][c] -= f * A[a][c]; B[b] -= f * B[a] } }
  const x = [0, 0, 0, 0]; for (let a = 3; a >= 0; a--) { let s = B[a]; for (let b = a + 1; b < 4; b++) s -= A[a][b] * x[b]; x[a] = s / A[a][a] }
  const c = [x[0] / 2, x[1] / 2, x[2] / 2]; return { mid: [m[0] + c[0], m[1] + c[1], m[2] + c[2]], r: Math.sqrt(Math.max(1e-8, x[3] + c[0] ** 2 + c[1] ** 2 + c[2] ** 2)) }
}
