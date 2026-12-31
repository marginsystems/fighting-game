// Steel that flies: Sable's throwing blades and the links of Mako's chain. Real little shapes, lit by the lamps of the stage. The last links of the chain are red-hot from the fire they lay in, the blades only along their edge.
import * as THREE from 'three'
import { HEAD, SHARED, HEAT, NOISE, LIT } from './glsl.js'

const LINKS = 46, GHOSTS = 14, PLACES = 180, SPENT = 9, FLAT = Math.PI / 2          // ghosts: places of one blade while the shutter is open, so many that they melt into one smear. spent: blades that have been knocked away
const VERT = HEAD + SHARED + /* glsl */`
in vec4 iFade; out vec3 vN, vPos, vAt, vFade;
void main() {
#ifdef FAR
  if (iFade.x < .5 || iFade.z > .5) { gl_Position = GONE; return; }          // only the blade itself, not its smear
#endif
  vec4 p = modelMatrix * instanceMatrix * vec4(position, 1.); vN = mat3(modelMatrix * instanceMatrix) * normal; vPos = p.xyz; vAt = position; vFade = iFade.xyz; gl_Position = projectionMatrix * viewMatrix * p;
}`
const FRAG = HEAD + SHARED.split('\n')[1] + HEAT + NOISE + LIT + /* glsl */`
uniform float uRust; in vec3 vN, vPos, vAt, vFade; out vec4 o;
void main() {
#ifdef FAR
  o = vec4(1.); return;
#endif
  vec3 n = normalize(vN), eye = normalize(cameraPosition - vPos); if (dot(n, eye) < 0.) n = -n;
  float worn = fbm(vAt.xy * 60. + vAt.z * 31.), dirt = smoothstep(.35, .75, worn) * uRust; vec3 r = reflect(-eye, n), base = mix(vec3(.50, .52, .55), vec3(.14, .075, .045), dirt), room = mix(uGround, uSky, r.y * .5 + .5) * .5 + uLampCol[1] * .30 * pow(max(dot(r, uLampDir[1]), 0.), 3.) + uLampCol[2] * .4 * pow(max(dot(r, uLampDir[2]), 0.), 4.) + uLampCol[0] * .10 * pow(max(dot(r, uLampDir[0]), 0.), 3.);
  vec3 near = lit(vPos, n, 0.) * .06, c = base * (room + near / (1. + 2.5 * max(near.x, max(near.y, near.z)))), gleam = shine(vPos, n, eye, mix(130., 26., dirt)) * base * mix(.60, .22, dirt); gleam /= 1. + .7 * max(gleam.x, max(gleam.y, gleam.z)); float heat = vFade.y, a = vFade.x;
#ifdef BLADE
  float thick = min(abs(vAt.z) / .0032, 1.), smear = vFade.z; gleam *= 1. - .85 * smear; a *= 1. - .5 * smear * step(vAt.x, -.050); heat *= smoothstep(-.035, .045, vAt.x) * mix(mix(1.5, .30, thick * (2. - thick)), .95, smear); a *= mix(1., smoothstep(0., .8, thick), smear);          // thin steel is hottest: the edge and the tip. Ridge, neck and ring stay dark. A place in the smear is soft towards its edge, or one would count them
#endif
  // near: right beside the flash of a blow steel stays steel, or a blade looks like a leaf of gilded paper
  float h = heat * (.72 + .5 * worn); c = (c + gleam) * (1. - .6 * min(heat, 1.)) + glow(h) * h * (1.2 + 7. * h * h * h); o = vec4(c * a, a);          // hot links glow, dark scale lies on them
}`
const mat = (shared, rust, more) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...shared, uRust: { value: rust } }, side: THREE.DoubleSide, ...more })

function blade() {                 // a leaf of steel with a ridge, a neck and a ring: 17 cm, tip along +x
  const out = [[.100, 0], [.062, .0135], [.016, .0165], [-.020, .0060], [-.052, .0055]], v = [], n = out.length - 1, h = .0032, tri = (a, b, c) => v.push(...a, ...b, ...c)
  for (const s of [1, -1]) for (const z of [1, -1]) for (let i = 0; i < n; i++) { const a = out[i], b = out[i + 1], A = [a[0], a[1] * s, 0], B = [b[0], b[1] * s, 0], C = [a[0], 0, h * z * (i ? 1 : 0)], D = [b[0], 0, h * z]; tri(A, B, D); tri(A, D, C) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals()
  const ring = new THREE.TorusGeometry(.0125, .0032, 6, 16).translate(-.0645, 0, 0).toNonIndexed(), join = (k) => new THREE.Float32BufferAttribute([...g.attributes[k].array, ...ring.attributes[k].array], 3), out2 = new THREE.BufferGeometry(); out2.setAttribute('position', join('position')); out2.setAttribute('normal', join('normal')); g.dispose(); ring.dispose(); return out2
}
export class Oval extends THREE.Curve { getPoint(t, p = new THREE.Vector3()) { const a = t * Math.PI * 2, s = .017; return p.set(Math.cos(a) * .0155 + Math.sign(Math.cos(a)) * Math.min(1, Math.abs(Math.cos(a)) * 4) * s * .6, Math.sin(a) * .0165, 0) } }

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), V = new THREE.Vector3(0, .3, 1)

export class Steel {
  constructor(shared) {
    const make = (g, n, m, name) => { const i = new THREE.InstancedMesh(g, m, n); i.frustumCulled = false; i.name = name; i.visible = false; i.instanceMatrix.setUsage(THREE.DynamicDrawUsage); const f = new THREE.InstancedBufferAttribute(new Float32Array(n * 4).map((_, i) => (i % 4 ? 0 : 1)), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('iFade', f); i.fade = f; return i }
    this.blades = make(blade(), PLACES, mat(shared, .15, { transparent: true, premultipliedAlpha: true, depthWrite: false, defines: { BLADE: 1 } }), 'fx blades'); this.blades.renderOrder = 8
    this.chain = make(new THREE.TubeGeometry(new Oval(), 18, .0052, 6, true), LINKS, mat(shared, 1.1), 'fx chain'); this.chain.castShadow = true; this.meshes = [this.blades, this.chain]; this.n = this.thrown = this.next = 0
    this.spent = Array.from({ length: SPENT }, () => ({ left: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, angle: 0, turn: 0, tilt: 0, roll: 0, size: 1, heat: 0 }))
    this.line = new Float32Array(LINKS * 3 + 3); this.old = new Float32Array(LINKS * 3 + 3); this.out = 0; this.time = 0; this.fresh = true          // fresh: just thrown, so there is no place yet where a link was before
  }
  begin() { this.n = this.thrown = 0 }
  // one blade. w: the way it flew, turn: how far it turned while the shutter was open. heat: 0..1, how much its edge glows. The oldest place first, so the sharp blade lies on top
  fly(x, y, z, wx, wy, wz, angle, turn, tilt, size = 1.5, heat = 0, whole = 1) {
    const n = Math.min(GHOSTS, 1 + Math.ceil((Math.abs(turn) * .11 + Math.hypot(wx, wy, wz) / size) * 140)), soft = 1 - Math.pow(.02, 1 / n); if (this.n + n > PLACES) return
    for (let g = n - 1; g >= 0; g--) {
      const f = g / n; Q.setFromAxisAngle(Z.set(0, 0, 1), angle - turn * f); Q.premultiply(q1.setFromAxisAngle(X.set(1, 0, 0), tilt)); M.compose(P.set(x - wx * f, y - wy * f, z - wz * f), Q, S.setScalar(size)); this.blades.setMatrixAt(this.n, M); this.blades.fade.setXYZ(this.n, (g ? soft * (1 - f * f) : .92) * whole, heat, g ? 1 : 0); this.n++
    }
  }
  // a blade that has struck is knocked away
  drop(x, y, z, vx, vy, vz, angle, turn, tilt, size, heat) { const q = this.spent[this.next]; this.next = (this.next + 1) % SPENT; q.left = 3.2; q.x = x; q.y = y; q.z = z; q.vx = vx; q.vy = vy; q.vz = vz; q.angle = angle; q.turn = turn; q.tilt = tilt; q.roll = turn * .22; q.size = size; q.heat = heat }
  // It turns over in the air, jumps on the floor and comes to lie flat. shut: how long the shutter is open, ring(x, y, z, hard): it has touched the floor
  loose(dt, shut, ring) {
    this.n = this.thrown
    for (const q of this.spent) {
      if (q.left <= 0) continue; const slow = Math.exp(-dt * 1.7); q.left -= dt; q.vx *= slow; q.vz *= slow; q.vy -= 13 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.angle += q.turn * dt; q.tilt += q.roll * dt; q.heat *= Math.exp(-dt * .8); q.size += (1.6 - q.size) * (1 - Math.exp(-dt * 5))
      const low = .008 * q.size, flat = FLAT + Math.PI * Math.round((q.tilt - FLAT) / Math.PI)
      if (q.y < low) {
        q.y = low
        if (q.vy < -1.1) { ring(q.x, low, q.z, -q.vy); q.vy *= -.34; q.vx *= .55; q.vz *= .55; q.turn *= -.7; q.roll = (flat - q.tilt) * 13 / (2 * q.vy) }          // so that it lies flat when it comes down again
        else { const k = Math.exp(-dt * 8); q.vy = q.roll = 0; q.vx *= k; q.vz *= k; q.turn *= k; q.tilt = flat + (q.tilt - flat) * k * k }
      }
      this.fly(q.x, q.y, q.z, q.vx * shut, q.vy * shut, q.vz * shut, q.angle, q.turn * shut, q.tilt, q.size, q.heat, Math.max(0, Math.min(1, q.left / .4)))
    }
  }
  // the chain from the fist to its tip: thrown out as a wave that runs to the end and cracks there
  lash(on, a, b, dt) {
    if (on && this.fresh) this.out = Math.max(this.out, .45); this.out = on ? Math.min(1, this.out + dt * 24) : Math.max(0, this.out - dt * 7); this.time += dt; this.chain.visible = this.out > .02 && !!a && !!b; if (!this.chain.visible) { this.fresh = true; return }
    const L = this.line, n = LINKS, first = this.fresh; this.fresh = false; const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], t = this.time, o = this.out; this.old.set(L)
    for (let i = 0; i <= n; i++) { const u = i / n, w = Math.sin(u * 7.5 - t * 34) * .13 * u * (1.15 - u * .75) * o, s = Math.sin(u * 5.1 - t * 27 + 1.3) * .11 * u, sag = -.16 * Math.sin(Math.PI * u) * (1.2 - o); L[i * 3] = a[0] + dx * u * o; L[i * 3 + 1] = Math.max(.03, a[1] + dy * u * o + w + sag); L[i * 3 + 2] = a[2] + dz * u * o + s }
    if (first) this.old.set(L)
    for (let i = 0; i < n; i++) { X.set(L[i * 3 + 3] - L[i * 3], L[i * 3 + 4] - L[i * 3 + 1], L[i * 3 + 5] - L[i * 3 + 2]); const l = X.length() || 1; X.divideScalar(l); Z.crossVectors(X, V).normalize(); Y.crossVectors(Z, X); if (i % 2) { P.copy(Y); Y.copy(Z); Z.copy(P).negate() } M.makeBasis(X, Y, Z); M.scale(S.set(Math.max(.75, l / .040), 1.75, 1.75)); M.setPosition((L[i * 3] + L[i * 3 + 3]) / 2, (L[i * 3 + 1] + L[i * 3 + 4]) / 2, (L[i * 3 + 2] + L[i * 3 + 5]) / 2); this.chain.setMatrixAt(i, M); this.chain.fade.setY(i, Math.max(0, i / n - .42) / .58 * (.62 + .36 * o)) }
    this.chain.instanceMatrix.needsUpdate = true; this.chain.fade.needsUpdate = true
  }
  // it has struck: it is out to its end
  strike() { if (!this.fresh || this.out > 0) this.out = 1; else this.out = .97 }
  flush() { this.blades.visible = this.n > 0; if (this.n) { this.blades.count = this.n; this.blades.instanceMatrix.needsUpdate = true; this.blades.fade.needsUpdate = true } }
  clear() { this.n = this.thrown = 0; for (const q of this.spent) q.left = 0; this.out = 0; this.fresh = true; this.blades.visible = this.chain.visible = false }
  dispose() { for (const m of this.meshes) { m.geometry.dispose(); m.material.dispose(); m.dispose(); m.removeFromParent() } }
}
const q1 = new THREE.Quaternion()
