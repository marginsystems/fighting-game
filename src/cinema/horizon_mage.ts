import type { Pose, PoseKey } from '../anim/pose.ts'
import type { Touch } from './touch.ts'
import type { ScenePose, TrackKey } from './track.ts'
import { CLIPS } from '../anim/sable.ts'
import { FALLS, REACTIONS } from '../../ranger/reactions.ts'
import { RAD, smooth } from '../math.ts'
import { BEATS, BREAK, COMBO, FIST, HANG, LIFT, STOP, X, facing } from './horizon_beats.ts'

const LEGS: Pose = { kL: [0.95, -78, -6, 52, 8], kR: [0.92, -100, 8, 56, 10] },
  LOOSE: Pose = { hL: ['relax', 50, 0, 0], hR: ['relax', 50, 0, 0] }

const trunk = ({ turn, waist, chest, neck, head }: Pose): ScenePose => ({
  turn,
  waist,
  chest,
  neck,
  head,
  ...LEGS,
  ...LOOSE,
})
const poseAt = (keys: PoseKey[], i: number): Pose => keys[i][1]

const CAUGHT: ScenePose = {
    root: [0, 0, 0],
    turn: [20, -10, 0],
    waist: [0, -6, 0],
    chest: [6, -12, 0],
    neck: [0, -8, 0],
    head: [8, -24, 4],
    aL: [0.84, 24, -34, 40],
    aR: [0.82, 12, 66, 40],
    ...LEGS,
    hL: ['spread', 40, -10, 0],
    hR: ['spread', 40, -10, 0],
  },
  HANGING: ScenePose = {
    ...CAUGHT,
    turn: [22, 2, 0],
    waist: [0, 2, 0],
    chest: [6, 4, 0],
    neck: [0, 4, 0],
    head: [12, 12, 4],
    aL: [0.9, -50, -24, 40],
    aR: [0.9, -56, 56, 40],
    ...LOOSE,
  },
  HURT: Record<string, ScenePose> = {
    hit_head_s3: trunk(poseAt(REACTIONS.hitHigh2.keys, 1)),
    hit_body_s: trunk(poseAt(REACTIONS.hitMid2.keys, 2)),
    hit_head_l3: trunk(poseAt(REACTIONS.hitHigh2.keys, 2)),
    hit_upper: trunk(poseAt(FALLS.float.keys, 0)),
    hit_upper_big: trunk({ ...poseAt(FALLS.float.keys, 0), chest: [6, -24, 0], neck: [0, -20, 0] }),
  }

export function mageTrack(): TrackKey[] {
  const dazed: PoseKey[] = CLIPS.daze.keys,
    keys: TrackKey[] = [
      [0, { ...poseAt(dazed, 0), go: [X, 0, 0] }],
      [STOP, poseAt(dazed, 1), 'soft'],
      [LIFT, poseAt(dazed, 1)],
      [LIFT + 16, CAUGHT, 'out'],
      [HANG, { ...CAUGHT, head: [14, -14, 8], aL: [0.88, 6, -30, 40], aR: [0.86, -8, 62, 40] }, 'soft'],
      [COMBO, HANGING, 'soft'],
    ]
  BEATS.forEach((b, i) => {
    const hurt = HURT[b.take],
      next = BEATS[i + 1]?.at
    if (i === 0) keys.push([b.at, HANGING])
    keys.push([b.at + 5, hurt, 'out'])
    if (next === undefined) keys.push([FIST, hurt, 'soft'], [BREAK + 10, hurt])
    else keys.push([b.at + 9, hurt], [next, HANGING, 'soft'])
  })
  return keys
}

export function mageTurn(B: Touch, t: number, k: number): void {
  const h = facing(t),
    open = 30 * Math.cos(h * RAD) * smooth(LIFT, HANG, t)
  B.swing([0, 1, 0], -(h - open) * RAD * k, B.at('root'))
}
