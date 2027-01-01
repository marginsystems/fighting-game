// @ts-nocheck
import * as THREE from 'three'
import { NOISE } from './glsl.ts'
import { add, sub, rot, qinv, dot, cross, unit, len, clamp, smooth, chance } from '../../math.ts'

const LIES = {
  pelvis: 0.17,
  spine_01: 0.17,
  spine_02: 0.18,
  spine_03: 0.19,
  neck_01: 0.13,
  Head: 0.15,
  clavicle: 0.15,
  upperarm: 0.1,
  lowerarm: 0.085,
  hand: 0.07,
  thigh: 0.15,
  calf: 0.1,
}
const ARM = /^(hand|fore|thumb|index|middle|ring|pinky)/,
  HIDE = { skin: 1, cloth: 1, leather: 1 },
  BLUR = [
    [0, 0],
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ]
const STAMP = {
  vertex: `attribute vec2 wear, shift; uniform float uTexel; varying vec3 vP, vN; varying float vOut;
void main() { vP = position; vN = normal; vOut = dot(shift, shift); gl_Position = vec4((wear + shift * uTexel * 1.6) * 2. - 1., 0., 1.); }`,
  fragment: `uniform sampler2D tCover; uniform vec3 uAt, uN, uT; uniform vec4 uAmp; uniform float uR, uSeed; uniform int uKind; varying vec3 vP, vN; varying float vOut;
${NOISE}
float fbm(vec3 p) { return noise3(p) * .55 + noise3(p * 2.3 + 7.) * .3 + noise3(p * 5.1 + 3.) * .15; }
void main() {
  if (vOut > .5 && texelFetch(tCover, ivec2(gl_FragCoord.xy), 0).r > .5) discard;
  if (uKind == 9) { gl_FragColor = vec4(1.); return; }
  vec3 q = vP - uAt, B = cross(uN, uT); vec2 p = vec2(dot(q, uT), dot(q, B)); float z = dot(q, uN), R = uR, turned = dot(vN, uN); vec3 s = vP + uSeed;
  if (turned < -.2 || abs(z) > R * 1.4) discard;
  float edge = smoothstep(-.2, .25, turned), n = fbm(s * 42.); vec4 c = vec4(0.);
  if (uKind == 0) {
    float d = length(vec3(p.x * .9, p.y * 1.12, z * .7)) / R + (n - .5) * .55, dots = smoothstep(.76, .86, noise3(s * 560.)) * smoothstep(.45, .62, noise3(s * 60. + 9.)) * smoothstep(1.3, .6, d) * smoothstep(.2, .7, d), m = fbm(s * 95. + 3.); c.r = max(smoothstep(1.05, .1, d) * (.62 + .62 * m), dots * .5);
  } else if (uKind == 1) {
    float x = p.x / R, off = (fbm(vec3(p.x * 130., uSeed, 1.)) - .5) * .0055 + (noise3(vec3(p.x * 700., uSeed, 5.)) - .5) * .0007, open = max(0., 1. - x * x), w = .00035 + .0013 * open, y = abs(p.y - off), in1 = step(x * x, 1.);
    c.g = smoothstep(w + .0011, w * .35, y) * in1; float soak = smoothstep(w * 2.2 + .0034 * n * n, w * .8, y) * smoothstep(1.02, .85, abs(x)); c.b = soak * (.45 + .5 * n); c.a = soak; c.r = smoothstep(.010, .002, y) * smoothstep(1.2, .8, abs(x)) * .55;
  } else if (uKind == 2) {
    float d = length(p / vec2(R, R * .55)) + (n - .5) * .5, area = smoothstep(1., .45, d), l = noise3(vec3(p.x * 30., p.y * 620., uSeed)), m = noise3(vec3(p.x * 70., p.y * 1500., uSeed + 4.)); float s1 = smoothstep(.56, .74, l) * area; c.g = s1 * .42 + smoothstep(.62, .8, m) * area * .22; c.r = area * .62;
    c.b = smoothstep(.72, .86, noise3(s * 430.)) * s1 * .7; c.a = c.b;
  } else if (uKind == 3) {
    float best = 0.; for (int k = 0; k < 2; k++) { float g = k == 0 ? .0100 : .0045; vec2 id = floor(p / g); for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
      vec2 o = id + vec2(i, j); float a = hash1(vec3(o, uSeed + float(k) * 9.)), b = hash1(vec3(o.yx, uSeed + 3.)), e = hash1(vec3(o + 5., uSeed + 6.)); vec2 at = (o + .2 + .6 * vec2(b, e)) * g; float far = length(at) / R; if (a < .80 + .18 * far) continue;
      vec2 way = at / max(length(at), 1e-4), r = p - at; float along = dot(r, way), across = dot(r, vec2(-way.y, way.x)), size = g * (.05 + .26 * b * b * e * e + .05 * b), v = length(vec2(along / (1. + 1.6 * far), across)) / size; best = max(best, smoothstep(1.15, .75, v)); } }
    c.b = best * .85; c.a = best;
  } else if (uKind == 4) {
    float d = length(vec3(p.x, p.y * (p.y > 0. ? 1.5 : .8), z)) / R + (n - .5) * 1.5 + (noise3(s * 300.) - .5) * .3; c.b = smoothstep(1., .5, d) * (.30 + .75 * n * n * 1.6); c.a = smoothstep(1., .55, d);
  } else {
    float x = p.x / .024 + (noise3(vec3(p.x * 40., uSeed, 2.)) - .5) * .5, k = floor(x), f = fract(x) - .5, flat_ = mod(k, 2.); p.y += (noise3(vec3(p.x * 26., uSeed, 8.)) - .5) * .010; vec2 h = flat_ < .5 ? vec2(.52, .0088) : vec2(.52, .0036); float ring = abs(length(vec2(f / h.x, p.y / h.y)) - .8); float in1 = smoothstep(R, R * .8, abs(p.x)), g = smoothstep(.42, .05, ring) * in1 * smoothstep(.30, .62, n + .1);
    c.r = max(g, smoothstep(.030, .008, abs(p.y)) * .45 * in1); c.g = g * smoothstep(.45, .8, n + .12) * .5; c.b = g * smoothstep(.55, .75, n) * .8; c.a = c.b;
  }
  gl_FragColor = clamp(c * edge, 0., 1.) * uAmp;
}`,
}
const STROKE = {
  vertex: `attribute vec4 from, turnIn, look; attribute vec3 way; varying vec2 vQ; varying vec4 vLook; varying float vLong;
void main() { float r = look.x + .0006; vec2 d = way.xy, n = vec2(-d.y, d.x); vQ = vec2(position.x < .5 ? -r : way.z + r, (position.y * 2. - 1.) * r); vec2 m = d * vQ.x + n * vQ.y; vLook = look; vLong = way.z; gl_Position = vec4((from.xy + mat2(turnIn.xy, turnIn.zw) * m) * 2. - 1., 0., 1.); }`,
  fragment: `varying vec2 vQ; varying vec4 vLook; varying float vLong;
void main() { float d = length(vec2(vQ.x - clamp(vQ.x, 0., vLong), vQ.y)), k = smoothstep(vLook.x + .0004, max(vLook.x - .0007, 0.), d); gl_FragColor = vec4(0., 0., vLook.y * k, vLook.z * k); }`,
}

const own = (kind) => (HIDE[kind] ? 1 : 0)
export const CHAPTERS = {
  vtop: (kind) =>
    own(kind)
      ? `
#ifndef CASTER
attribute vec2 wear; varying vec2 vWear; varying float vDust;
float dustOf(vec3 n) { ivec4 b = ivec4(skinIndex + .5); float d = 0.; for (int i = 0; i < 4; i++) { vec4 t = texelFetch(uPose, ivec2(b[i], 3), 0); if (t.w > 0.) d += skinWeight[i] * t.w * smoothstep(-.25, .6, dot(n, t.xyz)); } return d; }
#endif`
      : '',
  vertex: (kind) =>
    own(kind)
      ? `
#ifndef CASTER
vWear = wear; vDust = dustOf(normal);
#endif`
      : '',
  top: (kind) =>
    own(kind)
      ? `
#ifndef CASTER
uniform sampler2D tHurt; uniform vec2 uHurt; uniform vec4 uRedAt[4]; uniform float uRedK[4]; varying vec2 vWear; varying float vDust;
#endif`
      : '',
  hurt: (kind) =>
    own(kind)
      ? `{
  vec4 w = texture2D(tHurt, vWear); vec2 wx = dFdx(vWear), wy = dFdy(vWear);
  #ifdef SKIN
  float red = 0.; for (int i = 0; i < 4; i++) { vec3 d = vRest - uRedAt[i].xyz; red = max(red, uRedK[i] * exp(-dot(d, d) * uRedAt[i].w)); }
  S.col *= mix(vec3(1.), vec3(.98, .62, .62), saturate(red * (.55 + .6 * wide)));
  #endif
  if (w.r + w.g + w.b + w.a > .006) {
    vec4 e = textureGrad(tHurt, vWear + vec2(uHurt.x, 0.), wx, wy) - w, f = textureGrad(tHurt, vWear + vec2(0., uHurt.x), wx, wy) - w; float k = 1. / uHurt.y, n1 = noise3(vRest * 760.), n2 = noise3(vRest * 230.), n3 = noise3(vRest * 70.); vec3 up = vec3(0.);
    #ifdef SKIN
    float br = saturate(w.r * (.72 + .6 * n3)); S.col = mix(S.col, S.col * vec3(.84, .46, .52), smoothstep(0., .5, br)); S.col = mix(S.col, S.col * vec3(.46, .42, .62), smoothstep(.42, 1.05, br));
    float cut = w.g + (n1 - .5) * .14, deep = smoothstep(.46, .66, cut), lip = smoothstep(.10, .42, cut) * (1. - deep); S.col = mix(S.col, vec3(.36, .075, .055), lip * .75); S.col = mix(S.col, vec3(.30, .0140, .0110), deep); up += (gu * e.g + gv * f.g) * mix(.00035, .0008, smoothstep(.35, .6, w.g)) * k; S.ao *= 1. - .25 * deep;
    #else
    float cut = smoothstep(.30, .55, w.g + (n1 - .5) * .3); S.col *= 1. - .5 * cut; up += (gu * e.g + gv * f.g) * .0006 * k;
    #endif
    float bl = w.b + ((n2 - .5) * .16 + (n1 - .5) * .10) * step(.02, w.b), film = smoothstep(.17, .33, bl), thick = film * (.22 + .78 * smoothstep(.30, .95, bl)), wet = film * smoothstep(.0, .45, w.a);
    #ifdef SKIN
    vec3 fresh = mix(S.col * exp(-thick * vec3(.95, 6.2, 7.2)), vec3(.235, .0082, .0066), smoothstep(.25, .9, thick) * .85), dry = mix(S.col, vec3(.130, .0200, .0125), .60 + .35 * thick); S.col = mix(S.col, mix(dry, fresh, saturate(wet + .15)), film);
    up -= (gu * e.b + gv * f.b) * .00045 * k * film; S.rough = mix(S.rough, mix(.52, .24, wet), film); S.cav = mix(S.cav, 1., film * .7);
    float run = smoothstep(.10, .26, w.a) * (1. - film); S.Nw = normalize(mix(S.Nw, S.N0, max(run, wet) * .8) - (gu * e.a + gv * f.a) * .00035 * k * run - (gu * e.b + gv * f.b) * .0007 * k * film); S.film = max(S.film * (1. - film * (1. - wet)), max(run * .95, wet)); S.rough = mix(S.rough, S.rough * .8, run);
    #else
    S.col = mix(S.col, mix(vec3(.085, .0150, .0100), vec3(.150, .0062, .0050), wet), film * .92); S.rough = mix(S.rough, mix(S.rough, .34, wet), film); S.film = max(S.film, wet * .35);
    #endif
    S.N = normalize(S.N + up);
  }
  if (vDust > .004) {
    float k = min(vDust, 1.), px = length(fwidth(vRest)), cloud = noise3(vRest * 17.) * .5 + noise3(vRest * 51. + 5.) * .5, grit = mix(noise3(vRest * 460.), .5, smoothstep(.0007, .0022, px)), g = noise3(vRest * 150.);
    float d = k * smoothstep(.16, .92, cloud + .24 * k) * mix(.55, 1.15, grit) * mix(.80, 1.15, g);
    #ifdef SKIN
    vec3 powder = mix(vec3(.315, .285, .258), S.col, .30); d = min(d * .60, .46);
    #else
    d += k * k * .28 * smoothstep(.54, .82, noise3(vRest * vec3(170., 24., 170.))) * cloud; vec3 powder = vec3(.155, .144, .134) * (.8 + .4 * grit); d = min(d * (.62 + .30 * S.cav), .56);
    #endif
    S.col = mix(S.col, powder, d); S.rough = mix(S.rough, .82, d * .9); S.film *= 1. - .85 * d;
  }
}`
      : '',
}

export class Hurt {
  constructor(body, kit, renderer, quality) {
    this.body = body
    this.r = renderer
    this.low = quality === 'low'
    this.glsl = CHAPTERS
    this.skins = []
    this.sides = []
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1)
    this.kit = kit
    this.u = {
      uRedAt: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 9, 0, 1)) },
      uRedK: { value: [0, 0, 0, 0] },
    }
    const quad = new THREE.BufferGeometry()
    quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), 3))
    quad.setIndex([0, 1, 2, 0, 2, 3])
    this.quad = quad
    this.dry = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }',
        fragmentShader: 'void main() { gl_FragColor = vec4(0., 0., 0., .013); }',
        depthTest: false,
        depthWrite: false,
        transparent: true,
        blending: THREE.CustomBlending,
        blendEquation: THREE.AddEquation,
        blendSrc: THREE.ZeroFactor,
        blendDst: THREE.OneFactor,
        blendEquationAlpha: THREE.ReverseSubtractEquation,
        blendSrcAlpha: THREE.OneFactor,
        blendDstAlpha: THREE.OneFactor,
      }),
    )
    this.dry.frustumCulled = false
    this.clean()
  }
  clean() {
    this.red = [0, 0, 0, 0]
    this.redAge = [9, 9, 9, 9]
    this.next = 0
    this.drops = []
    this.wells = []
    this.later = []
    this.wounds = []
    this.clock = 0
    this.dryAt = 0
    this.count = 0
    this.thrown = 0
    this.wetAt = 0
    this.rnd = chance(77 + this.body.who.charCodeAt(0))
  }

  own(part) {
    const g = part.geometry,
      uv = g.attributes.uv.array,
      n = uv.length / 2
    if (!HIDE[part.kind]) return {}
    let lx = 9e9,
      ly = 9e9,
      hx = -9e9,
      hy = -9e9
    for (let i = 0; i < n; i++) {
      lx = Math.min(lx, uv[i * 2])
      hx = Math.max(hx, uv[i * 2])
      ly = Math.min(ly, uv[i * 2 + 1])
      hy = Math.max(hy, uv[i * 2 + 1])
    }
    const ox = Math.floor(lx + 1e-3),
      oy = Math.floor(ly + 1e-3),
      wear = new Float32Array(n * 2)
    for (let i = 0; i < n; i++) {
      wear[i * 2] = uv[i * 2] - ox
      wear[i * 2 + 1] = uv[i * 2 + 1] - oy
    }
    g.setAttribute('wear', new THREE.BufferAttribute(wear, 2))
    const side = { part, ...surface(g, part.twin) }
    this.skins.push(side)
    const blank = { tHurt: { value: this.kit.black }, uHurt: { value: new THREE.Vector2(1, 1) } }
    if (hx - ox > 1.01 || hy - oy > 1.01 || shared(wear, g.index.array)) return blank
    const wide = metres(g),
      size = Math.min(
        this.low ? 1024 : 2048,
        Math.max(256, 2 ** Math.round(Math.log2(wide / (part.kind === 'skin' ? 0.001 : 0.0016)))),
      ),
      target = new THREE.WebGLRenderTarget(size, size, {
        type: THREE.UnsignedByteType,
        format: THREE.RGBAFormat,
        minFilter: THREE.LinearMipmapLinearFilter,
        magFilter: THREE.LinearFilter,
        generateMipmaps: true,
        depthBuffer: false,
      })
    target.texture.anisotropy = this.low ? 1 : 4
    Object.assign(side, {
      size,
      target,
      cover: new THREE.WebGLRenderTarget(size, size, {
        type: THREE.UnsignedByteType,
        format: THREE.RedFormat,
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        depthBuffer: false,
      }),
    })
    this.sides.push(side)
    const shape = new THREE.InstancedBufferGeometry()
    shape.setAttribute('position', g.attributes.position)
    shape.setAttribute('normal', g.attributes.normal)
    shape.setAttribute('wear', g.attributes.wear)
    shape.setAttribute('shift', new THREE.InstancedBufferAttribute(new Float32Array(BLUR.flat()), 2))
    shape.instanceCount = BLUR.length
    side.index = new THREE.BufferAttribute(new g.index.array.constructor(g.index.count), 1)
    side.index.setUsage(THREE.DynamicDrawUsage)
    shape.setIndex(side.index)
    const max = {
      depthTest: false,
      depthWrite: false,
      transparent: true,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendEquation: THREE.MaxEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
    }
    side.stamp = new THREE.Mesh(
      shape,
      new THREE.ShaderMaterial({
        vertexShader: STAMP.vertex,
        fragmentShader: STAMP.fragment,
        uniforms: {
          tCover: { value: this.kit.black },
          uTexel: { value: 1 / size },
          uAt: { value: new THREE.Vector3() },
          uN: { value: new THREE.Vector3(0, 1, 0) },
          uT: { value: new THREE.Vector3(1, 0, 0) },
          uAmp: { value: new THREE.Vector4() },
          uR: { value: 0.1 },
          uSeed: { value: 0 },
          uKind: { value: 9 },
        },
        ...max,
      }),
    )
    side.stamp.frustumCulled = false
    const most = 160,
      line = new THREE.InstancedBufferGeometry()
    line.setAttribute('position', this.quad.attributes.position)
    line.setIndex(this.quad.index)
    side.at = 0
    side.ink = {}
    for (const [k, w] of [
      ['from', 4],
      ['turnIn', 4],
      ['look', 4],
      ['way', 3],
    ]) {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(most * w), w)
      a.setUsage(THREE.DynamicDrawUsage)
      line.setAttribute(k, a)
      side.ink[k] = a
    }
    side.most = most
    side.stroke = new THREE.Mesh(
      line,
      new THREE.ShaderMaterial({ vertexShader: STROKE.vertex, fragmentShader: STROKE.fragment, ...max }),
    )
    side.stroke.frustumCulled = false
    this.wipe(side)
    side.stamp.material.uniforms.tCover.value = side.cover.texture
    return { tHurt: { value: target.texture }, uHurt: { value: new THREE.Vector2(1 / size, wide / size) } }
  }
  draw(target, what, clear) {
    const r = this.r,
      old = r.getRenderTarget(),
      auto = r.autoClear,
      sh = r.shadowMap.autoUpdate,
      cc = r.getClearColor(new THREE.Color()),
      ca = r.getClearAlpha()
    r.shadowMap.autoUpdate = false
    r.autoClear = false
    r.setRenderTarget(target)
    if (clear) {
      r.setClearColor(0, 0)
      r.clear(true, false, false)
    }
    if (what) r.render(what, this.cam)
    r.setRenderTarget(old)
    r.setClearColor(cc, ca)
    r.autoClear = auto
    r.shadowMap.autoUpdate = sh
  }
  wipe(side) {
    this.draw(side.target, null, true)
    side.at = 0
    if (!side.covered) {
      side.covered = true
      const g = side.part.geometry,
        u = side.stamp.material.uniforms
      side.index.array.set(g.index.array)
      side.index.needsUpdate = true
      side.stamp.geometry.setDrawRange(0, g.index.count)
      side.stamp.geometry.instanceCount = 1
      u.uKind.value = 9
      this.draw(side.cover, side.stamp, true)
      side.stamp.geometry.instanceCount = BLUR.length
    }
  }
  stamp(kind, at, n, t, R, amp, seed = this.rnd() * 50) {
    t = sub(
      t,
      n.map((x) => x * dot(t, n)),
    )
    t = len(t) > 1e-3 ? unit(t) : unit(cross(n, Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]))
    for (const s of this.sides) {
      const p = s.p,
        ix = s.ix,
        out = s.index.array,
        r2 = (R * 1.45 + 0.012) ** 2
      let k = 0
      const near = (i) => {
        const x = p[i * 3] - at[0],
          y = p[i * 3 + 1] - at[1],
          z = p[i * 3 + 2] - at[2]
        return x * x + y * y + z * z < r2
      }
      for (let i = 0; i < ix.length; i += 3)
        if (near(ix[i]) || near(ix[i + 1]) || near(ix[i + 2])) {
          out[k++] = ix[i]
          out[k++] = ix[i + 1]
          out[k++] = ix[i + 2]
        }
      if (!k) continue
      s.index.clearUpdateRanges()
      s.index.addUpdateRange(0, k)
      s.index.needsUpdate = true
      s.stamp.geometry.setDrawRange(0, k)
      const u = s.stamp.material.uniforms
      u.uKind.value = kind
      u.uAt.value.set(...at)
      u.uN.value.set(...n)
      u.uT.value.set(...t)
      u.uR.value = R
      u.uAmp.value.set(...amp)
      u.uSeed.value = seed
      this.draw(s.target, s.stamp)
    }
  }

  now(s, v) {
    const T = this.body.pose,
      n = this.body.bones.length * 4,
      x = s.p[v * 3],
      y = s.p[v * 3 + 1],
      z = s.p[v * 3 + 2]
    let X = 0,
      Y = 0,
      Z = 0
    for (let j = 0; j < 4; j++) {
      const w = s.sw[v * 4 + j]
      if (!w) continue
      const i = s.si[v * 4 + j] * 4,
        a = T[i],
        b = T[i + 1],
        c = T[i + 2],
        d = T[i + 3],
        tx = 2 * (b * z - c * y),
        ty = 2 * (c * x - a * z),
        tz = 2 * (a * y - b * x)
      X += w * (x + d * tx + b * tz - c * ty + T[n + i])
      Y += w * (y + d * ty + c * tx - a * tz + T[n + i + 1])
      Z += w * (z + d * tz + a * ty - b * tx + T[n + i + 2])
    }
    return [X, Y, Z]
  }
  main(s, v) {
    let b = 0,
      m = -1
    for (let j = 0; j < 4; j++)
      if (s.sw[v * 4 + j] > m) {
        m = s.sw[v * 4 + j]
        b = s.si[v * 4 + j]
      }
    return b
  }
  meet(at, dir, kind) {
    const f = this.body.facing,
      g = this.body.group.position,
      x = (at[0] - g.x) * f,
      y = at[1] - g.y + (this.rnd() - 0.5) * 0.07,
      z = (at[2] || 0) - g.z + (this.rnd() - 0.4) * 0.1,
      way = dir * f
    let best = null,
      top = 1e9
    for (const s of this.skins)
      for (let v = Math.floor(this.rnd() * 4), n = s.p.length / 3; v < n; v += 4) {
        const b = this.main(s, v),
          limb = ARM.test(this.body.bones[b].ours) && kind !== 'block',
          q = this.now(s, v)
        if (limb && Math.hypot(q[0] - x, q[1] - y) > 0.07) continue
        const nr = rot(this.body.D[b], [s.n[v * 3], s.n[v * 3 + 1], s.n[v * 3 + 2]]),
          face = -nr[0] * way
        if (face < 0.05) continue
        const score =
          Math.abs(q[1] - y) * 2.2 +
          Math.abs(q[2] - z) * 1.1 +
          (q[0] - x) * way * 0.45 +
          Math.abs(q[0] - x) * 0.35 -
          nr[2] * 0.05 -
          face * 0.06
        if (score < top) {
          top = score
          best = { s, v, b, q }
        }
      }
    return (
      best && {
        ...best,
        at: [best.s.p[best.v * 3], best.s.p[best.v * 3 + 1], best.s.p[best.v * 3 + 2]],
        n: [best.s.n[best.v * 3], best.s.n[best.v * 3 + 1], best.s.n[best.v * 3 + 2]],
      }
    )
  }
  spot(s, at) {
    let k = 0,
      top = 1e9
    const p = s.p
    for (let v = 0; v < p.length / 3; v++) {
      const d = (p[v * 3] - at[0]) ** 2 + (p[v * 3 + 1] - at[1]) ** 2 + (p[v * 3 + 2] - at[2]) ** 2
      if (d < top && s.first[v] >= 0) {
        top = d
        k = v
      }
    }
    return { tri: (s.first[k] / 3) | 0, corner: s.first[k] % 3 }
  }

  blow({ at = [0, 1.3, 0], dir = 1, power = 0.5, kind = 'solid' } = {}) {
    const m = this.meet(at, dir, kind)
    if (!m) return null
    const { body, rnd } = this,
      back = qinv(body.D[m.b]),
      way = rot(back, [dir * body.facing, 0, 0]),
      head = body.bones[m.b].ours === 'head' || body.bones[m.b].ours === 'neck',
      skin = m.s.part.kind === 'skin',
      old = this.wounds.filter((w) => len(sub(w, m.at)) < 0.06).length,
      more = Math.min(1.6, 1 + old * 0.22)
    this.wounds.push(m.at)
    this.count++
    const drag = add(way, rot(back, [0, (rnd() - 0.5) * 1.2, (rnd() - 0.5) * 0.8])),
      R = (head ? 0.03 : 0.046) * (0.6 + 0.7 * power)
    this.uRed(m.at, 0.05 + 0.05 * power, clamp(0.35 + power * 0.55))
    if (kind === 'lash') {
      this.stamp(5, m.at, m.n, rot(back, [0, 0.5 + rnd(), rnd() - 0.5]), 0.13, [0.8, 0.8, 0.9, 1])
      this.well(m.s, m.at, 1 + ((rnd() * 2) | 0), 0.6)
    } else {
      const deep = clamp((0.16 + power * 0.42) * more)
      for (const [t, a] of [
        [0.05, 0.45],
        [0.4, 0.65],
        [1.0, 0.82],
        [2.2, 1],
      ])
        this.later.push({
          t: this.clock + t,
          go: (
            (s) => () =>
              this.stamp(0, m.at, m.n, drag, R, [deep * a, 0, 0, 0], s)
          )(rnd() * 50),
        })
      if (power > 0.5 && rnd() < 0.55 + 0.3 * power) this.stamp(2, m.at, m.n, drag, R * 0.8, [0.7, 0.85, 0.8, 0.9])
      const torn = skin && (head ? rnd() < 0.25 + power * 0.7 : rnd() < power * 0.5 - 0.15)
      if (torn) {
        const side = unit(cross(m.n, unit(drag))),
          c = add(
            m.at,
            side.map((x) => x * (rnd() - 0.5) * R),
          ),
          L = (head ? 0.01 : 0.016) * (0.8 + power * 0.9) * Math.min(1.35, more),
          t = add(
            side,
            unit(drag).map((x) => x * (rnd() - 0.5) * 1.4),
          )
        this.stamp(1, c, m.n, t, L, [1, 1, 1, 1])
        this.well(m.s, c, 1 + Math.round(power * 3 + rnd() * 2), 0.5 + power * 0.5)
        if (power > 0.7) this.stamp(4, c, m.n, t, L * 0.9, [0, 0, 0.55 + 0.3 * power, 1])
      }
      if (power > 0.55 && torn && this.thrown++ < 5)
        this.stamp(
          3,
          add(
            m.at,
            unit(drag).map((x) => x * R * 0.7),
          ),
          m.n,
          drag,
          R * 1.9,
          [0, 0, 1, 1],
        )
      if (head && power > 0.5 && rnd() < 0.25 + power * 0.5) this.nose(m.s, power)
    }
    return m
  }
  nose(s, power) {
    if (s.nose === undefined) {
      const h = this.body.index.get('Head'),
        P = this.body.bones[h].p
      let x = -9
      s.nose = null
      for (let v = 0; v < s.p.length / 3; v++)
        if (
          this.main(s, v) === h &&
          Math.abs(s.p[v * 3 + 2] - P[2]) < 0.012 &&
          s.p[v * 3 + 1] > P[1] - 0.02 &&
          s.p[v * 3 + 1] < P[1] + 0.12 &&
          s.p[v * 3] > x
        ) {
          x = s.p[v * 3]
          s.nose = [x, s.p[v * 3 + 1], s.p[v * 3 + 2]]
        }
    }
    if (!s.nose) return
    const k = this.rnd() < 0.5 ? 1 : -1,
      a = add(s.nose, [-0.014, -0.011, 0.0075 * k])
    this.stamp(4, a, [0.5, -0.8, 0.25 * k], [1, 0, 0], 0.0065, [0, 0, 0.95, 1])
    this.well(s, add(a, [-0.002, -0.004, 0]), 2 + Math.round(power * 2), 0.8)
  }
  uRed(at, r, k) {
    const i = this.next++ % 4
    this.u.uRedAt.value[i].set(...at, 1 / (r * r))
    this.red[i] = k
    this.redAge[i] = 0
  }
  well(s, at, drops, size) {
    if (!s.target) return
    if (!this.low || this.wells.length < 4)
      this.wells.push({
        s,
        ...this.spot(s, at),
        left: drops,
        size,
        sway: this.rnd() * 9,
        t: this.clock + 0.05 + this.rnd() * 0.2,
      })
  }

  start(s, tri, corner, size, blood, sway = this.rnd() * 9) {
    if (this.drops.length > (this.low ? 16 : 44)) return
    const b = corner === 1 ? 0.9 : 0.05,
      c = corner === 2 ? 0.9 : 0.05
    this.drops.push({ s, tri, b, c, size, blood, dir: null, sway, rest: 0, gone: 0 })
  }
  run(d, way) {
    const { s } = d,
      ix = s.ix
    let left = way,
      last = -1
    for (let round = 0; round < 9 && left > 1e-6; round++) {
      const t = d.tri * 3,
        A = this.now(s, ix[t]),
        B = this.now(s, ix[t + 1]),
        C = this.now(s, ix[t + 2]),
        e1 = sub(B, A),
        e2 = sub(C, A),
        n = unit(cross(e1, e2))
      let down = [n[1] * n[0], n[1] * n[1] - 1, n[1] * n[2]]
      const steep = len(down)
      if (steep < 0.12) {
        d.size -= 0.02
        return
      }
      down = down.map((x) => x / steep)
      let go = down
      const piece = Math.min(left, 0.002)
      if (d.dir) {
        const k = Math.min(1, piece / 0.004),
          h = d.dir.map((x, i) => x * (1 - k) + down[i] * k),
          o = dot(h, n),
          f = sub(
            h,
            n.map((x) => x * o),
          )
        if (len(f) > 0.05) go = unit(f)
      }
      const straight = go,
        sideways = cross(n, go),
        sway = Math.sin(d.gone * 80 + d.sway) * 0.16 + Math.sin(d.gone * 210 + d.sway * 3) * 0.13
      go = unit(
        add(
          go,
          sideways.map((x) => x * sway),
        ),
      )
      const a11 = dot(e1, e1),
        a12 = dot(e1, e2),
        a22 = dot(e2, e2),
        r1 = dot(go, e1),
        r2 = dot(go, e2),
        det = a11 * a22 - a12 * a12
      if (!(det > 1e-14)) {
        d.size = 0
        return
      }
      let vb = (r1 * a22 - r2 * a12) / det,
        vc = (r2 * a11 - r1 * a12) / det,
        va = -vb - vc,
        most = piece,
        edge = -1
      const wa = 1 - d.b - d.c
      if (vc < 0 && -d.c / vc < most) {
        most = -d.c / vc
        edge = 0
      }
      if (va < 0 && -wa / va < most) {
        most = -wa / va
        edge = 1
      }
      if (vb < 0 && -d.b / vb < most) {
        most = -d.b / vb
        edge = 2
      }
      most = Math.max(0, most)
      if (edge >= 0 && edge === last && most < 1e-5) {
        const u = t + edge,
          w = t + ((edge + 1) % 3),
          U = this.now(s, ix[u]),
          W = this.now(s, ix[w]),
          l = len(sub(W, U)) || 1e-6,
          down2 = W[1] < U[1],
          bary = [1 - d.b - d.c, d.b, d.c],
          share = clamp(bary[(edge + 1) % 3] + ((down2 ? 1 : -1) * piece) / l, 0.02, 0.98)
        bary[(edge + 1) % 3] = share
        bary[edge] = 1 - share
        bary[(edge + 2) % 3] = 0
        const was = [d.b, d.c]
        d.b = bary[1]
        d.c = bary[2]
        this.line(d, was)
        left -= piece
        d.gone += piece
        d.dir = unit(sub(down2 ? W : U, down2 ? U : W))
        last = -1
        if (share <= 0.02 || share >= 0.98) {
          d.b = d.b * 0.94 + 0.02
          d.c = d.c * 0.94 + 0.02
        }
        continue
      }
      const was = [d.b, d.c]
      d.b = Math.max(0, d.b + vb * most)
      d.c = Math.max(0, d.c + vc * most)
      this.line(d, was)
      left -= most
      d.gone += most
      d.dir = straight
      last = -1
      if (edge >= 0) {
        const to = s.near[t + edge]
        if (to < 0) {
          d.size = 0
          return
        }
        const bary = [1 - d.b - d.c, d.b, d.c],
          share = clamp(bary[(edge + 1) % 3]),
          k = to % 3,
          fresh = [0, 0, 0]
        d.tri = (to / 3) | 0
        fresh[k] = share
        fresh[(k + 1) % 3] = 1 - share
        d.b = fresh[1]
        d.c = fresh[2]
        last = k
      }
    }
  }
  line(d, was, size = d.size) {
    const { s } = d
    if (s.at >= s.most) return
    const t = d.tri * 3,
      F = s.frame(d.tri),
      at = (b, c) => [F.x1 * b + F.x2 * c, F.y2 * c],
      a = at(...was),
      b = at(d.b, d.c),
      X = b[0] - a[0],
      Y = b[1] - a[1],
      l = Math.hypot(X, Y),
      k = s.at++,
      I = s.ink,
      [ua, ub, uc] = [s.ix[t], s.ix[t + 1], s.ix[t + 2]],
      w = s.wear,
      u = w[ua * 2] + (w[ub * 2] - w[ua * 2]) * was[0] + (w[uc * 2] - w[ua * 2]) * was[1],
      v = w[ua * 2 + 1] + (w[ub * 2 + 1] - w[ua * 2 + 1]) * was[0] + (w[uc * 2 + 1] - w[ua * 2 + 1]) * was[1]
    I.from.setXYZW(k, u, v, 0, 0)
    I.turnIn.setXYZW(k, ...F.m)
    I.way.setXYZ(k, l > 1e-7 ? X / l : 1, l > 1e-7 ? Y / l : 0, l)
    const wide = 0.8 + 0.35 * Math.sin(d.gone * 140 + d.sway * 5)
    if (d.blood) I.look.setXYZW(k, (0.0005 + 0.0011 * size) * wide, (0.26 + 0.34 * size) * (0.8 + 0.2 * wide), 1, 0)
    else I.look.setXYZW(k, (0.0006 + 0.0009 * size) * wide, 0, 0.3 + 0.18 * size, 0)
  }

  dust(time) {
    const { P, D, bones, pose } = this.body,
      row = bones.length * 12
    for (let i = 0; i < bones.length; i++) {
      const r = LIES[(bones[i].helper ? bones[bones[i].up] : bones[i]).name.replace(/_[rl]$/, '')]
      if (!r || P[i][1] > r) continue
      const w = rot(qinv(D[i]), [0, -1, 0]),
        o = row + i * 4,
        k = pose[o + 3] > 0 ? Math.min(1, time * 6) : 1
      for (let c = 0; c < 3; c++) pose[o + c] += (w[c] - pose[o + c]) * k
      pose[o + 3] = Math.max(pose[o + 3], Math.min(bones[i].name === 'Head' ? 0.4 : 0.8, pose[o + 3] + time * 0.9))
    }
  }
  update(dt, real) {
    const time = dt > 0 ? dt : real * 0.25,
      { body } = this
    this.dust(time)
    if (!this.sides.length) return
    this.clock += time
    const sweat = body.u.uSweat.value
    for (let i = 0; i < 4; i++) {
      this.redAge[i] += time
      this.u.uRedK.value[i] = this.red[i] * smooth(0, 0.12, this.redAge[i]) * Math.exp(-this.redAge[i] / 7)
    }
    for (let i = this.later.length - 1; i >= 0; i--)
      if (this.later[i].t <= this.clock) {
        this.later[i].go()
        this.later.splice(i, 1)
      }
    for (const w of this.wells)
      if (w.t <= this.clock && w.left > 0) {
        w.left--
        w.t = this.clock + 0.25 + this.rnd() * 1.1 * (3 - w.size)
        this.start(
          w.s,
          w.tri,
          w.corner,
          w.size * (0.6 + 0.5 * this.rnd()),
          true,
          w.sway + (this.rnd() < 0.7 ? 0.25 * this.rnd() : 3 * this.rnd()),
        )
      }
    this.wells = this.wells.filter((w) => w.left > 0)
    if (sweat > 0.3 && (this.wetAt -= time) < 0) {
      this.wetAt = (0.25 + this.rnd() * 0.5) / (sweat * sweat)
      const s = this.sides[0],
        v = Math.floor(this.rnd() * (s.p.length / 3)),
        h = this.body.bones[this.main(s, v)].ours
      if (s.first[v] >= 0 && /head|neck|chest|spine|waist|arm/.test(h))
        this.start(s, (s.first[v] / 3) | 0, s.first[v] % 3, 0.35 + 0.6 * this.rnd(), false)
    }
    for (const d of this.drops) {
      if (d.rest > 0) {
        d.rest -= time
        continue
      }
      if (this.rnd() < time * 0.9) d.rest = 0.15 + this.rnd() * 0.7
      const go = (d.blood ? 0.07 : 0.15) * d.size * (0.35 + 0.9 * Math.abs(Math.sin(d.gone * 60 + d.sway))) * time
      this.run(d, Math.min(go, 0.02))
      d.size -= go * (d.blood ? 3.2 : 4.5)
      if (d.size < 0.16) {
        if (d.size > 0) {
          d.size = 0.55
          this.line(d, [d.b, d.c], 0.9)
        }
        d.size = 0
      }
    }
    this.drops = this.drops.filter((d) => d.size > 0)
    for (const s of this.sides)
      if (s.at > 0) {
        for (const a of Object.values(s.ink)) {
          a.clearUpdateRanges()
          a.addUpdateRange(0, s.at * a.itemSize)
          a.needsUpdate = true
        }
        s.stroke.geometry.instanceCount = s.at
        this.draw(s.target, s.stroke)
        s.at = 0
        s.used = true
      }
    if (this.clock - this.dryAt > 0.6) {
      this.dryAt = this.clock
      if (this.count || sweat > 0.3) for (const s of this.sides) this.draw(s.target, this.dry)
    }
  }
  reset(keep) {
    if (keep) {
      this.drops = []
      this.wells = []
      return
    }
    const dirty = this.count || this.drops.length || this.clock > 0
    this.clean()
    this.body.pose.fill(0, this.body.bones.length * 12)
    if (dirty) for (const s of this.sides) this.wipe(s)
  }
  warm(on) {
    if (on)
      for (const s of this.sides) {
        s.index.array.set(s.part.geometry.index.array.subarray(0, 3))
        s.index.clearUpdateRanges()
        s.index.addUpdateRange(0, 3)
        s.index.needsUpdate = true
        s.stamp.geometry.setDrawRange(0, 3)
        s.stamp.material.uniforms.uKind.value = 0
        s.stamp.material.uniforms.uAmp.value.set(0, 0, 0, 0)
        this.draw(s.target, s.stamp)
        s.stroke.geometry.instanceCount = 1
        this.draw(s.target, s.stroke)
        this.draw(s.target, this.dry)
        this.draw(s.target, null, true)
      }
  }
  dispose() {
    for (const s of this.sides) {
      s.target.dispose()
      s.cover.dispose()
      s.stamp.geometry.dispose()
      s.stamp.material.dispose()
      s.stroke.geometry.dispose()
      s.stroke.material.dispose()
    }
    this.dry.geometry.dispose()
    this.dry.material.dispose()
    this.quad.dispose()
  }
}

function metres(g) {
  const p = g.attributes.position.array,
    t = g.attributes.wear.array,
    ix = g.index.array
  let a = 0,
    b = 0
  for (let i = 0; i < ix.length; i += 3) {
    const x = ix[i] * 3,
      y = ix[i + 1] * 3,
      z = ix[i + 2] * 3,
      u = ix[i] * 2,
      v = ix[i + 1] * 2,
      w = ix[i + 2] * 2
    a += len(
      cross(
        [p[y] - p[x], p[y + 1] - p[x + 1], p[y + 2] - p[x + 2]],
        [p[z] - p[x], p[z + 1] - p[x + 1], p[z + 2] - p[x + 2]],
      ),
    )
    b += Math.abs((t[v] - t[u]) * (t[w + 1] - t[u + 1]) - (t[w] - t[u]) * (t[v + 1] - t[u + 1]))
  }
  return b > 1e-9 ? Math.sqrt(a / b) : 1
}
function shared(t, ix, n = 192) {
  const seen = new Uint8Array(n * n)
  let once = 0,
    twice = 0
  for (let i = 0; i < ix.length; i += 3) {
    const a = ix[i] * 2,
      b = ix[i + 1] * 2,
      c = ix[i + 2] * 2,
      ax = t[a] * n,
      ay = t[a + 1] * n,
      bx = t[b] * n,
      by = t[b + 1] * n,
      cx = t[c] * n,
      cy = t[c + 1] * n,
      det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if (Math.abs(det) < 1e-9) continue
    for (let y = Math.max(0, Math.floor(Math.min(ay, by, cy))); y < Math.min(n, Math.max(ay, by, cy)); y++)
      for (let x = Math.max(0, Math.floor(Math.min(ax, bx, cx))); x < Math.min(n, Math.max(ax, bx, cx)); x++) {
        const X = x + 0.5,
          Y = y + 0.5,
          u = ((by - cy) * (X - cx) + (cx - bx) * (Y - cy)) / det,
          v = ((cy - ay) * (X - cx) + (ax - cx) * (Y - cy)) / det
        if (u < 0 || v < 0 || u + v >= 1) continue
        if (seen[y * n + x]++) twice++
        else once++
      }
  }
  return twice > once * 0.12
}
function surface(g, { id, count }) {
  const ix = g.index.array,
    near = new Int32Array(ix.length).fill(-1),
    edges = new Map(),
    p = g.attributes.position.array,
    wear = g.attributes.wear.array,
    first = new Int32Array(p.length / 3).fill(-1),
    frames = new Map()
  for (let i = 0; i < ix.length; i++) {
    const t = i - (i % 3),
      a = id[ix[i]],
      b = id[ix[t + ((i + 1) % 3)]]
    edges.set(a * count + b, i)
    if (first[ix[i]] < 0) first[ix[i]] = i
  }
  for (let i = 0; i < ix.length; i++) {
    const t = i - (i % 3),
      j = edges.get(id[ix[t + ((i + 1) % 3)]] * count + id[ix[i]])
    if (j !== undefined) near[i] = j
  }
  const frame = (t) => {
    let F = frames.get(t)
    if (F) return F
    const [a, b, c] = [ix[t * 3], ix[t * 3 + 1], ix[t * 3 + 2]],
      at = (i) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]],
      e1 = sub(at(b), at(a)),
      e2 = sub(at(c), at(a)),
      x1 = len(e1) || 1e-6,
      x = e1.map((v) => v / x1),
      x2 = dot(e2, x),
      y2 =
        len(
          sub(
            e2,
            x.map((v) => v * x2),
          ),
        ) || 1e-6
    const ux = (wear[b * 2] - wear[a * 2]) / x1,
      vx = (wear[b * 2 + 1] - wear[a * 2 + 1]) / x1,
      uy = (wear[c * 2] - wear[a * 2] - ux * x2) / y2,
      vy = (wear[c * 2 + 1] - wear[a * 2 + 1] - vx * x2) / y2
    F = { x1, x2, y2, m: [ux, vx, uy, vy] }
    frames.set(t, F)
    return F
  }
  return {
    ix,
    near,
    p,
    wear,
    first,
    frame,
    n: g.attributes.normal.array,
    si: g.attributes.skinIndex.array,
    sw: g.attributes.skinWeight.array,
  }
}
