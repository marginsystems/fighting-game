import type { FighterBody } from '../fighter/cast.ts'
import type { Xray } from '../fighter/shared/xray.ts'
import type { World } from './world.ts'
import { breath, next, sent, through } from '../fighter/actor/steps.ts'
import * as THREE from 'three'
import { leaves } from './skills.ts'
import { pictures } from './resources.ts'

type Rest = () => Promise<void>
export type Black = (draw: () => void) => boolean
type Wearing = FighterBody & { craft: NonNullable<FighterBody['craft']> }
interface DressingWorld extends Pick<World, 'cast' | 'scene' | 'room' | 'laying' | 'awaited'> {
  gl: THREE.WebGLRenderer
  ahead: Pick<World['ahead'], 'dry' | 'ready' | 'rush' | 'met' | 'some' | 'behind' | 'only'> &
    Partial<Pick<World['ahead'], 'debts' | 'pay'>>
  director: Pick<World['director'], 'cam'>
  stage: Pick<World['stage'], 'ground'>
  fx: Pick<World['fx'], 'warp'>
  post: Pick<World['post'], 'motion' | 'render'>
  skills: Pick<World['skills'], 'statue'>
}
interface Inside extends Pick<Xray, 'gone' | 'warm'> {
  preload(...args: Parameters<Xray['preload']>): Promise<unknown>
}
type DressBody = FighterBody | (Pick<FighterBody, 'group' | 'update'> & { inside: Inside })
interface Waiting {
  b: Wearing
  turn?: (draw: (part: THREE.Material) => void) => boolean
  go(ready: boolean): void
  stop(error: unknown): void
}
interface Dressing {
  dress(this: void, bodies: DressBody[], wanted: () => boolean, free?: Rest | null): Promise<void>
  deepen(this: void): void
  harden(this: void): Promise<void>
  kindle(this: void, black?: Black): boolean
  open(this: void): boolean
  beforeRender(draw: (real: number) => void): void
  dispose(): void
}
type Layer = 'inside' | 'fire' | 'wounds'
const DEEP: Layer[] = ['inside', 'fire']
export const STILL = 8
export function apart<T>(parts: Iterable<T>, still = STILL): (draw: (part: T) => void) => boolean {
  const left = [...parts]
  let wait = 0
  return (draw) => {
    if (wait-- > 0) return false
    wait = still - 1
    for (const part of left.splice(0, 1)) draw(part)
    return !left.length
  }
}
function effect(b: DressBody, part: Layer) {
  if (part === 'inside') return 'inside' in b ? b.inside : null
  return 'fire' in b ? b[part] : null
}
const building = (layer: ReturnType<typeof effect>) => !!layer && 'building' in layer && !!layer.building
const warn = (e: unknown) => console.warn('fighter preparation', e)
export function createDressing(current: () => DressingWorld, tiny: () => THREE.WebGLRenderTarget): Dressing {
  function preparing(bodies: DressBody[]) {
    const world = current(),
      { ahead, gl, scene, director, post, fx } = world,
      room = new THREE.WebGLRenderTarget(8, 8),
      late = (on: boolean) => {
        for (const b of bodies)
          for (const part of DEEP) {
            const layer = effect(b, part)
            if (layer) Object.assign(layer, { building: on })
          }
      }
    const unseen = (part: Layer) =>
      ahead.dry(() => {
        const old = gl.getRenderTarget(),
          guests = bodies.filter((b) => b.group.parent !== scene)
        for (const b of guests) {
          scene.add(b.group)
          post.motion?.add(b.group)
        }
        try {
          for (const b of bodies) effect(b, part)?.warm?.(true)
          for (const b of guests) b.update(0, 0)
          post.render(scene, director.cam, { ground: world.stage.ground, warp: fx.warp, real: 0, target: room })
        } finally {
          for (const b of bodies) effect(b, part)?.warm?.(false)
          for (const b of guests) {
            post.motion?.drop(b.group)
            scene.remove(b.group)
          }
          gl.setRenderTarget(old)
        }
      })
    const deep = async (go: () => boolean, rest: Rest) => {
      for (const b of bodies) {
        await rest()
        await ripen(b)
        if ('inside' in b) await b.inside.preload(5, rest)
      }
      for (const part of DEEP) {
        await rest()
        bodies = bodies.filter((b) => !('inside' in b && b.inside.gone))
        if (!go()) return
        late(false)
        try {
          await unseen(part)
        } finally {
          late(true)
        }
      }
    }
    const after = async () => {
      const rest = async () => {
        while ((world.room === 0 || world.awaited) && !over) await new Promise((go) => setTimeout(go, 150))
        if (world.room === 1) await next()
      }
      world.laying = (world.laying || 0) + 1
      try {
        await new Promise((go) => setTimeout(go, 60))
        await deep(() => !over && bodies.length > 0, rest)
        await ahead.ready(null, null, 200)
      } catch (e) {
        console.warn('a finisher without a look inside:', e)
      } finally {
        world.laying--
        late(false)
        room.dispose()
      }
    }
    return { room, late, unseen, after }
  }
  async function dress(bodies: DressBody[], wanted: () => boolean, free: Rest | null = null) {
    const { ahead, gl } = current(),
      { room, late, unseen, after } = preparing(bodies),
      pause = async () => {
        await breath()
        await free?.()
      }
    let later = false
    try {
      await unseen('wounds')
      const first = (gl.info.programs ?? []).slice()
      if (free)
        for (const b of bodies) {
          await pause()
          if ('inside' in b) await b.inside.preload()
        }
      for (const t of pictures(
        bodies.map((b) => b.group),
        'fighter',
      )) {
        await pause()
        if (!wanted()) return
        await through(sent(gl, t))
      }
      if (free)
        for (const part of DEEP) {
          await pause()
          if (!wanted()) return
          await unseen(part)
        }
      late(true)
      await ahead.ready(null, first)
      if (free)
        setTimeout(
          () =>
            void ahead
              .ready(null, null, 200)
              .catch(() => {})
              .finally(() => late(false)),
          400,
        )
      else {
        later = true
        void after().catch(warn)
      }
    } catch (e) {
      late(false)
      console.warn('a newcomer comes unprepared:', e)
    } finally {
      if (!later) room.dispose()
    }
  }
  const wear: Waiting[] = []
  let over = false
  const ripening = new WeakMap<DressBody, Promise<void>>()
  async function ripe(b: DressBody) {
    if (!('ripen' in b)) return
    const world = current()
    let from = 0
    world.laying = (world.laying || 0) + 1
    try {
      for (const _ of b.ripen()) {
        if (performance.now() - from < 3) continue
        while (world.awaited && !over) await new Promise((go) => setTimeout(go, 150))
        await (next() ?? breath())
        if (over || ('inside' in b && b.inside.gone)) return
        from = performance.now()
      }
    } finally {
      world.laying--
    }
  }
  function ripen(b: DressBody) {
    const known = ripening.get(b) ?? ripe(b)
    ripening.set(b, known)
    return known
  }
  const inRing = (b: FighterBody) => !over && current().cast.find((h) => h.body === b),
    double = (b: FighterBody) => current().skills.statue.find((s) => s?.body === b),
    inStone = (b: Wearing) => new Set([...b.craft.of(), ...(double(b)?.shadows() || [])])
  function dressed(b: Wearing, draw: () => void) {
    const { gl } = current(),
      s = double(b),
      seen = s?.group.visible ?? false,
      old = gl.getRenderTarget()
    b.craft.wear(true)
    if (s) {
      s.throws(true)
      s.group.visible = true
    }
    if ('lamps' in b) b.lamps.ready(b)
    try {
      draw()
    } finally {
      b.craft.wear(false)
      if (s) {
        s.throws(s.rich)
        s.group.visible = seen
      }
      if ('lamps' in b) b.lamps.ready(b)
      gl.setRenderTarget(old)
    }
  }
  async function harden() {
    const world = current(),
      { cast, gl, post, scene, director, fx } = world
    for (const h of cast) ripen(h.body).catch(warn)
    if (over || !cast.some((h) => leaves(h.id))) return
    const { ahead } = world,
      todo = cast.map((h) => h.body).filter((b): b is Wearing => !!b.craft && !b.craft.ready && !b.craft.building)
    if (!todo.length) return
    const room = new THREE.WebGLRenderTarget(8, 8),
      before = new Set(gl.info.programs)
    let fine = false
    const gone = new Set<Wearing>()
    for (const b of todo) b.craft.building = true
    try {
      for (const b of todo) {
        let h
        do await breath()
        while ((h = inRing(b)) && (b.craft.on || !b.group.visible || (leaves(h.id) && !double(b))))
        if (h)
          await ahead.dry(() =>
            ahead.rush(() =>
              dressed(b, () =>
                post.render(scene, director.cam, { ground: world.stage.ground, warp: fx.warp, real: 0, target: room }),
              ),
            ),
          )
        else gone.add(b)
      }
      await ahead.ready(
        null,
        (gl.info.programs ?? []).filter((p) => !before.has(p)),
        60,
      )
      for (const b of todo)
        if (!gone.has(b) && inRing(b) && (await new Promise<boolean>((go, stop) => wear.push({ b, go, stop }))))
          b.craft.ready = true
      fine = true
    } catch (e) {
      console.warn('stone stays grey:', e)
    } finally {
      for (const b of todo) b.craft.building = false
      room.dispose()
    }
    if (fine) void harden().catch(warn)
  }
  let lit: FighterBody | null = null,
    known = false
  const inked = new WeakSet<FighterBody>()
  function played(draw: () => void, black?: Black) {
    const { ahead, cast, scene } = current()
    try {
      if (black && cast.some((h) => !inked.has(h.body)) && black(draw)) {
        for (const h of cast) inked.add(h.body)
        return true
      }
      if (!ahead.debts?.length) return false
      if (!known) ahead.met(scene)
      known = true
      return !!ahead.pay?.(draw)
    } catch (e) {
      ahead.debts?.splice(0)
      for (const h of cast) inked.add(h.body)
      console.warn('a scene will stop for a moment:', e)
      return false
    }
  }
  function small() {
    const { gl, post, scene, director, stage, fx } = current(),
      old = gl.getRenderTarget(),
      target = tiny()
    return {
      draw: () => post.render(scene, director.cam, { ground: stage.ground, warp: fx.warp, real: 0, target }),
      back: () => gl.setRenderTarget(old),
    }
  }
  function kindle(black?: Black) {
    if (over || current().cast.some((h) => 'fire' in h.body && h.body.fire.on)) return false
    const { draw, back } = small(),
      first = played(draw, black)
    back()
    return first || open()
  }
  function open() {
    const { cast, scene, ahead } = current()
    const b = cast
      .map((h) => h.body)
      .find((b) => !b.kindled && 'inside' in b && !DEEP.some((k) => building(effect(b, k))))
    if (!b || over) return false
    const { draw, back } = small()
    if (lit !== b) {
      lit = b
      ahead.met(scene)
    }
    let behind = 0
    try {
      for (const part of DEEP) {
        const layer = effect(b, part)
        if (!layer) continue
        layer.warm(true)
        try {
          if (ahead.some(draw, 1)) return true
          behind += ahead.behind
        } finally {
          layer.warm(false)
        }
      }
      b.kindled = !behind
    } catch (e) {
      b.kindled = true
      console.warn('a finisher will stop for a moment:', e)
    } finally {
      back()
    }
    return true
  }
  function beforeRender(draw: (real: number) => void) {
    const one = wear[0]
    if (one && !inRing(one.b)) {
      wear.shift()
      one.go(false)
    } else if (one && !one.b.craft.on && one.b.group.visible) {
      one.turn ??= apart(inStone(one.b))
      try {
        const all = one.turn((m) => dressed(one.b, () => current().ahead.only(new Set([m]), () => draw(0))))
        if (!all) return
        wear.shift()
        one.go(true)
      } catch (e) {
        wear.shift()
        one.stop(e)
      }
    }
  }
  function dispose() {
    over = true
    for (const one of wear.splice(0)) one.go(false)
  }
  function deepen() {
    const { late, after } = preparing(current().cast.map((h) => h.body))
    late(true)
    void after().catch(warn)
  }
  return { dress, deepen, harden, kindle, open, beforeRender, dispose }
}
