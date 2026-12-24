// A body that comes apart: copies of the drawn body, each cut by planes, each falling by itself. The same copies can be a casting of steel.
// The inside of a cut is seen through the back of the far wall, painted in one colour: from outside it looks like a solid cut.
import * as THREE from 'three'

const MOST = 3, NEVER = 1e4, X = new THREE.Vector3(), Y = new THREE.Vector3(), Q = new THREE.Quaternion(), HELP = new THREE.Matrix4()
const HEAD = (kind) => /* glsl */`${kind === 'steel' ? 'varying vec3 vOwnAt; ' : ''}uniform vec3 uShow, uLine, uInside; uniform vec4 uEdge; uniform vec4 uHeat;
float cutNoise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec4 h = vec4(0., 1., 57., 58.) + dot(i, vec3(1., 57., 113.)); vec4 a = fract(sin(h) * 43758.5453), b = fract(sin(h + 113.) * 43758.5453); vec4 m = mix(a, b, f.z); vec2 n = mix(m.xz, m.yw, f.x); return mix(n.x, n.y, f.y); }
vec3 glow(float h) { return vec3(5.2, 1.55, .26) * h * h + vec3(1.2, 1.9, 1.0) * h * h * h * h; }
void main() {`
const TAIL = (kind) => /* glsl */`
  vec3 cutAt = (inverse(viewMatrix) * vec4(-vViewPosition, 1.)).xyz;
  ${kind === 'steel' ? `{ vec3 q = vOwnAt * uHeat.w; float n = cutNoise(q * 13.) * .5 + cutNoise(q * 31.) * .3 + cutNoise(q * 77.) * .2, h = uHeat.x, edge = mix(.24, .74, h), open = 1. - smoothstep(edge - .06, edge + .05, n), rough = cutNoise(q * 160.);
    gl_FragColor.rgb = gl_FragColor.rgb * mix(.45, 1.05, n) * mix(.8, 1.1, rough) + glow(clamp(h * .75 + .22, 0., .92)) * open * smoothstep(.015, .06, h) + vec3(.9, .13, .02) * h * h * h * h * (1. - open); }` : ''}
  #if NUM_CLIPPING_PLANES > 0
  { float near = 9.; for (int i = 0; i < ${MOST}; i++) near = min(near, clippingPlanes[i].w - dot(vClipPosition, clippingPlanes[i].xyz) + (1. - uShow[i]) * 9.);
    float thin = uEdge.y * mix(.5, 1.4, cutNoise(cutAt * 41.)), line = 1. - smoothstep(thin * .3, thin, near); gl_FragColor.rgb = mix(gl_FragColor.rgb, uLine * uEdge.w, line * uEdge.x);
    ${kind === 'cloth' || kind === 'hair' ? '' : 'if (!gl_FrontFacing) { float n = cutNoise(cutAt * 60.); gl_FragColor.rgb = uInside * (.55 + .9 * n) + uLine * uEdge.z * smoothstep(.5, .9, n); }'} }
  #endif
  #include <fog_fragment>`

// raw cast steel: a black skin that flakes off, bare grey metal below it, sand and pits of the mould. It ran down over the body and set there, so it is thicker than skin and hangs in ridges
const CAST = {
  '#include <map_fragment>': `vec3 oreAt = vOwnAt * uHeat.w; float oreBig = cutNoise(oreAt * 11.) * .5 + cutNoise(oreAt * 27.) * .32 + cutNoise(oreAt * 71.) * .18, crust = smoothstep(.40, .47, oreBig), sand = cutNoise(oreAt * 330.), pit = smoothstep(.70, .82, cutNoise(oreAt * 120.));
  diffuseColor.rgb = mix(vec3(.34, .325, .305), vec3(.040, .043, .050) * (.75 + .6 * cutNoise(oreAt * 45.)), crust) * (.82 + .3 * sand) * (1. - .55 * pit); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.085, .045, .028), .30 * smoothstep(.55, .75, cutNoise(oreAt * 19. + 7.)) * crust);`,
  '#include <roughnessmap_fragment>': 'float roughnessFactor = clamp(mix(.40, .80, crust) + (sand - .5) * .22 + pit * .2, .2, 1.);',
  '#include <metalnessmap_fragment>': 'float metalnessFactor = mix(1., .45, crust);',
  '#include <normal_fragment_maps>': `{ float tall = crust * .0011 + cutNoise(oreAt * 60.) * .0012 + sand * .00022 - pit * .0010 + cutNoise(oreAt * vec3(34., 7., 34.)) * .0040; vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1) * faceDirection;
  normal = normalize(abs(det) * normal - sign(det) * (dFdx(tall) * r1 + dFdy(tall) * r2)); }`,
}
const THICK = `#include <begin_vertex>
  { vec3 q = position * uHeat.w; float run = sin(q.x * 61. + sin(q.y * 7.) * 1.6) * sin(q.z * 57. + sin(q.y * 9. + 2.) * 1.4), lump = sin(q.x * 23. + 1.) * sin(q.y * 19.) * sin(q.z * 27. + 2.); transformed += normalize(objectNormal) * (.0052 + .0030 * run + .0026 * lump) / uHeat.w; }`

export class Pieces {
  // h: one of world.cast. steel: a casting instead of the real surfaces
  constructor(world, h, { count = 6, steel = false } = {}) {
    world.gl.localClippingEnabled = true; Object.assign(this, { world, h, steel, joints: [], scale: 1 }); const v = (x) => ({ value: x })
    // edge: how bright a line is, how wide (metres), how much the inside glows, how hot. heat: all over, from above, where the front is
    this.u = { uLine: v(new THREE.Color(7, 2.3, .5)), uInside: v(new THREE.Color(steel ? 0x1c1a18 : 0x4a0705)), uEdge: v(new THREE.Vector4(0, .005, 0, 1)), uHeat: v(new THREE.Vector4(0, 0, 9, 1)) }
    { const g = h.body.meshes[0].geometry; g.computeBoundingBox(); const b = g.boundingBox, l = Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z); this.scale = l > 20 ? .01 : 1 }          // some bodies are drawn in centimetres
    this.list = Array.from({ length: count }, () => this.make()); this.hide()
  }
  make() {
    const { body } = this.h, root = new THREE.Group(), planes = Array.from({ length: MOST }, () => new THREE.Plane(new THREE.Vector3(0, 1, 0), NEVER)), show = { value: new THREE.Vector3(1, 1, 1) }; root.matrixAutoUpdate = false
    for (const m of body.meshes) {
      const kind = body.parts?.find((p) => p.geometry === m.geometry)?.kind || 'skin', base = m.material, c = this.steel ? new THREE.MeshStandardMaterial({ color: 0x8f9296, metalness: 1, roughness: .34 }) : new THREE.MeshPhysicalMaterial({ transparent: base.transparent, depthWrite: base.depthWrite }), type = this.steel ? 'steel' : kind
      if (!this.steel) c.defines = { ...base.defines }; c.side = THREE.DoubleSide; c.shadowSide = THREE.FrontSide; c.forceSinglePass = true; c.clippingPlanes = planes; c.clipShadows = true; c.alphaToCoverage = false
      c.onBeforeCompile = (s, r) => { if (!this.steel) base.onBeforeCompile(s, r); Object.assign(s.uniforms, this.u, { uShow: show }); if (this.steel) { s.vertexShader = s.vertexShader.replace('void main() {', () => 'varying vec3 vOwnAt; uniform vec4 uHeat;\nvoid main() { vOwnAt = position;').replace('#include <begin_vertex>', () => THICK); for (const [a, b] of Object.entries(CAST)) s.fragmentShader = s.fragmentShader.replace(a, () => b) } s.fragmentShader = s.fragmentShader.replace('void main() {', () => HEAD(type)).replace('#include <fog_fragment>', () => TAIL(type)) }
      c.customProgramCacheKey = () => (this.steel ? 'casting' : base.customProgramCacheKey() + ' piece')
      const o = new THREE.SkinnedMesh(m.geometry, c); if (m.morphTargetInfluences) { o.morphTargetInfluences = m.morphTargetInfluences; o.morphTargetDictionary = m.morphTargetDictionary } o.bindMode = 'detached'; o.bind(body.skeleton, new THREE.Matrix4()); o.frustumCulled = false; o.castShadow = kind !== 'eyes'; o.receiveShadow = true; o.layers.set(3); o.matrixAutoUpdate = false
      if (!this.steel) o.onBeforeRender = () => { if (c.envMap !== base.envMap) { c.envMap = base.envMap; c.envMapIntensity = base.envMapIntensity; c.needsUpdate = true } }
      root.add(o)
    }
    root.traverse((o) => o.layers.set(3)); this.world.scene.add(root); return { root, planes, show: show.value, M: new THREE.Matrix4(), at: new THREE.Vector3(), mid: new THREE.Vector3(), q: new THREE.Quaternion(), v: new THREE.Vector3(), w: new THREE.Vector3(), points: [], own: [], used: false, rest: 0 }
  }
  get on() { return this.list.some((x) => x.used) }
  /* where the cuts are. planes: [[place, normal], ...] in the world, parts: for every piece its cuts as [plane, side 1 | -1]
     The pieces stay where the body stands until push() */
  cut(planes, parts) {
    const { body, anim } = this.h, G = body.group; G.updateMatrixWorld(true); this.G = G.matrixWorld.clone(); this.joints = anim.P.map((p) => new THREE.Vector3(...p).applyMatrix4(this.G))
    this.base = planes.map(([p, n]) => new THREE.Plane().setFromNormalAndCoplanarPoint(X.set(...n).normalize(), Y.set(...p)))
    this.list.forEach((x, i) => {
      const own = parts[i]; x.used = !!own; x.root.visible = x.used; if (!own) return; x.own = own.map(([k, side]) => (side > 0 ? this.base[k].clone() : this.base[k].clone().negate())); x.which = own.map((o) => o[0]); x.show.set(1, 1, 1)
      const inside = this.joints.filter((p) => x.own.every((c) => c.distanceToPoint(p) > -.015)); x.points = inside.length ? inside : [this.joints[0].clone()]; x.mid.set(0, 0, 0); for (const p of x.points) x.mid.addScaledVector(p, 1 / x.points.length)
      x.at.copy(x.mid); x.q.identity(); x.v.set(0, 0, 0); x.w.set(0, 0, 0); x.rest = 0; this.place(x)
    }); body.group.visible = false; this.free = false
  }
  // a cut that moves on, while nothing has fallen yet
  slide(k, place) { this.base[k].setFromNormalAndCoplanarPoint(X.copy(this.base[k].normal), Y.set(...place)); for (const x of this.list) if (x.used) { x.which.forEach((w, j) => { if (w === k) { const n = x.own[j].normal, same = n.dot(this.base[k].normal) > 0; x.own[j].copy(this.base[k]); if (!same) x.own[j].negate() } }); this.place(x) } }
  // which lines are seen: amount for every plane
  lines(amounts) { for (const x of this.list) if (x.used) x.which.forEach((k, j) => x.show.setComponent(j, amounts[k] ?? 1)) }
  // follows the body while it still moves as one
  follow() { const G = this.h.body.group; G.updateMatrixWorld(true); this.G.copy(G.matrixWorld); for (const x of this.list) if (x.used) this.place(x) }
  place(x) {
    x.M.makeRotationFromQuaternion(x.q); X.copy(x.mid).applyQuaternion(x.q); x.M.setPosition(x.at.x - X.x, x.at.y - X.y, x.at.z - X.z); x.root.matrix.multiplyMatrices(x.M, this.G); for (const o of x.root.children) o.matrix.identity(); x.root.matrixWorldNeedsUpdate = true
    for (let j = 0; j < MOST; j++) if (x.own[j]) x.planes[j].copy(x.own[j]).applyMatrix4(x.M); else x.planes[j].set(X.set(0, 1, 0), NEVER)
  }
  // let go. fn(piece number, middle [x, y, z]) gives [speed, spin]
  push(fn) { this.free = true; this.list.forEach((x, i) => { if (!x.used) return; const [v, w] = fn(i, x.mid.toArray()); x.v.set(...v); x.w.set(...w) }) }
  // floor: height under a place
  update(dt, floor = 0, fat = .075) {
    if (!this.free || !(dt > 0)) return []; const hits = [], n = Math.max(1, Math.ceil(dt / .008)), h = dt / n
    for (const x of this.list) {
      if (!x.used) continue; const I = .045
      for (let k = 0; k < n; k++) {
        x.v.y -= 9.8 * h; x.at.addScaledVector(x.v, h); const l = x.w.length(); if (l > 1e-4) { Q.setFromAxisAngle(X.copy(x.w).multiplyScalar(1 / l), l * h); x.q.premultiply(Q).normalize() }
        let deep = 0, touch = 0; for (const p of x.points) {
          const r = Y.copy(p).sub(x.mid).applyQuaternion(x.q), y = x.at.y + r.y - fat - floor; if (y > 0) continue; deep = Math.min(deep, y); touch++; const vx = x.v.x + x.w.y * r.z - x.w.z * r.y, vy = x.v.y + x.w.z * r.x - x.w.x * r.z, vz = x.v.z + x.w.x * r.y - x.w.y * r.x
          const push = (nx, ny, nz, vn, soft) => { const cx = r.y * nz - r.z * ny, cy = r.z * nx - r.x * nz, cz = r.x * ny - r.y * nx, j = -vn * soft / (1 + (cx * cx + cy * cy + cz * cz) / I); x.v.x += nx * j; x.v.y += ny * j; x.v.z += nz * j; x.w.x += cx * j / I; x.w.y += cy * j / I; x.w.z += cz * j / I; return j }
          if (vy < 0) { if (vy < -1.4) hits.push([x.at.x + r.x, x.at.z + r.z, -vy]); push(0, 1, 0, vy, vy < -1 ? 1.18 : 1) } const s = Math.hypot(vx, vz); if (s > .01) push(vx / s, 0, vz / s, s, .28)
        }
        x.at.y -= deep * .5; const drag = touch ? Math.exp(-h * (3 + touch * .5)) : Math.exp(-h * .25); x.w.multiplyScalar(drag); if (touch) x.v.multiplyScalar(Math.exp(-h * 2))
      } this.place(x)
    } return hits
  }
  hide() { for (const x of this.list) { x.used = false; x.root.visible = false } this.free = false; this.h.body.group.visible = true; this.u.uEdge.value.set(0, .005, 0, 1); this.u.uHeat.value.set(0, 0, 9, this.scale) }
  dispose() { for (const x of this.list) { x.root.removeFromParent(); for (const o of x.root.children) o.material.dispose() } }
}
void HELP

// nobody stands between the camera and a machine: workers in this box are away while the scene looks there. Gives back what brings them home
export function clearing(world, [x0, x1], [z0, z1]) {
  let crowd = null; world.stage.group?.traverse?.((o) => { crowd ||= o.userData.crowd }); if (!Array.isArray(crowd?.people)) return () => {}
  const gone = crowd.people.filter((m) => m.x > x0 && m.x < x1 && m.z > z0 && m.z < z1); for (const m of gone) m.y -= 60; return () => { for (const m of gone.splice(0)) m.y += 60 }
}
