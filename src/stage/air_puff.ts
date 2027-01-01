import type { DataTexture } from 'three'
import type { Chance } from '../math.ts'
import * as THREE from 'three'
import { chance, smoother } from '../math.ts'
import { loadPicture } from './pictures.ts'

let tiles: DataTexture | null = null,
  clouds: Promise<THREE.Texture> | null = null

function layer(n: number, p: number, dice: Chance, add: (a0: number, a1: number) => void) {
  const gx = new Float32Array(p * p),
    gy = new Float32Array(p * p)
  for (let i = 0; i < p * p; i++) {
    const a = dice() * 6.2832
    gx[i] = Math.cos(a)
    gy[i] = Math.sin(a)
  }
  for (let y = 0; y < n; y++) {
    const fy = (y * p) / n,
      iy = Math.floor(fy),
      v = fy - iy,
      sv = smoother(v),
      y0 = iy * p,
      y1 = ((iy + 1) % p) * p
    for (let x = 0; x < n; x++) {
      const fx = (x * p) / n,
        ix = Math.floor(fx),
        u = fx - ix,
        su = smoother(u),
        x1 = (ix + 1) % p,
        a = y0 + ix,
        b = y0 + x1,
        c = y1 + ix,
        d = y1 + x1
      const p0 = gx[a] * u + gy[a] * v,
        p1 = gx[b] * (u - 1) + gy[b] * v,
        p2 = gx[c] * u + gy[c] * (v - 1),
        p3 = gx[d] * (u - 1) + gy[d] * (v - 1),
        q = p0 + (p1 - p0) * su
      add(y * n + x, (q + (p2 + (p3 - p2) * su - q) * sv) * 1.5)
    }
  }
}
function even(a: Float32Array) {
  let lo = 1e9,
    hi = -1e9
  for (const v of a) {
    if (v < lo) lo = v
    if (v > hi) hi = v
  }
  const k = 1 / (hi - lo)
  for (let i = 0; i < a.length; i++) a[i] = (a[i] - lo) * k
  return a
}

export function noiseTexture(): DataTexture {
  if (tiles) return tiles
  const n = 256,
    dice = chance(411),
    px = n * n,
    r = new Float32Array(px),
    g = new Float32Array(px),
    b = new Float32Array(px),
    a = new Float32Array(px),
    out = new Uint8Array(px * 4)
  for (let o = 0; o < 5; o++) {
    const k = 0.5 ** (o * 0.95)
    layer(n, 4 << o, dice, (i, v: number) => {
      r[i] += v * k
    })
    layer(n, 5 << o, dice, (i, v: number) => {
      g[i] += v * k
    })
    if (o < 4)
      layer(n, 4 << o, dice, (i, v: number) => {
        const w = 1 - Math.min(1, Math.abs(v) * 2.2)
        a[i] += w * w * k
      })
  }
  const c = 9,
    cx: number[] = [],
    cy: number[] = []
  for (let i = 0; i < c * c; i++) {
    cx.push(dice() * 0.9 + 0.05)
    cy.push(dice() * 0.9 + 0.05)
  }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = y * n + x,
        fx = (x * c) / n + r[i] * 0.55,
        fy = (y * c) / n + g[i] * 0.55,
        ix = Math.floor(fx),
        iy = Math.floor(fy)
      let d1 = 9,
        d2 = 9
      for (let v = -1; v < 2; v++)
        for (let u = -1; u < 2; u++) {
          const q = ((iy + v + c) % c) * c + ((ix + u + c) % c),
            d = Math.hypot(ix + u + cx[q] - fx, iy + v + cy[q] - fy)
          if (d < d1) {
            d2 = d1
            d1 = d
          } else if (d < d2) d2 = d
        }
      b[i] = Math.min(1, (d2 - d1) * 1.15)
    }
  even(r)
  even(g)
  even(a)
  for (let i = 0; i < px; i++) {
    out[i * 4] = r[i] * 255
    out[i * 4 + 1] = g[i] * 255
    out[i * 4 + 2] = b[i] * 255
    out[i * 4 + 3] = a[i] * 255
  }
  tiles = new THREE.DataTexture(out, n, n, THREE.RGBAFormat)
  tiles.wrapS = tiles.wrapT = THREE.RepeatWrapping
  tiles.magFilter = THREE.LinearFilter
  tiles.minFilter = THREE.LinearMipmapLinearFilter
  tiles.generateMipmaps = true
  tiles.anisotropy = 4
  tiles.needsUpdate = true
  return tiles
}

export const PUFFS = [3, 2]
export const puffTexture = (): Promise<THREE.Texture> =>
  (clouds ||= loadPicture('tex/puffs.webp', { wrap: false, aniso: 1, four: true }))

export const DICE = `
uint pcg(uint v) { uint s = v * 747796405u + 2891336453u, w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
vec4 dice(uint a, uint b) { uvec4 r; r.x = pcg(pcg(a * 7919u + 13u) + b); r.y = pcg(r.x); r.z = pcg(r.y); r.w = pcg(r.z); return vec4(r) / 4294967296.; }
`
export const SIX = `
float six(vec4 m, vec3 l) { vec3 q = l * l / (dot(l, l) + 1e-5); return q.x * (l.x > 0. ? m.r : m.g) + q.y * (l.y > 0. ? m.b : max(m.r + m.g - m.b, .12)) + q.z * (l.z > 0. ? .9 - .2 * m.a : .25 + 1.1 * exp(-3.2 * m.a)); }
`
export const TINT = `
vec3 cool(vec3 c) { return vec3(.965, 1., 1.045) * dot(c, vec3(.2126, .7152, .0722)); }
vec3 heatTint(float d) { return mix(vec3(1., .66, .38), vec3(1., .965, .94), smoothstep(.05, .75, d)); }
`
