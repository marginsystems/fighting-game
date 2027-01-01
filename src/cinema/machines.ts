import type { Group, InstancedMesh, MeshStandardMaterial, ShaderMaterial } from 'three'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Scene } from './scene.ts'
import type { Vec3 } from '../math.ts'
import type { BufferGeometry, Mesh } from 'three'
export { clearing } from './clearing.ts'

interface Iron {
  color?: number
  rough?: number
  metal?: number
  rust?: number
  cast?: number
  scale?: number
  heat?: number
}

const NOISE = `
float mh(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float mn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(mh(i), mh(i + vec3(1,0,0)), f.x), mix(mh(i + vec3(0,1,0)), mh(i + vec3(1,1,0)), f.x), f.y), mix(mix(mh(i + vec3(0,0,1)), mh(i + vec3(1,0,1)), f.x), mix(mh(i + vec3(0,1,1)), mh(i + vec3(1,1,1)), f.x), f.y), f.z); }
float mf(vec3 p) { return mn(p) * .55 + mn(p * 2.3 + 7.1) * .28 + mn(p * 5.1 + 3.7) * .17; }`
function iron({
  color = 0x55534f,
  rough = 0.5,
  metal = 0.85,
  rust = 0.3,
  cast = 1,
  scale = 1,
  heat = 0,
}: Iron = {}): MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }),
    u = (m.userData.u = {
      uRust: { value: rust },
      uHeat: { value: heat },
      uCast: { value: cast },
      uSize: { value: scale },
    })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vOre;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvOre = position;\n#ifdef USE_INSTANCING\nvOre += instanceMatrix[3].xyz;\n#endif',
      )
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vOre; uniform float uRust, uHeat, uCast, uSize;${NOISE}\nfloat ore(vec3 p) { return mn(p * 46.) * .5 + mn(p * 120.) * .3 + mf(p * 9.) * .9; }`,
      )
      .replace(
        '#include <color_fragment>',
        '#include <color_fragment>\nvec3 op = vOre * uSize; float big = mf(op * 1.7), mid = mf(op * 7.), dots = mn(op * 60.), eaten = smoothstep(.60 - uRust * .34, .74 - uRust * .2, big * .6 + mid * .4) * uRust; diffuseColor.rgb *= .62 + .62 * mid; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.20, .092, .045) * (.5 + dots), clamp(eaten * 1.3, 0., .92)); float oil = smoothstep(.56, .70, mf(op * 2.6 + 11.)); diffuseColor.rgb *= 1. - oil * .55;',
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (mid - .5) * .5 + eaten * .4 - oil * .22, .16, 1.);',
      )
      .replace(
        '#include <metalnessmap_fragment>',
        '#include <metalnessmap_fragment>\nmetalnessFactor *= 1. - eaten * .85;',
      )
      .replace(
        '#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\n{ float h = ore(op) * uCast * .0011 / uSize; vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1), hx = dFdx(h), hy = dFdy(h); vec3 g = sign(det) * (hx * r1 + hy * r2); normal = normalize(abs(det) * normal - g); }',
      )
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n{ float q = clamp(uHeat * 1.45 - (1. - mid) * .5, 0., 1.5); totalEmissiveRadiance += vec3(3.2, .55, .06) * q * q * q + vec3(1.8, 1.2, .4) * max(q - .95, 0.) * 3.; }',
      )
  }
  m.customProgramCacheKey = () => 'iron'
  return m
}
const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0, r = 0.012) =>
  new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)).translate(x, y, z)
const rod = (r: number, l: number, x: number, y: number, z: number, axis = 'y', r2 = r, seg = 28) => {
  const g = new THREE.CylinderGeometry(r2, r, l, seg)
  if (axis === 'x') g.rotateZ(-Math.PI / 2)
  if (axis === 'z') g.rotateX(Math.PI / 2)
  return g.translate(x, y, z)
}
const dome = (r: number, x: number, y: number, z: number, axis = 'x', way = -1) => {
  const g = new THREE.SphereGeometry(r, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.62, 1)
  if (axis === 'x') g.rotateZ((-way * Math.PI) / 2)
  if (axis === 'z') g.rotateX((way * Math.PI) / 2)
  return g.translate(x, y, z)
}
const join = (list: BufferGeometry[]) =>
  mergeGeometries(
    list.map((g) => {
      const q = g.index ? g.toNonIndexed() : g
      for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k)
      return q
    }),
    false,
  )
const part = (geos: BufferGeometry | BufferGeometry[], mat: MeshStandardMaterial) => {
  const m = new THREE.Mesh(Array.isArray(geos) ? join(geos) : geos, mat)
  m.castShadow = m.receiveShadow = true
  return m
}

export class Pedal {
  declare leaf: Mesh
  declare foot: number
  declare group: Group
  constructor() {
    const bright = iron({ color: 0x7d7a74, rough: 0.34, rust: 0.2, cast: 0.7 }),
      dark = iron({ color: 0x43413e, rough: 0.62, rust: 0.5, cast: 1.6 })
    this.group = new THREE.Group()
    this.group.visible = false
    this.group.name = 'pedal'
    this.leaf = part(
      [
        box(0.3, 0.032, 0.17, 0, 0.0, -0.02, 0.012),
        ...[-0.1, -0.05, 0, 0.05, 0.1].map((x) => box(0.014, 0.012, 0.15, x, 0.02, -0.02, 0.003)),
        box(0.05, 0.035, 0.16, 0, -0.004, -0.17, 0.01),
      ],
      bright,
    )
    this.leaf.position.set(0, 0.13, 0.1)
    this.group.add(
      this.leaf,
      part(
        [
          box(0.46, 0.03, 0.56, 0, 0.015, 0, 0.008),
          box(0.05, 0.15, 0.06, 0.14, 0.09, -0.15, 0.01),
          box(0.05, 0.15, 0.06, -0.14, 0.09, -0.15, 0.01),
          rod(0.016, 0.34, 0, 0.13, -0.15, 'x', 0.016, 14),
          rod(0.014, 1.6, 0, 0.06, -0.95, 'z', 0.014, 12),
          ...[
            [-0.19, 0.24],
            [0.19, 0.24],
            [-0.19, -0.24],
            [0.19, -0.24],
          ].map(([x, z]) => dome(0.016, x, 0.03, z, 'y', 1)),
        ],
        dark,
      ),
    )
    this.press(0)
  }
  press(k: number): void {
    this.foot = k
    this.leaf.rotation.x = 0.3 - k * 0.34
    this.leaf.position.y = 0.125 - k * 0.055
  }
}

export class Hammer {
  declare frame: Mesh
  declare block: Mesh
  declare die: Mesh
  declare ram: Mesh
  declare pedal: Mesh
  declare group: Group
  declare at: number[]
  declare anvil: number
  declare top: number
  declare y: number
  declare v: number
  declare falling: boolean
  declare foot: number
  declare bright: MeshStandardMaterial
  constructor({ at = [0, 0, 0], anvil = 0.72, top = 1.55 }: { at?: Vec3; anvil?: number; top?: number } = {}) {
    this.group = new THREE.Group()
    this.group.visible = false
    this.group.name = 'hammer'
    this.group.position.set(...at)
    this.at = at
    this.anvil = anvil
    this.top = top
    this.y = top
    this.v = 0
    this.falling = false
    this.foot = 0
    const dark = iron({ color: 0x43413e, rough: 0.62, rust: 0.45, cast: 1.6 }),
      bright = (this.bright = iron({ color: 0x7d7a74, rough: 0.34, rust: 0.18, cast: 0.7 })),
      P = [],
      W = 0.86
    for (const e of [1, -1]) {
      P.push(
        box(0.3, 3.9, 0.42, e * W, 1.95, 0, 0.035),
        box(0.1, 3.0, 0.2, e * (W - 0.19), 2.2, 0, 0.012),
        box(0.62, 0.22, 0.74, e * W, 0.11, 0, 0.03),
      )
      for (let i = 0; i < 6; i++)
        for (const z of [0.13, -0.13])
          P.push(
            dome(0.028, e * W + z * 0.6, 0.9 + i * 0.52, 0.21, 'z', 1),
            dome(0.028, e * W + z * 0.6, 0.9 + i * 0.52, -0.21, 'z', -1),
          )
      for (const z of [0.24, -0.24])
        for (const x of [0.18, -0.18]) P.push(rod(0.036, 0.06, e * W + x, 0.25, z, 'y', 0.036, 6))
    }
    P.push(
      box(2.3, 0.42, 0.62, 0, 3.98, 0, 0.05),
      rod(0.24, 0.9, 0, 4.6, 0, 'y', 0.24, 36),
      rod(0.29, 0.1, 0, 4.22, 0, 'y', 0.29, 36),
      rod(0.29, 0.1, 0, 5.02, 0, 'y', 0.29, 36),
    )
    this.frame = part(P, dark)
    const A = [box(1.02, anvil - 0.16, 0.92, 0, (anvil - 0.16) / 2, 0, 0.04), box(1.18, 0.16, 1.06, 0, 0.08, 0, 0.03)]
    this.block = part(A, dark)
    this.die = part([box(0.92, 0.16, 0.8, 0, anvil - 0.08, 0, 0.018)], bright)
    const R = [
      box(1.24, 0.62, 0.74, 0, 0.52, 0, 0.03),
      box(0.96, 0.22, 0.8, 0, 0.11, 0, 0.02),
      box(0.2, 0.52, 0.52, 0.68, 0.52, 0, 0.02),
      box(0.2, 0.52, 0.52, -0.68, 0.52, 0, 0.02),
      rod(0.075, 2.6, 0, 2.1, 0, 'y', 0.075, 24),
    ]
    for (const e of [1, -1])
      for (let i = 0; i < 4; i++) R.push(rod(0.034, 0.05, -0.42 + i * 0.28, 0.6, e * 0.385, 'z', 0.034, 6))
    this.ram = part(R, bright)
    this.pedal = part(
      [
        box(0.3, 0.035, 0.17, 0, 0.02, 0, 0.012),
        box(0.035, 0.035, 0.5, 0.0, 0.0, -0.3, 0.01),
        ...[-0.09, -0.03, 0.03, 0.09].map((x) => box(0.012, 0.012, 0.15, x, 0.042, 0, 0.003)),
      ],
      bright,
    )
    this.pedal.position.set(-1.02, 0.17, 0.74)
    this.group.add(this.frame, this.block, this.die, this.ram, this.pedal)
    this.place()
  }
  place(): void {
    this.ram.position.y = this.anvil + Math.max(0, this.y)
    this.pedal.rotation.z = 0
    this.pedal.position.y = 0.17 - this.foot * 0.075
    this.pedal.rotation.x = -this.foot * 0.12
  }
  raise(k = 1): void {
    this.y = this.top * k
    this.v = 0
    this.falling = false
    this.place()
  }
  drop(): void {
    if (!this.falling) {
      this.falling = true
      this.v = 0
    }
  }
  update(dt: number, stop = 0): number {
    if (this.falling && dt > 0) {
      this.v -= 26 * dt
      this.y += this.v * dt
      if (this.y < stop) {
        this.y = stop
        const hit = this.v
        this.v = Math.abs(hit) > 1.2 ? -hit * 0.1 : 0
        if (this.v === 0) this.falling = false
        this.place()
        return hit
      }
    }
    this.place()
    return 0
  }
}

const glassUniforms = (size: number) => ({
  uT: { value: 0 },
  uK: { value: 1 },
  uHand: { value: [new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0)] },
  uHead: { value: new THREE.Vector4(0, 0, 0.5, 0) },
  uSoot: { value: 0 },
  uR: { value: size },
})
const glass = (uniforms: ReturnType<typeof glassUniforms>) =>
  new THREE.ShaderMaterial({
    uniforms,
    vertexShader:
      'varying vec2 v; void main() { v = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 v; uniform float uT, uK, uSoot, uR; uniform vec4 uHand[2], uHead;${NOISE}
      float cap(vec2 p, vec2 a, vec2 b, float r) { vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0., 1.)) - r; }
      float palm(vec2 p, vec4 h, float e) { p -= h.xy; p.x *= e; float c = cos(h.z), s = sin(h.z); p = mat2(c, -s, s, c) * p; float d = length(p * vec2(1., .92)) - .040; for (int i = 0; i < 4; i++) { float a = float(i) - 1.5; d = min(d, cap(p, vec2(a * .019, .030), vec2(a * .034, .094 - abs(a) * .010), .0085)); } d = min(d, cap(p, vec2(-.028, -.004), vec2(-.074, .036), .0105)); return min(d, cap(p, vec2(0., -.03), vec2(.01, -.2), .026)); }
      void main() { float n = mf(vec3(v * 7. + vec2(0., -uT * 2.4), uT * .7)), far = mf(vec3(v * 3. + vec2(0., -uT * 1.2), 4.)); float k = .55 + n * .7 + far * .35; float d = 1.; for (int i = 0; i < 2; i++) if (uHand[i].w > .01) { float q = palm(v, uHand[i], i == 0 ? 1. : -1.), soft = mix(.075, .006, uHand[i].w); d *= mix(1., smoothstep(-soft * .3, soft, q), smoothstep(0., .25, uHand[i].w)); }
        float hd = length((v - uHead.xy) * vec2(1.25, 1.)) - .085, body = cap(v, uHead.xy + vec2(0., -.16), uHead.xy + vec2(0., -.5), .13), hs = mix(.14, .02, uHead.w); d *= mix(1., smoothstep(-hs * .4, hs, min(hd, body)), smoothstep(0., .3, uHead.w) * .92);
        float r = length(v) / uR, grime = smoothstep(.55, 1.05, r + (mn(vec3(v * 30., 1.)) - .5) * .35); vec3 c = (vec3(4.6, 1.35, .22) * k * k + vec3(2.6, 1.9, .8) * max(k - 1.05, 0.) * 3.) * uK; c *= mix(.035, 1., d); c *= 1. - grime * .8; c *= 1. - uSoot * smoothstep(.2, .8, n); gl_FragColor = vec4(c, 1.); }`,
  })
export class Porthole {
  declare group: Group
  declare glass: ShaderMaterial
  declare uniforms: ReturnType<typeof glassUniforms>
  constructor(r = 0.3) {
    this.group = new THREE.Group()
    this.group.visible = false
    this.group.name = 'porthole'
    this.uniforms = glassUniforms(r)
    this.glass = glass(this.uniforms)
    const w = r + 0.15,
      P: BufferGeometry[] = [
        new THREE.LatheGeometry(
          [
            [w, -0.1],
            [w, 0.05],
            [w - 0.04, 0.09],
            [r + 0.03, 0.09],
            [r, 0.075],
            [r - 0.02, 0.035],
            [r - 0.02, -0.1],
          ].map(([x, y]) => new THREE.Vector2(x, y)),
          72,
        ).rotateX(Math.PI / 2),
      ]
    for (let i = 0; i < 12; i++) {
      const a = ((i + 0.5) / 12) * Math.PI * 2
      P.push(dome(0.024, Math.cos(a) * (r + 0.08), Math.sin(a) * (r + 0.08), 0.088, 'z', 1))
    }
    P.push(
      box(0.1, 0.2, 0.07, -w - 0.02, 0, 0.02, 0.012),
      rod(0.026, 0.26, -w - 0.05, 0, 0.05, 'y', 0.026, 16),
      box(0.12, 0.06, 0.06, w + 0.03, 0, 0.03, 0.012),
    )
    const pane = new THREE.Mesh(new THREE.CircleGeometry(r, 48), this.glass)
    pane.position.z = 0.012
    this.group.add(part(P, iron({ color: 0x6b675f, rough: 0.44, rust: 0.34, cast: 1.1 })), pane)
  }
  update(real: number, heat = 1): void {
    this.uniforms.uT.value += real
    this.uniforms.uK.value = heat
  }
}

export class Crane {
  declare box: Mesh
  declare sand: Mesh
  declare group: Group
  declare at: number[]
  declare bright: MeshStandardMaterial
  declare hook: Group
  declare links: InstancedMesh
  constructor({ at = [0, 0, 0] }: { at?: Vec3 } = {}) {
    this.group = new THREE.Group()
    this.group.visible = false
    this.group.name = 'crane'
    this.group.position.set(...at)
    this.at = at
    const bright = (this.bright = iron({ color: 0x77746d, rough: 0.38, rust: 0.25 })),
      dark = iron({ color: 0x3d3a36, rough: 0.7, rust: 0.5, cast: 1.8 }),
      curve = new THREE.CatmullRomCurve3(
        [
          [0, 0.3, 0],
          [0, 0.17, 0],
          [0.075, 0.08, 0],
          [0.085, -0.03, 0],
          [0.02, -0.115, 0],
          [-0.07, -0.09, 0],
          [-0.098, -0.01, 0],
          [-0.088, 0.03, 0],
        ].map((p) => new THREE.Vector3(...p)),
      )
    this.hook = new THREE.Group()
    this.hook.add(
      part(
        [
          new THREE.TubeGeometry(curve, 40, 0.024, 12),
          box(0.2, 0.26, 0.13, 0, 0.4, 0, 0.03),
          rod(0.085, 0.15, 0, 0.44, 0, 'z', 0.085, 24),
          new THREE.SphereGeometry(0.024, 12, 8).translate(-0.088, 0.03, 0),
        ],
        bright,
      ),
    )
    this.group.add(this.hook)
    const g = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(
        Array.from({ length: 16 }, (_, i) => {
          const u = (i / 16) * Math.PI * 2
          return new THREE.Vector3(Math.cos(u) * 0.03, Math.sin(u) * 0.04 + Math.sign(Math.sin(u)) * 0.012, 0)
        }),
        true,
      ),
      24,
      0.0105,
      8,
      true,
    )
    this.links = new THREE.InstancedMesh(g, bright, 90)
    const M = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      up = new THREE.Vector3(0, 1, 0),
      one = new THREE.Vector3(1, 1, 1)
    for (let i = 0; i < 90; i++) {
      q.setFromAxisAngle(up, i % 2 ? Math.PI / 2 : 0)
      M.compose(new THREE.Vector3(0, 0.6 + i * 0.083, 0), q, one)
      this.links.setMatrixAt(i, M)
    }
    this.links.frustumCulled = false
    this.links.castShadow = true
    this.hook.add(this.links)
    this.box = part(
      [
        box(1.55, 0.46, 0.1, 0, 0.23, 0.52, 0.02),
        box(1.55, 0.46, 0.1, 0, 0.23, -0.52, 0.02),
        box(0.1, 0.46, 1.0, 0.74, 0.23, 0, 0.02),
        box(0.1, 0.46, 1.0, -0.74, 0.23, 0, 0.02),
        ...[-0.5, 0, 0.5].flatMap((x) => [
          box(0.07, 0.44, 0.06, x, 0.23, 0.59, 0.01),
          box(0.07, 0.44, 0.06, x, 0.23, -0.59, 0.01),
        ]),
        rod(0.04, 0.22, 0.88, 0.28, 0, 'x', 0.04),
        rod(0.04, 0.22, -0.88, 0.28, 0, 'x', 0.04),
      ],
      dark,
    )
    this.sand = part(
      [box(1.42, 0.3, 0.98, 0, 0.2, 0, 0.05)],
      iron({ color: 0x2a2019, rough: 0.95, metal: 0, rust: 0, cast: 5, scale: 1.4 }),
    )
    this.group.add(this.box, this.sand)
  }
  move(x: number, y: number, z = 0): void {
    this.hook.position.set(x, y, z)
  }
}
export interface Stand {
  root: Group
  place(): void
  off(): void
}
export function stand(s: Scene, list: { group: Group }[]): Stand {
  const root = new THREE.Group()
  root.name = 'machines'
  for (const m of list) {
    m.group.visible = true
    root.add(m.group)
  }
  s.world.scene?.add(root)
  const place = () => {
    root.position.x = s.x
    root.scale.x = s.face
  }
  place()
  return {
    root,
    place,
    off() {
      root.removeFromParent()
      for (const m of list) m.group.visible = false
    },
  }
}
