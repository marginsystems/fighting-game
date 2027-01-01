import { isRecord } from '../../src/data.ts'
import { entries, index } from './glb.ts'

type Role = 'colour' | 'normal' | 'shine' | 'gloss' | 'glow'
interface Texture {
  source: number
  sampler?: number
}
interface WebP {
  sampler?: number
  extensions: { EXT_texture_webp: { source: number } }
}
interface PackedMaterials {
  materials: Record<string, unknown>[]
  textures: WebP[]
  pictures: { role: Role; source: number }[]
  extensions: string[]
}

function texture(t: unknown): t is Texture {
  return isRecord(t) && index(t.source) && (t.sampler === undefined || index(t.sampler))
}

export function packMaterials(raw: Record<string, unknown>, without: string[]): PackedMaterials {
  const input = entries(raw.textures ?? [], texture, 'textures'),
    samplers = entries(raw.samplers ?? [], isRecord, 'samplers'),
    textures: WebP[] = [],
    pictures: PackedMaterials['pictures'] = [],
    images = new Map<string, number>(),
    slots = new Map<string, number>(),
    extensions = new Set<string>()

  function slot(value: unknown, channel: Role | 'occlusion') {
    if (value === undefined) return
    if (!isRecord(value) || !index(value.index) || !input[value.index]) throw new Error('Invalid texture slot')
    if (without.includes(channel)) return
    const { source, sampler } = input[value.index]
    if (sampler !== undefined && !samplers[sampler]) throw new Error('Missing texture sampler ' + sampler)
    const extra = value.extensions
    if (isRecord(extra)) for (const name of Object.keys(extra)) extensions.add(name)
    const transform = isRecord(extra) ? extra.KHR_texture_transform : undefined
    if (
      (value.texCoord !== undefined && value.texCoord !== 0) ||
      (isRecord(transform) && transform.texCoord !== undefined && transform.texCoord !== 0)
    )
      throw new Error('The body only carries TEXCOORD_0')
    const role = channel === 'occlusion' ? 'gloss' : channel
    const textureKey = role + ':' + value.index
    let target = slots.get(textureKey)
    if (target === undefined) {
      const imageKey = role + ':' + source
      let image = images.get(imageKey)
      if (image === undefined) {
        image = pictures.length
        images.set(imageKey, image)
        pictures.push({ role, source })
      }
      target = textures.length
      slots.set(textureKey, target)
      textures.push({
        ...(sampler === undefined ? {} : { sampler }),
        extensions: { EXT_texture_webp: { source: image } },
      })
    }
    return { ...value, index: target }
  }

  const materials = entries(raw.materials ?? [], isRecord, 'materials').map((m) => {
    const p = isRecord(m.pbrMetallicRoughness) ? m.pbrMetallicRoughness : {}
    const colour = slot(p.baseColorTexture, 'colour')
    const normalTexture = slot(m.normalTexture, 'normal')
    const extra = isRecord(m.extensions) ? { ...m.extensions } : undefined
    for (const [name, data] of Object.entries(extra ?? {})) {
      extensions.add(name)
      if (!isRecord(data)) throw new Error('Invalid material extension ' + name)
      if (name !== 'KHR_materials_specular' && Object.keys(data).some((key) => key.endsWith('Texture')))
        throw new Error('Unsupported material texture in ' + name)
    }
    const spec = extra?.KHR_materials_specular
    if (extra && isRecord(spec))
      extra.KHR_materials_specular = {
        ...spec,
        specularTexture: slot(spec.specularTexture, 'shine'),
        specularColorTexture: slot(spec.specularColorTexture, 'shine'),
      }
    return {
      ...m,
      normalTexture,
      extensions: extra,
      pbrMetallicRoughness: {
        ...p,
        baseColorTexture: colour,
        metallicRoughnessTexture: slot(p.metallicRoughnessTexture, 'gloss'),
      },
      emissiveTexture: slot(m.emissiveTexture, 'glow'),
      occlusionTexture: slot(m.occlusionTexture, 'occlusion'),
    }
  })
  return { materials, textures, pictures, extensions: [...extensions] }
}
