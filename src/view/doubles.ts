import type { RecordedMember } from '../fighter/cast.ts'
import type { Seer } from '../fx/foresight.ts'
import type { Echo, Echoes, Leave } from './echo.ts'
import { Poser } from './poser.ts'
import { FIGHTERS } from '../sim/moves.ts'
import { smooth } from '../math.ts'

interface Part {
  clip: string
  turn: number
  late: number
}
const PARTS: Record<string, Part[]> = {
  T2: [{ clip: 'B', turn: 160, late: 4 }],
  T3: [{ clip: 'C', turn: 150, late: 5 }],
  T4: [{ clip: 'AA', turn: 165, late: 4 }],
  T5: [{ clip: 'dC', turn: 155, late: 5 }],
  T6: [{ clip: 'C', turn: 150, late: 0 }],
}
const LEAD = 9

interface Double {
  echo: Echo
  clip: string
  limb: string
  t: number
  hit: number
  turn: number
  reach: number
  struck: boolean
  last: boolean
}

export class Doubles {
  private readonly poser: Poser
  private readonly echoes: Echoes
  private readonly live: Double[] = []
  private count = -1
  constructor(of: RecordedMember, echoes: Echoes) {
    this.poser = new Poser(of)
    this.echoes = echoes
  }
  private spawn(part: Part, wait: number, last: boolean): void {
    const hit = FIGHTERS.grok.moves[part.clip]?.hits[0]?.from
    if (!hit || !this.poser.has(part.clip)) return
    const limb = this.poser.of.anim.clips[part.clip].strikes[0] ?? 'RightHand'
    this.poser.set(part.clip, hit + 1, 1)
    const reach = this.poser.at(limb)[0]
    const echo = this.echoes.leave(
      { stay: true, life: 0.3, alpha: 0.85, fill: 0.32, heat: 0.45 },
      this.poser.set(part.clip, Math.max(0, hit - wait), 1),
    )
    this.live.push({ echo, clip: part.clip, limb, t: hit - wait, hit, turn: part.turn, reach, struck: false, last })
  }
  stand(clip: string, t: number, x: number, z: number, turn: number, how: Leave): Echo {
    const echo = this.echoes.leave(how, this.poser.set(clip, t, 1))
    echo.place(x, z, turn)
    return echo
  }
  follow(s: Seer, dt: number): void {
    const parts = s.move ? PARTS[s.move] : undefined
    if (parts && s.count !== this.count) {
      this.count = s.count
      for (const d of this.live) d.echo.release()
      for (const p of parts) this.spawn(p, Math.max(LEAD * 0.5, s.hit - s.t) + p.late, s.move === 'T6')
    }
    const foe = s.foe('chest')
    for (let i = this.live.length - 1; i >= 0; i--) {
      const d = this.live[i]
      if (!d.echo.on || !d.echo.stay || d.echo.broken) {
        this.live.splice(i, 1)
        continue
      }
      if (!foe || (!s.super && !d.struck)) {
        d.echo.release()
        continue
      }
      if (d.last && !d.struck && s.move === 'T6') d.t = d.hit - Math.max(0.5, s.hit - s.t)
      else d.t += dt * 60 * (d.struck ? 0.5 : 1)
      if (!d.struck && d.t >= d.hit) {
        d.struck = true
        d.echo.heat = 0.7
      }
      if (d.struck && d.t > d.hit + (d.last ? 30 : 5)) d.echo.release()
      d.echo.wear(this.poser.set(d.clip, Math.max(0, d.t), 1))
      const a = (-(d.turn * Math.PI) / 180) * s.dir + (s.dir < 0 ? Math.PI : 0),
        come = 1 - smooth(d.hit - LEAD - 4, d.hit, d.t),
        far = d.reach + 0.1 + come * 0.5
      d.echo.place(foe[0] - Math.cos(a) * far, foe[2] + Math.sin(a) * far, a)
      d.echo.show(1 - come * 0.8)
    }
  }
  burst(): void {
    for (const d of this.live) {
      if (!d.echo.on || !d.echo.stay) continue
      d.echo.life = 0.2
      d.echo.release()
    }
    this.live.length = 0
  }
  clear(): void {
    this.live.length = 0
    this.count = -1
  }
}
