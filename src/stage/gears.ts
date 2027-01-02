import type { StageNodes } from './options.ts'
import L from './layout.json' with { type: 'json' }
import D from './gears.json' with { type: 'json' }

const G = L.gears,
  A = G.list[0],
  TURN = D.run.turn,
  RADIUS = (A.teeth * A.module) / 2
const ratio = (g: typeof A | undefined) => {
  if (!g) throw new Error('A gear shaft is missing')
  return (g.turn * A.turn * A.teeth) / g.teeth
}

interface GearsControls {
  at: number[]
  spin(to?: number): void
  jam(): void
  readonly speed: number
  readonly jammed: boolean
  readonly strain: number
  readonly feed: number
}
interface Gears {
  api: GearsControls
  update(dt: number): void
  reset(): void
}
export function createGears(nodes: StageNodes): Gears {
  const parts = G.list.map((g, i) => ({
    node: nodes[g.name],
    k: ratio(g),
    slack: i ? (D.run.rattle * A.teeth) / g.teeth : 0,
    beat: 23 + 8 * i,
    base: 0,
  }))
  parts.push({
    node: nodes.wheel,
    k: ratio(G.list.find((g) => g.name === D.wheel.shaft)),
    slack: D.run.rattle * 0.7,
    beat: 13,
    base: 0,
  })
  const live = parts.filter((p) => p.node)
  for (const p of live) p.base = p.node.rotation.z
  let angle = 0,
    speed = 1,
    want = 1,
    jam: { t: number; at: number; v: number; way: number; pull: number; dice: number } | null = null,
    time = 0,
    shake = 0

  const load = () =>
    1 +
    0.05 * Math.sin(angle + 0.6) +
    0.028 * Math.sin(angle * ratio(G.list[1]) + 1.9) +
    0.02 * Math.sin(angle * A.teeth) * Math.min(1, 1 / Math.max(0.3, Math.abs(speed)))

  function run(h: number) {
    const d = want - speed,
      pull = Math.abs(want) > Math.abs(speed) ? 0.75 + 0.5 * Math.abs(speed) : 0.55 + 0.3 * Math.abs(speed)
    speed += Math.sign(d) * Math.min(Math.abs(d) * 2.4, pull) * h
    angle += speed * TURN * load() * h
    shake *= Math.exp(-5 * h)
  }

  function stuck(h: number) {
    const j = jam
    if (!j) return
    j.t += h
    const w = 2 * Math.PI * 6.2,
      x = angle - j.at
    j.v += (-w * w * x - 2 * 0.17 * w * j.v) * h
    angle += j.v * h
    const calm = 1 - Math.exp(-Math.max(0, j.t - 0.45) * 1.6)
    j.pull += h * (0.5 + 0.5 * j.dice) * calm
    if (j.pull > 1) {
      j.pull = 0
      j.dice = (j.dice * 7.31 + 0.37) % 1
      j.at += 0.0035 * j.way * (0.4 + j.dice)
      j.v += 0.16 * j.way * j.dice
      shake = 1
    }
    shake = Math.max(shake * Math.exp(-7 * h), calm * (0.1 + 0.42 * j.pull * j.pull))
    speed = (j.v / TURN) * 0.2
  }

  const api = {
    at: [...G.nip],
    spin(to = 1) {
      if (jam) {
        speed = 0.12 * Math.sign(to)
        jam = null
        shake = 1
      }
      want = to
    },
    jam() {
      if (jam) return
      const v = speed * TURN
      jam = { t: 0, at: angle, v, way: Math.sign(v) || 1, pull: 0.2, dice: 0.43 }
      shake = 1
      want = 0
    },
    get speed() {
      return speed
    },
    get jammed() {
      return !!jam
    },
    get strain() {
      return jam ? shake : 0
    },
    get feed() {
      return jam ? 0 : speed * TURN * RADIUS
    },
  }

  function place() {
    for (const p of live)
      p.node.rotation.z =
        p.base +
        angle * p.k +
        p.slack * shake * (0.6 * Math.sin(time * p.beat * 6.2832) + 0.4 * Math.sin(time * p.beat * 10.7 + p.k))
  }
  return {
    api,
    update(dt: number) {
      let n = Math.min(60, Math.ceil(dt * 240 - 1e-6))
      if (n > 0)
        for (const h = dt / n; n > 0; n--) {
          time += h
          if (jam) stuck(h)
          else run(h)
        }
      place()
    },
    reset() {
      jam = null
      speed = want = 1
      shake = 0
      place()
    },
  }
}
