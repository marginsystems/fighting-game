import type { ProbeUniforms } from '../uniforms.ts'
import type { Bake, Volume, Share } from './bake.ts'
import type { Vector3, Vector3Like } from 'three'
import * as THREE from 'three'

const PLAIN: Volume = { origin: [-6, 0, -2], spacing: [12, 3.6, 5], counts: [2, 2, 2] },
  STEPS = 200,
  many = (v: typeof PLAIN) => v.counts[0] * v.counts[1] * v.counts[2]

interface Lamp {
  at: Vector3
  colour: Vector3
  size: number
  cone?: boolean
}
export function split(at: Vector3Like | null, all: Vector3[], lamps: Lamp[][]): { left: Vector3[]; seen: Vector3[] } {
  const left = all.map((c) => c.clone()),
    seen = [0, 1, 2, 3].map(() => new THREE.Vector3()),
    l = new THREE.Vector3()
  if (at)
    lamps.forEach((group, g: number) => {
      for (let k = 0; k < 6; k++) {
        const a = k >> 1,
          s = k & 1 ? -1 : 1,
          c = left[(g ? 0 : 6) + k],
          sum = new THREE.Vector3()
        for (const o of group) {
          l.copy(o.at).sub(at)
          const r = l.length(),
            d2 = r * r + o.size,
            n = Math.max(l.getComponent(a) * s, 0) / Math.sqrt(d2)
          sum.addScaledVector(
            o.colour,
            (n / d2 / Math.PI) * (o.cone ? THREE.MathUtils.smoothstep(l.y / (r || 1), 0.35, 0.75) : 1),
          )
        }
        let share = 0
        if (sum.x + sum.y + sum.z > 1e-5)
          share = Math.min(
            1,
            (0.85 * (c.x + c.y + c.z)) / (sum.x + sum.y + sum.z),
            sum.x ? c.x / sum.x : Infinity,
            sum.y ? c.y / sum.y : Infinity,
            sum.z ? c.z / sum.z : Infinity,
          )
        seen[g * 2 + (k & 1)].setComponent(a, share)
        c.addScaledVector(sum, -share)
      }
    })
  return { left, seen }
}

export const opened = ({ seams, baked }: { seams: number; baked: number }): number => seams + (1 - seams) * baked
export function onFighters(
  { cool, hot }: { cool: number; hot: number },
  flash = 1,
  { key = 0, pour = 0, furnace = 0 }: Share = {},
  lamps = { key: 1, pour: 1, furnace: 1 },
): [number, number] {
  return [
    cool * (1 - key) + key * lamps.key,
    hot * flash * (1 - pour - furnace) + pour * lamps.pour + furnace * lamps.furnace,
  ]
}

export interface StageLight {
  field: { uniforms: ProbeUniforms; at: (p: number[], n: number[], out?: number[]) => number[] }
  volumes: Volume[]
  parts: string[]
  mix(cool: number, hot: number): void
  cube: (name: string) => Vector3[]
  people: THREE.DataTexture
  rows: number
  reach: number
  baked: boolean
  dispose(): void
}
export function createLight({ raw, bake }: { raw?: ArrayBuffer | null; bake?: Bake | null } = {}): StageLight {
  let meta = bake?.field
  const parts = meta?.parts || [],
    people = meta?.people || 0
  if (
    !meta ||
    raw?.byteLength !== (meta.volumes.reduce((n, v: typeof PLAIN) => n + many(v), 0) + parts.length + people) * 36
  )
    meta = undefined
  const volumes = meta?.volumes || [PLAIN, PLAIN],
    most = Math.log2(1 + (meta?.range || 1) * STEPS),
    light = Float32Array.from({ length: 256 }, (_, i) => (2 ** ((i / 255) * most) - 1) / STEPS),
    half = Uint16Array.from(light, (x) => THREE.DataUtils.toHalfFloat(x))
  const bytes = meta && raw ? new Uint8Array(raw) : new Uint8Array(many(PLAIN) * 2 * 36).fill(48),
    one = THREE.DataUtils.toHalfFloat(1),
    starts = [0, many(volumes[0])],
    after = starts[1] + many(volumes[1])
  const deep = volumes.map((v: typeof PLAIN, k) => {
      const n = many(v),
        px = new Uint16Array(n * 12 * 4),
        from = starts[k] * 36
      for (let s = 0; s < 12; s++)
        for (let p = 0, o = s * n * 4, b = from + s * 3; p < n; p++, o += 4, b += 36) {
          px[o] = half[bytes[b]]
          px[o + 1] = half[bytes[b + 1]]
          px[o + 2] = half[bytes[b + 2]]
          px[o + 3] = one
        }
      const t = new THREE.Data3DTexture(px, v.counts[0], v.counts[1], v.counts[2] * 12)
      t.type = THREE.HalfFloatType
      t.format = THREE.RGBAFormat
      t.minFilter = t.magFilter = THREE.LinearFilter
      t.needsUpdate = true
      return t
    }),
    v3 = (k: keyof Volume) => ({ value: volumes.map((v) => new THREE.Vector3(...v[k])) }),
    warm = { value: new THREE.Vector2(1, 1) }
  const field = {
    uniforms: {
      tField: { value: deep[0] },
      tHall: { value: deep[1] },
      uFieldAt: v3('origin'),
      uFieldStep: v3('spacing'),
      uFieldN: v3('counts'),
      uWarm: warm,
    },
    at,
  }

  function at(p: number[], n: number[], out = [0, 0, 0]) {
    let k = 0,
      c: number[] = []
    for (; k < 2; k++) {
      const v = volumes[k]
      c = p.map((x: number, i) => Math.round((x - v.origin[i]) / v.spacing[i]))
      if (k || c.every((x: number, i) => x >= 0 && x < v.counts[i])) break
    }
    const { counts: m } = volumes[k],
      [x, y, z] = c.map((a: number, i) => Math.max(0, Math.min(m[i] - 1, a))),
      o = (starts[k] + x + y * m[0] + z * m[0] * m[1]) * 36
    out[0] = out[1] = out[2] = 0
    for (let i = 0; i < 3; i++) {
      const w = n[i] * n[i],
        s = i * 2 + (n[i] < 0 ? 1 : 0)
      for (let j = 0; j < 3; j++)
        out[j] += w * (light[bytes[o + s * 3 + j]] * warm.value.x + light[bytes[o + 18 + s * 3 + j]] * warm.value.y)
    }
    return out
  }

  function cube(name: string) {
    const i = meta ? parts.indexOf(name) : -1,
      out: Vector3[] = []
    for (let k = 0; k < 12; k++) {
      const o = (after + i) * 36 + k * 3
      out.push(
        i < 0
          ? new THREE.Vector3(k < 6 ? 0.1 : 0.05, k < 6 ? 0.1 : 0.035, k < 6 ? 0.11 : 0.02)
          : new THREE.Vector3(light[bytes[o]], light[bytes[o + 1]], light[bytes[o + 2]]),
      )
    }
    return out
  }

  const rows = meta ? people : 1,
    px = new Uint8Array(12 * rows * 4).fill(meta ? 255 : 72),
    on = (p: number, k: number, c: number) => light[bytes[(after + parts.length + p) * 36 + k * 3 + c]]
  let reach = 0.5
  if (meta) {
    for (let i = (after + parts.length) * 36, e = i + rows * 36; i < e; i++) reach = Math.max(reach, light[bytes[i]])
    for (let p = 0; p < rows; p++)
      for (let k = 0; k < 12; k++)
        for (let c = 0; c < 3; c++) px[(p * 12 + k) * 4 + c] = Math.round((on(p, k, c) / reach) ** 0.4 * 255)
  }
  const crowd = new THREE.DataTexture(px, 12, rows)
  crowd.minFilter = crowd.magFilter = THREE.NearestFilter
  crowd.needsUpdate = true
  return {
    field,
    volumes,
    parts,
    mix(cool: number, hot: number) {
      warm.value.set(cool, hot)
    },
    cube,
    people: crowd,
    rows,
    reach: meta ? reach : 2,
    baked: !!meta,
    dispose() {
      for (const t of deep) t.dispose()
      crowd.dispose()
    },
  }
}
