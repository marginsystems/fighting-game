// Mako, the heavyweight. His body, face, clothes and pictures come out of tools/fighters/mako, the shared loader moves and draws him.
import { skeleton } from './skeleton.js'
import { createFighter } from '../create.js'

// Dark brown hair. High quality grows single hairs that take the colour as it is, low quality keeps the painted cards, which come out darker. Wide dull highlights, no wet glitter
const hair = (top, beard, brow) => ({ hair: { colour: top, rough: .20 }, hair_beard: { colour: beard, rough: .20 }, hair_brow: { colour: brow, rough: .20 }, hair_lash: { colour: 0x1c1410 } })
// Clipped by a barber: longest on the crown, it stands up there and gets shorter and thinner toward the shaved sides. All of one length it looks like a cap
const scalp = { length: .0115, lift: 1.25, soft: .017, fade: [.045, .125, .22], density: 84, coat: .86 }
const LOOK = {
  high: { eyes: { iris: 0x5f7887, iris2: 0x5a5843, white: 0x968c84 }, ...hair(0x4a3425, 0x42301f, 0x503a2a), scalp },          // steel eyes, dark enough to stand out from the white under the heavy brow
  low: { eyes: { iris: 0x3c4a54, iris2: 0x33322a, white: 0x6e665f }, ...hair(0x75563f, 0x6b4e39, 0x75563f) },          // no soft shade around the eyes there: they have to be darker by themselves
}

export async function createMako({ renderer, quality } = {}) {
  const fighter = await createFighter({ who: 'mako', url: 'fighters/mako/mako.glb', skeleton, renderer, quality, look: LOOK[quality === 'low' ? 'low' : 'high'] })
  await shrink(fighter.parts, quality === 'low')
  heal(fighter.parts.filter((p) => p.kind === 'skin'))
  // He is a head taller than anybody else. Eyes that follow all the way down pull the lids over them and he looks tired: he looks from under his brow instead.
  // Turned all the way to the side they show nothing but white: past seventeen degrees the head has to do the rest
  const aim = fighter.aim; fighter.aim = function () { const [side, up] = aim.call(this); return [Math.max(-.30, Math.min(.30, side)), Math.max(up, -.07)] }
  // body.chain(false) takes the chain off his forearm while a scene or a move swings it, body.chain(true) or a reset puts it back
  const links = fighter.parts.filter((p) => /chain/.test(p.name)).map((p) => p.geometry), worn = [...fighter.meshes, ...fighter.shade.children].filter((m) => links.includes(m.geometry)), reset = fighter.reset
  fighter.chain = (on) => { for (const m of worn) m.visible = on }
  fighter.reset = function (...how) { this.chain(true); return reset.apply(this, how) }
  return fighter
}

// Head and body are two meshes, and the loader measures how round the skin is in each one alone. Where they meet at the neck both get the mean, or a line shows in the light.
// In the armpit the skin folds tightly in the bind pose only: taken for thin flesh it would glow like a wound under a raised arm
const PIT = [[-.033, 1.563, .239], [-.076, 1.502, .240], [-.170, 1.524, .234]]
function heal(parts) {
  const at = new Map()
  for (const { geometry: { attributes: { position: p, flesh } } } of parts) for (let i = 0; i < p.count; i++) {
    const near = Math.min(...PIT.map(([x, y, z]) => Math.hypot(p.getX(i) - x, p.getY(i) - y, Math.abs(p.getZ(i)) - z))); if (near < .09) { flesh.setX(i, Math.min(flesh.getX(i), 8 + 300 * Math.max(0, near / .045 - 1))); flesh.needsUpdate = true }
    const key = [p.getX(i), p.getY(i), p.getZ(i)].map((x) => Math.round(x * 2e4)).join(); if (!at.has(key)) at.set(key, []); at.get(key).push([flesh, i])
  }
  for (const all of at.values()) if (new Set(all.map(([flesh]) => flesh)).size > 1) { const mean = all.reduce((sum, [flesh, i]) => sum + flesh.getX(i), 0) / all.length; for (const [flesh, i] of all) { flesh.setX(i, mean); flesh.needsUpdate = true } }
}

// Every picture lies unpacked on the graphics card, four bytes a texel. Small things and soft pictures get less room there than in the file: 529 MB in place of 629, and 260 in low quality. The loader draws the eyes by itself and never looks at theirs
async function shrink(parts, low) {
  const done = new Set(), work = []
  for (const { name, kind, map, normalMap, orm, mask } of parts) for (const t of [map, normalMap, orm, mask]) {
    if (!t?.image?.width || done.has(t)) continue; done.add(t)
    let most = kind === 'eyes' ? 64 : /buckle|plate|strap/.test(name) || kind === 'teeth' || kind === 'hair' && t !== map ? 512 : 4096; if (low) most = Math.min(most, kind === 'skin' ? 2048 : 1024)
    const { image } = t, k = most / image.width; if (k >= 1) continue
    work.push(createImageBitmap(image, { resizeWidth: most, resizeHeight: Math.round(image.height * k), resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).then((small) => { t.dispose(); t.image = small; t.needsUpdate = true; image.close?.() }))
  }
  await Promise.all(work)
}
