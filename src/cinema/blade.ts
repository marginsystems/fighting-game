import type { DataTexture, TypedArray } from 'three'
import * as THREE from 'three'

import { smooth } from '../math.ts'

const SHOULDER = 0.56
interface Textures {
  map: DataTexture
  roughnessMap: DataTexture
  metalnessMap: DataTexture
  normalMap: DataTexture
}
let LOOK: Textures | null = null

function look() {
  if (LOOK) return LOOK
  let seed = 11
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    W = 1024,
    H = 128,
    hue = new Uint8Array(W * H * 4),
    rough = new Uint8Array(W * H * 4),
    lean = new Uint8Array(W * H * 4),
    high = new Float32Array(W * H)
  const stone = Float32Array.from({ length: W + H }, rnd),
    satin = Float32Array.from({ length: H }, rnd),
    grid = Float32Array.from({ length: 65 * 9 }, rnd)
  const cloud = (wide: number, tall: number) => {
    const across = Array.from({ length: W }, (_, x) => smooth(0, 1, x / wide - Math.floor(x / wide)))
    return (x: number, y: number) => {
      const i = Math.floor(x / wide),
        j = Math.floor(y / tall),
        u = across[x],
        v = smooth(0, 1, y / tall - j),
        a = (j % 9) * 65,
        b = ((j + 1) % 9) * 65,
        l = i % 65,
        r = (i + 1) % 65
      return (grid[a + l] * (1 - u) + grid[a + r] * u) * (1 - v) + (grid[b + l] * (1 - u) + grid[b + r] * u) * v
    }
  }
  const broad = cloud(16, 32),
    fine = cloud(5, 14),
    nicks = Array.from({ length: 26 }, () => [
      rnd() * W,
      rnd() * H,
      20 + rnd() * 90,
      (rnd() - 0.5) * 0.5,
      0.4 + rnd() * 0.6,
    ]),
    cuts = new Float64Array(W * H)
  for (const [a, b, long, tilt, deep] of nicks)
    for (let x = Math.floor(a) + 1; x < Math.min(W, a + long); x++) {
      const at = b + (x - a) * tilt
      for (let y = Math.max(0, Math.floor(at - 1)); y < Math.min(H, at + 2); y++)
        if (Math.abs(y - b - (x - a) * tilt) < 0.9) cuts[y * W + x] = Math.max(cuts[y * W + x], deep)
    }
  const worn = Array.from({ length: W }, (_, x) => 0.6 * smooth(0.1, 0, x / W))
  for (let y = 0; y < H; y++) {
    const v = y / (H - 1),
      ground = smooth(SHOULDER - 0.015, SHOULDER + 0.015, v),
      edge = smooth(0.93, 1, v),
      soil = Math.exp(-(((v - SHOULDER) / 0.035) ** 2))
    for (let x = 0; x < W; x++) {
      const line = stone[Math.floor(x + y * 0.22)],
        fog = broad(x, y) * 0.6 + fine(x, y) * 0.4,
        dirt = soil + worn[x],
        cut = cuts[y * W + x]
      const i = (y * W + x) * 4,
        body = 62 + 40 * fog + 10 * satin[y],
        bright = 176 + 26 * line + 30 * edge,
        c = (body * (1 - ground) + bright * ground) * (1 - 0.55 * dirt) + 60 * cut * (1 - ground)
      hue[i] = Math.min(255, c * 1.0)
      hue[i + 1] = Math.min(255, c * 0.985)
      hue[i + 2] = Math.min(255, c * (0.955 + 0.03 * ground))
      hue[i + 3] = 255
      rough[i] = 255
      rough[i + 1] =
        255 *
        Math.min(
          1,
          (0.4 + 0.24 * fog + 0.06 * satin[y]) * (1 - ground) +
            (0.19 + 0.13 * line) * ground +
            0.3 * dirt -
            0.08 * edge,
        )
      rough[i + 2] = 255 * (1 - 0.5 * dirt)
      rough[i + 3] = 255
      high[y * W + x] = line * 0.55 * ground + satin[y] * 0.25 * (1 - ground) + fog * 0.8 * (1 - ground) - cut * 0.9
    }
  }
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4,
        a = high[y * W + ((x + 1) % W)] - high[y * W + ((x + W - 1) % W)],
        b = high[Math.min(H - 1, y + 1) * W + x] - high[Math.max(0, y - 1) * W + x],
        l = Math.hypot(a * 0.3, b * 0.3, 1)
      lean[i] = 127.5 - ((a * 0.3) / l) * 127.5
      lean[i + 1] = 127.5 - ((b * 0.3) / l) * 127.5
      lean[i + 2] = 127.5 + 127.5 / l
      lean[i + 3] = 255
    }
  const made = (d: TypedArray, space?: string) => {
      const t = new THREE.DataTexture(d, W, H)
      if (space) t.colorSpace = space
      t.generateMipmaps = true
      t.minFilter = THREE.LinearMipmapLinearFilter
      t.magFilter = THREE.LinearFilter
      t.anisotropy = 8
      t.needsUpdate = true
      return t
    },
    r = made(rough)
  return (LOOK = { map: made(hue, THREE.SRGBColorSpace), roughnessMap: r, metalnessMap: r, normalMap: made(lean) })
}

function leaf(long: number, wide: number) {
  const N = 20,
    w = wide / 2,
    t = 0.0034,
    P: number[] = [],
    U: number[] = [],
    R: number[] = [],
    half = (u: number) =>
      w *
      (u < 0.1
        ? 0.62 + 0.38 * Math.sin(u * 5 * Math.PI)
        : u < 0.5
          ? 1 - 0.15 * (u - 0.1)
          : 0.94 * (1 - ((u - 0.5) / 0.5) ** 1.9)),
    thick = (u: number) => t * (1 - 0.8 * smooth(0.72, 1, u))
  const at = (u: number, k: number, e: number, f: number) =>
    [
      [long * u, 0, thick(u) * f],
      [long * u, half(u) * SHOULDER * e, thick(u) * 0.74 * f],
      [long * u, half(u) * e, 0],
    ][k]
  for (let i = 0; i < N; i++)
    for (const e of [1, -1])
      for (const f of [1, -1])
        for (const k of [0, 1]) {
          const u0 = i / N,
            u1 = (i + 1) / N,
            v = [0, SHOULDER, 1],
            c = [
              [u0, k],
              [u1, k],
              [u1, k + 1],
              [u0, k + 1],
            ]
          for (const j of e * f > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) {
            const [u, m] = c[j],
              a = at(u, k, e, f),
              b = at(u, k + 1, e, f),
              y = Math.abs(a[2] - b[2]) || 1e-6,
              z = Math.abs(b[1] - a[1]) + 1e-5,
              l = Math.hypot(y, z)
            P.push(...at(u, m, e, f))
            U.push(u, v[m])
            R.push(0, (e * y) / l, (f * z) / l)
          }
        }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(R, 3))
  return g
}

function cord(long: number, r: number, pitch = 0.0052, thick = 0.0013) {
  const g = new THREE.CylinderGeometry(1, 1, long, 14, Math.round(long / pitch) * 6, true).rotateZ(Math.PI / 2),
    p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      a = Math.atan2(p.getZ(i), p.getY(i)),
      s = 2 * ((x + long) / pitch + a / (2 * Math.PI) - Math.floor((x + long) / pitch + a / (2 * Math.PI))) - 1,
      q = r + thick * Math.sqrt(1 - s * s * 0.97)
    p.setXYZ(i, x, q * Math.cos(a), q * Math.sin(a))
  }
  g.computeVertexNormals()
  return g
}

export function blade(long = 0.235, wide = 0.034): THREE.Group {
  const o = new THREE.Group(),
    edge = new THREE.MeshStandardMaterial({ metalness: 1, roughness: 1, ...look() }),
    iron = new THREE.MeshStandardMaterial({ color: 0x3c3d3f, metalness: 1, roughness: 0.46 }),
    wound = new THREE.MeshStandardMaterial({ color: 0x1d1a18, metalness: 0, roughness: 0.82 })
  const round = (r0: number, r1: number, h: number, x: number) =>
    new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, 18).rotateZ(Math.PI / 2).translate(x, 0, 0), iron)
  for (const x of [
    new THREE.Mesh(leaf(long, wide), edge),
    round(0.0118, 0.0104, 0.011, -0.0035),
    new THREE.Mesh(cord(0.094, 0.0092).translate(-0.056, 0, 0), wound),
    round(0.0098, 0.0112, 0.007, -0.1055),
    new THREE.Mesh(new THREE.TorusGeometry(0.0135, 0.0032, 10, 28).translate(-0.1235, 0, 0), iron),
  ]) {
    x.castShadow = true
    o.add(x)
  }
  o.visible = false
  return o
}
