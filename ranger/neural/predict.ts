import { clamp } from '../../src/math.ts'
import json from './motion.json' with { type: 'json' }

const ACTIONS = [
  'advancelead',
  'advancerear',
  'advanceback',
  'retreatlead',
  'retreatrear',
  'retreatback',
  'frontKick',
  'roundKick',
  'short',
  'turn',
  'cover',
] as const
export type Action = (typeof ACTIONS)[number]

interface Layer {
  weights: number[][]
  bias: number[]
}

const layers = (parts: (number[] | number[][])[]): Layer[] => {
  const out: Layer[] = []
  for (let i = 0; i < parts.length; i += 2) {
    const weights = parts[i].filter((row) => Array.isArray(row)),
      bias = parts[i + 1].filter((value) => typeof value === 'number')
    if (!weights.length || weights.some((row) => row.length !== bias.length)) throw Error(`motion.json: layer ${i / 2}`)
    out.push({ weights, bias })
  }
  return out
}
if (json.actions.join() !== ACTIONS.join()) throw Error('motion.json was made for other actions')
const PHASE = layers(json.phase),
  BRIDGE = layers(json.bridge)

function predict(network: Layer[], input: number[]): number[] {
  let x = input
  network.forEach(({ weights, bias }, i) => {
    const z = bias.slice()
    for (let j = 0; j < x.length; j++) {
      const a = x[j],
        r = weights[j]
      for (let k = 0; k < z.length; k++) z[k] += a * r[k]
    }
    x = i + 1 === network.length ? z : z.map(Math.tanh)
  })
  return x
}

export function phase(action: Action, at: number): number[] {
  const t = clamp(at),
    a = t * Math.PI
  return predict(PHASE, [
    ...ACTIONS.map((name) => (name === action ? 1 : 0)),
    2 * t - 1,
    Math.sin(a),
    Math.cos(a),
    Math.sin(2 * a),
    Math.cos(2 * a),
  ])
}

export function momentum(
  previous: ArrayLike<number> | null | undefined,
  current: ArrayLike<number>,
  goal: ArrayLike<number>,
  duration: number,
  df: number,
): number {
  if (!previous || df <= 0) return 0
  let along = 0,
    norm = 0
  for (let i = 0; i < current.length; i++) {
    const d = goal[i] - current[i]
    along += (current[i] - previous[i]) * d
    norm += d * d
  }
  return norm < 1e-7 ? 0 : clamp((along * duration) / (df * norm), -1, 3)
}

export function bridge(u: number, speed: number): number {
  if (u <= 0 || u >= 1) return clamp(u)
  const [r] = predict(BRIDGE, [2 * u - 1, (clamp(speed, -1, 3) - 1) / 2])
  return clamp(u + u * (1 - u) * r)
}

const endpoints = new Map<Action, [start: number, end: number]>()
export function transfer(action: Action, t: number, quick = false): number {
  if (t <= 0 || t >= 1) return clamp(t)
  const ends = endpoints.get(action) ?? [phase(action, 0)[0], phase(action, 1)[0]]
  endpoints.set(action, ends)
  const [a, b] = ends
  const displacement = clamp((phase(action, t)[0] - a) / (b - a))
  const gain = quick ? 0.25 : 0.82
  return gain * displacement + (1 - gain) * t
}
