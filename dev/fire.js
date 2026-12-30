// A thrown ball of fire for the test page, whether a fighter has one yet or not: a move and a clip of its own that live only here, never in the game.
//   dev/fx.html?still&stage&muted    throwFire('sable', { gap: 3.4 }), then film(n) for each picture of the row: it gathers until step 20, then it flies
//   guard(1) lets side 1 hold its guard up, shoot({ ... }) puts a ball into the air without anybody who throws it, calls() counts everything a picture draws and names the shaders that are new since it was asked last
import { Clip } from '../src/anim/clip.js'
import { FREE } from '../src/sim/moves.js'
import { IN } from '../src/sim/match.js'

const SHOT = { at: 20, x: .7, y: 1.15, v: 5.6, r: .26, life: 1.6, look: 'fire' }, HOT = { ...SHOT, v: 7.2, r: .34 }
// both hands come together at the hip, then the palms go forward. The arms were worked out for the skeleton of each body
const ARMS = { sable: { hip: { aL: [.73, -22.4, 131, 40], aR: [.74, -54, 125, 40] }, out: { aL: [.77, -7.3, 20.8, 40], aR: [.85, -23.4, -8.5, 40] } }, mako: { hip: { aL: [.86, -33.5, 140, 40], aR: [.94, -63.7, 106.7, 40] }, out: { aL: [.79, -25.4, 31, 40], aR: [.92, -37.7, -18.6, 40] } } }
const HIP = { root: [-.08, -.20, 0], turn: [74, 6, 0], waist: [10, 6, 0], chest: [12, 6, 0], neck: [-14, -4, 0], head: [-14, 4, 0], hL: ['half', 0, -20, 0], hR: ['half', 0, -20, 0] }, OUT = { root: [.10, -.16, 0], turn: [30, 14, 0], waist: [-10, 6, 0], chest: [-10, 6, 0], neck: [8, -10, 0], head: [10, 0, 0], hL: ['flat', 0, -60, 0], hR: ['flat', 0, -60, 0] }
const clip = (a) => ({ keys: [[8, { ...HIP, ...a.hip }, 'out'], [16, { root: [-.11, -.23, 0] }, 'io'], [20, { ...OUT, ...a.out }, 'snap'], [32, { root: [.08, -.15, 0] }, 'io'], [46, { from: 'stance' }, 'io']] })

export function fireBench({ game, world, place, film, held }) {
  let known = null          // the shaders that were there when calls() was asked first
  const give = () => game.match.f.forEach((f, i) => {
    const d = FREE.sable.moves.S, h = world.cast[i], moves = f.d.moves; for (const [id, shot, hot] of [['fire', SHOT, false], ['fireHot', HOT, true]]) moves[id] ||= { ...d, clip: 'fire', name: 'FIRE', total: 46, pace: [], hot, shots: [{ ...d.shots[0], ...shot }] }
    if (!h.mocap) h.anim.clips.fire ||= new Clip({ name: 'fire', ...clip(ARMS[h.who]) }, h.anim.poses)
  })
  const side = (who) => world.cast.findIndex((h) => h.who === who)
  // whose shader is it: the things in the hall that are drawn with it
  const whose = (p) => { const names = new Set(); world.scene.traverse((o) => { for (const m of [o.material, o.customDepthMaterial, o.customDistanceMaterial].flat()) if (m && [...(world.gl.properties.get(m).programs?.values() ?? [])].includes(p)) names.add(o.name || o.parent?.name || m.type) }); return [...names].slice(0, 4).join('+') || `${p.name} ${p.type} ${p.cacheKey.length}` }
  return {
    // both: the other one throws as well, late: so many steps later
    throwFire(who = 'sable', { gap = 3.4, at = 0, hot = false, both = false, clean = true } = {}) { if (clean) world.fx.clear(true); const m = place(0, 0, gap, at), i = side(who), id = hot ? 'fireHot' : 'fire'; give(); m.begin(m.f[i], id); if (both) m.begin(m.f[1 - i], both === 'hot' ? 'fireHot' : 'fire'); return id },
    guard(i, on = true) { held[i] = on ? game.match.f[i].face > 0 ? IN.L : IN.R : 0; return held[i] },
    shoot({ x = -1, y = 1.15, dir = 1, by = 0, hot = false, ...more } = {}) { const m = game.match, d = FREE.sable.moves.S.shots[0], s = { ...d, ...(hot ? HOT : SHOT), side: by, who: m.f[by].who, hot, x, prevX: x, y, dir, t: 0, id: m.next++, ...more }; m.shots.push(s); return s.id },
    calls() { const n = world.gl.info; n.autoReset = false; n.reset(); film(1, 1); const all = n.render.calls; n.autoReset = true; let fx = []; const was = known, fresh = was ? n.programs.filter((p) => !was.has(p)).map(whose) : []; known = new Set(n.programs); world.fx.group.traverse((o) => { if (o.isMesh && o.visible) fx.push(o.name.replace('fx ', '')) }); return { all, programs: n.programs.length, fresh, fx: fx.join(' '), warp: world.fx.warp.children.some((o) => o.visible) } },
  }
}
