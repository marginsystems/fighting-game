// Phones and tablets draw her about 400 dots tall. Her cloth and skin came with
// up to 2048 dots a side, 240 MB on the card, more than four of the others.
// Face and hair keep theirs: the camera goes close, and cut-out edges would fray.
const NEAR = /face|head|eye|lash|brow|lip|teeth|hair/i
export const sizeOf = (names, cutout) => (NEAR.test(names) || cutout ? 1024 : 512)

const PLAIN = {premultiplyAlpha: 'none', colorSpaceConversion: 'none'}
// The large picture is closed at once. Left to the garbage collector, all of
// them lie in memory together, and iOS ends the page for it.
export async function shrink(image, most) {
  if (image.width <= most) return image
  try {
    const small = await createImageBitmap(image, {resizeWidth: most, resizeHeight: Math.round(image.height * most / image.width), resizeQuality: 'high', ...PLAIN})
    image.close?.()
    return small
  } catch { return image }          // a browser that cannot do it keeps the large one
}

// How large each picture of a file has to be, before anything is unpacked.
// One that several parts share gets the size of the part that needs most.
export function sizes({meshes = [], materials = [], textures = []}) {
  const all = new Map(), names = materials.map(m => m.name || '')
  for (const {name = '', primitives} of meshes) for (const {material: k} of primitives) if (k !== undefined) names[k] += ' ' + name
  materials.forEach((m, k) => {
    const most = sizeOf(names[k], (m.alphaMode || 'OPAQUE') !== 'OPAQUE'), {baseColorTexture, metallicRoughnessTexture} = m.pbrMetallicRoughness || {}
    for (const use of [baseColorTexture, metallicRoughnessTexture, m.normalTexture, m.occlusionTexture, m.emissiveTexture]) {
      if (!use) continue
      const t = textures[use.index], source = Object.values(t.extensions || {}).find(e => e.source !== undefined)?.source ?? t.source
      all.set(source, Math.max(all.get(source) || 0, most))
    }
  })
  return all
}

// For GLTFLoader.register: every picture is unpacked alone and leaves at its
// final size. Without this her four files had 29 large ones open at a time.
let line = Promise.resolve()
export function smallPictures(parser) {
  const want = sizes(parser.json), load = parser.loadImageSource
  const one = most => ({isImageBitmapLoader: true, load(url, done, progress, fail) {
    line = line.then(async () => done(await shrink(await createImageBitmap(await (await fetch(url)).blob(), PLAIN), most))).catch(fail)
  }})
  // Safari before 17 reads pictures another way (GLTFLoader.js). There they are shrunk afterwards (fighter.js)
  parser.loadImageSource = function (i, loader) { return load.call(this, i, loader.isImageBitmapLoader ? one(want.get(i) || 512) : loader) }
  return {name: 'small-pictures'}
}
