import type { StageNodes } from './options.ts'
import type { Color, Vector3 } from 'three'
import L from './layout.json' with { type: 'json' }
import D from './hammer.json' with { type: 'json' }

const DROP = L.hammer.drop,
  STEP = 1 / 240,
  STEAM = D.run.steam,
  FAST = Math.sqrt(2 * STEAM * DROP)

interface HammerControls {
  at: number[]
  drop(): number
  lift(): number
  heat: number
  readonly height: number
}
interface Hammer {
  api: HammerControls
  onHit: ((power: number) => void) | null
  update(dt: number): void
  reset(): void
}
export function createHammer(
  nodes: StageNodes,
  U:
    | { uBlockAt: { value: Vector3 }; uBlockCol: { value: Vector3 } }
    | { uBlockAt: { value: Vector3 }; uBlockCol: { value: Color } },
): Hammer {
  const ram = nodes.hammer_ram,
    base = ram
      ? [ram.position.x, ram.position.y, ram.position.z]
      : [L.hammer.at[0], L.hammer.at[1] + D.die + D.billet, L.hammer.at[2]]
  const start = () => ({
    y: DROP * 0.92,
    v: 0,
    on: 'hang',
    wait: 2.2,
    top: DROP * 0.92,
    big: false,
    hold: false,
    seed: 5,
    ring: 0,
    t: 0,
    next: false,
  })
  let s = start(),
    rest = 0,
    heat = 0.7
  U.uBlockAt.value.set(base[0], base[1] - D.billet * 0.4, base[2])
  const glow = () => U.uBlockCol.value.set(1, 0.36, 0.1).multiplyScalar(1.5 * heat)
  const dice = (q: ReturnType<typeof start>) => {
    q.seed = (q.seed * 16807) % 2147483647
    return q.seed / 2147483647
  }

  function step(q: ReturnType<typeof start>, h: number) {
    q.t += h
    q.ring *= Math.exp(-5.5 * h)
    if (q.on === 'lift') {
      const left = q.top - q.y,
        max = q.big ? 2.5 : 0.85,
        want = Math.min(max, Math.sqrt(Math.max(0, left) * (q.big ? 7 : 1.6)) + 0.02)
      q.v += Math.max(-9, Math.min(q.big ? 9 : 2.6, (want - q.v) * 14)) * h
      q.y += q.v * h
      if (left < 0.004) {
        q.v = 0
        q.on = 'hang'
        q.wait = q.hold ? 1e9 : q.big ? D.run.pause : 2.0 + 1.6 * dice(q)
        q.ring = 0.5
      }
    } else if (q.on === 'hang') {
      if ((q.wait -= h) <= 0) {
        q.on = 'fall'
        q.v = 0
      }
    } else if (q.on === 'fall') {
      q.v -= STEAM * h
      q.y += q.v * h
      if (q.y <= 0) {
        const hit = -q.v
        q.y = 0
        q.ring = Math.max(q.ring, hit / FAST)
        q.v = hit * D.run.bounce
        if (q.v < 0.22) {
          q.v = 0
          q.on = 'rest'
          q.wait = q.big ? 1.6 : 1.1 + 0.9 * dice(q)
        }
        return hit
      }
    } else if ((q.wait -= h) <= 0) {
      q.on = 'lift'
      q.big = false
      q.top = DROP * (0.78 + 0.2 * dice(q))
    }
    return 0
  }
  function go(big: boolean, hold: boolean) {
    s.hold = hold
    s.big = big
    if (s.on === 'fall') {
      s.big = false
      s.next = true
    } else {
      s.on = 'lift'
      s.top = DROP
    }
  }
  const strong = (q: ReturnType<typeof start>, hit: number) => q.big && hit > FAST * 0.8

  const api = {
    at: [...base],
    drop() {
      if (s.on === 'hang' && s.hold) {
        s.hold = false
        s.big = true
        s.wait = 0.28
      } else go(true, false)
      const q = { ...s }
      let t = 0
      while (t < 12) {
        const hit = advance(q)
        t += STEP
        if (strong(q, hit)) break
      }
      return t - rest
    },
    lift() {
      go(true, true)
      const q = { ...s }
      let t = 0
      while (t < 12 && !(q.on === 'hang' && q.hold)) {
        advance(q)
        t += STEP
      }
      return t
    },
    get heat() {
      return heat
    },
    set heat(x) {
      heat = x
    },
    get height() {
      return s.y / DROP
    },
  }
  function advance(q: ReturnType<typeof start>) {
    const hit = step(q, STEP)
    if (q.next && q.on === 'rest') {
      q.next = false
      q.on = 'lift'
      q.big = true
      q.top = DROP
    }
    return hit
  }

  const out: Hammer = {
    api,
    onHit: null,
    update(dt: number) {
      rest += dt
      let n = 0
      while (rest >= STEP && n++ < 120) {
        rest -= STEP
        const hit = advance(s)
        if (hit > FAST * 0.3) {
          heat = Math.min(1, heat + (0.5 * hit) / FAST)
          out.onHit?.(Math.min(1, (hit / FAST) ** 2) * (s.big ? 1 : 0.6))
        }
      }
      if (n >= 120) rest = 0
      heat += (0.7 - heat) * (1 - Math.exp(-dt * 1.4))
      glow()
      if (ram) {
        const w = s.t * 6.2832
        ram.position.y =
          base[1] +
          Math.max(
            0,
            s.y +
              (s.on === 'rest' || s.on === 'fall' ? 0.004 : 0.0025) * s.ring * Math.abs(Math.sin(w * 13)) +
              (s.on === 'hang' ? 0.0015 * Math.sin(w * 3.1) * Math.sin(w * 0.7) - 0.0015 : 0),
          )
      }
    },
    reset() {
      s = start()
      rest = 0
      heat = 0.7
      glow()
      if (ram) ram.position.y = base[1] + s.y
    },
  }
  out.reset()
  return out
}
