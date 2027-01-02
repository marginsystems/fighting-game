import { again, support } from '../pictures.ts'
import { isRecord, finite } from '../data.ts'
export { again }
export function hasPixels(t: Texture | undefined): boolean {
  const image: unknown = t?.image
  return isRecord(image) && finite(image.width) && image.width > 1
}
import type { WebGLRenderer, Texture } from 'three'
import * as THREE from 'three'

const BASE = import.meta.env?.BASE_URL || './',
  pic = new THREE.TextureLoader(new THREE.LoadingManager()),
  AS_IT_IS: ImageBitmapOptions = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }
interface Card {
  initTexture: WebGLRenderer['initTexture']
  domElement?: EventTarget
}
let card: Card | null = null,
  less = false,
  open = 0,
  owner = 0
const files = new WeakMap<Texture, Blob>(),
  there = new Set<Texture>(),
  queue: (() => void)[] = []

const plain = (name: string, e: unknown) => {
  console.warn('stage: without', name, e instanceof Error ? e.message : '')
  return new THREE.DataTexture(
    new Uint8Array(
      /_n(ormal)?\.webp/.test(name)
        ? [128, 128, 255, 255]
        : new Array(4).fill(
            /mask|dirt|puffs/.test(name) ? 0 : /hot|sky/.test(name) ? 40 : /cool/.test(name) ? 85 : 110,
          ),
    ),
    1,
    1,
  )
}

const back = () => {
  for (const t of there)
    fresh(t).catch((e: unknown) =>
      console.warn('stage: a picture did not come back', e instanceof Error ? e.message : String(e)),
    )
}
export function pictures(renderer: Card | null, small = false): () => void {
  const token = ++owner
  card?.domElement?.removeEventListener?.('webglcontextrestored', back)
  there.clear()
  card = renderer || null
  less = small
  card?.domElement?.addEventListener?.('webglcontextrestored', back)
  return () => {
    if (owner === token && card === renderer) pictures(null)
  }
}

const beside = support(AS_IT_IS)
const turn = async <T>(job: () => Promise<T>): Promise<T> => {
  if (open < (less ? 2 : 6)) open++
  else await new Promise<void>((go) => queue.push(go))
  try {
    return await job()
  } finally {
    const next = queue.shift()
    if (next) next()
    else open--
  }
}

export const SAME = /^(sky|env|tex\/(puffs|dirt|sheet_.|mesh_.))\.webp$/

const one = (t: Texture) => {
  if (t instanceof THREE.DataTexture) {
    const { data: d, width, height } = t.image
    const a = new Uint8Array(width * height)
    for (let i = 0; i < a.length; i++) a[i] = d[i * 4]
    t.image = { data: a, width, height }
  }
  t.format = THREE.RedFormat
  return t
}

function lay(t: Texture, image: ImageBitmap | HTMLImageElement) {
  t.image = image
  t.source.dataReady = true
  t.needsUpdate = true
  if (!card) return t
  try {
    card.initTexture(t)
  } finally {
    if ('close' in image && image.close) {
      t.image = { width: image.width, height: image.height }
      t.source.dataReady = false
      image.close()
    }
  }
  return t
}
const unpack = (file: ImageBitmapSource) => createImageBitmap(file, AS_IT_IS)
export const fresh = (t: Texture): Promise<Texture> => {
  const file = files.get(t)
  if (!file) return Promise.resolve(t)
  there.add(t)
  return turn(async () => {
    const image = await unpack(file)
    if (there.has(t)) lay(t, image)
    else image.close()
    return t
  })
}

interface PictureOptions {
  srgb?: boolean
  wrap?: boolean
  aniso?: number
  single?: boolean
  four?: boolean
  mips?: boolean
}

export async function loadPicture(
  name: string,
  { srgb = false, wrap = true, aniso = 8, single = false, four = false, mips = true }: PictureOptions = {},
): Promise<Texture> {
  const url = `${BASE}${less && !SAME.test(name) ? 'phone' : 'stage'}/${name}`,
    all = THREE.DefaultLoadingManager
  const dress = (t: Texture) => {
    if (single) one(t)
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
    if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = aniso
    t.flipY = false
    t.generateMipmaps = mips
    t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter
    return t
  }
  const usual = async () => {
    const t = await again(() => pic.loadAsync(url))
    const image: unknown = t.image
    if (!(image instanceof HTMLImageElement)) throw new Error('A stage texture needs a decoded image')
    return lay(dress(t), image)
  }
  all.itemStart(url)
  try {
    if (four || !beside()) return await usual()
    const file = await again(() =>
      fetch(url).then((r) => {
        if (!r.ok) throw new Error(String(r.status))
        return r.blob()
      }),
    )
    return await turn(async () => {
      const image = await unpack(file),
        t = dress(new THREE.Texture())
      files.set(t, file)
      there.add(t)
      t.addEventListener('dispose', () => there.delete(t))
      return lay(t, image)
    }).catch((e: unknown) => {
      console.warn('stage: unpacked by the upload', name, e instanceof Error ? e.message : String(e))
      return usual()
    })
  } catch (e) {
    all.itemError(url)
    const t = dress(plain(name, e))
    t.needsUpdate = true
    return t
  } finally {
    all.itemEnd(url)
  }
}
