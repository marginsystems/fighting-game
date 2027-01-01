import type { FxMesh, FxInstances, Projection } from './uniforms.ts'
import type { BufferGeometry, InstancedBufferGeometry, InstancedInterleavedBuffer, ShaderMaterial } from 'three'
import * as THREE from 'three'

export const FLOOR_BLEND = {
  blending: THREE.CustomBlending,
  blendSrc: THREE.DstColorFactor,
  blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.ZeroFactor,
  blendDstAlpha: THREE.OneFactor,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  polygonOffsetUnits: -4,
} satisfies THREE.ShaderMaterialParameters

export function releaseMeshes(meshes: readonly (FxMesh | FxInstances)[]): void {
  for (const m of meshes) {
    m.geometry.dispose()
    m.material.dispose()
    if (m instanceof THREE.InstancedMesh) m.dispose()
    m.removeFromParent()
  }
}

export function strip(parts: number): BufferGeometry {
  const at: number[] = [],
    index: number[] = []
  for (let i = 0; i <= parts; i++) {
    at.push(i / parts, -1, i / parts, 1)
    if (i < parts) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('at', new THREE.Float32BufferAttribute(at, 2))
  g.setIndex(index)
  return g
}
export function quad(): BufferGeometry {
  const g = new THREE.BufferGeometry()
  g.setAttribute('at', new THREE.Float32BufferAttribute([-1, -1, 1, -1, 1, 1, -1, 1], 2))
  g.setIndex([0, 1, 2, 0, 2, 3])
  return g
}

export function grid(n: number): BufferGeometry {
  const at: number[] = [],
    index: number[] = [],
    w = n + 1
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++) {
      at.push((i / n) * 2 - 1, (j / n) * 2 - 1)
      if (i < n && j < n) {
        const k = j * w + i
        index.push(k, k + 1, k + w + 1, k, k + w + 1, k + w)
      }
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('at', new THREE.Float32BufferAttribute(at, 2))
  g.setIndex(index)
  return g
}

export const layer = (o: THREE.ShaderMaterialParameters): ShaderMaterial =>
  new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    transparent: true,
    depthWrite: false,
    premultipliedAlpha: true,
    side: THREE.DoubleSide,
    ...o,
  })

export function firm(mesh: FxMesh | FxInstances): FxMesh | FxInstances {
  const { vertexShader, fragmentShader, uniforms } = mesh.material,
    m = layer({
      vertexShader,
      fragmentShader,
      uniforms,
      defines: { ...mesh.material.defines, FAR: 1 },
      colorWrite: false,
      depthWrite: true,
      blending: THREE.NoBlending,
    }),
    d =
      mesh instanceof THREE.InstancedMesh
        ? new THREE.InstancedMesh(mesh.geometry, m, 0)
        : new THREE.Mesh(mesh.geometry, m)
  if (mesh instanceof THREE.InstancedMesh && d instanceof THREE.InstancedMesh) d.instanceMatrix = mesh.instanceMatrix
  d.frustumCulled = false
  d.matrixAutoUpdate = false
  d.renderOrder = 70
  d.layers.set(3)
  d.name = mesh.name + ' depth'
  d.visible = false
  return d
}

interface PoolOptions {
  count: number
  rows: number
  base: BufferGeometry
  material: ShaderMaterial
  order?: number
  name?: string
}
export class Pool {
  declare until: number
  declare lo: number
  declare hi: number
  declare count: number
  declare mesh: FxMesh
  declare at: number
  declare top: number
  declare stride: number
  declare data: Float32Array
  declare from: number
  declare range: { start: number; count: number }
  declare buffer: InstancedInterleavedBuffer
  declare geometry: InstancedBufferGeometry
  constructor({ count, rows, base, material, order = 0, name = '' }: PoolOptions) {
    this.count = count
    this.stride = rows * 4
    this.data = new Float32Array(count * this.stride)
    this.at = 0
    this.from = 0
    this.until = -1
    this.lo = count
    this.hi = -1
    this.range = { start: 0, count: 0 }
    this.top = 0
    this.buffer = new THREE.InstancedInterleavedBuffer(this.data, this.stride, 1).setUsage(THREE.DynamicDrawUsage)
    const g = (this.geometry = new THREE.InstancedBufferGeometry())
    g.setIndex(base.index)
    for (const [n, a] of Object.entries(base.attributes)) g.setAttribute(n, a)
    for (let r = 0; r < rows; r++)
      g.setAttribute('i' + 'ABCDEFG'[r], new THREE.InterleavedBufferAttribute(this.buffer, 4, r * 4))
    g.instanceCount = count
    this.mesh = new THREE.Mesh(g, material)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = order
    this.mesh.name = name
    this.mesh.visible = false
    this.mesh.matrixAutoUpdate = false
  }
  particle(
    i: number,
    x: number,
    y: number,
    z: number,
    t: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
  ): void {
    const d = this.data
    d[i] = x
    d[i + 1] = y
    d[i + 2] = z
    d[i + 3] = t
    d[i + 4] = vx
    d[i + 5] = vy
    d[i + 6] = vz
    d[i + 7] = life
  }
  glow(
    i: number,
    x: number,
    y: number,
    z: number,
    t: number,
    dx: number,
    dy: number,
    dz: number,
    life: number,
    s0: number,
    s1: number,
    power: number,
    kind: number,
  ): void {
    this.particle(i, x, y, z, t, dx, dy, dz, life)
    this.data[i + 8] = s0
    this.data[i + 9] = s1
    this.data[i + 10] = power
    this.data[i + 11] = kind
  }
  take(ends: number): number {
    const i = this.at
    this.at = i + 1 < this.count ? i + 1 : this.from
    this.mark(i)
    if (ends > this.until) this.until = ends
    return i * this.stride
  }
  swing(q: Projection, from: number, tail = 0, to = this.at, first = this.from, end = this.count): void {
    const d = this.data
    for (let j = from; j !== to; j = j + 1 < end ? j + 1 : first) {
      const i = j * this.stride,
        a = d[i] - q.x,
        b = d[i + 2] - q.z
      d[i] = q.x + a * q.ux + b * q.vx
      d[i + 2] = q.z + a * q.uz + b * q.vz
      for (let k = i + 4; k; k = tail && k === i + 4 ? i + tail : 0) {
        const u = d[k],
          v = d[k + 2]
        d[k] = u * q.ux + v * q.vx
        d[k + 2] = u * q.uz + v * q.vz
      }
    }
  }
  mark(i: number): void {
    if (i >= this.top) this.top = i + 1
    if (i < this.lo) this.lo = i
    if (i > this.hi) this.hi = i
  }
  flush(now: number, more = false): void {
    const live = (this.mesh.visible = now <= this.until || more)
    if (!live) {
      this.at = this.from
      this.top = 0
    }
    this.geometry.instanceCount = this.top
    if (this.hi < 0) return
    let a = this.lo * this.stride,
      b = (this.hi + 1) * this.stride
    const open = this.buffer.updateRanges,
      q = open[0]
    if (q) {
      a = Math.min(a, q.start)
      b = Math.max(b, q.start + q.count)
    }
    this.range.start = a
    this.range.count = b - a
    open.length = 0
    open.push(this.range)
    this.buffer.needsUpdate = true
    this.lo = this.count
    this.hi = -1
  }
  clear(): void {
    this.data.fill(0)
    this.at = this.from
    this.until = -1
    this.top = 0
    this.lo = 0
    this.hi = this.count - 1
    this.mesh.visible = false
  }
  dispose(): void {
    this.geometry.dispose()
    this.mesh.material.dispose()
    this.mesh.removeFromParent()
  }
}
