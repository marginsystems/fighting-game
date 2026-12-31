// What hangs on a recorded body and was stiff in the file: a skirt, a bunch of dreadlocks. Its points become joints of the body like all others, so the drawing programs know nothing of it.
// They pull back to where the recorded body would have them (its own weights), are late, swing past and stay outside of legs and neck: shared/sim.js.
import { Sim, bodyShapes } from '../shared/sim.js'
import { clamp } from '../../math.js'

const TURN = Math.PI * 2
/* plan: { name: { chain: joints of the file from the head down } or { part, box: place in the picture (1400 steps), rows: heights in metres from the seam down, cols, tuck: what is worn below it goes in, deeper where nobody sees it }, near: joints it must not go through, and how it behaves (shared/sim.js) } */
export class Swing {
  constructor(body, plan = {}) {
    const { bones, index, parts, actor } = body; this.bones = bones; this.rings = []; const near = new Set()
    for (const [piece, it] of Object.entries(plan)) {
      if (it.chain) { const own = it.chain.map((n) => actor.index.get(n)); if (own.some((i) => i === undefined)) continue; own.forEach((i, row) => { bones[i].sim = { piece, row, col: 0 } }) } else {
        const part = parts.find((p) => p.kind === it.part), ring = part && this.ring(piece, it, part); if (!ring) continue; this.rings.push(ring)
      }
      for (const n of it.near) near.add(index.get(n))
    }
    const all = near.size ? bodyShapes(parts, bones, index).filter((c) => near.has(c.bone)) : []
    this.sim = new Sim(bones, null, all, plan); this.x = null
  }
  get empty() { return this.sim.empty }

  // a closed ring of points around the hips
  ring(piece, { box, rows, cols, tuck }, part) {
    const g = part.geometry.attributes, P = g.position.array, N = g.normal.array, uv = g.uv.array, si = g.skinIndex.array, sw = g.skinWeight.array, own = []
    for (let i = 0; i < P.length / 3; i++) { const u = uv[i * 2] * 1400, v = uv[i * 2 + 1] * 1400; if (tuck && u >= tuck[0] && u <= tuck[2] && v >= tuck[1] && v <= tuck[3]) { const d = .006 + .019 * Math.min(1, Math.max(0, (P[i * 3 + 1] - .82) / .06)); for (let c = 0; c < 3; c++) P[i * 3 + c] -= N[i * 3 + c] * d } if (u >= box[0] && u <= box[2] && v >= box[1] && v <= box[3] && P[i * 3 + 1] > rows.at(-1) - .04) own.push(i) } if (tuck) g.position.needsUpdate = true          // the card has these points already: the pictures of the body were baked from them
    if (own.length < 24) return null
    let x = 0, z = 0; for (const i of own) { x += P[i * 3] / own.length; z += P[i * 3 + 2] / own.length } const { bones } = this, at = (i) => Math.atan2(P[i * 3 + 2] - z, P[i * 3] - x), first = bones.length
    for (let row = 0; row < rows.length; row++) for (let col = 0; col < cols; col++) {
      // the cloth around this place: how far it is from the middle, and what the recorded body hangs it on
      const a = col / cols * TURN, on = new Map(); let far = 0, sum = 0, pelvis = 0
      for (const i of own) { let d = Math.abs(at(i) - a); d = Math.min(d, TURN - d, Math.abs(d - TURN)); const w = Math.exp(-((d / .34) ** 2) - ((P[i * 3 + 1] - rows[row]) / .045) ** 2) + 1e-9; far += Math.hypot(P[i * 3] - x, P[i * 3 + 2] - z) * w; sum += w; for (let j = 0; j < 4; j++) if (sw[i * 4 + j] > 0) on.set(si[i * 4 + j], (on.get(si[i * 4 + j]) || 0) + sw[i * 4 + j] * w) }
      const most = [...on].sort((p, q) => q[1] - p[1]).slice(0, 5), all = most.reduce((s, p) => s + p[1], 0); pelvis = most[0][0]; far /= sum
      bones.push({ name: `sim_${piece}_${row}_${col}`, up: pelvis, p: [x + Math.cos(a) * far, rows[row], z + Math.sin(a) * far], q: [0, 0, 0, 1], ours: bones[pelvis].ours, sim: { piece, row, col, ring: true, on: most.map(([b, w]) => [b, w / all]) } })
    }
    return { part, own: new Set(own), first, rows, cols, x, z }
  }
  // hands the cloth over to its points. The seam stays with the body
  share(part) {
    for (const r of this.rings) {
      if (r.part !== part) continue; const g = part.geometry.attributes, P = g.position.array, si = g.skinIndex.array, sw = g.skinWeight.array, { rows, cols, first } = r
      for (const i of r.own) {
        const y = P[i * 3 + 1]; let v = 0; while (v < rows.length - 2 && y < rows[v + 1]) v++; const f = clamp((rows[v] - y) / (rows[v] - rows[v + 1])); if (v === 0 && f <= 0) continue
        const a = ((Math.atan2(P[i * 3 + 2] - r.z, P[i * 3] - r.x) / TURN + 1) % 1) * cols, c = Math.floor(a) % cols, e = a - Math.floor(a), all = new Map(), put = (b, w) => { if (w > 1e-3) all.set(b, (all.get(b) || 0) + w) }
        for (const [col, w] of [[c, 1 - e], [(c + 1) % cols, e]]) { put(first + (v + 1) * cols + col, w * f); if (v > 0) put(first + v * cols + col, w * (1 - f)) }
        if (v === 0) for (let j = 0; j < 4; j++) put(si[i * 4 + j], sw[i * 4 + j] * (1 - f))
        const top = [...all].sort((p, q) => q[1] - p[1]).slice(0, 4), sum = top.reduce((s, p) => s + p[1], 0); for (let j = 0; j < 4; j++) { si[i * 4 + j] = top[j] ? top[j][0] : 0; sw[i * 4 + j] = top[j] ? top[j][1] / sum : 0 }
      }
      g.skinIndex.needsUpdate = g.skinWeight.needsUpdate = true
    }
  }

  // where it hangs now, without time going by
  show(P, D) { if (this.empty) return; if (!this.sim.ready) this.sim.settle(P, D); this.sim.write(P, D) }
  // the fighter went to x: what hangs stays behind. dt: slowed seconds (0 in a hit stop)
  update(P, D, dt, real, x, facing) {
    if (this.empty) return; const { sim } = this, d = this.x === null ? 0 : (x - this.x) * facing; this.x = x
    if (sim.ready && dt > 0 && d && Math.abs(d) < .4) for (const p of sim.pieces) for (let k = 0; k < p.n; k++) if (p.row[k]) p.x[k * 3] -= d
    sim.update(P, D, dt, real); sim.write(P, D)
  }
  turn(P, D, old) { if (!this.empty && this.sim.ready) this.sim.turn(P, D, old) }
  still() { this.sim.ready = false; this.x = null }
}
