import type { Uniforms } from '../../uniforms.ts'
import type { BufferGeometry, Mesh, OrthographicCamera, Vector4 } from 'three'
import type { Kit } from './kit.ts'
import type { Chance, Vec3 } from '../../math.ts'
import type { MocapBody } from '../mixamo.ts'
import type { Fighter } from '../create.ts'
import * as THREE from 'three'
import type { Chapter } from './glsl.ts'
import { requiredJoint } from './joints.ts'
import { indices, type BodyPart } from './load.ts'
import { metres, surface, shared, type Skin } from './wound-surface.ts'
import { BLUR, paint, painted, type Painted } from './wound-paint.ts'
import { add, sub, rot, qinv, dot, cross, unit, len, clamp, smooth, chance } from '../../math.ts'

const LIES: Record<string, number> = {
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
  HIDE: Record<string, number> = { skin: 1, cloth: 1, leather: 1 }
const own = (kind: string) => (HIDE[kind] ? 1 : 0)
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
} satisfies Chapter

interface Drop {
  s: Painted
  tri: number
  b: number
  c: number
  size: number
  blood: boolean
  dir: number[] | null
  sway: number
  rest: number
  gone: number
}

interface Well {
  s: Painted
  tri: number
  corner: number
  left: number
  size: number
  sway: number
  t: number
}

export interface Blow {
  at?: number[]
  dir?: number
  power?: number
  kind?: string
}
interface Strike {
  s: Skin
  v: number
  b: number
  q: Vec3
  at: Vec3
  n: Vec3
}

export class Hurt {
  declare body: MocapBody | Fighter
  declare dryAt: number
  declare low: boolean
  declare glsl: typeof CHAPTERS
  declare cam: OrthographicCamera
  declare u: { uRedAt: { value: Vector4[] }; uRedK: { value: number[] } }
  declare quad: BufferGeometry
  declare dry: Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  declare red: number[]
  declare redAge: number[]
  declare next: number
  declare clock: number
  declare count: number
  declare thrown: number
  declare wetAt: number
  declare rnd: Chance
  declare r: THREE.WebGLRenderer
  declare kit: Kit
  declare skins: Skin[]
  declare sides: Painted[]
  declare drops: Drop[]
  declare wells: Well[]
  declare later: { t: number; go(): void }[]
  declare wounds: Vec3[]
  constructor(body: MocapBody | Fighter, kit: Kit, renderer: THREE.WebGLRenderer, quality: string) {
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
  clean(): void {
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

  own(part: BodyPart): Uniforms {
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
    if (hx - ox > 1.01 || hy - oy > 1.01 || shared(wear, side.ix)) return blank
    const wide = metres(g),
      size = Math.min(
        this.low ? 1024 : 2048,
        Math.max(256, 2 ** Math.round(Math.log2(wide / (part.kind === 'skin' ? 0.001 : 0.0016)))),
      ),
      tHurt: THREE.IUniform<THREE.Texture> = { value: this.kit.black }
    const layer = paint(side, size, tHurt, this.quad, this.kit.black)
    this.sides.push(layer)
    return { tHurt, uHurt: { value: new THREE.Vector2(1 / size, wide / size) } }
  }
  ready(side: Painted): THREE.WebGLRenderTarget {
    if (side.target) return side.target
    const target = new THREE.WebGLRenderTarget(side.size, side.size, {
      type: THREE.UnsignedByteType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: true,
      depthBuffer: false,
    })
    target.texture.anisotropy = this.low ? 1 : 4
    const cover = new THREE.WebGLRenderTarget(side.size, side.size, {
      type: THREE.UnsignedByteType,
      format: THREE.RedFormat,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: false,
    })
    side.target = target
    side.cover = cover
    side.uniforms.tCover.value = cover.texture
    side.tHurt.value = target.texture
    this.draw(target, null, true)
    this.bakeCover(side, cover)
    return target
  }
  bakeCover(side: Painted, cover: THREE.WebGLRenderTarget): void {
    if (side.covered) return
    side.covered = true
    const g = side.part.geometry,
      u = side.uniforms
    side.index.array.set(indices(g))
    side.index.needsUpdate = true
    side.stamp.geometry.setDrawRange(0, side.index.count)
    side.stamp.geometry.instanceCount = 1
    u.uKind.value = 9
    this.draw(cover, side.stamp, true)
    side.stamp.geometry.instanceCount = BLUR.length
  }
  draw(target: THREE.WebGLRenderTarget, what: Mesh | null, clear?: boolean): void {
    const r = this.r,
      old = r.getRenderTarget(),
      auto = r.autoClear,
      sh = r.shadowMap.autoUpdate,
      cc = r.getClearColor(new THREE.Color()),
      ca = r.getClearAlpha()
    r.shadowMap.autoUpdate = false
    r.autoClear = false
    try {
      r.setRenderTarget(target)
      if (clear) {
        r.setClearColor(0, 0)
        r.clear(true, false, false)
      }
      if (what) r.render(what, this.cam)
    } finally {
      r.setRenderTarget(old)
      r.setClearColor(cc, ca)
      r.autoClear = auto
      r.shadowMap.autoUpdate = sh
    }
  }
  wipe(side: Painted): void {
    side.at = 0
    side.used = false
    if (!side.target) return
    this.draw(side.target, null, true)
    if (side.cover) this.bakeCover(side, side.cover)
  }
  stamp(kind: number, at: Vec3, n: number[], t: number[], R: number, amp: number[], seed = this.rnd() * 50): void {
    t = sub(
      t,
      n.map((x: number) => x * dot(t, n)),
    )
    t = len(t) > 1e-3 ? unit(t) : unit(cross(n, Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]))
    for (const s of this.sides) {
      const p = s.p,
        ix = s.ix,
        out = s.index.array,
        r2 = (R * 1.45 + 0.012) ** 2
      let k = 0
      const near = (i: number) => {
        const x = p[i * 3] - at[0],
          y = p[i * 3 + 1] - at[1],
          z = p[i * 3 + 2] - at[2]
        return x * x + y * y + z * z < r2
      }
      if (!s.target) {
        let hit = false
        for (let i = 0; i < ix.length; i += 3)
          if (near(ix[i]) || near(ix[i + 1]) || near(ix[i + 2])) {
            hit = true
            break
          }
        if (!hit) continue
        this.ready(s)
      }
      for (let i = 0; i < ix.length; i += 3)
        if (near(ix[i]) || near(ix[i + 1]) || near(ix[i + 2])) {
          out[k++] = ix[i]
          out[k++] = ix[i + 1]
          out[k++] = ix[i + 2]
        }
      if (!k || !s.target) continue
      s.index.clearUpdateRanges()
      s.index.addUpdateRange(0, k)
      s.index.needsUpdate = true
      s.stamp.geometry.setDrawRange(0, k)
      const u = s.uniforms
      u.uKind.value = kind
      u.uAt.value.set(...at)
      u.uN.value.fromArray(n)
      u.uT.value.fromArray(t)
      u.uR.value = R
      u.uAmp.value.fromArray(amp)
      u.uSeed.value = seed
      this.draw(s.target, s.stamp)
      s.used = true
    }
  }

  now(s: Skin, v: number): Vec3 {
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
  main(s: Skin, v: number): number {
    let b = 0,
      m = -1
    for (let j = 0; j < 4; j++)
      if (s.sw[v * 4 + j] > m) {
        m = s.sw[v * 4 + j]
        b = s.si[v * 4 + j]
      }
    return b
  }
  meet(at: number[], dir: number, kind: string): Strike | null {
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
          limb = ARM.test(this.body.bones[b].ours ?? '') && kind !== 'block',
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
  spot(s: Skin, at: Vec3): Pick<Well, 'tri' | 'corner'> {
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

  blow({ at = [0, 1.3, 0], dir = 1, power = 0.5, kind = 'solid' }: Blow = {}): Strike | null {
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
            (s: number) => () =>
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
  nose(s: Skin, power: number): void {
    if (s.nose === undefined) {
      const h = requiredJoint(this.body.index, 'Head'),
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
  uRed(at: Vec3, r: number, k: number): void {
    const i = this.next++ % 4
    this.u.uRedAt.value[i].set(...at, 1 / (r * r))
    this.red[i] = k
    this.redAge[i] = 0
  }
  well(s: Skin, at: Vec3, drops: number, size: number): void {
    if (!painted(s)) return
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

  start(s: Painted, tri: number, corner: number, size: number, blood: boolean, sway = this.rnd() * 9): void {
    if (this.drops.length > (this.low ? 16 : 44)) return
    const b = corner === 1 ? 0.9 : 0.05,
      c = corner === 2 ? 0.9 : 0.05
    this.drops.push({ s, tri, b, c, size, blood, dir: null, sway, rest: 0, gone: 0 })
  }
  run(d: Drop, way: number): void {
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
          h = d.dir.map((x: number, i) => x * (1 - k) + down[i] * k),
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
      const vb = (r1 * a22 - r2 * a12) / det,
        vc = (r2 * a11 - r1 * a12) / det,
        va = -vb - vc
      let most = piece,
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
  line(d: Drop, was: number[], size = d.size): void {
    const { s } = d
    if (s.at >= s.most) return
    const t = d.tri * 3,
      F = s.frame(d.tri),
      at = (b: number, c: number) => [F.x1 * b + F.x2 * c, F.y2 * c],
      a = at(was[0], was[1]),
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

  dust(time: number): void {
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
  update(dt: number, real: number): void {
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
      if (s.first[v] >= 0 && /head|neck|chest|spine|waist|arm/.test(h ?? ''))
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
        const target = this.ready(s)
        for (const a of Object.values(s.ink)) {
          a.clearUpdateRanges()
          a.addUpdateRange(0, s.at * a.itemSize)
          a.needsUpdate = true
        }
        s.stroke.geometry.instanceCount = s.at
        this.draw(target, s.stroke)
        s.at = 0
        s.used = true
      }
    if (this.clock - this.dryAt > 0.6) {
      this.dryAt = this.clock
      if (this.count || sweat > 0.3) for (const s of this.sides) if (s.used && s.target) this.draw(s.target, this.dry)
    }
  }
  reset(keep = false): void {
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
  warm(on: boolean): void {
    if (!on || !this.sides.length) return
    const temp = new THREE.WebGLRenderTarget(4, 4, {
      type: THREE.UnsignedByteType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
    })
    try {
      for (const s of this.sides) {
        s.index.array.set(indices(s.part.geometry).subarray(0, 3))
        s.index.clearUpdateRanges()
        s.index.addUpdateRange(0, 3)
        s.index.needsUpdate = true
        s.stamp.geometry.setDrawRange(0, 3)
        s.uniforms.uKind.value = 0
        s.uniforms.uAmp.value.set(0, 0, 0, 0)
        this.draw(temp, s.stamp)
        s.stroke.geometry.instanceCount = 1
        this.draw(temp, s.stroke)
        this.draw(temp, this.dry)
      }
    } finally {
      temp.dispose()
    }
  }
  dispose(): void {
    for (const s of this.sides) {
      s.target?.dispose()
      s.cover?.dispose()
      s.target = null
      s.cover = null
      s.tHurt.value = this.kit.black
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
