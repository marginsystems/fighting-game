// The seams of the painted picture. Her skin lies in the picture in several pieces, and where two of them meet the painter did not always use the same tone: a straight edge behind the ear.
// Every point on a seam lies in the picture more than once. All of its places get the same tone, and the change fades out over the points around it.
const ROUNDS = 14, FADE = .86, MOST = .45, REACH = 2

/* part: the skin from splitActor, map: { data, size } bytes of the painted colour
   gives three numbers for each point: what the colour is multiplied with, minus 1 (0 = no change) */
export function mendSeams(part, { data, size }) {
  const g = part.geometry, U = g.attributes.uv.array, I = g.index.array, n = U.length / 2, id = part.twin.id, out = new Float32Array(n * 3), fixed = new Uint8Array(n), places = Array.from({ length: part.twin.count }, () => [])
  for (const i of new Set(I)) places[id[i]].push(i)
  // light, not bytes: the middle of a small square around the place
  const tone = (i) => { const c = [0, 0, 0], x = Math.floor(U[i * 2] * size), y = Math.floor(U[i * 2 + 1] * size); for (let b = -REACH; b <= REACH; b++) for (let a = -REACH; a <= REACH; a++) { const k = (Math.min(size - 1, Math.max(0, y + b)) * size + Math.min(size - 1, Math.max(0, x + a))) * 4; for (let j = 0; j < 3; j++) c[j] += (data[k + j] / 255) ** 2.2 } return c.map((v) => v / (REACH * 2 + 1) ** 2 + 1e-4) }
  for (const all of places) {
    if (!all.some((i) => Math.hypot(U[i * 2] - U[all[0] * 2], U[i * 2 + 1] - U[all[0] * 2 + 1]) > .004)) continue
    const own = all.map(tone), mid = [0, 1, 2].map((j) => own.reduce((s, c) => s + Math.log(c[j]), 0) / own.length), f = own.map((c) => c.map((v, j) => mid[j] - Math.log(v)))
    if (f.some((c) => c.some((v) => Math.abs(v) > MOST))) continue          // something else is painted there: a bandage, a strap, dirt
    all.forEach((i, k) => { out.set(f[k], i * 3); fixed[i] = 1 })
  }
  // points around it, each the faded middle of its neighbours
  const near = Array.from({ length: n }, () => new Set()); for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) { near[I[t + k]].add(I[t + (k + 1) % 3]); near[I[t + k]].add(I[t + (k + 2) % 3]) }
  for (let r = 0; r < ROUNDS; r++) { const old = out.slice(); for (let i = 0; i < n; i++) if (!fixed[i] && near[i].size) for (let j = 0; j < 3; j++) { let s = 0; for (const q of near[i]) s += old[q * 3 + j]; out[i * 3 + j] = s / near[i].size * FADE } }
  for (let i = 0; i < out.length; i++) out[i] = Math.exp(out[i]) - 1
  return out
}
