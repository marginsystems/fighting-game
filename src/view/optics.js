// The camera's film: a target with 4x anti-aliasing, checked and not just asked for, and the picture that the wet floor mirrors.
// Both work the way the owner's kit does it (threejs-skills, src/optics.js): the floor is hidden, everything under it is cut away.
import * as THREE from 'three'
import { unseen, witness } from './unseen.js'

export const NO_MIRROR = 3      // meshes on this layer are left out of the mirror picture

export class Optics {
  // light: for phones. The mirror picture is half as wide and high, and nothing is ever drawn larger than the screen
  constructor(gl, { samples = 4, light = false } = {}) {
    this.gl = gl; witness(gl); const c = gl.getContext(), can = (n) => [c.RGBA16F, c.DEPTH_COMPONENT24].every((f) => Array.from(c.getInternalformatParameter(c.RENDERBUFFER, f, c.SAMPLES) || []).includes(n))
    this.samples = samples && can(samples) ? samples : light && can(4) ? 4 : 0; this.light = light; this.scale = samples && !this.samples && !light ? 2 : 1      // no 4x on this card: draw twice as large instead
    const o = { type: THREE.HalfFloatType, samples: this.samples, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }
    this.main = new THREE.WebGLRenderTarget(4, 4, { ...o, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) }); this.mirror = new THREE.WebGLRenderTarget(4, 4, o); this.mirror.resolveDepthBuffer = false
    this.eye = new THREE.PerspectiveCamera(); this.dir = new THREE.Vector3(); this.floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), .002); this.cut = new THREE.Plane(); this.edge = new THREE.Vector4(); this.far = new THREE.Vector4()
  }
  // slow: this machine cannot hold the full picture and draws a smaller one already. Half a mirror is then what the wavy floor misses least
  size(w, h, slow = false) { this.main.setSize(w * this.scale, h * this.scale); const k = this.light || slow ? 2 : 1; this.mirror.setSize(Math.ceil(this.main.width / k), Math.ceil(this.main.height / k)) }
  // ground: the mesh that shows the mirror picture. Without one, no mirror is drawn
  draw(scene, cam, ground) {
    const gl = this.gl; cam.layers.enable(NO_MIRROR)
    if (ground) {
      const e = this.eye, seen = ground.visible, auto = gl.shadowMap.autoUpdate; e.copy(cam, false); e.layers.set(0); cam.getWorldPosition(e.position); e.position.y *= -1
      cam.getWorldDirection(this.dir); this.dir.y *= -1; e.up.setFromMatrixColumn(cam.matrixWorld, 1); e.up.x *= -1; e.up.z *= -1; e.lookAt(this.dir.add(e.position)); this.lean(e)
      ground.visible = false; gl.setRenderTarget(this.mirror); gl.clear(); unseen(scene, e, () => gl.render(scene, e)); ground.visible = seen; gl.shadowMap.autoUpdate = false      // one set of shadows serves both pictures
      const moves = scene.matrixWorldAutoUpdate; scene.matrixWorldAutoUpdate = false; gl.setRenderTarget(this.main); gl.clear(); gl.render(scene, cam); gl.shadowMap.autoUpdate = auto; scene.matrixWorldAutoUpdate = moves      // nothing has moved since the mirror
    } else { gl.setRenderTarget(this.main); gl.clear(); gl.render(scene, cam) }
  }
  // The near end of the camera lies in the floor, so nothing from below it gets into the mirror (Lengyel, "Oblique View Frustum Depth Projection and Clipping").
  // A clipping plane would do the same, but then three.js needs a second program for every surface there is
  lean(e) {
    e.updateMatrixWorld(); const { cut, edge, far } = this, m = e.projectionMatrix, k = m.elements; cut.copy(this.floor).applyMatrix4(e.matrixWorldInverse); edge.set(cut.normal.x, cut.normal.y, cut.normal.z, cut.constant)
    far.set((Math.sign(edge.x) + k[8]) / k[0], (Math.sign(edge.y) + k[9]) / k[5], -1, (1 + k[10]) / k[14]); edge.multiplyScalar(2 / edge.dot(far)); k[2] = edge.x; k[6] = edge.y; k[10] = edge.z + 1; k[14] = edge.w; e.projectionMatrixInverse.copy(m).invert()
  }
  dispose() { this.main.depthTexture.dispose(); this.main.dispose(); this.mirror.dispose() }
}
