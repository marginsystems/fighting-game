// Shaders ahead of time. three.js builds a program when something is drawn with it for the first time, one after the other, and everything waits: half a minute on a first visit.
// dry(draw) goes through a picture with all its passes and draws nothing: every program it will need starts to build, all at the same time on all cores.
// ready() waits for them without holding the page. After that the picture is drawn for real.
import * as THREE from 'three'
import { known, pause } from '../fighter/actor/steps.js'

function isDirect3D(gl) { try { const c = gl.getContext(), e = c.getExtension('WEBGL_debug_renderer_info'); return /Direct3D/.test(c.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : c.RENDERER)) } catch { return false } }

// Chrome builds the shaders of a page on a few threads, and on the same ones what it needs itself to draw the page. While a new pair keeps all of them busy and the page shows something it has not shown before,
// such as a notice, the whole page stands still until the last shader is done: 15 s on a machine with four cores. So while somebody plays one thread stays free, and the programs wait here for their turn.
// room: how many may be built at the same time. One that is needed at once is built at once. rush: what is asked for now goes before all the others that wait, in its own order.
const DONE = 0x91b1          // COMPLETION_STATUS_KHR
export class Turns {
  constructor(c, later = (f, ms) => setTimeout(f, ms)) {
    Object.assign(this, { room: Infinity, wait: [], busy: [], rush: 0, later, due: false, link: c.linkProgram.bind(c), ask: c.getProgramParameter.bind(c) }); const drop = c.deleteProgram.bind(c), use = c.useProgram.bind(c)
    c.linkProgram = (p) => { if (this.room === Infinity) return this.link(p); if (this.rush) this.wait.splice(this.rush++ - 1, 0, p); else this.wait.push(p); this.next() }
    c.getProgramParameter = (p, what) => { if (this.wait.length && this.wait.includes(p)) { if (what === DONE) return false; this.now(p) } return this.ask(p, what) }
    c.useProgram = (p) => { if (this.wait.length && this.wait.includes(p)) this.now(p); use(p) }
    c.deleteProgram = (p) => { this.wait = this.wait.filter((q) => q !== p); this.busy = this.busy.filter((q) => q !== p); drop(p) }
  }
  // the card was away: nothing of what waited or was being built is there any more
  forget() { this.wait = []; this.busy = [] }
  now(p) { this.wait = this.wait.filter((q) => q !== p); this.busy.push(p); this.link(p) }
  next() {
    this.busy = this.busy.filter((p) => !this.ask(p, DONE)); while (this.wait.length && this.busy.length < this.room) this.now(this.wait[0])
    if (this.wait.length && !this.due) { this.due = true; this.later(() => { this.due = false; this.next() }, 16) }
  }
}

export class Ahead {
  constructor(gl) {
    this.gl = gl; this.d3d = isDirect3D(gl); this.whole = new WeakMap(); this.box = new THREE.Scene(); this.box.matrixWorldAutoUpdate = false; this.seen = new WeakMap(); this.drawn = new WeakMap(); this.on = false
    const c = gl.getContext?.(); this.turns = this.d3d && c.getExtension('KHR_parallel_shader_compile') ? new Turns(c) : null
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
  // from now on somebody plays. Chrome has one thread less than the processor, but at least three
  playing() { if (this.turns) this.turns.room = Math.max(3, (globalThis.navigator?.hardwareConcurrency || 4) - 1) - 1 }
  // three.js leaves out what lies beside the picture, and so it gets its program when the camera turns to it for the first time, like the trolley of the crane. Until back() is called nothing is left out for that
  everywhere(scene) { const all = []; scene.traverseVisible((o) => { if (o.isMesh && o.frustumCulled) { o.frustumCulled = false; all.push(o) } }); return () => { for (const o of all.splice(0)) o.frustumCulled = true } }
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
  // three.js files a program under the number of lamps, and it draws the shadows of a picture before it has counted them: in the very first one the number is 0, so whatever throws a shadow got a second program there,
  // built on the spot and never used again. Counted before, the first picture finds the programs that are there
  lamps(scene, cam) { this.box.children = []; this.gl.compile(this.box, cam, scene) }
  // Draws for real, but only with programs that are done and that nobody has drawn with yet. Gives how many there were, or false when draw() says that it is not the time yet.
  // A program that is linked is not ready to run: on a Mac the card's own code for it is made when something is drawn with it for the first time, .1 to .4 s for the skin of a fighter, one after the other on a single core.
  // While the others are still being linked that core has nothing to do. most: no more than so many in this picture. behind: how many of it were asked for and are not there yet
  some(draw, most = Infinity) {
    const { gl } = this, real = gl.renderBufferDirect; let n = 0, drew; this.behind = 0
    gl.renderBufferDirect = (cam, scene, geometry, material, object, group) => { if (n >= most) return; const p = gl.properties.get(material).currentProgram; if (!p || this.used(p, material)) return; if (!p.isReady()) { this.behind++; return } this.used(p, material, true); n++; real.call(gl, cam, scene, geometry, material, object, group) }
    try { drew = draw() } finally { gl.renderBufferDirect = real } return drew === false ? false : n
  }
  // Whether it has been drawn with. What shows through is mixed with what lies behind it, and a card needs code of its own for each way of mixing, although it is the same program: the look inside a body wears the skin once more, but clear
  used(p, m, now = false) { let ways = this.drawn.get(p); const way = m.transparent || m.blending > 1 ? [m.blending, m.blendSrc, m.blendDst, m.blendEquation, m.blendSrcAlpha, m.blendDstAlpha, m.blendEquationAlpha, m.premultipliedAlpha].join() : m.colorWrite === false ? 'none' : 'solid'; if (!now) return !!ways?.has(way); if (!ways) this.drawn.set(p, ways = new Set()); ways.add(way); return true }
  // whatever stands in the picture anyway has been drawn with
  met(scene) { scene.traverseVisible((o) => { for (const m of [o.material, o.customDepthMaterial].flat()) { const p = m && this.gl.properties.get(m).currentProgram; if (p) this.used(p, m, true) } }) }
  // what draw() asks for is built before everything that waits already
  rush(draw) { const { turns } = this; if (turns) turns.rush = 1; try { return draw() } finally { if (turns) turns.rush = 0 } }
  // Draws for real, but nothing except what wears one of these materials
  only(these, draw) { const { gl } = this, real = gl.renderBufferDirect; gl.renderBufferDirect = (cam, scene, geometry, material, object, group) => { if (these.has(material)) real.call(gl, cam, scene, geometry, material, object, group) }; try { draw() } finally { gl.renderBufferDirect = real } }
  // said(share): how much is built. only: these programs and no others. One that is thrown away meanwhile is not waited for. draw: a picture whose parts are drawn as soon as they can be
  async ready(said, only = null, every = pause(), draw = null) {
    // each question waits for the answer of the graphics process, and it answers late while it builds: so only the first one that is not done is asked again, not all of them sixty times a second
    const done = new Set(), here = (p) => this.gl.info.programs.includes(p), mine = () => (only || this.gl.info.programs).filter((p) => !done.has(p) && here(p)); let left = mine(), seen = 0; const all = left.length
    if (every > 50 && left.length) await new Promise((go) => setTimeout(go, every))          // pictures are shown: the first question comes when there may be an answer
    for (;;) {
      while (left.length && (!here(left[0]) || left[0].isReady())) done.add(left.shift())
      if (!left.length) { left = mine(); if (!left.length) break; continue }          // some may have come while we waited
      said?.(Math.max(0, 1 - left.length / all)); await new Promise((go) => setTimeout(go, every)); if (draw && done.size > seen) try { const now = done.size; if (this.some(draw) !== false) seen = now } catch (e) { draw = null; console.warn('nothing is drawn ahead:', e) }          // the wait goes on all the same
    }
    // the first time a program is used the page asks the driver for everything about it, about 12 ms on Windows. Asked now, also for those that only a scene or a rare blow needs
    await known([...done].filter((p) => this.gl.info.programs.includes(p)))
  }
}
