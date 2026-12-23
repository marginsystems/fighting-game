// Clips: a few strong keys on exact frames, each with its own way of arriving. Unwritten parts carry on from the key before.
import { N, write } from './rig.js'

const E = {
  lin: (t) => t, io: (t) => t * t * (3 - 2 * t), out: (t) => 1 - (1 - t) ** 2.4, snap: (t) => 1 - (1 - t) ** 4.5, in: (t) => t ** 2.1, whip: (t) => t ** 3.4,
  back: (t) => { const c = 1.9, u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u }, soft: (t) => .5 - .5 * Math.cos(Math.PI * t), hold: (t) => (t < 1 ? 0 : 1),
}

export function makePoses(defs) {
  const out = {}
  for (const [name, d] of Object.entries(defs)) out[name] = write(d.from ? out[d.from].slice() : new Float32Array(N), d)
  return out
}

export class Clip {
  constructor(def, poses) {
    this.name = def.name; this.loop = !!def.loop; this.def = def
    let v = poses[def.base || 'stance']
    this.keys = def.keys.map(([f, d, ease]) => { v = write((d.from ? poses[d.from] : v).slice(), d); return { f, v, e: E[ease || 'io'] || (() => { throw new Error('ease ' + ease) })() } })
    if (this.keys[0].f > 0) this.keys.unshift({ f: 0, v: poses[def.base || 'stance'], e: E.io })
    this.end = this.keys.at(-1).f
  }
  at(t, out) {
    const k = this.keys; if (this.loop) t = ((t % this.end) + this.end) % this.end
    if (t >= this.end) { out.set(k.at(-1).v); return out }
    let i = 1; while (i < k.length - 1 && k[i].f <= t) i++
    const a = k[i - 1], b = k[i], u = b.f > a.f ? Math.max(0, (t - a.f) / (b.f - a.f)) : 1, w = b.e(Math.min(1, u))
    for (let c = 0; c < N; c++) out[c] = a.v[c] + (b.v[c] - a.v[c]) * w
    return out
  }
}
export const ease = E
