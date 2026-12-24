// The machines and the body in pieces, one at a time, in the light of the hall. Address: dev/machines.html?still. In the console: show('hammer'), run(1), look([x,y,z],[x,y,z], fov)
import { createEvents } from '../src/events.js'
import { createWorld } from '../src/view/world.js'
import { Match } from '../src/sim/match.js'
import { piecesOf } from '../src/cinema/pieces.js'
import { Hammer, Pedal, Porthole, Crane } from '../src/cinema/machines.js'

const ask = new URLSearchParams(location.search), who = ask.get('who') || 'mako', side = +(ask.get('side') || 0)
window.ready = (async () => {
  const world = await createWorld({ canvas: document.getElementById('view'), quality: 'high', pair: who === 'mako' ? ['mako', 'sable'] : ['sable', 'mako'] }), m = new Match(world.cast[0].who, world.cast[1].who, createEvents()), all = { hammer: new Hammer(), pedal: new Pedal(), window: new Porthole(), crane: new Crane() }; m.start(1); m.fight()
  m.f[side].x = m.f[side].prevX = 0; m.f[1 - side].x = m.f[1 - side].prevX = side ? -3.4 : 3.4; world.reset(m); world.size(innerWidth, innerHeight, 1); for (const o of Object.values(all)) world.scene.add(o.group); for (let i = 0; i < 30; i++) world.update(m, 1, 1, 1 / 60, 1 / 60)
  const P = piecesOf(world.cast[side]); let eye = [1.1, 1.3, 2.6], at = [0, .95, 0], fov = 36, now = null
  const draw = () => { const c = world.director.cam; c.position.set(...eye); c.up.set(0, 1, 0); c.lookAt(...at); c.fov = fov; c.updateProjectionMatrix(); c.updateMatrixWorld(true); world.post.lens.open = 0; world.post.motion?.cut(); world.render(); return 1 }
  Object.assign(window, { P, world, all, look: (e, a, f = 36) => { eye = e; at = a; fov = f; return draw() }, show: (n) => { for (const h of world.cast) h.body.group.visible = !n; for (const [k, o] of Object.entries(all)) o.group.visible = k === n; now = all[n]; return draw() },
    run: (s, f) => { for (let i = 0; i < Math.round(s * 60); i++) { now?.update?.(1 / 60, 1 / 60); P.step(1 / 60); f?.(i / 60) } return draw() }, lines: (k, g) => { for (const n of P.names) P.cut(n, k, g); return draw() }, split: () => { P.split((n, c) => [(Math.abs(c[0]) + .2) * (n.length % 2 ? .4 : -.3), .3, c[2] * 1.2], .8); return draw() }, steel: (h = 0) => { P.show(true); P.look({ steel: 1, heat: h }); return draw() }, off: () => { P.off(); return draw() } })
  return draw()
})()
