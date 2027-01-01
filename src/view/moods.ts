import type { Events } from '../events.ts'
import type { Match } from '../sim/match.ts'
import type { CastMember } from '../fighter/cast.ts'
import type { Face } from '../fighter/shared/face.ts'
import type { SceneOverrides } from '../cinema/overrides.ts'

export class Moods {
  declare out: boolean[]
  declare wake: number[]
  declare readonly cast: CastMember[]
  constructor(cast: CastMember[]) {
    this.cast = cast
    this.clear()
  }
  act(i: number): Face | null {
    const { body } = this.cast[i]
    if (!('act' in body)) return null
    const face = body.act
    return face && typeof face.stay === 'function' ? face : null
  }
  clear(): void {
    this.out = [false, false]
    this.wake = [0, 0]
  }
  listen(events: Events): void {
    events.on('swing', (e) => {
      const a = this.act(e.side)
      if (!a) return
      if (e.special || e.level === 'heavy' || e.level === 'crush') a.react('shout', 0.92, 0.42)
      else a.react('effort', 0.9, 0.24)
    })
    events.on('hit', (e) => {
      if (e.scene && e.by !== undefined) this.act(e.by)?.react('shout', e.last ? 1 : 0.8, e.last ? 0.5 : 0.26)
    })
    events.on('super', (e) => {
      const a = this.act(e.side)
      if (a) {
        a.flash = null
        a.set('shut')
        this.wake[e.side] = 0.3
      }
    })
    events.on('throw', (e) => {
      this.act(e.side)?.react('effort', 1, 0.5)
      this.act(1 - e.side)?.react('fear', 0.9, 0.5)
    })
    events.on('parry', (e) => this.act(e.side)?.react('shout', 0.6, 0.3))
    events.on('block', (e) => this.act(e.side)?.flinch(0.35))
  }
  update(m: Match, over: SceneOverrides, real: number): void {
    for (let i = 0; i < 2; i++) {
      const a = this.act(i),
        f = m.f[i]
      if (!a) continue
      if (this.wake[i] > 0 && (this.wake[i] -= real) <= 0 && a.mood === 'shut') a.set('rage')
      if (over[i]) continue
      const s = f.state,
        left = f.hp / (f.max || 1),
        gone = f.hp <= 0 || s === 'daze'
      if (
        gone !== this.out[i] ||
        (a.mood === 'rage' && this.wake[i] <= 0 && s !== 'attack') ||
        (gone && a.mood !== 'ko')
      ) {
        this.out[i] = gone
        if (gone) a.set('ko', s === 'daze' ? 0.72 : 1)
        else a.set('neutral')
      }
      if (s === 'float' || s === 'wall' || s === 'hit') a.stay('pain', 0.8)
      else if (s === 'down') a.stay('pain', 0.5)
      else if (s === 'guard' || s === 'rise' || s === 'attack') a.stay('effort', 0.75)
      else if (left < 0.32) a.stay('weary', 1)
      else a.stay('focus', 1)
    }
  }
}
