// Sable, the fast kicker. Her body, face, clothes and pictures come out of tools/fighters/sable, the shared loader moves and draws her.
import { skeleton } from './skeleton.js'
import { createFighter } from '../create.js'

const LOOK = {
  hair: { colour: 0x1d1714, strands: 7, rough: .15, shades: .8 }, eyes: { iris: 0x6b4622, iris2: 0x8a5a2a },       // near black, brown eyes. strands: with 1 a strand of the shared picture would be a millimetre wide on her, and her hair would shine in broad strokes of paint
  hair_shaved: { density: 120, coat: 0, width: .000075, length: .0042, soft: .0045, shades: .5, grey: 0, lift: .45 },       // cut with clippers: single dark hairs, no soft undercoat, the stubble in her skin picture gives the tone
  hair_brow: { colour: 0x32241d, coat: .30, density: 140, width: .000028, length: .0070, lift: .2 },         // a little lighter than the hair on her head
  hair_lash: { width: .000027, count: 116, length: .0076 },                      // fine lashes without paint
  skin_head: { pores: .25 }, skin_body: { pores: .5 },                          // her own pictures carry pores already: the full relief on top turns skin into orange peel
  cloth_top: { fuzz: [.018, .021, .024] }, cloth_leggings: { fuzz: [.018, .021, .024] },       // smooth sports cloth has little fluff: with more of it black turns grey under the lamps
  leather_gloves: { calm: .035 }, skin_nails: { pores: 0, veins: 0, spots: 0 },    // a nail is smooth
  sim: { braid: { shape: 7, drag: 3.2 } },                                      // a heavy rope of hair: it hangs and swings, it does not keep the shape it was built in
}

// Every picture lies unpacked on the graphics card, four bytes a dot and a third more for its smaller copies: 839 MB as large as they are in the file. Small parts and soft pictures get less room there, that leaves 727, and 176 in low quality.
// Longest side of colour, relief and roughness. Low quality, for phones, gets half of that, and only skin more than 1024. The mask is never touched: the drawing code measures the raised veins in dots of its size. The loader draws the eyes by itself and never looks at their pictures
const ROOM = {
  skin_head: [4096, 4096, 2048], skin_body: [2048, 4096, 1024], skin_nails: [512, 512, 256], eyes: [32, 32, 32], teeth: [1024, 1024, 512],
  hair_cards: [2048, 1024, 1024], hair_braid: [1024, 1024, 512], hair_cap: [1024, 512, 512], metal_ring: [256, 256, 256],
  cloth_top: [2048, 2048, 512], cloth_leggings: [3072, 3072, 1024], cloth_wraps: [1024, 2048, 512], leather_gloves: [2048, 2048, 1024], leather_boots: [2048, 2048, 1024], leather_guards: [2048, 2048, 1024],
  leather_strap: [1024, 1024, 512], metal_guards: [1024, 1024, 1024], metal_blades: [512, 512, 512],
}
async function shrink(parts, low) {
  const done = new Set(), work = []
  for (const { name, kind, map, normalMap, orm } of parts) for (const [i, t] of [map, normalMap, orm].entries()) {
    if (!t?.image?.width || done.has(t)) continue; done.add(t)
    const full = (ROOM[name] || ROOM.hair_cap)[i], most = low ? Math.min(full / 2, kind === 'skin' ? 2048 : 1024) : full, { image } = t, k = most / image.width; if (k >= 1) continue
    work.push(createImageBitmap(image, { resizeWidth: most, resizeHeight: Math.round(image.height * k), resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).then((small) => { t.dispose(); t.image = small; t.needsUpdate = true; image.close?.() }))
  }
  await Promise.all(work)
}

export async function createSable({ renderer, quality, url = 'fighters/sable/sable.glb' } = {}) {
  const fighter = await createFighter({ who: 'sable', url, skeleton, renderer, quality, look: LOOK })
  await shrink(fighter.parts, quality === 'low')
  // The hairs of a brow are finer than a pixel and therefore nearly clear, but each one hid all the hairs under it that were drawn later: from a few steps away the brow broke up into grains. Without a mark in the depth they add up
  for (const m of fighter.meshes) if (m.name === 'hair_brow') m.material.depthWrite = false
  // Eyes turned all the way to the side show nothing but white: past seventeen degrees the head has to do the rest. She looks at a taller man from under her brows
  const aim = fighter.aim; fighter.aim = function () { const [side, up] = aim.call(this); return [Math.max(-.30, Math.min(.30, side)), Math.min(up, .16)] }
  return fighter
}
