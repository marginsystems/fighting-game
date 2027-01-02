import * as THREE from 'three'
import { listOf, shorter } from './fewer.ts'
import type { Drawer } from './patches.ts'

interface Lists {
  whole: THREE.BufferAttribute
  stamp: number
  fight: THREE.BufferAttribute
  mirror: THREE.BufferAttribute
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
const NONE = new THREE.BufferAttribute(new Uint16Array(0), 1)
const known = new WeakMap<THREE.BufferGeometry, Lists>()

export type Use = 'face' | 'firm' | 'strands' | 'small'

export function lessen(geometry: THREE.BufferGeometry, use: Use): void {
  const whole = geometry.index
  if (!whole) return
  const thinned = use === 'face' || use === 'firm'
  const less = ({ off, normal }: Limit, long: ArrayLike<number>) =>
    thinned ? shorter(geometry, { enough: 0, off, allowed: { normal, uv: 0.02 }, bend: true, sewn: true }, long) : null
  const near = less(use === 'face' ? LIMITS.face : LIMITS.fight, whole.array)
  const fight = near ? listOf(geometry, near) : whole
  const far = less(LIMITS.mirror, fight.array)
  const mirror = far ? listOf(geometry, far) : use === 'small' ? NONE : fight
  known.set(geometry, { whole, stamp: whole.version, fight, mirror })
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
      if (!lists || !eye || geometry.index !== lists.whole || lists.whole.version !== lists.stamp)
        return draw(camera, scene, geometry, material, object, group)
      const list =
        mirrored && scene ? lists.mirror : dotAt(eye, dots, object.matrixWorld) < DOT ? lists.whole : lists.fight
      if (!list.count) return
      geometry.index = list
      try {
        draw(camera, scene, geometry, material, object, group)
      } finally {
        geometry.index = lists.whole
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
