import { isMesh, isInstancedMesh, isGeometry } from '../geometry.ts'
import * as THREE from 'three'

export const PATCH = 128
const CORNERS = PATCH * 3
const LEAST = CORNERS * 4
const ROOM = 0.3
const BUSY = 24000
const LONG = 30

const FULL: Record<string, number> = { Int8Array: 127, Uint8Array: 255, Int16Array: 32767, Uint16Array: 65535 }

type Shade = readonly [sides: Float32Array, far: Float32Array]

interface ManyCalls {
  multiDrawElementsWEBGL(
    mode: number,
    counts: Int32Array,
    countsFrom: number,
    type: number,
    offsets: Int32Array,
    offsetsFrom: number,
    many: number,
  ): void
  multiDrawArraysWEBGL(
    mode: number,
    firsts: Int32Array,
    firstsFrom: number,
    counts: Int32Array,
    countsFrom: number,
    many: number,
  ): void
}

interface Lines {
  drawElements(mode: number, count: number, type: number, offset: number): void
  drawArrays(mode: number, first: number, count: number): void
}

export interface Drawer {
  renderBufferDirect?(
    camera: THREE.Camera,
    scene: THREE.Object3D | null,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    object: THREE.Object3D,
    group: unknown,
  ): void
  getContext?(): Lines
  extensions?: { get(name: 'WEBGL_multi_draw'): ManyCalls | null }
  info: { render: { triangles: number } }
}

interface Measured {
  geometry: THREE.BufferGeometry
  from: number
  count: number
  boxes: Float32Array
  list: THREE.BufferAttribute | null
  stamp: number | undefined
  places: THREE.BufferAttribute | THREE.InterleavedBufferAttribute
}

const cornersOf = (geometry: THREE.BufferGeometry) => (geometry.index ?? geometry.attributes.position).count

export function boxesOf(geometry: THREE.BufferGeometry, from = 0, count = cornersOf(geometry) - from): Float32Array {
  const places = geometry.attributes.position
  const loose = places instanceof THREE.InterleavedBufferAttribute
  const data = loose ? places.data.array : places.array
  const step = loose ? places.data.stride : places.itemSize
  const first = loose ? places.offset : 0
  const scale = places.normalized ? 1 / (FULL[data.constructor.name] ?? 1) : 1
  const list = geometry.index?.array
  const many = Math.ceil(count / CORNERS)
  const out = new Float32Array(many * 6)
  for (let b = 0; b < many; b++) {
    let x0 = Infinity
    let y0 = Infinity
    let z0 = Infinity
    let x1 = -Infinity
    let y1 = -Infinity
    let z1 = -Infinity
    const end = from + Math.min(count, (b + 1) * CORNERS)
    for (let i = from + b * CORNERS; i < end; i++) {
      const at = first + (list ? list[i] : i) * step
      const x = data[at]
      const y = data[at + 1]
      const z = data[at + 2]
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
      if (z < z0) z0 = z
      if (z > z1) z1 = z
    }
    const o = b * 6
    out[o] = ((x0 + x1) / 2) * scale
    out[o + 1] = ((y0 + y1) / 2) * scale
    out[o + 2] = ((z0 + z1) / 2) * scale
    out[o + 3] = ((x1 - x0) / 2) * scale
    out[o + 4] = ((y1 - y0) / 2) * scale
    out[o + 5] = ((z1 - z0) / 2) * scale
  }
  return out
}

const both = new THREE.Matrix4()
const SIDES = [
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [2, 1],
]

export function sidesOf(camera: THREE.Camera, out: Float32Array = new Float32Array(20)): Float32Array {
  const e = both.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements
  SIDES.forEach(([row, sign], i) => {
    const a = e[3] + sign * e[row]
    const b = e[7] + sign * e[row + 4]
    const c = e[11] + sign * e[row + 8]
    const unit = 1 / Math.hypot(a, b, c)
    out[i * 4] = a * unit
    out[i * 4 + 1] = b * unit
    out[i * 4 + 2] = c * unit
    out[i * 4 + 3] = (e[15] + sign * e[row + 12]) * unit
  })
  return out
}

export function seenFrom(sides: Float32Array, world: THREE.Matrix4, out: Float32Array): Float32Array {
  const m = world.elements
  for (let i = 0; i < 20; i += 4) {
    const a = sides[i]
    const b = sides[i + 1]
    const c = sides[i + 2]
    const d = sides[i + 3]
    for (let k = 0; k < 4; k++) out[i + k] = a * m[k * 4] + b * m[k * 4 + 1] + c * m[k * 4 + 2] + d * m[k * 4 + 3]
  }
  return out
}

function reaches(sides: Float32Array, far: Float32Array | null, boxes: Float32Array, o: number) {
  for (let i = 0, k = 0; i < 20; i += 4, k++) {
    const a = sides[i]
    const b = sides[i + 1]
    const c = sides[i + 2]
    const middle = a * boxes[o] + b * boxes[o + 1] + c * boxes[o + 2] + sides[i + 3]
    const half = Math.abs(a) * boxes[o + 3] + Math.abs(b) * boxes[o + 4] + Math.abs(c) * boxes[o + 5]
    if (middle + half + (far ? far[k] : 0) < -ROOM) return false
  }
  return true
}

function falls(shades: readonly Shade[], boxes: Float32Array, o: number) {
  for (const shade of shades) if (reaches(shade[0], shade[1], boxes, o)) return true
  return false
}

export function stretches(
  boxes: Float32Array,
  sides: Float32Array,
  from: number,
  count: number,
  starts: Int32Array,
  counts: Int32Array,
  shades: readonly Shade[] | null = null,
): number {
  const many = boxes.length / 6
  let runs = 0
  let last = -9
  for (let b = 0; b < many; b++) {
    const o = b * 6
    if (!reaches(sides, null, boxes, o)) continue
    if (shades && !falls(shades, boxes, o)) continue
    const end = Math.min(count, (b + 1) * CORNERS)
    if (b - last <= 2) counts[runs - 1] = from + end - starts[runs - 1]
    else {
      starts[runs] = from + b * CORNERS
      counts[runs++] = end - b * CORNERS
    }
    last = b
  }
  return runs
}

const one = new THREE.Matrix4()
const middle = new THREE.Vector3()

function inside(sides: Float32Array, radius: number) {
  for (let i = 0; i < 20; i += 4) {
    const deep = sides[i] * middle.x + sides[i + 1] * middle.y + sides[i + 2] * middle.z + sides[i + 3]
    if (deep + radius < -ROOM) return false
  }
  return true
}

function shows(pictures: readonly Float32Array[], radius: number) {
  for (const sides of pictures) if (inside(sides, radius)) return true
  return false
}

class SwappedList {
  declare own: THREE.InstancedBufferAttribute
  declare few: THREE.InstancedBufferAttribute
  stamp = -1
  declare read: () => THREE.InstancedBufferAttribute
  declare put: (list: THREE.InstancedBufferAttribute) => void

  constructor(read: SwappedList['read'], put: SwappedList['put']) {
    this.read = read
    this.put = put
    const own = read()
    this.own = own
    this.few = new THREE.InstancedBufferAttribute(own.array.slice(), own.itemSize, own.normalized, own.meshPerAttribute)
    this.few.gpuType = own.gpuType
    this.few.setUsage(THREE.DynamicDrawUsage)
  }

  swap(show: Int32Array, many: number, same: boolean) {
    this.own = this.read()
    if (!same || this.stamp !== this.own.version) {
      const from = this.own.array
      const to = this.few.array
      const size = this.own.itemSize
      for (let k = 0; k < many; k++) for (let c = 0; c < size; c++) to[k * size + c] = from[show[k] * size + c]
      this.few.needsUpdate = true
      this.stamp = this.own.version
    }
    this.put(this.few)
  }
}

class Strewn {
  declare mesh: THREE.InstancedMesh
  declare ball: THREE.Sphere
  declare show: Int32Array
  declare lists: SwappedList[]
  shown = -1
  many = 0

  constructor(mesh: THREE.InstancedMesh) {
    const { geometry } = mesh
    if (!geometry.boundingSphere) geometry.computeBoundingSphere()
    if (mesh.frustumCulled && !mesh.boundingSphere) mesh.computeBoundingSphere()
    this.mesh = mesh
    this.ball = geometry.boundingSphere ?? new THREE.Sphere(new THREE.Vector3(), Infinity)
    this.show = new Int32Array(mesh.instanceMatrix.count)
    this.lists = [
      new SwappedList(
        () => mesh.instanceMatrix,
        (list) => (mesh.instanceMatrix = list),
      ),
    ]
    const color = mesh.instanceColor
    if (color)
      this.lists.push(
        new SwappedList(
          () => mesh.instanceColor ?? color,
          (list) => (mesh.instanceColor = list),
        ),
      )
    for (const [name, first] of Object.entries(geometry.attributes)) {
      if (!(first instanceof THREE.InstancedBufferAttribute)) continue
      const read = () => {
        const now = geometry.attributes[name]
        return now instanceof THREE.InstancedBufferAttribute ? now : first
      }
      this.lists.push(new SwappedList(read, (list) => (geometry.attributes[name] = list)))
    }
  }

  before(pictures: readonly Float32Array[]) {
    const { mesh, ball, show } = this
    const places = mesh.instanceMatrix.array
    this.many = mesh.count
    mesh.updateWorldMatrix(true, false)
    let n = 0
    let same = true
    for (let i = 0; i < this.many; i++) {
      one.fromArray(places, i * 16).premultiply(mesh.matrixWorld)
      middle.copy(ball.center).applyMatrix4(one)
      const radius = ball.radius * one.getMaxScaleOnAxis()
      if (!shows(pictures, radius)) continue
      if (n >= this.shown || show[n] !== i) {
        same = false
        show[n] = i
      }
      n++
    }
    if (n !== this.shown) same = false
    this.shown = n
    mesh.count = n
    for (const list of this.lists) list.swap(show, n, same)
  }

  after() {
    this.mesh.count = this.many
    for (const list of this.lists) list.put(list.own)
  }
}

const moves = (geometry: THREE.BufferGeometry) => {
  const { position } = geometry.attributes
  const places = position instanceof THREE.InterleavedBufferAttribute ? position.data : position
  return geometry.index?.usage === THREE.DynamicDrawUsage || places.usage === THREE.DynamicDrawUsage
}

export interface Patches {
  take(group: THREE.Object3D | null | undefined): void
  before(cameras: readonly THREE.Camera[]): void
  after(): void
}

const IDLE: Patches = { take() {}, before() {}, after() {} }

export function patches(gl: Drawer): Patches {
  const draw = gl.renderBufferDirect?.bind(gl)
  const card = gl.getContext?.()
  if (!draw || !card) return IDLE
  const all = new Map<THREE.Object3D, Measured>()
  const wait: THREE.Mesh[] = []
  const strewn: Strewn[] = []
  const sides = new Float32Array(20)
  const known = new Map<THREE.Camera, Float32Array>()
  const spare: Float32Array[] = []
  const shades: Shade[] = []
  let pictures: Float32Array[] = []
  let on = false
  let runs = 0
  let starts = new Int32Array(64)
  let counts = new Int32Array(64)
  let bytes = new Int32Array(64)
  const drawElements = card.drawElements.bind(card),
    drawArrays = card.drawArrays.bind(card)
  const inOneCall = () => (runs > 1 ? gl.extensions?.get('WEBGL_multi_draw') : null)

  card.drawElements = (mode, count, type, offset) => {
    if (!runs) return drawElements(mode, count, type, offset)
    const wide = type === 5125 ? 4 : type === 5123 ? 2 : 1
    const call = inOneCall()
    for (let i = 0; i < runs; i++) {
      bytes[i] = starts[i] * wide
      if (!call) drawElements(mode, counts[i], type, bytes[i])
    }
    call?.multiDrawElementsWEBGL(mode, counts, 0, type, bytes, 0, runs)
  }
  card.drawArrays = (mode, first, count) => {
    if (!runs) return drawArrays(mode, first, count)
    const call = inOneCall()
    if (call) call.multiDrawArraysWEBGL(mode, starts, 0, counts, 0, runs)
    else for (let i = 0; i < runs; i++) drawArrays(mode, starts[i], counts[i])
  }

  const measure = (mesh: THREE.Mesh) => {
    const { geometry } = mesh
    const from = Math.max(0, geometry.drawRange.start)
    const count = Math.min(cornersOf(geometry), from + geometry.drawRange.count) - from
    if (count < LEAST) return
    const boxes = boxesOf(geometry, from, count)
    const most = boxes.length / 6
    if (most > starts.length) {
      starts = new Int32Array(most)
      counts = new Int32Array(most)
      bytes = new Int32Array(most)
    }
    const list = geometry.index
    all.set(mesh, { geometry, from, count, boxes, list, stamp: list?.version, places: geometry.attributes.position })
  }

  const pictureOf = (camera: THREE.Camera) => {
    const now = known.get(camera) ?? sidesOf(camera, spare.pop())
    known.set(camera, now)
    return now
  }

  const shadesFor = (sun: THREE.Camera, world: THREE.Matrix4) => {
    const e = sun.matrixWorld.elements
    const long = LONG / Math.hypot(e[8], e[9], e[10])
    shades.length = pictures.length
    pictures.forEach((picture, i) => {
      const [seen, far] = (shades[i] ??= [new Float32Array(20), new Float32Array(5)])
      for (let k = 0; k < 5; k++) {
        const along = picture[k * 4] * e[8] + picture[k * 4 + 1] * e[9] + picture[k * 4 + 2] * e[10]
        far[k] = Math.max(0, -along * long)
      }
      seenFrom(picture, world, seen)
    })
    return shades
  }

  const isAsMeasured = (it: Measured, geometry: THREE.BufferGeometry) =>
    it.geometry === geometry &&
    it.list === geometry.index &&
    it.stamp === geometry.index?.version &&
    it.places === geometry.attributes.position

  gl.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
    const it = on ? all.get(object) : undefined
    const wires = 'wireframe' in material && material.wireframe === true
    if (!it || group || wires || !object.frustumCulled || !isAsMeasured(it, geometry))
      return draw(camera, scene, geometry, material, object, group)
    const seen = seenFrom(pictureOf(camera), object.matrixWorld, sides)
    const shade = scene ? null : shadesFor(camera, object.matrixWorld)
    const found = stretches(it.boxes, seen, it.from, it.count, starts, counts, shade)
    if (!found) return
    const info = gl.info.render
    const was = info.triangles
    runs = found
    try {
      draw(camera, scene, geometry, material, object, group)
    } finally {
      runs = 0
    }
    if (info.triangles === was) return
    let sent = 0
    for (let i = 0; i < found; i++) sent += counts[i]
    const copies = Math.round(((info.triangles - was) * 3) / it.count)
    info.triangles += ((sent - it.count) / 3) * copies
  }

  const sort = (object: THREE.Object3D) => {
    if (!isMesh(object) || object instanceof THREE.SkinnedMesh || object.morphTargetInfluences) return
    const geometry: unknown = object.geometry
    if (!isGeometry(geometry) || !geometry.attributes.position || moves(geometry)) return
    if (isInstancedMesh(object)) {
      if ((object.frustumCulled || object.userData.strewn) && !object.castShadow) strewn.push(new Strewn(object))
      return
    }
    const plain = !Array.isArray(object.material) && !(geometry instanceof THREE.InstancedBufferGeometry)
    if (object.frustumCulled && plain && cornersOf(geometry) >= LEAST) wait.push(object)
  }

  const after = () => {
    on = false
    for (const some of strewn) if (some.many >= 0) some.after()
  }

  return {
    take(group) {
      all.clear()
      wait.length = strewn.length = 0
      group?.traverse(sort)
    },
    before(cameras) {
      if (on) after()
      for (let n = 0; n < BUSY;) {
        const mesh = wait.pop()
        if (!mesh) break
        n += cornersOf(mesh.geometry) / 3
        measure(mesh)
      }
      spare.push(...known.values())
      known.clear()
      pictures = cameras.map(pictureOf)
      on = true
      for (const some of strewn) {
        if (some.mesh.visible) some.before(pictures)
        else some.many = -1
      }
    },
    after,
  }
}
