// @ts-nocheck
import * as THREE from 'three'
import { known, pause } from '../fighter/actor/steps.ts'

function isDirect3D(gl) {
  try {
    const c = gl.getContext(),
      e = c.getExtension('WEBGL_debug_renderer_info')
    return /Direct3D/.test(c.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : c.RENDERER))
  } catch {
    return false
  }
}

const DONE = 0x91b1
export class Turns {
  constructor(c, later = (f, ms) => setTimeout(f, ms)) {
    Object.assign(this, {
      room: Infinity,
      wait: [],
      busy: [],
      rush: 0,
      later,
      due: false,
      link: c.linkProgram.bind(c),
      ask: c.getProgramParameter.bind(c),
    })
    const drop = c.deleteProgram.bind(c),
      use = c.useProgram.bind(c)
    c.linkProgram = (p) => {
      if (this.room === Infinity) return this.link(p)
      if (this.rush) this.wait.splice(this.rush++ - 1, 0, p)
      else this.wait.push(p)
      this.next()
    }
    c.getProgramParameter = (p, what) => {
      if (this.wait.length && this.wait.includes(p)) {
        if (what === DONE) return false
        this.now(p)
      }
      return this.ask(p, what)
    }
    c.useProgram = (p) => {
      if (this.wait.length && this.wait.includes(p)) this.now(p)
      use(p)
    }
    c.deleteProgram = (p) => {
      this.wait = this.wait.filter((q) => q !== p)
      this.busy = this.busy.filter((q) => q !== p)
      drop(p)
    }
  }
  forget() {
    this.wait = []
    this.busy = []
  }
  now(p) {
    this.wait = this.wait.filter((q) => q !== p)
    this.busy.push(p)
    this.link(p)
  }
  next() {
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

export class Ahead {
  constructor(gl) {
    this.gl = gl
    this.d3d = isDirect3D(gl)
    this.whole = new WeakMap()
    this.box = new THREE.Scene()
    this.box.matrixWorldAutoUpdate = false
    this.seen = new WeakMap()
    this.drawn = new WeakMap()
    this.on = false
    const c = gl.getContext?.()
    this.turns = this.d3d && c.getExtension('KHR_parallel_shader_compile') ? new Turns(c) : null
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3))
    this.dot = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        vertexShader: 'void main() { gl_Position = vec4(2.); }',
        fragmentShader: 'void main() { discard; }',
        depthTest: false,
        depthWrite: false,
        colorWrite: false,
      }),
    )
    this.dot.frustumCulled = false
  }
  decimals(g) {
    for (const k in g.attributes) {
      const a = g.attributes[k]
      if (
        a.isInterleavedBufferAttribute ||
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
        b = a.isInstancedBufferAttribute
          ? new THREE.InstancedBufferAttribute(array, a.itemSize, false, a.meshPerAttribute)
          : new THREE.BufferAttribute(array, a.itemSize)
        b.name = a.name
        this.whole.set(a, b)
      }
      g.attributes[k] = b
    }
  }
  playing() {
    if (this.turns) this.turns.room = Math.max(3, (globalThis.navigator?.hardwareConcurrency || 4) - 1) - 1
  }
  everywhere(scene) {
    const all = []
    scene.traverseVisible((o) => {
      if (o.isMesh && o.frustumCulled) {
        o.frustumCulled = false
        all.push(o)
      }
    })
    return () => {
      for (const o of all.splice(0)) o.frustumCulled = true
    }
  }
  async dry(draw) {
    if (this.on) return draw()
    const { gl, dot, box, seen } = this,
      real = gl.renderBufferDirect,
      render = gl.render
    let now = null,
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
    gl.renderBufferDirect = (cam, scene, geometry, material, object, group) => {
      if (this.d3d) this.decimals(geometry)
      const cuts = `${scene ? 1 : 0} ${gl.clippingPlanes.length} ${material.clippingPlanes?.length || 0} ${material.clipShadows}`
      if (cuts !== state) {
        state = cuts
        const m = dot.material
        m.clippingPlanes = material.clippingPlanes
        m.clipShadows = material.clipShadows
        real.call(gl, cam, scene, dot.geometry, m, dot, null)
      }
      const target = scene || now,
        kind = `${cuts} ${material.version} ${material.side} ${object.isSkinnedMesh} ${object.isInstancedMesh} ${!!object.instanceColor} ${geometry.morphAttributes.position?.length || 0} ${geometry.attributes.color?.itemSize || 0} ${!!target.environment} ${gl.getRenderTarget()?.samples || 0}`
      let done = seen.get(material)
      if (!done) seen.set(material, (done = new Set()))
      if (done.has(kind)) return
      done.add(kind)
      const own = object.material,
        kids = object.children
      object.material = material
      object.children = []
      box.children = [object]
      try {
        gl.compile(box, cam, target)
      } finally {
        object.material = own
        object.children = kids
        box.children = []
      }
      void group
    }
    this.on = true
    try {
      return await draw()
    } finally {
      this.on = false
      gl.renderBufferDirect = real
      gl.render = render
    }
  }
  lamps(scene, cam) {
    this.box.children = []
    this.gl.compile(this.box, cam, scene)
  }
  some(draw, most = Infinity) {
    const { gl } = this,
      real = gl.renderBufferDirect
    let n = 0,
      drew
    this.behind = 0
    gl.renderBufferDirect = (cam, scene, geometry, material, object, group) => {
      if (n >= most) return
      const p = gl.properties.get(material).currentProgram
      if (!p || this.used(p, material)) return
      if (!p.isReady()) {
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
  used(p, m, now = false) {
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
  met(scene) {
    scene.traverseVisible((o) => {
      for (const m of [o.material, o.customDepthMaterial].flat()) {
        const p = m && this.gl.properties.get(m).currentProgram
        if (p) this.used(p, m, true)
      }
    })
  }
  rush(draw) {
    const { turns } = this
    if (turns) turns.rush = 1
    try {
      return draw()
    } finally {
      if (turns) turns.rush = 0
    }
  }
  only(these, draw) {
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
  async ready(said, only = null, every = pause(), draw = null) {
    const done = new Set(),
      here = (p) => this.gl.info.programs.includes(p),
      mine = () => (only || this.gl.info.programs).filter((p) => !done.has(p) && here(p))
    let left = mine(),
      seen = 0
    const all = left.length
    if (every > 50 && left.length) await new Promise((go) => setTimeout(go, every))
    for (;;) {
      while (left.length && (!here(left[0]) || left[0].isReady())) done.add(left.shift())
      if (!left.length) {
        left = mine()
        if (!left.length) break
        continue
      }
      said?.(Math.max(0, 1 - left.length / all))
      await new Promise((go) => setTimeout(go, every))
      if (draw && done.size > seen)
        try {
          const now = done.size
          if (this.some(draw) !== false) seen = now
        } catch (e) {
          draw = null
          console.warn('nothing is drawn ahead:', e)
        }
    }
    await known([...done].filter((p) => this.gl.info.programs.includes(p)))
  }
}
