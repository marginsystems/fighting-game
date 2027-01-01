import type { CinemaWorld } from './scene.ts'
import type { Span } from '../sim/types.ts'
import { isRecord } from '../data.ts'

interface Spectator {
  x: number
  y: number
  z: number
}

function spectator(value: unknown): value is Spectator {
  return isRecord(value) && typeof value.x === 'number' && typeof value.y === 'number' && typeof value.z === 'number'
}

export function clearing(world: CinemaWorld, [x0, x1]: Span, [z0, z1]: Span): () => void {
  const gone: Spectator[] = []
  world.stage.group?.traverse?.((o) => {
    const crowd: unknown = o.userData.crowd
    if (gone.length || !isRecord(crowd) || !Array.isArray(crowd.people)) return
    for (const m of crowd.people) {
      if (spectator(m) && m.x > x0 && m.x < x1 && m.z > z0 && m.z < z1) {
        gone.push(m)
        m.y -= 60
      }
    }
  })
  return () => {
    for (const m of gone.splice(0)) m.y += 60
  }
}
