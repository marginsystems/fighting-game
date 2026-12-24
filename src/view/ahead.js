// Shaders ahead of time. three.js builds a program when something is drawn with it for the first time, one after the other, and everything waits: half a minute on a first visit.
// dry(draw) goes through a picture with all its passes and draws nothing: every program it will need starts to build, all at the same time on all cores.
// ready() waits for them without holding the page. After that the picture is drawn for real.
import * as THREE from 'three'

export class Ahead {
  constructor(gl) {
    this.gl = gl; this.box = new THREE.Scene(); this.box.matrixWorldAutoUpdate = false; this.seen = new WeakMap(); this.on = false
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); this.dot = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: 'void main() { gl_Position = vec4(2.); }', fragmentShader: 'void main() { discard; }', depthTest: false, depthWrite: false, colorWrite: false })); this.dot.frustumCulled = false
  }
  // draw may be async. Whatever it draws until it is done is only prepared
  async dry(draw) {
    if (this.on) return draw(); const { gl, dot, box, seen } = this, real = gl.renderBufferDirect, render = gl.render; let now = null, state = ''
    gl.render = function (scene, cam) { const was = now; now = scene; state = ''; try { return render.call(gl, scene, cam) } finally { now = was; state = '' } }
    gl.renderBufferDirect = (cam, scene, geometry, material, object, group) => {
      // the planes that cut a material are only taken over by three.js when something is drawn: a dot outside of the picture
      const cuts = `${scene ? 1 : 0} ${gl.clippingPlanes.length} ${material.clippingPlanes?.length || 0} ${material.clipShadows}`
      if (cuts !== state) { state = cuts; const m = dot.material; m.clippingPlanes = material.clippingPlanes; m.clipShadows = material.clipShadows; real.call(gl, cam, scene, dot.geometry, m, dot, null) }
      const target = scene || now, kind = `${cuts} ${material.version} ${material.side} ${object.isSkinnedMesh} ${object.isInstancedMesh} ${!!object.instanceColor} ${geometry.morphAttributes.position?.length || 0} ${geometry.attributes.color?.itemSize || 0} ${!!target.environment} ${gl.getRenderTarget()?.samples || 0}`
      let done = seen.get(material); if (!done) seen.set(material, done = new Set()); if (done.has(kind)) return; done.add(kind)
      const own = object.material, kids = object.children; object.material = material; object.children = []; box.children = [object]; try { gl.compile(box, cam, target) } finally { object.material = own; object.children = kids; box.children = [] } void group
    }
    this.on = true; try { return await draw() } finally { this.on = false; gl.renderBufferDirect = real; gl.render = render }
  }
  // said(share): how much is built
  async ready(said) { const left = () => this.gl.info.programs.reduce((n, p) => n + (p.isReady() ? 0 : 1), 0), all = left(); for (let n = all; n; n = left()) { said?.(1 - n / all); await new Promise((go) => setTimeout(go, 16)) } }
}
