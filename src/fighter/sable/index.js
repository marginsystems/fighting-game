// Sable, the fast kicker. Her body, face, clothes and pictures come out of tools/fighters/sable, the shared loader moves and draws her.
import { skeleton } from './skeleton.js'
import { createFighter } from '../create.js'

const LOOK = {
  hair: { colour: 0x1d1714, strands: 7, rough: .10, shades: .8 }, eyes: { iris: 0x6b4622, iris2: 0x8a5a2a },       // near black, brown eyes. strands: with 1 a strand of the shared picture would be a millimetre wide on her, and her hair would shine in broad strokes of paint
  hair_shaved: { density: 120, coat: 0, width: .000075, length: .0042, soft: .0045, shades: .5, grey: 0, lift: .45 },       // cut with clippers: single dark hairs, no soft undercoat, the stubble in her skin picture gives the tone
  hair_brow: { coat: .34, density: 420, width: .000028, length: .0070, lift: .2 },       // many very fine hairs: from afar the game draws a third of them and wider, and few thick ones then break up into dots
  hair_lash: { width: .000027, count: 116, length: .0076 },                      // fine lashes without paint
  skin_head: { pores: .25 }, skin_body: { pores: .5 },                          // her own pictures carry pores already: the full relief on top turns skin into orange peel
  cloth_top: { fuzz: [.018, .021, .024] }, cloth_leggings: { fuzz: [.018, .021, .024] },       // smooth sports cloth has little fluff: with more of it black turns grey under the lamps
  leather_gloves: { calm: .035 }, skin_nails: { pores: 0, veins: 0, spots: 0 },    // a nail is smooth
  sim: { braid: { shape: 7, drag: 3.2 } },                                      // a heavy rope of hair: it hangs and swings, it does not keep the shape it was built in
}

export async function createSable({ renderer, quality, url = 'fighters/sable/sable.glb' } = {}) {
  const fighter = await createFighter({ who: 'sable', url, skeleton, renderer, quality, look: LOOK })
  // Eyes turned all the way to the side show nothing but white: past seventeen degrees the head has to do the rest. She looks at a taller man from under her brows
  const aim = fighter.aim; fighter.aim = function () { const [side, up] = aim.call(this); return [Math.max(-.30, Math.min(.30, side)), Math.min(up, .16)] }
  return fighter
}
