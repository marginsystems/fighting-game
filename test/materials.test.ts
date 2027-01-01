import test from 'node:test'
import assert from 'node:assert/strict'
import { packMaterials } from '../tools/anim/materials.ts'

test('textures that share an image keep independent samplers and texture settings', () => {
  const extensions = { KHR_texture_transform: { offset: [0.2, 0.4] } }
  const input = {
    samplers: [{ wrapS: 10497 }, { wrapS: 33071 }],
    textures: [{ source: 2 }, { source: 2, sampler: 0 }, { source: 2, sampler: 1 }],
    materials: [
      { normalTexture: { index: 2, scale: 0.4, extensions } },
      { normalTexture: { index: 0 } },
      { normalTexture: { index: 1 } },
      { normalTexture: { index: 2, scale: 0.8 } },
    ],
  }
  const { materials, pictures, textures, extensions: used } = packMaterials(input, [])
  assert.deepEqual(pictures, [{ role: 'normal', source: 2 }])
  assert.deepEqual(
    textures.map((t) => t.sampler),
    [1, undefined, 0],
  )
  assert.ok(!Object.hasOwn(textures[1], 'sampler'))
  assert.ok(textures.every((t) => t.extensions.EXT_texture_webp.source === 0))
  assert.deepEqual(used, ['KHR_texture_transform'])
  assert.deepEqual(materials[0].normalTexture, { index: 0, scale: 0.4, extensions })
  assert.deepEqual(materials[3].normalTexture, { index: 0, scale: 0.8 })
  assert.equal(input.materials[0].normalTexture.index, 2)
})

test('both specular maps and occlusion follow reordered pictures and explicit omissions', () => {
  const input = {
    textures: [{ source: 3 }, { source: 2 }, { source: 1 }, { source: 0 }],
    materials: [
      {
        extensions: {
          KHR_materials_specular: {
            specularTexture: { index: 3 },
            specularColorTexture: { index: 2 },
            specularFactor: 0.7,
          },
        },
        pbrMetallicRoughness: { metallicRoughnessTexture: { index: 1 } },
        occlusionTexture: { index: 1, strength: 0.25 },
        emissiveTexture: { index: 0 },
      },
    ],
  }
  const full = packMaterials(input, [])
  assert.deepEqual(
    full.pictures.map((p) => p.source),
    [0, 1, 2, 3],
  )
  assert.deepEqual(full.materials[0].extensions, {
    KHR_materials_specular: {
      specularTexture: { index: 0 },
      specularColorTexture: { index: 1 },
      specularFactor: 0.7,
    },
  })
  assert.deepEqual(full.materials[0].occlusionTexture, { index: 2, strength: 0.25 })
  const small = packMaterials(input, ['shine', 'gloss', 'glow'])
  assert.deepEqual(small.pictures, [{ role: 'gloss', source: 2 }])
  assert.deepEqual(small.materials[0].occlusionTexture, { index: 0, strength: 0.25 })
  assert.equal(JSON.stringify(small.materials[0].extensions), '{"KHR_materials_specular":{"specularFactor":0.7}}')
})

test('invalid sampler and UV references cannot become a different texture in the packed body', () => {
  const materials = [{ normalTexture: { index: 0 } }]
  assert.throws(() => packMaterials({ materials, textures: [{ source: 0, sampler: 1 }] }, []), /sampler/)
  const other = [{ normalTexture: { index: 0, texCoord: 1 } }]
  assert.throws(() => packMaterials({ materials: other, textures: [{ source: 0 }] }, []), /TEXCOORD_0/)
})
