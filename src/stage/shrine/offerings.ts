interface Station {
  x: number
  z: number
  yaw: number
  top: number
}
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const { PI, sin, cos } = Math,
  turn = PI * 2
const cedar = [0.68, 0.46, 0.29],
  vermilion = [1.85, 0.24, 0.13],
  flax = [1.48, 1.05, 0.62]
const paper = [2.25, 2.31, 2.1],
  brass = [2.42, 1.59, 0.57],
  oxide = [0.36, 1.13, 1.2]
const tint = (c: number[], a: number) => c.map((v: number) => v * a)

const lanterns = [
  [-2.7, -2.86, 1.1],
  [2.98, -3.15, 1.36],
  [4.49, -2.34, 1.07],
  [-4.62, -2.21, 1.71],
]
const tip = 1.4565
export const perches = lanterns.map(([x, z, h]) => [x, h * tip, z])

interface OfferingOptions {
  group: THREE.Group
  simple: boolean
  stone: THREE.Material
  rope: THREE.Material
}
type Dye = number[] | ((u: number, v: number, x: number, y: number, z: number, i: number) => number[])
export function offerings({ group, simple, stone, rope }: OfferingOptions): void {
  const masonry: THREE.BufferGeometry[] = [],
    objects: THREE.BufferGeometry[] = []
  const sides = simple ? 10 : 18,
    strands = simple ? 4 : 6
  let station: Station
  function put(g: THREE.BufferGeometry, colour: Dye, width: number, height: number, parts = objects) {
    const { position: p, normal: n, uv } = g.attributes
    const rgb = new Float32Array(3 * p.count)
    for (let i = 0; i < p.count; i++) {
      const u = uv.getX(i),
        v = uv.getY(i),
        x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i)
      const grain = 0.94 + 0.06 * sin(41 * x + 17 * y - 38 * z) + 0.18 * n.getY(i)
      const c = typeof colour === 'function' ? colour(u, v, x, y, z, i) : colour
      rgb.set(tint(c, grain), i * 3)
      uv.setXY(i, 0.23 + u * width, 0.16 + v * height)
    }
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3))
    parts.push(g.rotateY(station.yaw).translate(station.x, station.top, station.z))
  }

  function cord(points: number[][], r: number, colour: number[], steps = points.length * 2) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)))
    put(new THREE.TubeGeometry(curve, steps, r, strands), colour, 0.55, 0.045)
  }
  function ring(x: number, y: number, z: number, radius: number, r: number, colour: number[], flat = true) {
    const g = new THREE.TorusGeometry(radius, r, strands, sides)
    if (flat) g.rotateX(PI / 2)
    put(g.translate(x, y, z), colour, 2 * radius, 2 * radius)
  }
  function bead(x: number, y: number, z: number, r: number, colour: number[], squash = 1) {
    const g = new THREE.SphereGeometry(r, simple ? 7 : 12, simple ? 4 : 7)
    put(g.scale(1, squash, 1).translate(x, y, z), colour, 0.076, 0.062)
  }
  function leaf(x: number, y: number, z: number, length: number, angle: number) {
    const g = new THREE.PlaneGeometry(length, 0.58 * length, 4, 2),
      p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const t = p.getX(i) / length + 0.5,
        rib = 0.04 + 0.96 * sin(t * PI)
      p.setXYZ(i, t * length, p.getY(i) * rib, length * rib * (i < 5 || i > 9 ? 0.02 : 0.15))
    }
    g.computeVertexNormals()
    put(
      g
        .rotateZ(angle)
        .rotateY(0.67 * sin(13 * angle))
        .translate(x, y, z),
      [0.49, 0.94, 0.27],
      0.036,
      0.025,
    )
  }
  function turned(x: number, y: number, z: number, profile: number[][], colour: number[], size = 1) {
    const points = profile.map(([r, h]) => new THREE.Vector2(r * size, h * size))
    const g = new THREE.LatheGeometry(points, sides, PI)
    put(
      g.translate(x, y, z),
      (u, v: number, px: number, py: number, pz: number) => {
        const [, , light = 1] = profile[Math.round(v * (points.length - 1))]
        if (colour !== brass) return tint(colour, light)
        const age = 0.36 + 0.24 * sin(px * 28 + py * 47) + 0.19 * sin(67 * pz + py * 19)
        const patina = THREE.MathUtils.smoothstep(age - 0.32 * light, 0.08, 0.49)
        return brass.map((c, i) => light * (c + (oxide[i] - c) * patina))
      },
      0.23 * size,
      0.14 * size,
    )
  }

  function altar(x: number, top: number, z: number, yaw: number, width: number, depth: number) {
    station = { x, top, z, yaw }
    const block = (dx: number, y: number, w: number, h: number, d: number, shade: number) => {
      const g = new THREE.BoxGeometry(w, h, d, simple ? 2 : 6, 1, 2)
      const p = g.attributes.position
      for (let i = 0; i < p.count; i++) {
        const a = p.getX(i),
          b = p.getY(i),
          c = p.getZ(i)
        const chip = 0.006 * sin(18 * a + 26 * b + 12 * c) + 0.003 * cos(39 * a - 73 * c)
        p.setXYZ(i, a + chip, b + (y === 0 && b > 0 ? 0 : chip), c - chip)
      }
      g.computeVertexNormals()
      put(g.translate(dx, y - h / 2, 0), [shade, shade, shade], w * 0.56, h * 0.56, masonry)
    }
    block(0, 0, width, 0.094, depth, 1.04)
    block(0, -0.092, width - 0.077, 0.037, depth - 0.052, 0.6)
    block(0, -0.124, width - 0.134, 0.128, depth - 0.1, 0.74)
    block(0, -0.246, width - 0.095, 0.049, depth - 0.074, 0.9)
    for (const s of [-1, 1]) {
      const dx = s * width * 0.311
      block(dx, -0.288, 0.197, top - 0.26, depth - 0.18, 0.64)
      block(dx, -0.36, 0.244, 0.068, depth - 0.127, 0.75)
    }
  }

  function incense(x: number, z: number, size: number) {
    turned(
      x,
      0,
      z,
      [
        [0.104, 0, 0.5],
        [0.108, 0.022, 1.11],
        [0.078, 0.035, 0.54],
        [0.07, 0.061, 0.67],
        [0.142, 0.094, 0.74],
        [0.173, 0.146, 0.83],
        [0.159, 0.197, 0.53],
        [0.14, 0.214, 0.93],
        [0.152, 0.222, 1.55],
        [0.151, 0.241, 1.31],
        [0.132, 0.237, 0.64],
        [0.126, 0.212, 0.22],
        [0.001, 0.212, 0.44],
      ],
      brass,
      size,
    )
    ring(x, 0.19 * size, z, 0.162 * size, 0.009 * size, brass)
    for (const s of [-1, 1]) {
      cord(
        [
          [0.14, 0.114],
          [0.208, 0.16],
          [0.23, 0.232],
          [0.204, 0.256],
          [0.149, 0.229],
        ].map(([r, h]) => [x + s * r * size, h * size, z]),
        0.014 * size,
        brass,
      )
    }
    for (let i = -2; i <= 2; i++) {
      const lean = 0.105 * i + 0.035 * cos(i * 7),
        length = (0.275 + 0.053 * cos(8 * i)) * size
      const a = x + i * 0.023 * size,
        b = z + sin(i * 13) * 0.042 * size
      const g = new THREE.CylinderGeometry(0.0048, 0.006, length, 5).translate(0, length / 2, 0)
      put(g.rotateZ(-lean).translate(a, 0.205 * size, b), (_, v: number) => (v > 0.9 ? flax : vermilion), 0.01, 0.14)
      if (!simple) bead(a + length * sin(lean), 0.205 * size + length * cos(lean), b, 0.007, vermilion)
    }
  }

  function harvest(x: number, z: number) {
    turned(
      x,
      0,
      z,
      [
        [0.14, 0, 0.51],
        [0.174, 0.075, 0.61],
        [0.199, 0.134, 0.73],
        [0.178, 0.129, 0.63],
        [0.001, 0.057, 0.19],
      ],
      flax,
    )
    const rows = simple ? 2 : 5
    for (let j = 0; j < rows; j++) {
      const level = (j + 0.5) / rows,
        r = 0.149 + 0.054 * level
      const g = new THREE.TorusGeometry(r, 0.049 / rows, strands, simple ? 16 : 36).rotateX(PI / 2)
      const p = g.attributes.position
      for (let i = 0; i < p.count; i++) {
        const a = Math.atan2(p.getZ(i), p.getX(i)),
          bulge = 0.006 * cos(9 * a + PI * j)
        p.setX(i, p.getX(i) + bulge * cos(a))
        p.setZ(i, p.getZ(i) + bulge * sin(a))
      }
      g.computeVertexNormals()
      put(g.translate(x, 0.118 * level, z), tint(flax, 1.17), 0.45, 0.021)
    }
    if (!simple)
      for (let i = 0; i < 18; i++) {
        const a = (i * turn) / 18
        const reed = new THREE.BoxGeometry(0.012, 0.132, 0.011).rotateX(0.39).translate(0, 0.065, 0.177)
        put(reed.rotateY(a).translate(x, 0, z), tint(flax, 0.81), 0.03, 0.1)
      }
    ring(x, 0.128, z, 0.199, 0.015, flax)
    cord(
      [
        [x - 0.188, 0.119, z],
        [x - 0.149, 0.289, z - 0.043],
        [x + 0.028, 0.341, z - 0.069],
        [x + 0.159, 0.273, z - 0.041],
        [x + 0.187, 0.121, z],
      ],
      0.011,
      flax,
      simple ? 8 : 17,
    )
    for (let i = 0; i < 7; i++) {
      const a = 1.26 * i + 0.41,
        d = i < 5 ? 0.117 : 0.05
      const u = x + d * cos(a),
        v = z + d * sin(a),
        y = i < 5 ? 0.136 + 0.009 * sin(a * 5) : 0.222
      bead(u, y, v, 0.059, [3.12 + 0.42 * sin(i * 8), 0.84 + 0.28 * cos(i * 5), 0.084], 0.91)
      if (!simple || i > 4) bead(u, y + 0.052, v, 0.013, [0.29, 0.64, 0.18], 0.49)
      if (i > 4) leaf(u, y + 0.054, v, 0.073, i === 6 ? 0.32 : 3.08)
    }
  }

  function bell(x: number, y: number, z: number, k: number) {
    const foot = y - 0.236 * k
    turned(
      x,
      foot,
      z,
      [
        [0.001, 0.059, 0.19],
        [0.086, 0.043, 0.18],
        [0.099, 0.002, 0.48],
        [0.118, 0, 1.29],
        [0.122, 0.017, 1.44],
        [0.098, 0.049, 0.72],
        [0.092, 0.068, 0.99],
        [0.087, 0.142, 0.75],
        [0.075, 0.162, 1.26],
        [0.06, 0.18, 0.64],
        [0.026, 0.188, 0.85],
        [0.018, 0.207, 1.18],
        [0.001, 0.209, 0.91],
      ],
      brass,
      k,
    )
    ring(x, y - 0.014 * k, z, 0.023 * k, 0.009 * k, brass, false)
    ring(x, foot + 0.055 * k, z, 0.095 * k, 0.006 * k, brass)
    bead(x, foot, z, 0.027 * k, brass, 1.44)
    cord(
      [
        [x, foot, z],
        [x + 0.006, foot - 0.08 * k, z + 0.012],
        [x + 0.024, foot - 0.122 * k, z + 0.014],
      ],
      0.006,
      vermilion,
    )
    turned(
      x + 0.024,
      foot - 0.21 * k,
      z + 0.014,
      [
        [0.024, 0, 0.85],
        [0.012, 0.073, 0.67],
        [0.016, 0.081, 1.11],
        [0.002, 0.095, 0.55],
      ],
      vermilion,
      k,
    )
  }

  function slip(x: number, y: number, z: number, h: number, red: boolean) {
    const width = h * 0.31,
      g = new THREE.PlaneGeometry(width, h, 2, 8)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const t = 0.5 - p.getY(i) / h,
        edge = p.getX(i) / width
      p.setZ(i, 0.016 * sin(7 * t + edge) + t * 0.055 + 0.012 * (1 - Math.abs(edge * 2)))
    }
    g.computeVertexNormals()
    put(
      g
        .translate(0, -h / 2, 0)
        .rotateZ(0.24 * sin(x * 31))
        .translate(x, y, z),
      (u: number, v: number) => (v === 0.25 && u === 0.5 ? vermilion : red ? vermilion : paper),
      0.043,
      0.097,
    )
  }

  function lantern([x, z, h]: number[], index: number) {
    station = { x, z, top: 0, yaw: 0.28 * sin(x * 5) }
    const grey = [1.04, 1.01, 0.96],
      moss = [0.46, 0.73, 0.28]
    function carve(profile: number[][], radius: number, roof = false) {
      const rings = profile.length,
        steps = simple ? 12 : 24
      const path = profile.map(([r, y]) => new THREE.Vector2(r * h, y * h))
      const g = new THREE.LatheGeometry(path, steps, PI)
      const { position: p, uv } = g.attributes
      const lengths = [0]
      for (let i = 1; i < rings; i++) lengths.push(lengths[i - 1] + path[i].distanceTo(path[i - 1]))
      for (let i = 0; i < p.count; i++) {
        const j = i % rings,
          a = turn * uv.getX(i),
          r = profile[j][0]
        const cornice = roof ? THREE.MathUtils.smoothstep(r, 0.163, 0.338) : 0
        const point = 0.5 + 0.5 * cos(6 * a + PI)
        const wear = 0.016 * sin(13 * a + x + 7 * j) + 0.024 * sin(7 * a + z)
        const d = 1 + wear + (0.021 + 0.115 * cornice) * point
        const lift = 0.037 * cornice * point + (j >= rings - 2 ? 0 : 0.004 * sin(4 * a + x))
        p.setXYZ(i, p.getX(i) * d, p.getY(i) + h * lift, p.getZ(i) * d)
        uv.setY(i, lengths[j])
      }
      g.computeVertexNormals()
      put(
        g,
        (u, v, px: number, py: number, pz: number, i: number) => {
          const damp = sin(29 * px + 13 * pz + x) + 0.7 * cos(31 * pz - 8 * py)
          const stain = THREE.MathUtils.smoothstep(damp, 0.18, 1.24) * (roof ? 0.92 : 0.42)
          return grey.map((c, k) => (c + (moss[k] - c) * stain) * profile[i % rings][2])
        },
        PI * radius * h,
        0.5,
        masonry,
      )
    }
    carve(
      [
        [0, 0, 0.36],
        [0.28, 0, 0.38],
        [0.294, 0.086, 0.63],
        [0.279, 0.102, 0.87],
        [0.18, 0.163, 0.73],
        [0.138, 0.18, 0.38],
        [0.141, 0.216, 1],
        [0.102, 0.238, 0.58],
        [0.092, 0.657, 0.73],
        [0.126, 0.677, 1],
        [0.135, 0.708, 0.57],
        [0.151, 0.72, 0.34],
        [0.186, 0.766, 0.56],
        [0.228, 0.782, 0.81],
        [0.236, 0.808, 1.14],
        [0.222, 0.827, 0.84],
        [0.178, 0.84, 0.54],
        [0, 0.84, 0.26],
      ],
      0.161,
    )
    carve(
      [
        [0, 1.094, 0.21],
        [0.171, 1.094, 0.43],
        [0.203, 1.102, 0.75],
        [0.207, 1.127, 0.81],
        [0.266, 1.132, 0.4],
        [0.322, 1.105, 0.56],
        [0.331, 1.133, 1.08],
        [0.315, 1.151, 1.28],
        [0.244, 1.169, 0.92],
        [0.161, 1.22, 1.11],
        [0.113, 1.277, 0.79],
        [0.091, 1.301, 0.33],
        [0.108, 1.317, 1.14],
        [0.107, 1.335, 0.92],
        [0.061, 1.348, 0.49],
        [0.087, 1.378, 0.83],
        [0.082, 1.407, 1.09],
        [0.047, tip, 1.11],
        [0, tip, 0.89],
      ],
      0.21,
      true,
    )
    for (let k = 0; k < 6; k++) {
      const a = (turn * (k + 0.5)) / 6
      const pillar = new THREE.CylinderGeometry(0.026 * h, 0.033 * h, 0.27 * h, 7)
      put(pillar.translate(0, 0.967 * h, 0.156 * h).rotateY(a), [0.85, 0.81, 0.72], 0.096 * h, 0.135 * h, masonry)
      if (simple || k === 0) continue
      const panel = new THREE.TorusGeometry(0.056 * h, 0.0065 * h, 4, 8)
      put(
        panel
          .scale(0.9, 2.17, 1)
          .translate(0, 0.965 * h, 0.135 * h)
          .rotateY((turn * k) / 6),
        brass,
        0.087 * h,
        0.127 * h,
      )
    }
    turned(
      0,
      0.84 * h,
      0,
      [
        [0.061, 0, 0.51],
        [0.05, 0.031, 0.89],
        [0.091, 0.067, 0.92],
        [0.093, 0.082, 1.28],
        [0.082, 0.085, 0.81],
        [0, 0.068, 0.27],
      ],
      brass,
      h,
    )
    for (let i = 0; i < 2; i++) ring(0, (0.678 + 0.026 * i) * h, 0, 0.136 * h, 0.012 * h, i ? vermilion : flax)
    if (index < 2 || !simple) {
      const s = index % 2 ? 1 : -1
      const path = [
        [0.104, 1.29, 0.07],
        [0.169, 1.222, 0.081],
        [0.266, 1.184, 0.123],
        [0.338, 1.18, 0.162],
        [0.35, 1.109, 0.172],
        [0.342, 1.028, 0.18],
        [0.36, 0.943, 0.174],
      ]
      const runner = path.map(([a, b, c]) => [s * a * h, b * h, c * h])
      cord(runner, 0.006 * h, cedar)
      runner.forEach(([a, b, c], j) => leaf(a, b, c, (0.082 + 0.018 * sin(j * 11)) * h, j % 2 ? -0.78 : 3.67))
    }
  }

  lanterns.forEach(lantern)
  altar(-2.17, 0.77, -2.35, 0.15, 1.28, 0.58)
  harvest(-0.37, 0.021)
  incense(0.084, -0.038, 1)
  turned(
    0.451,
    0,
    0.065,
    [
      [0.071, 0, 0.66],
      [0.12, 0.1, 0.79],
      [0.091, 0.185, 0.91],
      [0.046, 0.214, 0.94],
      [0.045, 0.286, 0.76],
      [0.063, 0.304, 1.21],
      [0.038, 0.318, 1.18],
      [0.004, 0.28, 0.25],
    ],
    oxide,
  )
  ring(0.451, 0.226, 0.065, 0.049, 0.011, vermilion)
  const sash = (u: number) => 0.015 - 0.122 * (1 - u * u)
  cord(
    [-0.58, -0.29, 0, 0.29, 0.58].map((x) => [x, sash(x / 0.58), 0.298]),
    0.014,
    vermilion,
  )
  for (const x of [-0.58, 0.58])
    cord(
      [
        [x, 0.006, 0.06],
        [x, 0.012, 0.249],
        [x, 0.015, 0.298],
      ],
      0.014,
      vermilion,
    )
  for (const x of [-0.46, -0.304, 0.223, 0.43]) slip(x, sash(x / 0.58), 0.312, 0.144 + 0.052 * cos(17 * x), false)
  bell(-0.05, sash(-0.05 / 0.58), 0.389, 0.61)
  cord(
    [
      [-0.05, -0.101, 0.292],
      [-0.05, -0.092, 0.35],
      [-0.05, -0.106, 0.393],
    ],
    0.008,
    flax,
  )

  altar(3.69, 0.94, -2.43, -0.29, 0.9, 0.51)
  for (const s of [-1, 1]) {
    const x = s * 0.362
    put(new THREE.BoxGeometry(0.081, 0.885, 0.081).translate(x, 0.442, -0.12), cedar, 0.041, 0.52)
    turned(
      x,
      0,
      -0.12,
      [
        [0.078, 0, 0.62],
        [0.078, 0.071, 0.91],
        [0.057, 0.113, 1.2],
      ],
      brass,
    )
    for (let j = 0; j < 3; j++) ring(x, 0.72 + 0.021 * j, -0.12, 0.054, 0.012, j === 1 ? flax : vermilion)
  }
  put(new THREE.BoxGeometry(1.028, 0.081, 0.095).translate(0, 0.816, -0.104), cedar, 0.57, 0.047)
  const drop = (x: number) => 0.779 - 0.112 * (1 - (x / 0.39) ** 2)
  const braid = simple ? 1 : 2
  for (let j = 0; j < braid; j++) {
    const path = Array.from({ length: 25 }, (_, i) => {
      const x = (i - 12) * 0.032,
        a = i * 1.57 + j * PI
      return [x, drop(x) + 0.009 * cos(a), -0.043 + 0.009 * sin(a)]
    })
    cord(path, 0.012, j ? cedar : flax, simple ? 12 : 32)
  }
  for (const [x, k] of [
    [-0.241, 0.65],
    [0.012, 1.08],
    [0.275, 0.61],
  ])
    bell(x, drop(x), -0.043, k)
  for (const [x, h] of [
    [-0.15, 0.202],
    [0.156, 0.278],
    [0.221, 0.165],
  ])
    slip(x, drop(x), -0.018, h, x > 0)
  const ivy = Array.from({ length: 14 }, (_, i) => [0.424 + 0.045 * cos(i), 0.026 + i * 0.064, -0.083 + 0.06 * sin(i)])
  cord(ivy, 0.008, cedar, 23)
  ivy.forEach(([x, y, z], i) =>
    leaf(x, y, z, 0.106 + 0.032 * cos(i * 5), i % 2 ? 3.32 + sin(i) : -0.21 + 0.72 * cos(i * 7)),
  )
  incense(-0.246, 0.121, 0.59)
  turned(
    0.153,
    0,
    0.107,
    [
      [0.087, 0, 0.74],
      [0.097, 0.044, 0.65],
      [0.138, 0.094, 1.18],
      [0.123, 0.104, 0.73],
      [0.001, 0.051, 0.38],
    ],
    brass,
  )

  for (const [parts, material, name] of [
    [masonry, stone, 'Votive tables'],
    [objects, rope, 'Offerings and prayer bells'],
  ] as const) {
    const mesh = new THREE.Mesh(mergeGeometries(parts), material)
    mesh.name = name
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
    for (const g of parts) g.dispose()
  }
}
