// What the resting body itself tells the light, worked out once on the graphics card: how much of the hall every spot can see, and the shape of the muscles below.
// The result is one picture: red and green = relief (green up), blue = creases between muscles (hair: single strands), alpha = how open the spot is.
import * as THREE from 'three'
import { aside, built, next, rows } from './steps.js'
import { compares } from '../shared/depth.js'

// muscles as soft hills on limbs: from, to and peak along the limb (0..1), angle around it (0 = front, 90 = up on an arm, outside on a leg), half width in degrees, height in metres
const MUSCLES = /* glsl */`
uniform vec3 uJ[10];                                  // shoulder, elbow, wrist, hip, knee, ankle, pelvis, chest, neck, head. Own right side, the left one is its mirror
float m1, m2;
void put(float h) { if (h > m1) { m2 = m1; m1 = h; } else m2 = max(m2, h); }
void hill(float t, float a, float from, float peak, float to, float mid, float wide, float h) { float x = t < peak ? (peak - t) / (peak - from) : (t - peak) / (to - peak), d = abs(mod(a - mid + 180., 360.) - 180.) / wide; put(h * smoothstep(0., 1., 1. - clamp(length(vec2(x, d)), 0., 1.))); }
float line(float t, float a, float from, float to, float mid, float wide) { float d = (mod(a - mid + 180., 360.) - 180.) / wide; return smoothstep(from, from + .08, t) * smoothstep(to, to - .08, t) * exp(-d * d); }
vec2 along(vec3 p, vec3 a, vec3 b, vec3 up, out float r) { vec3 x = b - a; float l = length(x); x /= l; vec3 q = p - a; float t = dot(q, x); q -= x * t; r = length(q); return vec2(t / l, degrees(atan(dot(q, up), q.x))); }
// height in metres, y: how much a crease this is
vec2 muscles(vec3 p, vec3 n) {
  p.z = abs(p.z); m1 = m2 = 0.; float r, cut = 0., A = uJ[0].z, H = uJ[3].y; vec2 q;
  if (p.z > A - .07 && p.y > uJ[7].y - .10) {
    q = along(p, uJ[0], uJ[1], vec3(0., 1., 0.), r);
    if (q.x < 1.04) { hill(q.x, q.y, -.34, .10, .56, 96., 84., .0115); hill(q.x, q.y, .26, .62, .98, 2., 56., .0120); hill(q.x, q.y, .14, .46, .86, 152., 46., .0095); hill(q.x, q.y, .16, .50, .80, 212., 40., .0085); hill(q.x, q.y, .52, .74, 1., 82., 26., .0050); cut += line(q.x, q.y, -.05, .40, 58., 7.) * .0016 + line(q.x, q.y, -.05, .40, 128., 7.) * .0014 + line(q.x, q.y, .62, .98, 182., 16.) * .0022; }
    q = along(p, uJ[1], uJ[2], vec3(0., 1., 0.), r);
    if (q.x > -.12) { hill(q.x, q.y, -.16, .18, .66, 52., 36., .0085); hill(q.x, q.y, -.05, .22, .70, 118., 34., .0070); hill(q.x, q.y, -.05, .24, .72, -48., 44., .0085); hill(q.x, q.y, -.02, .26, .66, 178., 34., .0055); cut += line(q.x, q.y, .55, .95, 60., 6.) * .0012 + line(q.x, q.y, .55, .95, 40., 6.) * .0010; }
  } else if (p.y < H + .02) {
    q = along(p, uJ[3], uJ[4], vec3(0., 0., 1.), r); float in_ = smoothstep(-.12, .06, q.x);
    if (q.x < 1.) { hill(q.x, q.y, .02, .42, .90, 4., 34., .0100 * in_); hill(q.x, q.y, .08, .52, .96, 64., 40., .0100 * in_); hill(q.x, q.y, .50, .83, 1.0, -50., 38., .0125); hill(q.x, q.y, .12, .50, .96, 146., 38., .0085 * in_); hill(q.x, q.y, .10, .48, .96, -146., 40., .0085 * in_); hill(q.x, q.y, -.05, .22, .60, -96., 36., .0060 * in_); cut += line(q.x, q.y, .18, .92, 102., 7.) * .0024 + line(q.x, q.y, .05, .62, 34. - 150. * q.x, 7.) * .0022; }
    q = along(p, uJ[4], uJ[5], vec3(0., 0., 1.), r);
    if (q.x > -.02) { hill(q.x, q.y, -.02, .26, .56, -146., 46., .0120); hill(q.x, q.y, -.02, .22, .48, 148., 42., .0105); hill(q.x, q.y, .20, .52, .86, 108., 30., .0050); hill(q.x, q.y, .20, .52, .86, -104., 30., .0050); hill(q.x, q.y, .04, .24, .78, 40., 26., .0065); cut += line(q.x, q.y, .04, .50, 180., 7.) * .0022; }
    // the kneecap and what holds it
    { vec3 k = p - uJ[4] - vec3(.045, .012, 0.); float d = length(k.yz * vec2(1., 1.1)); if (n.x > .2) { put(.0085 * smoothstep(.034, .012, d)); cut += .0026 * exp(-pow((d - .040) / .008, 2.)); } }
  } else {
    float y = (p.y - uJ[6].y) / (uJ[8].y - uJ[6].y), f = smoothstep(.15, .6, n.x), b = smoothstep(.1, .5, -n.x), s = smoothstep(.35, .8, abs(n.z)), w = uJ[0].z * .5;
    // belly: four pairs, the middle line, the edge toward the side
    { float v = (y - .02) / .125, i = floor(v), u = p.z / (w * .72); if (i >= 0. && i < 4.) put(f * .0085 * smoothstep(0., .34, fract(v)) * smoothstep(1., .68, fract(v)) * smoothstep(1.02, .72, u) * smoothstep(0., .14, u)); cut += f * .0030 * exp(-pow(p.z / .009, 2.)) * smoothstep(.62, .5, y); }
    // ribs of the serratus and the oblique at the side, running down to the front
    { float v = (y + p.x * .9 - .28) / .085, k = max(s, .35 * f) * smoothstep(.20, .30, y) * smoothstep(.66, .54, y); put(k * .0062 * pow(.5 - .5 * cos(v * 6.2832), .7) * smoothstep(w * .55, w * .95, p.z)); }
    // back: the groove of the spine, two columns, shoulder blades and lats
    cut += b * .0055 * exp(-pow(p.z / .012, 2.)) * smoothstep(-.1, .1, y); put(b * .0080 * smoothstep(.050, .020, abs(p.z - .038)) * smoothstep(.62, .3, y)); put(b * .0100 * smoothstep(1., .2, length(vec2((p.z - w * 1.05) / (w * .75), (y - .62) / .30)))); put(b * .0085 * smoothstep(1., .2, length(vec2((p.z - w * .55) / (w * .5), (y - .86) / .16))));
  }
  return vec2(m1 - cut, smoothstep(.45, .95, m2 / max(m1, .002)) * smoothstep(.0008, .003, m1) + smoothstep(0., .002, cut) * .8);
}
`
const VERT = /* glsl */`uniform vec2 uShift; out vec2 at; out vec3 vP, vN; void main() { at = uv; vP = position; vN = normal; gl_Position = vec4((uv + uShift) * 2. - 1., 0., 1.); }`

/* parts: from splitActor, joints: ten places for the muscles, normal: the relief of the maker, zone: shares of the materials, mask: from paint.js, for the way of the hair
   green: 1 or -1, relief: glsl that sets keep (how much of the maker's relief stays), soft (how blurred, 0..1), brawn (how strong the muscles are), lift (how far each share stands out) and deep (how wide its edges are rounded) from zone z */
export function* bakeActor(renderer, parts, joints, { normal, zone, mask, green = 1, relief = '', size = 2048, rays = 72 }) {
  const own = parts.filter((p) => p.kind !== 'eyes'), scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1.12, 1.12, 1.12, -1.12, .1, 5), flatCam = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1), group = new THREE.Group(); scene.add(group)
  const meshes = own.map((p) => { const m = new THREE.Mesh(p.geometry); m.frustumCulled = false; group.add(m); return m }), wear = (mat) => { for (const m of meshes) m.material = mat }
  // ---- how much of the hall a spot can see: the body looked at from many sides
  const can = compares(renderer), depth = new THREE.DepthTexture(1024, 1024, THREE.UnsignedIntType); if (can) depth.compareFunction = THREE.LessEqualCompare; depth.minFilter = depth.magFilter = can ? THREE.LinearFilter : THREE.NearestFilter
  const far = new THREE.WebGLRenderTarget(1024, 1024, { depthTexture: depth }), sum = new THREE.WebGLRenderTarget(1024, 1024, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })
  const cast = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }), gather = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { tDepth: { value: depth }, uTo: { value: new THREE.Matrix4() }, uDir: { value: new THREE.Vector3() }, uShift: { value: new THREE.Vector2() } }, vertexShader: VERT, fragmentShader: /* glsl */`precision highp float; precision highp sampler2DShadow; precision highp sampler2D; in vec2 at; in vec3 vP, vN; uniform ${can ? 'sampler2DShadow' : 'sampler2D'} tDepth; uniform mat4 uTo; uniform vec3 uDir; out vec4 o;
void main() { vec3 n = normalize(vN); float w = max(dot(n, uDir), 0.); if (w <= 0.) discard; vec4 c = uTo * vec4(vP + n * .006 + uDir * .004, 1.); o = vec4(${can ? 'texture(tDepth, c.xyz)' : 'step(c.z, texture(tDepth, c.xy).r)'} * w, w, 0., 1.); }` })
  // ---- relief: what the maker drew, a little calmer, and the muscles. First the whole picture, then the body drawn flat over it, a little wider so that seams are covered
  const out = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, type: THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true }); out.texture.wrapS = out.texture.wrapT = THREE.RepeatWrapping; out.texture.anisotropy = 8
  const share = { tNormal: { value: normal }, tZone: { value: zone }, tMask: { value: mask }, tSum: { value: sum.texture }, uGreen: { value: green }, uJ: { value: joints.map((p) => new THREE.Vector3(...p)) }, uShift: { value: new THREE.Vector2() }, uFlat: { value: 1 } }
  const make = (vertexShader) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, depthTest: false, depthWrite: false, uniforms: share, vertexShader, fragmentShader: /* glsl */`precision highp float; precision highp sampler2D; in vec2 at; in vec3 vP, vN; uniform sampler2D tNormal, tZone, tMask, tSum; uniform float uGreen, uFlat; out vec4 o;
${MUSCLES}
vec2 slope(float lod) { vec3 n = textureLod(tNormal, at, lod).xyz * 2. - 1.; return vec2(n.x, n.y * uGreen) / max(n.z, .25); }
float open() { vec2 s = texture(tSum, at).rg; if (s.y > .5) return s.x / s.y; vec2 b = vec2(0.); for (int r = 1; r < 6; r++) for (int i = 0; i < 8; i++) { float a = float(i) * .7854; vec2 q = texture(tSum, at + vec2(cos(a), sin(a)) * float(r) * 1.5 / 1024.).rg; b += q * step(.5, q.y); } return b.y > 0. ? b.x / b.y : 1.; }
float shot(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
// edges of plates and piping: the shares, a little blurred, as height in pixels
vec2 rim(vec4 k, float lod) { vec2 d = vec2(exp2(lod) / float(textureSize(tZone, 0).x), 0.); return vec2(dot(textureLod(tZone, at - d.xy, lod) - textureLod(tZone, at + d.xy, lod), k), dot(textureLod(tZone, at + d.yx, lod) - textureLod(tZone, at - d.yx, lod), k)); }
// single strands: grains pulled along the way of the hair
float comb(vec2 q) {
  float n = float(textureSize(tMask, 0).x), sum = 0., all = 0.; for (int side = 0; side < 2; side++) { vec2 p = q, was = vec2(0.); for (int i = 0; i < 30; i++) {
    vec2 f = textureLod(tMask, p, 0.).rg * 2. - 1.; float a = .5 * atan(f.y, f.x); vec2 d = vec2(cos(a), sin(a)); if (i == 0) d *= side == 0 ? 1. : -1.; else if (dot(d, was) < 0.) d = -d; was = d;
    float w = 1. - float(i) / 30.; sum += (shot(floor(p * n)) * .6 + shot(floor(p * n / 3.) + 9.) * .4) * w; all += w; p += d / n; } } return clamp((sum / all - .5) * 5.5 + .5, 0., 1.); }
void main() {
  vec4 z = texture(tZone, at), lift = vec4(0.); float keep = 1., soft = 0., brawn = 0., deep = 0., flat_ = 0.;
  ${relief}
  vec2 s = mix(slope(0.), slope(3.), soft) * keep + rim(lift, 1.) + rim(lift, 3.) * deep - slope(4.) * flat_ * keep; float crease = 0.;
  if (uFlat < .5) { vec2 h = muscles(vP, normalize(vN)); vec3 px = dFdx(vP), py = dFdy(vP); s += vec2(-dFdx(h.x) / max(length(px), 1e-6), dFdy(h.x) / max(length(py), 1e-6)) * brawn; crease = h.y * min(brawn, 1.); }
  if (texture(tMask, at).a < .75) { float e = 1. / float(textureSize(tMask, 0).x), h = comb(at); s = s * .8 + vec2(h - comb(at + vec2(e, 0.)), comb(at + vec2(0., e)) - h) * .55; crease = h; }
  o = vec4(normalize(vec3(s, 1.)).xy * .5 + .5 + (vec2(shot(at), shot(at + 3.7)) - .5) / 255., crease, open());
}` })
  const whole = make('out vec2 at; out vec3 vP, vN; void main() { at = position.xy * .5 + .5; vP = vN = vec3(0.); gl_Position = vec4(position.xy, 0., 1.); }'), skin = make(VERT), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), whole); quad.frustumCulled = false; const page = new THREE.Scene(); page.add(quad)
  // all four programs at once, then the drawing, a dozen sides at a time
  yield* built(renderer, [meshes[0], scene, flatCam, [cast, gather, skin]], [quad, page, flatCam, [whole]])
  const draw = (f) => aside(renderer, () => { renderer.autoClear = false; f() }), mid = new THREE.Vector3(0, joints[6][1] * .98, 0)
  draw(() => { renderer.setRenderTarget(sum); renderer.setClearColor(0, 0); renderer.clear(true, false, false) })
  for (let from = 0; from < rays; from += 12) {
    draw(() => {
      renderer.setClearColor(0, 0)
      for (let i = from; i < Math.min(rays, from + 12); i++) {
        const y = 1 - (i + .5) / rays * 2, a = i * 2.399963, r = Math.sqrt(1 - y * y), d = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r); cam.position.copy(mid).addScaledVector(d, 2.4); cam.up.set(0, 1, 0); if (Math.abs(y) > .97) cam.up.set(1, 0, 0); cam.lookAt(mid); cam.updateMatrixWorld()
        wear(cast); renderer.setRenderTarget(far); renderer.clear(true, true, false); renderer.render(scene, cam)
        gather.uniforms.uTo.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse); gather.uniforms.uDir.value.copy(d); wear(gather); renderer.setRenderTarget(sum); renderer.render(scene, flatCam)
      }
    }); yield next()
  }
  out.texture.generateMipmaps = false; yield* rows(renderer, out, () => draw(() => { renderer.setRenderTarget(out); renderer.render(page, flatCam) }), 2); wear(skin); share.uFlat.value = 0
  for (const [x, y] of [[2, 0], [-2, 0], [0, 2], [0, -2], [1, 1], [-1, 1], [1, -1], [-1, -1], [0, 0]]) { out.texture.generateMipmaps = !x && !y; draw(() => { share.uShift.value.set(x / size, y / size); renderer.setRenderTarget(out); renderer.render(scene, flatCam) }); if (x === 0 || x === -1) yield next() }          // its smaller sizes are made once, after the last one
  far.dispose(); depth.dispose(); sum.dispose(); for (const m of [cast, gather, whole, skin]) m.dispose(); quad.geometry.dispose(); return out
}
