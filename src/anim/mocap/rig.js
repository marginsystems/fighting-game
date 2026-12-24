// The pose of a recorded fighter in the words of the game: bones by their names, arms measured from hanging down. Scenes use it to let hands and feet reach a place.
import { qmul, qinv, rot } from '../../math.js'
import { jointOf } from './joints.js'

const H = Math.SQRT1_2, DOWN = { R: [-H, 0, 0, H], L: [H, 0, 0, H] }, ARM = /^(Right|Left)(Arm|ForeArm|Hand)/
const NAMES = ['root', 'waist', 'spine', 'chest', 'neck', 'head']; for (const s of ['R', 'L']) { for (const b of ['collar', 'arm', 'fore', 'hand', 'thigh', 'shin', 'foot', 'toe']) NAMES.push(b + s); for (const f of ['thumb', 'index', 'middle', 'ring', 'pinky']) for (const n of [1, 2, 3]) NAMES.push(f + n + s) }

export class MocapRig {
  constructor(player) {
    this.player = player; this.ix = new Map(); for (const n of NAMES) { const i = player.index.get(jointOf(n)); if (i !== undefined) this.ix.set(n, i) }
    this.bones = player.bones.map((b) => ({ name: b.name, up: b.up, at: b.up < 0 ? b.p : [0, 1, 2].map((k) => b.p[k] - player.bones[b.up].p[k]) })); this.stand = player.tall
    this.down = player.bones.map((b) => { const m = ARM.exec(b.name); return m ? DOWN[m[1][0]] : null }); this.up = this.down.map((d) => d && qinv(d)); this.q = player.D.map((d) => d.slice())
  }
  get p() { return this.player.P }
  // open: read the pose of this picture, close: give the changed one back
  open() { const { D } = this.player; for (let i = 0; i < D.length; i++) this.q[i] = this.down[i] ? qmul(D[i], this.down[i]) : D[i].slice(); return this }
  close() { const { D } = this.player; for (let i = 0; i < D.length; i++) { const q = this.up[i] ? qmul(this.q[i], this.up[i]) : this.q[i]; D[i][0] = q[0]; D[i][1] = q[1]; D[i][2] = q[2]; D[i][3] = q[3] } }
  at(bone, off) { const i = this.ix.get(bone), p = this.p[i]; if (!off) return p.slice(); const v = rot(this.player.D[i], this.down[i] ? rot(this.down[i], off) : off); return [p[0] + v[0], p[1] + v[1], p[2] + v[2]] }
}
