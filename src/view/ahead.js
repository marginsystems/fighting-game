// Shaders ahead of time. three.js builds a program when something is drawn with it for the first time, one after the other, and everything waits: half a minute on a first visit.
// dry(draw) goes through a picture with all its passes and draws nothing: every program it will need starts to build, all at the same time on all cores.
// ready() waits for them without holding the page. After that the picture is drawn for real.
import * as THREE from 'three'

function isDirect3D(gl) { try { const c = gl.getContext(), e = c.getExtension('WEBGL_debug_renderer_info'); return /Direct3D/.test(c.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : c.RENDERER)) } catch { return false } }

export class Ahead {
  constructor(gl) {
    this.gl = gl; this.d3d = isDirect3D(gl); this.whole = new WeakMap(); this.box = new THREE.Scene(); this.box.matrixWorldAutoUpdate = false; this.seen = new WeakMap(); this.on = false
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); this.dot = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: 'void main() { gl_Position = vec4(2.); }', fragmentShader: 'void main() { discard; }', depthTest: false, depthWrite: false, colorWrite: false })); this.dot.frustumCulled = false
  }
  // Whole numbers that a shader reads as decimals (the joints of a skin, small texture places) make Direct3D build the vertex shader once more, inside the first picture that shows them: .1 to .2 s each time.
  // The same numbers as decimals need no second one. three.js itself decides the same way which columns it hands over like that
  decimals(g) {
    for (const k in g.attributes) {
      const a = g.attributes[k]; if (a.isInterleavedBufferAttribute || a.normalized || a.gpuType === THREE.IntType || !(a.array instanceof Uint8Array || a.array instanceof Uint16Array || a.array instanceof Int8Array || a.array instanceof Int16Array)) continue
      let b = this.whole.get(a); if (!b) { const array = Float32Array.from(a.array); b = a.isInstancedBufferAttribute ? new THREE.InstancedBufferAttribute(array, a.itemSize, false, a.meshPerAttribute) : new THREE.BufferAttribute(array, a.itemSize); b.name = a.name; this.whole.set(a, b) } g.attributes[k] = b
    }
  }
  // draw may be async. Whatever it draws until it is done is only prepared
  async dry(draw) {
    if (this.on) return draw(); const { gl, dot, box, seen } = this, real = gl.renderBufferDirect, render = gl.render; let now = null, state = ''
    gl.render = function (scene, cam) { const was = now; now = scene; state = ''; try { return render.call(gl, scene, cam) } finally { now = was; state = '' } }
    gl.renderBufferDirect = (cam, scene, geometry, material, object, group) => {
      if (this.d3d) this.decimals(geometry)
      // the planes that cut a material are only taken over by three.js when something is drawn: a dot outside of the picture
      const cuts = `${scene ? 1 : 0} ${gl.clippingPlanes.length} ${material.clippingPlanes?.length || 0} ${material.clipShadows}`
      if (cuts !== state) { state = cuts; const m = dot.material; m.clippingPlanes = material.clippingPlanes; m.clipShadows = material.clipShadows; real.call(gl, cam, scene, dot.geometry, m, dot, null) }
      const target = scene || now, kind = `${cuts} ${material.version} ${material.side} ${object.isSkinnedMesh} ${object.isInstancedMesh} ${!!object.instanceColor} ${geometry.morphAttributes.position?.length || 0} ${geometry.attributes.color?.itemSize || 0} ${!!target.environment} ${gl.getRenderTarget()?.samples || 0}`
      let done = seen.get(material); if (!done) seen.set(material, done = new Set()); if (done.has(kind)) return; done.add(kind)
      const own = object.material, kids = object.children; object.material = material; object.children = []; box.children = [object]; try { gl.compile(box, cam, target) } finally { object.material = own; object.children = kids; box.children = [] } void group
    }
    this.on = true; try { return await draw() } finally { this.on = false; gl.renderBufferDirect = real; gl.render = render }
  }
  // said(share): how much is built. only: these programs and no others. One that is thrown away meanwhile is not waited for
  async ready(said, only = null, every = 16) {
    const mine = () => (only || this.gl.info.programs).filter((p) => this.gl.info.programs.includes(p)), left = () => mine().reduce((n, p) => n + (p.isReady() ? 0 : 1), 0), all = left(); for (let n = all; n; n = left()) { said?.(1 - n / all); await new Promise((go) => setTimeout(go, every)) }
    // the first time a program is used the page asks the driver for everything about it, about 12 ms on Windows. Asked now, also for those that only a scene or a rare blow needs
    let n = 0; for (const p of mine()) { if (this.gl.info.programs.includes(p)) { p.getUniforms(); p.getAttributes() } if (++n % 6 === 0) await new Promise((go) => setTimeout(go)) }
  }
}
