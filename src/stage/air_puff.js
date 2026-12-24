// Small pictures of noise and clouds, shared by molten steel, smoke, steam and dust.
import * as THREE from 'three'
import { chance } from '../math.js'
import { loadPicture } from './pictures.js'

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

// Six real little clouds on one picture of 3 x 2, each worked out as a block of steam with light falling through it (tools/stage/puffs.py)
// red: light from the right, green: from the left, blue: from above, alpha: how thick. The lowest row comes first
export const PUFFS = [3, 2]
export const puffTexture = () => (clouds ||= loadPicture('tex/puffs.webp', { wrap: false, aniso: 1, four: true }))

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
