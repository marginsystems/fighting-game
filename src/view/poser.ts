import type { RecordedMember } from '../fighter/cast.ts'
import { Player, turned } from '../anim/mocap/player.ts'
import { add, rot, sub, type Quat, type Vec3 } from '../math.ts'

export class Poser {
  readonly of: RecordedMember
  readonly pose: Float32Array
  private readonly player: Player
  private readonly P: Vec3[]
  private readonly D: Quat[]
  constructor(of: RecordedMember) {
    this.of = of
    const { anim, body } = of
    this.player = new Player(anim.bones, anim.takes, { idle: anim.score.idle })
    this.player.clips = anim.clips
    this.P = body.P.map((p): Vec3 => [...p])
    this.D = body.D.map((q): Quat => [...q])
    this.pose = new Float32Array(body.pose.length)
  }
  has(clip: string): boolean {
    return !!this.player.clips[clip]
  }
  at(bone: string): Vec3 {
    return this.P[this.player.index.get(bone) ?? 0]
  }
  set(clip: string, t: number, side: number, lane = 0): Float32Array {
    const { body } = this.of,
      { player, P, D, pose } = this,
      B = body.bones
    player.lane = lane
    player.key = null
    player.play({ name: clip, t, key: 'posed', blend: 0, df: 30, y: 0 })
    if (side < 0) turned(player, P, D)
    else
      for (let i = 0; i < body.count; i++) {
        P[i] = player.P[i]
        D[i] = player.D[i]
      }
    for (let i = body.count; i < B.length; i++) {
      const up = B[i].up
      if (up < 0) continue
      P[i] = add(P[up], rot(D[up], sub(B[i].p, B[up].p)))
      D[i] = D[up]
    }
    body.joints.solve(P, D)
    const n = B.length
    for (let i = 0; i < n; i++) {
      const q = D[i],
        o = sub(P[i], rot(q, B[i].p)),
        k = (n + i) * 4
      pose[i * 4] = q[0]
      pose[i * 4 + 1] = q[1]
      pose[i * 4 + 2] = q[2]
      pose[i * 4 + 3] = q[3]
      pose[k] = o[0]
      pose[k + 1] = o[1]
      pose[k + 2] = o[2]
      pose[k + 3] = 0
    }
    return pose
  }
}
