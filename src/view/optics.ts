import type { PerspectiveCamera, Plane, Scene, Vector3, Vector4, WebGLRenderer, WebGLRenderTarget } from 'three'
import * as THREE from 'three'
import { patches, type Drawer, type Patches } from './patches.ts'
import { unseen, witness } from './unseen.ts'
import { HeldMirror } from './slip.ts'
import { MIRROR_ONLY, NO_MIRROR } from './layers.ts'
import { lesser, type Lesser } from './lesser.ts'

interface Formats {
  RGBA16F: number
  DEPTH_COMPONENT24: number
  RENDERBUFFER: number
  SAMPLES: number
  getInternalformatParameter(target: number, format: number, kind: number): unknown
}
export interface OpticalRenderer extends Drawer, Pick<WebGLRenderer, 'clear' | 'setRenderTarget' | 'render'> {
  shadowMap: Pick<WebGLRenderer['shadowMap'], 'autoUpdate'>
  getContext(): ReturnType<NonNullable<Drawer['getContext']>> & (Formats | { getInternalformatParameter?: never })
}
export class Optics {
  declare gl: OpticalRenderer
  declare patches: Patches | null
  declare held: HeldMirror | null
  declare lesser: Lesser | null
  declare samples: number
  declare light: boolean
  declare scale: number
  slow = false
  mirrored = true
  declare main: WebGLRenderTarget
  declare mirror: WebGLRenderTarget
  declare eye: PerspectiveCamera
  declare dir: Vector3
  declare floor: Plane
  declare cut: Plane
  declare edge: Vector4
  declare far: Vector4
  constructor(gl: OpticalRenderer, { samples = 4, light = false }: { samples?: number; light?: boolean } = {}) {
    this.gl = gl
    witness(gl)
    const c = gl.getContext(),
      can = (n: number) =>
        !!c.getInternalformatParameter &&
        [c.RGBA16F, c.DEPTH_COMPONENT24].every((format) => {
          const samples: unknown = c.getInternalformatParameter(c.RENDERBUFFER, format, c.SAMPLES)
          return (samples instanceof Int32Array || Array.isArray(samples)) && samples.includes(n)
        })
    this.samples = samples && can(samples) ? samples : 0
    this.light = light
    this.scale = samples && !this.samples && !light ? 2 : 1
    const o = {
      type: THREE.HalfFloatType,
      samples: this.samples,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: false,
    }
    this.main = new THREE.WebGLRenderTarget(4, 4, {
      ...o,
      depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType),
    })
    this.mirror = new THREE.WebGLRenderTarget(4, 4, o)
    this.mirror.resolveDepthBuffer = false
    this.patches = light ? patches(gl) : null
    this.held = light ? new HeldMirror() : null
    this.lesser = light ? lesser(gl) : null
    this.eye = new THREE.PerspectiveCamera()
    this.dir = new THREE.Vector3()
    this.floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.002)
    this.cut = new THREE.Plane()
    this.edge = new THREE.Vector4()
    this.far = new THREE.Vector4()
  }
  size(w: number, h: number, slow = false): void {
    this.slow = slow
    this.main.setSize(w * this.scale, h * this.scale)
    this.resizeMirror()
    this.held?.forget()
  }
  setMirror(active: boolean): void {
    if (this.mirrored === active) return
    this.mirrored = active
    this.resizeMirror()
    this.held?.forget()
  }
  resizeMirror(): void {
    if (!this.mirrored) {
      this.mirror.setSize(4, 4)
      return
    }
    const k = this.light || this.slow ? 2 : 1
    this.mirror.setSize(Math.ceil(this.main.width / k), Math.ceil(this.main.height / k))
  }
  draw(scene: Scene, cam: PerspectiveCamera, ground: { visible: boolean } | null, steady = false): void {
    const gl = this.gl
    cam.layers.enable(NO_MIRROR)
    this.lesser?.picture(cam, this.main.height)
    try {
      if (ground && steady && this.held?.again(cam, ground)) this.plain(scene, cam, [this.eye, cam])
      else if (ground) {
        const e = this.eye,
          seen = ground.visible,
          auto = gl.shadowMap.autoUpdate
        e.copy(cam, false)
        e.layers.set(0)
        e.layers.enable(MIRROR_ONLY)
        cam.getWorldPosition(e.position)
        e.position.y *= -1
        cam.getWorldDirection(this.dir)
        this.dir.y *= -1
        e.up.setFromMatrixColumn(cam.matrixWorld, 1)
        e.up.x *= -1
        e.up.z *= -1
        e.lookAt(this.dir.add(e.position))
        this.lean(e)
        this.held?.forget()
        this.patches?.before([e, cam])
        ground.visible = false
        try {
          gl.setRenderTarget(this.mirror)
          gl.clear()
          const mirrored = () => unseen(scene, e, () => gl.render(scene, e))
          if (this.lesser) this.lesser.mirror(mirrored)
          else mirrored()
        } finally {
          ground.visible = seen
        }
        const moves = scene.matrixWorldAutoUpdate
        gl.shadowMap.autoUpdate = false
        scene.matrixWorldAutoUpdate = false
        try {
          gl.setRenderTarget(this.main)
          gl.clear()
          gl.render(scene, cam)
        } finally {
          gl.shadowMap.autoUpdate = auto
          scene.matrixWorldAutoUpdate = moves
        }
        if (steady) this.held?.drawn(cam, ground)
      } else {
        this.held?.forget()
        this.plain(scene, cam, [cam])
      }
    } finally {
      this.patches?.after()
      this.lesser?.picture(null)
    }
  }
  plain(scene: Scene, cam: PerspectiveCamera, eyes: PerspectiveCamera[]): void {
    cam.updateMatrixWorld()
    this.patches?.before(eyes)
    this.gl.setRenderTarget(this.main)
    this.gl.clear()
    this.gl.render(scene, cam)
  }
  lean(e: PerspectiveCamera): void {
    e.updateMatrixWorld()
    const { cut, edge, far } = this,
      m = e.projectionMatrix,
      k = m.elements
    cut.copy(this.floor).applyMatrix4(e.matrixWorldInverse)
    edge.set(cut.normal.x, cut.normal.y, cut.normal.z, cut.constant)
    far.set((Math.sign(edge.x) + k[8]) / k[0], (Math.sign(edge.y) + k[9]) / k[5], -1, (1 + k[10]) / k[14])
    edge.multiplyScalar(2 / edge.dot(far))
    k[2] = edge.x
    k[6] = edge.y
    k[10] = edge.z + 1
    k[14] = edge.w
    e.projectionMatrixInverse.copy(m).invert()
  }
  dispose(): void {
    this.main.depthTexture?.dispose()
    this.main.dispose()
    this.mirror.dispose()
  }
}
