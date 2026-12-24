// Looks at the lamps of the stage, picks the key light and draws one crisp shadow picture for all fighters from it, fitted tightly around them.
import * as THREE from 'three'
import { MOVE, bind } from './glsl.js'

const CAST = {
  vertex: `#include <common>\n#include <morphtarget_pars_vertex>\nvarying vec2 vMap;\nvarying vec3 vRest;\n#define CASTER\n${MOVE}\n//VTOP\nvoid main() { vec3 objectNormal = normal, transformed = position;\n#include <morphtarget_vertex>\nmove(transformed, objectNormal); vMap = uv; vRest = position;\n//VERTEX\n gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.); }`,
  far: `varying vec2 vMap; varying vec3 vRest; varying vec4 vFlesh; uniform sampler2D tMap; uniform float uCut;\n#define CASTER\n//TOP\nvoid main() { if (vFlesh.w > .5 || (uCut > .5 && texture2D(tMap, vMap).a < .5)) discard;\n//CUT\ngl_FragColor = vec4(gl_FragCoord.z, 0., 0., 1.); }`,
  packed: `#include <packing>\nvarying vec2 vMap; varying vec3 vRest; varying vec4 vFlesh; uniform sampler2D tMap; uniform float uCut;\n#define CASTER\n//TOP\nvoid main() { if (vFlesh.w > .5 || (uCut > .5 && texture2D(tMap, vMap).a < .5)) discard;\n//CUT\ngl_FragColor = packDepthToRGBA(gl_FragCoord.z); }`,
}
export const caster = (u, kind, packed, chapters = []) => new THREE.ShaderMaterial({ uniforms: { ...u, uCut: { value: kind === 'hair' ? 1 : 0 } }, vertexShader: bind(CAST.vertex, chapters, kind), fragmentShader: bind(packed ? CAST.packed : CAST.far, chapters, kind), side: kind === 'skin' || kind === 'metal' ? THREE.FrontSide : THREE.DoubleSide })

const root = (o) => { while (o.parent) o = o.parent; return o }
const all = new WeakMap(), v = new THREE.Vector3(), m4 = new THREE.Matrix4(), bright = (l) => l.intensity * (l.color.r * .2126 + l.color.g * .7152 + l.color.b * .0722)
export class Lamps {
  static of(renderer, quality) { const of = all.get(renderer) || {}, k = quality === 'low' ? 'low' : 'high'; all.set(renderer, of); return (of[k] ||= new Lamps(renderer, quality)) }
  constructor(renderer, quality) {
    this.r = renderer; this.bodies = new Set(); this.hooked = new WeakSet(); this.due = false; this.low = quality === 'low'; this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = true; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 10); this.size = this.low ? 1024 : 2048; this.age = 999; this.key = null; this.points = []
    this.u = { uKeyDir: { value: -1 }, uKeySpot: { value: -1 }, uSkip: { value: [0, 0, 0, 0] }, tOwn: { value: null }, tOwnFar: { value: null }, uOwn: { value: new THREE.Matrix4() }, uOwnK: { value: new THREE.Vector4(1 / this.size, 6, .045, 0) } }
  }
  make() {
    const d = new THREE.DepthTexture(this.size, this.size, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter
    this.map = new THREE.WebGLRenderTarget(this.size, this.size, { type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: d }); this.u.tOwn.value = d; this.u.tOwnFar.value = this.map.texture
  }
  add(body) { if (!this.map && !this.low) this.make(); this.bodies.add(body); this.scene.add(body.shade) }
  remove(body) { this.bodies.delete(body); this.scene.remove(body.shade); if (!this.bodies.size && this.map) { this.map.dispose(); this.map.depthTexture.dispose(); this.map = null; this.u.uOwnK.value.w = 0 } }
  // every body reports when it has a new pose. The shadow is drawn once, right before the next picture of the scene: three.js calls onBeforeRender before it starts on its own work
  ready(body) {
    this.due = true; const scene = root(body.group); if (!scene.isScene || this.hooked.has(scene)) return
    const before = scene.onBeforeRender; this.hooked.add(scene); scene.onBeforeRender = (...a) => { before.apply(scene, a); if (this.due) { this.due = false; this.draw(scene) } }
  }

  look(scene) {
    const dir = [], spot = []; this.points = []; scene.traverseVisible((o) => { if (o.isDirectionalLight) dir.push(o); else if (o.isSpotLight) spot.push(o); else if (o.isPointLight && o.userData.fx) this.points.push(o) })
    const order = (a, b) => (b.castShadow ? 2 : 0) + (b.map ? 1 : 0) - (a.castShadow ? 2 : 0) - (a.map ? 1 : 0); dir.sort(order); spot.sort(order)
    let best = null, top = 0
    dir.forEach((l, i) => { const k = bright(l) * (l.castShadow ? 3 : 1); if (k > top) { top = k; best = { l, dir: i, spot: -1 } } })
    spot.forEach((l, i) => { const d = l.getWorldPosition(v).distanceTo(new THREE.Vector3(0, 1, 0)), k = bright(l) / Math.max(1, d ** l.decay) * (l.castShadow ? 3 : 1); if (k > top) { top = k; best = { l, dir: -1, spot: i } } })
    this.key = best; this.u.uKeyDir.value = best ? best.dir : -1; this.u.uKeySpot.value = best ? best.spot : -1; this.scenes = scene
  }
  draw(scene) {
    if (++this.age > 40 || this.scenes !== scene) { this.look(scene); this.age = 0 } if (this.low) { this.u.uOwnK.value.w = 0; return }
    const key = this.key, K = this.u.uOwnK.value; if (!key) { K.w = 0; return }
    const l = key.l, from = l.getWorldPosition(new THREE.Vector3()), to = l.target.getWorldPosition(new THREE.Vector3()), box = new THREE.Box3(), cam = this.cam
    // a box around every body that is near the others
    const spots = []; for (const b of this.bodies) { const here = b.group.visible && root(b.group) === scene; b.shade.visible = here; if (!here) continue; b.shade.matrixAutoUpdate = false; b.group.updateMatrixWorld(true); b.shade.matrix.copy(b.group.matrixWorld); for (const p of b.marks()) spots.push(p) }
    if (!spots.length) { K.w = 0; return }
    const mid = new THREE.Vector3(); for (const p of spots) mid.add(v.set(...p)); mid.divideScalar(spots.length)
    const way = key.dir >= 0 ? to.sub(from).normalize() : mid.clone().sub(from).normalize()
    cam.position.copy(mid).addScaledVector(way, -6); cam.up.set(0, 1, 0); if (Math.abs(way.y) > .98) cam.up.set(1, 0, 0); cam.lookAt(mid); cam.updateMatrixWorld(); m4.copy(cam.matrixWorld).invert()
    for (const p of spots) box.expandByPoint(v.set(...p).applyMatrix4(m4)); const pad = .20, w = Math.max(box.max.x - box.min.x, box.max.y - box.min.y) + pad * 2, cell = w / this.size
    const cx = Math.round((box.max.x + box.min.x) / 2 / cell) * cell, cy = Math.round((box.max.y + box.min.y) / 2 / cell) * cell
    cam.left = cx - w / 2; cam.right = cx + w / 2; cam.bottom = cy - w / 2; cam.top = cy + w / 2; cam.near = -box.max.z - .6; cam.far = -box.min.z + .6; cam.updateProjectionMatrix()
    this.u.uOwn.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(m4)
    K.set(1 / this.size, cam.far - cam.near, .05 / w, 1)
    const sc = l.shadow?.camera; this.u.uSkip.value[0] = key.dir >= 0 && l.castShadow && sc ? .55 / (sc.far - sc.near) : 0
    if (key.spot >= 0 && l.castShadow && sc) { const d = Math.max(1, from.distanceTo(mid)); this.u.uSkip.value[1] = .55 * sc.far * sc.near / ((sc.far - sc.near) * d * d) } else this.u.uSkip.value[1] = 0
    const r = this.r, old = r.getRenderTarget(), auto = r.autoClear, sh = r.shadowMap.autoUpdate, cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(), xr = r.xr.enabled
    r.shadowMap.autoUpdate = false; r.xr.enabled = false; r.autoClear = true; r.setClearColor(0xffffff, 1); r.setRenderTarget(this.map); r.render(this.scene, cam); r.setRenderTarget(old); r.setClearColor(cc, ca); r.autoClear = auto; r.shadowMap.autoUpdate = sh; r.xr.enabled = xr
  }
}
