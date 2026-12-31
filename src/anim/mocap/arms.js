// A kick can leave the free hand trailing like a loose weight. Fold the lead arm into
// this fighter's recorded guard around the turn. The other arm still leads the spin.
// Each pair gives the fade in and out in the original take's 30 Hz pictures.
import { cross, mad, nlerp, qbetween, qinv, qmul, rot, smooth, sub, unit } from '../../math.js'

const TURNS = new Map([
  ['sweep_360b', [17, 27, 41, 51]],
  ['spin_back', [30, 44, 57, 73]],
  ['round_kick', [12, 21, 31, 44]],
])

// Form the salute relative to this rig's chest, before blending with the
// lift. Keep the elbow just outside the ribs and bring the fist in over the
// sternum. Rotating the two bones preserves their length and the take's roll.
function tuck({ bones, index, t }, [shoulder, arm, elbow, hand], pose) {
  const chest = bones[shoulder].up, right = index.get('RightArm'), neck = index.get('Neck')
  if (chest < 0 || right === undefined || neck === undefined) return
  // Convert the anatomical axes to chest space. Solve both targets and
  // the shoulder chain there, so the live chest turn carries them together.
  const local = qinv(bones[chest].q)
  const left = rot(local, unit(sub(bones[arm].p, bones[right].p)))
  const up = rot(local, unit(sub(bones[neck].p, bones[chest].p)))
  const face = unit(cross(left, up))
  const along = (x, y, z) => unit(mad(mad(mad([0, 0, 0], face, x), up, y), left, z))
  const joint = b => pose.subarray(b * 4, b * 4 + 4)
  let parent = joint(shoulder)
  for (const [b, end, to] of [[arm, elbow, along(.18, -.96, .23)], [elbow, hand, along(.59, .66, -.47)]]) {
    const aim = rot(qinv(parent), to), q = joint(b)
    const swing = qbetween(unit(rot(q, t[end])), aim)
    q.set(nlerp(q, qmul(swing, q), .94))
    parent = qmul(parent, q)
  }
}

export function shapeArms(player, take) {
  const salute = take.name === 'win_box', turn = TURNS.get(take.name)
  if (!salute && !turn) return take
  const { index, n, t, bones, takes } = player
  const guard = takes.idle_box
  if (!guard || guard.n < 2) return take
  const chain = ['LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand'].map(b => index.get(b))
  if (chain.some(b => b === undefined)) return take
  const wrists = ['Left', 'Right'].map(side => [index.get(side + 'Hand'), index.get(side + 'HandMiddle1')])
    .filter(([hand, knuckle]) => hand !== undefined && knuckle !== undefined && bones[knuckle].up === hand)
  const q = take.q.slice(), stride = 4 * n, pose = new Float32Array(stride), hip = [0, 0, 0]
  // The original lift stays in the right arm. The left gathers earlier and
  // settles against the chest with the breathing of the stance.
  for (let i = 0; i < take.n; i++) {
    const w = salute ? smooth(3, 15, i) : smooth(turn[0], turn[1], i) * (1 - smooth(turn[2], turn[3], i))
    const start = i * stride
    if (w) {
      player.sample(guard, i * .45, pose, hip, true)
      if (salute) tuck(player, chain, pose)
      for (const b of chain) {
        const j = start + b * 4
        q.set(nlerp(q.subarray(j, j + 4), pose.subarray(b * 4, b * 4 + 4), w * (salute ? 1 : .84)), j)
      }
    }
    // Align the knuckles with the forearm in its own frame, preserving the
    // performed twist and a little wrist flex. No changes to finger animation.
    for (const [hand, knuckle] of wrists) {
      const j = start + hand * 4, a = q.subarray(j, j + 4)
      const delta = qbetween(unit(rot(a, t[knuckle])), unit(t[hand]))
      q.set(nlerp(a, qmul(delta, a), salute ? .8 : .74), j)
    }
    // The cubic sampler expects consecutive quaternions on the same hemisphere.
    if (i) for (const b of [...chain, index.get('RightHand')]) {
      if (b === undefined) continue
      const j = start + b * 4, k = j - stride
      if (q[j] * q[k] + q[j + 1] * q[k + 1] + q[j + 2] * q[k + 2] + q[j + 3] * q[k + 3] < 0)
        for (let c = 0; c < 4; c++) q[j + c] = -q[j + c]
    }
  }
  return { ...take, q }
}
