// Mako, the heavyweight. His body, face, clothes and pictures come out of tools/fighters/mako, the shared loader moves and draws him.
import { skeleton } from './skeleton.js'
import { createFighter } from '../create.js'

const EYES = { iris: 0x8ba3b2, iris2: 0x6b6a58 }          // pale steel, readable under the heavy brow

export async function createMako({ renderer, quality } = {}) {
  const fighter = await createFighter({ who: 'mako', url: 'fighters/mako/mako.glb', skeleton, renderer, quality, look: { eyes: EYES } })
  heal(fighter.parts.filter((p) => p.kind === 'skin'))
  // body.chain(false) takes the chain off his forearm while a scene or a move swings it, body.chain(true) or a reset puts it back
  const links = fighter.parts.filter((p) => /chain/.test(p.name)).map((p) => p.geometry), worn = [...fighter.meshes, ...fighter.shade.children].filter((m) => links.includes(m.geometry)), reset = fighter.reset
  fighter.chain = (on) => { for (const m of worn) m.visible = on }
  fighter.reset = function (...how) { this.chain(true); return reset.apply(this, how) }
  return fighter
}

// Head and body are two meshes, and the loader measures how round the skin is in each one alone. Where they meet at the neck both get the mean, or a line shows in the light
function heal(parts) {
  const at = new Map()
  for (const { geometry: { attributes: { position: p, flesh } } } of parts) for (let i = 0; i < p.count; i++) {
    const key = [p.getX(i), p.getY(i), p.getZ(i)].map((x) => Math.round(x * 2e4)).join(); if (!at.has(key)) at.set(key, []); at.get(key).push([flesh, i])
  }
  for (const all of at.values()) if (new Set(all.map(([flesh]) => flesh)).size > 1) { const mean = all.reduce((sum, [flesh, i]) => sum + flesh.getX(i), 0) / all.length; for (const [flesh, i] of all) { flesh.setX(i, mean); flesh.needsUpdate = true } }
}
