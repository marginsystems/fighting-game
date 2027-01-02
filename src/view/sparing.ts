import { isList, isRecord } from '../data.ts'
import { readyProgram } from './ahead.ts'
import { slots, type Limits, type Slots } from './slots.ts'

type Channels = 1 | 2 | 3 | 4 | 16
type GL = Limits &
  Pick<WebGLRenderingContext, 'uniform1fv' | 'uniform2fv' | 'uniform3fv' | 'uniform4fv' | 'uniformMatrix4fv'>
type Upload = (gl: GL, at: WebGLUniformLocation, data: Float32Array) => void
interface UniformList {
  addr: WebGLUniformLocation
  size: number
  kept?: Float32Array
}
interface Uniform extends UniformList {
  type: number
  id: string
  off?: boolean
  setValue(gl: GL, value: unknown, textures: unknown): void
}
type UniformValues = Record<string, { needsUpdate?: boolean; value: unknown }>
type ChannelData = ArrayLike<unknown>
interface Renderer {
  info: { programs: { getUniforms(): object }[] | null }
}

const WIDE: Partial<Record<number, Channels>> = { 0x1406: 1, 0x8b50: 2, 0x8b51: 3, 0x8b52: 4, 0x8b5c: 16 }
const SEND: Record<Channels, Upload> = {
  1: (gl, at, d) => gl.uniform1fv(at, d),
  2: (gl, at, d) => gl.uniform2fv(at, d),
  3: (gl, at, d) => gl.uniform3fv(at, d),
  4: (gl, at, d) => gl.uniform4fv(at, d),
  16: (gl, at, d) => gl.uniformMatrix4fv(at, false, d),
}

function sendList(gl: GL, u: UniformList, v: ChannelData, wide: Channels): boolean {
  const flat = typeof v[0] === 'number',
    n = flat ? Math.min(u.size * wide, v.length) : u.size * wide
  let d = u.kept,
    fresh = false
  if (!flat && v.length < u.size) return false
  if (!d || d.length !== n) {
    d = new Float32Array(n)
    fresh = true
  }
  const put = (i: number, x: number) => {
    const was = d[i]
    d[i] = x
    if (d[i] !== was) fresh = true
  }
  if (flat) for (let i = 0; i < n; i++) put(i, Number(v[i]))
  else
    for (let k = 0, i = 0; i < n; k++, i += wide) {
      const e = v[k]
      if (!isRecord(e)) return false
      if (wide === 16) {
        const m = e.elements
        if ((!isList(m) && !(m instanceof Float32Array)) || m.length < 16) return false
        for (let j = 0; j < 16; j++) put(i + j, Number(m[j]))
      } else if (e.isColor) {
        put(i, Number(e.r))
        put(i + 1, Number(e.g))
        put(i + 2, Number(e.b))
      } else {
        put(i, Number(e.x))
        put(i + 1, Number(e.y))
        if (wide > 2) put(i + 2, Number(e.z))
        if (wide > 3) put(i + 3, Number(e.w))
      }
    }
  if (fresh) {
    SEND[wide](gl, u.addr, d)
    u.kept = d
  }
  return true
}

function array(value: unknown): value is ChannelData {
  return Array.isArray(value) || (ArrayBuffer.isView(value) && 'length' in value)
}

const lampsOff = (lamps: unknown): boolean =>
  isList(lamps) &&
  lamps.every((l) => isRecord(l) && isRecord(l.color) && l.color.r === 0 && l.color.g === 0 && l.color.b === 0)

export function sparing(renderer: Renderer, settled = false): boolean {
  const program = renderer.info.programs?.find(readyProgram)
  if (!program) return false
  const kind = program.getUniforms().constructor
  if (!('upload' in kind) || typeof kind.upload !== 'function' || ('spares' in kind && kind.spares)) return true
  let kept: Slots | null = null,
    whose: unknown
  const upload = (gl: GL, list: Uniform[], values: UniformValues, textures: unknown) => {
    if (settled && textures !== whose) {
      whose = textures
      kept = slots(gl, textures)
    }
    kept?.turn()
    for (let i = 0, n = list.length; i < n; i++) {
      const u = list[i],
        v = values[u.id]
      if (v.needsUpdate === false) continue
      if (settled && u.id === 'pointLights') {
        const off = lampsOff(v.value)
        if (off && u.off) continue
        u.off = off
      }
      const wide = u.size === undefined ? 0 : WIDE[u.type]
      if (wide && array(v.value) && v.value.length && sendList(gl, u, v.value, wide)) continue
      if (u.kept) delete u.kept
      kept?.hold(u.type, v.value, list)
      u.setValue(gl, v.value, textures)
      kept?.free()
    }
  }
  Object.assign(kind, { spares: true, upload })
  return true
}
