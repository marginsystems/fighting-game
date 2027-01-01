import { isRecord } from '../src/data.ts'
import { ImageBitmapLoader, Texture, type Loader } from 'three'
import test from 'node:test'
import assert from 'node:assert/strict'
import { sizes, smallPictures } from '../ranger/small.ts'

const file = {
  meshes: [
    { name: 'body', primitives: [{ material: 0 }, { material: 1 }] },
    { name: 'Mage_Halter', primitives: [{ material: 2 }] },
    { name: 'Mage_Fishnets', primitives: [{ material: 3 }] },
  ],
  materials: [
    { name: 'skin', normalTexture: { index: 0 } },
    { name: 'eyes', pbrMetallicRoughness: { baseColorTexture: { index: 1 } } },
    { name: 'outfit', normalTexture: { index: 0 }, pbrMetallicRoughness: { baseColorTexture: { index: 2 } } },
    { name: 'netted_skin', alphaMode: 'BLEND', pbrMetallicRoughness: { baseColorTexture: { index: 3 } } },
  ],
  textures: [{ source: 0 }, { extensions: { EXT_texture_webp: { source: 1 } } }, { source: 2 }, { source: 3 }],
}

test('eyes, hair and cut-out cloth of Dawn Mage stay large on phones, the rest is small', () => {
  assert.deepEqual([...sizes(file)].sort(), [
    [0, 512],
    [1, 1024],
    [2, 512],
    [3, 1024],
  ])
})

test('her pictures are unpacked one after the other, and no large one stays open', async (t) => {
  const old = [globalThis.fetch, globalThis.createImageBitmap] as const
  t.after(() => {
    ;[globalThis.fetch, globalThis.createImageBitmap] = old
  })
  let open = 0,
    most = 0
  const picture = (width: number): ImageBitmap => {
    const large = width > 1024
    if (large) most = Math.max(most, ++open)
    return {
      width,
      height: width,
      close() {
        if (large) open--
      },
    }
  }
  globalThis.fetch = (url) => {
    if (url === 'lost') return Promise.reject(new Error('lost'))
    return Promise.resolve(new Response('blob'))
  }
  globalThis.createImageBitmap = async (_from: ImageBitmapSource, how?: ImageBitmapOptions | number) => {
    await new Promise((go) => setTimeout(go, 2))
    return picture(typeof how === 'number' ? 2048 : how?.resizeWidth || 2048)
  }
  const parser = {
    json: file,
    loadImageSource(i: number, loader: Loader) {
      assert.ok(loader instanceof ImageBitmapLoader)
      return new Promise<Texture>((done, fail) =>
        loader.load(i === 2 ? 'lost' : 'blob:' + i, (bitmap) => done(new Texture(bitmap)), undefined, fail),
      )
    },
  }
  smallPictures(parser)
  const got = await Promise.allSettled([0, 1, 2, 3].map((i) => parser.loadImageSource(i, new ImageBitmapLoader())))
  assert.deepEqual(
    got.map((g) => {
      if (g.status === 'rejected') return undefined
      const image: unknown = g.value.image
      assert.ok(isRecord(image))
      return image.width
    }),
    [512, 1024, undefined, 1024],
    'a lost picture does not stop the ones behind it',
  )
  assert.equal(most, 1)
  assert.equal(open, 0)
})
