import type { Material, Object3D, WebGLRenderTarget } from 'three'
interface Depth {
  w: number
  h: number
  z: Float32Array
}
type Indices = Uint32Array | Uint16Array | Uint8Array
interface Raster {
  vx: number
  vy: number
  vw: number
  vh: number
  test: boolean
  func: number
  write: boolean
  cullFront: boolean
  cullBack: boolean
  dropFront: boolean
}
interface Source {
  pass: string
  part: string
  mat: string
  prog: number
  order?: number
  text?: Material
}
export interface Draw extends Source {
  tris: number
  front: number
  seen: number
  run: number
  off?: boolean
}
export interface Shader {
  id: number
  name: string
  type: string
  vert: string
  frag: string
}
interface Options {
  only?: string[]
  draw?: () => void
  best?: boolean
}
declare global {
  interface Window {
    census: { take(options?: Options): Draw[]; shaders(): Shader[] }
  }
}
export function installCensus(): void {
  const P = WebGL2RenderingContext.prototype
  const programs: { linkProgram: (this: WebGL2RenderingContext, p: WebGLProgram) => void } = P
  const link = programs.linkProgram
  function rect(data: unknown): Int32Array {
    if (!(data instanceof Int32Array) || data.length !== 4)
      throw new Error('Expected a four-component viewport or scissor')
    return data
  }
  function colourOff(data: unknown): boolean {
    if (!Array.isArray(data) || typeof data[0] !== 'boolean') throw new Error('Expected a WebGL color write mask')
    return !data[0]
  }
  P.linkProgram = function (p) {
    const s = this.getAttachedShaders(p) || []
    if (
      !s.some(
        (x) =>
          this.getShaderParameter(x, this.SHADER_TYPE) === this.VERTEX_SHADER &&
          /gl_Position/.test(this.getShaderSource(x) ?? ''),
      )
    )
      return link.call(this, p)
    this.transformFeedbackVaryings(p, ['gl_Position'], this.SEPARATE_ATTRIBS)
    return link.call(this, p)
  }

  const LOOKS = [
      [-0.125, -0.375],
      [0.375, -0.125],
      [-0.375, 0.125],
      [0.125, 0.375],
    ],
    deep = new Map<string, Depth>(),
    TILE = 16
  const depthOf = (key: string, w: number, h: number) => {
    let d = deep.get(key)
    if (!d || d.w !== w || d.h !== h) {
      d = { w, h, z: new Float32Array(w * h * 4) }
      deep.set(key, d)
    }
    return d
  }

  function corners(c: WebGL2RenderingContext, many: number, copies: number) {
    const previousFeedback: unknown = c.getParameter(c.TRANSFORM_FEEDBACK_BINDING),
      previousBuffer: unknown = c.getParameter(c.TRANSFORM_FEEDBACK_BUFFER_BINDING),
      discard = c.isEnabled(c.RASTERIZER_DISCARD),
      tf = c.createTransformFeedback(),
      b = c.createBuffer(),
      out = new Float32Array(many * copies * 4)
    try {
      if (!tf || !b) throw new Error('Transform feedback allocation failed')
      c.bindTransformFeedback(c.TRANSFORM_FEEDBACK, tf)
      c.bindBuffer(c.TRANSFORM_FEEDBACK_BUFFER, b)
      c.bufferData(c.TRANSFORM_FEEDBACK_BUFFER, out.byteLength, c.STREAM_READ)
      c.bindBufferBase(c.TRANSFORM_FEEDBACK_BUFFER, 0, b)
      c.enable(c.RASTERIZER_DISCARD)
      c.beginTransformFeedback(c.POINTS)
      try {
        if (copies > 1) P.drawArraysInstanced.call(c, c.POINTS, 0, many, copies)
        else P.drawArrays.call(c, c.POINTS, 0, many)
      } finally {
        c.endTransformFeedback()
      }
      c.getBufferSubData(c.TRANSFORM_FEEDBACK_BUFFER, 0, out)
    } finally {
      if (!discard) c.disable(c.RASTERIZER_DISCARD)
      c.bindTransformFeedback(
        c.TRANSFORM_FEEDBACK,
        previousFeedback instanceof WebGLTransformFeedback ? previousFeedback : null,
      )
      c.bindBuffer(c.TRANSFORM_FEEDBACK_BUFFER, previousBuffer instanceof WebGLBuffer ? previousBuffer : null)
      c.deleteTransformFeedback(tf)
      c.deleteBuffer(b)
    }
    return out
  }

  function lay(
    d: Depth,
    at: Float32Array,
    idx: Indices,
    copies: number,
    step: number,
    s: Raster,
    box: [number, number, number, number],
    looks: number,
  ) {
    const { w, z } = d,
      r = { tris: 0, front: 0, seen: 0, run: 0 },
      X = new Float64Array(9),
      Y = new Float64Array(9),
      Z = new Float64Array(9),
      L = looks === 4 ? LOOKS : [[0, 0]],
      nl = L.length,
      LX = Float64Array.from(L, (l) => l[0]),
      LY = Float64Array.from(L, (l) => l[1]),
      { test, func, write } = s,
      fround = Math.fround
    let seen = 0,
      run = 0
    const [x0, y0, x1, y1] = box,
      tri = (a: number, b: number, c_: number) => {
        const ax = X[a],
          ay = Y[a],
          az = Z[a]
        let bx = X[b],
          by = Y[b],
          cx = X[c_],
          cy = Y[c_],
          bz = Z[b],
          cz = Z[c_],
          area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
        if (!area) return false
        if (area > 0 === s.dropFront && s.cullFront !== s.cullBack) return false
        if (s.cullFront && s.cullBack) return false
        if (area < 0) {
          let t = bx
          bx = cx
          cx = t
          t = by
          by = cy
          cy = t
          t = bz
          bz = cz
          cz = t
          area = -area
        }
        const lx = Math.min(x1, Math.max(x0, Math.floor(Math.min(ax, bx, cx) - 0.5))) & ~1,
          ly = Math.min(y1, Math.max(y0, Math.floor(Math.min(ay, by, cy) - 0.5))) & ~1,
          hx = Math.min(x1 - 1, Math.ceil(Math.max(ax, bx, cx) + 0.5)),
          hy = Math.min(y1 - 1, Math.ceil(Math.max(ay, by, cy) + 0.5))
        if (!(lx <= hx && ly <= hy)) return false
        const e0x = cy - by,
          e0y = bx - cx,
          e1x = ay - cy,
          e1y = cx - ax,
          e2x = by - ay,
          e2y = ax - bx,
          k = 1 / area,
          zx = -(e0x * az + e1x * bz + e2x * cz) * k,
          zy = -(e0y * az + e1y * bz + e2y * cz) * k
        const m0 = Math.max(0, -e0x * TILE) + Math.max(0, -e0y * TILE),
          m1 = Math.max(0, -e1x * TILE) + Math.max(0, -e1y * TILE),
          m2 = Math.max(0, -e2x * TILE) + Math.max(0, -e2y * TILE),
          own0 = e0x < 0 || (e0x === 0 && e0y < 0),
          own1 = e1x < 0 || (e1x === 0 && e1y < 0),
          own2 = e2x < 0 || (e2x === 0 && e2y < 0)
        let covered = false
        for (let ty = ly; ty <= hy; ty += TILE)
          for (let tx = lx; tx <= hx; tx += TILE) {
            if (
              -(e0x * (tx - bx) + e0y * (ty - by)) + m0 < 0 ||
              -(e1x * (tx - cx) + e1y * (ty - cy)) + m1 < 0 ||
              -(e2x * (tx - ax) + e2y * (ty - ay)) + m2 < 0
            )
              continue
            const ey = Math.min(hy, ty + TILE - 1),
              ex = Math.min(hx, tx + TILE - 1)
            for (let qy = ty; qy <= ey; qy += 2)
              for (let qx = tx; qx <= ex; qx += 2) {
                let block = 0
                for (let p = 0; p < 4; p++) {
                  const px = qx + (p & 1),
                    py = qy + (p >> 1)
                  if (px < x0 || py < y0 || px >= x1 || py >= y1) continue
                  let dot = 0
                  for (let l = 0; l < nl; l++) {
                    const sx = px + 0.5 + LX[l],
                      sy = py + 0.5 + LY[l],
                      u = -(e0x * (sx - bx) + e0y * (sy - by))
                    if (u < 0 || (u === 0 && !own0)) continue
                    const v = -(e1x * (sx - cx) + e1y * (sy - cy))
                    if (v < 0 || (v === 0 && !own1)) continue
                    const t = -(e2x * (sx - ax) + e2y * (sy - ay))
                    if (t < 0 || (t === 0 && !own2)) continue
                    const depth = fround(az + (sx - ax) * zx + (sy - ay) * zy),
                      i = (py * w + px) * 4 + l
                    if (test) {
                      const was = z[i]
                      if (
                        !(func === 515
                          ? depth <= was
                          : func === 513
                            ? depth < was
                            : func === 519
                              ? true
                              : func === 514
                                ? Math.abs(depth - was) < 1e-7
                                : func === 518
                                  ? depth >= was
                                  : func === 516
                                    ? depth > was
                                    : false)
                      )
                        continue
                      if (write) z[i] = depth
                    }
                    dot = 1
                  }
                  if (dot) {
                    seen++
                    block = 1
                  }
                }
                if (block) {
                  run += 4
                  covered = true
                }
              }
          }
        return covered
      }
    const poly: number[][] = [],
      n = idx.length
    let base = 0
    for (let k = 0; k < copies; k++, base += step)
      for (let i = 0; i < n; i += 3) {
        r.tris++
        const a = (idx[i] + base) * 4,
          b = (idx[i + 1] + base) * 4,
          c_ = (idx[i + 2] + base) * 4,
          w0 = at[a + 3],
          w1 = at[b + 3],
          w2 = at[c_ + 3],
          near = [at[a + 2] + w0, at[b + 2] + w1, at[c_ + 2] + w2]
        const put = (j: number, x: number, y: number, zz: number, ww: number) => {
          X[j] = ((x / ww) * 0.5 + 0.5) * s.vw + s.vx
          Y[j] = ((y / ww) * 0.5 + 0.5) * s.vh + s.vy
          Z[j] = (zz / ww) * 0.5 + 0.5
        }
        if (near[0] > 0 && near[1] > 0 && near[2] > 0 && w0 > 0 && w1 > 0 && w2 > 0) {
          put(0, at[a], at[a + 1], at[a + 2], w0)
          put(1, at[b], at[b + 1], at[b + 2], w1)
          put(2, at[c_], at[c_ + 1], at[c_ + 2], w2)
          if (tri(0, 1, 2)) r.front++
        } else if (near[0] > 0 || near[1] > 0 || near[2] > 0) {
          poly.length = 0
          const v = [a, b, c_]
          for (let e = 0; e < 3; e++) {
            const p = v[e],
              q = v[(e + 1) % 3],
              np = near[e],
              nq = near[(e + 1) % 3]
            if (np > 0) poly.push([at[p], at[p + 1], at[p + 2], at[p + 3]])
            if (np > 0 !== nq > 0) {
              const t = np / (np - nq)
              poly.push([0, 1, 2, 3].map((o) => at[p + o] + (at[q + o] - at[p + o]) * t))
            }
          }
          let covered = false
          poly.forEach((p, j) => put(j, p[0], p[1], p[2], Math.max(p[3], 1e-6)))
          for (let j = 1; j + 1 < poly.length; j++) covered = tri(0, j, j + 1) || covered
          if (covered) r.front++
        }
      }
    r.seen = seen
    r.run = run
    return r
  }

  const partOf = (m: Object3D) => {
    const w = window.world,
      list = []
    for (let p: Object3D | null = m; p; p = p.parent) list.push(p.name || '')
    for (const h of w.cast)
      for (let p: Object3D | null = m; p; p = p.parent)
        if (p === h.body.group || ('shade' in h.body && p === h.body.shade)) return `${h.id} ${m.name || 'part'}`
    for (let p: Object3D | null = m; p; p = p.parent) {
      if (p === w.fx.group) return `effects ${m.name}`
      if (p === w.stage.group) return `stage ${m.name || list.find(Boolean)}`
    }
    return list.find(Boolean) || m.type
  }
  const passOf = (t: WebGLRenderTarget | null) => {
    const p = window.world.post,
      o = p.optics
    if (!t) return 'screen'
    if (t === o.main) return 'main'
    if (t === o.mirror) return 'mirror'
    if (t.depthTexture && t.width === t.height * 3) return 'own shadows'
    if (t === window.world.stage.lights.key?.shadow.map) return 'key shadow'
    if (p.motion && t === p.motion.map) return 'motion'
    if (p.motion?.tiles.includes(t)) return 'motion tiles'
    if (p.levels.includes(t)) return 'glow'
    for (const k of ['a', 'b', 'half', 'mid', 'bend', 'ldr', 'out'] as const)
      if (t === p[k])
        return { a: 'creases', b: 'creases', half: 'lens', mid: 'join', bend: 'warp', ldr: 'last step', out: 'edges' }[
          k
        ]
    return `other ${t.width}x${t.height}`
  }

  window.census = {
    take({ only = ['main', 'mirror', 'motion'], draw = () => window.world.render(), best = false }: Options = {}) {
      const gl = window.world.gl,
        context = gl.getContext(),
        original = Object.getOwnPropertyDescriptor(gl, 'renderBufferDirect'),
        real = gl.renderBufferDirect.bind(gl),
        list: Draw[] = []
      if (!(context instanceof WebGL2RenderingContext)) throw new Error('Need WebGL 2')
      const c = context
      let now: Source | null = null
      const bufs = new Map<WebGLBuffer, Indices>(),
        autoReset = gl.info.autoReset
      for (const h of window.world.cast) if ('lamps' in h.body) h.body.lamps.ready(h.body)
      gl.info.autoReset = false
      const wrap = (many: number, first: number, copies: number, type: number, indexed: boolean) => {
        const t = gl.getRenderTarget(),
          w = t ? t.width : c.drawingBufferWidth,
          h = t ? t.height : c.drawingBufferHeight,
          one = now || { pass: passOf(t), part: '?', mat: '?', prog: -1 }
        const rec: Draw = { ...one, tris: (many / 3) * copies, front: 0, seen: 0, run: 0 }
        list.push(rec)
        if (!only.includes(one.pass)) {
          if (/^full/.test(one.part)) {
            const v = rect(c.getParameter(c.VIEWPORT))
            rec.seen = rec.run = v[2] * v[3]
          }
          return
        }
        let idx: Indices
        if (indexed) {
          const b: unknown = c.getParameter(c.ELEMENT_ARRAY_BUFFER_BINDING),
            size = type === c.UNSIGNED_INT ? 4 : type === c.UNSIGNED_SHORT ? 2 : 1
          if (!(b instanceof WebGLBuffer)) throw new Error('Missing index buffer')
          let all = bufs.get(b)
          if (!all) {
            const n = Number(c.getBufferParameter(c.ELEMENT_ARRAY_BUFFER, c.BUFFER_SIZE))
            all = size === 4 ? new Uint32Array(n / 4) : size === 2 ? new Uint16Array(n / 2) : new Uint8Array(n)
            c.getBufferSubData(c.ELEMENT_ARRAY_BUFFER, 0, all)
            bufs.set(b, all)
          }
          idx = all.subarray(first / size, first / size + many)
        } else idx = Uint32Array.from({ length: many }, (_, i) => first + i)
        let top = 0
        for (let i = 0; i < idx.length; i++) if (idx[i] > top) top = idx[i]
        const at = corners(c, top + 1, copies),
          v = rect(c.getParameter(c.VIEWPORT)),
          sc = c.isEnabled(c.SCISSOR_TEST) ? rect(c.getParameter(c.SCISSOR_BOX)) : [0, 0, w, h],
          cull = c.isEnabled(c.CULL_FACE),
          face = Number(c.getParameter(c.CULL_FACE_MODE)),
          ccw = c.getParameter(c.FRONT_FACE) === c.CCW
        const s: Raster = {
          vx: v[0],
          vy: v[1],
          vw: v[2],
          vh: v[3],
          test: c.isEnabled(c.DEPTH_TEST),
          func: Number(c.getParameter(c.DEPTH_FUNC)),
          write: Boolean(c.getParameter(c.DEPTH_WRITEMASK)),
          cullFront: cull && face !== c.BACK,
          cullBack: cull && face !== c.FRONT,
          dropFront: false,
        }
        s.dropFront = s.cullFront === ccw
        Object.assign(
          rec,
          lay(
            depthOf(one.pass, w, h),
            at,
            idx,
            copies,
            top + 1,
            s,
            [Math.max(0, sc[0]), Math.max(0, sc[1]), Math.min(w, sc[0] + sc[2]), Math.min(h, sc[1] + sc[3])],
            t?.samples ? 4 : 1,
          ),
          { off: colourOff(c.getParameter(c.COLOR_WRITEMASK)) },
        )
      }
      const saved = new Map(
        ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'clear'].map((k) => [
          k,
          Object.getOwnPropertyDescriptor(c, k),
        ]),
      )
      c.drawElements = function (m, n, t, o) {
        if (m === c.TRIANGLES) wrap(n, o, 1, t, true)
      }
      c.drawArrays = function (m, o, n) {
        if (m === c.TRIANGLES) wrap(n, o, 1, 0, false)
      }
      c.drawElementsInstanced = function (m, n, t, o, k) {
        if (m === c.TRIANGLES && k) wrap(n, o, k, t, true)
      }
      c.drawArraysInstanced = function (m, o, n, k) {
        if (m === c.TRIANGLES && k) wrap(n, o, k, 0, false)
      }
      c.clear = function (bits) {
        if (bits & c.DEPTH_BUFFER_BIT && !best) {
          const t = gl.getRenderTarget(),
            n = passOf(t)
          if (only.includes(n))
            depthOf(n, t ? t.width : c.drawingBufferWidth, t ? t.height : c.drawingBufferHeight).z.fill(1)
        }
        return P.clear.call(c, bits)
      }
      gl.renderBufferDirect = (cam, scene, g, m, o, group) => {
        const flat = g.type === 'PlaneGeometry' && !o.name && o.frustumCulled === false && !o.parent?.parent
        now = {
          pass: passOf(gl.getRenderTarget()),
          part: flat ? 'full picture' : partOf(o),
          mat: m.name || m.type,
          prog: -1,
          text: m,
          order: o.renderOrder,
        }
        try {
          real(cam, scene, g, m, o, group)
        } finally {
          for (let i = list.length - 1; i >= 0 && list[i].text === m; i--) {
            const props = gl.properties.get(m)
            const program =
              props && typeof props === 'object' && 'currentProgram' in props ? props.currentProgram : null
            list[i].prog =
              program && typeof program === 'object' && 'id' in program && typeof program.id === 'number'
                ? program.id
                : -1
            list[i].text = undefined
          }
          now = null
        }
      }
      try {
        draw()
      } finally {
        if (original) Object.defineProperty(gl, 'renderBufferDirect', original)
        else Reflect.deleteProperty(gl, 'renderBufferDirect')
        for (const [key, descriptor] of saved) {
          if (descriptor) Object.defineProperty(c, key, descriptor)
          else Reflect.deleteProperty(c, key)
        }
        gl.info.autoReset = autoReset
      }
      return list
    },
    shaders() {
      const gl = window.world.gl,
        c = gl.getContext()
      return (gl.info.programs ?? []).map((p) => ({
        id: p.id,
        name: p.name,
        type: 'type' in p ? String(p.type) : '',
        vert: c.getShaderSource(p.vertexShader) ?? '',
        frag: c.getShaderSource(p.fragmentShader) ?? '',
      }))
    },
  }
}
