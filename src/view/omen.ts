import type { Object3D } from 'three'
import type { RecordedMember } from '../fighter/cast.ts'
import type { Fighter } from '../sim/fighter.ts'
import { Echoes, type Echo } from './echo.ts'
import { Poser } from './poser.ts'

export class Omen {
  readonly of: RecordedMember
  private readonly echoes: Echoes
  private readonly poser: Poser
  private count = -1
  private shown: Echo | null = null
  constructor(of: RecordedMember, scene: Object3D) {
    this.of = of
    this.echoes = new Echoes(of.body, scene, 1, [1, 0.24, 0.1])
    this.poser = new Poser(of)
  }
  watch(seer: Fighter, foe: Fighter): void {
    const d = foe.state === 'attack' ? foe.def : null,
      hit = d?.hits[0]
    if (this.shown && (!d || foe.stall > 0 || foe.count !== this.count || (hit && foe.f > hit.to + 2))) this.drop()
    if (!d || !hit || foe.stall > 0 || foe.count === this.count || foe.f >= hit.from) return
    const known = seer.learned.includes(d.id.replace('+', ''))
    if (!known) return
    this.count = foe.count
    if (foe.air || d.air || d.grab || hit.cinema || Math.abs(foe.x - seer.x) > 3.2 || !this.poser.has(d.clip)) return
    let ahead = 0
    for (const [a, b, v] of d.drive ?? []) ahead += (Math.max(0, Math.min(b, hit.from) - Math.max(a, foe.f)) / 60) * v
    ahead = Math.min(ahead + (d.step ?? 0) * 0.5, Math.max(0, Math.abs(foe.x - seer.x) - (d.near ?? 0.8)))
    this.shown = this.echoes.leave(
      { stay: true, life: 0.22, alpha: 0.85, fill: 0.4, heat: 0.8, dx: foe.face * ahead, dz: 0.04 },
      this.poser.set(d.clip, hit.from + 1, this.of.body.side, this.of.anim.lane),
    )
  }
  drop(now = false): void {
    if (now) this.shown?.hide()
    else this.shown?.release()
    this.shown = null
  }
  update(dt: number, real: number, hidden: boolean): void {
    this.echoes.update(dt, real, hidden)
  }
  clear(): void {
    this.shown = null
    this.count = -1
    this.echoes.clear()
  }
  dispose(): void {
    this.echoes.dispose()
  }
}
