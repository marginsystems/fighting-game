import type { WebGLRenderer } from 'three'
import * as THREE from 'three'
import { aside, built, bytes, rows, sent, type BuildSteps } from './steps.ts'

const TOOLS = `
precision highp float; precision highp sampler2D;
in vec2 at; uniform sampler2D tMap, tSpec, tGloss, tNormal, tGlow; uniform float uSize, uGreen;
layout(location = 0) out vec4 oColour; layout(location = 1) out vec4 oOrm; layout(location = 2) out vec4 oMask; layout(location = 3) out vec4 oZone;
float lum(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
vec3 eye(vec3 c) { return pow(max(c, 0.), vec3(1. / 2.2)); }
vec3 lin(float r, float g, float b) { return pow(vec3(r, g, b) / 255., vec3(2.2)); }
float box(float a, float b, float c, float d, float e) { vec2 g = at * 1400.; vec2 l = smoothstep(vec2(a, b) - e, vec2(a, b) + e, g) * (1. - smoothstep(vec2(c, d) - e, vec2(c, d) + e, g)); return l.x * l.y; }
float box(float a, float b, float c, float d) { return box(a, b, c, d, .01); }
float disc(float x, float y, float r, float e) { return 1. - smoothstep(r - e, r + e, length(at * 1400. - vec2(x, y))); }
vec3 map(vec2 o) { return texture(tMap, at + o / uSize).rgb; }
vec3 mapAt(float lod) { return textureLod(tMap, at, lod).rgb; }
vec2 slope(vec2 o, float lod) { vec3 n = textureLod(tNormal, at + o / uSize, lod).xyz * 2. - 1.; return vec2(n.x, n.y * uGreen) / max(n.z, .25); }
float bulge(float d) { float l = log2(max(d, 1.)) - .5; return (slope(vec2(d, 0.), l).x - slope(vec2(-d, 0.), l).x - slope(vec2(0., d), l).y + slope(vec2(0., -d), l).y); }
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float cloud(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { return cloud(p) * .5 + cloud(p * 2.1 + 7.) * .25 + cloud(p * 4.3 + 3.) * .15 + cloud(p * 8.7 + 1.) * .1; }
vec2 flow() {
  float xx = 0., yy = 0., xy = 0.; for (int i = -7; i <= 7; i++) for (int j = -7; j <= 7; j++) { vec2 o = vec2(i, j) * 3.; vec2 g = vec2(lum(eye(map(o + vec2(1.5, 0.)))) - lum(eye(map(o - vec2(1.5, 0.)))), lum(eye(map(o + vec2(0., 1.5)))) - lum(eye(map(o - vec2(0., 1.5))))) * 3. + slope(o, 0.) * vec2(1., -1.) * .7; g /= sqrt(length(g) + .02); float w = exp(-dot(o, o) / 160.); xx += g.x * g.x * w; yy += g.y * g.y * w; xy += g.x * g.y * w; }
  float a = .5 * atan(2. * xy, xx - yy) + 1.5708; return vec2(cos(2. * a), sin(2. * a));
}
`
const blank = () => {
  const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)
  t.needsUpdate = true
  return t
}

type SourceMaps = Record<'map' | 'spec' | 'gloss' | 'normal' | 'glow', THREE.Texture | null | undefined>
export interface PaintShares {
  data: Uint8Array<ArrayBuffer>
  size: number
}
export interface PaintActor extends Pick<SourceMaps, 'glow' | 'normal'> {
  target: THREE.WebGLRenderTarget
  map: THREE.Texture
  orm: THREE.Texture
  mask: THREE.Texture
  zone: THREE.Texture
  shares?: PaintShares
}
export function* paintActor(
  renderer: WebGLRenderer,
  src: SourceMaps,
  recipe: string,
  { size = 2048, green = 1, tools = '' }: { size?: number; green?: number; tools?: string } = {},
): BuildSteps<PaintActor> {
  const none = blank(),
    target = new THREE.WebGLRenderTarget(size, size, {
      count: 4,
      depthBuffer: false,
      type: THREE.UnsignedByteType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: true,
    })
  target.textures[0].colorSpace = THREE.SRGBColorSpace
  for (const t of target.textures) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = 8
  }
  const m = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tMap: { value: src.map || none },
      tSpec: { value: src.spec || none },
      tGloss: { value: src.gloss || none },
      tNormal: { value: src.normal || none },
      tGlow: { value: src.glow || none },
      uSize: { value: size },
      uGreen: { value: green },
    },
    vertexShader: 'out vec2 at; void main() { at = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `${TOOLS}${tools}\nvoid main() { vec3 colour = map(vec2(0.)); vec4 orm = vec4(1., .6, 0., 1.), mask = vec4(.12, .5, 0., 1.), zone = vec4(0., 1., 0., 0.); float cut = texture(tMap, at).a;\n${recipe}\n oColour = vec4(max(colour, 0.), cut); oOrm = clamp(orm, 0., 1.); oMask = clamp(mask, 0., 1.); oZone = zone; }`,
  })
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m),
    scene = new THREE.Scene(),
    cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1)
  quad.frustumCulled = false
  scene.add(quad)
  const few = 1024,
    small = new THREE.WebGLRenderTarget(few, few, { depthBuffer: false }),
    copy = new THREE.ShaderMaterial({
      depthTest: false,
      uniforms: { t: { value: target.textures[3] } },
      vertexShader:
        'varying vec2 at; void main() { at = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: 'uniform sampler2D t; varying vec2 at; void main() { gl_FragColor = texture2D(t, at); }',
    })
  let complete = false
  try {
    yield* built(renderer, [quad, scene, cam, [m, copy]])
    for (const t of new Set([src.map, src.spec, src.gloss, src.normal, src.glow])) if (t) yield* sent(renderer, t)
    yield* rows(renderer, target, () =>
      aside(renderer, () => {
        quad.material = m
        renderer.setRenderTarget(target)
        renderer.render(scene, cam)
      }),
    )
    aside(renderer, () => {
      quad.material = copy
      renderer.setRenderTarget(small)
      renderer.render(scene, cam)
    })
    yield
    const data = yield* bytes(renderer, small, few)
    const [map, orm, mask, zone] = target.textures
    complete = true
    return { target, map, orm, mask, zone, glow: src.glow, normal: src.normal, shares: { data, size: few } }
  } finally {
    if (!complete) target.dispose()
    small.dispose()
    copy.dispose()
    m.dispose()
    quad.geometry.dispose()
    none.dispose()
  }
}
