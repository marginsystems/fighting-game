import { isMesh } from '../src/geometry.ts'
import { isRecord } from '../src/data.ts'
import type { World } from '../src/view/world.ts'
import type { Game } from '../src/game/game.ts'
import type { Match } from '../src/sim/match.ts'
import type { LiveShot } from '../src/sim/types.ts'
import type { Pose, ClipDraft } from '../src/anim/pose.ts'
interface FirePage {
  game: Game
  world: World
  place(this: void, a: number, b: number, gap: number, at: number): Match
  film(this: void, n: number, show: number): void
  held: number[]
}
type Program = NonNullable<World['gl']['info']['programs']>[number]
interface Arms {
  hip: Pose
  out: Pose
}
interface Throw {
  gap?: number
  at?: number
  hot?: boolean
  both?: boolean | 'hot'
  clean?: boolean
}
import { Clip } from '../src/anim/clip.ts'
import { FREE } from '../src/sim/moves.ts'
import { beginMove } from '../src/sim/attack.ts'
import { IN } from '../src/sim/limits.ts'

const SHOT = { at: 20, x: 0.7, y: 1.15, v: 5.6, r: 0.26, life: 1.6, look: 'fire' },
  HOT = { ...SHOT, v: 7.2, r: 0.34 }
const ARMS: Record<string, Arms> = {
  sable: {
    hip: { aL: [0.73, -22.4, 131, 40], aR: [0.74, -54, 125, 40] },
    out: { aL: [0.77, -7.3, 20.8, 40], aR: [0.85, -23.4, -8.5, 40] },
  },
  mako: {
    hip: { aL: [0.86, -33.5, 140, 40], aR: [0.94, -63.7, 106.7, 40] },
    out: { aL: [0.79, -25.4, 31, 40], aR: [0.92, -37.7, -18.6, 40] },
  },
}
const HIP: Pose = {
    root: [-0.08, -0.2, 0],
    turn: [74, 6, 0],
    waist: [10, 6, 0],
    chest: [12, 6, 0],
    neck: [-14, -4, 0],
    head: [-14, 4, 0],
    hL: ['half', 0, -20, 0],
    hR: ['half', 0, -20, 0],
  },
  OUT: Pose = {
    root: [0.1, -0.16, 0],
    turn: [30, 14, 0],
    waist: [-10, 6, 0],
    chest: [-10, 6, 0],
    neck: [8, -10, 0],
    head: [10, 0, 0],
    hL: ['flat', 0, -60, 0],
    hR: ['flat', 0, -60, 0],
  }
const clip = (a: Arms): ClipDraft => ({
  keys: [
    [8, { ...HIP, ...a.hip }, 'out'],
    [16, { root: [-0.11, -0.23, 0] }, 'io'],
    [20, { ...OUT, ...a.out }, 'snap'],
    [32, { root: [0.08, -0.15, 0] }, 'io'],
    [46, { from: 'stance' }, 'io'],
  ],
})

interface FireStats {
  all: number
  programs: number
  fresh: string[]
  fx: string
  warp: boolean
}
interface FireBench {
  throwFire(who?: string, options?: Throw): 'fire' | 'fireHot'
  guard(i: number, on?: boolean): number
  shoot(options?: Partial<LiveShot> & { by?: number }): number
  calls(): FireStats
}
export function fireBench({ game, world, place, film, held }: FirePage): FireBench {
  let known: Set<Program> | null = null
  const give = () =>
    game.match.f.forEach((f, i) => {
      const d = FREE.sable.moves.S,
        h = world.cast[i],
        moves = f.d.moves
      for (const [id, shot, hot] of [
        ['fire', SHOT, false],
        ['fireHot', HOT, true],
      ] satisfies [string, typeof SHOT, boolean][])
        moves[id] ||= {
          ...d,
          clip: 'fire',
          name: 'FIRE',
          total: 46,
          pace: [],
          hot,
          shots: [{ ...d.shots[0], ...shot }],
        }
      if (!h.mocap) h.anim.clips.fire ||= new Clip({ name: 'fire', ...clip(ARMS[h.who]) }, h.anim.poses)
    })
  const side = (who: string) => world.cast.findIndex((h) => h.who === who)
  const whose = (p: Program) => {
    const names = new Set<string>()
    world.scene.traverse((o) => {
      for (const m of [isMesh(o) ? o.material : null, o.customDepthMaterial, o.customDistanceMaterial].flat()) {
        if (!m) continue
        const props = world.gl.properties.get(m)
        if (isRecord(props) && props.programs instanceof Map && [...props.programs.values()].includes(p))
          names.add(o.name || o.parent?.name || m.type)
      }
    })
    return (
      [...names].slice(0, 4).join('+') || `${p.name} ${'type' in p ? String(p.type) : 'program'} ${p.cacheKey.length}`
    )
  }
  return {
    throwFire(who = 'sable', { gap = 3.4, at = 0, hot = false, both = false, clean = true }: Throw = {}) {
      if (clean) world.fx.clear(true)
      const m = place(0, 0, gap, at),
        i = side(who),
        id = hot ? 'fireHot' : 'fire'
      if (i < 0) throw new Error('Not in the fight: ' + who)
      give()
      beginMove(m, m.f[i], id)
      if (both) beginMove(m, m.f[1 - i], both === 'hot' ? 'fireHot' : 'fire')
      return id
    },
    guard(i: number, on = true) {
      held[i] = on ? (game.match.f[i].face > 0 ? IN.L : IN.R) : 0
      return held[i]
    },
    shoot({ x = -1, y = 1.15, dir = 1, by = 0, hot = false, ...more }: Partial<LiveShot> & { by?: number } = {}) {
      const m = game.match,
        d = FREE.sable.moves.S.shots[0],
        s: LiveShot = {
          ...d,
          ...(hot ? HOT : SHOT),
          side: by,
          who: m.f[by].who,
          hot,
          x,
          prevX: x,
          y,
          dir,
          t: 0,
          id: m.next++,
          ...more,
        }
      m.shots.push(s)
      return s.id
    },
    calls() {
      const n = world.gl.info
      const reset = n.autoReset
      n.autoReset = false
      let all: number
      try {
        n.reset()
        film(1, 1)
        all = n.render.calls
      } finally {
        n.autoReset = reset
      }
      const fx: string[] = [],
        programs = n.programs ?? []
      const was = known,
        fresh = was ? programs.filter((p) => !was.has(p)).map(whose) : []
      known = new Set(programs)
      world.fx.group.traverse((o) => {
        if (isMesh(o) && o.visible) fx.push(o.name.replace('fx ', ''))
      })
      return {
        all,
        programs: programs.length,
        fresh,
        fx: fx.join(' '),
        warp: world.fx.warp.children.some((o) => o.visible),
      }
    },
  }
}
