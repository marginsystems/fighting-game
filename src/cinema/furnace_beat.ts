import { clamp, lerp, smooth, smoother } from '../math.ts'

export const BEAT = { up: 36, grab: 50, top: 84, pour: 100, back: 196, knock: 250, roar: 276, burst: 322 }

export function heave(t: number): number {
  const u = clamp((t - BEAT.grab - 2) / (BEAT.top - BEAT.grab - 2)),
    v = 1 - (1 - u) ** 1.5,
    rise = lerp(smoother(u), v * v * (3 - 2 * v), 0.6),
    after = clamp((t - BEAT.top + 6) / 18)
  return rise - 0.08 * (0.5 - 0.5 * Math.cos(after * Math.PI))
}

interface Knock {
  draw: number
  hit: number
  back: number
}
export function knockAt(t: number): Knock {
  const d = t - BEAT.knock,
    go = clamp((d + 6) / 6),
    out = clamp((d - 1) / 15)
  return {
    draw: smooth(-32, -11, d) * (1 - smooth(-7, 0, d)),
    hit: d < 0 ? go * go : (1 - out) ** 2.2,
    back: d < 0 ? 0 : Math.exp(-d / 8) * Math.sin((d / 20) * Math.PI * 2),
  }
}
export function rock(t: number): number {
  const d = t - BEAT.knock - 1,
    e = t - (BEAT.burst - 30),
    hit = d > 0 ? 0.02 * Math.exp(-d / 9) * (0.6 + 0.4 * Math.cos(d * 0.5)) * smooth(0, 3, d) * smooth(40, 25, d) : 0,
    hum = e > 0 && t < BEAT.burst ? 0.004 * smooth(0, 30, e) * Math.sin(e * 2.3) : 0
  return hit + hum
}
