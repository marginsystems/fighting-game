import * as THREE from 'three'
import type { RailMaterials } from './deck-joinery.ts'

type Finish = THREE.MeshStandardMaterial | THREE.MeshBasicMaterial
type Batch = { pos: number[]; uv: number[]; rgb: number[]; index: number[] }
export type Point = [number, number, number]

export const span = 24

export interface Fabrication {
  steel: THREE.MeshStandardMaterial
  timber: THREE.MeshStandardMaterial
  amber: THREE.MeshBasicMaterial
  beam: (
    mat: Finish,
    hex: THREE.ColorRepresentation,
    from: Point,
    to: Point,
    height: number,
    depth?: number,
    primitive?: THREE.BoxGeometry | THREE.CylinderGeometry,
  ) => void
  block: (
    mat: Finish,
    hex: THREE.ColorRepresentation,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) => void
  rod: (mat: Finish, hex: THREE.ColorRepresentation, a: Point, b: Point, diameter: number) => void
  assemble: (group: THREE.Group) => void
}
export function fabrication({ metal, wood, low }: RailMaterials): Fabrication {
  const steel = new THREE.MeshStandardMaterial({
    ...metal,
    vertexColors: true,
    metalness: 0.49,
    roughness: 0.84,
    aoMap: metal.roughnessMap ?? null,
    aoMapIntensity: 0.78,
    metalnessMap: metal.roughnessMap ?? null,
    normalScale: new THREE.Vector2(0.56, 0.56),
  })
  const timber = new THREE.MeshStandardMaterial({
    ...wood,
    vertexColors: true,
    roughness: 0.94,
    aoMap: wood.roughnessMap ?? null,
    aoMapIntensity: 0.72,
    normalScale: new THREE.Vector2(0.74, 0.74),
  })
  const amber = new THREE.MeshBasicMaterial({ vertexColors: true })
  steel.name = 'Trestle metal'
  timber.name = 'Trestle wood'
  amber.name = 'Trestle signal'
  const parts = new Map<Finish, Batch>()
  const cube = new THREE.BoxGeometry()
  const round = new THREE.CylinderGeometry(0.5, 0.5, 1, low ? 6 : 8).rotateZ(-Math.PI / 2)
  const x = new THREE.Vector3(),
    y = new THREE.Vector3(),
    z = new THREE.Vector3()
  const point = new THREE.Vector3(),
    start = new THREE.Vector3(),
    colour = new THREE.Color()
  const tint = new THREE.Color(5.16, 6.93, 8.25)

  function beam(
    mat: Finish,
    hex: THREE.ColorRepresentation,
    from: Point,
    to: Point,
    height: number,
    depth = height,
    primitive: THREE.BoxGeometry | THREE.CylinderGeometry = cube,
  ) {
    let batch = parts.get(mat)
    if (!batch) {
      batch = { pos: [], uv: [], rgb: [], index: [] }
      parts.set(mat, batch)
    }
    const { pos, uv, rgb, index } = batch
    const offset = pos.length / 3
    const { position, normal, uv: tex } = primitive.attributes
    start.fromArray(from)
    x.fromArray(to).sub(start)
    const length = x.length()
    start.addScaledVector(x, 0.5)
    if (Math.abs(x.y) > length * 0.95) y.set(0, 0, 1)
    else y.set(0, 1, 0)
    z.crossVectors(x, y).setLength(depth)
    y.crossVectors(z, x).setLength(height)
    colour.set(hex)
    if (mat === steel) colour.multiply(tint)
    if (mat === timber) colour.multiplyScalar(3.65)
    const tile = mat === timber ? 1.4 : 2
    for (let i = 0; i < position.count; i++) {
      point
        .copy(start)
        .addScaledVector(x, position.getX(i))
        .addScaledVector(y, position.getY(i))
        .addScaledVector(z, position.getZ(i))
      pos.push(point.x, point.y, point.z)
      const end = Math.abs(normal.getX(i)) > 0.9,
        top = Math.abs(normal.getY(i)) > 0.9
      const w = primitive === round ? Math.PI * depth : end ? depth : length
      const h = primitive === round ? (end ? height : length) : top ? depth : height
      const u = tex.getX(i) * w
      const v = tex.getY(i) * h
      const along = mat === timber && w > h
      uv.push(((along ? -v : u) + (offset % 17) * 0.123) / tile, ((along ? u : v) + (offset % 23) * 0.149) / tile)
      const ao = mat === amber ? 1 : normal.getY(i) < -0.75 ? 0.59 : end ? 0.78 : 1
      rgb.push(colour.r * ao, colour.g * ao, colour.b * ao)
    }
    const indices = primitive.getIndex()
    if (!indices) throw new Error('Trestle primitives need indexed faces')
    for (const i of indices.array) index.push(offset + i)
  }
  function block(
    mat: Finish,
    hex: THREE.ColorRepresentation,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    beam(mat, hex, [x - w / 2, y, z], [x + w / 2, y, z], h, d)
  }
  function rod(mat: Finish, hex: THREE.ColorRepresentation, a: Point, b: Point, diameter: number) {
    beam(mat, hex, a, b, diameter, diameter, round)
  }
  function assemble(group: THREE.Group) {
    cube.dispose()
    round.dispose()
    const transform = new THREE.Matrix4()
    for (const [mat, { pos, uv, rgb, index }] of parts) {
      const geometry = new THREE.BufferGeometry()
      geometry.setIndex(index)
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3))
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
      geometry.computeVertexNormals()
      const mesh = new THREE.InstancedMesh(geometry, mat, 5)
      mesh.name = mat.name
      mesh.receiveShadow = true
      for (let i = 0; i < mesh.count; i++) mesh.setMatrixAt(i, transform.makeTranslation((i - 2) * span, 0, 0))
      group.add(mesh)
    }
  }
  return { steel, timber, amber, beam, block, rod, assemble }
}
