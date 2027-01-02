import type { Quat, Vec3 } from '../math.ts'
import type { Span } from '../sim/types.ts'
import type { CinemaMember } from './scene.ts'
import { classic } from './scene.ts'
import { uniforms } from '../fighter/shared/uniforms.ts'
import type { Uniforms } from '../fighter/shared/uniforms.ts'
import type { Color, Vector2 } from 'three'
import type {
  Group,
  InstancedBufferGeometry,
  MeshDepthMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  ShaderMaterial,
  WebGLProgramParametersWithUniforms,
} from 'three'
import * as THREE from 'three'
import { bodyMesh } from '../geometry.ts'
import { caster } from '../fighter/shared/lamps.ts'
import { add, sub, rot, len, unit, cross, dot, mad, clamp } from '../math.ts'

type Performer = ReturnType<typeof classic>
type Draw = MeshStandardMaterial['onBeforeRender']
type Skin = THREE.SkinnedMesh<THREE.BufferGeometry, MeshStandardMaterial & { onBeforeRender: Draw & { whole?: Draw } }>
type Surface = THREE.SkinnedMesh<InstancedBufferGeometry, MeshStandardMaterial>
type Overlay = THREE.SkinnedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
type Joint = [name: string, offset: Vec3]
interface Piece {
  name: string
  p: Vec3[]
  o: Vec3[]
  r: number
  from: THREE.Matrix4
  long: number[]
  gone: boolean
}
interface Effects {
  steel?: number
  heat?: number
  meat?: number
  soot?: number
}
interface Settings {
  hold?: string[]
  floor?: number
  gravity?: number
  wall?: number | null
}
interface Lines {
  uDry: THREE.IUniform<number>
  uLine: THREE.IUniform<Float32Array>
  uGape: THREE.IUniform<Float32Array>
  uLim: THREE.IUniform<Vector2[]>
  uWet: THREE.IUniform<Color>
}
interface Powers {
  uM: THREE.IUniform<THREE.Matrix4[]>
  uEdge: THREE.IUniform<THREE.Vector4>
  uSplit: THREE.IUniform<number>
  uSteel: THREE.IUniform<number>
  uHeat: THREE.IUniform<number>
  uMeat: THREE.IUniform<number>
  uSoot: THREE.IUniform<number>
}

function texture(t: unknown): THREE.Texture | null {
  return t instanceof THREE.Texture ? t : null
}
function skinned(o: THREE.Object3D): o is Skin {
  return o instanceof THREE.SkinnedMesh && o.material instanceof THREE.MeshStandardMaterial
}
const f3 = (n: number) => (Number.isInteger(n) ? n + '.' : n.toFixed(4))
const REST = {
  thigh_r: [-0.04, 0.97, 0.11],
  calf_r: [-0.04, 0.54, 0.11],
  spine_01: [0, 1.07, 0],
  spine_03: [0, 1.31, 0],
  neck_01: [-0.04, 1.52, 0],
  upperarm_r: [-0.06, 1.45, 0.21],
  lowerarm_r: [-0.07, 1.45, 0.46],
  hand_r: [-0.06, 1.45, 0.7],
}
function landmarks(body: Performer['body']) {
  const m: Skin[] = body.meshes?.slice() || []
  if (!m.length)
    body.group.traverse((o) => {
      if (skinned(o) && !o.userData.piece) m.push(o)
    })
  const at = new Map<string, number[]>(),
    v = new THREE.Vector3(),
    M = new THREE.Matrix4()
  if (body.bones?.[0]?.p) for (const b of body.bones) at.set(b.name, b.p)
  else if (!m.length) for (const [n, p] of Object.entries(REST)) at.set(n, p)
  else
    m[0].skeleton.bones.forEach((b, i) => {
      M.copy(m[0].skeleton.boneInverses[i]).invert()
      v.setFromMatrixPosition(M)
      at.set(b.name, v.toArray())
    })
  return {
    meshes: m,
    at: (n: string) => {
      const point = at.get(n)
      if (!point) throw new Error('Missing landmark ' + n)
      return point
    },
  }
}

function plan(L: Landmarks) {
  const hip = L.at('thigh_r'),
    knee = L.at('calf_r'),
    waist = L.at('spine_01'),
    chest = L.at('spine_03'),
    neck = L.at('neck_01'),
    sh = L.at('upperarm_r'),
    el = L.at('lowerarm_r'),
    ha = L.at('hand_r'),
    y = (n: number) => f3(n),
    S = Math.abs(sh[2]),
    E = Math.abs(el[2]),
    W = Math.abs(ha[2]),
    trunk = `abs(p.z) < ${y(S + 0.06)}`
  const armsR = `p.z > 0. && p.y > ${y(hip[1])}`,
    armsL = `p.z < 0. && p.y > ${y(hip[1])}`
  const cuts = [
      ['neck', `(p.y - ${y(neck[1] + 0.045)}) * .95 - p.x * .22 + p.z * .20`, `abs(p.z) < .15`],
      ['armR', `(p.z - ${y(S + 0.115)}) * .93 + (p.y - ${y(sh[1])}) * .36`, armsR],
      ['foreR', `(p.z - ${y(E + 0.09)}) * .90 - (p.y - ${y(sh[1])}) * .30 + p.x * .3`, armsR],
      ['armL', `(-p.z - ${y(S + 0.17)}) * .92 - (p.y - ${y(sh[1])}) * .39`, armsL],
      ['handL', `(-p.z - ${y(W - 0.05)}) * .94 + (p.y - ${y(sh[1])}) * .34`, armsL],
      ['waist', `(p.y - ${y(waist[1] + 0.075)}) * .93 - p.z * .36 + p.x * .10`, trunk],
      ['chest', `p.z * .80 + (p.y - ${y(chest[1] + 0.02)}) * .59`, `${trunk} && p.y > ${y(waist[1])}`],
      ['legR', `(${y(hip[1] - 0.17)} - p.y) * .92 + p.z * .30 - p.x * .24`, `p.z > 0. && p.y < ${y(hip[1] + 0.02)}`],
      ['shinR', `(${y(knee[1] - 0.11)} - p.y) * .95 + p.x * .30`, `p.z > 0. && p.y < ${y(hip[1])}`],
      ['legL', `(${y(hip[1] - 0.27)} - p.y) * .90 - p.z * .22 + p.x * .36`, `p.z < 0. && p.y < ${y(hip[1] + 0.02)}`],
      ['shinL', `(${y(knee[1] - 0.19)} - p.y) * .95 - p.x * .28`, `p.z < 0. && p.y < ${y(hip[1])}`],
    ],
    deep = cuts.length
  const skin = (name: string, at: number[], n: number[], r: number) => {
    const u = unit(n)
    cuts.push([
      name,
      `dot(p - vec3(${at.map(f3).join(',')}), vec3(${u.map(f3).join(',')}))`,
      `distance(p, vec3(${at.map(f3).join(',')})) < ${f3(r)}`,
    ])
  }
  skin('ribs', [0.1, chest[1] - 0.06, 0.1], [0.1, 0.9, 0.4], 0.11)
  skin('belly', [0.1, waist[1] - 0.02, -0.04], [0, 0.8, -0.5], 0.12)
  skin('cheek', [0.1, neck[1] + 0.19, 0.045], [0.1, 0.75, 0.6], 0.045)
  skin('back', [-0.13, chest[1] + 0.02, 0], [0, 0.72, 0.7], 0.2)
  skin('back2', [-0.12, chest[1] - 0.12, 0.02], [0, 0.8, -0.55], 0.15)
  skin('shoulderR', [0.03, sh[1], S + 0.02], [0.3, 0.2, 0.93], 0.1)
  skin('foreR2', [0, sh[1], E + 0.15], [0.2, 0.1, 0.95], 0.08)
  skin('foreR3', [0, sh[1], E + 0.035], [-0.25, 0.1, 0.95], 0.08)
  skin('armL2', [0, sh[1], -S - 0.08], [0.25, 0.1, 0.95], 0.09)
  skin('foreL2', [0, sh[1], -E - 0.08], [-0.2, 0.15, 0.95], 0.08)
  skin('thighR2', [0.05, hip[1] - 0.3, 0.1], [0.2, 0.92, 0.3], 0.12)
  skin('thighL2', [0.04, hip[1] - 0.12, -0.11], [0.3, 0.9, -0.3], 0.12)
  skin('calfR', [-0.02, knee[1] - 0.25, 0.1], [0.2, 0.95, 0.1], 0.1)
  return { cuts, deep }
}
const CELLS = ['hips', 'chestR', 'chestL', 'head', 'armR', 'foreR', 'armL', 'handL', 'legR', 'shinR', 'legL', 'shinL'],
  N = CELLS.length
const shader = (P: Plan) => `
float cutAt(int i, vec3 p) { ${P.cuts.map(([, d], i) => `if (i == ${i}) return ${d};`).join('\n  ')} return 9.; }
bool cutIn(int i, vec3 p) { ${P.cuts.map(([, , w], i) => `if (i == ${i}) return ${w};`).join('\n  ')} return false; }
int cell(vec3 p) {
  if (${P.cuts[2][2]}) { if (${P.cuts[2][1]} > 0.) return 5; if (${P.cuts[1][1]} > 0.) return 4; } else if (${P.cuts[4][2]}) { if (${P.cuts[4][1]} > 0.) return 7; if (${P.cuts[3][1]} > 0.) return 6; }
  if (${P.cuts[0][2]} && ${P.cuts[0][1]} > 0.) return 3;
  if (${P.cuts[7][2]}) { if (${P.cuts[8][1]} > 0.) return 9; if (${P.cuts[7][1]} > 0.) return 8; } else if (${P.cuts[9][2]}) { if (${P.cuts[10][1]} > 0.) return 11; if (${P.cuts[9][1]} > 0.) return 10; }
  if (${P.cuts[5][1]} > 0.) return ${P.cuts[6][1]} > 0. ? 1 : 2; return 0;
}`
const NOISE = `
float h3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }`

const FORM: Record<string, [Joint, Joint, Joint, Joint, number]> = {
  hips: [['root', [0, -0.1, 0]], ['waist', [0, 0.06, 0]], ['root', [0, 0, 0.12]], ['root', [0, 0, -0.12]], 0.1],
  chestR: [
    ['chest', [0, -0.1, 0.06]],
    ['chest', [0, 0.16, 0.1]],
    ['chest', [0.02, 0.05, 0.2]],
    ['chest', [0, 0.05, 0]],
    0.1,
  ],
  chestL: [
    ['spine', [0, -0.02, -0.06]],
    ['chest', [0, 0.16, -0.12]],
    ['chest', [0.02, 0.02, 0]],
    ['chest', [0, 0.02, -0.2]],
    0.1,
  ],
  head: [
    ['head', [0, -0.02, 0]],
    ['head', [0, 0.2, 0]],
    ['head', [0.02, 0.09, 0.07]],
    ['head', [0.02, 0.09, -0.07]],
    0.085,
  ],
  armR: [['armR', [0, -0.14, 0]], ['foreR', [0, -0.07, 0]], ['foreR', [0.03, 0, 0]], ['foreR', [-0.03, 0, 0]], 0.05],
  foreR: [
    ['foreR', [0, -0.12, 0]],
    ['handR', [0, -0.12, 0]],
    ['handR', [0.03, -0.04, 0]],
    ['handR', [-0.03, -0.04, 0]],
    0.04,
  ],
  armL: [['armL', [0, -0.2, 0]], ['foreL', [0, -0.16, 0]], ['foreL', [0.03, 0, 0]], ['foreL', [-0.03, 0, 0]], 0.045],
  handL: [
    ['foreL', [0, -0.22, 0]],
    ['handL', [0, -0.14, 0]],
    ['handL', [0.03, -0.04, 0]],
    ['handL', [-0.03, -0.04, 0]],
    0.03,
  ],
  legR: [
    ['thighR', [0, -0.2, 0]],
    ['shinR', [0, -0.08, 0]],
    ['thighR', [0.05, -0.32, 0]],
    ['thighR', [-0.05, -0.32, 0]],
    0.07,
  ],
  shinR: [
    ['shinR', [0, -0.14, 0]],
    ['footR', [0, -0.02, 0]],
    ['toeR', [0.02, 0, 0]],
    ['shinR', [-0.05, -0.3, 0]],
    0.05,
  ],
  legL: [
    ['thighL', [0, -0.3, 0]],
    ['shinL', [0, -0.16, 0]],
    ['thighL', [0.05, -0.36, 0]],
    ['thighL', [-0.05, -0.36, 0]],
    0.06,
  ],
  shinL: [
    ['shinL', [0, -0.22, 0]],
    ['footL', [0, -0.02, 0]],
    ['toeL', [0.02, 0, 0]],
    ['shinL', [-0.05, -0.34, 0]],
    0.05,
  ],
}
const PAIRS = [
  [0, 1],
  [0, 2],
  [0, 3],
  [1, 2],
  [1, 3],
  [2, 3],
]
const frame = (p: Vec3[]) => {
  const y = unit(sub(p[1], p[0])),
    a = sub(p[2], p[3]),
    x = unit(mad(a, y, -dot(a, y))),
    z = cross(x, y),
    c = [0, 1, 2].map((i) => (p[0][i] + p[1][i] + p[2][i] + p[3][i]) / 4)
  return new THREE.Matrix4().set(x[0], y[0], z[0], c[0], x[1], y[1], z[1], c[1], x[2], y[2], z[2], c[2], 0, 0, 0, 1)
}

export const worn = (name: string): boolean =>
  /cloth|leather|wrap|strap|boot|glove|trouser|legging/i.test(name) && !/metal|skin/i.test(name)
export function castMetal(fragment: string, dressed: boolean): string {
  return fragment
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>\nfloat grain = n3(vRest * 70.), big = n3(vRest * 16.); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${dressed ? '.058, .053, .049' : '.30, .29, .275'}) * (.55 + .6 * big) * (.8 + .4 * grain), uSteel); diffuseColor.rgb *= 1. - uSoot * (.55 + .45 * big);`,
    )
    .replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, ${dressed ? '.66 + .22 * grain' : '.34 + .34 * grain * big + .12 * grain'}, uSteel);`,
    )
    .replace(
      '#include <metalnessmap_fragment>',
      `#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, ${dressed ? '.45' : '.92'}, uSteel);`,
    )
    .replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>\n{ float q = clamp(uHeat * 1.5 - (1. - big) * .55${dressed ? ' - .40' : ''}, 0., 1.6); totalEmissiveRadiance += vec3(3.4, .62, .07) * q * q * q + vec3(1.6, 1.1, .35) * max(q - 1., 0.) * 3.; }`,
    )
}

class Pieces {
  declare h: Performer
  declare u: Powers
  declare parts: Piece[]
  declare sets: Record<string, Surface[]>
  declare use: string
  declare skins: Overlay[]
  declare ice: [Vec3[], Quat[]]
  declare names: string[]
  declare deep: number
  declare line: Lines
  declare L: Landmarks
  declare plan: Plan
  declare shader: string
  declare open: boolean
  declare shown: boolean
  declare box: Group
  declare left: number
  constructor(h: Performer) {
    this.h = h
    this.L = landmarks(h.body)
    this.plan = plan(this.L)
    const { cuts, deep } = this.plan
    this.names = cuts.map((c) => c[0])
    this.shader = shader(this.plan)
    this.deep = deep
    this.open = false
    this.shown = false
    this.parts = CELLS.map((name) => ({
      name,
      p: [],
      o: [],
      r: FORM[name][4],
      from: new THREE.Matrix4(),
      gone: false,
      long: [],
    }))
    this.u = {
      uM: { value: CELLS.map(() => new THREE.Matrix4()) },
      uSplit: { value: 0 },
      uSteel: { value: 0 },
      uHeat: { value: 0 },
      uMeat: { value: 1 },
      uSoot: { value: 0 },
      uEdge: { value: new THREE.Vector4(0, 1, 0, 99) },
    }
    this.line = {
      uDry: { value: 0 },
      uLine: { value: new Float32Array(cuts.length) },
      uGape: { value: new Float32Array(cuts.length) },
      uLim: { value: cuts.map(() => new THREE.Vector2(0, 1)) },
      uWet: { value: new THREE.Color(0.62, 0.05, 0.03) },
    }
    this.sets = {}
    this.use = 'flesh'
    this.skins = this.L.meshes
      .filter((m) => !/eye|teeth|hair|brow|lash/i.test(m.material.name + m.name))
      .map((m) => this.lineOver(m))
    const own = h.body.group,
      box = (this.box = new THREE.Group())
    box.name = 'pieces'
    box.updateMatrix = () => {
      own.updateMatrix()
      box.matrix.copy(own.matrix)
      box.matrixWorldNeedsUpdate = true
    }
    for (const x of this.skins) {
      x.visible = false
      box.add(x)
    }
    own.parent?.add(box)
  }
  get made(): Surface[] {
    return (this.sets[this.use] ||= this.L.meshes.map((m) => {
      const o = this.dress(m)
      o.visible = false
      this.box.add(o)
      return o
    }))
  }
  dress(m: Skin): Surface {
    const g = new THREE.InstancedBufferGeometry()
    g.index = m.geometry.index
    for (const [k, a] of Object.entries(m.geometry.attributes)) g.setAttribute(k, a)
    g.instanceCount = N
    g.groups = m.geometry.groups
    const s = m.material,
      hair = /hair|brow|lash/i.test(s.name + m.name),
      dressed = !hair && worn(s.name || m.name),
      pic = uniforms(s.userData.u) ? s.userData.u : null,
      u = this.u
    const meat = `if (!gl_FrontFacing && uSplit > .5) { float a = n3(vRest * 55.), b = n3(vRest * 160.); vec3 meat = mix(vec3(.085, .004, .003), vec3(.30, .022, .015), a * .7 + b * .3) + vec3(.16, .05, .04) * smoothstep(.72, .9, b); vec3 iron = vec3(.10, .095, .09) * (.5 + b) + vec3(2.6, .55, .08) * uHeat * a; gl_FragColor = vec4(mix(mix(vec3(.05, .045, .04) * (.6 + b), meat, uMeat), iron, uSteel), 1.); }`
    if (this.use === 'flesh' && pic) return this.fighter(m, g, pic, meat)
    const mat = new THREE.MeshStandardMaterial({
      name: s.name,
      color: s.color || 0xffffff,
      map: s.map || texture(pic?.tMap?.value),
      normalMap: s.normalMap || texture(pic?.tNormal?.value),
      roughness: s.roughness ?? 0.6,
      metalness: s.metalness ?? 0,
      roughnessMap: s.roughnessMap || null,
      metalnessMap: s.metalnessMap || null,
      vertexColors: s.vertexColors,
      alphaTest: hair ? Math.max(0.4, s.alphaTest || 0) : 0,
      side: THREE.DoubleSide,
      shadowSide: THREE.BackSide,
    })
    if (s.normalScale) mat.normalScale.copy(s.normalScale)
    const vert = (sh: WebGLProgramParametersWithUniforms) => {
      sh.vertexShader = sh.vertexShader
        .replace(
          '#include <common>',
          `#include <common>\nuniform mat4 uM[${N}]; uniform float uSplit; varying vec3 vRest, vOwn; flat varying int vCell;`,
        )
        .replace(
          '#include <skinnormal_vertex>',
          '#include <skinnormal_vertex>\nif (uSplit > .5) objectNormal = mat3(uM[gl_InstanceID]) * objectNormal;',
        )
        .replace(
          '#include <skinning_vertex>',
          '#include <skinning_vertex>\nvRest = position; vCell = gl_InstanceID; if (uSplit > .5) transformed = (uM[gl_InstanceID] * vec4(transformed, 1.)).xyz; else if (gl_InstanceID > 0) transformed = vec3(0., -99., 0.); vOwn = transformed;',
        )
    }
    const cull =
        'if (uSplit > .5 && cell(vRest) != vCell) discard; if (dot(vOwn, uEdge.xyz) > uEdge.w + (n3(vOwn * 40.) - .5) * .03) discard;',
      pars = `#include <common>\nuniform float uSplit, uSteel, uHeat, uMeat, uSoot; uniform vec4 uEdge; varying vec3 vRest, vOwn; flat varying int vCell;${NOISE}${shader(this.plan)}`
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u)
      vert(sh)
      sh.fragmentShader = castMetal(sh.fragmentShader, dressed)
        .replace('#include <common>', pars)
        .replace('void main() {', `void main() { ${cull}`)
        .replace('#include <opaque_fragment>', `#include <opaque_fragment>\n${meat}`)
    }
    mat.customProgramCacheKey = () => 'pieces' + this.h.who + hair + dressed
    mat.userData.dressed = dressed
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide })
    depth.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u)
      vert(sh)
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', pars)
        .replace('void main() {', `void main() { ${cull}`)
    }
    depth.customProgramCacheKey = () => 'piecesdepth' + this.h.who
    return this.copy(m, g, mat, depth)
  }
  copy(
    m: Skin,
    g: InstancedBufferGeometry,
    mat: MeshStandardMaterial | MeshPhysicalMaterial,
    depth: MeshDepthMaterial | ShaderMaterial,
  ): Surface {
    const o = bodyMesh(g, mat)
    o.bindMode = m.bindMode
    o.bind(m.skeleton, m.bindMatrix.clone())
    o.castShadow = o.receiveShadow = true
    o.frustumCulled = false
    o.customDepthMaterial = depth
    o.userData = { piece: true, noBlur: true, of: m }
    o.name = 'pieces ' + m.name
    if (m.morphTargetInfluences) {
      o.morphTargetInfluences = m.morphTargetInfluences
      o.morphTargetDictionary = m.morphTargetDictionary
      g.morphAttributes = m.geometry.morphAttributes
      g.morphTargetsRelative = m.geometry.morphTargetsRelative
    }
    return o
  }
  fighter(m: Skin, g: InstancedBufferGeometry, own: Uniforms, meat: string): Surface {
    const base = m.material,
      u = this.u,
      mat = new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide, shadowSide: THREE.BackSide }),
      kind = base.defines.SKIN !== undefined ? 'skin' : base.defines.HAIR !== undefined ? 'hair' : 'cloth'
    mat.name = base.name
    mat.defines = { ...base.defines }
    mat.alphaToCoverage = base.alphaToCoverage
    mat.forceSinglePass = true
    if (base.onBeforeRender.whole) {
      mat.transparent = true
      mat.polygonOffset = true
      mat.polygonOffsetFactor = -1
      mat.polygonOffsetUnits = -2
      mat.onBeforeRender = base.onBeforeRender.whole
    }
    const vert = (t: string) =>
      t
        .replace(
          'void main() {',
          `uniform mat4 uM[${N}]; uniform float uSplit; varying vec3 vOwn; flat varying int vCell;\nvoid main() {`,
        )
        .replace(
          /move\(transformed, objectNormal\);/,
          (x) =>
            `${x} vCell = gl_InstanceID; if (uSplit > .5) { transformed = (uM[gl_InstanceID] * vec4(transformed, 1.)).xyz; objectNormal = mat3(uM[gl_InstanceID]) * objectNormal; } else if (gl_InstanceID > 0) transformed = vec3(0., -99., 0.); vOwn = transformed;`,
        )
    const frag = (t: string, end: string) => {
      const i = t.lastIndexOf('void main() {'),
        head = `uniform float uSplit, uSteel, uHeat, uMeat, uSoot; uniform vec4 uEdge; varying vec3 vOwn; flat varying int vCell;${NOISE}${shader(this.plan)}\nvoid main() { if (uSplit > .5 && cell(vRest) != vCell) discard; if (dot(vOwn, uEdge.xyz) > uEdge.w + (n3(vOwn * 40.) - .5) * .03) discard;`,
        j = t.lastIndexOf('}')
      return t.slice(0, i) + head + t.slice(i + 13, j) + end + t.slice(j)
    }
    mat.onBeforeCompile = (sh, gl) => {
      base.onBeforeCompile(sh, gl)
      Object.assign(sh.uniforms, u)
      sh.vertexShader = vert(sh.vertexShader)
      sh.fragmentShader = frag(
        sh.fragmentShader,
        `\n{ float big = n3(vRest * 16.); gl_FragColor.rgb *= 1. - uSoot * (.55 + .45 * big); } ${meat}\n`,
      )
    }
    mat.customProgramCacheKey = () => base.customProgramCacheKey() + ' pieces'
    const depth = caster(own, kind, true, this.h.body.chapters)
    Object.assign(depth.uniforms, u)
    depth.side = THREE.DoubleSide
    depth.vertexShader = vert(depth.vertexShader)
    depth.fragmentShader = frag(depth.fragmentShader, '')
    const o = this.copy(m, g, mat, depth)
    o.onBeforeRender = () => {
      if (mat.envMap !== base.envMap) {
        mat.envMap = base.envMap
        mat.envMapIntensity = base.envMapIntensity
        mat.needsUpdate = true
      }
    }
    return o
  }
  lineOver(m: Skin): Overlay {
    const n = this.plan.cuts.length,
      mat = new THREE.MeshBasicMaterial({
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -3,
      })
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.line)
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vRest;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;')
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>\nvarying vec3 vRest; uniform float uLine[${n}], uGape[${n}]; uniform vec2 uLim[${n}]; uniform vec3 uWet; uniform float uDry;${NOISE}${shader(this.plan)}`,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        vec3 wet = mix(uWet, vec3(.05, .045, .04), uDry), deep = mix(vec3(.055, .004, .003), vec3(.006, .005, .005), uDry);
        vec3 c = vec3(0.); float cover = 0., px = length(fwidth(vRest)) * .5; for (int i = 0; i < ${n}; i++) { if (uLine[i] <= 0. || vRest.z * uLim[i].x > uLim[i].y || !cutIn(i, vRest)) continue; float g = uGape[i], w = (.0007 + g * .0085) * (.5 + 1. * n3(vRest * 60.)), d = abs(cutAt(i, vRest)), k = (1. - smoothstep(w, w + max(px, .0006), d)) * min(1., uLine[i]), run = (1. - uDry) * g * (1. - smoothstep(0., .05 + .10 * n3(vRest * vec3(160., 9., 160.)), -cutAt(i, vRest))) * step(cutAt(i, vRest), 0.) * step(.62, n3(vRest * vec3(150., 3., 150.)));
          vec3 q = mix(deep, wet * .30, smoothstep(w * .3, w, d)); c = mix(c, q, k); cover = max(cover, k); c = mix(c, wet * .16, run * (1. - k)); cover = max(cover, run * .92); }
        if (cover < .01) discard; gl_FragColor = vec4(c, cover);`,
        )
    }
    mat.customProgramCacheKey = () => 'cutlines' + this.h.who
    const o = bodyMesh(m.geometry, mat)
    o.bindMode = m.bindMode
    o.bind(m.skeleton, m.bindMatrix.clone())
    o.frustumCulled = false
    o.renderOrder = 3
    o.userData = { piece: true, noBlur: true, of: m }
    if (m.morphTargetInfluences) {
      o.morphTargetInfluences = m.morphTargetInfluences
      o.morphTargetDictionary = m.morphTargetDictionary
    }
    return o
  }

  cut(name: string, k = 1, gape = 0, grow: Span | null = null): void {
    const i = this.names.indexOf(name)
    if (i < 0) throw new Error('no cut ' + name)
    this.line.uLine.value[i] = k
    this.line.uGape.value[i] = gape
    this.line.uLim.value[i].set(grow ? -grow[0] : 0, grow ? grow[1] : 1)
    const on = this.line.uLine.value.some((x: number) => x > 0) && !this.open
    for (const o of this.skins) o.visible = on
  }
  show(on = true, use = this.use): void {
    if (this.shown === on && use === this.use) return
    if (this.shown)
      this.made.forEach((o, i) => {
        o.visible = false
        this.L.meshes[i].visible = true
      })
    this.use = use
    this.shown = on
    if (on)
      this.made.forEach((o, i) => {
        o.visible = true
        this.L.meshes[i].visible = false
      })
    const own = this.h.body.shade
    if (own) own.visible = !on
  }
  look({ steel, heat, meat, soot }: Effects = {}): void {
    const u = this.u
    if (steel !== undefined) this.line.uDry.value = u.uSteel.value = steel
    if (heat !== undefined) u.uHeat.value = heat
    if (meat !== undefined) u.uMeat.value = meat
    if (soot !== undefined) u.uSoot.value = soot
  }
  edge(n: number[] | null, d = 99): void {
    const f = this.h.body.group.scale.x || 1
    if (!n) this.u.uEdge.value.set(0, 1, 0, 99)
    else this.u.uEdge.value.set(n[0] * f, n[1], n[2], d)
  }

  split(push: (name: string, at: Vec3) => number[] = () => [0, 0, 0], spin = 0): void {
    const r = this.h.anim.rig,
      f = this.h.body.group.scale.x || 1,
      rnd = (() => {
        let s = 7
        return () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1
      })()
    this.open = true
    this.ice = [r.p.map((p): Vec3 => [...p]), r.q.map((q): Quat => [...q])]
    this.u.uSplit.value = 1
    for (const o of this.skins) o.visible = false
    this.show(true)
    this.parts.forEach((q, i) => {
      const place = ([b, o]: Joint) => {
        const j = r.index(b)
        return add(r.p[j], rot(r.q[j], o))
      }
      const [a, b, d, e] = FORM[q.name]
      q.p = [a, b, d, e].map(place)
      q.long = PAIRS.map(([a, b]) => len(sub(q.p[a], q.p[b])))
      q.from.copy(frame(q.p)).invert()
      const c = q.p[0].map((_, k) => (q.p[0][k] + q.p[1][k] + q.p[2][k] + q.p[3][k]) / 4),
        v = push(q.name, [c[0] * f, c[1], c[2]]),
        w = [rnd() * spin, rnd() * spin, rnd() * spin]
      q.o = q.p.map((p) => {
        const t = cross(w, sub(p, c))
        return sub(p, [(v[0] * f + t[0]) / 240, (v[1] + t[1]) / 240, (v[2] + t[2]) / 240])
      })
      q.gone = false
      this.u.uM.value[i].identity()
    })
  }
  still(): void {
    if (!this.open) return
    const rig = this.h.anim.rig
    this.ice[0].forEach((p, i) => {
      rig.p[i] = [...p]
    })
    this.ice[1].forEach((q, i) => {
      rig.q[i] = [...q]
    })
  }
  hide(names: string[]): void {
    this.parts.forEach((q, i) => {
      q.gone = names.includes(q.name)
      if (q.gone) this.u.uM.value[i].makeScale(0, 0, 0).setPosition(0, -99, 0)
    })
  }
  step(dt: number, { hold = [], floor = 0, gravity = 9.8, wall = null }: Settings = {}): void {
    if (!this.open || !(dt > 0)) return
    this.left = Math.min((this.left || 0) + dt, 0.06)
    const h = 1 / 240
    while (this.left >= h) {
      this.left -= h
      for (const q of this.parts) {
        if (hold.includes(q.name)) {
          q.o = q.p.map((p): Vec3 => [...p])
          continue
        }
        for (let i = 0; i < 4; i++) {
          const p = q.p[i],
            o = q.o[i],
            v = [p[0] - o[0], p[1] - o[1] - gravity * h * h, p[2] - o[2]]
          q.o[i] = [...p]
          for (let c = 0; c < 3; c++) p[c] += clamp(v[c], -0.09, 0.09) * 0.9992
        }
        for (let k = 0; k < 5; k++) {
          PAIRS.forEach(([a, b], n) => {
            const A = q.p[a],
              B = q.p[b],
              d = sub(B, A),
              l = len(d) || 1e-6,
              e = (l - q.long[n]) / l / 2
            for (let c = 0; c < 3; c++) {
              A[c] += d[c] * e
              B[c] -= d[c] * e
            }
          })
          for (let i = 0; i < 4; i++) {
            const p = q.p[i],
              o = q.o[i],
              y = floor + q.r * (i < 2 ? 0.92 : 0.55)
            if (p[1] < y) {
              const drop = p[1] - o[1]
              p[1] = y
              o[1] = y + drop * 0.16
              o[0] = p[0] - (p[0] - o[0]) * 0.8
              o[2] = p[2] - (p[2] - o[2]) * 0.8
            }
            if (wall !== null && Math.abs(p[0]) > wall) p[0] = Math.sign(p[0]) * wall
          }
        }
      }
      for (let a = 0; a < this.parts.length; a++)
        for (let b = a + 1; b < this.parts.length; b++) {
          const A = this.parts[a],
            B = this.parts[b]
          if (hold.includes(A.name) && hold.includes(B.name)) continue
          const ca = [0, 1, 2].map((c) => (A.p[0][c] + A.p[1][c]) / 2),
            cb = [0, 1, 2].map((c) => (B.p[0][c] + B.p[1][c]) / 2),
            d = sub(cb, ca),
            l = len(d) || 1e-6,
            m = (A.r + B.r) * 0.95
          if (l < m) {
            const e = ((m - l) / l) * 0.06,
              wa = hold.includes(A.name) ? 0 : 1,
              wb = hold.includes(B.name) ? 0 : 1
            for (let i = 0; i < 4; i++)
              for (let c = 0; c < 3; c++) {
                A.p[i][c] -= d[c] * e * wa
                B.p[i][c] += d[c] * e * wb
              }
          }
        }
    }
    this.parts.forEach((q, i) => {
      if (!q.gone) this.u.uM.value[i].copy(frame(q.p)).multiply(q.from)
    })
  }
  private part(name: string): Piece {
    const piece = this.parts.find((x) => x.name === name)
    if (!piece) throw new Error('No piece ' + name)
    return piece
  }
  toss(name: string, to: number[], v = [0, 0, 0], spin = 0): void {
    const q = this.part(name),
      f = this.h.body.group.scale.x || 1,
      c = [0, 1, 2].map((k) => (q.p[0][k] + q.p[1][k] + q.p[2][k] + q.p[3][k]) / 4),
      w = [spin * 0.3, spin * 0.2, spin]
    q.gone = false
    q.o = q.p.map((p) => {
      const d = sub(p, c),
        t = cross(w, d),
        n = add([to[0] * f, to[1], to[2]], d)
      return sub(n, [(v[0] * f + t[0]) / 240, (v[1] + t[1]) / 240, (v[2] + t[2]) / 240])
    })
    q.p = q.p.map((p) => add([to[0] * f, to[1], to[2]], sub(p, c)))
  }
  where(name: string): number[] {
    const q = this.part(name),
      f = this.h.body.group.scale.x || 1
    return [0, 1, 2].map((c) => ((q.p[0][c] + q.p[1][c] + q.p[2][c] + q.p[3][c]) / 4) * (c ? 1 : f))
  }
  off(): void {
    this.open = false
    this.u.uSplit.value = 0
    this.look({ steel: 0, heat: 0, meat: 1, soot: 0 })
    this.edge(null)
    this.line.uLine.value.fill(0)
    this.line.uGape.value.fill(0)
    for (const o of this.skins) o.visible = false
    this.show(false)
  }
  dispose(): void {
    this.off()
    for (const o of Object.values(this.sets).flat()) {
      o.removeFromParent()
      o.geometry.index = null
      for (const k of Object.keys(o.geometry.attributes)) o.geometry.deleteAttribute(k)
      o.geometry.dispose()
      o.material.dispose()
      o.customDepthMaterial?.dispose()
    }
    for (const o of this.skins) {
      o.removeFromParent()
      o.material.dispose()
      o.customDepthMaterial?.dispose()
    }
    this.box.removeFromParent()
  }
}
const kept = new WeakMap<CinemaMember, Pieces>()
export const piecesOf = (h: CinemaMember): Pieces => {
  let p = kept.get(h)
  if (!p) {
    p = new Pieces(classic(h))
    kept.set(h, p)
  }
  return p
}
export const releasePieces = (h: CinemaMember): void => {
  kept.get(h)?.dispose()
  kept.delete(h)
}
type Landmarks = ReturnType<typeof landmarks>
type Plan = ReturnType<typeof plan>
