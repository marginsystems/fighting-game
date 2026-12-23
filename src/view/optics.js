// The camera's film: a target with 4x anti-aliasing, checked and not just asked for, and the picture that the wet floor mirrors.
// Both work the way the owner's kit does it (threejs-skills, src/optics.js): the floor is hidden, everything under it is cut away.
import * as THREE from 'three'

export const NO_MIRROR = 3      // meshes on this layer are left out of the mirror picture

export class Optics {
  constructor(gl, { samples = 4 } = {}) {
    this.gl = gl; const c = gl.getContext(), can = (n) => [c.RGBA16F, c.DEPTH_COMPONENT24].every((f) => Array.from(c.getInternalformatParameter(c.RENDERBUFFER, f, c.SAMPLES) || []).includes(n))
    this.samples = samples && can(samples) ? samples : 0; this.scale = samples && !this.samples ? 2 : 1      // no 4x on this card: draw twice as large instead
    const o = { type: THREE.HalfFloatType, samples: this.samples, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }
    this.main = new THREE.WebGLRenderTarget(4, 4, { ...o, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) }); this.mirror = new THREE.WebGLRenderTarget(4, 4, o); this.mirror.resolveDepthBuffer = false
    this.eye = new THREE.PerspectiveCamera(); this.dir = new THREE.Vector3(); this.floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), .002); this.none = []
  }
  size(w, h) { this.main.setSize(w * this.scale, h * this.scale); this.mirror.setSize(w * this.scale, h * this.scale) }
  // ground: the mesh that shows the mirror picture. Without one, no mirror is drawn
  draw(scene, cam, ground) {
    const gl = this.gl; cam.layers.enable(NO_MIRROR)
    if (ground) {
      const e = this.eye, seen = ground.visible, clips = gl.clippingPlanes, auto = gl.shadowMap.autoUpdate; e.copy(cam, false); e.layers.set(0); cam.getWorldPosition(e.position); e.position.y *= -1
      cam.getWorldDirection(this.dir); this.dir.y *= -1; e.up.setFromMatrixColumn(cam.matrixWorld, 1); e.up.x *= -1; e.up.z *= -1; e.lookAt(this.dir.add(e.position))
      ground.visible = false; gl.clippingPlanes = [this.floor]; gl.setRenderTarget(this.mirror); gl.clear(); gl.render(scene, e); ground.visible = seen; gl.clippingPlanes = clips; gl.shadowMap.autoUpdate = false      // one set of shadows serves both pictures
      gl.setRenderTarget(this.main); gl.clear(); gl.render(scene, cam); gl.shadowMap.autoUpdate = auto
    } else { gl.setRenderTarget(this.main); gl.clear(); gl.render(scene, cam) }
  }
  dispose() { this.main.depthTexture.dispose(); this.main.dispose(); this.mirror.dispose() }
}
