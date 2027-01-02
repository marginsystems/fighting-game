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
  AS_IT_IS: ImageBitmapOptions = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' },
  FLIPPED: ImageBitmapOptions = { ...AS_IT_IS, imageOrientation: 'flipY' }
export interface PictureCard {
  initTexture: WebGLRenderer['initTexture']
  domElement?: EventTarget
}
interface SavedPicture {
  file: Blob
  flip: boolean
  card: () => PictureCard | null
  small: () => boolean
  there: Set<Texture>
}
interface LoadTarget {
  card: () => PictureCard | null
  small: () => boolean
  there: Set<Texture>
  alive: () => boolean
  track?: (t: Texture) => void
}
let card: PictureCard | null = null,
  less = false,
  open = 0,
  owner = 0
const files = new WeakMap<Texture, SavedPicture>(),
  pending = new WeakMap<Texture, Promise<Texture>>(),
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

const restoreAll = (list: Set<Texture>) => {
  for (const t of list)
    fresh(t).catch((e: unknown) =>
      console.warn('stage: a picture did not come back', e instanceof Error ? e.message : String(e)),
    )
}
const back = () => restoreAll(there)
export function pictures(renderer: PictureCard | null, small = false): () => void {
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

const beside = support(AS_IT_IS),
  besideFlipped = support(FLIPPED)
const turn = async <T>(job: () => Promise<T>, small = less): Promise<T> => {
  if (open < (small ? 2 : 6)) open++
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

function lay(target: PictureCard | null, t: Texture, image: ImageBitmap | HTMLImageElement, flip = false) {
  const own = 'close' in image && !!image.close
  t.image = image
  t.flipY = flip && !own
  t.source.dataReady = true
  t.needsUpdate = true
  if (!target) return t
  try {
    target.initTexture(t)
  } finally {
    if (own) {
      t.image = { width: image.width, height: image.height }
      t.source.dataReady = false
      image.close()
    }
  }
  return t
}
const unpack = (file: ImageBitmapSource, flip = false) => createImageBitmap(file, flip ? FLIPPED : AS_IT_IS)
export const fresh = (t: Texture): Promise<Texture> => {
  const saved = files.get(t)
  if (!saved || !saved.card()) return Promise.resolve(t)
  const active = pending.get(t)
  if (active) return active
  saved.there.add(t)
  const run = turn(async () => {
    const image = await unpack(saved.file, saved.flip)
    const renderer = saved.card()
    if (renderer && saved.there.has(t)) lay(renderer, t, image, saved.flip)
    else image.close()
    return t
  }, saved.small()).finally(() => {
    if (pending.get(t) === run) pending.delete(t)
  })
  pending.set(t, run)
  return run
}

interface PictureOptions {
  srgb?: boolean
  wrap?: boolean
  aniso?: number
  single?: boolean
  four?: boolean
  mips?: boolean
  flip?: boolean
}
export interface PictureBank {
  load(url: string, options?: PictureOptions): Promise<Texture>
  dispose(release?: boolean): void
}

function dressPicture(t: Texture, options: PictureOptions, flipY: boolean) {
  const { srgb = false, wrap = true, aniso = 8, single = false, mips = true } = options
  if (single) one(t)
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = aniso
  t.flipY = flipY
  t.generateMipmaps = mips
  t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter
  return t
}

const isElement = (v: unknown): v is HTMLImageElement =>
  typeof HTMLImageElement !== 'undefined' && v instanceof HTMLImageElement

async function fetchPicture(
  url: string,
  label: string,
  target: LoadTarget,
  options: PictureOptions,
  requireImage: boolean,
): Promise<Texture> {
  const { four = false, flip = false } = options
  const usual = async () => {
    const t = await again(() => pic.loadAsync(url))
    if (!target.alive()) {
      t.dispose()
      return t
    }
    const image: unknown = t.image
    if (requireImage && !isElement(image)) {
      t.dispose()
      throw new Error('A stage texture needs a decoded image')
    }
    dressPicture(t, options, flip)
    target.track?.(t)
    return isElement(image) ? lay(target.card(), t, image, flip) : t
  }
  const canBitmap = !four && (!requireImage ? !!target.card() : true) && (flip ? besideFlipped() : beside())
  if (!canBitmap) return await usual()
  const file = await again(() =>
    fetch(url).then((r) => {
      if (!r.ok) throw new Error(String(r.status))
      return r.blob()
    }),
  )
  if (!target.alive()) return dressPicture(new THREE.Texture(), options, flip)
  return await turn(async () => {
    if (!target.alive()) return dressPicture(new THREE.Texture(), options, flip)
    const image = await unpack(file, flip)
    if (!target.alive()) {
      image.close()
      return dressPicture(new THREE.Texture(), options, flip)
    }
    const t = dressPicture(new THREE.Texture(), options, false)
    files.set(t, { file, flip, card: target.card, small: target.small, there: target.there })
    target.there.add(t)
    t.addEventListener('dispose', () => target.there.delete(t))
    target.track?.(t)
    return lay(target.card(), t, image, flip)
  }, target.small()).catch((e: unknown) => {
    if (!target.alive()) return dressPicture(new THREE.Texture(), options, flip)
    console.warn('stage: unpacked by the upload', label, e instanceof Error ? e.message : String(e))
    return usual()
  })
}

export function pictureBank(renderer: PictureCard | null, small = false): PictureBank {
  const owned = new Set<Texture>()
  const loaded = new Set<Texture>()
  let disposed = false
  const restore = () => {
    if (!disposed) restoreAll(owned)
  }
  renderer?.domElement?.addEventListener?.('webglcontextrestored', restore)
  const target: LoadTarget = {
    card: () => (disposed ? null : renderer),
    small: () => small,
    there: owned,
    alive: () => !disposed,
    track(t: Texture) {
      loaded.add(t)
      t.addEventListener('dispose', () => loaded.delete(t))
    },
  }
  return {
    async load(url: string, options: PictureOptions = {}): Promise<Texture> {
      const all = THREE.DefaultLoadingManager
      all.itemStart(url)
      try {
        return await fetchPicture(url, url, target, options, false)
      } catch (e) {
        all.itemError(url)
        throw e
      } finally {
        all.itemEnd(url)
      }
    },
    dispose(release = false) {
      if (disposed) return
      disposed = true
      renderer?.domElement?.removeEventListener?.('webglcontextrestored', restore)
      owned.clear()
      if (release) for (const t of [...loaded]) t.dispose()
      loaded.clear()
    },
  }
}

const foundryTarget: LoadTarget = {
  card: () => card,
  small: () => less,
  there,
  alive: () => true,
}

export async function loadPicture(name: string, options: PictureOptions = {}): Promise<Texture> {
  const url = `${BASE}${less && !SAME.test(name) ? 'phone' : 'stage'}/${name}`,
    all = THREE.DefaultLoadingManager
  all.itemStart(url)
  try {
    return await fetchPicture(url, name, foundryTarget, options, true)
  } catch (e) {
    all.itemError(url)
    const t = dressPicture(plain(name, e), options, false)
    t.needsUpdate = true
    return t
  } finally {
    all.itemEnd(url)
  }
}
