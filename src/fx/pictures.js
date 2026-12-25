// The pictures of the effects. Each one is unpacked beside the main thread and laid on the graphics card as soon as it is there. After that only the small file stays in memory, for the day the browser takes the card away.
//   const p = picture(gl, url, use)     use(texture) gets it with the numbers in its red channel, now and once more after every lost card. What use does with it has to be done when it returns
//   await p.ready                       true, or false when the file did not come: one effect stays away then, and the game goes on
import * as THREE from 'three'

// imageOrientation: what is unpacked already can no longer be turned over on its way to the card
const WISHES = { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: 'flipY' }
// can this browser unpack beside the main thread, and does it know every wish? It reads those it knows and leaves out the others without a word
let can = null
const beside = () => (can ??= typeof createImageBitmap === 'function' && Object.keys(WISHES).every((wish) => { let read = false; try { createImageBitmap(new ImageData(1, 1), { get [wish]() { read = true } })?.catch?.(() => {}) } catch { /* it does not know it */ } return read }))

// the file, for the loading bar too
async function fetched(url) {
  const all = THREE.DefaultLoadingManager; all.itemStart(url)
  try { const r = await fetch(url); if (!r.ok) throw new Error(r.status); return await r.blob() } catch (e) { all.itemError(url); throw e } finally { all.itemEnd(url) }
}
// a net that stumbles gets two more tries
const again = (load, times = 2) => load().catch((e) => { if (!times) throw e; return new Promise((go) => setTimeout(go, 300)).then(() => again(load, times - 1)) })
// unpacked by the upload, on the main thread
const usual = async (url) => (await new THREE.TextureLoader().loadAsync(url)).image

export function picture(gl, url, use) {
  if (!gl) return { ready: Promise.resolve(false), dispose() {} }          // no renderer, no card to lay it on (test/fx.test.js)
  const t = new THREE.Texture(), card = gl.domElement; t.format = THREE.RedFormat; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; let file = null, image = null, over = false
  const get = async () => { if (image) return image; if (file) try { return await createImageBitmap(file, WISHES) } catch { file = null } return (image = await again(() => usual(url))) }
  const lay = async () => {
    const it = await get(), own = typeof it.close === 'function'; if (over) { if (own) it.close(); return false }
    t.image = it; t.flipY = !own; t.source.dataReady = true; t.needsUpdate = true
    // what is on the card is put away here: the texture keeps its size and says that it has nothing more to give
    try { use(t) } finally { if (own) { t.image = { width: it.width, height: it.height }; t.source.dataReady = false; it.close() } } return true
  }
  const missing = (e) => { console.warn(`effects: ${url} did not load`, e?.message || ''); return false }, back = () => { lay().catch(missing) }
  const ready = (async () => { if (beside()) file = await again(() => fetched(url)); const there = await lay(); if (there) card?.addEventListener?.('webglcontextrestored', back); return there })().catch(missing)
  return { ready, dispose() { over = true; card?.removeEventListener?.('webglcontextrestored', back); t.dispose() } }
}
