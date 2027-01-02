import type { Again } from '../cinema/again.ts'
import type { CameraShot } from '../cinema/shots.ts'
import type { Stage } from '../stage/index.ts'
import type { Fx } from '../fx/index.ts'
import type { Walker } from '../game/roam.ts'
import type { CameraTarget } from './camera.ts'
import type { RenderOptions } from './post.ts'
import type { Guests } from './guests.ts'
import { pictures } from './resources.ts'
import { createDressing, type Black } from './dress.ts'
import { isMageFrame } from './replay.ts'
import { isRecord } from '../data.ts'
import type { SceneOverrides } from '../cinema/overrides.ts'
import type { Guest } from '../game/floor.ts'
import type { CastMember, MageMember, RecordedMember } from '../fighter/cast.ts'
import type { Fighter } from '../sim/fighter.ts'
import type { WebGLRenderTarget } from 'three'
import type { Match } from '../sim/match.ts'
import type { Events, EventMap } from '../events.ts'
import * as THREE from 'three'
import { createStage } from '../stage/index.ts'
import { mountChoice } from '../stage/choice.ts'
import { createFx } from '../fx/index.ts'
import { Seeing } from './seer.ts'
import { Post } from './post.ts'
import { Director } from './camera.ts'
import { kitOf, releaseKit } from '../fighter/shared/kit.ts'
import { Lamps } from '../fighter/shared/lamps.ts'
import { availableFighters, createFighterOf, fetchFighter } from '../fighter/cast.ts'
import { breath, hurry, next, sent, through } from '../fighter/actor/steps.ts'
import { cheers } from '../anim/mocap/choose.ts'
import { bulk, pairLoader, needsStage } from '../fighter/roster.ts'
import { touch } from '../anim/contact.ts'
import { Apart, LANE, reached } from '../anim/mocap/apart.ts'
import { Aim, blows, limbs } from '../anim/mocap/aim.ts'
import { ARMS, caught, lastBlow, slipped } from '../anim/mocap/carry.ts'
import { EDGE, BARS } from '../sim/limits.ts'
import { away } from '../sim/fighter.ts'
import { Feel } from './feel.ts'
import { Skills, pick } from './skills.ts'
import { Moods } from './moods.ts'
import { Ahead } from './ahead.ts'
import { sparing } from './sparing.ts'
import { early, frontsFirst } from './fronts.ts'
import { lerp } from '../math.ts'
import { eye, pitch } from './gaze.ts'
import { forget } from './unseen.ts'
import { createGuests } from './guests.ts'
import { createEye, settle, walk } from './roam.ts'
import { standOn } from '../game/roam.ts'

const BUSY = /^(hit|float|down|rise|wall|daze|cinema|held)$/,
  FREE = /^(cinema|held)$/,
  LIES = /^(down|rise)$/

type SolidMember = MageMember | RecordedMember
const bodies = (cast: CastMember[]): SolidMember[] | null =>
  cast.every((h): h is SolidMember => !!h.balls) ? cast : null
const laneOf = (who: string) => (who === 'mako' ? LANE.mako : LANE.sable)
const warn = (e: unknown) => console.warn('fighter preparation', e)

type Loader = ReturnType<typeof pairLoader>
interface WorldOptions {
  canvas: HTMLCanvasElement
  quality?: string
  pair?: string[]
}
interface Capacity {
  keep: number
  most?: number
  ahead?: boolean
  takes?: (id: string) => number
}
export interface World extends Pick<Loader, 'preparePair' | 'soon' | 'thin' | 'hold' | 'waiting'> {
  cancelPair: Loader['cancel']
  guests: Guests
  room: number
  blood: boolean
  laying: number
  awaited: boolean
  others: Guest[] | null
  readonly hasMage: boolean
  readonly recorded: boolean
  readonly taped: boolean
  aim: Aim | null
  skills: Skills
  roster: string[]
  deepen(): void
  harden(): Promise<void>
  kindle(black?: Black): boolean
  open(): boolean
  melt(seconds?: number): void
  arrive(id: string, wanted?: () => boolean, said?: (fraction: number) => void): Promise<Stage | null>
  enter(next: Stage, id: string): void
  sketch(): void
  gl: THREE.WebGLRenderer & { drawn: number }
  scene: THREE.Scene
  stage: Stage
  fx: Fx
  post: Post
  director: Director
  cast: CastMember[]
  apart: Apart
  mocap: boolean
  light: boolean
  ahead: Ahead
  again?: Again
  releaseCast?(): void
  feel?: Feel
  size(w: number, h: number, ratio?: number, k?: number): void
  where(side: number, bone: string): number[] | undefined
  reset(m: Match): void
  listen(events: Events): void
  update(m: Match, a: number, df: number, dt: number, real: number, over?: SceneOverrides): CameraShot
  wander(m: Match, me: Walker & { vx?: number }, a: number, df: number, dt: number, real: number): void
  render: (target?: WebGLRenderTarget | null) => void
  dispose(): void
}

export const waiting = (quality: string, memory = globalThis.navigator?.deviceMemory ?? 8): Capacity =>
  quality === 'low' ? { keep: 1, most: 3, ahead: false } : { keep: memory > 8 ? 10 : memory === 8 ? 7 : 2, takes: bulk }

export const FIRST = ['sable', 'mako']

export async function createWorld({ canvas, quality = 'high', pair = FIRST }: WorldOptions): Promise<World> {
  const gl = Object.assign(
    new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    }),
    {
      drawn: 2,
    },
  )
  gl.debug.checkShaderErrors = !!(import.meta.env?.DEV ?? true)
  gl.toneMapping = THREE.NoToneMapping
  gl.outputColorSpace = THREE.LinearSRGBColorSpace
  gl.shadowMap.enabled = true
  gl.shadowMap.type = THREE.PCFSoftShadowMap
  gl.setPixelRatio(1)
  frontsFirst(gl)
  let back: (() => void) | null = null,
    missed = false,
    returns = 0
  const given = () => {
    returns++
    if (back) back()
    else missed = true
  }
  canvas.addEventListener?.('webglcontextrestored', given)
  for (const id of pair) fetchFighter(id, quality).catch(warn)
  kitOf(gl, quality).catch(() => {})
  const scene = new THREE.Scene(),
    post = new Post(gl, { quality }),
    plain = { ...post.lens, glow: post.u.uGlow.value }
  const begun = pair.map((id) => (needsStage(id) ? null : createFighterOf(id, { renderer: gl, quality })))
  for (const one of begun) one?.catch(() => {})
  let stage = await createStage({ renderer: gl, quality, reflection: post.reflection })
  post.optics.setMirror(stage.ground !== null)
  const fx = createFx({ renderer: gl, quality, paved: stage.paved }),
    director = new Director()
  standOn(stage.place)
  scene.add(stage.group, fx.group)
  post.hall(stage.group)
  if (stage.env) scene.environment = stage.env
  const load = (id: string) => createFighterOf(id, { renderer: gl, quality, stage })
  const cast = await Promise.all(pair.map((id, i) => begun[i] ?? load(id))),
    roster = await availableFighters()
  let mocap = cast.every((h) => h.mocap),
    solid = bodies(cast)
  const apart = new Apart(),
    moods = new Moods(cast)
  function gather(i: number, h: CastMember, f: Fighter, a: number) {
    if (f.state !== 'attack' || !f.def) {
      h.primed = 0
      return
    }
    const t = lerp(f.pf, f.f, a)
    for (const s of f.def.shots) {
      if (t >= s.at) continue
      if (s.look === 'lightning') fx.arc?.(i, h.bone, Math.max(t / s.at, h.primed || 0), f.face, !!s.signature)
      else if (s.look === 'fire') fx.gather?.(i, h.bone, t / s.at, s.r, !!f.def.hot, f.face)
      else if (s.look === 'arrow') {
        const n = f.def.shots.indexOf(s),
          was = n ? f.def.shots[n - 1].at + 3 : 0
        if (t > was) fx.draw?.(i, h.bone, (t - was) / (s.at - was), f.face)
      } else continue
      break
    }
  }
  const add = (h: CastMember) => {
    scene.add(h.body.group)
    early(h.body.group)
    post.motion?.add(h.body.group)
  }
  cast.forEach(add)
  function dressPair() {
    cast.forEach((h, i) => {
      const lane = h.mocap
        ? cast[0].who === cast[1].who && cast[1 - i].mocap
          ? i
            ? 0.04
            : -0.04
          : laneOf(h.who)
        : cast[1 - i].mocap
          ? -laneOf(cast[1 - i].who)
          : i
            ? 0.04
            : -0.04
      if (h.mocap) h.anim.lane = lane
      else if (h.tape) h.body.lane(lane)
      const mirror = i === 1 && cast[0].body.who === h.body.who
      if ('mirror' in h.body) return h.body.mirror(mirror)
      for (const mesh of h.body.meshes) {
        if (!/^(cloth|metal|leather)/.test(mesh.name)) continue
        const u: unknown = mesh.material.userData.u
        if (!isRecord(u) || !isRecord(u.uColour) || !(u.uColour.value instanceof THREE.Color)) continue
        const color = u.uColour.value,
          original: unknown = mesh.userData.originalColor
        if (original instanceof THREE.Color) color.copy(original)
        else mesh.userData.originalColor = color.clone()
        if (mirror && h.id === 'grok') color.setRGB(0.62 * color.r, 0.2 * color.g, 0.16 * color.b)
        else if (mirror) color.setRGB(0.24 * color.r, 1.6 * color.g, 2.4 * color.b)
      }
    })
  }
  dressPair()
  let aim = solid ? new Aim(solid) : null
  let nook: WebGLRenderTarget | null = null
  const tiny = () => (nook ||= new THREE.WebGLRenderTarget(8, 8))
  const dressing = createDressing(() => world, tiny),
    { dress, deepen, harden, kindle, open } = dressing
  const loader = pairLoader(
    cast,
    load,
    (next, retired, made, kept) => {
      world.releaseCast?.()
      seeing.dispose()
      for (const h of retired) {
        post.motion?.drop(h.body.group)
        h.body.dispose()
      }
      for (const h of kept) {
        post.motion?.drop(h.body.group)
        scene.remove(h.body.group)
        h.body.reset?.()
        h.body.craft?.reset()
        h.body.group.visible = true
      }
      made.forEach(add)
      cast.splice(0, 2, ...next)
      world.mocap = mocap = cast.every((h) => h.mocap)
      solid = bodies(cast)
      dressPair()
      world.aim = aim = solid ? new Aim(solid) : null
      post.motion?.cut()
      harden().catch(warn)
    },
    dress,
    undefined,
    {
      ...waiting(quality),
      fetch: (id) => {
        fetchFighter(id, quality).catch(warn)
      },
      hurry: (on: boolean) => {
        hurry(on)
        world.awaited = on
      },
      lost: () => gl.getContext().isContextLost(),
    },
  )
  let time = 0,
    last = 1 / 60,
    feel: Feel | null = null,
    spares = false
  const skills = new Skills({ scene, fx, cast, quality }),
    seeing = new Seeing({ scene, fx, cast, quality })
  let veil: HTMLCanvasElement | null = null,
    fade: Animation | null = null
  function melt(seconds = 0.3) {
    const c = gl.domElement
    if (!c.parentNode || !c.animate || !(c.width > 0 && c.height > 0)) return
    world.render()
    if (!veil) {
      veil = document.createElement('canvas')
      veil.setAttribute('aria-hidden', 'true')
      veil.style.cssText = 'position:absolute;pointer-events:none'
    }
    const g = veil.getContext('2d'),
      left = fade && veil.width === c.width && veil.height === c.height ? +getComputedStyle(veil).opacity : 0
    if (!g) return
    if (veil.width !== c.width || veil.height !== c.height) {
      veil.width = c.width
      veil.height = c.height
    }
    g.globalAlpha = 1 - left
    g.drawImage(c, 0, 0)
    g.globalAlpha = 1
    const s = veil.style
    s.left = c.offsetLeft + 'px'
    s.top = c.offsetTop + 'px'
    s.width = c.clientWidth + 'px'
    s.height = c.clientHeight + 'px'
    if (!fade) c.after(veil)
    fade?.cancel()
    const mine = (fade = veil.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: seconds * 1000,
      easing: 'cubic-bezier(.35,0,.25,1)',
      fill: 'forwards',
    }))
    mine.onfinish = () => {
      if (fade === mine && veil) {
        fade = null
        veil.remove()
        veil.width = veil.height = 1
      }
    }
  }

  function within<T>(next: Stage, look: (options: RenderOptions) => T): T {
    const env = scene.environment,
      target = gl.getRenderTarget()
    scene.remove(stage.group)
    scene.add(next.group)
    scene.environment = next.env || null
    try {
      return fx.within(next.paved, () => look({ ground: next.ground, warp: fx.warp, real: 0, target: tiny() }))
    } finally {
      scene.remove(next.group)
      scene.add(stage.group)
      scene.environment = env
      gl.setRenderTarget(target)
      Lamps.of(gl, quality).age = 999
    }
  }
  const drop = (gone: Stage) => {
    gone.dispose()
    forget(gl)
  }
  async function arrive(id: string, wanted = () => true, said: (fraction: number) => void = () => {}) {
    const born = returns,
      { ahead } = world,
      whole = () => returns === born && !gl.getContext().isContextLost()
    let made: Stage | null = null,
      back: (() => void) | null = null
    if (quality === 'low') {
      loader.thin(0)
      guests.drop()
    }
    try {
      const arriving = (made = await createStage({ renderer: gl, quality, reflection: post.reflection, id }))
      said(0.5)
      const textures = pictures([made.group], 'arena')
      let n = 0
      for (const t of textures) {
        await breath()
        if (!wanted() || !whole()) break
        const image: unknown = t.image
        if (image instanceof HTMLImageElement) await image.decode?.().catch(() => {})
        await through(sent(gl, t))
        said(0.5 + (0.2 * ++n) / textures.size)
      }
      if (wanted() && whole()) {
        const before = new Set(gl.info.programs)
        back = ahead.everywhere(made.group)
        await ahead.dry(() => within(arriving, (o) => post.render(scene, director.cam, o)))
        await ahead.ready(
          (k: number) => said(0.7 + 0.15 * k),
          (gl.info.programs ?? []).filter((p) => !before.has(p)),
        )
        ahead.met(scene)
        const all = Math.max(1, (gl.info.programs ?? []).filter((p) => !before.has(p)).length)
        for (
          let n = 0;
          wanted() &&
          whole() &&
          within(arriving, (o) => ahead.some(() => post.render(scene, director.cam, o), 1)) &&
          n < 200;
          n++
        ) {
          said(0.85 + 0.15 * Math.min(1, n / all))
          await next()
        }
      }
      if (!whole()) throw new Error('the card was away')
      if (wanted()) return made
    } catch (e) {
      if (made) drop(made)
      if (!whole())
        throw Object.assign(e instanceof Error ? e : new Error('The graphics context was lost', { cause: e }), {
          again: true,
        })
      throw e
    } finally {
      back?.()
    }
    drop(made)
    return null
  }
  function enter(next: Stage, id: string) {
    const old = stage
    melt(0.9)
    scene.remove(old.group)
    scene.add(next.group)
    world.stage = stage = next
    post.hall(next.group)
    scene.environment = next.env || null
    mountChoice(id)
    standOn(next.place)
    post.lens.focus = plain.focus
    post.lens.open = plain.open
    post.u.uGlow.value = plain.glow
    fx.pave(next.paved)
    fx.clear(true)
    Lamps.of(gl, quality).age = 999
    post.motion?.cut()
    next.reset?.()
    drop(old)
    post.optics.setMirror(next.ground !== null)
  }
  const sketch = () => {
    const old = gl.getRenderTarget()
    try {
      post.render(scene, director.cam, {
        ground: stage.ground,
        warp: fx.warp,
        real: 0,
        target: tiny(),
      })
    } finally {
      gl.setRenderTarget(old)
    }
  }
  const shine = () => ({ field: stage.field, flashes: fx.flashes, steel: stage.steel })

  function stand(cast: SolidMember[], m: Match, spots: CameraTarget[], df: number, scene: boolean) {
    const [p, q] = m.f,
      on = (f: Fighter) => f.state === 'attack'
    if (scene) {
      apart.clear()
      cast.forEach((h, i) => h.body.put(h.place ?? spots[i].x))
      return
    }
    cast.forEach((h, i) => {
      const f = m.f[i],
        o = m.f[1 - i]
      h.balls.past = !h.mocap && h.through(f, o) ? blows(h, f, 0) : null
      h.balls.slipped =
        h.mocap && f.move && caught(f, o)
          ? slipped(limbs(h.anim.clips[f.move], 0))
          : h.mocap && lastBlow(f, o) && (f.state === 'hit' || f.state === 'float')
            ? ARMS
            : null
    })
    const lying = m.f.map((f) => LIES.test(f.state)),
      [a, b] = lying
    if (m.stop > 0) {
      const x = apart.freeze(
        spots.map((s) => s.x),
        cast.map((h) => h.face),
        cast.map((h) => h.balls),
        m.f.map(on),
        lying,
        EDGE + 0.1,
      )
      cast.forEach((h, i) => {
        spots[i].x = x[i]
        h.body.put(x[i])
      })
      return
    }
    apart.land = m.f.map((f) => (f.y > 0 && f.vy < 0 ? Math.max(1, (f.y / -f.vy) * 60) : Infinity))
    if (FREE.test(p.state) || FREE.test(q.state) || (a && b) || away(p) || away(q)) apart.fade(df)
    else
      apart.solve(
        [spots[0].x, spots[1].x],
        cast.map((h) => h.face),
        cast.map((h) => h.balls),
        a ? [0, 1] : b ? [1, 0] : on(p) === on(q) ? [0.5, 0.5] : on(p) ? [0.35, 0.65] : [0.65, 0.35],
        df,
        EDGE + 0.1,
      )
    if (df > 0) aim?.update(m, apart, df)
    cast.forEach((h, i) => {
      spots[i].x += apart.off[i] + apart.reach[i]
    })
    cast.forEach((h, i) => h.body.put(spots[i].x))
  }

  const guests = createGuests({ gl, scene, load, dress, light: shine, most: quality === 'low' ? 1 : 4 }),
    eyes_ = createEye(director.cam)
  let strolls = false
  const home = () => {
    if (!strolls) return
    strolls = false
    cast.forEach((h) => {
      settle(h)
      if (h.id === 'ranger') h.roams = null
    })
    dressPair()
    director.base = null
  }
  const world: World = {
    guests,
    room: 2,
    blood: true,
    laying: 0,
    awaited: false,
    others: null,
    get hasMage() {
      return cast.some((h) => h.id === 'ranger')
    },
    get recorded() {
      return cast.some((h) => h.mocap)
    },
    get taped() {
      return cast.every((h) => h.mocap || h.tape)
    },
    aim,
    skills,
    roster,
    deepen,
    harden,
    kindle,
    open,
    preparePair: loader.preparePair,
    cancelPair: () => loader.cancel(),
    soon: loader.soon,
    thin: loader.thin,
    hold: loader.hold,
    waiting: loader.waiting,
    melt,
    arrive,
    enter,
    sketch,
    gl,
    scene,
    stage,
    fx,
    post,
    director,
    cast,
    apart,
    mocap,
    light: quality === 'low',
    ahead: new Ahead(gl),
    size(w: number, h: number, ratio = 1, k = 1) {
      const c = gl.domElement,
        W = Math.floor(w * ratio),
        H = Math.floor(h * ratio)
      if (gl.getPixelRatio() !== ratio) gl.setPixelRatio(ratio)
      if (c.width !== W || c.height !== H) gl.setSize(w, h, false)
      gl.drawn = Math.max(2, Math.round(H * k))
      post.size(Math.max(2, Math.round(W * k)), gl.drawn, W, H)
      director.cam.aspect = w / h
      director.brow = w > h ? Math.min(0.11, Math.max(0.06, 43 / h)) : 0.06
    },
    where(side, bone) {
      return cast[side].body.where(bone)
    },
    reset(m: Match) {
      dressPair()
      home()
      cast.forEach((h, i) => {
        h.anim.cut()
        h.body.reset()
        h.seen = false
        h.face = m.f[i].face
        h.clock = i * 31
        h.cycle = 0
        h.stateKey = ''
      })
      moods.clear()
      skills.clear()
      seeing.clear()
      apart.clear()
      aim?.clear()
      fx.clear()
      stage.reset()
      director.reset(m.f[0], m.f[1])
      feel?.clear()
      post.motion?.cut()
    },
    listen(events: Events) {
      const place = (e: EventMap['hit' | 'block' | 'parry']) => {
        if (
          !solid ||
          !aim ||
          e.move === 'shot' ||
          ('scene' in e && e.scene) ||
          ('placed' in e && e.placed) ||
          e.by === undefined
        )
          return
        const h = solid[e.by],
          other = solid[e.side],
          p =
            aim.at[e.by] ||
            (h.mocap &&
              h.clip &&
              h.anim.clips[h.clip]?.shock &&
              other.x !== undefined &&
              reached(other.balls.put(other.x, other.face), h.face))
        if (p) Object.assign(e, { x: p[0], y: p[1], z: p[2] + 0.05 })
      }
      events.on('hit', place)
      events.on('block', place)
      events.on('parry', place)
      events.on('entrance', (e) => {
        const h = cast[e.side]
        h.enter = 0
        h.anim.cut()
        if (!h.mocap) h.body.reset()
      })
      feel = world.feel = new Feel(world)
      feel.listen(events)
      moods.listen(events)
      skills.listen(events)
      seeing.listen(events)
    },
    update(m: Match, a: number, df: number, dt: number, real: number, over: SceneOverrides = []) {
      time += real
      last = real
      const still = m.stop > 0 ? 1 : a,
        eyes = cast.map(eye)
      const spots = cast.map((h, i) => {
        const o = over[i]
        if (o) h.walkX = null
        if (o?.tape) {
          h.won = 0
          h.before ??= h.face
          h.face = o.face
          h.place = o.x
          if (h.tape) {
            const [from, to, blend] = o.tape
            if (!isMageFrame(from) || !isMageFrame(to)) throw new Error('Replay pose is missing ranger joints')
            h.tape.show([from, to, blend], o.face)
          } else if (h.mocap) h.anim.show(o.tape)
          return { x: o.x, y: 0, vx: 0, vy: 0, face: o.face }
        }
        if (h.before) {
          h.face = h.before
          h.before = null
        }
        const f = m.f[i],
          way = o?.face ?? f.face,
          mode = o?.key || 'fight',
          calm = h.mocap && h.anim.tread && /flash/.test(mode + h.mode),
          was =
            h.seen && mode !== h.mode && mocap && h.mocap && !calm
              ? h.body.group.position.x + h.face * h.anim.hip[0]
              : null
        if (way !== h.face) {
          if (h.face) h.anim.flip()
          h.face = way
        }
        h.mode = mode
        const x = lerp(f.prevX, f.x, still),
          y = lerp(f.prevY, f.y, still)
        h.won =
          cheers(m, i, world.again, !world.hasMage) && (h.won || f.state === 'idle')
            ? (f.state === 'walk' ? 999 : h.won || 0) + df * (m.match ? 0.8 : 1)
            : 0
        h.champion = !!m.match
        if (h.enter !== undefined) h.enter = m.phase === 'off' ? h.enter + df : undefined
        const p = {
          x,
          y,
          ...(o || skills.pose(i, f, () => pick(h, f, still, df, m.f[1 - i], m.stop > 0 ? real : 0))),
        }
        if (solid && !over[i]) p.y = apart.high(i, p.y)
        const look = !over[i] && !BUSY.test(f.state) ? pitch(eyes[i], eyes[1 - i]) : 0
        if (was !== null && h.mocap) h.anim.hip[0] = (was - p.x) * way
        h.clip = p.name
        h.place = p.x
        h.anim.play({ look, ...p, df: p.reactionStep ?? df, dt, x: p.x * h.face })
        h.seen = true
        if (h.tape && !(over.fix && over[i])) h.body.shape(f, h.face, still, dt, df, m.stop > 0 ? real : 0, !!over[i])
        return { x: p.x, y: p.y, vx: f.vx, vy: f.vy, face: f.face }
      })
      over.fix?.(cast, spots)
      if (over.fix)
        cast.forEach((h, i) => {
          if (h.tape && over[i]) h.body.shape(m.f[i], h.face, still, dt, df, 0, true)
        })
      if (solid) stand(solid, m, spots, df, !!(over[0] && over[1]))
      else
        cast.forEach((h, i) => {
          const other = cast[1 - i]
          if (h.mocap) h.body.put(spots[i].x)
          else if (!other.mocap && m.f[i].state === 'attack' && !over[i])
            touch(h, other, h.clip ? h.anim.clips[h.clip]?.strikes || [] : [])
        })
      moods.update(m, over, real)
      cast.forEach((h, i) => {
        h.x = spots[i].x
        if (h.mocap && over.fix && h.anim.tread?.anchored && h.place !== undefined) h.body.put(h.place)
        if (h.mocap) h.anim.tread?.follow(h.anim, h.body.group.position.x, h.face, df, over[i] ? null : m.f[i].state)
        if (h.mocap) return h.body.setPose(h.anim.rig, h.face, dt)
        if (!h.tape) return h.body.setPose(h.anim.rig, h.face, dt)
        const f = m.f[i]
        if (solid && !over[i]) h.body.land(f, df)
        h.body.setPose(dt, real)
      })
      const targets = cast.map(eye)
      cast.forEach((h, i) => {
        if ('watch' in h.body) h.body.watch(targets[1 - i])
        h.body.update(dt, real)
        if (h.mocap && !seeing.owns(i)) h.body.charge(m.f[i].meter / BARS, real)
        fx.follow?.(i, h.bone, dt, over[i] ? over.by === i : m.f[i].state === 'attack')
        if (!over[i]) gather(i, h, m.f[i], still)
        else if (h.primed && over[i]?.name === 'flash') fx.arc?.(i, h.bone, h.primed, h.face, true)
      })
      fx.bolts?.(m.shots, still)
      skills.update(m, still, dt, real, over)
      seeing.update(m, still, dt, real, over)
      if (!over[0]) world.again?.record(df, m.stop > 0 ? real : 0)
      const view = director.update(real, ...skills.eyes(m, still, spots))
      post.behind.x = Math.hypot(
        director.cam.position.x - (spots[0].x + spots[1].x) / 2,
        director.cam.position.y - 1,
        director.cam.position.z,
      )
      stage.update(dt, real, { camera: director.cam, fighters: spots, flashes: fx.flashes })
      fx.update(dt, director.cam, real)
      for (const h of cast) h.body.light?.(shine())
      post.u.uTime.value = time
      feel?.update(real, director.cam)
      return view
    },
    wander(m, me, a, df, dt: number, real: number) {
      time += real
      last = real
      const [h, other] = cast,
        f = m.f[0]
      if (!strolls) {
        strolls = true
        seeing.clear()
        h.roams = null
        eyes_.cut(me)
        director.base = eyes_.look
      }
      eyes_.follow(me)
      other.body.group.visible = false
      walk(h, me, f, { a: m.stop > 0 ? 1 : a, df, dt, real, foe: m.f[1] })
      if ('watch' in h.body) h.body.watch(null)
      h.body.update(dt, real)
      if (h.mocap) h.body.charge(0, real)
      fx.follow?.(0, h.bone, dt, f.state === 'attack')
      if (world.others) guests.update(world.others, dt, real)
      director.update(real, m.f[0], m.f[1])
      const { position: p } = director.cam
      post.behind.x = Math.hypot(p.x - me.x, p.y - me.y - 1, p.z - me.z)
      stage.update(dt, real, {
        camera: director.cam,
        fighters: [{ x: me.x, y: me.y < -0.02 ? 9 : 0, z: me.z, vx: (me.vx ?? 0) / 60, face: 1 }],
        flashes: fx.flashes,
        stroll: me,
      })
      fx.update(dt, director.cam, real)
      h.body.light?.(shine())
      post.u.uTime.value = time
      feel?.update(real, director.cam)
    },
    render(target = null) {
      if (gl.getContext().isContextLost() || (!target && globalThis.document?.hidden)) return
      const draw = (real: number, steady = false) =>
        post.render(scene, director.cam, { ground: stage.ground, warp: fx.warp, real, target, steady })
      dressing.beforeRender(draw)
      draw(last, !target)
      spares ||= sparing(gl, quality === 'low')
    },
    dispose() {
      dressing.dispose()
      canvas.removeEventListener?.('webglcontextrestored', given)
      nook?.dispose()
      veil?.remove()
      loader.thin()
      guests.drop()
      world.releaseCast?.()
      skills.dispose()
      seeing.dispose()
      for (const h of cast) h.body.dispose()
      fx.dispose()
      stage.dispose()
      post.dispose()
      releaseKit(gl)
      gl.dispose()
    },
  }
  back = () => {
    world.ahead.turns?.forget()
    kitOf(gl, quality)
      .then((kit) => {
        kit.studio = null
      })
      .catch(() => {})
    guests.drop()
    for (const h of cast) {
      post.motion?.drop(h.body.group)
      scene.remove(h.body.group)
    }
    loader.forget((apply) => {
      melt(0.35)
      if (apply()) cast.forEach((h, i) => Object.assign(h, { seen: false, clock: i * 31, cycle: 0, stateKey: '' }))
    })
  }
  if (missed) back()
  return world
}
