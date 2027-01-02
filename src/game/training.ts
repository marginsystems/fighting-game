import type { Fighter } from '../sim/fighter.ts'
import type { Match } from '../sim/match.ts'
import type { Training } from '../ui/contracts.ts'
import { dice } from '../math.ts'
import { allBoxes } from '../sim/boxes.ts'
import { IN } from '../sim/limits.ts'
import { createAI } from './ai.ts'

const SIDES = IN.L | IN.R,
  LONGEST = 600,
  BREATH = 50,
  PATIENCE = 45,
  NEAR = 3

interface TrainingPartner {
  level: number
  does: Training['dummy']
  guard: Training['guard']
  readonly tape: readonly number[]
  reset(): void
  again(): void
  record(keys: number, face: number): boolean
  erase(): void
  read(me: Fighter, foe: Fighter, m: Match): number
}
const back = (f: Fighter) => (f.face > 0 ? IN.L : IN.R),
  turned = (keys: number, face: number) =>
    face > 0 || !(keys & SIDES) ? keys : (keys & ~SIDES) | (keys & IN.L ? IN.R : 0) | (keys & IN.R ? IN.L : 0)

export function createPartner(seed = 3): TrainingPartner {
  let hurt = -99,
    t = 0,
    at = 0,
    rest = BREATH,
    blow = -1,
    holds = false,
    roll = dice(seed),
    fighter = createAI({ seed, level: 3 })
  const tape: number[] = []

  function guards(me: Fighter, foe: Fighter, m: Match) {
    if (partner.guard === 'never') return 0
    if (partner.guard === 'after' && !(hurt > 0 && t - hurt < PATIENCE)) return 0
    const height = coming(foe, m, me)
    if (!height) return 0
    if (partner.guard === 'mixed') {
      if (me.free && foe.count !== blow) {
        blow = foe.count
        holds = roll() < 0.5
      }
      if (!holds) return 0
    }
    me.input |= back(me)
    return back(me) | (height === 'low' || (partner.does === 'crouch' && height !== 'over') ? IN.D : 0)
  }
  function grabs(me: Fighter, foe: Fighter) {
    if (me.state === 'attack' || !me.free) return 0
    if (rest-- > 0) return 0
    if (Math.abs(foe.x - me.x) > me.d.throwReach - 0.06) return me.face > 0 ? IN.R : IN.L
    rest = BREATH + Math.floor(roll() * 70)
    return IN.G
  }
  const partner: TrainingPartner = {
    level: 0,
    does: 'stand',
    guard: 'never',
    tape,
    reset() {
      hurt = -99
      t = 0
      blow = -1
      roll = dice(seed)
      fighter = createAI({ seed, level: 3 })
      partner.again()
    },
    again() {
      at = 0
      rest = BREATH
    },
    record(keys, face) {
      if (tape.length < LONGEST) tape.push(turned(keys, face))
      return tape.length < LONGEST
    },
    erase() {
      tape.length = 0
    },
    read(me, foe, m) {
      t++
      if (['hit', 'float', 'down', 'rise'].includes(me.state)) hurt = t
      const { does } = partner
      if (does === 'fight') return fighter.read(me, foe, m)
      if (does === 'replay' && tape.length) {
        if (at >= tape.length + PATIENCE) at = 0
        return turned(tape[at++] ?? 0, me.face)
      }
      const guard = guards(me, foe, m)
      if (guard) return guard
      if (does === 'crouch') return IN.D
      if (does === 'jump') return me.free && me.f > 24 ? IN.U : 0
      return does === 'throw' ? grabs(me, foe) : 0
    },
  }
  return partner
}
function coming(foe: Fighter, m: Match, me: Fighter): string {
  const d = foe.def,
    h = Math.abs(foe.x - me.x) < NEAR ? d?.hits.find((e) => e.to >= foe.f) : undefined
  if (h) return h.level ?? 'mid'
  const shot = m.shots.find((s) => s.side !== me.side && Math.abs(s.x - me.x) < NEAR)
  if (shot) return shot.level ?? 'mid'
  return foe.state === 'attack' && d?.shots.length
    ? (d.shots[0].level ?? 'mid')
    : me.state === 'guard' && me.stun > 0
      ? 'mid'
      : ''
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
