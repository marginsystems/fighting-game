import type { Quat, Vec3 } from '../../math.ts'
import type { Kit } from './kit.ts'
import type { Chapter } from './glsl.ts'
import type { Plane, BoundPlane, Cuts, Batch, Shell, Cell, Axis, Piece, SectionBone } from './slice_types.ts'
import { MOST, PIECES, ALL, BONES } from './slice_types.ts'
import { INSIDE, SHELL, COUNT } from './slice_glsl.ts'
import { whole } from './materials.ts'
import { uniforms } from './uniforms.ts'
import { indices } from './load.ts'
import { requiredJoint } from './joints.ts'
import { find } from './slice_geometry.ts'
import { update, lay } from './slice_motion.ts'
import type { Object3D } from 'three'
import type {
  DataTexture,
  Group,
  Matrix4,
  Mesh,
  OrthographicCamera,
  Scene,
  ShaderMaterial,
  WebGLRenderTarget,
} from 'three'
import type { Fighter } from '../create.ts'
import * as THREE from 'three'
import { VERTEX, FRAGMENT, bind, naming } from './glsl.ts'
import { caster } from './lamps.ts'
import { quiet } from './quiet.ts'
import { add, sub, mad, dot, unit, len, rot, qmul, qinv, mix3, clamp, chance } from '../../math.ts'

const CALM = [0, 1, 2].map(() => new THREE.Vector4(0, 0, 0, 0))
const LIMB: [RegExp, number][] = [
  [/^(neck|head)/i, 1],
  [/^upperarm_r/, 2],
  [/^(lowerarm|hand)_r/, 3],
  [/^upperarm_l/, 4],
  [/^(lowerarm|hand)_l/, 5],
  [/^thigh_r/, 6],
  [/^(calf|foot|ball)_r/, 7],
  [/^thigh_l/, 8],
  [/^(calf|foot|ball)_l/, 9],
  [/^(root|pelvis|spine|clavicle)/, 0],
]

function sectionUniforms(body: Fighter, kit: Kit, tCut: DataTexture) {
  const vec = (k: number) => Array.from({ length: k }, () => new THREE.Vector4(0, 0, 0, 0))
  const like = body.u
  const tSection: THREE.IUniform<THREE.Texture> = { value: kit.black }
  return {
    uPose: { value: body.tPose },
    uSwell: { value: like.uSwell.value },
    uWork: { value: like.uWork.value },
    uWaveAt: { value: like.uWaveAt.value },
    uPoseCut: { value: tCut },
    uPlane: { value: vec(8) },
    uLine: { value: new Float32Array(8) },
    uBleed: { value: 0 },
    uChar: { value: new Float32Array(BONES) },
    tSection,
    uBoneA: { value: vec(BONES) },
    uBoneB: { value: vec(BONES) },
    uBoneK: { value: new Float32Array(BONES) },
    uBones: { value: 0 },
    uChest: { value: new THREE.Matrix4() },
    uHead: { value: new THREE.Matrix4() },
    uHigh: { value: new THREE.Vector4(1, 1.4, 0, 0) },
    uSkull: { value: new THREE.Vector4(0, 1.7, 0, 0) },
    uSkullR: { value: new THREE.Vector4(0.08, 0.08, 0.07, 0) },
  }
}
function controls(slice: Slice): Cuts {
  return {
    planes: slice.planes,
    get pieces() {
      return slice.pieces
    },
    line(amount = 1, index?: number) {
      for (let i = 0; i < slice.planes.length; i++)
        if (index === undefined || index === i) slice.v.uLine.value[i] = clamp(amount)
      return this
    },
    open(push = 0.6) {
      slice.open(push)
      return this
    },
    heal() {
      slice.heal()
    },
    land: null,
  }
}

export class Slice {
  declare kit: Kit
  declare r: THREE.WebGLRenderer
  readonly u = {}
  readonly glsl = {}
  declare planes: BoundPlane[]
  declare pieces: Piece[]
  declare cuts: Cuts | null
  declare v: ReturnType<typeof sectionUniforms>
  declare limbs: number[]
  declare lines: SectionBone[]
  declare P: Vec3[]
  declare D: Quat[]
  sets: Shell[] = []
  declare caps: Batch & { cap: true; most: number }
  declare first: Object3D[]
  declare body: Fighter
  declare state: string
  declare quad: Mesh<THREE.BufferGeometry, ShaderMaterial>
  declare low: boolean
  declare time: number
  declare left: number
  declare data: Float32Array
  declare tCut: DataTexture
  declare now: Float32Array
  declare tNow: DataTexture
  declare world: Matrix4
  declare root: Group
  declare dark: Group
  declare scene: Scene
  declare cam: OrthographicCamera
  declare fans: Mesh<THREE.BufferGeometry, ShaderMaterial>
  declare rows: ShaderMaterial
  declare columns: ShaderMaterial
  declare flat: Scene
  declare torn: number
  declare homes: Uint8Array
  declare map: WebGLRenderTarget | null
  declare count: WebGLRenderTarget | null
  declare half: WebGLRenderTarget | null
  constructor(body: Fighter, kit: Kit, renderer: THREE.WebGLRenderer, quality: string) {
    this.body = body
    this.kit = kit
    this.r = renderer
    this.low = quality === 'low'
    this.planes = []
    this.pieces = []
    this.state = 'off'
    this.time = 0
    this.left = 0
  }

  build(): void {
    if (this.sets.length) return
    const { body } = this,
      B = body.bones,
      n = B.length,
      H = body.tPose.image.height
    this.limbs = B.map((b, i) => {
      for (let u = i; u >= 0; u = B[u].up) {
        const l = LIMB.find(([r]) => r.test(B[u].name))
        if (l) return l[1]
      }
      return 0
    })
    this.data = new Float32Array(n * H * 4)
    this.tCut = new THREE.DataTexture(this.data, n, H, THREE.RGBAFormat, THREE.FloatType)
    this.tCut.needsUpdate = true
    this.now = new Float32Array(n * H * 4)
    this.tNow = new THREE.DataTexture(this.now, n, H, THREE.RGBAFormat, THREE.FloatType)
    this.tNow.needsUpdate = true
    this.v = sectionUniforms(body, this.kit, this.tCut)
    this.world = new THREE.Matrix4()
    this.root = this.holder()
    this.dark = this.holder()
    body.group.add(this.root)
    this.first = body.shade.children.slice()
    body.shade.add(this.dark)
    this.sets = body.meshes.map((mesh, i) => {
      const { kind } = body.parts[i],
        g = mesh.geometry,
        geo = new THREE.BufferGeometry()
      geo.attributes = g.attributes
      geo.morphAttributes = g.morphAttributes
      geo.morphTargetsRelative = g.morphTargetsRelative
      const own = indices(g),
        ix = new Uint32Array(own.length * 3)
      ix.set(own)
      geo.setIndex(new THREE.BufferAttribute(ix, 1))
      geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 99)
      const si = g.attributes.skinIndex.array,
        sw = g.attributes.skinWeight.array,
        limb = new Uint8Array(si.length / 4),
        sum = new Float32Array(10)
      for (let v = 0; v < limb.length; v++) {
        sum.fill(0)
        for (let k = 0; k < 4; k++) sum[this.limbs[si[v * 4 + k]]] += sw[v * 4 + k]
        let b = 0
        for (let k = 1; k < 10; k++) if (sum[k] > sum[b]) b = k
        limb[v] = b
      }
      const weld = new Int32Array(limb.length),
        seen = new Map<number, number>(),
        at = g.attributes.position.array
      for (let v = 0; v < weld.length; v++) {
        const key =
            Math.round(at[v * 3] * 2e4) * 4294967296 +
            Math.round(at[v * 3 + 1] * 2e4) * 65536 +
            Math.round(at[v * 3 + 2] * 2e4),
          f = seen.get(key)
        if (f === undefined) seen.set(key, (weld[v] = v))
        else weld[v] = f
      }
      return {
        kind,
        mesh,
        geo,
        limb,
        ix,
        own,
        weld,
        up: new Int32Array(limb.length),
        solid: /skin|cloth|leather/.test(kind),
        at: new Float32Array(limb.length * 3),
        code: new Uint8Array(limb.length),
        casts: Boolean(mesh.userData.casts ?? mesh.castShadow),
        ...this.paint(kind, mesh.material, [...body.chapters, SHELL]),
        ranges: [[0, own.length]],
        near: [],
        far: [],
      }
    })
    const most = PIECES * 8 * 30,
      cap = new THREE.BufferGeometry()
    for (const [name, size] of [
      ['position', 3],
      ['normal', 3],
      ['uv', 2],
      ['tile', 4],
    ] as const)
      cap.setAttribute(name, new THREE.BufferAttribute(new Float32Array(most * size), size))
    cap.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 99)
    const skin =
      body.meshes[
        Math.max(
          0,
          body.parts.findIndex((p) => p.kind === 'skin'),
        )
      ]
    this.caps = {
      kind: 'skin',
      cap: true,
      geo: cap,
      most,
      casts: true,
      ...this.paint('skin', skin.material, [INSIDE, body.chapters[body.chapters.length - 1]], true),
      ranges: [[0, 0]],
      near: [],
      far: [],
    }
    this.scene = new THREE.Scene()
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    this.fans = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.ShaderMaterial({
        vertexShader: COUNT.vertex,
        fragmentShader: COUNT.fragment,
        side: THREE.DoubleSide,
        depthTest: false,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendEquation: THREE.AddEquation,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        transparent: true,
        forceSinglePass: true,
      }),
    )
    this.fans.frustumCulled = false
    this.scene.add(this.fans)
    const pass = (f: string) =>
      new THREE.ShaderMaterial({
        vertexShader: COUNT.quad,
        fragmentShader: f,
        uniforms: { tFrom: { value: null }, uDot: { value: new THREE.Vector2() } },
        depthTest: false,
        depthWrite: false,
      })
    this.rows = pass(COUNT.rows)
    this.columns = pass(COUNT.columns)
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.rows)
    this.quad.frustumCulled = false
    this.flat = new THREE.Scene()
    this.flat.add(this.quad)
    this.anatomy()
  }
  get programs(): (ShaderMaterial | THREE.MeshPhysicalMaterial)[] {
    return (this.sets || []).flatMap((s) => [s.mat, s.packed, s.dark])
  }
  holder(): Group<THREE.Object3DEventMap> {
    const g = new THREE.Group()
    const placed = () => {
      if (this.state !== 'open') this.world.copy(this.body.group.matrixWorld)
      return this.world
    }
    g.visible = false
    g.updateMatrixWorld = function () {
      this.matrixWorld.copy(placed())
      for (const c of this.children) c.updateMatrixWorld(true)
    }
    return g
  }
  paint(
    kind: string,
    old: THREE.MeshPhysicalMaterial,
    chapters: Chapter[],
    cap = false,
  ): Pick<Batch, 'mat' | 'packed' | 'dark'> {
    const source: unknown = old.userData.u
    if (!uniforms(source)) throw new Error('Missing fighter material uniforms')
    const u = {
        ...source,
        ...this.v,
        ...(cap && { uRim: { value: [0, 1].map(() => new THREE.Vector4(0, 1, 0, 0)) } }),
      },
      m = new THREE.MeshPhysicalMaterial({ side: cap ? THREE.FrontSide : old.side }),
      body = this.body,
      name = kind === 'skin' || kind === 'eyes' || kind === 'hair' ? kind : 'solid'
    m.defines = { ...old.defines }
    m.shadowSide = cap ? THREE.DoubleSide : old.shadowSide
    m.alphaToCoverage = true
    m.forceSinglePass = true
    m.name = 'cut ' + old.name
    m.userData.u = u
    const draw = whole(old)
    if (draw) {
      m.alphaToCoverage = false
      m.transparent = true
      m.polygonOffset = true
      m.polygonOffsetFactor = -1
      m.polygonOffsetUnits = -2
      m.onBeforeRender = draw
    }
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u)
      s.vertexShader = bind(VERTEX, chapters, kind)
      s.fragmentShader = bind(FRAGMENT[name](), chapters, kind).replace(
        /gl_FragColor = vec4\(c, ([^;]+)\);/,
        'gl_FragColor = vec4(c, ($1) * soft);',
      )
    }
    m.customProgramCacheKey = naming(
      (cap ? 'fighter inside ' : 'fighter cut ') + kind + ' ',
      body,
      () => bind(VERTEX, chapters, kind) + bind(FRAGMENT[name](), chapters, kind),
    )
    const packed = caster(u, kind, true, chapters),
      far = caster(u, kind, false, chapters)
    if (cap) packed.side = far.side = THREE.DoubleSide
    return { mat: m, packed, dark: far }
  }
  copy(set: Batch, k: number): Batch {
    if (set.near[k]) return set
    const make = (material: THREE.MeshPhysicalMaterial | ShaderMaterial, shade: boolean) => {
      const m = new THREE.SkinnedMesh(set.geo, material)
      m.bindMode = THREE.DetachedBindMode
      m.bind(this.body.plainBones, new THREE.Matrix4())
      m.frustumCulled = false
      m.userData.piece = true
      if (set.geo.boundingSphere) m.boundingSphere = set.geo.boundingSphere
      const range = () => set.geo.setDrawRange(...(set.ranges[k] || [0, 0]))
      if (set.mesh) {
        m.morphTargetInfluences = set.mesh.morphTargetInfluences
        m.morphTargetDictionary = set.mesh.morphTargetDictionary
        m.renderOrder = set.mesh.renderOrder
      }
      m.onBeforeShadow = range
      m.onBeforeRender = shade
        ? range
        : (r, scene) => {
            range()
            if (!(material instanceof THREE.MeshPhysicalMaterial)) return
            if (!scene.environment && !material.envMap) {
              material.envMap = this.kit.env()
              material.envMapIntensity = 0.8
              material.needsUpdate = true
            } else if (scene.environment && material.envMap && material.envMap === this.kit.studio) {
              material.envMap = null
              material.needsUpdate = true
            }
          }
      return shade ? m : quiet(m, false)
    }
    const m = (set.near[k] = make(set.mat, false))
    m.castShadow = set.casts && this.body.quality === 'low'
    m.receiveShadow = true
    m.customDepthMaterial = set.packed
    this.root.add(m)
    if (set.casts) this.dark.add((set.far[k] = make(set.dark, true)))
    return set
  }
  anatomy(): void {
    const { body } = this,
      B = body.bones,
      ix = (s: string) => requiredJoint(body.index, s),
      at = (s: string) => B[ix(s)].p,
      out: SectionBone[] = [],
      bone = (joint: string, a: number[], b: number[], r: number, flesh: number, limb: number) =>
        out.push({
          i: ix(joint),
          a,
          b,
          r,
          flesh,
          limb,
          spine: limb === 0 && /^(pelvis|spine)/.test(joint) && a[2] === 0 && b[2] === 0,
        }),
      size = body.skeleton.size
    const s = this.sets.find((x) => x.kind === 'skin') || this.sets[0],
      p = s.mesh.geometry.attributes.position.array,
      back = (y: number) => {
        let x = 0
        for (let v = 0; v < p.length; v += 3)
          if (Math.abs(p[v + 1] - y) < 0.03 && Math.abs(p[v + 2]) < 0.035 && p[v] < x) x = p[v]
        return x
      }
    const row = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head'].map((k) => {
      const q = at(k)
      return [
        k === 'Head' ? q[0] - 0.012 : k === 'neck_01' ? (q[0] + back(q[1]) + 0.04) / 2 : back(q[1]) + 0.066,
        q[1],
        0,
      ]
    })
    for (let i = 0; i < 5; i++)
      bone(
        ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01'][i],
        row[i],
        row[i + 1],
        [0.021, 0.021, 0.019, 0.017, 0.012][i] * size,
        i < 4 ? 0.13 : 0.06,
        i < 4 ? 0 : 1,
      )
    for (const [t, k, e] of [
      ['_r', 2, 1],
      ['_l', 4, -1],
    ] as const) {
      const S = at('upperarm' + t),
        E = at('lowerarm' + t),
        W = at('hand' + t),
        H = at('thigh' + t),
        K = at('calf' + t),
        F = at('foot' + t),
        T = at('ball' + t),
        f = [0.0105 * size, 0, 0]
      bone('clavicle' + t, at('clavicle' + t), S, 0.0062 * size, 0.05, 0)
      bone('upperarm' + t, S, E, 0.011 * size, 0.052, k)
      bone('lowerarm' + t, add(E, f), add(W, mad([0, 0, 0], f, 0.9)), 0.0066 * size, 0.038, k + 1)
      bone('lowerarm' + t, sub(E, f), sub(W, mad([0, 0, 0], f, 0.9)), 0.0064 * size, 0.038, k + 1)
      for (const n of ['index', 'middle', 'pinky']) bone('hand' + t, W, at(n + '_02' + t), 0.0042 * size, 0.018, k + 1)
      bone('pelvis', [row[0][0] + 0.02, row[0][1] + 0.05, e * 0.025], H, 0.015 * size, 0.09, 0)
      bone('thigh' + t, H, K, 0.0148 * size, 0.08, k + 4)
      bone('calf' + t, add(K, [0.008, 0, -e * 0.006]), add(F, [0.006, 0, -e * 0.004]), 0.0125 * size, 0.05, k + 5)
      bone('calf' + t, add(K, [-0.016, -0.03, e * 0.022]), add(F, [-0.012, 0, e * 0.02]), 0.0058 * size, 0.05, k + 5)
      bone('foot' + t, F, T, 0.013 * size, 0.035, k + 5)
    }
    this.lines = out
    const lo = [9, 9, 9],
      hi = [-9, -9, -9],
      base = at('Head')[1] + 0.055
    for (let v = 0; v < s.limb.length; v++)
      if (s.limb[v] === 1 && p[v * 3 + 1] > base)
        for (let c = 0; c < 3; c++) {
          lo[c] = Math.min(lo[c], p[v * 3 + c])
          hi[c] = Math.max(hi[c], p[v * 3 + c])
        }
    const top = hi[1] - 0.0115,
      low = base + 0.012
    this.v.uSkull.value.set((lo[0] + hi[0]) / 2 - 0.004, (top + low) / 2, 0, 0)
    this.v.uSkullR.value.set((hi[0] - lo[0]) / 2 - 0.0165, (top - low) / 2, Math.min(hi[2], -lo[2]) - 0.0155, 0)
    const k = this.v.uSkull.value
    bone('Head', [k.x, base - 0.06, 0], [k.x, k.y + 0.03, 0], -1, 0.078, 1)
    bone('Head', [k.x - 0.012, base - 0.03, 0.06], [hi[0] - 0.03, base - 0.088, 0.012], 0.0065, 1e-6, 1)
    bone('Head', [k.x - 0.012, base - 0.03, -0.06], [hi[0] - 0.03, base - 0.088, -0.012], 0.0065, 1e-6, 1)
    this.v.uHigh.value.set(at('spine_02')[1] + 0.01, at('neck_01')[1] - 0.035, row[3][0] + 0.085, 0)
  }

  set(planes: Plane[] = [], { open = 0, line = 0 }: { open?: number; line?: number } = {}): Cuts | null {
    this.heal()
    if (!planes?.length) return null
    this.build()
    const M = this.body.group
    M.updateMatrixWorld(true)
    const back = M.matrixWorld.clone().invert(),
      e = M.matrixWorld.elements
    this.planes = planes.slice(0, MOST).map(({ at, normal }) => {
      const p = new THREE.Vector3(...at).applyMatrix4(back).toArray(),
        n = unit([0, 4, 8].map((k) => dot([e[k], e[k + 1], e[k + 2]], normal))),
        q: Vec3 = len(n) > 0.5 ? n : [0, 1, 0]
      return { at: p, normal: q, joint: requiredJoint(this.body.index, 'pelvis') }
    })
    this.hold()
    find(this)
    this.v.uLine.value.fill(0)
    this.show('line')
    const cuts = controls(this)
    this.cuts = this.body.cuts = cuts
    if (open > 0) {
      this.cuts.line(1)
      this.open(open)
    } else if (line > 0) this.cuts.line(line)
    return this.cuts
  }
  hold(): void {
    const { body, data } = this,
      n = body.bones.length
    data.set(body.pose)
    for (let i = 0; i < n; i++) {
      const o = (2 * n + i) * 4
      data[o] = data[o + 1] = data[o + 2] = 0
      data[o + 3] = this.limbs[i]
    }
    this.tCut.needsUpdate = true
    this.P = body.P.map((p): Vec3 => [...p])
    this.D = body.D.map((q): Quat => [...q])
  }
  follow(): void {
    const n = this.body.bones.length * 8,
      now = this.body.pose
    let far = 0
    for (let i = 0; i < n; i++) if (i % 4 !== 3 || i < n / 2) far = Math.max(far, Math.abs(now[i] - this.data[i]))
    if (far < 1e-4) return
    const { P, D } = this
    this.hold()
    for (const p of this.planes) {
      const j = p.joint,
        q = qmul(this.D[j], qinv(D[j]))
      p.at = add(this.P[j], rot(q, sub(p.at, P[j])))
      p.normal = unit(rot(q, p.normal))
    }
    find(this)
  }

  sort(list: Cell[]): void {
    this.sets.forEach((s, part) => {
      let o = s.own.length
      const room = s.ix.length
      s.ranges = [[0, s.own.length]]
      for (const c of list) {
        const from = o
        for (const t of c.tris[part]) {
          if (o + 3 > room) break
          s.ix[o++] = s.own[t]
          s.ix[o++] = s.own[t + 1]
          s.ix[o++] = s.own[t + 2]
        }
        s.ranges.push([from, o - from])
      }
      if (!s.geo.index) throw new Error('Missing section index')
      s.geo.index.needsUpdate = true
    })
  }
  section(axes: Axis[]): void {
    const N = axes.length,
      big = N <= 2,
      dots = this.low ? (big ? 256 : 128) : big ? 512 : 256,
      cols = big ? 2 : 4,
      rows = big ? 1 : 2,
      W = cols * dots,
      H = rows * dots,
      v = this.v
    if (!this.map || this.map.width !== W) {
      this.drop()
      const make = (o: THREE.RenderTargetOptions) =>
        new THREE.WebGLRenderTarget(W, H, {
          type: THREE.HalfFloatType,
          format: THREE.RGBAFormat,
          depthBuffer: false,
          minFilter: THREE.NearestFilter,
          magFilter: THREE.NearestFilter,
          ...o,
        })
      this.count = make({ samples: 4 })
      this.half = make({})
      this.map = make({
        minFilter: THREE.LinearMipmapLinearFilter,
        magFilter: THREE.LinearFilter,
        generateMipmaps: true,
      })
    }
    axes.forEach((a, i: number) => {
      const c = [(a.lo[0] + a.hi[0]) / 2, (a.lo[1] + a.hi[1]) / 2],
        s = (Math.max(0.02, a.hi[0] - a.lo[0], a.hi[1] - a.lo[1]) * dots) / (dots - 12)
      a.from = [c[0] - s / 2, c[1] - s / 2]
      a.span = s
      a.dot = s / dots
      a.tile = [(i % cols) / cols, Math.floor(i / cols) / rows, 1 / cols, 1 / rows]
    })
    const p: number[] = []
    for (const a of axes) {
      const at = (x: number[]) => [
        (a.tile[0] + ((x[0] - a.from[0]) / a.span) * a.tile[2]) * 2 - 1,
        (a.tile[1] + ((x[1] - a.from[1]) / a.span) * a.tile[3]) * 2 - 1,
        0,
      ]
      for (const l of a.loops) for (let k = 2; k < l.length; k++) p.push(...at(l[0]), ...at(l[k - 1]), ...at(l[k]))
    }
    this.fans.geometry.dispose()
    this.fans.geometry = new THREE.BufferGeometry()
    this.fans.geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(p.length ? new Float32Array(p) : new Float32Array(9), 3),
    )
    const r = this.r,
      old = r.getRenderTarget(),
      auto = r.autoClear,
      sh = r.shadowMap.autoUpdate,
      cc = r.getClearColor(new THREE.Color()),
      ca = r.getClearAlpha()
    if (!this.count || !this.half) throw new Error('Missing cross-section targets')
    try {
      r.shadowMap.autoUpdate = false
      r.autoClear = true
      r.setClearColor(0, 0)
      r.setRenderTarget(this.count)
      r.render(this.scene, this.cam)
      for (const [m, from, to] of [
        [this.rows, this.count, this.half],
        [this.columns, this.half, this.map],
      ] as const) {
        m.uniforms.tFrom.value = from.texture
        const pixel: unknown = m.uniforms.uDot.value
        if (!(pixel instanceof THREE.Vector2)) throw new Error('Missing section pixel size')
        pixel.set(1 / W, 1 / H)
        this.quad.material = m
        r.setRenderTarget(to)
        r.render(this.flat, this.cam)
      }
    } finally {
      r.setRenderTarget(old)
      r.setClearColor(cc, ca)
      r.autoClear = auto
      r.shadowMap.autoUpdate = sh
    }
    v.tSection.value = this.map.texture
  }
  drop(): void {
    for (const t of [this.count, this.half, this.map]) t?.dispose()
    this.count = this.half = this.map = null
    if (this.v) this.v.tSection.value = this.kit.black
  }
  faces(axes: Axis[]): void {
    const c = this.caps,
      g = c.geo.attributes
    let o = 0
    c.ranges = [[0, 0]]
    for (const p of this.pieces) {
      const from = o
      this.planes.forEach((q, i: number) => {
        if (!p.side[i] || !(p.cut & (1 << i))) return
        const a = axes[i],
          w = dot(q.normal, q.at),
          s = p.side[i],
          corner = (x: number, y: number) =>
            mad(mad(mad([0, 0, 0], q.normal, w), a.u, a.from[0] + x * a.span), a.v, a.from[1] + y * a.span)
        const b = p.box?.[i],
          e = 0.012,
          x0 = b ? clamp((b.lo[0] - a.from[0]) / a.span - e) : 0,
          x1 = b ? clamp((b.hi[0] - a.from[0]) / a.span + e) : 1,
          y0 = b ? clamp((b.lo[1] - a.from[1]) / a.span - e) : 0,
          y1 = b ? clamp((b.hi[1] - a.from[1]) / a.span + e) : 1
        let list = x1 > x0 && y1 > y0 ? [corner(x0, y0), corner(x1, y0), corner(x1, y1), corner(x0, y1)] : []
        this.planes.forEach((b, j: number) => {
          if (j === i || !p.side[j] || !list.length) return
          const bw = dot(b.normal, b.at),
            d = list.map((x) => p.side[j] * (dot(x, b.normal) - bw)),
            next: Vec3[] = []
          list.forEach((x, k) => {
            const e = (k + 1) % list.length
            if (d[k] >= 0) next.push(x)
            if (d[k] >= 0 !== d[e] >= 0) next.push(mix3(x, list[e], d[k] / (d[k] - d[e])))
          })
          list = next
        })
        if (list.length < 3) return
        if (s > 0) list.reverse()
        const n = mad([0, 0, 0], q.normal, -s)
        for (let k = 2; k < list.length && o + 3 <= c.most; k++)
          for (const x of [list[0], list[k - 1], list[k]]) {
            const u = (dot(x, a.u) - a.from[0]) / a.span,
              v = (dot(x, a.v) - a.from[1]) / a.span
            g.position.setXYZ(o, ...x)
            g.normal.setXYZ(o, ...n)
            g.uv.setXY(o, u, v)
            g.tile.setXYZW(o, a.tile[0] + u * a.tile[2], a.tile[1] + v * a.tile[3], a.dot, i)
            o++
          }
      })
      c.ranges.push([from, o - from])
    }
    for (const k of ['position', 'normal', 'uv', 'tile']) g[k].needsUpdate = true
  }
  skeleton(): void {
    const v = this.v,
      B = this.body.bones,
      to = (i: number, p: number[]) => add(this.P[i], rot(this.D[i], sub(p, B[i].p)))
    v.uBones.value = Math.min(BONES, this.lines.length)
    this.lines.slice(0, BONES).forEach((l, k) => {
      v.uBoneA.value[k].set(...to(l.i, l.a), l.r)
      v.uBoneB.value[k].set(...to(l.i, l.b), l.flesh)
      v.uBoneK.value[k] = l.limb + (l.spine ? 16 : 0)
    })
    for (const [u, name] of [
      ['uChest', 'spine_03'],
      ['uHead', 'Head'],
    ] as const) {
      const i = requiredJoint(this.body.index, name)
      v[u].value
        .compose(
          new THREE.Vector3(...sub(this.P[i], rot(this.D[i], B[i].p))),
          new THREE.Quaternion(...this.D[i]),
          new THREE.Vector3(1, 1, 1),
        )
        .invert()
    }
  }

  show(state: string): void {
    this.state = state
    const on = state !== 'off',
      whole = state === 'line' || state === 'warm'
    if (!this.sets.length) return
    for (const m of this.body.meshes) m.visible = !on
    for (const m of this.first) m.visible = !on
    this.root.visible = this.dark.visible = on
    const all = new THREE.Matrix4()
    all.elements.fill(0)
    all.elements[8] = ALL
    const use = (set: Batch, k: number, shown: boolean, M: Matrix4) => {
      if (shown) this.copy(set, k)
      const a = set.near[k],
        b = set.far[k]
      if (a) {
        a.visible = shown
        if (shown) a.bindMatrix.copy(M)
      }
      if (b) {
        b.visible = shown
        if (shown) b.bindMatrix.copy(M)
      }
    }
    for (const set of [...this.sets, this.caps])
      for (let k = 0; k <= PIECES; k++) {
        const p = this.pieces[k - 1]
        use(
          set,
          k,
          on && (k === 0 ? whole && (!set.cap || state === 'warm') : state === 'open' && !!p && set.ranges[k]?.[1] > 0),
          k === 0 ? all : p?.M,
        )
      }
    const { body, v } = this,
      live = body.u,
      still = state === 'open'
    if (still) {
      this.now.set(this.data)
      this.tNow.needsUpdate = true
    }
    v.uPose.value = still ? this.tNow : body.tPose
    v.uSwell.value = still ? Float32Array.from(live.uSwell.value) : live.uSwell.value
    v.uWork.value = still ? Float32Array.from(live.uWork.value) : live.uWork.value
    v.uWaveAt.value = still ? CALM : live.uWaveAt.value
    if (still) body.marks = () => this.marks()
    else Reflect.deleteProperty(body, 'marks')
  }
  *marks(): Generator<Vec3, void, unknown> {
    const v = new THREE.Vector3()
    for (const p of this.pieces)
      for (let i = 0; i < p.points.length; i++) {
        v.set(...add(add(p.centre, p.place), rot(p.turn, p.points[i]))).applyMatrix4(this.world)
        yield [v.x, v.y, v.z]
      }
  }

  open(push = 0.6): void {
    if (this.state !== 'line') return
    this.follow()
    this.time = 0
    this.left = 0
    this.v.uBleed.value = 0
    this.body.group.updateMatrixWorld(true)
    this.world.copy(this.body.group.matrixWorld)
    const luck = chance(7 + this.pieces.length * 13)
    for (const p of this.pieces) {
      const low = Math.min(...p.points.map((q) => q[1])) + p.centre[1],
        stands = low < 0.03,
        light = 1.25 - 0.5 * clamp(p.mass / 45)
      let v = [0, 0, 0]
      this.planes.forEach((q, i: number) => {
        if (p.side[i] && p.cut & (1 << i)) v = mad(v, q.normal, p.side[i])
      })
      const l = len(v)
      if (l > 1) v = v.map((x) => x / l)
      if (v[1] > 0.3) {
        const down = [v[0], 0, v[2]],
          k = len(down)
        v = add(
          mad([0, 0, 0], v, 0.35),
          k > 0.02 ? mad([0, 0, 0], down, 0.9 / k) : [luck.sign() * 0.8, 0, luck.range(-0.5, 0.5)],
        )
      } else if (v[1] < -0.3) v = mad([0, 0, 0], v, 0.3)
      p.speed = v.map((x) => x * push * light)
      p.spin = add(
        [luck.range(-1, 1), luck.range(-0.6, 0.6), luck.range(-1, 1)].map((x) => x * push * 1.3 * light),
        [v[2] * push * 1.2, 0, -v[0] * push * 1.2],
      )
      for (const r of p.ropes) r.v = r.x.map(() => p.speed.slice())
      if (stands) {
        p.speed[1] = 0
        p.spin = p.spin.map((x: number) => x * 0.3)
        const d = unit([v[0] || luck.sign() * 0.4, 0, v[2] * 0.6 + luck.range(-0.25, 0.25)])
        p.fall = d
      }
      p.was = { place: [...p.place], turn: [...p.turn] }
    }
    this.show('open')
    lay(this, 1)
  }
  heal(): void {
    if (this.state === 'off') return
    this.show('off')
    this.v.uLine.value.fill(0)
    this.v.uBleed.value = 0
    this.pieces = []
    this.planes = []
    this.cuts = this.body.cuts = null
    this.drop()
  }

  update(dt: number): void {
    update(this, dt)
  }
  warm(on: boolean): void {
    if (on) {
      if (this.state !== 'off') return
      this.build()
      const p = this.body.P[requiredJoint(this.body.index, 'spine_02')]
      this.planes = [{ at: p, normal: [0, 1, 0], joint: requiredJoint(this.body.index, 'pelvis') }]
      this.hold()
      find(this)
      this.caps.ranges[0] = [0, 3]
      this.show('warm')
    } else if (this.state === 'warm') this.heal()
  }
  reset(): void {
    this.heal()
  }
  dispose(): void {
    this.heal()
    if (!this.sets.length) return
    for (const s of [...this.sets, this.caps]) {
      s.mat.dispose()
      s.packed.dispose()
      s.dark.dispose()
      s.geo.dispose()
    }
    this.fans.material.dispose()
    this.fans.geometry.dispose()
    this.rows.dispose()
    this.columns.dispose()
    this.quad.geometry.dispose()
    this.tCut.dispose()
    this.tNow.dispose()
    this.root.removeFromParent()
    this.dark.removeFromParent()
    this.sets = []
  }
}
