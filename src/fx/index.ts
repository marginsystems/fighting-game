import type { FlashLight } from './lamps.ts'
import type { PerspectiveCamera, WebGLRenderer, Scene, Object3D } from 'three'
import { InstancedMesh } from 'three'
import type { Gore } from './matter.ts'
import type { Hit } from './blows.ts'
import type { FxOptions, Effects } from './context.ts'
import { createEffects } from './context.ts'
import { createMotion, type MotionMethods } from './motion.ts'
import { createFlights, type FlightMethods } from './flights.ts'
import { createImpacts, type Impacts } from './impacts.ts'
import { HOT, FIRE } from './blows.ts'
import { clamp, lerp, smooth } from '../math.ts'
import { FLAME, WISP } from './smoke.ts'
import { CORE, BEAM } from './flash.ts'
import { PUNCH, BREATH } from './warp.ts'
import { createForesight, type Foresight } from './foresight.ts'
import { SIZE } from './fire.ts'
import { SOOT, STEAM } from './material.ts'

type Job = Effects['jobs'][number]
interface GoreControl {
  (value: boolean | Gore): void
  readonly level: Gore
}
export interface Fx extends Impacts, FlightMethods, MotionMethods {
  lash(on: boolean, from: number[], to: number[]): void
  beam(from: number[], to: number[], options?: Beam): void
  foresight?: Foresight
  lamp(at: number[], colour?: number[], power?: number, radius?: number, key?: number): void
  fire(at: number[], options?: { size?: number; seconds?: number; power?: number }): Job | null
  steam(at: number[], dir?: number[], options?: { amount?: number; seconds?: number; size?: number }): Job | null
  sparks(at: number[], dir?: number[], amount?: number, seconds?: number): Job | null
  rain(freeze?: number | false | null, options?: { amount?: number; red?: number }): void
  get gore(): GoreControl
  set gore(value: boolean | Gore)
  update(dt: number, camera: PerspectiveCamera, real?: number): void
  warm(_gl: WebGLRenderer | null, _scene: Scene | null, camera: PerspectiveCamera): Promise<void>
  pave(floor: string | undefined): void
  within<T>(paved: string | undefined, draw: () => T): T
  clear(floor?: boolean): void
  dispose(): void
  group: Effects['group']
  warp: Effects['group']
  lamps: Effects['group']
  flashes: FlashLight[]
  ready: Effects['files']
}
interface Beam {
  power?: number
  colour?: number[]
  seconds?: number
  wide?: number
  matter?: boolean
}
export function createFx(options: FxOptions = {}): Fx {
  const ctx = createEffects(options),
    motion = createMotion(ctx),
    flights = createFlights(ctx),
    impacts = createImpacts(ctx, motion, flights),
    {
      r,
      few,
      group,
      shared,
      quality,
      lamps,
      sparks,
      smoke,
      flash,
      liquid,
      stones,
      splash,
      marks,
      trails,
      steel,
      rain,
      warp,
      strokes,
      plates,
      parts,
      thin,
      jobs,
      shots,
      sent,
      last,
      heads,
      down,
      broke,
      spit,
      out,
      bell,
      files,
      broken,
      steelAt,
      light,
      lightning,
      fire,
      craft,
      deck,
      forge,
      coals,
    } = ctx,
    { slid, calm, eye, room } = motion
  let truth = 0,
    hold = 0,
    lash: { a: number[]; b: number[]; on: boolean } | null = null,
    turn = 0,
    awake = 0,
    woke = 0,
    guest = false
  function level(value: boolean | Gore): void {
    out.gore = value === true ? 'full' : value === false ? 'off' : value
    level.level = out.gore
  }
  level.level = out.gore
  const foresight = createForesight(ctx, (e) => impacts.hit(e))
  const fx = {
    group,
    foresight,
    warp: warp.group,
    lamps: lamps.group,
    flashes: lamps.flashes,
    ready: files,
    ...motion.methods,
    ...flights.methods,
    ...impacts,
    hit(e: Hit) {
      if (e.seer && foresight.strike(e)) return
      impacts.hit(e)
    },
    lash(on: boolean, from: number[], to: number[]) {
      if (on && from && to) lash = { a: from, b: to, on: true }
      else if (lash) lash.on = false
    },
    beam(
      from: number[],
      to: number[],
      { power = 1, colour = [1, 0.78, 0.5], seconds = 0.35, wide = 0.1, matter = false }: Beam = {},
    ) {
      flash.add(
        BEAM,
        from[0],
        from[1],
        from[2],
        to[0] - from[0],
        to[1] - from[1],
        to[2] - from[2],
        seconds,
        wide * 0.6,
        wide,
        3 * power,
        colour[0],
        colour[1],
        colour[2],
        0.1,
        0,
        matter ? 1 : 0,
      )
      light(
        (from[0] + to[0]) / 2,
        (from[1] + to[1]) / 2,
        (from[2] + to[2]) / 2 + 0.3,
        colour,
        1.6 * power,
        5,
        3 / Math.max(seconds, 0.05),
      )
    },
    lamp(at: number[], colour = [1, 0.93, 0.84], power = 1, radius = 5, key = 901) {
      light(at[0], at[1], at[2], colour, power, radius, 14, { key })
    },
    fire(at: number[], { size = 1, seconds = 1, power = 1 }: { size?: number; seconds?: number; power?: number } = {}) {
      return job('fire', at, [0, 1, 0], power, seconds, size)
    },
    steam(
      at: number[],
      dir = [0, 1, 0],
      { amount = 1, seconds = 1, size = 1 }: { amount?: number; seconds?: number; size?: number } = {},
    ) {
      return job('steam', at, dir, amount, seconds, size)
    },
    sparks(at: number[], dir = [0, 1, 0], amount = 1, seconds = 0.5) {
      return job('sparks', at, dir, amount, seconds, 1)
    },
    rain(freeze: number | false | null = 0, { amount = 1, red = 0 }: { amount?: number; red?: number } = {}) {
      const off = freeze === false || freeze == null || (lamps.open > 0.5 && !red)
      rain.set(off ? 0 : +freeze, off ? 0 : amount, red)
    },
    get gore(): GoreControl {
      return level
    },
    set gore(value: boolean | Gore) {
      level(value)
    },

    update(dt: number, camera: PerspectiveCamera, real = dt) {
      lightning.pass(real)
      foresight.update(dt, real)
      if (awake === 1 || awake === 2) guest ||= thrown() !== woke || jobs.some((j) => j.left > 0 && j.x < 900)
      if (awake === 2) {
        awake = 3
        const wet = rain.want !== MIST
        if (!guest && !wet) this.clear(true)
        else {
          coals.forget(900)
          if (!wet) rain.clear()
          if (lash && lash.a[0] > 900) {
            lash = null
            steel.clear()
          }
        }
      } else if (ctx.loaded && !awake && !parts.some((p) => p !== marks && p.meshes.some((m) => m.visible)))
        wake(camera)
      const stopped = real > 0 && dt < real * 0.03
      hold = stopped ? hold + real : 0
      const pace = stopped ? lerp(1, 0.26, smooth(0.045, 0.12, hold)) : real > 0 ? dt / real : 0,
        step = stopped ? real * pace : dt
      const now = (ctx.now += step)
      truth += real
      shared.uClock.value.set(now, truth)
      shared.uShut.value = clamp(pace * 2.4, 0.1, 1)
      camera.updateMatrixWorld()
      {
        const m = camera.matrixWorld.elements
        eye.x = m[12]
        eye.y = m[13]
        eye.z = m[14]
        eye.k = 2 / camera.projectionMatrix.elements[5]
      }
      for (const j of jobs)
        if (j.left > 0) work(j, Math.min(step, j.left))
        else j.what = ''
      if (lash) {
        steel.lash(lash.on, lash.a, lash.b, step)
        if (lash.on && step > 1e-5 && steel.out > 0.5) whip(step)
        if (!lash.on && steel.out <= 0) lash = null
      }
      fire.update(now, step)
      strokes.begin()
      craft.update(step, real)
      if (awake === 1) forge.fall(FALLS, 0)
      forge.update(step, real)
      coals.update(step)
      deck.update(step, real)
      strokes.flush()
      let root: Object3D = group
      while (root.parent) root = root.parent
      lamps.update(root === group ? null : root, step, real)
      out.wet = lamps.wet
      sparks.update(now, truth)
      smoke.update(now, truth)
      flash.update(now, truth)
      liquid.update(now)
      splash.update(now, camera)
      marks.update(now)
      stones.update(now)
      trails.update(now * 0.67 + truth * 0.33, camera, real)
      rain.update(dt, real, camera)
      const hall = quality === 'low' ? null : lamps.hall
      if (hall) {
        steelAt[0].at = hall.uPourAt.value
        steelAt[0].power = hall.uHot.value
        steelAt[1].at = hall.uDoorAt.value
        steelAt[1].power = hall.uHot.value * hall.uDoor.value
      }
      warp.update(now, truth, hall && steelAt)
      sparks.flush(now)
      smoke.flush(now, camera)
      flash.flush()
      liquid.flush(now)
      splash.flush(now)
      marks.flush(now)
      stones.flush(now)
      steel.loose(step, 0.6 / 60, ring)
      steel.flush()
      warp.flush()
      for (const [m, d] of thin) {
        d.visible = m.visible
        if (m instanceof InstancedMesh && d instanceof InstancedMesh) d.count = m.count
      }
      if (awake === 1) woke = thrown()
    },
    async warm(_gl: WebGLRenderer | null, _scene: Scene | null, camera: PerspectiveCamera) {
      await files
      if (awake !== 1) wake(camera)
    },
    pave(floor: string | undefined) {
      out.paved = floor
      stones.wood = floor === 'wood'
      plates.stone = floor === 'stone'
    },
    within<T>(paved: string | undefined, draw: () => T): T {
      const m = plates.plates,
        was = plates.stone,
        { visible, count } = m
      plates.stone = paved === 'stone'
      m.visible = true
      m.count = 1
      try {
        return draw()
      } finally {
        plates.stone = was
        m.visible = visible
        m.count = count
      }
    },
    clear(floor = false) {
      for (const p of parts) if (p !== marks || floor) p.clear()
      for (const w of slid) {
        w.until = -9
        w.load = 0
        for (const q of w.feet) {
          q.on = false
          q.way = q.dust = q.fire = q.wet = 0
        }
      }
      if (floor) broken.fill(99)
      for (const [, d] of thin) d.visible = false
      warp.clear()
      lamps.clear()
      fire.clear()
      craft.clear()
      forge.clear()
      deck.clear()
      coals.clear()
      lightning.clear()
      foresight.clear()
      for (const s of sent) s.look = ''
      for (const j of jobs) j.left = 0
      shots.clear()
      lash = null
      hold = 0
      for (let i = 0; i < last.length; i++) last[i] = {}
      heads[0][1] = heads[1][1] = calm[0] = calm[1] = -9
      spit[0].left = spit[1].left = down[0].left = down[1].left = 0
      broke.t = -9
    },
    dispose() {
      for (const p of parts) p.dispose()
      for (const [, d] of thin) d.material.dispose()
      warp.dispose()
      lamps.dispose()
      lightning.dispose()
      foresight.dispose()
      group.removeFromParent()
    },
  }
  function ring(x: number, y: number, z: number, hard: number) {
    for (let i = 0; i < 3 + hard; i++)
      sparks.add(
        x,
        y + 0.01,
        z,
        bell() * 1.6,
        0.4 + r() * hard * 0.5,
        bell() * 1.4,
        0.1 + r() * 0.22,
        0.0018 + r() * 0.0012,
        4,
        0.02,
        0.9,
      )
  }
  const FALLS = [{ id: -4, x: 1000, y: 2, k: 8, fall: 15, wide: 0.4, age: 20 }],
    MIST = 0.08,
    thrown = () => {
      let n = 0
      for (const p of parts) if ('pool' in p) n += p.pool.at
      return n
    }
  function wake(camera: PerspectiveCamera) {
    awake = 1
    const x = 1000,
      e: Hit = { x, y: 1.1, dir: 1, kind: 'crush', level: 'high', who: 'mako', dead: true }
    fx.hit(e)
    foresight.warm()
    fx.block(e)
    fx.slam({ x, power: 1 })
    fx.wall({ x, y: 1.1, dir: 1 })
    fx.beam([x - 1, 1, 0], [x + 1, 1, 0])
    fx.lash(true, [x - 1, 1, 0], [x + 1, 1, 0])
    fx.rain(0, { amount: MIST })
    warp.add(PUNCH, x, 1, 0, 1, 0, 0, 1, 0.2, 0.3, 1)
    deck.pull(0, x, 1, 2.9, false)
    deck.tow(0, 2.4, 1.4)
    coals.lay(0, { x0: x - 0.6, x1: x + 0.6, face: 1, hot: true, lit: 0.01, time: 9 })
    coals.hold(0, 40)
    lightning.charge(0, [x, 1, 0], [x + 0.2, 1, 0], 1, 1, false)
    for (let i = 0; i < 3; i++) {
      fx.limb(0, 'handR', [x + i * 0.2, 1, 0], [x + 0.2 + i * 0.2, 1.1, 0], 20)
      fx.shots([
        { id: -1, x: x + i * 0.1, y: 1, dir: 1, look: 'knife', v: 7, side: 0 },
        { id: -2, x: x + i * 0.1, y: 1, dir: 1, look: 'fire', v: 6, r: SIZE, side: 0 },
        { id: -3, x: x + i * 0.1, y: 0.3, dir: 1, look: 'arrow', v: 9, side: 0 },
      ])
      craft.draw(1, [x + 0.4, 1.2, 0], [x - 0.2, 1.2, 0], 0.9, 1)
      forge.haul(0, [x, 1.9, 0])
      forge.fall(FALLS, 1 / 60)
      if (!i) forge.crash({ x, y: 0, on: 'floor' })
      fx.update(1 / 60, camera, 1 / 60)
    }
    shots.delete(-2)
    shots.delete(-3)
    craft.gone(-3)
    sent[0].look = ''
    woke = thrown()
    guest = false
  }
  flash.meshes[0].onAfterRender = () => {
    if (awake === 1) awake = 2
  }
  function job(what: string, at: number[], dir: number[], amount: number, seconds: number, size: number) {
    const l = Math.hypot(dir[0], dir[1], dir[2]) || 1,
      dx = dir[0] / l,
      dy = dir[1] / l,
      dz = dir[2] / l
    let j: Job | null = null
    for (const q of jobs)
      if (
        q.left > 0 &&
        q.what === what &&
        Math.hypot(q.x - at[0], q.y - at[1], q.z - at[2]) < 0.25 &&
        q.dx * dx + q.dy * dy + q.dz * dz > 0.85
      )
        j = q
    if (!j)
      for (const q of jobs)
        if (q.left <= 0) {
          j = q
          if (what === 'fire')
            warp.add(
              BREATH,
              at[0],
              at[1] + size * 0.85,
              at[2] - 0.12,
              0,
              1,
              0,
              seconds + 0.7,
              size * 0.5,
              size * 0.95,
              0.5 * Math.min(amount, 1.5),
              1,
            )
          break
        }
    if (!j) return null
    j.what = what
    j.left = seconds
    j.x = at[0]
    j.y = at[1]
    j.z = at[2]
    j.dx = dx
    j.dy = dy
    j.dz = dz
    j.amount = amount
    j.size = size
    return j
  }
  function work(j: Job, t: number) {
    j.left -= t
    if (j.what === 'sparks') {
      let all = 0
      for (const q of jobs) if (q.left > 0 && q.what === 'sparks') all += q.amount
      j.owed += (t * 760 * few * j.amount) / Math.max(1, all / 3.2)
      const n = Math.floor(j.owed)
      j.owed -= n
      out.stream(j.x, j.y, j.z, j.dx, j.dy, j.dz, n, t, truth)
      if (r() < t * 26) {
        const s = (0.03 + r() * 0.035) * Math.min(0.7 + j.amount * 0.4, 1.5) * room(j.x, j.y, j.z)
        flash.add(
          CORE,
          j.x + bell() * 0.02,
          j.y + bell() * 0.02,
          j.z + 0.04,
          j.dx,
          j.dy,
          0,
          0.035 + r() * 0.03,
          s,
          s * 1.7,
          0.9,
          1,
          0.92,
          0.78,
          0.3,
          bell() * 0.9,
          0,
          0,
          1,
        )
      }
      light(j.x + j.dx * 0.3, j.y + j.dy * 0.3, j.z + 0.65, HOT, Math.min((0.5 + r() * 0.5) * j.amount, 0.9), 4, 9, {
        key: 500 + jobs.indexOf(j),
      })
      return
    }
    j.owed += t * (j.what === 'fire' ? 26 : 22)
    while (j.owed >= 1) {
      j.owed--
      const a = r() * 6.283,
        b = Math.abs(bell()) * 0.34
      if (j.what === 'fire') {
        smoke.add(
          FLAME,
          j.x + bell() * 0.2 * j.size,
          j.y + (0.12 + r() * 0.16) * j.size,
          j.z + bell() * 0.14 * j.size,
          bell() * 0.25,
          (0.5 + r() * 0.8) * j.size,
          0,
          0.75 + r() * 0.5,
          0.3 * j.size,
          (0.62 + r() * 0.28) * j.size,
          1.5 + bell() * 0.4,
          bell() * 0.5,
          Math.min(0.16 * j.amount, 0.3),
          ...SOOT,
          3.3 * Math.min(j.amount, 1.2),
          { flip: a > 3.14, drag: 1.1, lift: 1.7 * j.size, long: 1.35 },
        )
        if (r() < 0.7)
          sparks.add(
            j.x + bell() * 0.2 * j.size,
            j.y + r() * 0.3,
            j.z,
            bell() * 0.8,
            1.2 + r() * 2.4,
            bell() * 0.5,
            0.5 + r() * 0.8,
            0.0022,
            1.2,
            0.02,
            0.85,
            0,
            0,
            -1.2,
          )
      } else {
        const v = (1.6 + r() * 3.0) * j.size,
          k = r() * 0.16 * j.size
        smoke.add(
          WISP,
          j.x + j.dx * k + bell() * 0.03,
          j.y + j.dy * k,
          j.z + bell() * 0.06,
          (j.dx + Math.cos(a) * b) * v,
          (j.dy + Math.sin(a) * b) * v,
          (j.dz + bell() * 0.25) * v,
          0.7 + r() * 1.0,
          (0.05 + r() * 0.05) * j.size,
          (0.42 + r() * 0.62) * j.size,
          a,
          bell() * 2,
          (0.06 + r() * 0.12) * j.amount,
          ...STEAM,
          0,
          { flip: r() < 0.5, drag: 2.6, lift: 0.8, grow: 1.8, from: (r() * 4) | 0 },
        )
      }
    }
    if (j.what === 'fire')
      light(
        j.x,
        j.y + 0.4 * j.size,
        j.z + 0.4,
        [1, 0.5, 0.16],
        (1.0 + 0.4 * Math.sin(truth * 31) + r() * 0.4) * j.amount * j.size,
        6,
        5,
        { key: 500 + jobs.indexOf(j) },
      )
  }
  function whip(t: number) {
    turn += t * 320 * few
    const L = steel.line
    while (turn > 1) {
      turn--
      const k = Math.floor(r() ** 0.6 * 46) * 3,
        a = r() * 6.283,
        s = 1 + r() * 4
      sparks.add(
        L[k],
        L[k + 1],
        L[k + 2],
        ((L[k] - steel.old[k]) / t) * 0.12 + Math.cos(a) * s,
        ((L[k + 1] - steel.old[k + 1]) / t) * 0.12 + Math.sin(a) * s,
        bell() * 1.5,
        0.08 + r() * 0.25,
        0.0022,
        4,
        0.024,
        0.95,
      )
    }
    const e = 46 * 3
    trails.add(3000, L[e], L[e + 1], L[e + 2], 0.9, 0.05, 0.1, 0.6, 1.5, 0.62, 0.16)
    trails.add(3001, L[90], L[91], L[92], 0.6, 0.04, 0.09, 0.4, 0.8, 0.34, 0.12)
    light(L[e], L[e + 1] + 0.1, L[e + 2] + 0.25, FIRE, 1.0, 4, 10, { key: 3000 })
  }
  return fx
}
