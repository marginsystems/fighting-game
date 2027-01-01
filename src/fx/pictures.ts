// @ts-nocheck
import * as THREE from 'three'

const WISHES = { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: 'flipY' }
let can = null
const beside = () =>
  (can ??=
    typeof createImageBitmap === 'function' &&
    Object.keys(WISHES).every((wish) => {
      let read = false
      try {
        createImageBitmap(new ImageData(1, 1), {
          get [wish]() {
            read = true
          },
        })?.catch?.(() => {})
      } catch {}
      return read
    }))

async function fetched(url) {
  const all = THREE.DefaultLoadingManager
  all.itemStart(url)
  try {
    const r = await fetch(url)
    if (!r.ok) throw new Error(r.status)
    return await r.blob()
  } catch (e) {
    all.itemError(url)
    throw e
  } finally {
    all.itemEnd(url)
  }
}
const again = (load, times = 2) =>
  load().catch((e) => {
    if (!times) throw e
    return new Promise((go) => setTimeout(go, 300)).then(() => again(load, times - 1))
  })
const usual = async (url) => (await new THREE.TextureLoader().loadAsync(url)).image

export function picture(gl, url, use) {
  if (!gl) return { ready: Promise.resolve(false), dispose() {} }
  const t = new THREE.Texture(),
    card = gl.domElement
  t.format = THREE.RedFormat
  t.generateMipmaps = false
  t.minFilter = THREE.LinearFilter
  let file = null,
    image = null,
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
      own = typeof it.close === 'function'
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
  const missing = (e) => {
      console.warn(`effects: ${url} did not load`, e?.message || '')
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
