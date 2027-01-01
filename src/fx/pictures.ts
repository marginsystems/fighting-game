import { again, support } from '../pictures.ts'
import type { Texture } from 'three'
import * as THREE from 'three'

const WISHES: ImageBitmapOptions = { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: 'flipY' }
const beside = support(WISHES)
async function fetched(url: string) {
  const all = THREE.DefaultLoadingManager
  all.itemStart(url)
  try {
    const r = await fetch(url)
    if (!r.ok) throw new Error(String(r.status))
    return await r.blob()
  } catch (e) {
    all.itemError(url)
    throw e
  } finally {
    all.itemEnd(url)
  }
}
const usual = async (url: string) => new THREE.ImageLoader().loadAsync(url)

export interface PictureRenderer {
  domElement: EventTarget | null
}

export function picture(
  gl: PictureRenderer | undefined,
  url: string,
  use: (t: Texture) => void,
): { ready: Promise<boolean>; dispose(): void } {
  if (!gl) return { ready: Promise.resolve(false), dispose() {} }
  const t = new THREE.Texture(),
    card = gl.domElement
  t.format = THREE.RedFormat
  t.generateMipmaps = false
  t.minFilter = THREE.LinearFilter
  let file: Blob | null = null,
    image: HTMLImageElement | null = null,
    over = false
  const get = async () => {
    if (image) return image
    if (file)
      try {
        return await createImageBitmap(file, WISHES)
      } catch {
        file = null
      }
    return (image = await again(() => usual(url)))
  }
  const lay = async () => {
    const it = await get(),
      own = 'close' in it
    if (over) {
      if (own) it.close()
      return false
    }
    t.image = it
    t.flipY = !own
    t.source.dataReady = true
    t.needsUpdate = true
    try {
      use(t)
    } finally {
      if (own) {
        t.image = { width: it.width, height: it.height }
        t.source.dataReady = false
        it.close()
      }
    }
    return true
  }
  const missing = (e: unknown) => {
      console.warn(`effects: ${url} did not load`, e instanceof Error ? e.message : '')
      return false
    },
    back = () => {
      lay().catch(missing)
    }
  const ready = (async () => {
    if (beside()) file = await again(() => fetched(url))
    const there = await lay()
    if (there) card?.addEventListener?.('webglcontextrestored', back)
    return there
  })().catch(missing)
  return {
    ready,
    dispose() {
      over = true
      card?.removeEventListener?.('webglcontextrestored', back)
      t.dispose()
    },
  }
}
