import { createEvents } from '../src/events.ts'
import { createWorld } from '../src/view/world.ts'
import { createGame } from '../src/game/game.ts'
import { loadActor, MocapBody } from '../src/fighter/mixamo.ts'
import { dressActor } from '../src/fighter/outfit.ts'
import { Player } from '../src/anim/mocap/player.ts'
import { SCORE } from '../src/anim/mocap/score.ts'
import { unpack } from '../src/anim/mocap/pack.ts'
import { add, sub, rot, qx, qz, qmul, Q0, type Quat, type Vec3 } from '../src/math.ts'
import { canvasOf, controls, hiddenUI, recorded, silent } from './page.ts'
import { inspect, initial, type View } from './inspection.ts'

interface Shot extends View {
  pose?: string
  mood?: string
  steps?: number
  head?: boolean
  charge?: number
  surge?: number
  mark?: number
}
const STAND: Record<string, Quat> = {
  LeftArm: qx(-1.2),
  RightArm: qx(1.2),
  LeftForeArm: qz(0.25),
  RightForeArm: qz(0.25),
}

window.ready = (async () => {
  const ask = new URLSearchParams(location.search),
    ids = [ask.get('donor') || 'flint', 'sable'],
    events = createEvents()
  const world = await createWorld({ canvas: canvasOf(), quality: ask.get('quality') || 'high', pair: ids }),
    game = createGame({ world, ui: hiddenUI(), audio: silent, events, input: controls() })
  world.listen(events)
  world.size(innerWidth, innerHeight, 1)
  game.begin({ who: ids, hands: [0, 1].map(() => ({ read: () => 0 })) })
  const m = game.match
  m.start(1)
  m.fight()
  const h = recorded(world.cast[0]),
    old = h.body,
    parent = old.group.parent
  if (!parent) throw new Error('Fighter missing from the scene')
  const actor = await loadActor(`/local/${ask.get('file') || 'grok-body'}.glb`, { tall: 1.83524, takes: () => ({}) })
  let own: Player | null = null,
    note: string
  try {
    const takes = unpack(await (await fetch('/local/grok-takes.bin')).arrayBuffer(), actor.bones),
      names = Object.keys(takes),
      idle = names.find((k) => k.includes('idle')) || names[0]
    own = new Player(actor.bones, takes, SCORE.grok || { idle: { take: idle, loop: true } })
    note = 'own ' + names.length
  } catch (e) {
    note = 'borrowed: ' + String(e)
  }
  const src = own || h.anim,
    B = actor.bones,
    P: Vec3[] = B.map((b) => [...b.p]),
    D: Quat[] = B.map(() => Q0)
  const swap = (f: () => void) => {
    const keep = { P: src.P, D: src.D }
    src.P = P
    src.D = D
    f()
    src.P = keep.P
    src.D = keep.D
  }
  const outfit = await dressActor({ who: 'grok', renderer: world.gl, quality: old.quality }),
    real = { P: src.P, D: src.D }
  src.P = P
  src.D = D
  const body = await MocapBody.make('grok', actor, src, outfit)
  src.P = real.P
  src.D = real.D
  parent.add(body.group)
  world.post.motion?.drop(old.group)
  old.dispose()
  h.body = body
  h.bone = (name) => body.where(name)
  world.post.motion?.add(body.group)

  let mode = 'idle',
    time = 40,
    mood = '',
    charge = 0,
    surge = 0,
    mark = 0
  const still = () => mode === 'rest' || mode === 'stand'
  const solve = () => {
    if (own && !still()) own.play({ name: mode, t: time, key: mode + time, blend: 0, df: 1, y: 0 })
    const k = B[0].p[1] / src.bones[0].p[1]
    B.forEach((b, i) => {
      const up = b.up < 0 ? Q0 : D[b.up],
        j = src.index.get(b.name)
      if (still()) D[i] = qmul(up, (mode === 'stand' && STAND[b.name]) || Q0)
      else D[i] = j === undefined ? up : src.D[j]
      if (b.up >= 0) P[i] = add(P[b.up], rot(up, sub(b.p, B[b.up].p)))
      else P[i] = still() ? [...b.p] : [src.P[0][0], src.P[0][1] * k, src.P[0][2]]
    })
  }
  const setPose = body.setPose.bind(body),
    update = body.update.bind(body)
  body.setPose = (rig, side, dt) => {
    solve()
    swap(() => setPose(rig, side, dt))
  }
  body.update = (dt, dtReal) => {
    if (mood) body.face(mood, 1)
    body.u.uOwn2.value.y = charge
    body.u.uOwn2.value.z = surge
    body.u.uOwn2.value.w = mark
    swap(() => update(dt, dtReal))
  }
  let seen = initial()
  world.director.film(() => seen, 0)
  const place = (n: number) => {
    const over = [0, 6].map((x, i) => ({
      name: still() ? 'idle' : mode,
      t: time,
      key: 'g' + i + mode + time,
      blend: 0,
      y: 0,
      x,
    }))
    m.f.forEach((f, i) => {
      f.x = f.prevX = over[i].x
      f.face = i ? -1 : 1
      f.y = f.prevY = 0
    })
    for (let k = 0; k < n; k++) world.update(m, 1, 1, 1 / 60, 1 / 60, over)
  }
  const shot = (view = 'body', o: Shot = {}) => {
    mode = o.pose || 'idle'
    time = o.t ?? 40
    mood = o.mood || ''
    charge = o.charge ?? 0
    surge = o.surge ?? 0
    mark = o.mark ?? 0
    place(o.steps ?? (mood ? 30 : 6))
    let r = inspect(h, view, o)
    if (o.head) {
      const i = actor.index.get('Head') ?? 0,
        f = rot(D[i], [1, 0, 0])
      r = inspect(h, view, {
        ...o,
        yaw: (Math.atan2(f[0], f[2]) * 180) / Math.PI + (o.yaw ?? 0),
        at: rot(D[i], o.at || [0.04, 0.08, 0]),
      })
    }
    seen = r.shot
    place(2)
    world.post.motion?.cut()
    world.render()
    world.render()
    return r.point
  }
  place(6)
  body.reset()
  shot('body', { yaw: 60 })
  const facts = {
    note,
    joints: actor.bones.length,
    size: actor.size,
    parts: body.parts.map((p) => `${p.kind}:${(p.geometry.index?.count ?? 0) / 3}`).join(' '),
    eyes: body.eyes.map((e) => [...e.mid, e.r].map((v) => +v.toFixed(4))),
    lids: body.lids.map((l) => (l ? `${l.from.toFixed(2)}..${l.to.toFixed(2)}` : 'none')),
  }
  Object.assign(window, { world, body, shot, facts })
  return true
})()
