import { ImageBitmapLoader } from 'three'
import type { GLTFLoaderPlugin, GLTFParser } from 'three/addons/loaders/GLTFLoader.js'

interface TextureUse {
  index: number
}

interface TextureFile {
  meshes?: { name?: string; primitives: { material?: number }[] }[]
  materials?: {
    name?: string
    alphaMode?: string
    pbrMetallicRoughness?: { baseColorTexture?: TextureUse; metallicRoughnessTexture?: TextureUse }
    normalTexture?: TextureUse
    occlusionTexture?: TextureUse
    emissiveTexture?: TextureUse
  }[]
  textures?: { source?: number; extensions?: Record<string, { source?: number }> }[]
}

interface PictureParser extends Pick<GLTFParser, 'loadImageSource'> {
  json: TextureFile
}
const NEAR = /face|head|eye|lash|brow|lip|teeth|hair/i
export const sizeOf = (names: string, cutout: boolean): number => (NEAR.test(names) || cutout ? 1024 : 512)

const PLAIN: ImageBitmapOptions = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }
export async function shrink<T extends HTMLImageElement | ImageBitmap>(
  image: T,
  most: number,
): Promise<T | ImageBitmap> {
  if (image.width <= most) return image
  try {
    const small = await createImageBitmap(image, {
      resizeWidth: most,
      resizeHeight: Math.round((image.height * most) / image.width),
      resizeQuality: 'high',
      ...PLAIN,
    })
    if ('close' in image) image.close()
    return small
  } catch {
    return image
  }
}

export function sizes({ meshes = [], materials = [], textures = [] }: TextureFile): Map<number, number> {
  const all = new Map<number, number>(),
    names = materials.map((m) => m.name || '')
  for (const { name = '', primitives } of meshes)
    for (const { material: k } of primitives) if (k !== undefined) names[k] += ' ' + name
  materials.forEach((m, k) => {
    const most = sizeOf(names[k], (m.alphaMode || 'OPAQUE') !== 'OPAQUE'),
      { baseColorTexture, metallicRoughnessTexture } = m.pbrMetallicRoughness || {}
    for (const use of [
      baseColorTexture,
      metallicRoughnessTexture,
      m.normalTexture,
      m.occlusionTexture,
      m.emissiveTexture,
    ]) {
      if (!use) continue
      const t = textures[use.index],
        source = Object.values(t.extensions || {}).find((e) => e.source !== undefined)?.source ?? t.source
      if (source !== undefined) all.set(source, Math.max(all.get(source) || 0, most))
    }
  })
  return all
}

let line = Promise.resolve()
export function smallPictures(parser: PictureParser): GLTFLoaderPlugin {
  const want = sizes(parser.json),
    load = parser.loadImageSource
  const one = (most: number) => {
    const bitmap = new ImageBitmapLoader()
    bitmap.load = (url, done, _progress, fail) => {
      line = line
        .then(async () => {
          const response = await fetch(url)
          const image = await createImageBitmap(await response.blob(), PLAIN)
          const scaled = await shrink(image, most)
          done?.(scaled)
        })
        .catch((error: unknown) => fail?.(error))
    }
    return bitmap
  }
  parser.loadImageSource = function (i, loader) {
    return load.call(
      this,
      i,
      'isImageBitmapLoader' in loader && loader.isImageBitmapLoader ? one(want.get(i) || 512) : loader,
    )
  }
  return { name: 'small-pictures' }
}
