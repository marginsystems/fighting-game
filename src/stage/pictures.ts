// @ts-nocheck
import * as THREE from 'three'

const BASE = import.meta.env?.BASE_URL || './',
  pic = new THREE.TextureLoader(new THREE.LoadingManager()),
  AS_IT_IS = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }
let card = null,
  less = false,
  open = 0
const there = new Set(),
  queue = []

export const again = (load, times = 2) =>
  load().catch((e) => {
    if (!times) throw e
    return new Promise((r) => setTimeout(r, 300)).then(() => again(load, times - 1))
  })
const plain = (name, e) => {
  console.warn('stage: without', name, e?.message || '')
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
  for (const t of there) fresh(t).catch((e) => console.warn('stage: a picture did not come back', e.message))
}
export function pictures(renderer, small = false) {
  card?.domElement?.removeEventListener?.('webglcontextrestored', back)
  there.clear()
  card = renderer || null
  less = small
  card?.domElement?.addEventListener?.('webglcontextrestored', back)
}

let can = null
const beside = () =>
  (can ??=
    typeof createImageBitmap === 'function' &&
    Object.keys(AS_IT_IS).every((wish) => {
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
const turn = async (job) => {
  if (open < (less ? 2 : 6)) open++
  else await new Promise((go) => queue.push(go))
  try {
    return await job()
  } finally {
    const next = queue.shift()
    if (next) next()
    else open--
  }
}

export const SAME = /^(sky|env|tex\/(puffs|dirt|sheet_.|mesh_.))\.webp$/

const one = (t) => {
  const { data: d, width, height } = t.image || {}
  if (d) {
    const a = new Uint8Array(width * height)
    for (let i = 0; i < a.length; i++) a[i] = d[i * 4]
    t.image = { data: a, width, height }
  }
  t.format = THREE.RedFormat
  return t
}

function lay(t, image) {
  t.image = image
  t.source.dataReady = true
  t.needsUpdate = true
  if (!card) return t
  try {
    card.initTexture(t)
  } finally {
    if (image.close) {
      t.image = { width: image.width, height: image.height }
      t.source.dataReady = false
      image.close()
    }
  }
  return t
}
const unpack = (file) => createImageBitmap(file, AS_IT_IS)
export const fresh = (t) => {
  const { file } = t.userData
  if (!file) return Promise.resolve(t)
  there.add(t)
  return turn(async () => {
    const image = await unpack(file)
    if (there.has(t)) lay(t, image)
    else image.close()
    return t
  })
}

export async function loadPicture(
  name,
  { srgb = false, wrap = true, aniso = 8, single = false, four = false, mips = true } = {},
) {
  const url = `${BASE}${less && !SAME.test(name) ? 'phone' : 'stage'}/${name}`,
    all = THREE.DefaultLoadingManager
  const dress = (t) => {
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
    return lay(dress(t), t.image)
  }
  all.itemStart(url)
  try {
    if (four || !beside()) return await usual()
    const file = await again(() =>
      fetch(url).then((r) => {
        if (!r.ok) throw new Error(r.status)
        return r.blob()
      }),
    )
    return await turn(async () => {
      const image = await unpack(file),
        t = dress(new THREE.Texture())
      t.userData.file = file
      there.add(t)
      t.addEventListener('dispose', () => there.delete(t))
      return lay(t, image)
    }).catch((e) => {
      console.warn('stage: unpacked by the upload', name, e.message)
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
