// The pictures of the stage. Each one is unpacked beside the main thread and laid on the graphics card as soon as it is there, while the others still come, so that nothing stands still for them.
// Once it is on the card nobody needs the unpacked copy any more (all of them together are 700 MB). Only the small file stays, for the day the browser takes the card away.
//   pictures(renderer, small)     which card, and whether it gets less (touch devices). Without a renderer: it is over
//   loadPicture(name, options)    a picture from public/stage, or a plain one when it does not come
//   fresh(texture)                lays it on the card once more
import * as THREE from 'three'

const BASE = import.meta.env?.BASE_URL || './', pic = new THREE.TextureLoader(new THREE.LoadingManager()), AS_IT_IS = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }
let card = null, less = false, open = 0
const there = new Set(), queue = []

// a lost connection costs .3 s, after three tries the file counts as missing. That costs one surface: plain grey, or flat where the picture holds the relief
export const again = (load, times = 2) => load().catch((e) => { if (!times) throw e; return new Promise((r) => setTimeout(r, 300)).then(() => again(load, times - 1)) })
const plain = (name, e) => { console.warn('stage: without', name, e?.message || ''); return new THREE.DataTexture(new Uint8Array(/_n(ormal)?\.webp/.test(name) ? [128, 128, 255, 255] : new Array(4).fill(/mask|dirt|puffs/.test(name) ? 0 : /hot|sky/.test(name) ? 40 : /cool/.test(name) ? 85 : 110)), 1, 1) }

const back = () => { for (const t of there) fresh(t).catch((e) => console.warn('stage: a picture did not come back', e.message)) }
export function pictures(renderer, small = false) {
  card?.domElement?.removeEventListener?.('webglcontextrestored', back); there.clear()
  card = renderer || null; less = small; card?.domElement?.addEventListener?.('webglcontextrestored', back)
}

// Can this browser unpack beside the main thread, and does it know every wish? It reads the wishes it knows and leaves out the others without a word
let can = null
const beside = () => (can ??= typeof createImageBitmap === 'function' && Object.keys(AS_IT_IS).every((wish) => { let read = false; try { createImageBitmap(new ImageData(1, 1), { get [wish]() { read = true } })?.catch?.(() => {}) } catch { /* it does not know it */ } return read }))
// a few at a time: more of them hardly come sooner, they only fill the memory
const turn = async (job) => { if (open < (less ? 2 : 6)) open++; else await new Promise((go) => queue.push(go)); try { return await job() } finally { const next = queue.shift(); if (next) next(); else open-- } }

// Touch devices get files of their own, a quarter of the size and of the memory (tools/stage/phone_pictures.py makes them); computers always get the full picture. The 4K sky and its lighting stay as they are, and so does what is small already
export const SAME = /^(sky|env|tex\/(puffs|dirt|sheet_.|mesh_.))\.webp$/

// a picture that holds only one number per point takes one byte there instead of four
const one = (t) => { const { data: d, width, height } = t.image || {}; if (d) { const a = new Uint8Array(width * height); for (let i = 0; i < a.length; i++) a[i] = d[i * 4]; t.image = { data: a, width, height } } t.format = THREE.RedFormat; return t }

// what is on the card is put away here: the texture keeps its size and says that it has nothing more to give
function lay(t, image) {
  t.image = image; t.source.dataReady = true; t.needsUpdate = true; if (!card) return t
  try { card.initTexture(t) } finally { if (image.close) { t.image = { width: image.width, height: image.height }; t.source.dataReady = false; image.close() } } return t
}
const unpack = (file) => createImageBitmap(file, AS_IT_IS)
export const fresh = (t) => { const { file } = t.userData; if (!file) return Promise.resolve(t); there.add(t); return turn(async () => { const image = await unpack(file); if (there.has(t)) lay(t, image); else image.close(); return t }) }

// single: one number per point is enough. four: its fourth channel holds numbers too. Not every browser hands them over unspoilt when it unpacks beside the main thread, so these go the usual way
export async function loadPicture(name, { srgb = false, wrap = true, aniso = 8, single = false, four = false, mips = true } = {}) {
  const url = `${BASE}${less && !SAME.test(name) ? 'phone' : 'stage'}/${name}`, all = THREE.DefaultLoadingManager
  const dress = (t) => { if (single) one(t); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; t.flipY = false; t.generateMipmaps = mips; t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; return t }
  const usual = async () => { const t = await again(() => pic.loadAsync(url)); return lay(dress(t), t.image) }
  all.itemStart(url)
  try {
    if (four || !beside()) return await usual()
    const file = await again(() => fetch(url).then((r) => { if (!r.ok) throw new Error(r.status); return r.blob() }))
    return await turn(async () => {
      const image = await unpack(file), t = dress(new THREE.Texture()); t.userData.file = file; there.add(t); t.addEventListener('dispose', () => there.delete(t)); return lay(t, image)
    }).catch((e) => { console.warn('stage: unpacked by the upload', name, e.message); return usual() })
  } catch (e) { all.itemError(url); const t = dress(plain(name, e)); t.needsUpdate = true; return t } finally { all.itemEnd(url) }
}
