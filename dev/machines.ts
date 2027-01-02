import { canvasOf } from './page.ts'
import type { Vec3 } from '../src/math.ts'
import { createEvents } from '../src/events.ts'
import { createWorld } from '../src/view/world.ts'
import { Match } from '../src/sim/match.ts'
import { piecesOf } from '../src/cinema/pieces.ts'
import { Hammer, Pedal, Porthole, Crane } from '../src/cinema/machines.ts'

const ask = new URLSearchParams(location.search),
  who = ask.get('who') || 'mako',
  side = +(ask.get('side') || 0)
const ready = (async () => {
  const world = await createWorld({
      canvas: canvasOf(),
      quality: 'high',
      pair: who === 'mako' ? ['mako', 'sable'] : ['sable', 'mako'],
    }),
    m = new Match(world.cast[0].who, world.cast[1].who, createEvents()),
    all = { hammer: new Hammer(), pedal: new Pedal(), window: new Porthole(), crane: new Crane() }
  m.start(1)
  m.fight()
  m.f[side].x = m.f[side].prevX = 0
  m.f[1 - side].x = m.f[1 - side].prevX = side ? -3.4 : 3.4
  world.reset(m)
  world.size(innerWidth, innerHeight, 1)
  for (const o of Object.values(all)) world.scene.add(o.group)
  for (let i = 0; i < 30; i++) world.update(m, 1, 1, 1 / 60, 1 / 60)
  const P = world.cast[side].mocap || world.cast[side].tape ? null : piecesOf(world.cast[side])
  const pieces = () => {
    if (!P) throw new Error('Body pieces require the free cast')
    return P
  }
  let eye: Vec3 = [1.1, 1.3, 2.6],
    at: Vec3 = [0, 0.95, 0],
    fov = 36,
    now: (typeof all)[keyof typeof all] | undefined
  const draw = () => {
    const c = world.director.cam
    c.position.set(...eye)
    c.up.set(0, 1, 0)
    c.lookAt(...at)
    c.fov = fov
    c.updateProjectionMatrix()
    c.updateMatrixWorld(true)
    world.post.lens.open = 0
    world.post.motion?.cut()
    world.render()
    return 1
  }
  Object.assign(window, {
    P,
    world,
    all,
    look: (e: Vec3, a: Vec3, f = 36) => {
      eye = e
      at = a
      fov = f
      return draw()
    },
    show: (n?: keyof typeof all) => {
      for (const h of world.cast) h.body.group.visible = !n
      for (const [k, o] of Object.entries(all)) o.group.visible = k === n
      now = n ? all[n] : undefined
      return draw()
    },
    run: (s: number, f?: (t: number) => void) => {
      for (let i = 0; i < Math.round(s * 60); i++) {
        if (now && 'update' in now) now.update(1 / 60, 1 / 60)
        P?.step(1 / 60)
        f?.(i / 60)
      }
      return draw()
    },
    lines: (k?: number, g?: number) => {
      const p = pieces()
      for (const n of p.names) p.cut(n, k, g)
      return draw()
    },
    split: () => {
      pieces().split((n, c) => [(Math.abs(c[0]) + 0.2) * (n.length % 2 ? 0.4 : -0.3), 0.3, c[2] * 1.2], 0.8)
      return draw()
    },
    steel: (h = 0) => {
      const p = pieces()
      p.show(true)
      p.look({ steel: 1, heat: h })
      return draw()
    },
    off: () => {
      pieces().off()
      return draw()
    },
  })
  return draw()
})()
Object.assign(window, { ready })
