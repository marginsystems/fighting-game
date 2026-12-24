// The baked light that moving things walk through. The volume over the fight has the format of the rendering kit (loadProbes), so fighters read it on the graphics card;
// here its two layers (cold and hot) are mixed again whenever a mood or the flicker of the steel changes them. Machines and workers have a measuring point of their own:
// both halves go to their shaders as they are, and the shaders weigh them with uCool and uHot, so they need no mixing here.
import * as THREE from 'three'
import { createProbes } from './kit/probes.js'

const RED = .2126, GREEN = .7152, BLUE = .0722, clamp = THREE.MathUtils.clamp

// grid: grid.json, reduced: probes.bin (8 bytes per point), raw: layers.bin (36 bytes per point: +x -x +y -y +z -z, red green blue, cold then hot)
export function createLight({ grid, reduced, raw, bake }) {
  if (!grid || !reduced) { grid = { origin: [-6, 0, -2], spacing: [12, 3.6, 5], counts: [2, 2, 2], atlas: [0, 0, 1, 1], range: 1 }; const a = new Uint8Array(64); for (let i = 0; i < 8; i++) { a.set([128, 160, 128, 20], i * 4); a.set([20, 20, 20, 30], 32 + i * 4) } reduced = a.buffer; raw = null }
  const field = createProbes(reduced, grid), [nx, ny, nz] = grid.counts, n = nx * ny * nz, A = field.uniforms.streetDirection.value, B = field.uniforms.streetColor.value, a = A.image.data, b = B.image.data
  const meta = bake?.layers, bytes = raw && meta && raw.byteLength === (n + meta.parts.length + meta.people) * 36 ? new Uint8Array(raw) : null, table = new Float32Array(256); for (let i = 0; i < 256; i++) table[i] = (i / 255) ** 2.5 * (meta?.range || 2)
  let was = [1, 1]

  // the same reduction as in the kit: main direction and strength, its colour, soft light from all sides
  function mix(cool, hot) {
    if (!bytes || Math.abs(cool - was[0]) + Math.abs(hot - was[1]) < .02) return; was = [cool, hot]
    const v = mix.v || (mix.v = new Float32Array(18))
    for (let p = 0; p < n; p++) {
      const o = p * 36, k = p * 4; for (let i = 0; i < 18; i++) v[i] = table[bytes[o + i]] * cool + table[bytes[o + 18 + i]] * hot
      let x = 0, y = 0, z = 0, soft = 0, r = 0, g = 0, l = 0
      for (let c = 0; c < 3; c++) { const w = c === 0 ? RED : c === 1 ? GREEN : BLUE; x += (v[c] - v[3 + c]) * w; y += (v[6 + c] - v[9 + c]) * w; z += (v[12 + c] - v[15 + c]) * w; soft += Math.min(v[c], v[3 + c]) + Math.min(v[6 + c], v[9 + c]) + Math.min(v[12 + c], v[15 + c]) }
      const s = Math.sqrt(x * x + y * y + z * z), i = 1 / Math.max(s, 1e-6); x *= i; y *= i; z *= i; r = (v[0] - v[3]) * x + (v[6] - v[9]) * y + (v[12] - v[15]) * z; g = (v[1] - v[4]) * x + (v[7] - v[10]) * y + (v[13] - v[16]) * z; l = (v[2] - v[5]) * x + (v[8] - v[11]) * y + (v[14] - v[17]) * z
      a[k] = x * 127.5 + 128; a[k + 1] = y * 127.5 + 128; a[k + 2] = z * 127.5 + 128; a[k + 3] = Math.min(255, s * 127.5 + .5); b[k] = clamp(r * 127.5 + .5, 0, 255); b[k + 1] = clamp(g * 127.5 + .5, 0, 255); b[k + 2] = clamp(l * 127.5 + .5, 0, 255); b[k + 3] = Math.min(255, soft / 9 * 255 + .5)
    }
    A.needsUpdate = B.needsUpdate = true
  }

  // six directions in cold and hot light for one machine part: 12 colours for the shader
  function cube(name) {
    const i = meta ? meta.parts.indexOf(name) : -1, out = []; for (let k = 0; k < 12; k++) { const o = (n + i) * 36 + k * 3; out.push(i < 0 || !bytes ? new THREE.Vector3(k < 6 ? .10 : .05, k < 6 ? .10 : .035, k < 6 ? .11 : .02) : new THREE.Vector3(table[bytes[o]], table[bytes[o + 1]], table[bytes[o + 2]]).multiplyScalar(meta.wide)) }
    return out
  }

  // the same for all workers: a small picture, 12 colours across, one row per worker, light = (value / 255) ^ 2.5 * reach
  const rows = bytes ? meta.people : 1, px = new Uint8Array(12 * rows * 4).fill(bytes ? 255 : 72); if (bytes) for (let p = 0; p < rows; p++) for (let k = 0; k < 12; k++) for (let c = 0; c < 3; c++) px[(p * 12 + k) * 4 + c] = bytes[(n + meta.parts.length + p) * 36 + k * 3 + c]
  const people = new THREE.DataTexture(px, 12, rows); people.minFilter = people.magFilter = THREE.NearestFilter; people.needsUpdate = true
  return { field, mix, cube, people, rows, reach: (meta?.range || 2) * (meta?.wide || 1), baked: !!bytes, dispose() { field.dispose(); people.dispose() } }
}
