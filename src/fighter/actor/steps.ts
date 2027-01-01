import { flatImage } from '../shared/images.ts'
import { isRecord, finite } from '../../data.ts'
import type { WebGLRenderTarget, WebGLRenderer } from 'three'
import * as THREE from 'three'

export function aside<T>(renderer: WebGLRenderer, step: () => T): T {
  const r = renderer,
    target = r.getRenderTarget(),
    auto = r.autoClear,
    shadows = r.shadowMap.autoUpdate,
    colour = r.getClearColor(new THREE.Color()),
    alpha = r.getClearAlpha()
  r.shadowMap.autoUpdate = false
  try {
    return step()
  } finally {
    r.setRenderTarget(target)
    r.autoClear = auto
    r.shadowMap.autoUpdate = shadows
    r.setClearColor(colour, alpha)
  }
}

const line: (() => void)[] = [],
  bell = globalThis.document && globalThis.MessageChannel ? new MessageChannel() : null
if (bell) bell.port1.onmessage = () => line.shift()?.()
export const breath = (): Promise<void> =>
  new Promise<void>((go) => {
    if (bell) {
      line.push(go)
      bell.port2.postMessage(0)
    } else setTimeout(go)
  })

export async function through<T, R>(steps: Generator<PromiseLike<T> | void, R, T | undefined>): Promise<R> {
  let s = steps.next(),
    from = performance.now()
  while (!s.done) {
    let got: T | undefined
    if (!s.value && performance.now() - from < 6) {
      s = steps.next()
      continue
    }
    try {
      if (s.value) got = await s.value
      else await breath()
    } catch (error) {
      from = performance.now()
      s = steps.throw(error)
      continue
    }
    from = performance.now()
    s = steps.next(got)
  }
  return s.value
}

export type BuildSteps<R = void> = Generator<Promise<void> | Promise<THREE.TypedArray> | undefined, R, unknown>
type RenderSteps = Generator<Promise<void> | undefined, void, unknown>

export function* bytes(
  renderer: WebGLRenderer,
  target: WebGLRenderTarget,
  size: number,
  which = 0,
): Generator<Promise<THREE.TypedArray>, Uint8Array<ArrayBuffer>, unknown> {
  const gl = renderer.getContext(),
    data = new Uint8Array(size * size * 4),
    read = renderer.readRenderTargetPixelsAsync(target, 0, 0, size, size, data, undefined, which)
  if ('PIXEL_PACK_BUFFER' in gl) gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
  yield read
  return data
}

let shown = false,
  wanted = 0
export const showing = (on = true): void => {
  shown = on
}
export const hurry = (on: boolean): void => {
  wanted = Math.max(0, wanted + (on ? 1 : -1))
}
const calm = () => shown && !wanted
export const pause = (short = 16, long = 120): number => (calm() ? long : short)
export const next = (): Promise<void> | undefined =>
  calm() && typeof globalThis.requestAnimationFrame === 'function'
    ? new Promise<void>((go) => {
        let on = true
        const done = () => {
            if (on) {
              on = false
              clearTimeout(late)
              go()
            }
          },
          late = setTimeout(done, 250)
        requestAnimationFrame(done)
      })
    : undefined

const PIECE = 1 << 20
let gone = 0
function uploaded(renderer: WebGLRenderer, t: THREE.Texture): WebGLTexture | null {
  const properties = renderer.properties.get(t)
  if (!isRecord(properties)) return null
  const texture = properties.__webglTexture
  return typeof WebGLTexture !== 'undefined' && texture instanceof WebGLTexture ? texture : null
}
export function* sent(renderer: WebGLRenderer, t: THREE.Texture): RenderSteps {
  const image: unknown = t.image,
    source = t.source,
    pixels = isRecord(image) && finite(image.width) && finite(image.height) ? image.width * image.height : 0,
    gl = renderer.getContext()
  const plain =
    !(
      t instanceof THREE.DataTexture ||
      t instanceof THREE.CompressedTexture ||
      t instanceof THREE.CubeTexture ||
      t.isRenderTargetTexture ||
      t instanceof THREE.VideoTexture
    ) &&
    !t.flipY &&
    t.format === THREE.RGBAFormat &&
    t.type === THREE.UnsignedByteType &&
    ['', 'srgb', 'srgb-linear'].includes(t.colorSpace) &&
    pixels > PIECE &&
    source.dataReady &&
    !uploaded(renderer, t)
  if (!plain || !calm() || !flatImage(image) || !('UNPACK_ROW_LENGTH' in gl)) {
    renderer.initTexture(t)
    gone += pixels
    if (gone >= PIECE || !calm()) {
      gone = 0
      yield next()
    }
    return
  }
  source.dataReady = false
  try {
    renderer.initTexture(t)
  } finally {
    source.dataReady = true
  }
  const { state } = renderer,
    T = gl.TEXTURE_2D,
    { width, height } = image,
    strip = Math.max(1, Math.floor(PIECE / width))
  for (let y = 0; y < height; y += strip) {
    yield next()
    const mine = uploaded(renderer, t)
    if (!mine) return
    state.bindTexture(T, mine)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, t.premultiplyAlpha)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, t.unpackAlignment)
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, width)
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y)
    try {
      gl.texSubImage2D(T, 0, 0, y, width, Math.min(strip, height - y), gl.RGBA, gl.UNSIGNED_BYTE, image)
      if (y + strip >= height && t.generateMipmaps) gl.generateMipmap(T)
    } finally {
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0)
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0)
      state.unbindTexture()
    }
  }
  yield next()
}

export function* rows(
  _renderer: WebGLRenderer,
  target: WebGLRenderTarget,
  draw: (last: boolean) => void,
  parts = 3,
): RenderSteps {
  const all = calm() ? parts : 1,
    { height, width, scissor, scissorTest, textures } = target,
    was = scissor.clone(),
    small = textures.map((t) => t.generateMipmaps),
    step = Math.ceil(height / all / 2) * 2
  try {
    for (let y = 0; y < height; y += step) {
      const last = y + step >= height
      textures.forEach((t, i) => {
        t.generateMipmaps = small[i] && last
      })
      scissor.set(0, y, width, Math.min(step, height - y))
      target.scissorTest = true
      draw(last)
      yield next()
    }
  } finally {
    scissor.copy(was)
    target.scissorTest = scissorTest
    textures.forEach((t, i) => {
      t.generateMipmaps = small[i]
    })
  }
}
interface Linked {
  getUniforms?(): unknown
  getAttributes?(): unknown
}
interface Building extends Linked {
  isReady(): boolean
}
export async function known(programs: readonly Linked[]): Promise<void> {
  let from = 0
  for (const p of programs) {
    p.getUniforms?.()
    p.getAttributes?.()
    const now = performance.now()
    if (!from) from = now
    else if (now - from > 10) {
      await new Promise<void>((go) => setTimeout(go))
      from = 0
    }
  }
}

interface Compiler<S, C, M> {
  compile(scene: S, camera: C): unknown
  properties: { get(material: M): unknown }
  info?: { programs?: object[] | null }
}
function building(value: unknown): value is Building {
  return (
    isRecord(value) &&
    typeof value.isReady === 'function' &&
    (value.getUniforms === undefined || typeof value.getUniforms === 'function') &&
    (value.getAttributes === undefined || typeof value.getAttributes === 'function')
  )
}
type BuildSet<S, C, M> = [mesh: { material: M }, scene: S, camera: C, materials: M[]]
export function* built<S, C, M>(renderer: Compiler<S, C, M>, ...sets: BuildSet<S, C, M>[]): RenderSteps {
  const all: Building[] = []
  for (const [mesh, scene, cam, materials] of sets) {
    const own = mesh.material
    try {
      for (const m of materials) {
        mesh.material = m
        renderer.compile(scene, cam)
        const properties = renderer.properties.get(m)
        if (isRecord(properties) && building(properties.currentProgram)) all.push(properties.currentProgram)
      }
    } finally {
      mesh.material = own
    }
  }
  const here = (p: Building) => renderer.info?.programs?.includes(p) ?? true
  do yield calm() ? new Promise<void>((go) => setTimeout(go, pause())) : undefined
  while (all.some((p) => here(p) && !p.isReady()))
  yield known(all.filter(here))
}
