import { lerp } from '../../math.ts'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type Finish = T.MeshStandardMaterial
type Maps = Pick<T.MeshStandardMaterialParameters, 'map' | 'normalMap' | 'roughnessMap'>
export interface MovingScenery {
  group: T.Group
  update(distance: number): void
}
export type RailMaterials = { wood: Maps; metal: Maps; low: boolean }
export type Pigment = readonly [number, number, number]
export const grain: Pigment = [0.84, 0.67, 0.49]
export const iron: Pigment = [0.93, 1.12, 1.26]
export const oxide: Pigment = [3.07, 0.48, 0.16]
export const ochre: Pigment = [5.64, 3.83, 1.14]
export const zinc: Pigment = [2.46, 3.06, 3.45]
export const pitch: Pigment = [0.23, 0.24, 0.25]
const worn: Pigment = [3.64, 4.05, 4.28]

export function shade([r, g, b]: Pigment, gain: number): Pigment {
  return [r * gain, g * gain, b * gain]
}

function corners(geometry: T.BoxGeometry, paint: Pigment, steel: boolean) {
  const { width, height, depth } = geometry.parameters
  const { position, normal } = geometry.attributes
  const radius = Math.min(steel ? 0.004 : 0.005, Math.min(width, height, depth) * 0.19)
  const half = new T.Vector3(width, height, depth).multiplyScalar(0.5)
  const edge = new T.Vector3()
  const colors = new T.BufferAttribute(new Float32Array(position.count * 3), 3)
  for (let i = 0; i < position.count; i++) {
    const x = Math.sign(position.getX(i))
    const y = Math.sign(position.getY(i))
    const z = Math.sign(position.getZ(i))
    edge.set(
      Math.abs(position.getX(i)) > half.x * 0.8 ? x : 0,
      Math.abs(position.getY(i)) > half.y * 0.8 ? y : 0,
      Math.abs(position.getZ(i)) > half.z * 0.8 ? z : 0,
    )
    const rim = edge.lengthSq() > 1
    edge.normalize()
    position.setXYZ(
      i,
      x * (half.x - radius) + edge.x * radius,
      y * (half.y - radius) + edge.y * radius,
      z * (half.z - radius) + edge.z * radius,
    )
    normal.setXYZ(i, edge.x, edge.y, edge.z)
    const light = 0.68 + 0.32 * Math.max(0, edge.y)
    const fade = steel && rim ? 0.52 : 0
    for (let k = 0; k < 3; k++) colors.array[i * 3 + k] = light * lerp(paint[k], worn[k], fade)
  }
  geometry.setAttribute('color', colors)
}

export interface Joinery {
  deck: T.MeshStandardMaterial
  steel: T.MeshStandardMaterial
  boards: T.MeshStandardMaterial
  box: (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: Pigment,
    m?: T.MeshStandardMaterial,
    roll?: number,
  ) => void
  rod: (a: T.Vector3, b: T.Vector3, r: number, c: Pigment, m?: T.MeshStandardMaterial, sides?: number) => void
  pin: (x: number, y: number, z: number, r?: number) => void
  add: (mat: Finish, g: T.BufferGeometry, col: Pigment) => void
  flush: (parent: T.Group) => void
  rand: () => number
}
export function joinery({ wood, metal, low }: RailMaterials): Joinery {
  const boards = new T.MeshStandardMaterial({
    ...wood,
    name: 'Worn oak',
    vertexColors: true,
    roughness: 0.98,
    aoMap: wood.roughnessMap ?? null,
    aoMapIntensity: 0.66,
  })
  const steel = new T.MeshStandardMaterial({
    ...metal,
    name: 'Ironwork',
    vertexColors: true,
    roughness: 0.82,
    metalness: 0.64,
    aoMap: metal.roughnessMap ?? null,
    metalnessMap: metal.roughnessMap ?? null,
    aoMapIntensity: 0.74,
    normalScale: new T.Vector2(0.68, 0.68),
  })
  const deck = boards.clone()
  deck.name = 'Deck'
  const parts = new Map<Finish, T.BufferGeometry[]>()
  let seed = 191
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  function add(mat: Finish, g: T.BufferGeometry, col: Pigment) {
    if (!g.hasAttribute('color')) {
      const paint = new Float32Array(g.attributes.position.count * 3)
      for (let k = 0; k < paint.length; k += 3) paint.set(col, k)
      g.setAttribute('color', new T.BufferAttribute(paint, 3))
    }
    const pieces = parts.get(mat)
    if (pieces) pieces.push(g)
    else parts.set(mat, [g])
  }
  function flush(parent: T.Group) {
    for (const [mat, pieces] of parts) {
      const o = new T.Mesh(mergeGeometries(pieces), mat)
      o.name = parent.name + ' • ' + mat.name
      o.castShadow = o.receiveShadow = true
      parent.add(o)
    }
    parts.clear()
  }
  function box(x: number, y: number, z: number, w: number, h: number, d: number, c: Pigment, m = steel, roll = 0) {
    const steps = !low && Math.max(w, h, d) > 0.18 ? 3 : 1
    const g = new T.BoxGeometry(w, h, d, steps, steps, steps)
    const { position: p, normal: n, uv } = g.attributes
    const off = rand()
    const shift = rand()
    const tile = m === steel ? 1.96 : m === deck ? 1.84 + 0.38 * off : 1.52
    if (steps > 1) corners(g, c, m === steel)
    const sides = p.count / 3
    for (let i = 0; i < p.count; i++) {
      const end = i < sides
      const top = !end && i < 2 * sides
      const u = end ? p.getZ(i) : p.getX(i)
      const v = top ? p.getZ(i) : p.getY(i)
      const along = (end ? d : w) > (top ? d : h)
      const across = along ? v : -u
      const length = along ? u : v
      if (m === deck && top && n.getY(i) > 0) {
        const center = (Math.floor(off * 8) + 0.5) / 8
        uv.setXY(i, center + across / 2.06, shift + length / tile)
      } else uv.setXY(i, off + across / tile, shift + length / tile)
    }
    add(m, g.rotateZ(roll).translate(x, y, z), c)
  }
  function rod(a: T.Vector3, b: T.Vector3, r: number, c: Pigment, m = steel, sides = low ? 5 : 9) {
    const dir = new T.Vector3().subVectors(b, a)
    const length = dir.length()
    const g = new T.CylinderGeometry(r, r, length, sides)
    const { uv } = g.attributes
    for (let i = 0; i < uv.count; i++) {
      const cap = i >= (sides + 1) * 2
      uv.setXY(i, a.x * 0.5 + uv.getX(i) * r * (cap ? 1 : Math.PI), a.z * 0.5 + uv.getY(i) * (cap ? r : length / 2))
    }
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize()))
    add(m, g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), c)
  }
  function pin(x: number, y: number, z: number, r = 0.026) {
    const axis = (dz: number) => new T.Vector3(x, y, z + dz)
    if (!low) rod(axis(-0.011), axis(0.006), r * 1.32, iron, steel, 10)
    rod(axis(-0.017), axis(0.018), r, zinc, steel, 6)
  }
  return { deck, steel, boards, box, rod, pin, add, flush, rand }
}
