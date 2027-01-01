import type { Vector3 } from 'three'
import * as THREE from 'three'
import { supports } from './koi.ts'
import { dressStalls } from './stalls.ts'

const { sin, cos, PI } = Math
const timber = [1, 0.88, 0.77],
  lacquer = [1.65, 0.5, 0.36],
  zinc = [0.42, 0.62, 0.76]
const brass = [1, 0.88, 0.62],
  chalk = [0.77, 0.72, 0.69],
  white = [1, 1, 1]
const scale = ([r, g, b]: number[], k: number) => [r * k, g * k, b * k]

type Materials = Record<string, THREE.Material>
interface Batch {
  pos: number[]
  uv: number[]
  rgb: number[]
  flex: number[]
  index: number[]
  seams: number[]
}
function builder(group: THREE.Group, materials: Materials, simple: boolean) {
  const batches = new Map<string, Batch>()
  const drips: number[][] = []
  let ox = 0,
    oz = 0,
    c = 1,
    s = 0
  function place(x: number, z: number, yaw = 0) {
    ox = x
    oz = z
    c = cos(yaw)
    s = sin(yaw)
  }
  function sheet(
    mat: string,
    tint: number[],
    width: number,
    height: number,
    cols: number,
    rows: number,
    point: (u: number, v: number, i: number, j: number) => number[],
    wrap = false,
  ) {
    let batch = batches.get(mat)
    if (!batch) {
      batch = { pos: [], uv: [], rgb: [], flex: [], index: [], seams: [] }
      batches.set(mat, batch)
    }
    const { pos, uv, rgb, flex, index, seams } = batch
    const offset = pos.length / 3
    const tx = (offset * 0.17) % 1,
      ty = (offset * 0.51) % 1
    for (let j = 0; j <= rows; j++) {
      const v = j / rows,
        start = pos.length / 3
      for (let i = 0; i <= cols; i++) {
        const u = i / cols,
          [x, y, z, shade = 1, free = 0] = point(u, v, i, j)
        pos.push(ox + c * x + s * z, y, oz - s * x + c * z)
        uv.push(u * width + tx, v * height + ty)
        rgb.push(tint[0] * shade, tint[1] * shade, tint[2] * shade)
        if (mat === 'fabric') flex.push(free)
        if (i < cols && j < rows) {
          const a = start + i,
            b = a + cols + 1
          index.push(a, a + 1, b, b, a + 1, b + 1)
        }
      }
      if (wrap) seams.push(start, start + cols)
    }
  }
  function face(mat: string, tint: number[], origin: Vector3, across: Vector3, up: Vector3) {
    const { x, y, z } = origin
    sheet(mat, tint, across.length(), up.length(), 1, 1, (u: number, v: number) => [
      x + u * across.x + v * up.x,
      y + u * across.y + v * up.y,
      z + u * across.z + v * up.z,
    ])
  }
  function prism(mat: string, tint: number[], centre: Vector3, length: Vector3, width: Vector3, depth: Vector3) {
    const a = centre.clone().addScaledVector(length, -0.5).addScaledVector(width, -0.5).addScaledVector(depth, -0.5)
    const x = a.clone().add(length),
      y = a.clone().add(width),
      z = a.clone().add(depth)
    face(mat, tint, z, length, width)
    face(mat, tint, x, width, depth)
    face(mat, tint, y, depth, length)
    face(mat, tint, a, width, length)
    face(mat, tint, a, depth, width)
    face(mat, tint, a, length, depth)
  }
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
  function box(mat: string, tint: number[], x: number, y: number, z: number, w: number, h: number, d: number) {
    prism(mat, tint, V(x, y, z), V(w, 0, 0), V(0, h, 0), V(0, 0, d))
  }
  function beam(mat: string, tint: number[], from: number[], to: number[], w: number, d = w) {
    const a = V(...from),
      length = V(...to).sub(a),
      centre = a.addScaledVector(length, 0.5)
    const normal = Math.abs(length.z) < 0.95 * length.length() ? V(0, 0, 1) : V(0, 1, 0)
    const width = normal.cross(length).setLength(w)
    prism(mat, tint, centre, length, width, V().crossVectors(length, width).setLength(d))
  }
  function turn(mat: string, tint: number[], x: number, y: number, z: number, profile: number[][], sides = 14) {
    const radius = Math.max(...profile.map(([r]) => r))
    const height = Math.max(...profile.map(([, h]) => h)) - Math.min(...profile.map(([, h]) => h))
    sheet(
      mat,
      tint,
      radius * PI * 2,
      height || radius,
      simple ? Math.max(6, sides >> 1) : sides,
      profile.length - 1,
      (u, _v, _i, j) => {
        const [r, h, k] = profile[j],
          a = u * PI * 2
        return [x + r * sin(a), y + h, z + r * cos(a), k]
      },
      true,
    )
  }
  function finish() {
    for (const [name, { pos, uv, rgb, flex, index, seams }] of batches) {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
      g.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3))
      if (flex.length) g.setAttribute('flex', new THREE.Float32BufferAttribute(flex, 1))
      g.setIndex(index)
      g.computeVertexNormals()
      const n = g.attributes.normal
      for (let i = 0; i < seams.length; i += 2) {
        const a = seams[i],
          b = seams[i + 1]
        const sum = V().fromBufferAttribute(n, a).add(V().fromBufferAttribute(n, b)).normalize()
        n.setXYZ(a, sum.x, sum.y, sum.z)
        n.setXYZ(b, sum.x, sum.y, sum.z)
      }
      const mesh = new THREE.Mesh(g, materials[name])
      mesh.name = 'market-street-' + name
      mesh.receiveShadow = true
      mesh.matrixAutoUpdate = false
      group.add(mesh)
    }
  }
  return { drips, simple, place, sheet, box, beam, turn, finish }
}

function eaves(
  { simple, sheet, beam }: Builder,
  y: number,
  z: number,
  width: number,
  depth: number,
  rise: number,
  detailed: boolean,
) {
  const close = detailed && !simple
  const tiles = Math.ceil(width / (close ? 0.19 : 0.58)),
    n = close ? tiles * 4 : tiles
  const profile = (u: number, v: number) => y + rise * v ** 1.75 + 0.31 * (2 * u - 1) ** 6 * (1 - 0.87 * v)
  const x = (u: number, v: number) => width * (u - 0.5) * (1 - 0.22 * v)
  sheet('roof', white, width, depth, n, close ? 6 : 3, (u: number, v: number, i: number) => {
    const tile = close ? cos(i * PI * 0.5) : 0
    return [x(u, v), profile(u, v) + tile * 0.024, z - v * depth, 0.98 + 0.21 * tile]
  })
  sheet('wood', timber, width, depth, tiles, 3, (u: number, v: number) => [
    x(1 - u, v),
    profile(u, v) - 0.11,
    z - v * depth,
  ])
  sheet('wood', lacquer, width, 0.14, n, 1, (u: number, v: number, i: number) => [
    x(u, 0),
    profile(u, 0) - 0.135 + v * (0.14 + (close ? 0.024 * cos((i * PI) / 2) : 0)),
    z + 0.005,
  ])
  sheet('metal', brass, width, 0.023, tiles, 1, (u: number, v: number) => [
    x(u, 0),
    profile(u, 0) - 0.121 + v * 0.023,
    z + 0.014,
  ])
  for (const side of [0, 1]) {
    let end: number[] | undefined
    for (let i = 0; i <= 4; i++) {
      const v = i / 4,
        at = [x(side, v), profile(side, v), z - v * depth]
      if (end) beam('roof', zinc, end, at, 0.15, 0.16)
      end = at
    }
  }
  if (!close) return
  for (let i = 0; i <= tiles; i++) {
    const u = i / tiles,
      cx = x(u, 0),
      cy = profile(u, 0)
    sheet(
      'roof',
      zinc,
      0.34,
      0.068,
      8,
      1,
      (a: number, v: number) => {
        const t = a * PI * 2,
          r = v ? 0.052 : 0.028
        return [cx + sin(t) * r, cy - 0.016 + cos(t) * r, z + 0.07 * v]
      },
      true,
    )
    if (i % 2 === 0)
      beam('wood', timber, [cx, cy - 0.16, z - 0.05], [x(u, 0.5), profile(u, 0.5) - 0.15, z - depth * 0.5], 0.084)
  }
}

function windowBay(
  { simple, sheet, box, beam }: Builder,
  x: number,
  y: number,
  width: number,
  height: number,
  seed: number,
  close: boolean,
) {
  const k = 0.5 + 0.5 * sin(seed * 23.64)
  const light = scale(k < 0.22 ? [0.18, 0.38, 0.55] : [1, 0.66 + k * 0.26, 0.44 + k * 0.38], 0.09 + 0.64 * k)
  const w = width - 0.34,
    h = height * 0.61,
    sill = y + 0.68
  const bars = Math.max(3, Math.round(w / (close && !simple ? 0.24 : 0.48)))
  sheet('glow', light, w, h, bars, 4, (u: number, v: number) => [
    x + (u - 0.5) * w,
    sill + v * h,
    0.047,
    0.42 + 0.59 * sin(v * PI) * (0.52 + 0.48 * sin(u * PI)),
  ])
  for (const s of [-1, 1]) {
    const a = x + s * (w / 2 + 0.032)
    box('wood', timber, a, sill + h / 2, 0.086, 0.114, h + 0.18, 0.138)
    if (close && !simple)
      beam('wood', lacquer, [a, sill + h + 0.045, 0.17], [a - s * 0.29, sill + h - 0.24, 0.17], 0.053)
  }
  for (const t of [0, 1]) box('wood', timber, x, sill + t * h, 0.101, w + 0.32, 0.095, 0.215)
  for (let i = 1; i < bars; i++) {
    box('wood', timber, x + w * (i / bars - 0.5), sill + h / 2, 0.076, i % 3 ? 0.033 : 0.063, h, 0.053)
  }
  for (const t of close && !simple ? [0.15, 0.23, 0.51, 0.81, 0.87] : [0.23, 0.76]) {
    box('wood', timber, x, sill + t * h, 0.097, w, 0.032, 0.038)
  }
}

function shop(
  b: Builder,
  x: number,
  z: number,
  yaw: number,
  width: number,
  bays: number,
  levels: number,
  storey: number,
  close = false,
) {
  const { place, box, beam, simple } = b
  place(x, z, yaw)
  const span = width / bays,
    h = levels * storey
  box('plaster', scale(chalk, 0.62 + 0.2 * sin(x)), 0, h / 2, -1.75, width, h, 3.5)
  box('stone', zinc, 0, 0.245, 0.09, width + 0.12, 0.49, 0.34)
  for (let i = 0; i <= bays; i++) {
    const at = span * (i - bays / 2)
    box('wood', timber, at, h / 2, 0.1, 0.18, h, 0.2)
    box('stone', chalk, at, 0.35, 0.154, 0.268, 0.46, 0.25)
    if (close) box('metal', brass, at, 0.61, 0.16, 0.234, 0.076, 0.226)
  }
  for (let j = 0; j < levels; j++) {
    const y = j * storey
    for (let i = 0; i < bays; i++) {
      const at = span * (i + 0.5 - bays / 2)
      windowBay(b, at, y, span, storey, at + x * 13 + z - j * 6, close)
    }
    box('wood', timber, 0, y + storey - 0.19, 0.092, width + 0.34, 0.29, 0.36)
    box('wood', lacquer, 0, y + storey - 0.36, 0.205, width + 0.12, 0.075, 0.153)
    if (!j || (!close && j > 1)) continue
    const depth = close ? 0.83 : 0.56
    box('wood', timber, 0, y, depth / 2, width + 0.25, 0.16, depth + 0.18)
    for (const t of [0.27, 0.84]) box('wood', lacquer, 0, y + t, depth, width + 0.26, 0.078, 0.108)
    if (close) box('metal', brass, 0, y + 0.88, depth, width + 0.29, 0.026, 0.114)
    const steps = close && !simple ? 9 : 4
    for (let i = 0; i <= steps * bays; i++) {
      const at = span * (i / steps - bays / 2),
        post = i % steps === 0
      const size = post ? 0.157 : 0.054
      box('wood', post ? lacquer : timber, at, y + 0.49, depth, size, post ? 1.02 : 0.66, size)
      if (!post) continue
      box('metal', brass, at, y + 1, depth, 0.2, 0.076, 0.2)
      if (!close) continue
      beam('wood', timber, [at, y - 0.65, 0.14], [at, y - 0.086, depth], 0.128)
      box('wood', timber, at, y - 0.19, depth * 0.49, 0.18, 0.174, depth + 0.56)
      box('wood', lacquer, at, y - 0.304, depth * 0.52, 0.29, 0.109, depth + 0.2)
    }
  }
  eaves(b, h - 0.16, 1.29, width + 1.08, 3.25, 1.18, close)
  if (!close) return
  for (let i = 0; i <= bays; i++) {
    const at = span * (i - bays / 2)
    beam('wood', lacquer, [at, h - 0.86, 0.14], [at, h - 0.32, 1.02], 0.132)
    for (let j = 0; j < 3; j++) {
      box(
        'wood',
        j % 2 ? timber : lacquer,
        at,
        h - 0.65 + 0.13 * j,
        0.39 + 0.101 * j,
        0.29 + 0.23 * j,
        0.132,
        0.7 + 0.22 * j,
      )
    }
  }
}

function bridge({ place, beam, box, turn, sheet, simple }: Builder) {
  place(0.85, -10)
  const n = simple ? 10 : 20
  const arch = (t: number) => 3.46 - 0.68 * (2 * t - 1) ** 2
  const x = (t: number) => (t - 0.5) * 4.6
  sheet('wood', timber, 4.6, 1.38, n, 1, (t: number, v: number) => [x(t), arch(t), 0.69 - 1.38 * v])
  sheet('wood', timber, 4.6, 1.38, n, 1, (t: number, v: number) => [x(t), arch(t) - 0.16, 1.38 * v - 0.69])
  for (const z of [-0.68, 0.68]) {
    sheet('wood', lacquer, 4.6, 0.33, n, 1, (t: number, v: number) => [
      x(z < 0 ? 1 - t : t),
      arch(t) + 0.025 - 0.33 * (1 - v),
      z,
    ])
    for (let i = 0; i <= n; i++) {
      const t = i / n,
        y = arch(t),
        major = i % (n / 5) === 0
      const w = major ? 0.145 : 0.056
      box('wood', major ? lacquer : timber, x(t), y + 0.417, z, w, major ? 1.12 : 0.764, w)
      if (major)
        turn(
          'metal',
          brass,
          x(t),
          y + 0.955,
          z,
          [
            [0.11, 0],
            [0.106, 0.063],
            [0.08, 0.09],
            [0.074, 0.16],
            [0.014, 0.256],
          ],
          10,
        )
      if (!i) continue
      const a = (i - 1) / n
      for (const dy of [0.82, 0.305, -0.257]) {
        beam(
          dy < 0 ? 'metal' : 'wood',
          dy < 0 ? brass : lacquer,
          [x(a), arch(a) + dy, z],
          [x(t), y + dy, z],
          dy === 0.82 ? 0.106 : 0.054,
          0.147,
        )
      }
      if (z > 0 && i % 2 === 0) box('wood', timber, x(t), y - 0.13, 0, 0.128, 0.195, 1.75)
    }
  }
  for (const side of [-1, 1]) {
    const at = side * 1.85
    box('stone', zinc, at, 0.26, 0, 0.68, 0.52, 1.93)
    box('stone', chalk, at, 0.59, 0, 0.74, 0.14, 2.04)
    for (const z of [-0.64, 0.64]) {
      turn(
        'wood',
        lacquer,
        at,
        0.66,
        z,
        [
          [0.204, 0],
          [0.172, 0.18],
          [0.15, 2.24],
        ],
        12,
      )
      beam('wood', timber, [at, 2.01, z], [at - side * 1.01, 3.19, z], 0.182)
      for (const y of [0.84, 2.37])
        turn(
          'metal',
          brass,
          at,
          y,
          z,
          [
            [0.182, 0],
            [0.182, 0.077],
          ],
          10,
        )
    }
  }
}

function temple(b: Builder) {
  const { place, box, turn, simple } = b
  place(1.12, -26)
  box('stone', zinc, 0, 0.744, -1.492, 6.194, 1.488, 3.69)
  for (let i = 0; i < 10; i++) {
    const h = (i + 1) * 0.154
    box('stone', i % 2 ? chalk : zinc, 0, h / 2, 4.65 - i * 0.452, 5, h, 0.452)
  }
  for (let j = 0; j < 4; j++) {
    const y = j * 2.63 + 1.54,
      width = 5.49 - j * 0.735
    box('wood', timber, 0, y + 1.285, -1.5, width, 2.57, 3)
    for (let i = -1; i <= 1; i++) {
      const x = (i * width) / 3
      windowBay(b, x, y, width / 3, 2.54, x + j + 1, false)
    }
    for (const side of [-1, 1]) {
      const x = side * (width / 2 + 0.26)
      box('wood', lacquer, x, y + 1.11, 0.224, 0.204, 2.22, 0.219)
      box('metal', brass, x, y + 0.24, 0.224, 0.249, 0.12, 0.263)
    }
    box('wood', lacquer, 0, y, 0.134, width + 0.92, 0.24, 0.58)
    box('wood', lacquer, 0, y + 2.11, 0.132, width + 1.27, 0.28, 0.62)
    eaves(b, y + 2.287, 1.69, width + 2.55, 3.44, 1.13, false)
  }
  box('wood', timber, 0, 12.18, -1.7, 0.241, 2.82, 0.22)
  for (let i = 0; i < 5; i++) {
    const r = 0.52 - 0.072 * i
    turn(
      'metal',
      brass,
      0,
      12.56 + 0.216 * i,
      -1.7,
      [
        [r, 0],
        [0.095, 0.18],
      ],
      simple ? 10 : 16,
    )
  }
}

export function createStreet({
  group,
  materials,
  simple = false,
}: {
  group: THREE.Group
  materials: Materials
  simple?: boolean
}): number[][] {
  const b = builder(group, materials, simple)
  dressStalls(b)
  supports(b)
  shop(b, -4.94, -5.49, 0, 7.94, 4, 2, 3.04, true)
  shop(b, 5.83, -5.66, 0, 6.36, 3, 3, 2.92, true)
  shop(b, -8.61, 0.15, PI / 2, 11.46, 5, 3, 2.88, true)
  shop(b, 8.72, 0.78, -PI / 2, 12.95, 6, 2, 3.16, true)
  bridge(b)
  shop(b, -1.19, -9.83, PI / 2, 8.54, 4, 3, 2.99, true)
  shop(b, 2.95, -10.16, -PI / 2, 8.84, 4, 2, 3.14, true)
  shop(b, -2.32, -18.62, 1.76, 9.86, 4, 2, 2.73)
  shop(b, 4.16, -19.45, -1.44, 10.24, 4, 3, 2.86)
  temple(b)
  b.finish()
  return b.drips
}
export type Builder = ReturnType<typeof builder>
