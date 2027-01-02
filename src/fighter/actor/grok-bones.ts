import type { BoneFile } from '../shared/xray_fit.ts'
import type { Vec3 } from '../../math.ts'
import * as THREE from 'three'

type Tint = readonly [shade: number, lamp: number, brass: number, metal: number]
const STEEL: Tint = [255, 0, 0, 255],
  DARK: Tint = [215, 0, 0, 60],
  BRASS: Tint = [255, 0, 255, 255],
  LAMP: Tint = [255, 255, 0, 255]
const UP = new THREE.Vector3(0, 1, 0),
  ALONG: Record<'x' | 'y' | 'z', Vec3> = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }

class Kit {
  readonly p: number[] = []
  readonly n: number[] = []
  readonly tint: number[] = []
  readonly index: number[] = []
  put(g: THREE.BufferGeometry, tint: Tint): void {
    const from = this.p.length / 3,
      { position, normal } = g.attributes
    for (let i = 0; i < position.count; i++) {
      this.p.push(position.getX(i), position.getY(i), position.getZ(i))
      this.n.push(normal.getX(i), normal.getY(i), normal.getZ(i))
      this.tint.push(...tint)
    }
    const ix = g.index
    for (let i = 0; i < (ix?.count ?? 0); i++) this.index.push(from + (ix?.getX(i) ?? 0))
    g.dispose()
  }
  rod(a: Vec3, b: Vec3, r: number, tint: Tint = STEEL, sides = 8): void {
    const from = new THREE.Vector3(...a),
      way = new THREE.Vector3(...b).sub(from),
      long = way.length(),
      g = new THREE.CylinderGeometry(r, r, long, sides)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, way.divideScalar(long)))
    g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)
    this.put(g, tint)
  }
  drum(at: Vec3, axis: 'x' | 'y' | 'z', r: number, wide: number, tint: Tint = STEEL): void {
    const u = ALONG[axis],
      end = (k: number): Vec3 => [at[0] + u[0] * k, at[1] + u[1] * k, at[2] + u[2] * k]
    this.rod(end(-wide / 2), end(wide / 2), r, tint, 14)
    this.rod(end(-wide * 0.58), end(wide * 0.58), r * 0.55, BRASS, 10)
  }
  ring(at: Vec3, tilt: Vec3, size: Vec3, r: number, tint: Tint = STEEL, sides = 28): void {
    const g = new THREE.TorusGeometry(1, r, 6, sides)
    g.scale(size[0], size[1], size[2])
    g.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(...tilt)))
    g.translate(...at)
    g.computeVertexNormals()
    this.put(g, tint)
  }
  ball(at: Vec3, r: number, tint: Tint): void {
    this.put(new THREE.SphereGeometry(r, 16, 12).translate(...at), tint)
  }
  cable(points: Vec3[], r: number): void {
    const line = new THREE.CatmullRomCurve3(points.map((x) => new THREE.Vector3(...x)))
    this.put(new THREE.TubeGeometry(line, points.length * 5, r, 5), DARK)
  }
  ram(a: Vec3, b: Vec3, r: number): void {
    const at = (k: number): Vec3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
    this.rod(a, at(0.58), r, DARK, 10)
    this.rod(at(0.5), at(0.6), r * 1.2, BRASS, 10)
    this.rod(at(0.06), at(0.12), r * 1.15, STEEL, 10)
    this.rod(at(0.58), b, r * 0.5)
  }
}

const around = (k: number, r: number): [number, number] => [Math.cos(k) * r, Math.sin(k) * r]

function limb(kit: Kit, long: number, k: number): void {
  const top = -0.02,
    low = -long + 0.03
  kit.drum([0, 0, 0], 'z', 0.021 * k, 0.046 * k)
  kit.ram([0, top, 0], [0, low, 0], 0.0125 * k)
  for (const s of [1, -1]) {
    kit.rod([-0.004 * k, top, 0.021 * k * s], [-0.002 * k, low, 0.016 * k * s], 0.0042 * k)
    kit.rod([0.016 * k, top - 0.03, 0.012 * k * s], [0.013 * k, low + 0.03, 0.009 * k * s], 0.0022 * k, LAMP, 6)
  }
  for (const t of [0.16, 0.5, 0.84])
    kit.ring([0, top + (low - top) * t, 0], [Math.PI / 2, 0, 0], [0.022 * k, 0.022 * k, 0.03 * k], 0.14)
  kit.cable(
    Array.from({ length: 19 }, (_, i): Vec3 => {
      const [x, z] = around(i * 1.15, 0.0175 * k)
      return [x, top - 0.02 + (low - top + 0.04) * (i / 18), z]
    }),
    0.0027 * k,
  )
}

function column(kit: Kit, from: Vec3, to: Vec3, many: number, r: number): void {
  for (let i = 0; i < many; i++) {
    const t = many > 1 ? i / (many - 1) : 0,
      at: Vec3 = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, 0]
    kit.drum(at, 'y', r * (i % 2 ? 0.82 : 1), ((to[1] - from[1]) / many) * 0.55, i % 2 ? DARK : STEEL)
  }
  kit.rod(from, to, r * 0.42, LAMP)
}

function chest(kit: Kit): void {
  const core: Vec3 = [0.07, 0.13, 0]
  column(kit, [-0.06, -0.05, 0], [-0.045, 0.33, 0], 11, 0.022)
  kit.ball(core, 0.03, DARK)
  kit.ring(core, [0, Math.PI / 2, 0], [0.041, 0.041, 0.041], 0.12, LAMP)
  kit.ring(core, [0, Math.PI / 2, 0], [0.058, 0.058, 0.07], 0.14, BRASS)
  kit.ring(core, [0.5, Math.PI / 2 - 0.5, 0], [0.076, 0.076, 0.076], 0.07)
  kit.rod([core[0] + 0.02, core[1] - 0.045, 0.05], [core[0] + 0.02, core[1] + 0.045, -0.05], 0.0035, LAMP)
  for (const s of [1, -1]) {
    kit.rod([-0.03, 0.0, 0.065 * s], [-0.03, 0.2, 0.08 * s], 0.027, DARK, 14)
    for (const y of [0.03, 0.1, 0.17])
      kit.ring([-0.03, y, (0.0675 + y * 0.07) * s], [Math.PI / 2, 0, 0], [0.029, 0.029, 0.03], 0.16, BRASS)
    kit.ram([-0.055, -0.03, 0.03 * s], [0.03, 0.27, 0.12 * s], 0.01)
    kit.rod([0.07, 0.0, 0.04 * s], [0.055, 0.11, 0.135 * s], 0.006)
    kit.rod([0.055, 0.11, 0.135 * s], [0.03, 0.27, 0.12 * s], 0.006)
    kit.rod([-0.05, 0.2, 0.02 * s], [0.055, 0.11, 0.135 * s], 0.005)
    kit.rod([0.055, 0.11, 0.135 * s], [0.07, 0.125, 0.06 * s], 0.006)
    kit.rod([0.03, 0.27, 0.12 * s], [0.07, 0.18, 0.035 * s], 0.006)
    kit.rod([0.03, 0.27, 0.12 * s], [-0.045, 0.28, 0.01 * s], 0.006)
    for (const y of [0.05, 0.15])
      kit.cable(
        [
          [-0.01, y, 0.085 * s],
          [0.03, y - 0.025, 0.11 * s],
          [0.065, y, 0.085 * s],
          [0.06, 0.12, 0.05 * s],
        ],
        0.0042,
      )
  }
}

function hips(kit: Kit): void {
  kit.rod([0, -0.022, -0.1], [0, -0.022, 0.1], 0.02, DARK, 12)
  column(kit, [-0.03, 0.0, 0], [-0.03, 0.12, 0], 4, 0.026)
  for (const s of [1, -1]) {
    kit.ring([0, -0.022, 0.1 * s], [0, 0, 0], [0.042, 0.042, 0.05], 0.17, BRASS)
    kit.drum([0, -0.022, 0.085 * s], 'z', 0.03, 0.035)
    kit.ram([-0.03, 0.11, 0.02 * s], [0.0, 0.01, 0.1 * s], 0.01)
    kit.rod([0.045, 0.04, 0.0], [0.0, 0.0, 0.1 * s], 0.006)
    kit.rod([-0.03, 0.06, 0.0], [0.045, 0.04, 0.03 * s], 0.006)
  }
}

function head(kit: Kit): void {
  const at: Vec3 = [0.018, 0.05, 0]
  kit.ball(at, 0.026, DARK)
  kit.ring(at, [0.3, 0.5, 0], [0.037, 0.037, 0.03], 0.1, LAMP)
  kit.ring(at, [0, Math.PI / 2, 0], [0.066, 0.09, 0.09], 0.055)
  kit.ring(at, [Math.PI / 2, 0, 0], [0.086, 0.062, 0.08], 0.055, BRASS)
  kit.ring(at, [0.5, 0.6, 0.3], [0.056, 0.06, 0.056], 0.07)
  kit.drum([at[0], -0.03, 0], 'y', 0.03, 0.02)
  for (const s of [1, -1]) {
    kit.rod([at[0], at[1], 0.026 * s], [at[0], at[1], 0.066 * s], 0.005)
    kit.rod([at[0] + 0.026 * s, at[1], 0], [at[0] + 0.084 * s, at[1], 0], 0.005)
    kit.rod([at[0], at[1] + 0.026 * s, 0], [at[0], at[1] + 0.085 * s, 0], 0.005)
  }
}

function hand(kit: Kit, s: number): void {
  kit.drum([0, -0.008, 0], 'x', 0.014, 0.05)
  kit.rod([-0.045, -0.1, 0], [0.032, -0.118, 0], 0.005)
  for (const [x, y] of [
    [0.0348, -0.134],
    [0, -0.133],
    [-0.0255, -0.126],
    [-0.0495, -0.113],
  ]) {
    kit.ram([x * 0.45, -0.018, 0], [x, y, -0.004 * s], 0.0052)
    kit.cable(
      [
        [x * 0.3, -0.012, 0.007 * s],
        [x * 0.7, -0.07, 0.009 * s],
        [x, y, 0.005 * s],
      ],
      0.0018,
    )
  }
  kit.rod([0.01, -0.015, 0], [0.031, -0.046, -0.004 * s], 0.006)
}

function foot(kit: Kit): void {
  kit.drum([0, 0, 0], 'z', 0.019, 0.05)
  kit.ram([0.005, -0.008, 0], [0.13, -0.062, 0], 0.011)
  kit.rod([0, -0.01, 0], [-0.044, -0.068, 0], 0.009)
  kit.rod([-0.044, -0.07, -0.022], [-0.044, -0.07, 0.022], 0.009, DARK)
  for (const s of [1, -1]) {
    kit.rod([-0.044, -0.07, 0.019 * s], [0.145, -0.068, 0.024 * s], 0.0065)
    kit.rod([0.0, -0.01, 0.015 * s], [0.07, -0.068, 0.022 * s], 0.0045, BRASS)
  }
}

function toes(kit: Kit): void {
  kit.rod([0, 0, -0.026], [0, 0, 0.03], 0.0085, DARK)
  for (const z of [-0.02, 0.0, 0.02]) kit.rod([0, 0, z], [0.066, -0.005, z * 1.1], 0.0058)
  kit.rod([0.064, -0.005, -0.022], [0.064, -0.005, 0.022], 0.0055, BRASS)
}

function finger(kit: Kit, long: number): void {
  kit.drum([0, 0, 0], 'z', 0.0062, 0.011)
  kit.rod([0, 0, 0], [0, -long, 0], 0.0036)
  kit.rod([0.0044, -long * 0.2, 0], [0.0044, -long * 0.85, 0], 0.0016, BRASS, 5)
}

function collar(kit: Kit, s: number): void {
  kit.ram([0.045, 0.262, 0.03 * s], [-0.01, 0.272, 0.19 * s], 0.0105)
  kit.rod([-0.04, 0.24, 0.05 * s], [-0.015, 0.262, 0.19 * s], 0.006)
  kit.ring([-0.01, 0.27, 0.2 * s], [0, 0, 0], [0.033, 0.033, 0.04], 0.17, BRASS)
}

const LONG: Record<string, [long: number, size: number]> = {
  arm: [0.33, 1.15],
  fore: [0.29, 1],
  thigh: [0.47, 1.7],
  shin: [0.445, 1.35],
}
const WHOLE: Record<string, (kit: Kit) => void> = {
  chest,
  head,
  root: hips,
  waist: (kit) => {
    column(kit, [-0.02, -0.01, 0], [-0.03, 0.14, 0], 6, 0.024)
    for (const s of [1, -1]) kit.ram([-0.02, -0.01, 0.036 * s], [-0.035, 0.14, 0.045 * s], 0.0085)
  },
  neck: (kit) => {
    column(kit, [-0.01, 0.005, 0], [0.005, 0.1, 0], 5, 0.02)
    for (const s of [1, -1])
      kit.cable(
        [
          [0.01, 0.0, 0.034 * s],
          [0.03, 0.05, 0.03 * s],
          [0.02, 0.105, 0.018 * s],
        ],
        0.005,
      )
  },
  jaw: (kit) => {
    for (const s of [1, -1]) kit.rod([0.0, -0.012, 0.03 * s], [0.045, -0.05, 0.012 * s], 0.0045)
    kit.rod([0.045, -0.05, -0.014], [0.045, -0.05, 0.014], 0.006, BRASS)
  },
}

function assemble(kit: Kit, name: string, low: number): void {
  const whole = WHOLE[name],
    stem = name.slice(0, -1),
    s = name.endsWith('R') ? 1 : -1,
    bone = LONG[stem]
  if (whole) whole(kit)
  else if (bone) limb(kit, ...bone)
  else if (stem === 'collar') collar(kit, s)
  else if (stem === 'hand') hand(kit, s)
  else if (stem === 'foot') foot(kit)
  else if (stem === 'toe') toes(kit)
  else finger(kit, -low)
}

const MADE = new WeakMap<BoneFile, BoneFile>()

export function machineOf(src: BoneFile): BoneFile {
  const known = MADE.get(src)
  if (known) return known
  const kit = new Kit(),
    nodes = src.nodes.map(({ name, from, to }) => {
      let low = 0
      for (let i = from; i < to; i++) low = Math.min(low, src.p[i * 3 + 1])
      const first = kit.index.length,
        start = kit.p.length / 3
      assemble(kit, name, low)
      return { name, first, count: kit.index.length - first, from: start, to: kit.p.length / 3 }
    })
  const made: BoneFile = {
    p: new Float32Array(kit.p),
    n: new Float32Array(kit.n),
    tint: new THREE.BufferAttribute(new Uint8Array(kit.tint), 4, true),
    index: new THREE.BufferAttribute(new Uint32Array(kit.index), 1),
    nodes,
    by: src.by,
    firm: true,
  }
  MADE.set(src, made)
  return made
}
