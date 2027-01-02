import type { Fighter } from '../sim/fighter.ts'
import type { Match } from '../sim/match.ts'
import { allBoxes } from '../sim/boxes.ts'
import { IN } from '../sim/limits.ts'
import { createAI } from './ai.ts'

const PARTNER = ['stand', 'crouch', 'jump', 'block', 'after', 'fight']

interface TrainingPartner {
  level: number
  does: string
  reset(): void
  read(me: Fighter, foe: Fighter, m: Match): number
}
export function createPartner(seed = 3): TrainingPartner {
  let does = 'stand',
    hurt = -99,
    t = 0,
    fighter = createAI({ seed, level: 3 })
  return {
    level: 0,
    get does() {
      return does
    },
    set does(v: string) {
      if (PARTNER.includes(v)) does = v
    },
    reset() {
      hurt = -99
      t = 0
      fighter = createAI({ seed, level: 3 })
    },
    read(me: Fighter, foe: Fighter, m: Match) {
      t++
      if (me.state === 'hit' || me.state === 'float' || me.state === 'down' || me.state === 'rise') hurt = t
      if (does === 'fight') return fighter.read(me, foe, m)
      if (does === 'crouch') return IN.D
      if (does === 'jump') return me.free && me.f > 24 ? IN.U : 0
      if (does === 'block' || (does === 'after' && t - hurt < 45 && hurt > 0))
        return (me.face > 0 ? IN.L : IN.R) | (low(foe, m, me) ? IN.D : 0)
      return 0
    },
  }
}
function low(foe: Fighter, m: Match, me: Fighter) {
  const d = foe.def,
    h = d?.hits.find((e) => e.to >= foe.f)
  if (h) return h.level === 'low'
  return m.shots.some((s) => s.side !== me.side && s.level === 'low')
}

const LOOK = {
  hurt: ['rgba(214,226,232,.10)', 'rgba(224,234,240,.55)'],
  hits: ['rgba(255,86,24,.26)', 'rgba(255,146,82,.95)'],
  grab: ['rgba(255,255,255,.16)', 'rgba(255,255,255,.9)'],
}
interface TrainingBoxes {
  on: boolean
  draw(m: Match): void
}
export function createBoxes(toScreen: (x: number, y: number) => number[], doc = globalThis.document): TrainingBoxes {
  let c: HTMLCanvasElement | null = null,
    g: CanvasRenderingContext2D | null = null,
    on = false
  return {
    get on() {
      return on
    },
    set on(v: boolean) {
      on = !!v
      if (on && !c && doc) {
        c = doc.createElement('canvas')
        c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:1'
        doc.body.append(c)
        g = c.getContext('2d')
      }
      if (c) c.style.display = on ? 'block' : 'none'
    },
    draw(m: Match) {
      const ink = g
      if (!on || !ink || !c) return
      const w = globalThis.innerWidth,
        h = globalThis.innerHeight,
        r = Math.min(globalThis.devicePixelRatio || 1, 2)
      if (c.width !== Math.round(w * r) || c.height !== Math.round(h * r)) {
        c.width = Math.round(w * r)
        c.height = Math.round(h * r)
      }
      ink.setTransform(r, 0, 0, r, 0, 0)
      ink.clearRect(0, 0, w, h)
      ink.lineWidth = 1
      const box = (b: readonly number[] | null, [fill, line]: string[]) => {
        if (!b) return
        const [x0, y0] = toScreen(b[0], b[1]),
          [x1, y1] = toScreen(b[2], b[3])
        ink.fillStyle = fill
        ink.strokeStyle = line
        ink.beginPath()
        ink.rect(Math.min(x0, x1) * w, (1 - Math.max(y0, y1)) * h, Math.abs(x1 - x0) * w, Math.abs(y1 - y0) * h)
        ink.fill()
        ink.stroke()
      }
      for (const i of [0, 1]) {
        const b = allBoxes(m, i)
        box(b.hurt, LOOK.hurt)
        b.hits.forEach((x) => box(x, LOOK.hits))
        b.shots.forEach((x) => box(x, LOOK.hits))
        box(b.grab, LOOK.grab)
      }
    },
  }
}
