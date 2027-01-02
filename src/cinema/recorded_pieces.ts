import type { CinemaWorld } from './scene.ts'
import type { RecordedMember } from '../fighter/cast.ts'
import type { Vec3 } from '../math.ts'
import type { Span } from '../sim/types.ts'
import type { Group, Plane, Matrix4, Vector3, Quaternion } from 'three'
import type { WebGLProgramParametersWithUniforms } from 'three'
import type { Color, Vector2, Vector4, WebGLRenderer } from 'three'
import * as THREE from 'three'
import { bodyMesh } from '../geometry.ts'
import { CUTS, MOST, NEVER } from '../fighter/shared/cuts.ts'
import { mixes, solid } from '../fighter/shared/materials.ts'

const X = new THREE.Vector3(),
  Y = new THREE.Vector3(),
  Q = new THREE.Quaternion()
const open = (r: WebGLRenderer) => {
    const gl = r.getContext()
    r.state.enable(gl.CULL_FACE)
    gl.disable(gl.CULL_FACE)
  },
  close = (r: WebGLRenderer) => {
    const gl = r.getContext()
    r.state.enable(gl.CULL_FACE)
    gl.enable(gl.CULL_FACE)
  }
const BONE: [RegExp, number][] = [
    [/^thigh/, 0.0165],
    [/^calf/, 0.014],
    [/^lowerarm/, 0.0095],
    [/^upperarm/, 0.012],
    [/^pelvis|^spine/, 0.021],
    [/^neck/, 0.015],
  ],
  NOT = /^x_|^clavicle|_top$|_mid$|_end$/

const STEEL = `varying vec3 vOwnAt, vWorldAt; uniform vec4 uHeat; float runs = 9.;
${CUTS.top('steel')}
vec3 heatOf(float t) { t = clamp(t, 0., 1.12); float c = t * t * t; return vec3(9.5 * c, 5.4 * c * c, 2.1 * c * c * c * t); }
float plates(vec3 p) { vec3 c = floor(p), f = p - c; float a = 9., b = 9.; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec3 o = vec3(x, y, z), q = c + o, v = o + vec3(fract(sin(dot(q, vec3(127.1, 311.7, 74.7))) * 43758.5453), fract(sin(dot(q, vec3(269.5, 183.3, 246.1))) * 43758.5453), fract(sin(dot(q, vec3(113.5, 271.9, 124.6))) * 43758.5453)) * .86 - f; float d = dot(v, v); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return sqrt(b) - sqrt(a); }
void main() {`
const CAST = {
  'void main() {': STEEL,
  '#include <clipping_planes_fragment>': CUTS.cut('steel'),
  '#include <fog_fragment>': `{ vec3 c = gl_FragColor.rgb;\n${CUTS.end('steel')}\n  gl_FragColor.rgb = c; }\n  #include <fog_fragment>`,
  '#include <map_fragment>': `vec3 oreAt = vOwnAt * uHeat.w; float hot = uHeat.x, coldK = 1. - smoothstep(.36, .88, hot), oreGap = plates(oreAt * vec3(23., 17., 23.) + cutNoise(oreAt * 36.) * .9), oreBig = cutNoise(oreAt * 8.) * .55 + cutNoise(oreAt * 21.) * .30 + cutNoise(oreAt * 60.) * .15, oreTh = mix(1.04, -.12, coldK),
    crust = smoothstep(oreTh - .05, oreTh + .05, oreBig) * smoothstep(mix(.10, .012, coldK), mix(.22, .055, coldK), oreGap + (cutNoise(oreAt * 140.) - .5) * .05), sand = cutNoise(oreAt * 330.), pit = smoothstep(.70, .82, cutNoise(oreAt * 120.)), bare = smoothstep(.62, .70, cutNoise(oreAt * 15. + 9.) * .6 + cutNoise(oreAt * 44.) * .4);
  diffuseColor.rgb = mix(vec3(.036, .037, .040) * (.62 + .8 * cutNoise(oreAt * 45.)), vec3(.15, .145, .14), bare * .7) * (.80 + .36 * sand) * (1. - .55 * pit); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.070, .040, .026), .20 * smoothstep(.50, .75, cutNoise(oreAt * 19. + 7.))); diffuseColor.rgb *= mix(.35, 1., crust);`,
  '#include <roughnessmap_fragment>':
    'float roughnessFactor = clamp(mix(.26, mix(.78, .46, bare), max(crust, coldK)) + (sand - .5) * .20 + pit * .2, .2, 1.);',
  '#include <metalnessmap_fragment>': 'float metalnessFactor = mix(.45, .85, bare);',
  '#include <normal_fragment_maps>': `{ float tall = crust * .0014 + cutNoise(oreAt * 60.) * .0012 * coldK + sand * .00020 * coldK - pit * .0010 * coldK + cutNoise(oreAt * vec3(34., 7., 34.) + vec3(0., uHeat.y * 1.5, 0.)) * .0044; vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1) * faceDirection;
  normal = normalize(abs(det) * normal - sign(det) * (dFdx(tall) * r1 + dFdy(tall) * r2)); }`,
}
const THICK = `#include <begin_vertex>
  { vec3 q = position * uHeat.w; float run = sin(q.x * 61. + sin(q.y * 7.) * 1.6) * sin(q.z * 57. + sin(q.y * 9. + 2.) * 1.4), lump = sin(q.x * 23. + 1.) * sin(q.y * 19.) * sin(q.z * 27. + 2.); transformed += normalize(objectNormal) * (.0064 + .0032 * run + .0030 * lump) / uHeat.w; }`
function molten(s: WebGLProgramParametersWithUniforms) {
  s.vertexShader = s.vertexShader
    .replace(
      'void main() {',
      () => 'varying vec3 vOwnAt, vWorldAt; uniform vec4 uHeat;\nvoid main() { vOwnAt = position;',
    )
    .replace('#include <begin_vertex>', () => THICK)
    .replace(
      '#include <project_vertex>',
      () => '#include <project_vertex>\n  vWorldAt = (modelMatrix * vec4(transformed, 1.)).xyz;',
    )
  for (const [a, b] of Object.entries(CAST)) s.fragmentShader = s.fragmentShader.replace(a, () => b)
}

interface Part {
  root: Group
  planes: Plane[]
  cuts: Vector4[]
  show: Vector3
  home: Matrix4
  side: Vector3
  bones: Vector4[]
  M: Matrix4
  at: Vector3
  mid: Vector3
  q: Quaternion
  v: Vector3
  w: Vector3
  points: Vector3[]
  own: Plane[]
  which: number[]
  used: boolean
  rest: number
}
interface Uniforms {
  uLine: THREE.IUniform<Color>
  uInside: THREE.IUniform<Color>
  uEdge: THREE.IUniform<Vector4>
  uHeat: THREE.IUniform<Vector4>
  uSoak: THREE.IUniform<Vector4>
  uRag: THREE.IUniform<Vector2>
}
export type CutPlane = [point: number[], normal: number[]]
type Impact = [x: number, z: number, speed: number]
type Limb = [from: number, to: number, radius: number]
type Kick = [velocity: Vec3, spin: Vec3]
export class Pieces {
  declare world: CinemaWorld
  declare h: RecordedMember
  declare joints: Vector3[]
  declare G: Matrix4
  declare base: Plane[]
  declare u: Uniforms
  declare list: Part[]
  declare limbs: Limb[]
  declare steel: boolean
  declare scale: number
  declare free: boolean
  constructor(
    world: CinemaWorld,
    h: RecordedMember,
    { count = 6, steel = false }: { count?: number; steel?: boolean } = {},
  ) {
    if (world.gl) world.gl.localClippingEnabled = true
    Object.assign(this, { world, h, steel, joints: [], scale: 1 })
    const v = <T>(x: T) => ({ value: x })
    this.u = {
      uLine: v(new THREE.Color(7, 2.3, 0.5)),
      uInside: v(new THREE.Color(0x191b1e)),
      uEdge: v(new THREE.Vector4(0, 0.005, 0, 1)),
      uHeat: v(new THREE.Vector4(0, 0, -99, 1)),
      uSoak: v(new THREE.Vector4(0.034, 0.0016, 0.0012, 0)),
      uRag: v(steel ? new THREE.Vector2(0.016, 21) : new THREE.Vector2(0.0018, 60)),
    }
    {
      const g = h.body.meshes[0].geometry
      g.computeBoundingBox()
      const b = g.boundingBox
      if (!b) throw new Error('Missing fighter bounds')
      const l = Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z)
      this.scale = l > 20 ? 0.01 : 1
    }
    this.list = Array.from({ length: count }, () => this.make())
    this.hide()
  }
  make(): Part {
    const { body } = this.h,
      full =
        this.steel ||
        body.parts.some(
          (p) =>
            p.kind === 'cloth' &&
            p.geometry.attributes.position.count >
              4 * (body.parts.find((q) => q.kind === 'skin')?.geometry.attributes.position.count || 0),
        ),
      own = {
        uCutAt: { value: Array.from({ length: MOST }, () => new THREE.Vector4(0, 1, 0, NEVER)) },
        uHome: { value: new THREE.Matrix4() },
        uSide: { value: new THREE.Vector3(1, 1, 1) },
        uBone: { value: Array.from({ length: MOST * 3 }, () => new THREE.Vector4()) },
      }
    const root = new THREE.Group(),
      planes = Array.from({ length: MOST }, () => new THREE.Plane(new THREE.Vector3(0, 1, 0), NEVER)),
      show = { value: new THREE.Vector3(1, 1, 1) }
    root.matrixAutoUpdate = false
    for (const m of body.meshes) {
      const kind = body.parts?.find((p) => p.geometry === m.geometry)?.kind || 'skin',
        base = m.material,
        cut = { ...own, uShow: show, uCutOn: { value: full || kind === 'skin' ? 2 : 1 } }
      const c = this.steel
        ? new THREE.MeshStandardMaterial({ color: 0x8f9296, metalness: 1, roughness: 0.34 })
        : solid(
            new THREE.MeshPhysicalMaterial({
              side: base.side,
              transparent: base.transparent,
              depthWrite: base.depthWrite,
            }),
            mixes(base),
          )
      if (this.steel) c.side = THREE.DoubleSide
      else c.defines = { ...base.defines }
      c.shadowSide = THREE.FrontSide
      c.forceSinglePass = true
      c.onBeforeCompile = (s, r) => {
        if (this.steel) molten(s)
        else base.onBeforeCompile(s, r)
        Object.assign(s.uniforms, this.u, cut)
      }
      c.customProgramCacheKey = () => (this.steel ? 'casting' : base.customProgramCacheKey())
      const o = bodyMesh(m.geometry, c)
      if (m.morphTargetInfluences) {
        o.morphTargetInfluences = m.morphTargetInfluences
        o.morphTargetDictionary = m.morphTargetDictionary
      }
      o.bindMode = 'detached'
      o.bind(body.skeleton, new THREE.Matrix4())
      o.frustumCulled = false
      o.castShadow = kind !== 'eyes'
      o.receiveShadow = true
      o.layers.set(3)
      o.matrixAutoUpdate = false
      o.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
      o.onBeforeShadow = (r, mesh, eye, lamp, g, depth) => {
        depth.clippingPlanes = planes
        depth.clipShadows = true
      }
      if (!this.steel)
        o.onBeforeRender = (r) => {
          if (c.envMap !== base.envMap) {
            c.envMap = base.envMap
            c.envMapIntensity = base.envMapIntensity
            c.needsUpdate = true
          }
          if (c.side !== THREE.DoubleSide) open(r)
        }
      if (!this.steel && c.side !== THREE.DoubleSide) o.onAfterRender = close
      root.add(o)
    }
    root.traverse((o) => o.layers.set(3))
    this.world.scene.add(root)
    return {
      root,
      planes,
      cuts: own.uCutAt.value,
      show: show.value,
      home: own.uHome.value,
      side: own.uSide.value,
      bones: own.uBone.value,
      M: new THREE.Matrix4(),
      at: new THREE.Vector3(),
      mid: new THREE.Vector3(),
      q: new THREE.Quaternion(),
      v: new THREE.Vector3(),
      w: new THREE.Vector3(),
      points: [],
      own: [],
      which: [],
      used: false,
      rest: 0,
    }
  }
  get on(): boolean {
    return this.list.some((x) => x.used)
  }
  cut(planes: CutPlane[], parts: Span[][]): void {
    const { body, anim } = this.h,
      G = body.group
    G.updateMatrixWorld(true)
    this.G = G.matrixWorld.clone()
    this.joints = (body.P || anim.P).map((p) => new THREE.Vector3(...p).applyMatrix4(this.G))
    this.base = planes.map(([p, n]) =>
      new THREE.Plane().setFromNormalAndCoplanarPoint(X.fromArray(n).normalize(), Y.fromArray(p)),
    )
    this.list.forEach((x, i) => {
      const own = parts[i]
      x.used = !!own
      x.root.visible = x.used
      if (!own) return
      x.own = own.map(([k, side]) => (side > 0 ? this.base[k].clone() : this.base[k].clone().negate()))
      x.which = own.map((o) => o[0])
      x.show.set(1, 1, 1)
      own.forEach(([, side], j) => x.side.setComponent(j, side))
      this.marrow(x)
      const inside = this.joints.filter((p) => x.own.every((c) => c.distanceToPoint(p) > -0.015))
      x.points = inside.length ? inside : [this.joints[0].clone()]
      x.mid.set(0, 0, 0)
      for (const p of x.points) x.mid.addScaledVector(p, 1 / x.points.length)
      x.at.copy(x.mid)
      x.q.identity()
      x.v.set(0, 0, 0)
      x.w.set(0, 0, 0)
      x.rest = 0
      this.place(x)
    })
    body.group.visible = false
    this.free = false
  }
  marrow(x: Part): void {
    const list = this.h.body.bones
    this.limbs ||= list.flatMap((b, i): Limb[] => {
      const r = b.up >= 0 && !NOT.test(b.name) && BONE.find(([n]) => n.test(list[b.up].name))?.[1]
      return r ? [[b.up, i, r]] : []
    })
    x.bones.forEach((b) => b.set(0, 0, 0, 0))
    x.own.forEach((plane, j: number) => {
      const found: [number, Vector3][] = []
      for (const [up, i, r] of this.limbs) {
        const a = this.joints[up],
          c = this.joints[i]
        if (!a || !c) continue
        const da = plane.distanceToPoint(a),
          dc = plane.distanceToPoint(c)
        if (da * dc > 0 || da === dc) continue
        const p = a.clone().lerp(c, da / (da - dc))
        if (x.own.every((o) => o === plane || o.distanceToPoint(p) > -0.02)) found.push([r, p])
      }
      found
        .sort((a, b) => b[0] - a[0])
        .slice(0, 3)
        .forEach(([r, p], i) => x.bones[j * 3 + i].set(p.x, p.y, p.z, r))
    })
  }
  slide(k: number, place: number[]): void {
    this.base[k].setFromNormalAndCoplanarPoint(X.copy(this.base[k].normal), Y.fromArray(place))
    for (const x of this.list)
      if (x.used) {
        let moved = false
        x.which.forEach((w, j) => {
          if (w === k) {
            moved = true
            const n = x.own[j].normal,
              same = n.dot(this.base[k].normal) > 0
            x.own[j].copy(this.base[k])
            if (!same) x.own[j].negate()
          }
        })
        if (moved) this.marrow(x)
        this.place(x)
      }
  }
  lines(amounts: number[]): void {
    for (const x of this.list) if (x.used) x.which.forEach((k, j) => x.show.setComponent(j, amounts[k] ?? 1))
  }
  follow(): void {
    const { body, anim } = this.h,
      G = body.group
    G.updateMatrixWorld(true)
    this.G.copy(G.matrixWorld)
    ;(body.P || anim.P).forEach((p, i) => this.joints[i] && this.joints[i].set(...p).applyMatrix4(this.G))
    for (const x of this.list)
      if (x.used) {
        this.marrow(x)
        this.place(x)
      }
  }
  place(x: Part): void {
    x.M.makeRotationFromQuaternion(x.q)
    X.copy(x.mid).applyQuaternion(x.q)
    x.M.setPosition(x.at.x - X.x, x.at.y - X.y, x.at.z - X.z)
    x.home.copy(x.M).invert()
    x.root.matrix.multiplyMatrices(x.M, this.G)
    for (const o of x.root.children) o.matrix.identity()
    x.root.matrixWorldNeedsUpdate = true
    for (let j = 0; j < MOST; j++) {
      const p = x.planes[j]
      if (x.own[j]) p.copy(x.own[j]).applyMatrix4(x.M)
      else p.set(X.set(0, 1, 0), NEVER)
      x.cuts[j].set(p.normal.x, p.normal.y, p.normal.z, p.constant)
    }
  }
  push(fn: (index: number, at: Vec3) => Kick): void {
    this.free = true
    this.list.forEach((x, i) => {
      if (!x.used) return
      const [v, w] = fn(i, x.mid.toArray())
      x.v.set(...v)
      x.w.set(...w)
    })
  }
  update(dt: number, floor = 0, fat = 0.075): Impact[] {
    if (!this.free || !(dt > 0)) return []
    const hits: Impact[] = [],
      n = Math.max(1, Math.ceil(dt / 0.008)),
      h = dt / n
    for (const x of this.list) {
      if (!x.used) continue
      const I = 0.045
      for (let k = 0; k < n; k++) {
        x.v.y -= 9.8 * h
        x.at.addScaledVector(x.v, h)
        const l = x.w.length()
        if (l > 1e-4) {
          Q.setFromAxisAngle(X.copy(x.w).multiplyScalar(1 / l), l * h)
          x.q.premultiply(Q).normalize()
        }
        let deep = 0,
          touch = 0
        for (const p of x.points) {
          const r = Y.copy(p).sub(x.mid).applyQuaternion(x.q),
            y = x.at.y + r.y - fat - floor
          if (y > 0) continue
          deep = Math.min(deep, y)
          touch++
          const vx = x.v.x + x.w.y * r.z - x.w.z * r.y,
            vy = x.v.y + x.w.z * r.x - x.w.x * r.z,
            vz = x.v.z + x.w.x * r.y - x.w.y * r.x
          const push = (nx: number, ny: number, nz: number, vn: number, soft: number) => {
            const cx = r.y * nz - r.z * ny,
              cy = r.z * nx - r.x * nz,
              cz = r.x * ny - r.y * nx,
              j = (-vn * soft) / (1 + (cx * cx + cy * cy + cz * cz) / I)
            x.v.x += nx * j
            x.v.y += ny * j
            x.v.z += nz * j
            x.w.x += (cx * j) / I
            x.w.y += (cy * j) / I
            x.w.z += (cz * j) / I
            return j
          }
          if (vy < 0) {
            if (vy < -1.4) hits.push([x.at.x + r.x, x.at.z + r.z, -vy])
            push(0, 1, 0, vy, vy < -1 ? 1.18 : 1)
          }
          const s = Math.hypot(vx, vz)
          if (s > 0.01) push(vx / s, 0, vz / s, s, 0.28)
        }
        x.at.y -= deep * 0.5
        const drag = touch ? Math.exp(-h * (3 + touch * 0.5)) : Math.exp(-h * 0.25)
        x.w.multiplyScalar(drag)
        if (touch) x.v.multiplyScalar(Math.exp(-h * 2))
      }
      this.place(x)
    }
    return hits
  }
  hide(): void {
    for (const x of this.list) {
      x.used = false
      x.root.visible = false
    }
    this.free = false
    this.h.body.group.visible = true
    this.u.uEdge.value.set(0, 0.005, 0, 1)
    this.u.uSoak.value.w = 0
    this.u.uHeat.value.set(0, 0, -99, this.scale)
  }
  dispose(): void {
    for (const x of this.list) {
      x.root.removeFromParent()
      for (const o of x.root.children) {
        if (!(o instanceof THREE.Mesh)) continue
        const material: unknown = o.material
        if (material instanceof THREE.Material) material.dispose()
        o.customDepthMaterial?.dispose()
      }
    }
  }
}

export { clearing } from './clearing.ts'
