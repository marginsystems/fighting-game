import type { Span } from '../sim/types.ts'
import type { Vec3 } from '../math.ts'
import type { InstancedMesh, Matrix4, MeshStandardMaterial, Scene } from 'three'
import * as THREE from 'three'
import { clamp } from '../math.ts'

const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 3.7) * 43758.5453
  return x - Math.floor(x)
}

type Box = [x: Span, y: Span, z: Span, count: number]
interface Drop {
  x: number
  y: number
  z: number
  r: number
  vx: number
  vy: number
  vz: number
  w: number
}

export class Drops {
  declare p: Drop[]
  declare mat: MeshStandardMaterial
  declare red: THREE.IUniform<number>
  declare near: THREE.IUniform<number>
  declare mesh: InstancedMesh
  declare n: number
  declare M: Matrix4
  declare on: boolean
  declare falling: boolean
  declare top: number
  constructor(count = 640) {
    const m = (this.mat = new THREE.MeshStandardMaterial({
      color: 0xdfe6ea,
      roughness: 0.05,
      metalness: 0,
      transparent: true,
      depthWrite: true,
    }))
    this.red = { value: 0 }
    this.near = { value: 0 }
    m.onBeforeCompile = (s) => {
      s.uniforms.uRed = this.red
      s.uniforms.uNear = this.near
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uRed, uNear;')
        .replace(
          '#include <opaque_fragment>',
          `vec3 nv = normalize(normal), vv = normalize(vViewPosition); float face = clamp(dot(nv, vv), 0., 1.), rim = pow(1. - face, 2.4), key = smoothstep(.945, .985, dot(nv, normalize(vec3(-.36, .62, .70)))), low = smoothstep(.30, .98, dot(nv, normalize(vec3(.22, -.80, .42)))) * (1. - rim), back = smoothstep(.55, 1., rim) * smoothstep(-.2, .8, nv.y);
      vec3 water = vec3(1.55, 1.48, 1.36) * key + vec3(.62, .56, .48) * low + vec3(.30, .32, .33) * back + vec3(.012); outgoingLight = mix(water, vec3(.50, .016, .010) * (.25 + low + back) + vec3(1.2, .8, .7) * key, uRed); diffuseColor.a = clamp(.07 + key + low * .72 + rim * .52 + uRed * .7, 0., .96) * smoothstep(mix(.28, 1.1, uNear), mix(.62, 2., uNear), vViewPosition.z);\n#include <opaque_fragment>`,
        )
    }
    m.customProgramCacheKey = () => 'drops'
    this.mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), m, count)
    this.mesh.frustumCulled = false
    this.mesh.visible = false
    this.mesh.layers.set(3)
    this.mesh.renderOrder = 40
    this.n = count
    this.p = []
    this.M = new THREE.Matrix4()
    this.on = false
  }
  start(scene: Scene, boxes: Box[]): void {
    if (this.mesh.parent !== scene) scene.add(this.mesh)
    this.mesh.visible = true
    this.on = true
    this.falling = false
    this.mat.depthWrite = true
    this.red.value = this.near.value = 0
    this.top = Math.max(...boxes.map((b) => b[1][1]))
    const of = boxes.flatMap((b) => Array.from({ length: b[3] }, () => b)).slice(0, this.n)
    this.mesh.count = of.length
    this.p = of.map((box, i: number) => ({
      x: box[0][0] + hash(i * 3.1) * (box[0][1] - box[0][0]),
      y: box[1][0] + hash(i * 7.7 + 2) * (box[1][1] - box[1][0]),
      z: box[2][0] + hash(i * 5.3 + 9) * (box[2][1] - box[2][0]),
      r: 0.0052 + 0.011 * hash(i * 11.9) ** 2.2,
      vx: 0,
      vy: 0,
      vz: 0,
      w: 0.6 + hash(i) * 0.8,
    }))
  }
  update(dt: number, freeze: number, bodies: [at: Vec3, radius: number][] = [], t = 0): void {
    if (!this.on) return
    const M = this.M,
      fall = 7.5 * (1 - freeze)
    let i = 0
    if (this.falling) this.near.value = Math.min(1, this.near.value + dt * 8)
    for (const d of this.p) {
      if (this.falling) {
        d.vy -= 9.8 * dt
        d.x += d.vx * dt
        d.y += d.vy * dt
        d.z += d.vz * dt
      } else {
        if (fall > 0.01) {
          d.y -= fall * dt
          if (d.y < 0.02) d.y += this.top
        }
        for (const [b, r] of bodies) {
          const x = d.x - b[0],
            y = d.y - b[1],
            z = d.z - b[2],
            l = Math.hypot(x, y, z)
          if (l < r && l > 1e-4) {
            const k = (r - l) / l
            d.x += x * k
            d.y += y * k
            d.z += z * k
            if (dt > 0) {
              d.vx += (x / l) * 0.5
              d.vy += (y / l) * 0.3
              d.vz += (z / l) * 0.5
            }
          }
        }
        const h = Math.exp(-dt * 2.6)
        d.vx *= h
        d.vy *= h
        d.vz *= h
        d.x += clamp(d.vx, -0.5, 0.5) * dt
        d.y += clamp(d.vy, -0.3, 0.3) * dt
        d.z += clamp(d.vz, -0.5, 0.5) * dt
      }
      const v = this.falling ? -d.vy : fall,
        s = 1 + v * 1.6 * Math.min(1, 0.004 / d.r),
        b = this.falling || fall > 1 ? 0 : Math.sin(t * 2.2 * d.w + d.x * 40) * 0.06
      if (this.falling && d.y < 0.02) M.makeScale(0, 0, 0)
      else {
        const w = d.r * (1 - b) * (1 - 0.55 * Math.min(1, v / 3))
        M.makeScale(w, Math.min(0.05, d.r * s * (1 + b)), w)
      }
      M.setPosition(d.x, d.y, d.z)
      this.mesh.setMatrixAt(i++, M)
    }
    this.mesh.instanceMatrix.needsUpdate = true
  }
  drop(): void {
    this.falling = true
    this.mat.depthWrite = false
    for (const d of this.p) d.vy = Math.min(d.vy, -0.2)
  }
  off(): void {
    this.on = false
    this.mesh.visible = false
    this.mesh.removeFromParent()
  }
}
