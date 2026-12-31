// What stands in front is drawn first, in the hall as well. A card leaves out a dot that something nearer already covers, but only when the nearer thing came before.
// The hall came out of its file as one mesh for each material, each from the gallery behind the camera to the back wall: in the middle of a fight 2.4 million dots of it were worked out where .9 million would do.
// So the hall has zones of depth, drawn one after the other. A mesh that stands in several of them becomes a few pieces that use the same corners. This happens once, while the hall is loaded, and costs no picture anything.
// The picture is the same, solid things hide each other whatever comes first. Only where two surfaces lie exactly on each other the later one shows: so inside of a zone everything keeps the turn it had, and the floor comes after what lies on it.
// Deep means along z: the camera of the fight looks along -z from wherever it stands, and on every line from it the nearer thing has the larger z
import * as THREE from 'three'

const EDGES = [-5.5, -9, -12.4], HOME = 5.2, LEAST = .1          // the ring, the crowd and the machines, the furnaces, the back wall. HOME: where the camera of the fight stands. LEAST: what covers less than this (square metres seen from one metre away) gets no draw of its own
const TURN = [-.8, -.6, -.5, -.4], UNDER = -.02          // after the fighters (-1), before the sky (1). UNDER: what lies lower than this in the ring is hidden by the floor
export const FLOOR = -.7

const zoneOf = (z) => { let e = 0; while (e < EDGES.length && z < EDGES[e]) e++; return e }

// the whole triangles of a list of corners in the order of their keys (whole numbers from 0, below many). Those with the same key stay as they were. The keys come back in the new order as well
export function sorted(ix, keys, many) {
  const n = keys.length, at = new Uint32Array(many + 1), out = new ix.constructor(ix.length), now = new keys.constructor(n); for (let i = 0; i < n; i++) at[keys[i] + 1]++; for (let i = 1; i <= many; i++) at[i] += at[i - 1]
  for (let i = 0, o = 0; i < n; i++, o += 3) { const j = at[keys[i]]++, q = j * 3; now[j] = keys[i]; out[q] = ix[o]; out[q + 1] = ix[o + 1]; out[q + 2] = ix[o + 2] } return { ix: out, keys: now }
}

// one row of a matrix over all corners of a mesh: how far to the side (0), how high (1) or how deep (2) they stand in the hall
function row(g, m, r) {
  const p = g.attributes.position, d = p.isInterleavedBufferAttribute ? p.data.array : p.array, step = p.isInterleavedBufferAttribute ? p.data.stride : p.itemSize, from = p.offset || 0, k = p.normalized ? 1 / { Int8Array: 127, Uint8Array: 255, Int16Array: 32767, Uint16Array: 65535 }[d.constructor.name] : 1, e = m.elements, a = e[r] * k, b = e[r + 4] * k, c = e[r + 8] * k, w = e[r + 12], out = new Float32Array(p.count)
  for (let i = 0, o = from; i < out.length; i++, o += step) out[i] = d[o] * a + d[o + 1] * b + d[o + 2] * c + w; return out
}

// a part of the hall that never moves. Its own triangles change places in the list, and the pieces are new meshes beside it, which come back
export function zones(mesh) {
  mesh.updateWorldMatrix(true, false); const g = mesh.geometry, [x, y, z] = [0, 1, 2].map((r) => row(g, mesh.matrixWorld, r)), old = g.index.array, n = old.length / 3, keys = new Uint8Array(n), size = TURN.map(() => 0), many = TURN.map(() => 0), [e0, e1, e2] = EDGES
  for (let i = 0, o = 0; i < n; i++, o += 3) {
    const u = old[o], v = old[o + 1], w = old[o + 2], far = Math.min(z[u], z[v], z[w]), e = keys[i] = far < e2 ? 3 : far < e1 ? 2 : far < e0 || Math.max(y[u], y[v], y[w]) < UNDER ? 1 : 0; many[e]++
    if (far < HOME) { const a = x[v] - x[u], b = y[v] - y[u], c = z[v] - z[u], d = x[w] - x[u], f = y[w] - y[u], h = z[w] - z[u], way = Math.max(1, HOME - far); size[e] += Math.sqrt((b * h - c * f) ** 2 + (c * d - a * h) ** 2 + (a * f - b * d) ** 2) / 2 / way / way }
  }
  // what is too small joins the zone behind it, and the last one the zone before
  const goes = [0, 1, 2, 3]; for (let e = 0, has = many.filter(Boolean).length; e < 4 && has > 1; e++) if (many[e] && size[e] < LEAST) { let to = e + 1; while (to < 4 && !many[to]) to++; if (to > 3) { to = e - 1; while (!many[to]) to-- } many[to] += many[e]; size[to] += size[e]; many[e] = 0; has--; for (let k = 0; k < 4; k++) if (goes[k] === e) goes[k] = to }
  for (let i = 0; i < n; i++) keys[i] = goes[keys[i]]; const live = [0, 1, 2, 3].filter((e) => many[e]); mesh.renderOrder = TURN[live[0]]; if (live.length < 2) return []
  old.set(sorted(old, keys, 4).ix); if (!g.boundingSphere) g.computeBoundingSphere(); let from = 0
  return live.map((e, k) => {
    const one = k ? mesh.clone() : mesh, own = new THREE.BufferGeometry(); for (const name in g.attributes) own.setAttribute(name, g.attributes[name]); own.setIndex(g.index); own.setDrawRange(from * 3, many[e] * 3); own.boundingSphere = g.boundingSphere; from += many[e]; one.geometry = own; one.renderOrder = TURN[e]
    if (k) { one.updateMatrix(); one.matrixAutoUpdate = false; one.onBeforeRender = mesh.onBeforeRender; mesh.parent.add(one) } return one
  }).slice(1)
}

// a part that moves stays whole: it gets the turn of the zone where it stands, or of a given depth
const box = new THREE.Box3(), mid = new THREE.Vector3()
export function turn(mesh, z = null) { if (z === null) { if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox(); z = box.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld).getCenter(mid).z } mesh.renderOrder = TURN[zoneOf(z)] }

// a worker of the crowd looks at the fight and so at the camera: his chest is drawn before his back, and the outside of a sleeve before its inside. Corners in the pose of the file, z to the front
export function frontFirst(g) { const p = g.attributes.position.array, ix = g.index.array, n = ix.length / 3, keys = new Uint8Array(n); for (let i = 0, o = 0; i < n; i++, o += 3) keys[i] = Math.min(63, Math.max(0, 32 - Math.max(p[ix[o] * 3 + 2], p[ix[o + 1] * 3 + 2], p[ix[o + 2] * 3 + 2]) / .03)); ix.set(sorted(ix, keys, 64).ix) }
