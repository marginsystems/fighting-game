import { hullOf } from '../fx/blows.ts'
import type { SceneOverrides } from './overrides.ts'
import type { Events, HitEvent } from '../events.ts'
import type { Vec3 } from '../math.ts'
import type { ScenePlans } from '../sim/types.ts'
import type {
  CinemaWorld,
  SceneList,
  FlashList,
  Scene,
  Cut,
  SceneKit,
  Grade,
  Sequence,
  FilmShot,
  FlashFrame,
} from './scene.ts'
import type { Running, Flash, Fallen } from './runner.ts'
import type { Post } from '../view/post.ts'
import { install, hush, fitsCast } from './runner.ts'
import { allowed, facesMage, standIn } from './against_mage.ts'
import { opener } from './opener.ts'
import { Lesson } from './lesson.ts'
export { quietFx } from './runner.ts'
import type { Match } from '../sim/match.ts'
import { arenaOnly, needsMachine } from '../stage/choice.ts'
import { createAgain } from './again.ts'
import { releasePieces } from './pieces.ts'
import { Pieces as RecordedPieces } from './recorded_pieces.ts'
import * as THREE from 'three'
import * as RECORDED from './recorded.ts'
import { Touch } from './touch.ts'
import { choose } from '../anim/choose.ts'
import { CINEMA, CINEMA_RECORDED } from '../sim/moves.ts'
import { EDGE } from '../sim/limits.ts'
import { clamp, lerp, smooth } from '../math.ts'
import { wide, upright } from './shots.ts'
import { lastlight, flashSable } from './lastlight.ts'
import { steelmill, flashMako } from './steelmill.ts'
import { flashMage } from './dawn.ts'
import { throwSable, throwMako } from './throws.ts'
import { cuts } from './cuts.ts'
import { breaker } from './breaker.ts'
import { furnace } from './furnace.ts'
import { gears } from './gears.ts'
import { enter_sable, enter_mako, win_sable, win_mako } from './entrances.ts'

const SCENES: SceneList = {
    lastlight,
    steelmill,
    throwSable,
    throwMako,
    cuts,
    breaker,
    furnace,
    gears,
    enter_sable,
    enter_mako,
    win_sable,
    win_mako,
  },
  FLASH: FlashList = { sable: flashSable, mako: flashMako }

const read = <T>(keys: Sequence<T>, t: number, mix: (a: T, b: T, k: number) => T): T => {
  let i = 0
  while (i < keys.length - 1 && keys[i + 1][0] <= t) i++
  const a = keys[i],
    b = keys[i + 1]
  return !b || b[2] === 'cut' || t <= a[0] ? a[1] : mix(a[1], b[1], (t - a[0]) / (b[0] - a[0]))
}
const GRADE: [
  keyof Grade,
  keyof Pick<
    Post['u'],
    'uExp' | 'uSat' | 'uCon' | 'uVig' | 'uGlow' | 'uZoom' | 'uFringe' | 'uFlash' | 'uFade' | 'uLines'
  >,
][] = [
  ['exp', 'uExp'],
  ['sat', 'uSat'],
  ['con', 'uCon'],
  ['vig', 'uVig'],
  ['glow', 'uGlow'],
  ['zoom', 'uZoom'],
  ['fringe', 'uFringe'],
  ['flash', 'uFlash'],
  ['fade', 'uFade'],
  ['lines', 'uLines'],
]

interface Options {
  world: CinemaWorld
  events: Events
  list?: SceneList
  flashes?: FlashList
  table?: ScenePlans
}
interface Ink {
  bg: THREE.Scene['background']
  over: THREE.Scene['overrideMaterial']
  stage?: boolean
  fx?: boolean
}
interface Begin {
  own?: boolean
  face?: number
  x?: number
}
type Lens = Pick<FilmShot, 'eye' | 'at' | 'hard' | 'focus' | 'open'>
interface Projection {
  active: string | null
  over: SceneOverrides
  own: boolean
  pace: number
  gore: number
  readonly clock: number
  scenes(): string[]
  has(id: string): boolean
  now(): Running | null
  play(id: string, side: number, m: Match): Promise<void>
  warm(m: Match, draw: (fraction: number) => void | Promise<void>, only?: string[] | null): Promise<void>
  blot(draw: () => void): boolean
  settle(): void
  skip(): void
  stop(blendOut?: number): void
  update(dt: number, real: number, m?: Match | null, a?: number): void
  flashing(real: number, m: Match | null): void
}
function joint(body: Touch['h']['body'], name: string): Vec3 {
  const p = body.where(name)
  if (!p) throw new Error('Missing camera joint ' + name)
  return [p[0], p[1], p[2]]
}

export function createCinema({
  world,
  events,
  list: customList,
  flashes: customFlashes,
  table: customTable,
}: Options): Projection {
  const { cast, director } = world,
    u = world.post?.u,
    black = new THREE.MeshBasicMaterial({ name: 'ink', color: 0x000000, side: THREE.DoubleSide }),
    paper = new THREE.Color(1, 1, 1),
    filmed = () => world.mocap || facesMage(cast),
    real = (h: Touch['h']) => world.mocap || h.mocap === true,
    scenesList = (): SceneList => customList ?? (filmed() ? RECORDED.SCENES : SCENES),
    flashList = (): FlashList => customFlashes ?? (world.mocap ? RECORDED.FLASH : FLASH),
    planTable = (): ScenePlans => customTable ?? (world.mocap ? CINEMA_RECORDED : CINEMA)
  let lie: Fallen | null = null,
    run: Running | null = null,
    flash: Flash | null = null,
    tail = 0,
    rest: Grade | null = null,
    serial = 0,
    last: Grade | null = null,
    inkLeft = 0,
    before: Ink | null = null,
    dark = 0,
    armed = 0,
    match: Match | null = null,
    sharp: Post['lens'] | null = null
  const mood = (name: string, k: number) => world.stage.mood?.(name, k),
    kits: Record<string, SceneKit> = {},
    post = world.post,
    cutBlur = () => post?.motion?.cut?.()

  const keep = () => {
    if (u && !rest) {
      rest = {}
      for (const [c, n] of GRADE) if (u[n]) rest[c] = u[n].value
    }
  }
  const grade = (g: Grade, k: number) => {
    if (!u || !rest) return
    for (const [c, n] of GRADE) {
      const base = rest[c],
        value = g[c]
      if (base !== undefined) u[n].value = value === undefined ? base : lerp(base, value, k)
    }
  }
  const blend = (a: Grade, b: Grade, w: number): Grade => {
    const o: Grade = {}
    for (const [c] of GRADE) {
      if (a[c] === undefined && b[c] === undefined) continue
      const r = rest?.[c] ?? 0
      o[c] = lerp(a[c] ?? r, b[c] ?? r, w)
    }
    return o
  }
  function ink(on: boolean) {
    if (on === !!before || !world.scene) return
    const sc = world.scene
    if (on) {
      before = {
        bg: sc.background,
        over: sc.overrideMaterial,
        stage: world.stage.group?.visible,
        fx: world.fx.group?.visible,
      }
      sc.background = paper
      if (world.fx.group) world.fx.group.visible = false
      sc.overrideMaterial = black
      if (world.stage.group) world.stage.group.visible = false
      if (u?.uInk) u.uInk.value = 1
    } else if (before) {
      sc.background = before.bg
      sc.overrideMaterial = before.over
      if (world.stage.group && before.stage !== undefined) world.stage.group.visible = before.stage
      if (world.fx.group && before.fx !== undefined) world.fx.group.visible = before.fx
      if (u?.uInk) u.uInk.value = 0
      before = null
    }
  }

  function lens(real: number, view: Lens | null) {
    if (!post?.lens) return
    const k = view?.hard ? 1 : 1 - Math.exp(-real * 9)
    if (!view) {
      if (!sharp) return
      post.lens.focus = lerp(post.lens.focus, sharp.focus, k)
      post.lens.open = lerp(post.lens.open, sharp.open, k)
      if (Math.abs(post.lens.open - sharp.open) < 0.02) {
        Object.assign(post.lens, sharp)
        sharp = null
      }
      return
    }
    sharp ||= { focus: post.lens.focus, open: post.lens.open }
    const { eye, at } = view,
      p = view.focus || at,
      d = Math.hypot(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]),
      open = view.open ?? clamp(15 / (d * d + 0.25), 1.6, 13)
    post.lens.focus = lerp(post.lens.focus, d, k)
    post.lens.open = lerp(post.lens.open, open, k)
  }
  function cut(k: Cut, at?: Vec3, angle = 0.1) {
    if (!u?.uCut) return
    u.uCut.value.set(angle, k ? k.slide || 0 : 0, k ? k.gap || 0 : 0, k ? k.light || 0 : 0)
    if (at && u.uAt) u.uAt.value.set(...director.toScreen(...at))
  }

  function available(id: string, m: Match | null) {
    const list = scenesList()
    if (facesMage(cast) ? !allowed(id, m) : world.hasMage || !fitsCast(cast)) return false
    if (!Object.hasOwn(list, id) || typeof list[id] !== 'function') return false
    if (
      (id.endsWith('_grok') || RECORDED.OWNER[id] === 'grok') &&
      !cast.some((h) => h.mocap && 'id' in h && h.id === 'grok')
    )
      return false
    if (!arenaOnly(world.stage?.place || '')) return true
    if (needsMachine(id) || list[id] === win_mako) return false
    return !(world.mocap && id.startsWith('win_') && needsMachine(m?.finisher || ''))
  }
  const has = (id: string) => available(id, match)
  const choices = () => Object.keys(scenesList()).filter(has)

  function begin(id: string, side: number, m: Match, { own = false, face, x }: Begin = {}): Running | null {
    if (!available(id, m)) return null
    const make = scenesList()[id]
    cancel(true)
    lie = null
    const f = m.f[side],
      o = m.f[1 - side],
      F = face ?? (Math.sign(o.x - f.x) || f.face),
      X = x ?? f.x,
      whole = real(cast[1 - side]),
      A = new Touch(cast[side], real(cast[side]) ? 0 : X, F, 1),
      B = new Touch(cast[1 - side], whole ? 0 : X, F, whole ? 1 : -1),
      hull = hullOf(B.h)
    const w = (p: number[]): Vec3 => [s.x + s.face * p[0], p[1], p[2]],
      way = (d: number[]): Vec3 => [s.face * d[0], d[1], d[2]]
    const scene: Scene = {
      id,
      side,
      m,
      own,
      face: F,
      x: X,
      t: 0,
      real: 0,
      dt: 0,
      gap: Math.abs(o.x - X),
      A,
      B,
      who: f.who,
      foe: o.who,
      world,
      gore: world.blood === false ? 0 : cinema.gore,
      off: 0,
      key: `scene${++serial}`,
      kit: (kits[id] ||= {}),
      inkFor: (sec) => {
        inkLeft = sec
      },
      cut,
      w,
      way,
      p: (q, bone, off) => (q === 'a' ? A : B).at(bone, off),
      body: (q) => {
        const h = (q === 'a' ? A : B).h
        return h.tape ? standIn(h) : h.body
      },
      cue: (name, x = 0.6, more) => events.send('cue', { name, x: s.x + s.face * x, ...more }),
      mood,
      sweat: (p, d, power = 1) => {
        if (!hull) world.fx.sweat?.({ at: w(p), dir: way(d), power })
      },
      blood: (p, d, power = 1) =>
        hull ? world.fx.sparks?.(w(p), way(d), power, 0.3) : world.fx.blood?.({ at: w(p), dir: way(d), power }),
      sparks: (p, d, amount = 1, sec = 0.3) => world.fx.sparks?.(w(p), way(d), amount, sec),
      hit: (p, kind = 'solid', power = 0.6, dir = 1) =>
        world.fx.hit({
          x: w(p)[0],
          y: p[1],
          z: p[2],
          dir: s.face * dir,
          kind,
          power,
          who: s.foe,
          what: hull,
          scene: id,
        }),
      dust: (p, power = 0.6, dir = 0) =>
        world.fx.dust({ x: w(p)[0], z: p[2] || 0, dir: s.face * dir, power, kind: 'land' }),
      slam: (p, power = 1) => {
        const at = { x: w(p)[0], y: 0, z: p[2] || 0, power }
        world.fx.slam(at)
        world.stage.slam?.(at)
        director.quake(power)
      },
      kick: (power, dir = 1) => director.blow(s.face * dir, power),
      feel: (q, name, k = 1) => s.body(q).face?.(name, k),
      xray: (q, k, bone) => s.body(q).xray?.(k, bone),
    }
    const s = Object.assign(scene, {
      r: 0,
      shot: -1,
      hold: 0,
      held: 0,
      cued: 0,
      blow: 0,
      mem: {},
      push: 0,
      from: X,
      moveAt: Infinity,
      go: Infinity,
      open: null,
    })
    clearPieces(s.kit, B.h)
    const d = make(s),
      table = planTable()
    const ta = install(A.h, 'scene', d.a, 1, d.level, d.planted)
    const tb = install(B.h, 'scene', d.b, -1, d.level, d.planted)
    const playing: Running = Object.assign(s, {
      d,
      len: own ? (d.len ?? table[id].len) : table[id].len,
      tracks: side ? [tb, ta] : [ta, tb],
      film: () => director.film((real: number) => look(playing, real), d.enter ?? 0.16),
    })
    if (
      !own &&
      d.level &&
      (Math.abs(d.level.own - (table[id].end.own ?? 0)) > 0.06 || Math.abs(d.level.gap - table[id].end.gap) > 0.06)
    )
      console.warn(id, 'ends at', d.level.own.toFixed(2), d.level.gap.toFixed(2))
    if (!own) {
      const e = table[id].end,
        need = playing.x + playing.face * (Math.abs(e.gap) > Math.abs(e.own || 0) ? e.gap : (e.own ?? 0))
      playing.push = Math.max(0, Math.abs(need) - EDGE) * Math.sign(need)
      playing.moveAt = d.move ?? d.shots[1]?.[0] ?? 0
      playing.from = playing.x
    }
    if (own && !filmed()) {
      if (d.near !== undefined) playing.off = playing.gap - d.near
      playing.moveAt = d.shots[1]?.[0] ?? 0
      playing.room = d.room
      playing.go = d.moveAt ?? 1e9
    }
    keep()
    run = playing
    flash = null
    armed = 0
    tail = 0
    cinema.active = id
    cinema.own = own
    playing.open = !own && d.opens && world.mocap && m.stop > 0 ? opener(playing, m, d.opens) : null
    if (!playing.open) playing.film()
    if (d.mood) mood(d.mood, d.deep ?? (filmed() ? 0.5 : 1))
    scene.body('a').act?.stay?.('focus')
    scene.body('b').act?.stay?.('pain', 0.7)
    d.start?.(s)
    return playing
  }
  function finish(s: Running, blendOut?: number) {
    if (run !== s) return
    s.d.stop?.(s)
    run = null
    const i = 1 - s.side,
      table = planTable()
    if (!s.own && s.tracks[i] && table[s.id].end.lie && s.t >= s.len - 3)
      lie = { i, over: { name: 'scene', t: s.len, key: s.key, blend: 0, y: 0, face: s.face }, x: s.x, at: null }
    ink(false)
    inkLeft = 0
    tail = 2
    dark = 1
    last = s.d.grade ? read(s.d.grade, s.t, blend) : {}
    cinema.active = null
    cinema.own = false
    cinema.pace = 1
    cinema.over = []
    director.stop(blendOut ?? s.d.leave ?? 0.5)
    if (s.d.mood) mood('fight', 1)
    s.done?.()
    for (const h of cast) {
      if (h.tape) continue
      h.body.xray?.(0)
      h.body.face?.('neutral', 1)
      if (h.mocap) h.was = 'cinema'
    }
  }
  function cancel(quiet?: boolean) {
    lesson.clear()
    if (run) finish(run, 0)
    if (flash) {
      flash = null
      director.stop(0)
    }
    ink(false)
    if (!quiet) {
      dark = 0
      tail = 0
      if (rest) {
        grade({}, 0)
        rest = null
      }
      mood('fight', 1)
    }
  }

  function look(s: Running, real: number): FilmShot {
    const shots = s.d.shots
    let i = 0
    while (i < shots.length - 1 && shots[i + 1][0] <= s.t) i++
    const hard = i !== s.shot
    if (hard) {
      if (s.shot >= 0 || !(s.d.enter ?? 0.16)) cutBlur()
      s.shot = i
      s.r = 0
      s.mem = {}
    } else s.r += real
    const a = shots[i][0],
      b = shots[i + 1]?.[0] ?? s.len,
      c = shots[i][1]({ t: s.t, u: clamp((s.t - a) / Math.max(1, b - a), 0, 1), r: s.r, s, mem: s.mem, real }),
      e = s.w(c.eye)
    if (!s.d.wide && Math.abs(e[0]) > EDGE + 0.3) {
      const p = s.w(c.at),
        x = Math.sign(e[0]) * (EDGE + 0.3),
        far = Math.hypot(e[0] - p[0], e[2] - p[2])
      e[0] = x
      e[2] = p[2] + (e[2] < p[2] ? -1 : 1) * Math.sqrt(Math.max(0.4, far * far - (x - p[0]) ** 2))
    }
    e[1] = Math.max(0.09, e[1])
    const view = {
      eye: e,
      at: s.w(c.at),
      fov: c.fov ?? 32,
      roll: (c.roll || 0) * s.face,
      focus: c.focus && s.w(c.focus),
      open: c.open,
      hard,
    }
    s.tall =
      wide(s) < 1 && (!s.d.stay || shots[i][2] === 'both')
        ? upright(
            view,
            cast.flatMap((h) => ['head', 'chest', 'root', 'shinL', 'shinR'].map((b) => joint(h.body, b))),
            director.cam.aspect,
            { room: s.d.wide ? 9 : EDGE + 0.3, was: hard ? null : s.tall, real },
          )
        : null
    lens(real, view)
    film(s, view, c.lamp ?? s.d.lamp ?? 1)
    return view
  }

  function film(s: Scene, { eye, at }: Lens, k: number) {
    if (!filmed() || !(k > 0) || !world.fx.lamp) return
    const x = eye[0] - at[0],
      z = eye[2] - at[2],
      l = Math.hypot(x, eye[1] - at[1], z),
      a = -0.85 * s.face,
      c = Math.cos(a),
      q = Math.sin(a)
    world.fx.lamp(
      [at[0] + (x * c - z * q) * 0.85, at[1] + 0.35 * l + 0.2, at[2] + (x * q + z * c) * 0.85],
      [1, 0.94, 0.86],
      k * 0.75 * l * l,
      l * 2.6,
    )
  }

  const again = (world.again = createAgain({ world, events, lens, grade, keep, cutBlur, edge: EDGE }))
  const lesson = new Lesson(world, events, {
    keep: () => {
      keep()
      dark = 0
      armed = 0
    },
    grade,
    free: () => {
      grade({}, 0)
      rest = null
    },
    ink: (sec) => {
      if (!world.hasMage) inkLeft = sec
    },
    cut,
    lens,
    blur: cutBlur,
    mood,
  })
  const d0 = (s: Running) => s.d.stay && s.over
  function overs(s: Running): SceneOverrides {
    const o: SceneOverrides = [0, 1].map((i) =>
      s.tracks[i]
        ? {
            name: 'scene',
            t: s.t,
            key: s.key,
            blend: s.d.melt ?? 7,
            x: s.x,
            y: 0,
            slide: true,
            ...(real(cast[i]) ? { face: s.face } : cast[i].tape ? { face: -s.face } : {}),
          }
        : undefined,
    )
    o.by = s.side
    o.fix = (_, spots) => {
      for (const b of [s.A, s.B]) {
        b.o = real(b.h) ? 0 : s.face * s.x
        b.rig.open?.()
      }
      if (s.off) s.B.shift([s.off, 0, 0])
      s.d.fix?.(s, s.t)
      for (const b of [s.A, s.B]) b.rig.close?.()
      const roles: [Touch, number][] = [
        [s.A, s.side],
        [s.B, 1 - s.side],
      ]
      for (const [b, i] of roles)
        if (s.tracks[i]) {
          const p = b.at('root')
          spots[i].x = s.w(p)[0]
          spots[i].y = Math.max(0, p[1] - b.rig.stand)
        }
    }
    return o
  }

  function move(s: Running, dt: number, real: number) {
    s.dt = dt
    if (s.push && s.d.glide) s.x = s.from - s.push * smooth(...s.d.glide, s.t)
    else if (s.push && s.t >= s.moveAt) {
      s.x -= s.push
      s.push = 0
    }
    if (s.own && s.t >= s.moveAt && s.room !== null) {
      s.x += s.face * s.off
      s.off = 0
      if (s.room) {
        const [a, b] = s.room.map((n: number) => s.x + s.face * n),
          lo = Math.min(a, b),
          hi = Math.max(a, b)
        s.x += lo < -EDGE ? -EDGE - lo : hi > EDGE ? EDGE - hi : 0
      }
      s.room = null
    }
    if (s.own && s.d.stand && s.t >= s.go) {
      s.go = 1e9
      s.x = s.d.stand(s)
    }
    const d = s.d
    while (d.cues && s.cued < d.cues.length && d.cues[s.cued][0] <= s.t) d.cues[s.cued++][1](s)
    d.each?.(s, s.t, real)
  }
  function ended(dt: number, m: Match | null, a: number) {
    if (tail > 0 && !run) {
      tail--
      cinema.over = cast.map((h, i) => {
        if (!m || !tail) return undefined
        const f = m.f[i],
          alpha = m.stop > 0 ? 1 : a,
          foe = m.f[1 - i]
        const pose = h.mocap
          ? h.choose(h, f, alpha, dt * 60, foe)
          : h.tape
            ? h.choose(h, f, alpha, dt * 60, foe)
            : (h.choose || choose)(h, f, alpha, dt * 60)
        return { ...pose, blend: 8 }
      })
    } else if (!run && !flash) cinema.over = []
    if (lie) {
      const f = m?.f[lie.i]
      if (f?.state !== 'down' || run) lie = null
      else {
        lie.at ??= f.x
        cinema.over = cinema.over.slice()
        cinema.over[lie.i] = {
          ...lie.over,
          t: lie.over.t + Math.max(0, f.pf + (f.f - f.pf) * a - 1),
          x: lie.x + f.x - lie.at,
        }
      }
    }
  }

  function leap(s: Running, m: Match) {
    const restore = hush(s)
    try {
      s.leap = false
      while (s.t < s.len) jump(s, m, Math.min(s.len, s.t + 2))
    } finally {
      restore()
    }
  }
  function jump(s: Running, m: Match, t: number) {
    const df = t - s.t
    s.t = t
    move(s, df / 60, df / 60)
    const o = overs(s)
    cast.forEach((h, i) => {
      const clip = o[i]
      if (clip && !clip.tape) h.anim.play({ df, dt: df / 60, ...clip, x: s.x * (m?.f[i].face || h.face || 1) })
    })
    o.fix?.(cast, [
      { x: 0, y: 0 },
      { x: 0, y: 0 },
    ])
  }

  function clearPieces(kit: SceneKit, keep?: Touch['h']) {
    for (const [key, part] of Object.entries(kit)) {
      if (part instanceof RecordedPieces && part.h !== keep) {
        part.dispose()
        Reflect.deleteProperty(kit, key)
      }
    }
  }
  world.releaseCast = () => {
    cancel()
    again.clear()
    lie = null
    cinema.over = []
    if (!world.mocap) cast.forEach(releasePieces)
    for (const kit of Object.values(kits)) clearPieces(kit)
  }

  const cinema: Projection = {
    active: null,
    over: [],
    get clock() {
      return run?.t ?? -1
    },
    own: false,
    pace: 1,
    gore: 1,
    scenes: () => choices(),
    has,
    now: () => run,
    play(id: string, side = 0, m: Match) {
      return new Promise<void>((done) => {
        const s = begin(id, side, m, { own: true })
        if (s) s.done = done
        else done()
      })
    },
    async warm(m: Match, draw: (fraction: number) => void | Promise<void>, only: string[] | null = null) {
      match = m
      const all = choices().filter((id) => !/^(enter|win)_/.test(id) && (!only || only.includes(id))),
        AT = [0.06, 0.16, 0.3, 0.37, 0.5, 0.62, 0.72, 0.9]
      let n = 0
      try {
        for (const id of all) {
          const owner = RECORDED.OWNER[id] || 'sable',
            s = begin(
              id,
              (owner === 'grok' ? 'id' in cast[0] && cast[0].id === owner : cast[0].who === owner) ? 0 : 1,
              m,
              { own: true },
            )
          if (!s) continue
          hush(s)
          const cues = s.d.cues || []
          let cue = 0
          for (const k of AT) {
            const t = k * s.len
            while (cue < cues.length && cues[cue][0] <= t) jump(s, m, Math.max(s.t, cues[cue++][0]))
            jump(s, m, t)
            if (s.d.grade) grade(read(s.d.grade, s.t, blend), 1)
            this.over = overs(s)
            await draw((n += 1) / all.length / AT.length)
          }
          finish(s, 0)
        }
        ink(true)
        await draw(1)
      } finally {
        ink(false)
        cancel()
        this.over = []
        tail = 0
        lie = null
        world.reset?.(m)
      }
    },
    blot(draw: () => void) {
      if (before || !world.scene) return false
      ink(true)
      try {
        draw()
      } finally {
        ink(false)
      }
      return true
    },
    settle() {
      cancel()
      if (sharp && post) {
        Object.assign(post.lens, sharp)
        sharp = null
      }
    },
    skip() {
      if (again.on) return again.stop()
      const s = run
      if (!s) return
      if (!s.own) s.rush = true
      else if (!s.over) s.leap = true
    },
    stop(blendOut?: number) {
      if (run) finish(run, blendOut)
    },
    update(dt: number, real: number, m = match, a: number | undefined = 1) {
      match = m
      if (!run && !flash && m && again.ready(m, dt, real)) {
        lesson.clear()
        again.start()
      }
      if (again.on) {
        again.update(dt)
        if (again.on) {
          this.own = true
          this.pace = again.pace
          this.over = again.over
          return
        }
      }
      if (again.fresh) {
        again.fresh = false
        this.own = false
        this.pace = 1
        this.over = []
        dark = 1
        last = { sat: 0.92, con: 1.12, vig: 0.42 }
        if (m) director.fight(m.f[0], m.f[1], 1, true)
      }
      ended(dt, m, a)
      if (dark > 0 && !run && !flash) {
        dark = Math.max(0, dark - real / 0.4)
        if (rest) {
          grade(last || {}, smooth(0, 1, dark))
          if (!dark) rest = null
        }
      }
      if (inkLeft > 0) {
        inkLeft -= real
        ink(true)
      } else ink(false)
      if (armed > 0 && !run) {
        armed -= dt
        if (armed <= 0) {
          mood('fight', 1)
          dark = 1
        }
      }
      if (flash) this.flashing(real, m)
      const s = run
      lesson.update(real, m, !!s || !!flash)
      if (!s) {
        this.pace = flash ? 1 : lesson.pace
        const a = director.arc
        if (!flash && !lesson.filming)
          lens(real, a ? { eye: director.now.eye, at: director.now.at, open: 5.5 * a.w } : null)
        return
      }
      s.real += real
      if (s.leap) leap(s, m ?? s.m)
      if (s.own) {
        const from = s.t,
          stop = s.d.holds?.[s.held]?.[0] ?? Infinity
        if (s.hold <= 0) s.t = Math.min(from + dt * 60, stop, d0(s) ? Infinity : s.len)
        dt = (s.t - from) / 60
      } else if (m?.cinema) s.t = clamp(m.cinema.t - 1 + (m.stop > 0 ? 1 : a), s.t, s.len)
      else {
        finish(s)
        return ended(dt, m, a)
      }
      if (s.open) {
        if (m && m.stop > 0 && s.t <= 0) {
          this.pace = 1
          this.over = s.open.over(real)
          return
        }
        s.open = null
        s.real = 0
        s.film()
      }
      const d = s.d
      move(s, dt, real)
      while (d.holds && s.held < d.holds.length && d.holds[s.held][0] <= s.t) s.hold = d.holds[s.held++][1]
      if (s.hold > 0) s.hold -= real
      this.pace = s.rush ? 6 : s.hold > 0 ? 0.012 : d.pace ? read(d.pace, s.t, lerp) : 1
      if (d.grade) grade(read(d.grade, s.t, blend), smooth(0, 0.15, s.real))
      this.over = overs(s)
      if (s.own && s.t >= s.len && !s.over) {
        s.over = true
        events.send('cinemaEnd', { id: s.id, side: s.side, own: true })
        this.active = null
        this.own = false
        s.done?.()
        s.done = null
        if (!d.stay) finish(s)
      }
    },
    flashing(real: number, m) {
      const f = flash
      if (!f) return
      f.t += real * 60
      const h = cast[f.side]
      if (f.t >= f.d.len || (!(m && m.stop > 0) && f.t > 3)) {
        flash = null
        armed = 0.6
        director.stop(0.2)
        this.over = []
        tail = 0
        return
      }
      this.over = []
      this.over[f.side] = {
        name: 'flash',
        t: f.t,
        key: f.key,
        blend: f.d.melt ?? 3,
        slide: true,
        reactionStep: real * 60,
      }
      this.over.by = f.side
      grade(f.d.grade, smooth(0, 8, f.t))
      f.d.each?.(f.t, h)
    },
  }

  let struck: HitEvent | null = null
  events.on('cinema', (e) => {
    if (match && !cinema.own) begin(e.id, e.side, match, { face: e.face, x: e.x })
  })
  events.on('cinemaEnd', (e) => {
    if (e.tech && run && !run.own) finish(run)
  })
  events.on('hit', (e) => {
    if (e.scene && run && !run.own) {
      const s = run,
        b = s.d.blows?.[s.blow++]
      e.dir = s.face * (b?.dir ?? 1)
      if (b) {
        const p = b.at(s)
        e.x = s.w(p)[0]
        e.y = p[1]
        e.z = p[2]
        if (b.kind) e.kind = b.kind
      }
      return
    }
    struck = e
    if (e.opener && run?.open) {
      ;[e.x, e.y, e.z] = run.open.spot()
      e.placed = true
      director.lean({ x: e.x, y: e.y, power: 1.2, time: 0.2, dir: 0 })
      return
    }
    if (e.counter) director.lean({ x: e.x, y: e.y, power: 1.5, time: 0.42, dir: e.dir })
    else if ((e.kind === 'heavy' || e.kind === 'crush') && !e.dead)
      director.lean({ x: e.x, y: e.y, power: e.kind === 'crush' ? 0.8 : 0.5, time: 0.16, dir: 0 })
  })
  events.on('slow', (e) => {
    if (e.why === 'counter' && struck?.counter && !struck.last) director.swing(struck)
  })
  events.on('super', (e) => {
    const h = cast[e.side],
      taken = world.mocap || h.mocap,
      mage = e.kit === 'ranger',
      make = mage
        ? flashMage
        : taken && e.kit === 'grok' && 'id' in h && h.id === 'grok'
          ? RECORDED.FLASH[e.kit]
          : !world.mocap && taken
            ? RECORDED.FLASH[e.who]
            : flashList()[e.who]
    if (!make || run) return
    const face = h.face || 1,
      body = new Touch(h, taken ? 0 : e.x, face, 1),
      s: FlashFrame = { x: e.x, face, w: (p) => [e.x + face * p[0], p[1], p[2]], p: (bone, off) => body.at(bone, off) },
      d = make(s)
    if (taken || !mage) install(h, 'flash', d.a, 1)
    keep()
    dark = 0
    flash = { side: e.side, t: 0, d, key: `flash${++serial}` }
    mood('super', e.kit === 'grok' && taken ? 1 : world.recorded || mage ? 0.5 : 1)
    const foe = cast[1 - e.side].body,
      reach = () =>
        ['handL', 'handR', 'foreL', 'foreR'].map((b) => {
          const p = joint(foe, b)
          return [face * (p[0] - e.x), p[1], p[2]]
        }),
      arms = reach(),
      edge = (list: number[][]) => Math.min(...list.map((p) => p[0])) + 0.06
    let near = edge(arms),
      up: boolean | null = null
    director.film(() => {
      near += Math.min(0, edge(reach()) - near) * 0.25
      body.rig.open?.()
      const f = flash || { t: d.len },
        c = d.look(f.t / d.len, s),
        [ax, ay, az] = c.at,
        dx = c.eye[0] - ax,
        x = Math.max(-0.05, Math.min(dx, near - ax))
      up ??= arms.some((p) => p[0] < ax + 0.15 && p[2] > az && Math.abs(p[1] - ay) < 0.35)
      if (x < dx) c.eye = [ax + x, c.eye[1], az + Math.sqrt(dx * dx + (c.eye[2] - az) ** 2 - x * x)]
      if (up) c.eye = [c.eye[0], ay + 0.62, az + (c.eye[2] - az) * 0.8]
      const view = { eye: s.w(c.eye), at: s.w(c.at), fov: c.fov, roll: (c.roll || 0) * face, open: c.open }
      lens(1 / 60, view)
      return view
    }, 0.09)
  })
  events.on('ko', (e) => {
    again.ask(!match?.online && !e.double && !(e.match && match?.finishers) && !match?.training)
    const h = cast[e.side]
    if (typeof h.body.where === 'function')
      director.knock({ body: () => joint(h.body, 'waist'), dir: e.x < 0 ? 1 : -1 })
  })
  events.on('round', () => {
    again.clear()
    cancel()
  })
  return cinema
}

export type Cinema = Omit<Projection, 'clock' | 'warm' | 'scenes' | 'blot' | 'settle' | 'flashing'> &
  Partial<Pick<Projection, 'clock' | 'warm' | 'scenes' | 'blot' | 'settle' | 'flashing'>>
