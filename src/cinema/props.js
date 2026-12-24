// Things the scenes bring along: her blades, his chain, the thin glowing line of a cut. Made once, shown when needed.
import * as THREE from 'three'
import { add, sub, rot, len, qmul, qz, mix3, clamp, lerp } from '../math.js'

const steel = () => new THREE.MeshStandardMaterial({ color: 0xb9bec4, metalness: 1, roughness: .28 }), dark = () => new THREE.MeshStandardMaterial({ color: 0x15140f, metalness: .2, roughness: .75 })

// a throwing blade: two ground edges that meet in a ridge, a ring at the end. It lies along +x of the hand, out of the thumb side of the fist
export function blade(long = .235, wide = .034) {
  const g = new THREE.BufferGeometry(), p = [], t = .0036, w = wide / 2, s = [[0, w * .62], [.03, w], [long * .55, w * .92], [long * .84, w * .60], [long, 0]]
  const q = (a, b, c) => p.push(...a, ...b, ...c); for (let i = 0; i < s.length - 1; i++) for (const e of [1, -1]) for (const f of [1, -1]) { const [x0, y0] = s[i], [x1, y1] = s[i + 1], A = [x0, 0, t * f], B = [x1, 0, i === s.length - 2 ? 0 : t * f], C = [x1, y1 * e, 0], D = [x0, y0 * e, 0]; if (e * f > 0) { q(A, B, C); q(A, C, D) } else { q(A, C, B); q(A, D, C) } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals()
  const o = new THREE.Group(), m = new THREE.Mesh(g, steel()), grip = new THREE.Mesh(new THREE.CapsuleGeometry(.0095, .092, 4, 10).rotateZ(Math.PI / 2).translate(-.052, 0, 0), dark()), ring = new THREE.Mesh(new THREE.TorusGeometry(.013, .0034, 8, 18).translate(-.118, 0, 0), m.material)
  for (const x of [m, grip, ring]) { x.castShadow = true; o.add(x) } o.visible = false; return o
}
// put a thing into a fist. It becomes part of the body, so mirroring takes care of itself
export function inHand(body, side, thing, { along = .045, turn = 0, back = false } = {}) {
  const h = body.h; if (thing.parent !== h.body.group) h.body.group.add(thing); const i = body.ix.get('hand' + side), size = len(body.rig.bones[body.ix.get('middle1' + side)].at), q = qmul(body.rig.q[i], qz((back ? Math.PI : 0) + turn))
  thing.position.set(...add(body.rig.p[i], rot(body.rig.q[i], [0, -size * .92, (side === 'R' ? -1 : 1) * .018]))); const a = rot(q, [along, 0, 0]); thing.position.x += a[0]; thing.position.y += a[1]; thing.position.z += a[2]; thing.quaternion.set(...q); thing.visible = true
}

// a chain of real links: a rope that swings, falls on the floor and pulls tight between two hands. Lives in the world
export class Chain {
  constructor(scene, { links = 64, size = .046, wire = .0072 } = {}) {
    this.n = links; this.size = size; const a = size * .30, b = size * .52, pts = []; for (let i = 0; i < 24; i++) { const u = i / 24 * Math.PI * 2; pts.push(new THREE.Vector3(Math.sign(Math.cos(u)) * (Math.abs(Math.cos(u)) ** .7) * a, Math.sin(u) * b + Math.sign(Math.sin(u)) * size * .16, 0)) }
    this.mesh = new THREE.InstancedMesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 28, wire, 7, true), new THREE.MeshStandardMaterial({ color: 0x8b8984, metalness: 1, roughness: .38 }), links); this.mesh.castShadow = true; this.mesh.frustumCulled = false; this.mesh.visible = false; scene.add(this.mesh)
    this.p = Array.from({ length: links + 1 }, () => [0, 0, 0]); this.o = this.p.map((x) => x.slice()); this.long = size * .92; this.M = new THREE.Matrix4(); this.on = false
  }
  // lay it out straight from a to b, at rest
  lay(a, b) { for (let i = 0; i <= this.n; i++) { this.p[i] = mix3(a, b, i / this.n); this.o[i] = this.p[i].slice() } this.on = true; this.mesh.visible = true }
  hide() { this.on = false; this.mesh.visible = false }
  /* the links lie along a curve: fn(s) gives the place s metres from the hand, long: how much of the chain is out. What came before stays known, so that
     letting go (update without pins) carries the swing on */
  along(fn, long) { const seg = this.long, k = Math.max(1, Math.min(this.n, Math.floor(long / seg))); this.on = true; this.mesh.visible = true; for (let i = 0; i <= this.n; i++) { this.o[i] = this.p[i]; this.p[i] = fn(Math.min(i, k) * seg) } this.draw(k) }
  /* one step. pins: [[link 0..1, place], ...] in the world. long: length of the whole chain that is out, in metres */
  update(dt, pins, { long, floor = .02, damp = .985, stiff = 14 } = {}) {
    if (!this.on) return; const n = this.n, seg = (long ?? this.long * n) / n, fix = new Map(pins.map(([k, p]) => [Math.round(k * n), p])), steps = Math.max(1, Math.ceil(dt / .009)), h = dt / steps
    for (let s = 0; s < steps && dt > 0; s++) {
      const last = [...fix].map(([i]) => [i, this.p[i].slice()])
      for (let i = 0; i <= n; i++) { const p = this.p[i], o = this.o[i]; if (fix.has(i)) continue; const v = [(p[0] - o[0]) * damp, (p[1] - o[1]) * damp - 9.8 * h * h, (p[2] - o[2]) * damp]; this.o[i] = p.slice(); for (let c = 0; c < 3; c++) p[c] += clamp(v[c], -.35, .35) }
      for (const [i, from] of last) this.p[i] = mix3(from, fix.get(i), (s + 1) / steps)
      for (let k = 0; k < stiff; k++) for (let i = 0; i < n; i++) { const a = this.p[i], b = this.p[i + 1], d = sub(b, a), l = len(d) || 1e-6, e = (l - seg) / l, wa = fix.has(i) ? 0 : 1, wb = fix.has(i + 1) ? 0 : 1, w = wa + wb; if (!w || e < 0 && l > seg * .55) continue; for (let c = 0; c < 3; c++) { a[c] += d[c] * e * wa / w; b[c] -= d[c] * e * wb / w } }
      for (const p of this.p) if (p[1] < floor) { p[1] = floor }
    }
    if (!(dt > 0)) for (const [i, p] of fix) this.p[i] = p.slice()
    this.draw()
  }
  draw(count = this.n) {
    this.mesh.count = count; const M = this.M, X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), ref = new THREE.Vector3(.2, .3, 1).normalize()
    for (let i = 0; i < count; i++) { const a = this.p[i], b = this.p[i + 1]; Y.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const l = Y.length() || 1; Y.divideScalar(l); Z.copy(ref).addScaledVector(Y, -ref.dot(Y)); if (Z.lengthSq() < 1e-4) Z.set(1, 0, 0).addScaledVector(Y, -Y.x); Z.normalize(); ref.copy(Z); X.crossVectors(Y, Z); if (i % 2) { const t = X.clone(); X.copy(Z); Z.copy(t).negate() } M.makeBasis(X, Y, Z); M.setPosition((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); this.mesh.setMatrixAt(i, M) }
    this.mesh.instanceMatrix.needsUpdate = true
  }
}

// the line of a cut: hair-thin and dark, its wet edge catches a little light. It lives in the body, so it moves with every breath
export class Seam {
  constructor({ rx = .19, rz = .25, y = .12, slope = .10, from = -80, to = 80, wide = .0055, seg = 40, colour = 0x3a0604 } = {}) {
    this.def = { rx, rz, y, slope, from, to, wide, seg }; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((seg + 1) * 2 * 3), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((seg + 1) * 2 * 2), 2)); const ix = []; for (let i = 0; i < seg; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(ix)
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color(colour) }, uK: { value: 0 }, uGo: { value: 0 }, uOpen: { value: 0 } }, vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec2 v; uniform vec3 uC; uniform float uK, uGo, uOpen;
      void main() { float w = mix(.16, .62, uOpen) * (.8 + .2 * sin(v.x * 61.) * sin(v.x * 23.)), d = abs(v.y - .5) * 2., tip = smoothstep(0., .1, v.x) * smoothstep(0., .1, uGo - v.x) * smoothstep(0., .1, 1. - v.x);
        float cut = 1. - smoothstep(w * tip * .7, w * tip + .06, d), wet = smoothstep(w * tip * .5, w * tip, d) * cut; gl_FragColor = vec4(uC + vec3(.55, .30, .26) * wet, cut * min(1., uK) * step(.01, tip)); }` })
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.visible = false; this.shape()
  }
  shape(o = {}) { const d = Object.assign(this.def, o), P = this.mesh.geometry.attributes.position, U = this.mesh.geometry.attributes.uv; for (let i = 0; i <= d.seg; i++) { const u = i / d.seg, a = lerp(d.from, d.to, u) * Math.PI / 180, x = Math.cos(a) * d.rx, z = Math.sin(a) * d.rz, y = d.y + d.slope * Math.sin(a), w = d.wide * 5; P.setXYZ(i * 2, x, y + w, z); P.setXYZ(i * 2 + 1, x, y - w, z); U.setXY(i * 2, u, 1); U.setXY(i * 2 + 1, u, 0) } P.needsUpdate = U.needsUpdate = true }
  // k: how clear, go: how much of it is drawn (0..1), open: how far it gapes
  on(body, bone, k, go = 1.1, open = 0) { const g = body.h.body.group; if (this.mesh.parent !== g) g.add(this.mesh); const i = body.ix.get(bone); this.mesh.position.set(...body.rig.p[i]); this.mesh.quaternion.set(...body.rig.q[i]); this.mat.uniforms.uK.value = k; this.mat.uniforms.uGo.value = go; this.mat.uniforms.uOpen.value = open; this.mesh.visible = k > .002 }
  off() { this.mesh.visible = false; this.mesh.removeFromParent() }
}
