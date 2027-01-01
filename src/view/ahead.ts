import type { Material, Mesh, Scene, Object3D, WebGLRenderer } from 'three'
import { isRecord } from '../data.ts'
import * as THREE from 'three'
import { known, pause } from '../fighter/actor/steps.ts'
import type { Room } from './line.ts'

type Program = Parameters<typeof known>[0][number]
export interface AheadRenderer extends Pick<
  WebGLRenderer,
  'clippingPlanes' | 'getRenderTarget' | 'render' | 'renderBufferDirect'
> {
  properties: { get(material: Material): unknown }
  info: { programs?: Program[] | null }
  compile(...args: Parameters<WebGLRenderer['compile']>): void
  getContext(): ReturnType<WebGLRenderer['getContext']> | null
}
function isDirect3D(gl: AheadRenderer) {
  try {
    const c = gl.getContext()
    if (!c) return false
    const e = c.getExtension('WEBGL_debug_renderer_info')
    return /Direct3D/.test(String(c.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : c.RENDERER)))
  } catch {
    return false
  }
}

const DONE = 0x91b1,
  ENOUGH = new Error('the planes are set')
export const PART = 8
const STUCK = 250
interface Linker<P> {
  linkProgram(program: P): void
  getProgramParameter(program: P, what: number): unknown
  useProgram(program: P | null): void
  deleteProgram(program: P | null): void
}
type Delay = (run: () => void, ms: number) => void
interface Debt {
  geometry: THREE.BufferGeometry
  material: Material
  object: Object3D
  group: unknown
  at: string
}

export class Turns<P = WebGLProgram> {
  room = Infinity
  rush = 0
  due = false
  wait: P[] = []
  busy: P[] = []
  declare private readonly link: Linker<P>['linkProgram']
  declare private readonly ask: Linker<P>['getProgramParameter']
  declare private readonly later: Delay
  constructor(c: Linker<P>, later: Delay = (run, ms) => setTimeout(run, ms)) {
    this.later = later
    this.link = c.linkProgram.bind(c)
    this.ask = c.getProgramParameter.bind(c)
    const drop = c.deleteProgram.bind(c),
      use = c.useProgram.bind(c)
    c.linkProgram = (p) => {
      if (this.room === Infinity) return this.link(p)
      if (this.rush) this.wait.splice(this.rush++ - 1, 0, p)
      else this.wait.push(p)
      this.next()
    }
    c.getProgramParameter = (p, what: number) => {
      if (this.wait.length && this.wait.includes(p)) {
        if (what === DONE) return false
        this.now(p)
      }
      return this.ask(p, what)
    }
    c.useProgram = (p) => {
      if (p !== null && this.wait.length && this.wait.includes(p)) this.now(p)
      use(p)
    }
    c.deleteProgram = (p) => {
      this.wait = this.wait.filter((q) => q !== p)
      this.busy = this.busy.filter((q) => q !== p)
      drop(p)
    }
  }
  forget(): void {
    this.wait = []
    this.busy = []
  }
  now(p: P): void {
    this.wait = this.wait.filter((q) => q !== p)
    this.busy.push(p)
    this.link(p)
  }
  next(): void {
    this.busy = this.busy.filter((p) => !this.ask(p, DONE))
    while (this.wait.length && this.busy.length < this.room) this.now(this.wait[0])
    if (this.wait.length && !this.due) {
      this.due = true
      this.later(() => {
        this.due = false
        this.next()
      }, 16)
    }
  }
}

function polling(program: object): program is { isReady(): unknown } {
  return 'isReady' in program && typeof program.isReady === 'function'
}
export function readyProgram(program: object): boolean {
  return !polling(program) || program.isReady() === true
}

function active(gl: AheadRenderer, material: Material): object | null {
  const properties: unknown = gl.properties.get(material)
  return isRecord(properties) && isRecord(properties.currentProgram) ? properties.currentProgram : null
}

function format(gl: Pick<AheadRenderer, 'getRenderTarget'>): string {
  const t = gl.getRenderTarget()
  return t ? [t.textures.length, t.texture.format, t.texture.type, t.samples].join() : ''
}
function amount(geometry: Pick<THREE.BufferGeometry, 'drawRange'>, object: Object3D) {
  const many = geometry instanceof THREE.InstancedBufferGeometry ? geometry : null,
    each = object instanceof THREE.InstancedMesh ? object : null
  return { many, each, range: geometry.drawRange.count, copies: many?.instanceCount ?? 1, count: each?.count ?? 1 }
}
function empty(geometry: unknown, object: Object3D): boolean {
  if (!(geometry instanceof THREE.BufferGeometry)) return false
  const { range, copies, count } = amount(geometry, object)
  return !range || !copies || !count
}
function something(geometry: THREE.BufferGeometry, object: Object3D): () => void {
  const { many, each, range, copies, count } = amount(geometry, object)
  if (!range) geometry.drawRange.count = 3
  if (many && !copies) many.instanceCount = 1
  if (each && !count) each.count = 1
  return () => {
    geometry.drawRange.count = range
    if (many) many.instanceCount = copies
    if (each) each.count = count
  }
}

export class Ahead {
  declare readonly gl: AheadRenderer
  declare d3d: boolean
  declare box: Scene
  declare on: boolean
  declare turns: Turns | null
  declare dot: Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  behind = 0
  debts: Debt[] = []
  whole = new WeakMap<THREE.BufferAttribute, THREE.BufferAttribute>()
  seen = new WeakMap<Material, Set<string>>()
  drawn = new WeakMap<object, Set<string>>()
  constructor(gl: AheadRenderer) {
    this.gl = gl
    this.d3d = isDirect3D(gl)
    this.box = new THREE.Scene()
    this.box.matrixWorldAutoUpdate = false
    this.on = false
    const c = gl.getContext?.()
    this.turns = this.d3d && c && c.getExtension('KHR_parallel_shader_compile') ? new Turns(c) : null
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3))
    this.dot = new THREE.Mesh(g, new THREE.ShaderMaterial())
    this.dot.frustumCulled = false
    this.dot.material.customProgramCacheKey = () => {
      throw ENOUGH
    }
  }
  decimals(g: THREE.BufferGeometry): void {
    for (const k in g.attributes) {
      const a = g.attributes[k]
      if (
        a instanceof THREE.InterleavedBufferAttribute ||
        a.normalized ||
        a.gpuType === THREE.IntType ||
        !(
          a.array instanceof Uint8Array ||
          a.array instanceof Uint16Array ||
          a.array instanceof Int8Array ||
          a.array instanceof Int16Array
        )
      )
        continue
      let b = this.whole.get(a)
      if (!b) {
        const array = Float32Array.from(a.array)
        b =
          a instanceof THREE.InstancedBufferAttribute
            ? new THREE.InstancedBufferAttribute(array, a.itemSize, false, a.meshPerAttribute)
            : new THREE.BufferAttribute(array, a.itemSize)
        b.name = a.name
        this.whole.set(a, b)
      }
      g.attributes[k] = b
    }
  }
  playing(): void {
    if (this.turns) this.turns.room = Math.max(3, (globalThis.navigator?.hardwareConcurrency || 4) - 1) - 1
  }
  everywhere(scene: Object3D): () => void {
    const all: Object3D[] = []
    scene.traverseVisible((o) => {
      if (o instanceof THREE.Mesh && o.frustumCulled) {
        o.frustumCulled = false
        all.push(o)
      }
    })
    return () => {
      for (const o of all.splice(0)) o.frustumCulled = true
    }
  }
  async dry<T>(draw: () => T | Promise<T>, noted?: () => boolean): Promise<T> {
    if (this.on) return draw()
    const { gl, dot, box, seen } = this,
      real = gl.renderBufferDirect,
      render = gl.render
    let now: Object3D | null = null,
      state = ''
    gl.render = function (scene, cam) {
      const was = now
      now = scene
      state = ''
      try {
        return render.call(gl, scene, cam)
      } finally {
        now = was
        state = ''
      }
    }
    gl.renderBufferDirect = (cam, scene, geometry, material, object, group: unknown) => {
      if (this.d3d) this.decimals(geometry)
      const cuts = `${scene ? 1 : 0} ${gl.clippingPlanes.length} ${material.clippingPlanes?.length || 0} ${material.clipShadows}`
      if (cuts !== state) {
        state = cuts
        const m = dot.material
        m.clippingPlanes = material.clippingPlanes
        m.clipShadows = material.clipShadows
        m.needsUpdate = true
        try {
          real.call(gl, cam, scene, dot.geometry, m, dot, null)
        } catch (e) {
          if (e !== ENOUGH) throw e
        }
      }
      const target = scene || (now instanceof THREE.Scene ? now : box),
        kind = `${cuts} ${material.version} ${material.side} ${object instanceof THREE.SkinnedMesh} ${object instanceof THREE.InstancedMesh} ${object instanceof THREE.InstancedMesh && !!object.instanceColor} ${geometry.morphAttributes.position?.length || 0} ${geometry.attributes.color?.itemSize || 0} ${!!target.environment} ${gl.getRenderTarget()?.samples || 0}`
      let done = seen.get(material)
      if (!done) seen.set(material, (done = new Set()))
      if (done.has(kind)) return
      done.add(kind)
      if (!('material' in object)) return
      const own = object.material,
        kids = object.children
      object.material = material
      object.children = []
      box.children = [object]
      try {
        gl.compile(box, cam, target)
        if (scene && !(material instanceof THREE.MeshPhysicalMaterial) && noted?.())
          this.debts.push({ geometry, material, object, group, at: format(gl) })
      } finally {
        object.material = own
        object.children = kids
        box.children = []
      }
    }
    this.on = true
    try {
      const got = draw()
      return got instanceof Promise ? await got : got
    } finally {
      this.on = false
      gl.renderBufferDirect = real
      gl.render = render
    }
  }
  lamps(scene: Scene, cam: THREE.Camera): void {
    this.box.children = []
    this.gl.compile(this.box, cam, scene)
  }
  some(draw: () => boolean | void, most = Infinity): number | false {
    const { gl } = this,
      real = gl.renderBufferDirect
    const late = new Set<object>()
    let n = 0,
      drew
    this.behind = 0
    gl.renderBufferDirect = (cam, scene, geometry, material, object, group) => {
      if (n >= most) return
      const p = active(gl, material)
      if (!p || this.used(p, material) || empty(geometry, object)) return
      if (late.has(p) || !readyProgram(p)) {
        late.add(p)
        this.behind++
        return
      }
      this.used(p, material, true)
      n++
      real.call(gl, cam, scene, geometry, material, object, group)
    }
    try {
      drew = draw()
    } finally {
      gl.renderBufferDirect = real
    }
    return drew === false ? false : n
  }
  used(p: object, m: Material, now = false): boolean {
    let ways = this.drawn.get(p)
    const way =
      m.transparent || m.blending > 1
        ? [
            m.blending,
            m.blendSrc,
            m.blendDst,
            m.blendEquation,
            m.blendSrcAlpha,
            m.blendDstAlpha,
            m.blendEquationAlpha,
            m.premultipliedAlpha,
          ].join()
        : m.colorWrite === false
          ? 'none'
          : 'solid'
    if (!now) return !!ways?.has(way)
    if (!ways) this.drawn.set(p, (ways = new Set()))
    ways.add(way)
    return true
  }
  owes({ material }: Debt): boolean {
    const own: unknown = this.gl.properties.get(material),
      all = isRecord(own) && own.programs instanceof Map ? Array.from<unknown>(own.programs.values()) : []
    return all.some((p) => isRecord(p) && !this.used(p, material))
  }
  pay(draw: () => void): boolean {
    const { gl, debts } = this,
      real = gl.renderBufferDirect
    let debt = debts.shift()
    while (debt && !this.owes(debt)) debt = debts.shift()
    if (!debt) return false
    const { geometry, material, object, group, at } = debt,
      back = something(geometry, object)
    let paid = false
    gl.renderBufferDirect = (cam, scene) => {
      if (paid || !scene || format(gl) !== at) return
      paid = true
      real.call(gl, cam, scene, geometry, material, object, group)
    }
    try {
      draw()
    } finally {
      gl.renderBufferDirect = real
      back()
    }
    const p = paid && active(gl, material)
    if (p) this.used(p, material, true)
    return paid
  }
  met(scene: Object3D): void {
    scene.traverseVisible((o) => {
      if (o instanceof THREE.Mesh && empty(o.geometry, o)) return
      const list: unknown = 'material' in o ? o.material : undefined
      const values: unknown[] = Array.isArray(list) ? list : [list]
      for (const m of [...values, o.customDepthMaterial]) {
        if (!(m instanceof THREE.Material)) continue
        const p = active(this.gl, m)
        if (p) this.used(p, m, true)
      }
    })
  }
  rush<T>(draw: () => T): T {
    const { turns } = this
    if (turns) turns.rush = 1
    try {
      return draw()
    } finally {
      if (turns) turns.rush = 0
    }
  }
  only(these: ReadonlySet<Material>, draw: () => void): void {
    const { gl } = this,
      real = gl.renderBufferDirect
    gl.renderBufferDirect = (cam, scene, geometry, material, object, group) => {
      if (these.has(material)) real.call(gl, cam, scene, geometry, material, object, group)
    }
    try {
      draw()
    } finally {
      gl.renderBufferDirect = real
    }
  }
  async ready(
    said: ((share: number) => void) | null = null,
    only: Program[] | null = null,
    every = pause(),
    draw: (() => boolean | void) | null = null,
    room: Room | null = null,
  ): Promise<void> {
    const done = new Set<Program>(),
      here = (p: Program) => this.gl.info.programs?.includes(p),
      mine = () => (only || this.gl.info.programs || []).filter((p) => !done.has(p) && here(p))
    let left = mine(),
      seen = 0,
      far = 0,
      looked = 0
    const all = left.length,
      some = async () => {
        if (!draw) return 0
        try {
          const n = this.some(draw, room ? PART : Infinity)
          if (room) await room()
          return n
        } catch (e) {
          draw = null
          console.warn('nothing is drawn ahead:', e)
          return 0
        }
      },
      tell = () => {
        const built = 1 - left.length / all,
          drawn = (this.gl.info.programs ?? []).filter((p) => this.drawn.has(p)).length / all
        far = Math.min(1, Math.max(far, room ? built * 0.3 + drawn * 0.7 : built))
        said?.(far)
      }
    if (every > 50 && left.length) await new Promise((go) => setTimeout(go, every))
    for (;;) {
      while (left.length && (!here(left[0]) || readyProgram(left[0]))) {
        done.add(left[0])
        left.shift()
      }
      if (!left.length) {
        left = mine()
        if (!left.length) break
        continue
      }
      tell()
      await new Promise((go) => setTimeout(go, every))
      if (draw && (done.size > seen || (room && performance.now() - looked > STUCK))) {
        const now = done.size,
          n = await some()
        looked = performance.now()
        if (n !== false && !(room && n === PART)) seen = now
      }
    }
    for (let n: number | false = 1; draw && room && n !== 0;) {
      n = await some()
      if (n === false) await new Promise((go) => setTimeout(go, every))
      tell()
    }
    await known([...done].filter(here))
  }
}
