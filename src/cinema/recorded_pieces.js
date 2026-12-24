// A body that comes apart: copies of the drawn body, each cut by planes, each falling by itself. The same copies can be a casting of steel.
// A cut is closed: seen through the back of the far wall, the eye enters the piece at the plane of the cut, and that is the place that gets drawn, with muscle, bone and marrow where the bones really are.
import * as THREE from 'three'

const MOST = 3, NEVER = 1e4, X = new THREE.Vector3(), Y = new THREE.Vector3(), Q = new THREE.Quaternion()
// how thick a bone is, by the joint it starts from (metres)
const BONE = [[/^thigh/, .0165], [/^calf/, .014], [/^lowerarm/, .0095], [/^upperarm/, .0120], [/^pelvis|^spine/, .021], [/^neck/, .015]], NOT = /^x_|^clavicle|_top$|_mid$|_end$/
const HEAD = (kind) => /* glsl */`${kind === 'steel' ? 'varying vec3 vOwnAt; ' : ''}uniform vec3 uShow, uLine, uInside, uSide; uniform vec4 uEdge, uHeat, uSoak, uBone[${MOST * 3}]; uniform vec2 uRag; uniform mat4 uHome; vec3 homeAt = vec3(0.); float rag = 0.;
float cutNoise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec4 h = vec4(0., 1., 57., 58.) + dot(i, vec3(1., 57., 113.)); vec4 a = fract(sin(h) * 43758.5453), b = fract(sin(h + 113.) * 43758.5453); vec4 m = mix(a, b, f.z); vec2 n = mix(m.xz, m.yw, f.x); return mix(n.x, n.y, f.y); }
// steel by its heat: 0 cold, .3 dull red, .6 orange, .85 yellow, 1 as it leaves the ladle
vec3 heatOf(float t) { t = clamp(t, 0., 1.12); float c = t * t * t; return vec3(9.5 * c, 5.4 * c * c, 2.1 * c * c * c * t); }
// where the line of sight enters the piece through a cut: place, number of the cut (-1: through none)
vec4 capOf(vec3 P) { float t = 0., k = -1.; 
  #if NUM_CLIPPING_PLANES > 0
  for (int i = 0; i < ${MOST}; i++) { float w = clippingPlanes[i].w, s = dot(P, clippingPlanes[i].xyz); if (w < 0. && s > 0. && -w / s > t) { t = -w / s; k = float(i); } }
  #endif
  return vec4(P * t, k); }
vec3 capLight(vec3 n, vec3 V, vec3 col, float gloss) { vec3 d = vec3(.17, .165, .16), s = vec3(0.);
  #if NUM_DIR_LIGHTS > 0
  for (int i = 0; i < NUM_DIR_LIGHTS; i++) { vec3 l = directionalLights[i].direction; float nl = max(dot(n, l), 0.); d += directionalLights[i].color * nl * .30; s += directionalLights[i].color * pow(max(dot(n, normalize(l + V)), 0.), 48.) * nl * gloss; }
  #endif
  return col * d + s; }
// distance to the middle of the nearest bone (x) and how thick that is (y)
vec2 boneOf(vec3 at, int k) { vec2 b = vec2(9., .01); for (int i = 0; i < 3; i++) { vec4 B = uBone[k * 3 + i]; float d = distance(at, B.xyz); if (B.w > 0. && d - B.w < b.x - b.y) b = vec2(d, B.w); } return b; }
${kind === 'steel' ? /* glsl */`// plates of a skin that cracks: distance to the next crack, in plates
float plates(vec3 p) { vec3 c = floor(p), f = p - c; float a = 9., b = 9.; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec3 o = vec3(x, y, z), q = c + o, v = o + vec3(fract(sin(dot(q, vec3(127.1, 311.7, 74.7))) * 43758.5453), fract(sin(dot(q, vec3(269.5, 183.3, 246.1))) * 43758.5453), fract(sin(dot(q, vec3(113.5, 271.9, 124.6))) * 43758.5453)) * .86 - f; float d = dot(v, v); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return sqrt(b) - sqrt(a); }` : ''}
void main() {`
// a torn edge instead of a ruled one. Both sides of a cut read the same pattern, so they still fit together
const CLIP = (kind) => /* glsl */`
  #if NUM_CLIPPING_PLANES > 0
  { vec3 worldAt = (inverse(viewMatrix) * vec4(-vClipPosition, 1.)).xyz; homeAt = (uHome * vec4(worldAt, 1.)).xyz; rag = ((cutNoise(homeAt * uRag.y) - .5) * 2. + (cutNoise(homeAt * uRag.y * 3.7) - .5) * .9) * uRag.x;
    for (int i = 0; i < ${MOST}; i++) if (clippingPlanes[i].w < 5e3 && clippingPlanes[i].w - dot(vClipPosition, clippingPlanes[i].xyz) + rag * uSide[i] < 0.) discard;
    ${kind === 'steel' ? '{ vec3 q = vOwnAt * uHeat.w; runs = worldAt.y - uHeat.z + .20 * pow(cutNoise(vec3(q.x * 33., q.y * 2.5, q.z * 33.)), 1.6) + .05 * cutNoise(vec3(q.x * 90., q.y * 6., q.z * 90.)); if (runs < 0.) discard; }' : ''} }
  #endif`
const TAIL = (kind, solid) => /* glsl */`
  #if NUM_CLIPPING_PLANES > 0
  { float near = 9., ripped = 9.; for (int i = 0; i < ${MOST}; i++) if (clippingPlanes[i].w < 5e3) { float d = clippingPlanes[i].w - dot(vClipPosition, clippingPlanes[i].xyz) + rag * uSide[i]; ripped = min(ripped, d); near = min(near, d + (1. - uShow[i]) * 9.); }
    ${kind === 'steel' ? /* glsl */`
    // liquid: runs down in streaks, cooler toward the rims. Then a dark skin grows on it, cracks, and what is below shines through the cracks until that is cold as well
    float face_ = saturate(dot(normalize(vNormal) * (gl_FrontFacing ? 1. : -1.), normalize(vViewPosition))), stream = cutNoise(vec3(oreAt.x * 30., oreAt.y * 6.5 + uHeat.y * 1.5, oreAt.z * 30.)) * .62 + cutNoise(vec3(oreAt.x * 74., oreAt.y * 15. + uHeat.y * 3.1, oreAt.z * 74.)) * .38;
    float wetT = hot * (.76 + .34 * stream) - .26 * pow(1. - face_, 1.5) * hot - .10 * (1. - smoothstep(0., .02, runs)), seamT = hot * (1.02 - .30 * coldK) * (.80 + .35 * cutNoise(oreAt * 21.)), skinT = hot * .62 * (1. - smoothstep(0., .42, oreGap)) * coldK, t = mix(mix(wetT, seamT, coldK), skinT, crust);
    gl_FragColor.rgb = gl_FragColor.rgb * mix(mix(.25, 1., 1. - hot), 1., crust) + heatOf(t);
    float line = (1. - smoothstep(uEdge.y * .25, uEdge.y * (.6 + 1.3 * cutNoise(homeAt * 37.)), near)) * uEdge.x, halo = exp(-max(near, 0.) / .016) * uEdge.x; gl_FragColor.rgb += heatOf(.92) * line * uEdge.w * uEdge.w + heatOf(.42 * uEdge.w) * halo;` : /* glsl */`
    float width = uEdge.y * (.12 + 1.5 * cutNoise(homeAt * 46.) * cutNoise(homeAt * 13. + 5.)), line = 1. - smoothstep(width * .25, width, near); gl_FragColor.rgb = mix(gl_FragColor.rgb, uLine * uEdge.w, line * uEdge.x);
    // what runs out of the cut soaks into the cloth beside it
    { float k = uSoak.w * (1. - smoothstep(.0, .085, ripped + (cutNoise(homeAt * 27.) - .4) * .10 + (cutNoise(homeAt * 95.) - .5) * .03)); gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * .16 + uSoak.rgb, k); }`}
    ${kind === 'hair' || !solid ? '' : /* glsl */`float ray = length(fwidth(vClipPosition.xy / vClipPosition.z)) * .7; if (!gl_FrontFacing) { vec4 cap = capOf(-vClipPosition); if (cap.w > -.5) {          // ray: how far apart two pixels look, for every metre of distance
      int k = int(cap.w + .5); vec3 at = (uHome * inverse(viewMatrix) * vec4(cap.xyz, 1.)).xyz, V = normalize(-cap.xyz), n = -clippingPlanes[k].xyz; vec2 bone = boneOf(at, k); float dot_ = ray * abs(cap.z) / max(abs(dot(n, V)), .25), sharp = 1. - smoothstep(.0016, .0050, dot_), clear = 1. - smoothstep(.005, .014, dot_), big = cutNoise(at * 34.), mid = mix(.5, cutNoise(at * 120.), clear), fine = mix(.5, cutNoise(at * 420.), sharp);          // from afar the fine grain fades instead of glittering
      ${kind === 'steel' ? /* glsl */`// still soft in the middle, set at the rim
      float core = 1. - smoothstep(.0, .13, bone.x + (big - .5) * .05); n = normalize(n + (vec3(mid, fine, big) - .5) * .8); gl_FragColor.rgb = capLight(n, V, vec3(.085, .080, .076) * (.6 + .8 * mid), .05) + heatOf((.40 + .56 * core) * (.86 + .28 * mid) * min(uEdge.w, 1.1)) * uEdge.z;` : /* glsl */`n = normalize(n + (vec3(cutNoise(at * 90.), cutNoise(at * 90. + 31.), cutNoise(at * 90. + 67.)) - .5) * .9 * clear); vec3 c = uInside * (.55 + .9 * mid); float gloss = .06;
      if (uSoak.w > .001) {          // bundles of muscle in pale sheaths, round the bone a white ring with marrow inside
        float sheath = (1. - smoothstep(.0, .05, abs(big - .5))) * clear, r = bone.y, d = bone.x + (mid - .5) * .0035, ring = 1. - smoothstep(r - .0010 - dot_ * .5, r + .0008 + dot_ * .5, d), marrow = 1. - smoothstep(r * .48 - dot_ * .5, r * .62 + dot_ * .5, d);
        c = mix(vec3(.030, .0014, .0012), vec3(.092, .0066, .0050), big * .5 + mid * .3 + fine * .2); c = mix(c, vec3(.115, .034, .024), sheath * .32 * (.4 + .6 * fine)); c = mix(c, vec3(.27, .205, .135) * (.72 + .4 * fine), ring); c = mix(c, vec3(.060, .0052, .0034) * (.6 + .9 * mid), marrow); c *= mix(1., .55, (1. - smoothstep(r, r + .006, d)) * (1. - ring)); gloss = mix(.050, .02, ring);
      }
      gl_FragColor.rgb = capLight(n, V, c, gloss);`} } }`} }
  #endif
  #include <fog_fragment>`

// raw cast steel: grey-black scale in plates, sand and pits of the mould. It ran down over the body and set there, so it is thicker than skin and hangs in ridges
const CAST = {
  '#include <map_fragment>': `vec3 oreAt = vOwnAt * uHeat.w; float hot = uHeat.x, coldK = 1. - smoothstep(.36, .88, hot), oreGap = plates(oreAt * vec3(23., 17., 23.) + cutNoise(oreAt * 36.) * .9), oreBig = cutNoise(oreAt * 8.) * .55 + cutNoise(oreAt * 21.) * .30 + cutNoise(oreAt * 60.) * .15, oreTh = mix(1.04, -.12, coldK),
    crust = smoothstep(oreTh - .05, oreTh + .05, oreBig) * smoothstep(mix(.10, .012, coldK), mix(.22, .055, coldK), oreGap + (cutNoise(oreAt * 140.) - .5) * .05), sand = cutNoise(oreAt * 330.), pit = smoothstep(.70, .82, cutNoise(oreAt * 120.)), bare = smoothstep(.62, .70, cutNoise(oreAt * 15. + 9.) * .6 + cutNoise(oreAt * 44.) * .4);
  diffuseColor.rgb = mix(vec3(.036, .037, .040) * (.62 + .8 * cutNoise(oreAt * 45.)), vec3(.15, .145, .14), bare * .7) * (.80 + .36 * sand) * (1. - .55 * pit); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.070, .040, .026), .20 * smoothstep(.50, .75, cutNoise(oreAt * 19. + 7.))); diffuseColor.rgb *= mix(.35, 1., crust);`,
  '#include <roughnessmap_fragment>': 'float roughnessFactor = clamp(mix(.26, mix(.78, .46, bare), max(crust, coldK)) + (sand - .5) * .20 + pit * .2, .2, 1.);',
  '#include <metalnessmap_fragment>': 'float metalnessFactor = mix(.45, .85, bare);',
  '#include <normal_fragment_maps>': `{ float tall = crust * .0014 + cutNoise(oreAt * 60.) * .0012 * coldK + sand * .00020 * coldK - pit * .0010 * coldK + cutNoise(oreAt * vec3(34., 7., 34.) + vec3(0., uHeat.y * 1.5, 0.)) * .0044; vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1) * faceDirection;
  normal = normalize(abs(det) * normal - sign(det) * (dFdx(tall) * r1 + dFdy(tall) * r2)); }`,
}
const THICK = `#include <begin_vertex>
  { vec3 q = position * uHeat.w; float run = sin(q.x * 61. + sin(q.y * 7.) * 1.6) * sin(q.z * 57. + sin(q.y * 9. + 2.) * 1.4), lump = sin(q.x * 23. + 1.) * sin(q.y * 19.) * sin(q.z * 27. + 2.); transformed += normalize(objectNormal) * (.0064 + .0032 * run + .0030 * lump) / uHeat.w; }`

export class Pieces {
  // h: one of world.cast. steel: a casting instead of the real surfaces
  constructor(world, h, { count = 6, steel = false } = {}) {
    world.gl.localClippingEnabled = true; Object.assign(this, { world, h, steel, joints: [], scale: 1 }); const v = (x) => ({ value: x })
    // edge: how bright a line is, how wide (metres), how much the inside glows, how hot. heat: 0 cold to 1 liquid, seconds it has been running down, the height it has reached (metres), size of the drawing
    // soak: colour and amount of what runs out beside a cut (0: none, and no flesh inside). rag: how far an edge is torn (metres), how fine
    this.u = { uLine: v(new THREE.Color(7, 2.3, .5)), uInside: v(new THREE.Color(0x191b1e)), uEdge: v(new THREE.Vector4(0, .005, 0, 1)), uHeat: v(new THREE.Vector4(0, 0, -99, 1)), uSoak: v(new THREE.Vector4(.034, .0016, .0012, 0)), uRag: v(steel ? new THREE.Vector2(.016, 21) : new THREE.Vector2(.0018, 60)) }
    { const g = h.body.meshes[0].geometry; g.computeBoundingBox(); const b = g.boundingBox, l = Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z); this.scale = l > 20 ? .01 : 1 }          // some bodies are drawn in centimetres
    this.list = Array.from({ length: count }, () => this.make()); this.hide()
  }
  make() {
    const { body } = this.h, solid = this.steel || body.parts.some((p) => p.kind === 'cloth' && p.geometry.attributes.position.count > 4 * (body.parts.find((q) => q.kind === 'skin')?.geometry.attributes.position.count || 0)), own = { uHome: { value: new THREE.Matrix4() }, uSide: { value: new THREE.Vector3(1, 1, 1) }, uBone: { value: Array.from({ length: MOST * 3 }, () => new THREE.Vector4()) } }          // solid: a suit all around, nothing hangs open
    const root = new THREE.Group(), planes = Array.from({ length: MOST }, () => new THREE.Plane(new THREE.Vector3(0, 1, 0), NEVER)), show = { value: new THREE.Vector3(1, 1, 1) }; root.matrixAutoUpdate = false
    for (const m of body.meshes) {
      const kind = body.parts?.find((p) => p.geometry === m.geometry)?.kind || 'skin', base = m.material, c = this.steel ? new THREE.MeshStandardMaterial({ color: 0x8f9296, metalness: 1, roughness: .34 }) : new THREE.MeshPhysicalMaterial({ transparent: base.transparent, depthWrite: base.depthWrite }), type = this.steel ? 'steel' : kind
      if (!this.steel) c.defines = { ...base.defines }; c.side = THREE.DoubleSide; c.shadowSide = THREE.FrontSide; c.forceSinglePass = true; c.clippingPlanes = planes; c.clipShadows = true; c.alphaToCoverage = false
      c.onBeforeCompile = (s, r) => { if (!this.steel) base.onBeforeCompile(s, r); Object.assign(s.uniforms, this.u, own, { uShow: show }); if (this.steel) { s.vertexShader = s.vertexShader.replace('void main() {', () => 'varying vec3 vOwnAt; uniform vec4 uHeat;\nvoid main() { vOwnAt = position;').replace('#include <begin_vertex>', () => THICK); for (const [a, b] of Object.entries(CAST)) s.fragmentShader = s.fragmentShader.replace(a, () => b) } s.fragmentShader = s.fragmentShader.replace('void main() {', () => HEAD(type) + (type === 'steel' ? ' float runs = 9.;' : '')).replace('#include <clipping_planes_fragment>', () => CLIP(type)).replace('#include <fog_fragment>', () => TAIL(type, solid || type === 'skin')) }
      c.customProgramCacheKey = () => (this.steel ? 'casting' : base.customProgramCacheKey() + ' piece' + (solid ? ' solid' : ''))
      const o = new THREE.SkinnedMesh(m.geometry, c); if (m.morphTargetInfluences) { o.morphTargetInfluences = m.morphTargetInfluences; o.morphTargetDictionary = m.morphTargetDictionary } o.bindMode = 'detached'; o.bind(body.skeleton, new THREE.Matrix4()); o.frustumCulled = false; o.castShadow = kind !== 'eyes'; o.receiveShadow = true; o.layers.set(3); o.matrixAutoUpdate = false
      if (!this.steel) o.onBeforeRender = () => { if (c.envMap !== base.envMap) { c.envMap = base.envMap; c.envMapIntensity = base.envMapIntensity; c.needsUpdate = true } }
      root.add(o)
    }
    root.traverse((o) => o.layers.set(3)); this.world.scene.add(root); return { root, planes, show: show.value, home: own.uHome.value, side: own.uSide.value, bones: own.uBone.value, M: new THREE.Matrix4(), at: new THREE.Vector3(), mid: new THREE.Vector3(), q: new THREE.Quaternion(), v: new THREE.Vector3(), w: new THREE.Vector3(), points: [], own: [], used: false, rest: 0 }
  }
  get on() { return this.list.some((x) => x.used) }
  /* where the cuts are. planes: [[place, normal], ...] in the world, parts: for every piece its cuts as [plane, side 1 | -1]
     The pieces stay where the body stands until push() */
  cut(planes, parts) {
    const { body, anim } = this.h, G = body.group; G.updateMatrixWorld(true); this.G = G.matrixWorld.clone(); this.joints = anim.P.map((p) => new THREE.Vector3(...p).applyMatrix4(this.G))
    this.base = planes.map(([p, n]) => new THREE.Plane().setFromNormalAndCoplanarPoint(X.set(...n).normalize(), Y.set(...p)))
    this.list.forEach((x, i) => {
      const own = parts[i]; x.used = !!own; x.root.visible = x.used; if (!own) return; x.own = own.map(([k, side]) => (side > 0 ? this.base[k].clone() : this.base[k].clone().negate())); x.which = own.map((o) => o[0]); x.show.set(1, 1, 1); own.forEach(([, side], j) => x.side.setComponent(j, side)); this.marrow(x)
      const inside = this.joints.filter((p) => x.own.every((c) => c.distanceToPoint(p) > -.015)); x.points = inside.length ? inside : [this.joints[0].clone()]; x.mid.set(0, 0, 0); for (const p of x.points) x.mid.addScaledVector(p, 1 / x.points.length)
      x.at.copy(x.mid); x.q.identity(); x.v.set(0, 0, 0); x.w.set(0, 0, 0); x.rest = 0; this.place(x)
    }); body.group.visible = false; this.free = false
  }
  // where the bones of the body go through the cuts of a piece: the three thickest for each
  marrow(x) {
    const list = this.h.body.bones; this.limbs ||= list.flatMap((b, i) => { const r = b.up >= 0 && !NOT.test(b.name) && BONE.find(([n]) => n.test(list[b.up].name))?.[1]; return r ? [[b.up, i, r]] : [] }); x.bones.forEach((b) => b.set(0, 0, 0, 0))
    x.own.forEach((plane, j) => {
      const found = []; for (const [up, i, r] of this.limbs) { const a = this.joints[up], c = this.joints[i]; if (!a || !c) continue; const da = plane.distanceToPoint(a), dc = plane.distanceToPoint(c); if (da * dc > 0 || da === dc) continue; const p = a.clone().lerp(c, da / (da - dc)); if (x.own.every((o) => o === plane || o.distanceToPoint(p) > -.02)) found.push([r, p]) }
      found.sort((a, b) => b[0] - a[0]).slice(0, 3).forEach(([r, p], i) => x.bones[j * 3 + i].set(p.x, p.y, p.z, r))
    })
  }
  // a cut that moves on, while nothing has fallen yet. The bones come through it somewhere else then
  slide(k, place) { this.base[k].setFromNormalAndCoplanarPoint(X.copy(this.base[k].normal), Y.set(...place)); for (const x of this.list) if (x.used) { let moved = false; x.which.forEach((w, j) => { if (w === k) { moved = true; const n = x.own[j].normal, same = n.dot(this.base[k].normal) > 0; x.own[j].copy(this.base[k]); if (!same) x.own[j].negate() } }); if (moved) this.marrow(x); this.place(x) } }
  // which lines are seen: amount for every plane
  lines(amounts) { for (const x of this.list) if (x.used) x.which.forEach((k, j) => x.show.setComponent(j, amounts[k] ?? 1)) }
  // follows the body while it still moves as one, and its bones go through the cuts wherever they are by now
  follow() { const { body, anim } = this.h, G = body.group; G.updateMatrixWorld(true); this.G.copy(G.matrixWorld); anim.P.forEach((p, i) => this.joints[i].set(...p).applyMatrix4(this.G)); for (const x of this.list) if (x.used) { this.marrow(x); this.place(x) } }
  place(x) {
    x.M.makeRotationFromQuaternion(x.q); X.copy(x.mid).applyQuaternion(x.q); x.M.setPosition(x.at.x - X.x, x.at.y - X.y, x.at.z - X.z); x.home.copy(x.M).invert(); x.root.matrix.multiplyMatrices(x.M, this.G); for (const o of x.root.children) o.matrix.identity(); x.root.matrixWorldNeedsUpdate = true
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
  hide() { for (const x of this.list) { x.used = false; x.root.visible = false } this.free = false; this.h.body.group.visible = true; this.u.uEdge.value.set(0, .005, 0, 1); this.u.uSoak.value.w = 0; this.u.uHeat.value.set(0, 0, -99, this.scale) }
  dispose() { for (const x of this.list) { x.root.removeFromParent(); for (const o of x.root.children) o.material.dispose() } }
}

// nobody stands between the camera and a machine: workers in this box are away while the scene looks there. Gives back what brings them home
export function clearing(world, [x0, x1], [z0, z1]) {
  let crowd = null; world.stage.group?.traverse?.((o) => { crowd ||= o.userData.crowd }); if (!Array.isArray(crowd?.people)) return () => {}
  const gone = crowd.people.filter((m) => m.x > x0 && m.x < x1 && m.z > z0 && m.z < z1); for (const m of gone) m.y -= 60; return () => { for (const m of gone.splice(0)) m.y += 60 }
}
