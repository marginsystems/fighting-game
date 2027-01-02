import { isMesh } from '../../geometry.ts'
import type { ColorRepresentation, WebGLRenderer } from 'three'
import * as THREE from 'three'

export const BASE = import.meta.env?.BASE_URL ?? '/'
export const LAYERS = [
  'skin_face',
  'skin_body',
  'sweat',
  'grunge',
  'strands',
  'cloth_canvas',
  'cloth_knit',
  'cloth_plain',
  'leather',
  'metal',
]
const LARGE = ['skin_face', 'skin_body', 'sweat', 'grunge', 'cloth_canvas', 'leather', 'metal']
export const patternOf = (name: string, size: number): string =>
  size < 1024 && LARGE.includes(name) ? `phone/${name}` : name
export const TILE = { cloth_canvas: 0.04, cloth_knit: 0.012, cloth_plain: 0.02, leather: 0.1, metal: 0.08 }

export type Kit = Awaited<ReturnType<typeof make>>
type QualityKits = Partial<Record<'low' | 'high', Promise<Kit>>>
const kits = new WeakMap<WebGLRenderer, QualityKits>()
const liveKits = new WeakMap<WebGLRenderer, Set<Kit>>()
export function kitOf(renderer: WebGLRenderer, quality: string): Promise<Kit> {
  const of: QualityKits = kits.get(renderer) || {},
    k = quality === 'low' ? 'low' : 'high'
  kits.set(renderer, of)
  return (of[k] ||= make(renderer, quality, of, k))
}
export function releaseKit(renderer: WebGLRenderer): void {
  const owned = liveKits.get(renderer)
  if (owned) {
    for (const kit of [...owned]) kit.dispose()
    liveKits.delete(renderer)
  }
  kits.delete(renderer)
}

async function make(renderer: WebGLRenderer, quality: string, of: QualityKits, k: 'low' | 'high') {
  const flat = (r: number, g: number, b: number, a = 255) => {
    const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1)
    t.needsUpdate = true
    return t
  }
  const white = flat(255, 255, 255),
    black = flat(0, 0, 0, 0),
    up = flat(128, 128, 255),
    scatter = scatterTable(),
    detail = await tiles(quality === 'low' ? 512 : 1024)
  let studioTarget: THREE.WebGLRenderTarget | null = null,
    studio: THREE.Texture | null = null,
    disposed = false
  const kit = {
    white,
    black,
    up,
    scatter,
    detail,
    get studio() {
      return studio
    },
    set studio(value: THREE.Texture | null) {
      if (value !== studio && studioTarget) {
        studioTarget.dispose()
        studioTarget = null
      }
      studio = value
    },
    env() {
      if (!studio) {
        studioTarget?.dispose()
        studioTarget = studioLight(renderer)
        studio = studioTarget.texture
      }
      return studio
    },
    dispose() {
      if (disposed) return
      disposed = true
      white.dispose()
      black.dispose()
      up.dispose()
      scatter.dispose()
      detail.dispose()
      studioTarget?.dispose()
      studioTarget = null
      studio = null
      liveKits.get(renderer)?.delete(kit)
      if (of[k]) delete of[k]
    },
  }
  if (kits.get(renderer) !== of) {
    kit.dispose()
    return kit
  }
  let set = liveKits.get(renderer)
  if (!set) {
    set = new Set()
    liveKits.set(renderer, set)
  }
  set.add(kit)
  return kit
}

async function tiles(size: number) {
  const data = new Uint8Array(size * size * 4 * LAYERS.length),
    cv = document.createElement('canvas')
  cv.width = cv.height = size
  const c = cv.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' })
  if (!c) {
    cv.width = cv.height = 0
    throw new Error('Fighter material canvas is unavailable')
  }
  const fetched = await Promise.all(
    LAYERS.map(async (name) => {
      try {
        const res = await fetch(`${BASE}fighters/shared/${patternOf(name, size)}.webp`)
        if (!res.ok) throw new Error(String(res.status))
        return { ok: true as const, blob: await res.blob() }
      } catch (error) {
        return { ok: false as const, error }
      }
    }),
  )
  try {
    for (let i = 0; i < LAYERS.length; i++) {
      const name = LAYERS[i],
        got = fetched[i]
      try {
        if (!got.ok) throw got.error
        const pic = await createImageBitmap(got.blob, {
          premultiplyAlpha: 'none',
          colorSpaceConversion: 'none',
          resizeWidth: size,
          resizeHeight: size,
          resizeQuality: 'high',
          imageOrientation: 'flipY',
        })
        try {
          c.drawImage(pic, 0, 0)
          data.set(c.getImageData(0, 0, size, size).data, i * size * size * 4)
        } finally {
          pic.close()
        }
      } catch (e) {
        console.warn('no detail tile', name, e instanceof Error ? e.message : String(e))
        for (let k = i * size * size * 4; k < (i + 1) * size * size * 4; k += 4) {
          data[k] = data[k + 1] = 128
          data[k + 2] = data[k + 3] = 255
        }
      }
    }
  } finally {
    cv.width = cv.height = 0
  }
  const t = new THREE.DataArrayTexture(data, size, size, LAYERS.length)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.generateMipmaps = true
  t.anisotropy = 4
  t.needsUpdate = true
  return t
}

function scatterTable(w = 128, h = 64, wide = 1.45) {
  const V = [0.0064, 0.0484, 0.187, 0.567, 1.99, 7.41],
    K = [
      [0.233, 0.455, 0.649],
      [0.1, 0.336, 0.344],
      [0.118, 0.198, 0],
      [0.113, 0.007, 0.007],
      [0.358, 0.004, 0],
      [0.078, 0, 0],
    ],
    out = new Uint16Array(w * h * 4),
    half = THREE.DataUtils.toHalfFloat.bind(THREE.DataUtils),
    n = 72
  for (let y = 0; y < h; y++) {
    const r = 11 / Math.max(0.02, (y + 0.5) / h),
      S: number[] = [],
      R: number[][] = [[], [], []],
      sum = [0, 0, 0]
    for (let i = 0; i < n; i++) {
      const u = ((i + 0.5) / n) * 2 - 1,
        s = Math.sign(u) * u * u * Math.min(9 * wide, Math.PI * r),
        ds = Math.abs(u) + 0.5 / n,
        d = (2 * r * Math.sin(Math.abs(s) / r / 2)) / wide
      S.push(s / r)
      for (let c = 0; c < 3; c++) {
        let p = 0
        for (let g = 0; g < 6; g++) if (K[g][c]) p += (K[g][c] / V[g]) * Math.exp((-d * d) / (2 * V[g]))
        R[c].push(p * ds)
        sum[c] += p * ds
      }
    }
    for (let x = 0; x < w; x++) {
      const a = Math.acos(((x + 0.5) / w) * 2 - 1),
        o = (y * w + x) * 4
      const t = [0, 0, 0]
      for (let i = 0; i < n; i++) {
        const light = Math.max(0, Math.cos(a + S[i]))
        for (let c = 0; c < 3; c++) t[c] += light * R[c][i]
      }
      for (let c = 0; c < 3; c++) out[o + c] = half(t[c] / sum[c])
      out[o + 3] = half(1)
    }
  }
  const t = new THREE.DataTexture(out, w, h, THREE.RGBAFormat, THREE.HalfFloatType)
  t.minFilter = t.magFilter = THREE.LinearFilter
  t.needsUpdate = true
  return t
}

function studioLight(renderer: WebGLRenderer) {
  const s = new THREE.Scene(),
    add = (w: number, h: number, x: number, y: number, z: number, c: ColorRepresentation, k: number) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide }),
      )
      m.position.set(x, y, z)
      m.lookAt(0, 1, 0)
      s.add(m)
    }
  s.background = new THREE.Color(0x0d0f12)
  add(40, 30, 0, -6, 0, 0x1a1512, 1)
  add(7, 4, 0, 2, -12, 0xff8a3a, 9)
  add(3, 5, -10, 6, -6, 0x8fb4e0, 7)
  add(3, 5, 10, 7, -5, 0x9cc0ea, 6)
  add(5, 4, -8, 7, 8, 0xffe2c0, 7)
  add(8, 2, 3, 10, 2, 0xaec4dc, 2.4)
  add(2, 5, 11, 2, 6, 0xffa060, 1.8)
  const p = new THREE.PMREMGenerator(renderer),
    target = p.fromScene(s, 0.02)
  p.dispose()
  s.traverse((o) => {
    if (isMesh(o)) {
      o.geometry.dispose()
      if (o.material instanceof THREE.Material) o.material.dispose()
    }
  })
  return target
}
