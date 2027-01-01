// @ts-nocheck
import * as THREE from 'three'

export function aside(renderer, step) {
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

const line = [],
  bell = globalThis.document && globalThis.MessageChannel ? new MessageChannel() : null
if (bell) bell.port1.onmessage = () => line.shift()?.()
export const breath = () =>
  new Promise((go) => {
    if (bell) {
      line.push(go)
      bell.port2.postMessage(0)
    } else setTimeout(go)
  })

export async function through(steps) {
  let s = steps.next(),
    from = performance.now()
  while (!s.done) {
    let got
    if (!s.value?.then && performance.now() - from < 6) {
      s = steps.next()
      continue
    }
    try {
      got = await (s.value?.then ? s.value : breath())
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

export function* bytes(renderer, target, size, which = 0) {
  const gl = renderer.getContext(),
    data = new Uint8Array(size * size * 4),
    read = renderer.readRenderTargetPixelsAsync(target, 0, 0, size, size, data, undefined, which)
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
  yield read
  return data
}

let shown = false,
  wanted = 0
export const showing = (on = true) => {
  shown = on
}
export const hurry = (on) => {
  wanted = Math.max(0, wanted + (on ? 1 : -1))
}
const calm = () => shown && !wanted
export const pause = (short = 16, long = 120) => (calm() ? long : short)
export const next = () =>
  calm() && globalThis.requestAnimationFrame
    ? new Promise((go) => {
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
export function* sent(renderer, t) {
  const { image, source } = t,
    plain =
      t.isTexture &&
      !(t.isDataTexture || t.isCompressedTexture || t.isCubeTexture || t.isRenderTargetTexture || t.isVideoTexture) &&
      !t.flipY &&
      t.format === THREE.RGBAFormat &&
      t.type === THREE.UnsignedByteType &&
      ['', 'srgb', 'srgb-linear'].includes(t.colorSpace) &&
      image?.width * image?.height > PIECE &&
      source.dataReady &&
      !renderer.properties.get(t).__webglTexture
  if (!plain || !calm()) {
    renderer.initTexture(t)
    gone += (image?.width || 0) * (image?.height || 0)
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
  const gl = renderer.getContext(),
    { state } = renderer,
    T = gl.TEXTURE_2D,
    { width, height } = image,
    strip = Math.max(1, Math.floor(PIECE / width))
  for (let y = 0; y < height; y += strip) {
    yield next()
    const mine = renderer.properties.get(t).__webglTexture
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
    } finally {
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0)
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0)
    }
    if (y + strip >= height && t.generateMipmaps) gl.generateMipmap(T)
    state.unbindTexture()
  }
  yield next()
}

export function* rows(renderer, target, draw, parts = 3) {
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
export async function known(programs) {
  let from = 0
  for (const p of programs) {
    p.getUniforms?.()
    p.getAttributes?.()
    const now = performance.now()
    if (!from) from = now
    else if (now - from > 10) {
      await new Promise((go) => setTimeout(go))
      from = 0
    }
  }
}

export function* built(renderer, ...sets) {
  const all = sets
      .flatMap(([mesh, scene, cam, materials]) => {
        const own = mesh.material,
          of = materials.map((m) => {
            mesh.material = m
            renderer.compile(scene, cam)
            return renderer.properties.get(m).currentProgram
          })
        mesh.material = own
        return of
      })
      .filter((p) => p?.isReady),
    here = (p) => renderer.info?.programs?.includes(p) ?? true
  do yield calm() ? new Promise((go) => setTimeout(go, pause())) : undefined
  while (all.some((p) => here(p) && !p.isReady()))
  yield known(all.filter(here))
}
