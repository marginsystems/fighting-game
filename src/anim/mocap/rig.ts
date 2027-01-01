import type { Bone } from '../bones.ts'
import type { Player } from './player.ts'
import type { Vec3, Quat } from '../../math.ts'
import { qmul, qinv, rot, sub } from '../../math.ts'
import { jointOf } from './joints.ts'

const H = Math.SQRT1_2,
  DOWN: Record<string, Quat> = { R: [-H, 0, 0, H], L: [H, 0, 0, H] },
  ARM = /^(Right|Left)(Arm|ForeArm|Hand)/
const NAMES = ['root', 'waist', 'spine', 'chest', 'neck', 'head']
for (const s of ['R', 'L']) {
  for (const b of ['collar', 'arm', 'fore', 'hand', 'thigh', 'shin', 'foot', 'toe']) NAMES.push(b + s)
  for (const f of ['thumb', 'index', 'middle', 'ring', 'pinky']) for (const n of [1, 2, 3]) NAMES.push(f + n + s)
}

export class MocapRig {
  declare player: Player
  declare ix: Map<string, number>
  declare bones: Pick<Bone, 'name' | 'up' | 'at'>[]
  declare stand: number
  declare down: (Quat | null)[]
  declare up: (Quat | null)[]
  declare q: Quat[]
  constructor(player: Player) {
    this.player = player
    this.ix = new Map()
    for (const n of NAMES) {
      const i = player.index.get(jointOf(n))
      if (i !== undefined) this.ix.set(n, i)
    }
    this.bones = player.bones.map((b) => ({
      name: b.name,
      up: b.up,
      at: b.up < 0 ? b.p : sub(b.p, player.bones[b.up].p),
    }))
    this.stand = player.tall
    this.down = player.bones.map((b) => {
      const m = ARM.exec(b.name)
      return m ? DOWN[m[1][0]] : null
    })
    this.up = this.down.map((d) => d && qinv(d))
    this.q = player.D.map((d) => [...d])
  }
  get p(): Vec3[] {
    return this.player.P
  }
  open(): this {
    const { D } = this.player
    for (let i = 0; i < D.length; i++) {
      const down = this.down[i]
      this.q[i] = down ? qmul(D[i], down) : [...D[i]]
    }
    return this
  }
  close(): void {
    const { D } = this.player
    for (let i = 0; i < D.length; i++) {
      const up = this.up[i],
        q = up ? qmul(this.q[i], up) : this.q[i]
      D[i][0] = q[0]
      D[i][1] = q[1]
      D[i][2] = q[2]
      D[i][3] = q[3]
    }
  }
  at(bone: string, off?: number[]): Vec3 {
    const i = this.ix.get(bone)
    if (i === undefined) throw new Error(`No recorded joint for ${bone}`)
    const p = this.p[i],
      down = this.down[i]
    if (!off) return [...p]
    const v = rot(this.player.D[i], down ? rot(down, off) : off)
    return [p[0] + v[0], p[1] + v[1], p[2] + v[2]]
  }
}
