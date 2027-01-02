import type { ProbeUniforms } from '../../uniforms.ts'
import type { Chapter } from './glsl.ts'
import type {
  OrthographicCamera,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderTarget,
  WebGLRenderer,
  DirectionalLight,
  SpotLight,
  PointLight,
  Object3D,
} from 'three'
import * as THREE from 'three'
import { MOVE, bind } from './glsl.ts'
import { compares } from './depth.ts'

const CAST = {
  vertex: `#include <common>\n#include <morphtarget_pars_vertex>\nvarying vec2 vMap;\nvarying vec3 vRest;\n#define CASTER\n${MOVE}\n//VTOP\nvoid main() { vec3 objectNormal = normal, transformed = position;\n#include <morphtarget_vertex>\nmove(transformed, objectNormal); vMap = uv; vRest = position;\n//VERTEX\n gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.); }`,
  far: `varying vec2 vMap; varying vec3 vRest; varying vec4 vFlesh; uniform sampler2D tMap; uniform float uCut;\n#define CASTER\n//TOP\nvoid main() { if (vFlesh.w > .5 || (uCut > .5 && texture2D(tMap, vMap).a < .5)) discard;\n//CUT\ngl_FragColor = vec4(gl_FragCoord.z, 0., 0., 1.); }`,
  packed: `#include <packing>\nvarying vec2 vMap; varying vec3 vRest; varying vec4 vFlesh; uniform sampler2D tMap; uniform float uCut;\n#define CASTER\n//TOP\nvoid main() { if (vFlesh.w > .5 || (uCut > .5 && texture2D(tMap, vMap).a < .5)) discard;\n//CUT\ngl_FragColor = packDepthToRGBA(gl_FragCoord.z); }`,
}
export const caster = (
  u: Record<string, THREE.IUniform<unknown>>,
  kind: string,
  packed: boolean,
  chapters: readonly Chapter[] = [],
): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({
    defines: packed ? { FLOOR: '' } : {},
    uniforms: { ...u, uCut: { value: kind === 'hair' ? 1 : 0 } },
    vertexShader: bind(CAST.vertex, chapters, kind),
    fragmentShader: bind(packed ? CAST.packed : CAST.far, chapters, kind),
    side: kind === 'skin' || kind === 'metal' ? THREE.FrontSide : THREE.DoubleSide,
  })

export const noField = (): ProbeUniforms<null> => {
  const three = () => ({ value: [new THREE.Vector3(1, 1, 1), new THREE.Vector3(1, 1, 1)] })
  return {
    tField: { value: null },
    tHall: { value: null },
    uFieldAt: three(),
    uFieldStep: three(),
    uFieldN: three(),
    uWarm: { value: new THREE.Vector2(1, 1) },
  }
}

interface Caster {
  shade: Object3D
  group: Object3D
  marks(): Iterable<number[]>
}
type Key = SpotLight | DirectionalLight
type Bank = { low?: Lamps; high?: Lamps }
const root = (o: Object3D): Object3D => {
  while (o.parent) o = o.parent
  return o
}
const all = new WeakMap<WebGLRenderer, Bank>(),
  v = new THREE.Vector3(),
  m4 = new THREE.Matrix4(),
  bright = (l: Key) => l.intensity * (l.color.r * 0.2126 + l.color.g * 0.7152 + l.color.b * 0.0722)
const SOFT = [
    { wide: 0.04, tall: 1 },
    { wide: 0.03, tall: 3.2 },
    { wide: 0.018, tall: 1 },
  ],
  three = <T>(f: () => T) => [f(), f(), f()]
type LampUniforms = {
  uKeyDir: THREE.IUniform<number>
  uKeySpot: THREE.IUniform<number>
  uBackDir: THREE.IUniform<number>
  tOwn: THREE.IUniform<THREE.Texture | null>
  tOwnFar: THREE.IUniform<THREE.Texture | null>
  uOwn: THREE.IUniform<THREE.Matrix4[]>
  uOwnK: THREE.IUniform<THREE.Vector4[]>
  uOwnP: THREE.IUniform<THREE.Vector4[]>
}
export class Lamps {
  declare readonly r: WebGLRenderer
  readonly bodies = new Set<Caster>()
  private readonly hooked = new WeakSet<Scene>()
  private due = false
  declare readonly low: boolean
  declare readonly blind: boolean
  declare private readonly scene: Scene
  private size = 2048
  age = 999
  declare private readonly cams: (OrthographicCamera | PerspectiveCamera)[]
  private map: WebGLRenderTarget | null = null
  points: PointLight[] = []
  private found: (Key | null)[] = []
  declare private scenes?: Scene
  declare readonly u: LampUniforms
  static of(renderer: WebGLRenderer, quality: string): Lamps {
    const of: Bank = all.get(renderer) || {},
      k = quality === 'low' ? 'low' : 'high'
    all.set(renderer, of)
    return (of[k] ||= new Lamps(renderer, quality))
  }
  constructor(renderer: WebGLRenderer, quality: string) {
    this.r = renderer
    this.low = quality === 'low'
    this.blind = !this.low && !compares(renderer)
    this.scene = new THREE.Scene()
    this.scene.matrixWorldAutoUpdate = true
    this.cams = [
      new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10),
      new THREE.PerspectiveCamera(20, 1, 1, 20),
      new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10),
    ]
    const four = (...a: [number, number, number, number]) => three(() => new THREE.Vector4(...a))
    const empty = (): THREE.IUniform<THREE.Texture | null> => ({ value: null })
    this.u = {
      uKeyDir: { value: -1 },
      uKeySpot: { value: -1 },
      uBackDir: { value: -1 },
      tOwn: empty(),
      tOwnFar: empty(),
      uOwn: { value: three(() => new THREE.Matrix4()) },
      uOwnK: { value: four(1 / this.size, 6, 0.015, 0) },
      uOwnP: { value: four(0, 0, 1, 0) },
    }
  }
  make(): WebGLRenderTarget<THREE.Texture> {
    this.size = Math.min(this.size, Math.floor(this.r.capabilities.maxTextureSize / 3))
    const w = this.size * 3,
      h = this.size,
      d = new THREE.DepthTexture(w, h, THREE.UnsignedIntType)
    d.compareFunction = THREE.LessEqualCompare
    d.minFilter = d.magFilter = THREE.LinearFilter
    this.map = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.FloatType,
      format: THREE.RedFormat,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthTexture: d,
    })
    this.u.tOwn.value = d
    this.u.tOwnFar.value = this.map.texture
    return this.map
  }
  add(body: Caster): void {
    if (!this.map && !this.low) this.make()
    this.bodies.add(body)
    this.scene.add(body.shade)
  }
  remove(body: Caster): void {
    this.bodies.delete(body)
    this.scene.remove(body.shade)
    if (!this.bodies.size && this.map) {
      this.map.dispose()
      this.map.depthTexture?.dispose()
      this.u.tOwn.value = this.u.tOwnFar.value = null
      this.map = null
      for (const k of this.u.uOwnK.value) k.w = 0
    }
  }
  ready(body: Caster): void {
    this.due = true
    const scene = root(body.group)
    if (!(scene instanceof THREE.Scene) || this.hooked.has(scene)) return
    const before = scene.onBeforeRender.bind(scene)
    this.hooked.add(scene)
    scene.onBeforeRender = (...a) => {
      before(...a)
      if (this.due) {
        this.due = false
        this.draw(scene)
      }
    }
  }

  look(scene: Scene): void {
    const dir: DirectionalLight[] = [],
      spot: SpotLight[] = []
    this.points = []
    scene.traverseVisible((o) => {
      if (o instanceof THREE.DirectionalLight) dir.push(o)
      else if (o instanceof THREE.SpotLight) spot.push(o)
      else if (o instanceof THREE.PointLight && o.userData.fx) this.points.push(o)
    })
    const priority = (l: Key) => (l.castShadow ? 2 : 0) + (l instanceof THREE.SpotLight && l.map ? 1 : 0),
      order = (a: Key, b: Key) => priority(b) - priority(a),
      best = <T extends Key>(list: T[], strong: (l: T) => number) => {
        list.sort(order)
        let i = -1,
          top = 0
        list.forEach((l, n) => {
          const k = strong(l)
          if (k > top) {
            top = k
            i = n
          }
        })
        return i
      }
    const d = best(dir, (l) => bright(l) * (l.castShadow ? 3 : 1)),
      s = best(spot, (l) => bright(l) / Math.max(1, l.getWorldPosition(v).length() ** l.decay))
    const b = dir.findIndex((l, n) => l.userData.back && n !== d)
    this.found = [dir[d] || null, spot[s] || null, dir[b] || null]
    this.u.uKeyDir.value = d
    this.u.uKeySpot.value = s
    this.u.uBackDir.value = b
    this.scenes = scene
  }
  draw(scene: Scene): void {
    if (++this.age > 40 || this.scenes !== scene) {
      this.look(scene)
      this.age = 0
    }
    const K = this.u.uOwnK.value
    for (const k of K) k.w = 0
    const map = this.map
    if (this.low || !map) return
    const spots: number[][] = []
    for (const b of this.bodies) {
      const here = b.group.visible && root(b.group) === scene
      b.shade.visible = here
      if (!here) continue
      b.shade.matrixAutoUpdate = false
      b.group.updateMatrixWorld(true)
      b.shade.matrix.copy(b.group.matrixWorld)
      for (const p of b.marks()) spots.push(p)
    }
    if (!spots.length) return
    const mid = new THREE.Vector3()
    for (const p of spots) mid.add(v.fromArray(p))
    mid.divideScalar(spots.length)
    const on = this.found.map((l, i: number) => !!l && this.fit(i, l, spots, mid))
    if (!on.includes(true)) return
    const r = this.r,
      old = r.getRenderTarget(),
      auto = r.autoClear,
      sh = r.shadowMap.autoUpdate,
      cc = r.getClearColor(new THREE.Color()),
      ca = r.getClearAlpha(),
      xr = r.xr.enabled,
      n = this.size
    try {
      r.shadowMap.autoUpdate = false
      r.xr.enabled = false
      r.autoClear = false
      r.setClearColor(0xffffff, 1)
      map.scissorTest = false
      r.setRenderTarget(map)
      r.clear()
      map.scissorTest = true
      on.forEach((yes, i: number) => {
        if (!yes) return
        map.viewport.set(i * n, 0, n, n)
        map.scissor.set(i * n, 0, n, n)
        r.setRenderTarget(map)
        r.render(this.scene, this.cams[i])
        K[i].w = 1
      })
    } finally {
      map.scissorTest = false
      r.setRenderTarget(old)
      r.setClearColor(cc, ca)
      r.autoClear = auto
      r.shadowMap.autoUpdate = sh
      r.xr.enabled = xr
    }
  }
  fit(i: number, l: Key, spots: number[][], mid: Vector3): boolean {
    const cam = this.cams[i],
      near_ = cam instanceof THREE.PerspectiveCamera,
      from = l.getWorldPosition(new THREE.Vector3()),
      way = near_ ? mid.clone().sub(from) : l.target.getWorldPosition(new THREE.Vector3()).sub(from),
      box = new THREE.Box3(),
      pad = 0.2
    if (near_ && way.length() < 1.5) return false
    way.normalize()
    if (near_) cam.position.copy(from)
    else cam.position.copy(mid).addScaledVector(way, -6)
    cam.up.set(0, 1, 0)
    if (Math.abs(way.y) > 0.98) cam.up.set(1, 0, 0)
    cam.lookAt(mid)
    cam.updateMatrixWorld()
    m4.copy(cam.matrixWorld).invert()
    const K = this.u.uOwnK.value[i],
      P = this.u.uOwnP.value[i]
    if (near_) {
      let near = 1e9,
        far = 0,
        side = 0
      for (const p of spots) {
        v.fromArray(p).applyMatrix4(m4)
        const d = Math.max(0.6, -v.z)
        near = Math.min(near, d)
        far = Math.max(far, d)
        side = Math.max(side, (Math.abs(v.x) + pad) / d, (Math.abs(v.y) + pad) / d)
      }
      if (side > 1.6) return false
      side = Math.ceil(side * 64) / 64
      cam.near = Math.max(0.3, near - 0.6)
      cam.far = far + 0.6
      cam.fov = (2 * Math.atan(side) * 180) / Math.PI
      cam.updateProjectionMatrix()
      K.set(1 / this.size, 0, SOFT[i].wide / ((2 * side * (near + far)) / 2), 0)
      P.set(cam.near, cam.far, SOFT[i].tall, 0)
    } else {
      for (const p of spots) box.expandByPoint(v.fromArray(p).applyMatrix4(m4))
      const w = Math.max(box.max.x - box.min.x, box.max.y - box.min.y) + pad * 2,
        cell = w / this.size,
        cx = Math.round((box.max.x + box.min.x) / 2 / cell) * cell,
        cy = Math.round((box.max.y + box.min.y) / 2 / cell) * cell
      cam.left = cx - w / 2
      cam.right = cx + w / 2
      cam.bottom = cy - w / 2
      cam.top = cy + w / 2
      cam.near = -box.max.z - 0.6
      cam.far = -box.min.z + 0.6
      cam.updateProjectionMatrix()
      K.set(1 / this.size, cam.far - cam.near, SOFT[i].wide / w, 0)
      P.set(0, 0, SOFT[i].tall, 0)
    }
    this.u.uOwn.value[i]
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(cam.projectionMatrix)
      .multiply(m4)
    return true
  }
}
