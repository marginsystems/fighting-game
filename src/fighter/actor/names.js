// Three names for every joint: the one in the recorded file, the one the shared body code knows, and the one of the game.
import { FINGERS } from '../skeleton.js'
import { jointOf } from '../../anim/mocap/joints.js'
import { jointName } from '../pack.js'

const OURS = ['root', 'waist', 'spine', 'chest', 'neck', 'head', ...['R', 'L'].flatMap((s) => [...['collar', 'arm', 'fore', 'hand', 'thigh', 'shin', 'foot', 'toe'].map((b) => b + s), ...FINGERS.flatMap((f) => [1, 2, 3].map((i) => f + i + s))])]
const own = new Map(OURS.map((b) => [jointOf(b), b]))

// joints of the file -> [{ name, up, p, q, ours }] in the same order
export function nameBones(joints) {
  const bones = joints.map((j) => ({ name: own.has(j.name) ? jointName(own.get(j.name)) : 'x_' + j.name, up: j.up, p: j.p, q: j.q, ours: null }))
  for (let i = 0; i < bones.length; i++) { let u = i; while (u >= 0 && !own.has(joints[u].name)) u = joints[u].up; bones[i].ours = u >= 0 ? own.get(joints[u].name) : 'root' }
  return { bones, index: new Map(bones.map((b, i) => [b.name, i])) }
}
