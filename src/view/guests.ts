import type { Scene, WebGLRenderer } from 'three'
import type { Guest } from '../game/floor.ts'
import type { Stage } from '../stage/index.ts'
import type { createFx } from '../fx/index.ts'
type Fx = ReturnType<typeof createFx>
import type { CastMember, FighterBody } from '../fighter/cast.ts'
import type { Vec3 } from '../math.ts'
import { pictures } from './resources.ts'
import { ashAt } from './skills.ts'
import { walk, settle } from './roam.ts'

const SPARE = 2

type Visitor = Pick<Guest, 'id' | 'kit' | 'shadow' | 'trace'>
interface Puppet {
  id: string
  anim: Pick<CastMember['anim'], 'cut'>
  body: Pick<FighterBody, 'group' | 'where' | 'dispose' | 'reset'>
}
interface Actor<P extends Puppet> extends Visitor {
  h: P | null
  row: number
  leaves?: boolean
  failed?: boolean
  over?: boolean
}
interface GuestOptions<P extends Puppet> {
  gl: Pick<WebGLRenderer, 'initTexture'>
  scene: Pick<Scene, 'add' | 'remove'>
  load(kit: string): Promise<P>
  dress(bodies: P['body'][], wanted: () => boolean): Promise<void>
  light?(): Pick<Stage, 'field' | 'steel'> & Pick<Fx, 'flashes'>
  most: number
}

export interface Guests<P extends Puppet = CastMember> {
  live: Map<string, Actor<P>>
  most: number
  update(list: Visitor[], dt: number, real: number): void
  head(g: Pick<Visitor, 'id' | 'trace'>): Vec3
  shown(id: string): boolean
  clear(): void
  drop(): void
}
export function createGuests(options: GuestOptions<CastMember>): Guests {
  const { light } = options
  return guestPool(options, {
    settle,
    prepare(h) {
      h.body.craft?.reset()
      if ('mirror' in h.body) h.body.mirror(false)
    },
    draw(h, { shadow, trace }, dt, real) {
      const { a, df, f } = shadow
      walk(h, trace.now, f, { a, df: df || real * 60, dt, real, foe: shadow.foe })
      h.body.craft?.ash(ashAt(f, f.pf + (f.f - f.pf) * a), 1)
      if ('watch' in h.body) h.body.watch(null)
      h.body.update(dt, real)
      if (light) h.body.light?.(light())
    },
  })
}
interface Performance<P extends Puppet> {
  settle(actor: P): void
  prepare(actor: P): void
  draw(actor: P, visitor: Visitor, dt: number, real: number): void
}
export function guestPool<P extends Puppet>(
  { gl, scene, load, dress, most }: GuestOptions<P>,
  actions: Performance<P>,
): Guests<P> {
  const live = new Map<string, Actor<P>>(),
    spare: P[] = [],
    breath = () => new Promise<void>((go) => setTimeout(go, 12))
  let busy: Promise<void> | null = null,
    broken = 0,
    age = 0
  const leave = (h: P) => {
    actions.settle(h)
    scene.remove(h.body.group)
    if (spare.push(h) > (most > 1 ? SPARE : 0)) spare.shift()?.body.dispose()
  }
  function free(g: Actor<P>) {
    live.delete(g.id)
    if (g.h) leave(g.h)
    g.h = null
  }

  function bring(g: Actor<P>) {
    const at = spare.findIndex((h) => h.id === g.kit)
    if (at >= 0) return place(g, spare.splice(at, 1)[0])
    if (busy) return
    const wanted = () => live.get(g.id) === g && !g.h,
      born = age
    busy = (async () => {
      const h = await load(g.kit)
      await feed(h, wanted)
      try {
        if (wanted()) await dress([h.body], wanted)
      } catch (e) {
        console.warn('guest', e)
      }
      if (wanted()) place(g, h)
      else if (born === age) leave(h)
      else h.body.dispose()
    })()
      .catch((e) => {
        broken++
        g.failed = true
        console.warn('guest', e)
      })
      .finally(() => {
        busy = null
      })
  }
  async function feed(h: P, wanted: () => boolean) {
    for (const t of pictures([h.body.group], 'hall')) {
      if (!wanted()) return
      try {
        gl.initTexture(t)
      } catch {}
      await breath()
    }
  }
  function place(g: Actor<P>, h: P) {
    g.h = h
    h.id ??= g.kit
    h.anim.cut()
    h.body.reset()
    actions.prepare(h)
    h.body.group.visible = true
    Object.assign(h, { seen: false, face: 0, clock: g.row * 47 + 13, cycle: 0, stateKey: '', roams: null })
    g.shadow.drop()
    scene.add(h.body.group)
  }

  return {
    live,
    get most() {
      return most
    },
    set most(n) {
      most = n
    },
    update(list, dt: number, real: number) {
      const here = new Set(list.map((p) => p.id))
      let room = most
      for (const g of [...live.values()]) {
        if (here.has(g.id) && !g.over) {
          if (room-- > 0) continue
          g.over = true
          if (g.h) g.shadow = g.shadow.ghost()
        }
        if (!g.h || g.shadow.gone) free(g)
        else if (!g.leaves) {
          g.leaves = true
          g.shadow.leap()
        }
      }
      for (const p of list) {
        const g = live.get(p.id)
        if (g && !g.over && g.shadow !== p.shadow) {
          if (g.kit !== p.kit) free(g)
          else {
            if (g.leaves && g.h) p.shadow.drop(Math.max(g.shadow.f.y, 0.01))
            g.leaves = false
            g.shadow = p.shadow
            g.trace = p.trace
          }
        }
        if (live.has(p.id) || live.size >= most || broken > 3) continue
        live.set(p.id, { ...p, row: live.size, h: null })
      }
      for (const g of live.values())
        if (g.h) {
          if (g.leaves) g.shadow.step(real)
          actions.draw(g.h, g, dt, real)
        } else if (!g.failed && !busy) bring(g)
    },
    head(g) {
      const h = live.get(g.id)?.h,
        m = g.trace.now
      if (!h) return [m.x, m.y + 2.05, m.z]
      const p = h.body.where('head')
      return p ? [p[0], p[1] + 0.4, p[2]] : [m.x, m.y + 2.05, m.z]
    },
    shown: (id: string) => !!live.get(id)?.h,
    clear() {
      for (const g of [...live.values()]) free(g)
      broken = 0
    },
    drop() {
      age++
      this.clear()
      for (const h of spare.splice(0)) h.body.dispose()
    },
  }
}
