// Helper joints that a real body has and the pack skeleton does not: the twist of a limb is spread along it instead of wringing the shoulder, hip or wrist.
import { sub, rot, dot, unit, len, qmul, qinv, qaxis, smooth } from '../../math.js'
import { turnTo } from './retarget.js'

export class Joints {
  constructor(bones, index, retarget) {
    this.bones = bones; this.list = []; this.of = new Map(); this.limbs = retarget.limbs
    const more = (name, i) => { const b = bones[i], k = bones.length; bones.push({ name, up: i, p: b.p, q: b.q, ours: b.ours, helper: true }); index.set(name, k); return k }
    for (const L of this.limbs) for (const [i, next] of [[L.up, L.low], [L.thigh, L.calf]]) {
      const way = sub(bones[next].p, bones[i].p), one = { i, up: bones[i].up, axis: unit(way), long: len(way), stops: [.08, .46, .92], to: [more(bones[i].name + '_top', i), more(bones[i].name + '_mid', i), i] }; this.list.push(one); this.of.set(i, one)
    }
    for (const L of this.limbs) { const i = L.low, way = sub(bones[L.hand].p, bones[i].p), one = { i, L, axis: unit(way), long: len(way), stops: [.05, .5, .96], to: [more(bones[i].name + '_top', i), i, more(bones[i].name + '_end', i)] }; this.list.push(one); this.of.set(i, one) }
  }

  // hand the weights of a limb over to its helpers, by the place along the limb
  share(mesh) {
    const g = mesh.geometry, p = g.attributes.position.array, si = g.attributes.skinIndex.array, sw = g.attributes.skinWeight.array, n = p.length / 3, big = new Map(), put = (b, w) => { if (w > 1e-4) big.set(b, (big.get(b) || 0) + w) }
    for (let v = 0; v < n; v++) {
      let any = false; for (let j = 0; j < 4; j++) if (sw[v * 4 + j] > 0 && this.of.has(si[v * 4 + j])) any = true
      if (!any) continue
      big.clear(); const at = [p[v * 3], p[v * 3 + 1], p[v * 3 + 2]]
      for (let j = 0; j < 4; j++) {
        const w = sw[v * 4 + j], b = si[v * 4 + j], one = this.of.get(b); if (!w) continue
        if (!one) { put(b, w); continue }
        const t = dot(sub(at, this.bones[b].p), one.axis) / one.long, [a, m, e] = one.stops, f = t < m ? smooth(a, m, t) : 1 + smooth(m, e, t), k = Math.min(1, Math.floor(f))
        put(one.to[k], w * (1 - (f - k))); put(one.to[k + 1], w * (f - k))
      }
      const top = [...big].sort((x, y) => y[1] - x[1]).slice(0, 4); let sum = 0; for (const x of top) sum += x[1]
      for (let j = 0; j < 4; j++) { si[v * 4 + j] = top[j] ? top[j][0] : 0; sw[v * 4 + j] = top[j] ? top[j][1] / sum : 0 }
    }
  }

  // places and turns of the helpers for this pose
  solve(P, D) {
    for (const o of this.list) {
      if (o.L) { const [a, , c] = o.to; /* our own forearm carries half the turn of the hand, so its wrist end has twice as much */ P[a] = P[c] = P[o.i]; D[a] = o.L.plain; D[c] = qmul(qmul(o.L.lo, qmul(o.L.twist, o.L.twist)), o.L.Al); continue }
      const r = qmul(qinv(D[o.up]), D[o.i]), s = turnTo(o.axis, rot(r, o.axis)), t = qmul(qinv(s), r); let a = 2 * Math.atan2(t[0] * o.axis[0] + t[1] * o.axis[1] + t[2] * o.axis[2], t[3]); if (a > Math.PI) a -= 2 * Math.PI; else if (a < -Math.PI) a += 2 * Math.PI
      const base = qmul(D[o.up], s); P[o.to[0]] = P[o.to[1]] = P[o.i]; D[o.to[0]] = qmul(base, qaxis(...o.axis, a * .12)); D[o.to[1]] = qmul(base, qaxis(...o.axis, a * .56))
    }
  }
}
