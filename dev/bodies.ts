import type { Lids } from '../src/fighter/shared/face.ts'
import { createEvents } from '../src/events.ts'
import { createWorld, type World } from '../src/view/world.ts'
import { createGame, type Game } from '../src/game/game.ts'
import { beginMove } from '../src/sim/attack.ts'
import { IN } from '../src/sim/limits.ts'
import { chance } from '../src/math.ts'

import { canvasOf, controls, hiddenUI, silent, where } from './page.ts'
import { inspect, initial, type View } from './inspection.ts'

const ask = new URLSearchParams(location.search),
  canvas = canvasOf(),
  events = createEvents(),
  held = [0, 0]

let world: World,
  game: Game,
  ids = ask.get('pair')?.split(',') || ['sable', 'mako']

function film(n = 1, seen = 2) {
  const draw = world.render
  try {
    for (let i = 0; i < n; i++) {
      world.render = i < n - seen ? () => {} : draw
      game.tick(1 / 60)
    }
  } finally {
    world.render = draw
  }
  return game.match.f.map((f) => `${f.state} ${f.move || ''} ${Math.round(f.hp)}`)
}
function fresh(gap = 1.3) {
  world.director.stop?.(0)
  game.cinema.stop(0)
  Math.random = chance(5)
  held[0] = held[1] = 0
  game.begin({ who: ids })
  const m = game.match
  m.start(1)
  m.fight()
  m.f.forEach((f, i) => {
    f.x = f.prevX = ((i ? 1 : -1) * gap) / 2
    f.face = i ? -1 : 1
  })
  world.cast.forEach((h, i) => {
    h.face = m.f[i].face
  })
  world.reset(m)
  return m
}
function strike(
  side: number,
  move: string,
  { guard = 0, after = 1, gap }: { guard?: number; after?: number; gap?: number } = {},
) {
  const run = (n?: number) => {
    let hit = false
    const m = fresh(1),
      f = m.f[side],
      o = m.f[1 - side],
      box = f.d.moves[move].hits[0]?.box,
      off = (['hit', 'block'] as const).map((e) =>
        events.on(e, () => {
          hit = true
        }),
      ),
      wide = gap ?? Math.max(0.75, (box?.[2] ?? 1) * 0.82)
    try {
      m.f.forEach((g, i) => {
        g.x = g.prevX = ((i ? 1 : -1) * wide) / 2
      })
      film(24, 0)
      beginMove(m, f, move)
      let k = 0
      for (; n === undefined ? !hit && k < 90 : k < n; k++) {
        if (guard) held[1 - side] = o.face > 0 ? IN.L : IN.R
        film(1, 0)
      }
      return k
    } finally {
      off.forEach((x) => x())
      held[1 - side] = 0
    }
  }
  const lands = run()
  run(lands)
  return film(after + 1)
}
const POSES: Record<string, (s: number, t?: number) => string[] | string | [string, number]> = {
  idle: () => {
    fresh()
    return film(60)
  },
  jab: (s) => strike(s, 'A'),
  kick: (s) => strike(s, 'C'),
  block: (s) => strike(1 - s, 'B', { guard: 1, after: 4 }),
  face: (s) => strike(1 - s, 'A', { after: 5 }),
  crouch: (s) => {
    fresh()
    held[s] = IN.D
    const r = film(40)
    held[s] = 0
    return r
  },
  lying: (s) => {
    for (const move of ['dC', 'dB', 'C', 'fS']) {
      strike(1 - s, move, { after: 1 })
      for (let k = 0; k < 160 && game.match.f[s].state !== 'down'; k++) film(1, 0)
      if (game.match.f[s].state === 'down') break
    }
    return film(8)
  },
  super: (s, t = 84) => {
    const m = fresh(1.2)
    film(10, 0)
    m.f[s].meter = 3
    held[s] = IN.T
    film(1, 0)
    held[s] = 0
    for (let k = 0; k < 200 && !game.cinema.active; k++) film(1, 0)
    for (let k = 0; k < 2000 && (game.cinema.now()?.t ?? Infinity) < t; k++) film(1, 0)
    const now = game.cinema.now()
    film(2)
    return now ? [now.id, +now.t.toFixed(1)] : 'no scene'
  },
}
POSES.taken = (s, t) => POSES.super(1 - s, t)

interface Near extends View {
  face?: [string, number?]
  x?: number
  hurt?: number
  wet?: number
}
function near(side: number, view = 'body', options: Near = {}) {
  const { clip = 'idle', t = 40, pic, face, x = 3, hurt = 0, wet = 0 } = options
  const m = fresh(),
    h = world.cast[side],
    over = [0, 1].map((i) => ({
      name: 'idle',
      t: 40 + i * 50,
      key: 'near' + i,
      blend: 0,
      y: 0,
      x: i === side ? 0 : (i ? 1 : -1) * x,
      ...(i === side ? { name: clip, t, key: 'near' + clip + t, ...(pic === undefined ? {} : { pic }) } : {}),
    }))
  const place = (n: number) => {
    m.f.forEach((f, i) => {
      f.x = f.prevX = over[i].x
    })
    for (let k = 0; k < n; k++) {
      if (face && !h.tape) h.body.face(...face)
      world.update(m, 1, 1, 1 / 60, 1 / 60, over)
    }
  }
  let seen = initial()
  world.director.film(() => seen, 0)
  place(8)
  for (let k = 0; k < hurt; k++) {
    const b = ['head', 'chest', 'head', 'chest', 'chest'][k % 5],
      p = where(h, b)
    h.body.hurt({
      at: [p[0], p[1] + [0.02, 0.1, -0.04, -0.06, 0.02][k % 5], p[2] + [0.05, 0.08, -0.05, -0.1, 0.02][k % 5]],
      dir: -h.face,
      power: 0.95,
      kind: 'heavy',
    })
    place(14)
  }
  if (hurt) place(150)
  if (wet && !h.tape) {
    h.body.soak(wet)
    place(2)
  }
  const { shot, point } = inspect(h, view, options)
  seen = shot
  place(2)
  world.post.motion?.cut()
  world.render()
  world.render()
  return point
}
window.ready = (async () => {
  world = await createWorld({ canvas, quality: ask.get('quality') || 'high', pair: ids })
  game = createGame({
    world,
    ui: hiddenUI(),
    audio: silent,
    events,
    input: controls(held),
  })
  world.size(innerWidth, innerHeight, 1)
  fresh()
  film(2)
  Object.assign(window, {
    world,
    game,
    film,
    near,
    pose: (name: string, side = 0, t?: number) => POSES[name](side, t),
    pair: async (a: string, b: string) => {
      const apply = await world.preparePair([a, b])
      if (!apply?.()) throw new Error('another pair came in between')
      ids = [a, b]
      fresh()
      film(2)
      return ids
    },
    facts: () => ({
      programs: world.gl.info.programs?.length ?? 0,
      own: ids.map(
        (id) =>
          world.gl.info.programs?.filter((p) => p.cacheKey.includes('fighter ') && p.cacheKey.includes(' ' + id))
            .length ?? 0,
      ),
      bodies: world.cast.map((h) =>
        h.tape
          ? {
              id: h.id,
              parts: h.body.meshes.map((p) => p.name).join(' '),
              eyes: [],
              lids: '',
              joints: h.tape.index.size,
            }
          : {
              id: h.id,
              parts: h.body.parts
                .map((p) => `${p.name}:${(p.geometry.index?.count ?? p.geometry.attributes.position.count) / 3}`)
                .join(' '),
              eyes: h.body.eyes.map((e) => [...e.mid, e.r].map((v) => +v.toFixed(4))),
              lids: (h.body.lids ?? [])
                .map((l: Lids | null) => (l ? `${l.from.toFixed(2)}..${l.to.toFixed(2)}` : 'none'))
                .join(),
              joints: h.mocap ? h.body.count : h.body.bones.length,
            },
      ),
    }),
  })
  return true
})()
