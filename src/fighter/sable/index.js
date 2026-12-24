// Sable, the fast kicker. Her body, face, clothes and pictures come out of tools/fighters/sable, the shared loader moves and draws her.
import * as THREE from 'three'
import { skeleton } from './skeleton.js'
import { createFighter } from '../create.js'
import { refine } from '../shared/refine.js'

const HAIR = { colour: 0x1d1714, strands: 7, rough: .15, shades: .8 }              // near black. strands: with 1 a strand of the shared picture would be a millimetre wide on her, and her hair would shine in broad strokes of paint
const LOOK = {
  hair: HAIR, hair_braid: { ...HAIR, rough: .20 }, eyes: { iris: 0x6b4622, iris2: 0x8a5a2a },       // the strands of the braid cross, so its shine is broader. Brown eyes
  hair_shaved: { density: 120, coat: 0, width: .000075, length: .0042, soft: .0045, shades: .5, grey: 0, lift: .45 },       // cut with clippers: single dark hairs, no soft undercoat, the stubble in her skin picture gives the tone
  hair_brow: { colour: 0x32241d, coat: .30, density: 140, width: .000028, length: .0070, lift: .2 },         // a little lighter than the hair on her head
  hair_lash: { width: .000027, count: 116, length: .0076 },                      // fine lashes without paint
  skin_head: { pores: .12 }, skin_body: { pores: .25 },                         // her own pictures carry pores already: much more of the shared relief on top turns skin into hammered metal under a lamp from the side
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

// The game rounds skin, clothes and leather when it loads them. Long hair needs it too, or the lobes of the braid have corners at their outline
function round(fighter) {
  for (const part of fighter.parts) {
    if (!/^hair_(cards|braid|cap)$/.test(part.name)) continue
    const old = part.geometry, bend = part.name === 'hair_braid' && strands(old); refine(part, { turn: .5, least: .001, most: 4, rounds: 1 }); if (bend) bend(part.geometry); fighter.flesh.mark(part)          // the new points need numbers of real muscles, not the middle of two numbers
    for (const m of [...fighter.meshes, ...fighter.shade.children, ...(fighter.look.parts || [])]) if (m.geometry === old) m.geometry = part.geometry          // drawn, in the shadow pictures and in the look into the body
  }
}

// The game takes the way of the strands from the picture coordinates, one way per triangle, and where it jumps the shine jumps. New points get coordinates halfway between their two ends, on a straight line, and then smaller triangles change nothing.
// So every point keeps the slope of its coordinates (g) while the triangles are split. Between two ends a curve with those slopes lies (g0 - g1) . (p1 - p0) / 8 beside the middle, and that is half of: mean g . mean p - mean (g . p)
function strands(geometry) {
  const p = geometry.attributes.position.array, uv = geometry.attributes.uv.array, ix = geometry.index.array, n = p.length / 3, slope = [0, 1].map(() => new Float32Array(n * 4)), all = new Float32Array(n), [a, b, c, d, x, y] = Array.from({ length: 6 }, () => new THREE.Vector3())
  for (let t = 0; t < ix.length; t += 3) {
    const [i, j, k] = ix.subarray(t, t + 3); a.fromArray(p, i * 3); b.fromArray(p, j * 3).sub(a); c.fromArray(p, k * 3).sub(a); const area = d.crossVectors(b, c).length(); if (area < .02 * b.length() * c.length()) continue
    x.crossVectors(c, d).divideScalar(area); y.crossVectors(d, b).divideScalar(area)                         // times the size of the triangle: large ones count more
    for (const v of [i, j, k]) { all[v] += area; for (let e = 0; e < 2; e++) { const g = slope[e], s = uv[j * 2 + e] - uv[i * 2 + e], r = uv[k * 2 + e] - uv[i * 2 + e]; g[v * 4] += x.x * s + y.x * r; g[v * 4 + 1] += x.y * s + y.y * r; g[v * 4 + 2] += x.z * s + y.z * r } }
  }
  for (const g of slope) for (let v = 0; v < n; v++) { for (let e = 0; e < 3; e++) g[v * 4 + e] /= all[v] || 1; g[v * 4 + 3] = g[v * 4] * p[v * 3] + g[v * 4 + 1] * p[v * 3 + 1] + g[v * 4 + 2] * p[v * 3 + 2] }
  geometry.setAttribute('straight', geometry.attributes.position.clone()); slope.forEach((g, e) => geometry.setAttribute('slope' + e, new THREE.BufferAttribute(g, 4)))
  return (split) => {
    const { straight, slope0, slope1, uv: to } = split.attributes, q = straight.array
    for (const [e, { array: g }] of [slope0, slope1].entries()) for (let v = n; v < to.count; v++) to.array[v * 2 + e] += (g[v * 4] * q[v * 3] + g[v * 4 + 1] * q[v * 3 + 1] + g[v * 4 + 2] * q[v * 3 + 2] - g[v * 4 + 3]) / 2
    for (const name of ['straight', 'slope0', 'slope1']) split.deleteAttribute(name)
  }
}

// From afar the game draws brows and lashes up to 2.8 times as wide, so that they do not drown in light skin. Hers are dark, and turned into scribbles and eyeliner: only so much of it stays
const FAR = { hair_brow: .25, hair_lash: .4 }
function finer(material, keep) {
  const width = material.userData.u.uPix.value, own = material.onBeforeRender
  // own.whole sets nothing but the widening. own also makes every hair wider because fewer are drawn from afar: that part stays
  const soft = (set) => (...x) => { own.whole(...x); const wide = width.y; set(...x); width.y *= (1 + (wide - 1) * keep) / wide }
  material.onBeforeRender = Object.assign(soft(own), { whole: soft(own.whole) })          // whole: every hair, for a cut body
}

export async function createSable({ renderer, quality, url = 'fighters/sable/sable.glb' } = {}) {
  const fighter = await createFighter({ who: 'sable', url, skeleton, renderer, quality, look: LOOK })
  await shrink(fighter.parts, quality === 'low')
  if (quality !== 'low') round(fighter)
  // The hairs of a brow are finer than a pixel and therefore nearly clear, but each one hid all the hairs under it that were drawn later: from a few steps away the brow broke up into grains. Without a mark in the depth they add up
  for (const m of fighter.meshes) if (m.name === 'hair_brow') m.material.depthWrite = false
  for (const m of fighter.meshes) if (m.name in FAR && m.material.onBeforeRender.whole) finer(m.material, quality === 'low' ? .5 : FAR[m.name])          // low quality grows fewer hairs, there a quarter of it is too pale
  // Eyes turned all the way to the side show nothing but white: past seventeen degrees the head has to do the rest. She looks at a taller man from under her brows
  const aim = fighter.aim; fighter.aim = function () { const [side, up] = aim.call(this); return [Math.max(-.30, Math.min(.30, side)), Math.min(up, .16)] }
  return fighter
}
