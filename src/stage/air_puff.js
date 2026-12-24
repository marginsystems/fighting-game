// Small noise and cloud pictures made at start-up, shared by molten steel, smoke, steam and dust.
import * as THREE from 'three'
import { chance } from '../math.js'

const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10)
let tiles = null, clouds = null

// one layer of soft noise with p cells that repeats at the edges
function layer(n, p, dice, add) {
  const gx = new Float32Array(p * p), gy = new Float32Array(p * p)
  for (let i = 0; i < p * p; i++) { const a = dice() * 6.2832; gx[i] = Math.cos(a); gy[i] = Math.sin(a) }
  for (let y = 0; y < n; y++) {
    const fy = y * p / n, iy = Math.floor(fy), v = fy - iy, sv = fade(v), y0 = iy * p, y1 = (iy + 1) % p * p
    for (let x = 0; x < n; x++) {
      const fx = x * p / n, ix = Math.floor(fx), u = fx - ix, su = fade(u), x1 = (ix + 1) % p, a = y0 + ix, b = y0 + x1, c = y1 + ix, d = y1 + x1
      const p0 = gx[a] * u + gy[a] * v, p1 = gx[b] * (u - 1) + gy[b] * v, p2 = gx[c] * u + gy[c] * (v - 1), p3 = gx[d] * (u - 1) + gy[d] * (v - 1), q = p0 + (p1 - p0) * su
      add(y * n + x, (q + (p2 + (p3 - p2) * su - q) * sv) * 1.5)
    }
  }
}
function even(a) { let lo = 1e9, hi = -1e9; for (const v of a) { if (v < lo) lo = v; if (v > hi) hi = v } const k = 1 / (hi - lo); for (let i = 0; i < a.length; i++) a[i] = (a[i] - lo) * k; return a }

// red: clouds. green: other clouds. blue: distance to the nearest crack between cells. alpha: thin ridges
export function noiseTexture() {
  if (tiles) return tiles
  const n = 256, dice = chance(411), px = n * n, r = new Float32Array(px), g = new Float32Array(px), b = new Float32Array(px), a = new Float32Array(px), out = new Uint8Array(px * 4)
  for (let o = 0; o < 5; o++) { const k = .5 ** (o * .95); layer(n, 4 << o, dice, (i, v) => { r[i] += v * k }); layer(n, 5 << o, dice, (i, v) => { g[i] += v * k }); if (o < 4) layer(n, 4 << o, dice, (i, v) => { const w = 1 - Math.min(1, Math.abs(v) * 2.2); a[i] += w * w * k }) }
  const c = 9, cx = [], cy = []; for (let i = 0; i < c * c; i++) { cx.push(dice() * .9 + .05); cy.push(dice() * .9 + .05) }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, fx = x * c / n + (r[i]) * .55, fy = y * c / n + (g[i]) * .55, ix = Math.floor(fx), iy = Math.floor(fy); let d1 = 9, d2 = 9
    for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const q = ((iy + v + c) % c) * c + (ix + u + c) % c, d = Math.hypot(ix + u + cx[q] - fx, iy + v + cy[q] - fy); if (d < d1) { d2 = d1; d1 = d } else if (d < d2) d2 = d }
    b[i] = Math.min(1, (d2 - d1) * 1.15)
  }
  even(r); even(g); even(a)
  for (let i = 0; i < px; i++) { out[i * 4] = r[i] * 255; out[i * 4 + 1] = g[i] * 255; out[i * 4 + 2] = b[i] * 255; out[i * 4 + 3] = a[i] * 255 }
  tiles = new THREE.DataTexture(out, n, n, THREE.RGBAFormat); tiles.wrapS = tiles.wrapT = THREE.RepeatWrapping; tiles.magFilter = THREE.LinearFilter; tiles.minFilter = THREE.LinearMipmapLinearFilter; tiles.generateMipmaps = true; tiles.anisotropy = 4; tiles.needsUpdate = true
  return tiles
}

/* Six real little clouds, each worked out as a block of steam with light falling through it, on one picture of 3 x 2.
   red: light from the right, green: from the left, blue: from above, alpha: how thick */
export const PUFFS = [3, 2]
export function puffTexture() {
  if (clouds) return clouds
  const S = 96, D = 34, [C, R] = PUFFS, W = S * C, H = S * R, out = new Uint8Array(W * H * 4), dice = chance(97), B = 32, box = new Float32Array(B * B * B)
  for (let i = 0; i < box.length; i++) box[i] = dice()
  const at = (x, y, z) => {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = fade(x - X), v = fade(y - Y), w = fade(z - Z), a = X & 31, b = X + 1 & 31, c = (Y & 31) << 5, d = (Y + 1 & 31) << 5, e = (Z & 31) << 10, f = (Z + 1 & 31) << 10
    const p = box[a + c + e] + (box[b + c + e] - box[a + c + e]) * u, q = box[a + d + e] + (box[b + d + e] - box[a + d + e]) * u, s = box[a + c + f] + (box[b + c + f] - box[a + c + f]) * u, t = box[a + d + f] + (box[b + d + f] - box[a + d + f]) * u
    const m = p + (q - p) * v; return m + (s + (t - s) * v - m) * w
  }
  const den = new Float32Array(S * S * D), lx = new Float32Array(S * S * D), rx = new Float32Array(S * S * D), up = new Float32Array(S * S * D), ext = 9 / S
  for (let k = 0; k < C * R; k++) {
    const ox = k * 5.3, oy = k * 9.1, sx = .92 + .16 * dice(), sy = .92 + .22 * dice(), lean = (dice() - .5) * .5
    for (let z = 0; z < D; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = (z * S + y) * S + x, X = (x + .5) / S * 2 - 1, Y = (y + .5) / S * 2 - 1, Z = ((z + .5) / D * 2 - 1) * .8, r = Math.hypot((X - lean * Y) * sx, Y * sy, Z * 1.15); den[i] = 0; if (r > 1) continue
      const wx = at(X * 1.7 + ox, Y * 1.7 + oy, Z * 1.7) - .5, wy = at(X * 1.7 + ox + 11, Y * 1.7 + oy, Z * 1.7 + 7) - .5, px = X + wx * .75 + ox, py = Y + wy * .75 + oy
      const n = at(px * 2.3, py * 2.3, Z * 2.3 + 3) * .52 + at(px * 4.9, py * 4.9, Z * 4.9 + 8) * .27 + at(px * 10.3, py * 10.3, Z * 10.3) * .14 + at(px * 20.6, py * 20.6, Z * 20.6) * .07
      const v = (1 - r) * 1.15 + (n - .5) * 2.7 - .27, edge = Math.min(1, (1 - r) * 5); den[i] = v > 0 ? Math.min(1, v * 1.6) * edge : 0
    }
    for (let z = 0; z < D; z++) {
      for (let y = 0; y < S; y++) { let t = 1; for (let x = S - 1; x >= 0; x--) { const i = (z * S + y) * S + x; rx[i] = t; t *= Math.exp(-den[i] * ext) } t = 1; for (let x = 0; x < S; x++) { const i = (z * S + y) * S + x; lx[i] = t; t *= Math.exp(-den[i] * ext) } }
      for (let x = 0; x < S; x++) { let t = 1; for (let y = S - 1; y >= 0; y--) { const i = (z * S + y) * S + x; up[i] = t; t *= Math.exp(-den[i] * ext) } }
    }
    const X0 = (k % C) * S, Y0 = Math.floor(k / C) * S, see = 7 / D
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let t = 1, a = 0, b = 0, c = 0; for (let z = D - 1; z >= 0; z--) { const i = (z * S + y) * S + x, w = t * (1 - Math.exp(-den[i] * see)); a += rx[i] * w; b += lx[i] * w; c += up[i] * w; t -= w }
      const o = ((Y0 + y) * W + X0 + x) * 4, A = 1 - t, q = A > .002 ? 255 / A : 0; out[o] = a * q; out[o + 1] = b * q; out[o + 2] = c * q; out[o + 3] = A * 255
    }
  }
  // spread the light a little past the edge, so that soft edges do not turn dark
  for (let pass = 0; pass < 6; pass++) { const src = out.slice(); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const o = (y * W + x) * 4; if (src[o] + src[o + 1] + src[o + 2] > 0) continue; let r = 0, g = 0, b = 0, n = 0; for (const q of [o - 4, o + 4, o - W * 4, o + W * 4]) if (src[q] + src[q + 1] + src[q + 2] > 0) { r += src[q]; g += src[q + 1]; b += src[q + 2]; n++ } if (n) { out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n } } }
  clouds = new THREE.DataTexture(out, W, H, THREE.RGBAFormat); clouds.magFilter = THREE.LinearFilter; clouds.minFilter = THREE.LinearMipmapLinearFilter; clouds.generateMipmaps = true; clouds.needsUpdate = true
  return clouds
}

// hash numbers for the graphics card: four random numbers from two whole numbers
export const DICE = /* glsl */`
uint pcg(uint v) { uint s = v * 747796405u + 2891336453u, w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
vec4 dice(uint a, uint b) { uvec4 r; r.x = pcg(pcg(a * 7919u + 13u) + b); r.y = pcg(r.x); r.z = pcg(r.y); r.w = pcg(r.z); return vec4(r) / 4294967296.; }
`
// how much light from a direction leaves a cloud toward the eye. m: the cloud picture, l: direction to the light seen from the cloud picture (x right, y up, z to the eye)
export const SIX = /* glsl */`
float six(vec4 m, vec3 l) { vec3 q = l * l / (dot(l, l) + 1e-5); return q.x * (l.x > 0. ? m.r : m.g) + q.y * (l.y > 0. ? m.b : max(m.r + m.g - m.b, .12)) + q.z * (l.z > 0. ? .9 - .2 * m.a : .25 + 1.1 * exp(-3.2 * m.a)); }
`
/* The colour of the air. Moon, haze, steam and dust are a cool white: how much light there is comes from the shared values, the tint is fixed here.
   Only what stands right at the steel is warm: heat(metres to the steel) */
export const TINT = /* glsl */`
vec3 cool(vec3 c) { return vec3(.965, 1., 1.045) * dot(c, vec3(.2126, .7152, .0722)); }
vec3 heatTint(float d) { return mix(vec3(1., .66, .38), vec3(1., .965, .94), smoothstep(.05, .75, d)); }
`
