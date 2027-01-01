import { createEvents } from '../src/events.ts'
import { createWorld } from '../src/view/world.ts'
import { createGame } from '../src/game/game.ts'

import { canvasOf, context, controls, hiddenUI, recorded, silent } from './page.ts'
import { inspect, initial, type View } from './inspection.ts'
import type { SceneClip } from '../src/cinema/overrides.ts'

const ask = new URLSearchParams(location.search),
  canvas = canvasOf(),
  paper = canvasOf('sheet'),
  pen = context(paper),
  events = createEvents()

const world = await createWorld({ canvas, quality: ask.get('quality') || 'high' }),
  game = createGame({ world, ui: hiddenUI(), audio: silent, events, input: controls() })
world.listen(events)
game.begin({ who: world.cast.map((c) => c.who), hands: [0, 1].map(() => ({ read: () => 0 })) })
const m = game.match
m.start(1)
m.fight()
interface Placement {
  x?: number[]
  poses?: Partial<SceneClip>[]
  steps?: number
  turn?: boolean
}
interface Shot extends View, Omit<Placement, 'poses'> {
  alone?: boolean
}
let seen = initial()
world.director.film(() => seen, 0)
function place({ x = [-0.65, 0.65], poses = [], steps = 6, turn = false }: Placement) {
  const over = [0, 1].map((i) => ({
    name: 'idle',
    t: 40 + i * 50,
    key: 'looks' + i,
    blend: 0,
    y: 0,
    ...poses[i],
    x: x[i],
  }))
  m.f.forEach((f, i) => {
    f.x = f.prevX = x[i]
    f.face = (i ? -1 : 1) * (turn ? -1 : 1)
    f.y = f.prevY = 0
  })
  for (let k = 0; k < steps; k++) world.update(m, 1, 1, 1 / 60, 1 / 60, over)
}
const shot = (who: number, view = 'body', options: Shot = {}) => {
  const { clip, t, pic, alone = true, x, steps = 6, turn = false } = options
  const h = world.cast[who],
    poses: Partial<SceneClip>[] = []
  if (clip) poses[who] = { name: clip, t: t ?? 0, ...(pic === undefined ? {} : { pic }) }
  const spot = x || (alone ? (who ? [-6, 0] : [0, 6]) : [-0.65, 0.65]).map((v) => (turn ? -v : v))
  place({ x: spot, poses, steps, turn })
  const result = inspect(h, view, options, (spot[0] + spot[1]) / 2)
  seen = result.shot
  place({ x: spot, poses, steps: 2, turn })
  world.post.motion?.cut()
  world.render()
  world.render()
  return result.point
}
const sheet = (list: Parameters<typeof shot>[], { cols = 4, crop = 1 } = {}) => {
  const W = innerWidth,
    H = innerHeight,
    rows = Math.ceil(list.length / cols),
    w = W / cols,
    h = H / rows
  paper.width = W
  paper.height = H
  paper.style.display = 'block'
  document.querySelectorAll('b').forEach((b) => b.remove())
  list.forEach((s, i) => {
    shot(...s)
    const r = w / h,
      sw = Math.min(W, H * r) * crop,
      sh = sw / r
    pen.drawImage(canvas, (W - sw) / 2, (H - sh) / 2, sw, sh, (i % cols) * w, Math.floor(i / cols) * h, w - 1, h - 1)
    const b = document.createElement('b')
    b.textContent = `${world.cast[s[0]].who} ${s[1]} ${s[2]?.yaw ?? 0} ${s[2]?.clip || ''}`
    b.style.left = (i % cols) * w + 3 + 'px'
    b.style.top = Math.floor(i / cols) * h + 2 + 'px'
    document.body.append(b)
  })
  return list.length
}
const plain = () => {
  paper.style.display = 'none'
  document.querySelectorAll('b').forEach((b) => b.remove())
}
const cost = async (n = 12, rounds = 14) => {
  const gl = world.gl.getContext(),
    px = new Uint8Array(4),
    show = (on: boolean) => {
      for (const h of world.cast) h.body.group.visible = on
    },
    run = () => {
      gl.finish()
      const t = performance.now()
      for (let i = 0; i < n; i++) world.render()
      world.gl.setRenderTarget(null)
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
      return (performance.now() - t) / n
    },
    best = [99, 99]
  const visible = world.cast.map((h) => h.body.group.visible)
  try {
    for (let r = 0; r < rounds; r++)
      for (const k of [0, 1]) {
        show(!k)
        world.render()
        best[k] = Math.min(best[k], run())
        await new Promise((f) => setTimeout(f, 30))
      }
  } finally {
    world.cast.forEach((h, i) => {
      h.body.group.visible = visible[i]
    })
  }
  return { all: +best[0].toFixed(2), withoutFighters: +best[1].toFixed(2), fighters: +(best[0] - best[1]).toFixed(2) }
}
const swap = async (who: number, url: string) => {
  const h = recorded(world.cast[who]),
    old = h.body,
    parent = old.group.parent
  if (!parent) throw new Error('Fighter missing from the scene')
  const { loadActor, MocapBody } = await import('../src/fighter/mixamo.ts'),
    { dressActor } = await import('../src/fighter/outfit.ts'),
    start = performance.now()
  const actor = await loadActor('/' + url, { tall: old.actor.tall, takes: () => h.anim.takes }),
    read = performance.now(),
    body = await MocapBody.make(
      h.who,
      actor,
      h.anim,
      await dressActor({ who: h.who, renderer: world.gl, quality: old.quality }),
    )
  parent.add(body.group)
  world.post.motion?.drop(old.group)
  old.dispose()
  h.body = body
  h.bone = (name) => body.where(name)
  world.post.motion?.add(body.group)
  return { read: Math.round(read - start), made: Math.round(performance.now() - read), joints: actor.bones.length }
}
world.size(innerWidth, innerHeight, 1)
shot(0, 'fight', { alone: false })
Object.assign(window, { world, game, m, THREE: await import('three'), shot, sheet, plain, cost, swap, ready: true })
