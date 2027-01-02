import type * as THREE from 'three'
import { Vector3 } from 'three'
import { listOf, shorter } from './fewer.ts'
import type { Drawer } from './patches.ts'

interface Span {
  from: number
  many: number
}
interface Lists {
  whole: THREE.BufferAttribute
  stamp: number
  all: THREE.BufferAttribute
  near: Span
  fight: Span
  mirror: Span
}
interface Limit {
  off: number
  normal: number
}
export interface Lesser {
  picture(camera: THREE.PerspectiveCamera | null, high?: number): void
  mirror(draw: () => void): void
}

const LIMITS = {
  face: { off: 0.0004, normal: 0.1 },
  fight: { off: 0.001, normal: 0.2 },
  mirror: { off: 0.01, normal: 0.3 },
}
const DOT = 0.002
const TINY = 0.015
const NONE: Span = { from: 0, many: 0 }
const known = new WeakMap<THREE.BufferGeometry, Lists>()

export type Use = 'face' | 'firm' | 'strands' | 'small'

export function areaOf({ attributes, index }: THREE.BufferGeometry): number {
  const a = new Vector3()
  const b = new Vector3()
  const c = new Vector3()
  const { position } = attributes
  const at = (i: number) => (index ? index.getX(i) : i)
  let area = 0
  for (let i = 0, n = index?.count ?? position.count; i < n; i += 3) {
    a.fromBufferAttribute(position, at(i))
    b.fromBufferAttribute(position, at(i + 1)).sub(a)
    c.fromBufferAttribute(position, at(i + 2)).sub(a)
    area += b.cross(c).length() / 2
  }
  return area
}

export function lessen(geometry: THREE.BufferGeometry, use: Use): void {
  const whole = geometry.index
  if (!whole) return
  const thinned = use === 'face' || use === 'firm'
  const less = ({ off, normal }: Limit, long: ArrayLike<number>) =>
    thinned ? shorter(geometry, { enough: 0, off, allowed: { normal, uv: 0.02 }, bend: true, sewn: true }, long) : null
  const few = less(use === 'face' ? LIMITS.face : LIMITS.fight, whole.array)
  const far = less(LIMITS.mirror, few ?? whole.array)
  const all = new Uint32Array(whole.count + (few?.length ?? 0) + (far?.length ?? 0))
  const near = { from: 0, many: whole.count }
  all.set(whole.array)
  if (few) all.set(few, whole.count)
  const fight = few ? { from: whole.count, many: few.length } : near
  if (far) all.set(far, all.length - far.length)
  const mirror =
    use === 'small' || areaOf(geometry) < TINY
      ? NONE
      : far
        ? { from: all.length - far.length, many: far.length }
        : fight
  known.set(geometry, { whole, stamp: whole.version, all: listOf(geometry, all), near, fight, mirror })
}

export function dotAt(camera: THREE.PerspectiveCamera, high: number, world: THREE.Matrix4): number {
  const { elements: e } = world
  const { elements: c } = camera.matrixWorld
  const away = Math.hypot(e[12] - c[12], e[13] - c[13], e[14] - c[14])
  return (away * 2) / (camera.projectionMatrix.elements[5] * high)
}

export function lesser(gl: Drawer): Lesser {
  const draw = gl.renderBufferDirect?.bind(gl)
  let eye: THREE.PerspectiveCamera | null = null
  let dots = 1
  let mirrored = false
  if (draw)
    gl.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
      const lists = known.get(geometry)
      if (mirrored && scene && lists?.mirror === NONE) return
      const { start, count } = geometry.drawRange
      if (
        !lists ||
        !eye ||
        group ||
        start ||
        count < Infinity ||
        geometry.index !== lists.whole ||
        lists.whole.version !== lists.stamp
      )
        return draw(camera, scene, geometry, material, object, group)
      const { from, many } =
        mirrored && scene ? lists.mirror : dotAt(eye, dots, object.matrixWorld) < DOT ? lists.near : lists.fight
      geometry.index = lists.all
      geometry.setDrawRange(from, many)
      try {
        draw(camera, scene, geometry, material, object, group)
      } finally {
        geometry.index = lists.whole
        geometry.setDrawRange(start, count)
      }
    }
  return {
    picture(camera, high = 1) {
      eye = camera
      dots = high
    },
    mirror(work) {
      mirrored = true
      try {
        work()
      } finally {
        mirrored = false
      }
    },
  }
}
