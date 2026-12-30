// The light field: what arrives from six sides (+x -x +y -y +z -z) at every point of two volumes, measured in Blender with all lamps and all bounced light. A fine volume lies over the
// line on which both fight (z = 0, two metres to each side), a wide one over the whole hall, also for the scenes that end at the gears or at the furnace. Cold and hot light stay apart, so that a mood or the flicker of the steel only changes two numbers. Fighters read it on the graphics card, at every
// pixel; machines and workers have a measuring point of their own. at() gives the same light to the program, for the light at the edges of a body.
// The method (small white faces that look six ways) is the one of the rendering kit, https://github.com/marginsystems/threejs-game-rendering, which keeps one main direction of it; here all six stay.
import * as THREE from 'three'

const PLAIN = { origin: [-6, 0, -2], spacing: [12, 3.6, 5], counts: [2, 2, 2] }, STEPS = 200, many = (v) => v.counts[0] * v.counts[1] * v.counts[2]

// A big wheel is not equally bright all over: the side of the pour gets more. So the light of the lamps comes out of the baked value again and the shader puts it back pixel by pixel.
// at: the measuring point, all: the 12 colours of cube(), lamps: [hot ones, cold ones], each { at, colour, size, cone }. Gives left: what remains (sky, bounced light), seen: the share of the
// lamps' light that arrives, for +x +y +z and -x -y -z, hot then cold. At the measuring point left + seen * lamps is the baked value again
export function split(at, all, lamps) {
  const left = all.map((c) => c.clone()), seen = [0, 1, 2, 3].map(() => new THREE.Vector3()), l = new THREE.Vector3()
  if (at) lamps.forEach((group, g) => { for (let k = 0; k < 6; k++) {
    const a = k >> 1, s = k & 1 ? -1 : 1, c = left[(g ? 0 : 6) + k], sum = new THREE.Vector3()
    for (const o of group) { l.copy(o.at).sub(at); const r = l.length(), d2 = r * r + o.size, n = Math.max(l.getComponent(a) * s, 0) / Math.sqrt(d2); sum.addScaledVector(o.colour, n / d2 / Math.PI * (o.cone ? THREE.MathUtils.smoothstep(l.y / r, .35, .75) : 1)) }
    let share = 0; if (sum.x + sum.y + sum.z > 1e-5) share = Math.min(1, .85 * (c.x + c.y + c.z) / (sum.x + sum.y + sum.z), c.x / sum.x, c.y / sum.y, c.z / sum.z); seen[g * 2 + (k & 1)].setComponent(a, share); c.addScaledVector(sum, -share)
  } })
  return { left, seen }
}

// how much light came through the door of the furnace in the bake: it stood open a little, and its seams always glow (motion in furnace.json)
export const opened = ({ seams, baked }) => seams + (1 - seams) * baked
// How strong the cold and the hot half of the measured light are on the fighters. In a scene the place gets darker (gain), they do not: a face has to be read there as well.
// share: how much of each half is the bounce of a lamp that changes by itself (bake.json). lamps: how strong these burn now, 1: as in the bake. A lamp that is out sends nothing back from the walls
export function onFighters({ cool, hot }, flash = 1, { key = 0, pour = 0, furnace = 0 } = {}, lamps = { key: 1, pour: 1, furnace: 1 }) {
  return [cool * (1 - key) + key * lamps.key, hot * flash * (1 - pour - furnace) + pour * lamps.pour + furnace * lamps.furnace]
}

// raw: field.bin, one byte per colour (see tight() in tools/stage/bake.py), 36 bytes per point: six sides cold, six sides hot. bake: bake.json
export function createLight({ raw, bake } = {}) {
  let meta = bake?.field; const parts = meta?.parts || [], people = meta?.people || 0; if (!meta || raw?.byteLength !== (meta.volumes.reduce((n, v) => n + many(v), 0) + parts.length + people) * 36) meta = null
  const volumes = meta?.volumes || [PLAIN, PLAIN], most = Math.log2(1 + (meta?.range || 1) * STEPS), light = Float32Array.from({ length: 256 }, (_, i) => (2 ** (i / 255 * most) - 1) / STEPS), half = Uint16Array.from(light, (x) => THREE.DataUtils.toHalfFloat(x))
  const bytes = meta ? new Uint8Array(raw) : new Uint8Array((many(PLAIN) * 2) * 36).fill(48), one = THREE.DataUtils.toHalfFloat(1), starts = [0, many(volumes[0])], after = starts[1] + many(volumes[1])
  // one picture in depth per volume: twelve blocks one behind the other, cold +x -x +y -y +z -z, then hot
  const deep = volumes.map((v, k) => {
    const n = many(v), px = new Uint16Array(n * 12 * 4), from = starts[k] * 36; for (let s = 0; s < 12; s++) for (let p = 0, o = s * n * 4, b = from + s * 3; p < n; p++, o += 4, b += 36) { px[o] = half[bytes[b]]; px[o + 1] = half[bytes[b + 1]]; px[o + 2] = half[bytes[b + 2]]; px[o + 3] = one }
    const t = new THREE.Data3DTexture(px, v.counts[0], v.counts[1], v.counts[2] * 12); t.type = THREE.HalfFloatType; t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t
  }), v3 = (k) => ({ value: volumes.map((v) => new THREE.Vector3(...v[k])) }), warm = { value: new THREE.Vector2(1, 1) }
  const field = { uniforms: { tField: { value: deep[0] }, tHall: { value: deep[1] }, uFieldAt: v3('origin'), uFieldStep: v3('spacing'), uFieldN: v3('counts'), uWarm: warm }, at }

  // light at a place on a surface that looks along n: the nearest point of the volume it lies in
  function at(p, n, out = [0, 0, 0]) {
    let k = 0, c = null; for (; k < 2; k++) { const v = volumes[k]; c = p.map((x, i) => Math.round((x - v.origin[i]) / v.spacing[i])); if (k || c.every((x, i) => x >= 0 && x < v.counts[i])) break }
    const { counts: m } = volumes[k], [x, y, z] = c.map((a, i) => Math.max(0, Math.min(m[i] - 1, a))), o = (starts[k] + x + y * m[0] + z * m[0] * m[1]) * 36; out[0] = out[1] = out[2] = 0
    for (let i = 0; i < 3; i++) { const w = n[i] * n[i], s = i * 2 + (n[i] < 0 ? 1 : 0); for (let j = 0; j < 3; j++) out[j] += w * (light[bytes[o + s * 3 + j]] * warm.value.x + light[bytes[o + 18 + s * 3 + j]] * warm.value.y) } return out
  }

  // six directions in cold and hot light for one machine part: 12 colours for the shader
  function cube(name) {
    const i = meta ? parts.indexOf(name) : -1, out = []; for (let k = 0; k < 12; k++) { const o = (after + i) * 36 + k * 3; out.push(i < 0 ? new THREE.Vector3(k < 6 ? .10 : .05, k < 6 ? .10 : .035, k < 6 ? .11 : .02) : new THREE.Vector3(light[bytes[o]], light[bytes[o + 1]], light[bytes[o + 2]])) }
    return out
  }

  // the same for all workers: a small picture, 12 colours across, one row per worker, light = (value / 255) ^ 2.5 * reach. reach is the brightest light on any of them
  const rows = meta ? people : 1, px = new Uint8Array(12 * rows * 4).fill(meta ? 255 : 72), on = (p, k, c) => light[bytes[(after + parts.length + p) * 36 + k * 3 + c]]; let reach = .5
  if (meta) { for (let i = (after + parts.length) * 36, e = i + rows * 36; i < e; i++) reach = Math.max(reach, light[bytes[i]]); for (let p = 0; p < rows; p++) for (let k = 0; k < 12; k++) for (let c = 0; c < 3; c++) px[(p * 12 + k) * 4 + c] = Math.round((on(p, k, c) / reach) ** .4 * 255) }
  const crowd = new THREE.DataTexture(px, 12, rows); crowd.minFilter = crowd.magFilter = THREE.NearestFilter; crowd.needsUpdate = true
  return { field, volumes, parts, mix(cool, hot) { warm.value.set(cool, hot) }, cube, people: crowd, rows, reach: meta ? reach : 2, baked: !!meta, dispose() { for (const t of deep) t.dispose(); crowd.dispose() } }
}
