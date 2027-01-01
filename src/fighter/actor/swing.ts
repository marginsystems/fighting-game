import type { MocapBody } from '../mixamo.ts'
import type { BodyPart, PartKind } from '../shared/load.ts'
import type { Feel } from '../shared/sim.ts'
import { Sim, bodyShapes } from '../shared/sim.ts'
import { clamp } from '../../math.ts'

type Box = [left: number, top: number, right: number, bottom: number]
interface Skirt {
  part: PartKind
  box: Box
  tuck?: Box
  rows: number[]
  cols: number
}
interface Ring {
  part: BodyPart
  own: Set<number>
  first: number
  rows: number[]
  cols: number
  x: number
  z: number
}
export type SwingPlan = Record<string, Partial<Feel> & { near: string[] } & (Skirt | { chain: string[] })>

const TURN = Math.PI * 2
export class Swing {
  declare x: number | null
  declare sim: Sim
  declare readonly bones: MocapBody['bones']
  readonly rings: Ring[] = []
  constructor(body: MocapBody, plan: SwingPlan = {}) {
    const { bones, index, parts, actor } = body
    this.bones = bones
    const near = new Set<number>()
    for (const [piece, it] of Object.entries(plan)) {
      if ('chain' in it) {
        const own = it.chain.map((n) => actor.index.get(n)).filter((i) => i !== undefined)
        if (own.length !== it.chain.length) continue
        own.forEach((i, row) => {
          bones[i].sim = { piece, row, col: 0 }
        })
      } else {
        const part = parts.find((p) => p.kind === it.part),
          ring = part && this.ring(piece, it, part)
        if (!ring) continue
        this.rings.push(ring)
      }
      for (const n of it.near) {
        const i = index.get(n)
        if (i !== undefined) near.add(i)
      }
    }
    const all = near.size ? bodyShapes(parts, bones, index).filter((c) => near.has(c.bone)) : []
    this.sim = new Sim(bones, null, all, plan)
    this.x = null
  }
  get empty(): boolean {
    return this.sim.empty
  }

  ring(piece: string, { box, rows, cols, tuck }: Skirt, part: BodyPart): Ring | null {
    if (rows.length < 2 || cols < 1) throw new Error('Invalid swing grid for ' + piece)
    const g = part.geometry.attributes,
      P = g.position.array,
      N = g.normal.array,
      uv = g.uv.array,
      si = g.skinIndex.array,
      sw = g.skinWeight.array,
      own: number[] = []
    for (let i = 0; i < P.length / 3; i++) {
      const u = uv[i * 2] * 1400,
        v = uv[i * 2 + 1] * 1400
      if (tuck && u >= tuck[0] && u <= tuck[2] && v >= tuck[1] && v <= tuck[3]) {
        const d = 0.006 + 0.019 * clamp((P[i * 3 + 1] - 0.82) / 0.06)
        for (let c = 0; c < 3; c++) P[i * 3 + c] -= N[i * 3 + c] * d
      }
      if (u >= box[0] && u <= box[2] && v >= box[1] && v <= box[3] && P[i * 3 + 1] > rows[rows.length - 1] - 0.04)
        own.push(i)
    }
    if (tuck) g.position.needsUpdate = true
    if (own.length < 24) return null
    let x = 0,
      z = 0
    for (const i of own) {
      x += P[i * 3] / own.length
      z += P[i * 3 + 2] / own.length
    }
    const { bones } = this,
      at = (i: number) => Math.atan2(P[i * 3 + 2] - z, P[i * 3] - x),
      first = bones.length
    for (let row = 0; row < rows.length; row++)
      for (let col = 0; col < cols; col++) {
        const a = (col / cols) * TURN,
          on = new Map<number, number>()
        let far = 0,
          sum = 0
        for (const i of own) {
          let d = Math.abs(at(i) - a)
          d = Math.min(d, TURN - d, Math.abs(d - TURN))
          const w = Math.exp(-((d / 0.34) ** 2) - ((P[i * 3 + 1] - rows[row]) / 0.045) ** 2) + 1e-9
          far += Math.hypot(P[i * 3] - x, P[i * 3 + 2] - z) * w
          sum += w
          for (let j = 0; j < 4; j++)
            if (sw[i * 4 + j] > 0) on.set(si[i * 4 + j], (on.get(si[i * 4 + j]) || 0) + sw[i * 4 + j] * w)
        }
        const most = [...on].sort((p, q) => q[1] - p[1]).slice(0, 5),
          all = most.reduce((s, p) => s + p[1], 0)
        if (!most.length) throw new Error('Unweighted mesh for ' + piece)
        const pelvis = most[0][0]
        far /= sum
        bones.push({
          name: `sim_${piece}_${row}_${col}`,
          up: pelvis,
          p: [x + Math.cos(a) * far, rows[row], z + Math.sin(a) * far],
          q: [0, 0, 0, 1],
          ours: bones[pelvis].ours,
          sim: { piece, row, col, ring: true, on: most.map(([b, w]) => [b, w / all]) },
        })
      }
    return { part, own: new Set(own), first, rows, cols, x, z }
  }
  share(part: BodyPart): void {
    for (const r of this.rings) {
      if (r.part !== part) continue
      const g = part.geometry.attributes,
        P = g.position.array,
        si = g.skinIndex.array,
        sw = g.skinWeight.array,
        { rows, cols, first } = r
      for (const i of r.own) {
        const y = P[i * 3 + 1]
        let v = 0
        while (v < rows.length - 2 && y < rows[v + 1]) v++
        const f = clamp((rows[v] - y) / (rows[v] - rows[v + 1]))
        if (v === 0 && f <= 0) continue
        const a = ((Math.atan2(P[i * 3 + 2] - r.z, P[i * 3] - r.x) / TURN + 1) % 1) * cols,
          c = Math.floor(a) % cols,
          e = a - Math.floor(a),
          all = new Map<number, number>(),
          put = (b: number, w: number) => {
            if (w > 1e-3) all.set(b, (all.get(b) || 0) + w)
          }
        for (const [col, w] of [
          [c, 1 - e],
          [(c + 1) % cols, e],
        ]) {
          put(first + (v + 1) * cols + col, w * f)
          if (v > 0) put(first + v * cols + col, w * (1 - f))
        }
        if (v === 0) for (let j = 0; j < 4; j++) put(si[i * 4 + j], sw[i * 4 + j] * (1 - f))
        const top = [...all].sort((p, q) => q[1] - p[1]).slice(0, 4),
          sum = top.reduce((s, p) => s + p[1], 0)
        for (let j = 0; j < 4; j++) {
          si[i * 4 + j] = top[j] ? top[j][0] : 0
          sw[i * 4 + j] = top[j] ? top[j][1] / sum : 0
        }
      }
      g.skinIndex.needsUpdate = g.skinWeight.needsUpdate = true
    }
  }

  show(P: number[][], D: number[][]): void {
    if (this.empty) return
    if (!this.sim.ready) this.sim.settle(P, D)
    this.sim.write(P, D)
  }
  update(P: number[][], D: number[][], dt: number, real: number, x: number, facing: number): void {
    if (this.empty) return
    const { sim } = this,
      d = this.x === null ? 0 : (x - this.x) * facing
    this.x = x
    if (sim.ready && dt > 0 && d && Math.abs(d) < 0.4)
      for (const p of sim.pieces) for (let k = 0; k < p.n; k++) if (p.row[k]) p.x[k * 3] -= d
    sim.update(P, D, dt, real)
    sim.write(P, D)
  }
  turn(P: number[][], D: number[][], old: number[][]): void {
    if (!this.empty && this.sim.ready) this.sim.turn(P, D, old, 1)
  }
  still(): void {
    this.sim.ready = false
    this.x = null
  }
}
