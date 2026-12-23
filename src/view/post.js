// The last step of the picture: glow, tone, grade, and the big gestures of a fight (impact frames, speed lines, a push toward the blow, the cut through the whole picture).
import * as THREE from 'three'

const QUAD = 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }'
const DOWN = /* glsl */`
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uFirst;
vec3 s(float x, float y) { vec3 c = min(texture(tSrc, vUv + vec2(x, y) * uTexel).rgb, vec3(24.)); if (uFirst > .5) { float m = max(c.r, max(c.g, c.b)), k = clamp(m - .82, 0., .72); c *= max(k * k / 1.44, m - 1.18) / max(m, 1e-4); c /= 1. + max(c.r, max(c.g, c.b)) * .22; } return c; }
void main() {
  vec3 a = s(-2., 2.) + s(2., 2.) + s(-2., -2.) + s(2., -2.), b = s(0., 2.) + s(-2., 0.) + s(2., 0.) + s(0., -2.), d = s(-1., 1.) + s(1., 1.) + s(-1., -1.) + s(1., -1.);
  o = vec4(a * .03125 + b * .0625 + s(0., 0.) * .125 + d * .125, 1.);
}`
const UP = /* glsl */`
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uK;
vec3 s(float x, float y) { return texture(tSrc, vUv + vec2(x, y) * uTexel).rgb; }
void main() { vec3 c = s(-1., 1.) + s(1., 1.) + s(-1., -1.) + s(1., -1.) + 2. * (s(0., 1.) + s(-1., 0.) + s(1., 0.) + s(0., -1.)) + 4. * s(0., 0.); o = vec4(c / 16. * uK, 1.); }`

const LAST = /* glsl */`
precision highp float; in vec2 vUv; out vec4 o;
uniform sampler2D tScene, tGlow; uniform vec2 uRes, uAt, uPan; uniform vec3 uTint, uFlashCol;
uniform float uGlow, uZoom, uFringe, uVig, uSat, uCon, uFlash, uFade, uInk, uLines, uTime, uWhite;
uniform vec4 uCut;                      // angle, how far the halves slide, width of the gap, light of the edge
vec3 neutral(vec3 c) {
  float x = min(c.r, min(c.g, c.b)), off = x < .08 ? x - 6.25 * x * x : .04; c -= off; float p = max(c.r, max(c.g, c.b)); if (p < .76) return c;
  float d = .24, n = 1. - d * d / (p + d - .76); c *= n / p; float g = 1. - 1. / (.15 * (p - n) + 1.); return mix(c, vec3(n), g);
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 scene(vec2 uv) {
  vec3 c;
  if (uZoom > .001 || dot(uPan, uPan) > 1e-7) {                                        // a short streak toward the blow or along the pan
    c = vec3(0.); float w = 0., j = hash(gl_FragCoord.xy + uTime);
    for (int i = 0; i < 10; i++) { float t = (float(i) + j) / 10.; vec2 q = mix(uv, uAt, t * uZoom * .22 * smoothstep(.04, .5, distance(uv, uAt))) + uPan * (t - .5); float k = 1. - t * .55; c += texture(tScene, q).rgb * k; w += k; }
    c /= w;
  } else c = texture(tScene, uv).rgb;
  if (uFringe > .0005) { vec2 d = (uv - .5) * uFringe * .05; c.r = mix(c.r, texture(tScene, uv + d).r, .9); c.b = mix(c.b, texture(tScene, uv - d).b, .9); }
  return c;
}
void main() {
  vec2 uv = vUv; float asp = uRes.x / uRes.y, edge = 0., gap = 0.;
  if (uCut.y > 0. || uCut.w > 0.) {                                                     // the picture itself is cut in two
    vec2 n = vec2(-sin(uCut.x), cos(uCut.x)), t = vec2(cos(uCut.x), sin(uCut.x)), p = (uv - uAt) * vec2(asp, 1.); float s = dot(p, n), side = s > 0. ? 1. : -1.;
    float jag = (abs(fract(dot(p, t) * 7.3) - .5) + abs(fract(dot(p, t) * 17.9 + .3) - .5) * .5) * uCut.z * .35;
    gap = 1. - smoothstep(0., 1.6 / uRes.y, abs(s) - uCut.z + jag); edge = exp(-max(abs(s) - uCut.z, 0.) * 90.) * uCut.w;
    p -= t * side * uCut.y + n * side * uCut.z; uv = p / vec2(asp, 1.) + uAt;
  }
  vec3 c = scene(clamp(uv, 0., 1.)) * uTint;
  c += texture(tGlow, uv).rgb * uGlow;
  float v = length((vUv - .5) * vec2(asp * .72, 1.)); c *= 1. - uVig * smoothstep(.35, 1.05, v);
  if (uLines > .001) {                                                                  // painted speed lines that run to the blow
    vec2 p = (vUv - uAt) * vec2(asp, 1.); float a = atan(p.y, p.x) * 19., r = length(p), f = floor(uTime * 24.);
    float q = hash(vec2(floor(a), f)), w = abs(fract(a) - .5), l = smoothstep(.5 * q, .5 * q - .16, w) * step(.52, q) * smoothstep(.30 + .30 * hash(vec2(floor(a), f + 7.)), .95, r / max(uLines, .3));
    c = mix(c, vec3(1.25, 1.1, .86), l * min(uLines, 1.) * .85);
  }
  c = neutral(c); float g = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(g), c, uSat); c = (c - .42) * uCon + .42;
  c = mix(c, uFlashCol, uFlash);
  c = pow(clamp(c, 0., 1.), vec3(1. / 2.2)) ;
  if (uInk > .001) {                                                                    // one or two frames in pure ink and paper
    float k = dot(c, vec3(.3, .6, .1)), red = smoothstep(.16, .34, c.r - max(c.g, c.b)); k = smoothstep(.40, .47, k + (hash(floor(gl_FragCoord.xy / 2.)) - .5) * .05);
    vec3 ink = mix(vec3(.105, .094, .090), vec3(.945, .905, .83), uWhite > .5 ? 1. - k : k); ink = mix(ink, vec3(.72, .19, .12), red * .9); c = mix(c, ink, uInk);
  }
  c = mix(c, vec3(.06, .045, .04), gap); c += vec3(1., .86, .55) * edge;
  c += (hash(gl_FragCoord.xy + fract(uTime) * 91.) - .5) * .014;
  o = vec4(c * (1. - uFade), 1.);
}`

export class Post {
  constructor(renderer, { samples = 4 } = {}) {
    this.r = renderer; this.samples = samples; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.scene = new THREE.Scene()
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad)
    const mat = (f, u, o = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: QUAD, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false, ...o })
    this.down = mat(DOWN, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uFirst: { value: 0 } })
    this.up = mat(UP, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uK: { value: 1 } }, { blending: THREE.AdditiveBlending, transparent: true })
    const u = this.u = {
      tScene: { value: null }, tGlow: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uAt: { value: new THREE.Vector2(.5, .5) }, uPan: { value: new THREE.Vector2() }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uFlashCol: { value: new THREE.Vector3(1, .93, .8) },
      uGlow: { value: .62 }, uZoom: { value: 0 }, uFringe: { value: 0 }, uVig: { value: .42 }, uSat: { value: 1.06 }, uCon: { value: 1.06 }, uFlash: { value: 0 }, uFade: { value: 0 }, uInk: { value: 0 }, uWhite: { value: 0 }, uLines: { value: 0 }, uTime: { value: 0 }, uCut: { value: new THREE.Vector4(0, 0, 0, 0) },
    }
    this.last = mat(LAST, u); this.levels = []; this.main = null
  }
  size(w, h) {
    if (this.w === w && this.h === h) return
    this.w = w; this.h = h; this.main?.dispose(); for (const l of this.levels) l.dispose(); this.levels = []
    const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }
    this.main = new THREE.WebGLRenderTarget(w, h, { ...o, samples: this.samples, depthBuffer: true }); let a = w, b = h
    for (let i = 0; i < 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.levels.push(new THREE.WebGLRenderTarget(a, b, { ...o, depthBuffer: false })) }
    this.u.uRes.value.set(w, h)
  }
  draw(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam) }
  // call after the scene was drawn into this.main
  finish(target = null) {
    const r = this.r, L = this.levels, auto = r.autoClear, shadow = r.shadowMap.autoUpdate; r.autoClear = false; r.shadowMap.autoUpdate = false
    let src = this.main.texture, w = this.w, h = this.h
    L.forEach((l, i) => { this.down.uniforms.tSrc.value = src; this.down.uniforms.uTexel.value.set(1 / w, 1 / h); this.down.uniforms.uFirst.value = i ? 0 : 1; this.draw(this.down, l); src = l.texture; w = l.width; h = l.height })
    for (let i = L.length - 1; i > 0; i--) { this.up.uniforms.tSrc.value = L[i].texture; this.up.uniforms.uTexel.value.set(1 / L[i].width, 1 / L[i].height); this.up.uniforms.uK.value = i > 3 ? .85 : .95; this.draw(this.up, L[i - 1]) }
    this.u.tScene.value = this.main.texture; this.u.tGlow.value = L[0].texture; this.draw(this.last, target)
    r.autoClear = auto; r.shadowMap.autoUpdate = shadow
  }
  dispose() { this.main?.dispose(); for (const l of this.levels) l.dispose(); for (const m of [this.down, this.up, this.last]) m.dispose(); this.quad.geometry.dispose() }
}
