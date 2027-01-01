// @ts-nocheck
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const V = T.Vector3
const grain = [1.04, 0.96, 0.9],
  iron = [0.82, 0.81, 0.79],
  oxide = [2.76, 0.73, 0.31],
  ochre = [4.6, 3.3, 1.1]
const zinc = [2.1, 2.25, 2.52],
  pitch = [0.28, 0.26, 0.24]
const mix = (t, g) => t.map((x) => x * g)

export function createFreight({ wood, metal, low }) {
  const group = new T.Group(),
    walls = []
  group.name = 'Cinder Line • flat wagon'
  const boards = new T.MeshStandardMaterial({ ...wood, name: 'Worn oak', vertexColors: true, roughness: 0.87 })
  const steel = new T.MeshStandardMaterial({
    ...metal,
    name: 'Ironwork',
    vertexColors: true,
    roughness: 0.77,
    metalness: 0.42,
  })
  const deck = boards.clone()
  deck.name = 'Deck'
  const parts = new Map()
  let seed = 191
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  function add(mat, g, col) {
    const paint = new Float32Array(g.attributes.position.count * 3)
    for (let k = 0; k < paint.length; k += 3) paint.set(col, k)
    g.setAttribute('color', new T.BufferAttribute(paint, 3))
    if (!parts.has(mat)) parts.set(mat, [])
    parts.get(mat).push(g)
  }
  function flush(parent) {
    for (const [mat, pieces] of parts) {
      const g = mergeGeometries(pieces)
      const o = new T.Mesh(g, mat)
      o.name = parent.name + ' • ' + mat.name
      o.castShadow = o.receiveShadow = true
      parent.add(o)
    }
    parts.clear()
  }
  function box(x, y, z, w, h, d, c, m = steel, roll = 0) {
    const g = new T.BoxGeometry(w, h, d)
    const { position: p, normal: n, uv } = g.attributes
    const off = rand(),
      shift = rand(),
      tile = m === steel ? 1.96 : 1.52
    for (let i = 0; i < p.count; i++) {
      const u = n.getX(i) ? p.getZ(i) : p.getX(i),
        v = n.getY(i) ? p.getZ(i) : p.getY(i)
      const along = (n.getX(i) ? d : w) > (n.getY(i) ? d : h)
      uv.setXY(i, off + (along ? v : -u) / tile, shift + (along ? u : v) / tile)
    }
    add(m, g.rotateZ(roll).translate(x, y, z), c)
  }
  function rod(a, b, r, c, m = steel, sides = low ? 5 : 9) {
    const dir = new V().subVectors(b, a)
    const g = new T.CylinderGeometry(r, r, dir.length(), sides)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new V(0, 1, 0), dir.normalize()))
    add(m, g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), c)
  }
  function pin(x, y, z, r = 0.026) {
    rod(new V(x, y, z - 0.017), new V(x, y, z + 0.018), r, zinc, steel, 6)
  }
  const w = 0.23
  for (let j = 0; j < 16; j++) {
    const z = (j - 7.5) * w,
      end = -4 + rand() * 8
    for (const [l, r] of [
      [-8, end],
      [end, 8],
    ]) {
      box((l + r) / 2, -0.064, z, r - l - 0.005, 0.128, w - 0.004, mix(grain, 0.72 + 0.46 * rand()), deck)
      if (!low)
        for (const x of [l + 0.052, r - 0.052])
          for (const d of [-0.054, 0.054]) rod(new V(x, -0.006, z + d), new V(x, 0.003, z + d), 0.013, iron, steel, 6)
    }
  }
  box(0, -0.21, 0, 16, 0.18, 3.67, pitch)
  for (const side of [-1, 1]) {
    box(0, -0.146, side * 1.86, 16, 0.29, 0.079, oxide)
    box(0, -0.032, side * 1.83, 16, 0.058, 0.18, iron)
    box(0, -0.294, side * 1.84, 16, 0.053, 0.136, iron)
    for (let j = -6; j <= 6; j++) {
      const x = 1.16 * j
      box(x, -0.15, side * 1.902, 0.195, 0.27, 0.04, iron)
      for (const y of [-0.08, -0.214]) pin(x, y, side * 1.926)
      box(x + 0.58, -0.147, side * 1.901, 0.36, 0.075, 0.009, j % 2 ? ochre : oxide)
    }
  }
  for (const x of [-4.48, -1.25, 2.35, 4.52]) {
    box(x, -0.011, 0, 0.122, 0.032, 3.57, iron)
    for (let j = -4; j <= 4; j++) rod(new V(x, 0, j * 0.4), new V(x, 0.009, j * 0.4), 0.019, zinc, steel, 6)
  }
  for (let i = -3; i <= 3; i++) {
    const x = i * 1.56,
      y = i % 2 ? 0.39 : 0.32
    box(x, 0.15, -1.79, 0.084, y + 0.35, 0.09, oxide)
    box(x, y + 0.006, -1.79, 0.093, 0.062, 0.099, ochre)
    pin(x, y - 0.054, -1.743)
    if (i === 3) break
    const point = (t) =>
      new V(x + t * 1.56, y - 0.068 + (i % 2 ? -0.07 : 0.07) * t - 0.145 * Math.sin(Math.PI * t), -1.79)
    if (low) for (let k = 0; k < 8; k++) rod(point(k / 8), point((k + 1) / 8), 0.012, iron)
    else
      for (let k = 0; k < 32; k++) {
        const p = point(k / 32),
          q = point((k + 1) / 32),
          a = p.lerp(q, 0.5)
        const link = new T.TorusGeometry(0.017, 0.0045, 4, 9).scale(2.05, 1, 1)
        add(
          steel,
          link
            .rotateX(k % 2 ? 1.2 : -0.32)
            .rotateZ(Math.atan2(q.y - a.y, q.x - a.x))
            .translate(a.x, a.y, a.z),
          zinc,
        )
      }
  }
  flush(group)
  for (const side of [-1, 1]) {
    const wall = new T.Group()
    wall.name = side < 0 ? 'West cargo' : 'East cargo'
    wall.position.x = side * 5.14
    function caseOf(x, y, z, width, height, depth, colour) {
      const count = Math.ceil(height / 0.21)
      const b = height / count
      for (let k = 0; k < count; k++) {
        box(x, y + b * (k + 0.5), z, width, b - 0.006, depth, mix(colour, 0.86 + 0.24 * rand()), boards)
      }
      for (const s of [-1, 1]) {
        const xp = x + s * (width / 2 - 0.074)
        box(xp, y + height / 2, z, 0.13, height, depth + 0.083, grain, boards)
        box(x + s * (width * 0.5 + 0.013), y + height / 2, z, 0.029, height, depth * 0.27, iron)
        for (const k of [-1, 1]) {
          const t = y + height / 2 + k * (height / 2 - 0.066)
          box(xp, t, z, 0.145, 0.106, depth + 0.118, oxide)
          pin(xp, t, z + depth / 2 + 0.059)
        }
        box(x, y + height / 2 + s * (height / 2 - 0.059), z, width + 0.02, 0.105, depth + 0.073, grain, boards)
      }
      const a = width - 0.26,
        c = height - 0.22
      box(
        x,
        y + height * 0.5,
        z + depth * 0.5 + 0.017,
        Math.hypot(a, c),
        0.088,
        0.035,
        grain,
        boards,
        side * Math.atan2(c, a),
      )
    }
    caseOf(side * 0.91, 0, -0.92, 1.72, 1.11, 1.51, [1.5, 1.43, 1.28])
    caseOf(side * 0.81, 1.11, -0.95, 1.43, 0.93, 1.36, [0.75, 0.9, 0.88])
    caseOf(side * 1.19, 0, 0.67, 1.59, 1.09, 1.51, [0.84, 0.9, 0.94])
    for (const z of [-1.58, -0.25, 1.6]) {
      box(side * 0.027, 0.68, z, 0.132, 1.78, 0.129, oxide)
      for (let j = 0; j < 5; j++) {
        const y = 0.15 + j * 0.293
        box(0, y, z, 0.197, 0.096, 0.17, j === 4 ? ochre : iron)
        pin(0, y, z + 0.088)
      }
    }
    for (let j = 0; j < 5; j++)
      box(side * 0.103, 0.143 + j * 0.293, 0.01, 0.082, 0.26, 3.36, mix(grain, 0.62 + rand() * 0.29), boards)
    for (const z of [-1.36, -0.55]) {
      rod(new V(-side * 0.066, 1.26, z), new V(side * 0.25, 2.076, z), 0.028, ochre)
      rod(new V(side * 0.25, 2.076, z), new V(side * 1.5, 2.076, z), 0.028, ochre)
    }
    flush(wall)
    group.add(wall)
    walls.push({ wall, side, angle: 0, velocity: 0 })
  }
  return { group, walls, deck }
}
