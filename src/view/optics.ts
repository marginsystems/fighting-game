// @ts-nocheck
import * as THREE from 'three'
import { patches } from './patches.ts'
import { unseen, witness } from './unseen.ts'

export const NO_MIRROR = 3

export class Optics {
  constructor(gl, { samples = 4, light = false } = {}) {
    this.gl = gl
    witness(gl)
    const c = gl.getContext(),
      can = (n) =>
        [c.RGBA16F, c.DEPTH_COMPONENT24].every((f) =>
          Array.from(c.getInternalformatParameter(c.RENDERBUFFER, f, c.SAMPLES) || []).includes(n),
        )
    this.samples = samples && can(samples) ? samples : light && can(4) ? 4 : 0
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
    this.eye = new THREE.PerspectiveCamera()
    this.dir = new THREE.Vector3()
    this.floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.002)
    this.cut = new THREE.Plane()
    this.edge = new THREE.Vector4()
    this.far = new THREE.Vector4()
  }
  size(w, h, slow = false) {
    this.main.setSize(w * this.scale, h * this.scale)
    const k = this.light || slow ? 2 : 1
    this.mirror.setSize(Math.ceil(this.main.width / k), Math.ceil(this.main.height / k))
  }
  draw(scene, cam, ground) {
    const gl = this.gl
    cam.layers.enable(NO_MIRROR)
    if (ground) {
      const e = this.eye,
        seen = ground.visible,
        auto = gl.shadowMap.autoUpdate
      e.copy(cam, false)
      e.layers.set(0)
      cam.getWorldPosition(e.position)
      e.position.y *= -1
      cam.getWorldDirection(this.dir)
      this.dir.y *= -1
      e.up.setFromMatrixColumn(cam.matrixWorld, 1)
      e.up.x *= -1
      e.up.z *= -1
      e.lookAt(this.dir.add(e.position))
      this.lean(e)
      this.patches?.before([e, cam])
      ground.visible = false
      gl.setRenderTarget(this.mirror)
      gl.clear()
      unseen(scene, e, () => gl.render(scene, e))
      ground.visible = seen
      gl.shadowMap.autoUpdate = false
      const moves = scene.matrixWorldAutoUpdate
      scene.matrixWorldAutoUpdate = false
      gl.setRenderTarget(this.main)
      gl.clear()
      gl.render(scene, cam)
      gl.shadowMap.autoUpdate = auto
      scene.matrixWorldAutoUpdate = moves
    } else {
      cam.updateMatrixWorld()
      this.patches?.before([cam])
      gl.setRenderTarget(this.main)
      gl.clear()
      gl.render(scene, cam)
    }
    this.patches?.after()
  }
  lean(e) {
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
  dispose() {
    this.main.depthTexture.dispose()
    this.main.dispose()
    this.mirror.dispose()
  }
}
