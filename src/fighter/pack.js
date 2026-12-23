// Hands a solved pose over to the joints of a pack body (Quaternius Universal Base Characters, 65 joints).
// Every bone of ours has one joint. In the rest pose they sit in the same place; only their own axes differ, and that difference never changes.
import { add, sub, rot, qmul, qinv, qy, qlimb, Q0 } from '../math.js'
import { FINGERS } from './skeleton.js'

const NAMES = { waist: 'spine_01', spine: 'spine_02', chest: 'spine_03', neck: 'neck_01', head: 'Head', root: 'pelvis' }, SIDED = { collar: 'clavicle', arm: 'upperarm', fore: 'lowerarm', hand: 'hand', thigh: 'thigh', shin: 'calf', foot: 'foot', toe: 'ball' }
for (const f of FINGERS) for (const i of [1, 2, 3]) SIDED[f + i] = `${f}_0${i}`
// the joint of a bone: chest -> spine_03, handR -> hand_r
export const jointName = (bone) => NAMES[bone] || `${SIDED[bone.slice(0, -1)]}_${bone.slice(-1).toLowerCase()}`
// a pack body looks along +z, a fighter along +x
export const FACE = qy(Math.PI / 2)

/* skeleton: from src/fighter/<who>/skeleton.js
   joints: [{ name, parent (index or -1), p, q }], place and turn of every joint of the GLB in its rest pose, in the GLB's own space
   Gives: place(p) and turn(q) bring anything from the GLB's space into the fighter's (metres, looking along +x, soles on the floor);
   rest: the joints there; pose(rig, P, Q): place and turn of every joint for a solved pose. Joints that are not ours (finger tips, sim_*) ride on the nearest one above */
export function fitPack(skeleton, joints) {
  const k = skeleton.size, place = (p) => { const v = rot(FACE, p); return [v[0] * k, v[1] * k + skeleton.sole, v[2] * k] }, turn = (q) => qmul(FACE, q)
  const rest = joints.map((j) => ({ name: j.name, up: j.parent, p: place(j.p), q: turn(j.q) })), by = new Map(rest.map((j, i) => [j.name, i])), own = new Map()
  // how our bone lies when the pack body stands with its arms out
  const lie = (bone, i) => {
    const stem = bone.replace(/\d?[RL]$/, ''), side = bone.endsWith('L') ? -1 : 1, down = rot(rest[i].q, [0, 1, 0])
    if (stem === 'arm' || stem === 'fore' || stem === 'hand') return qlimb(down, [0, side, 0])
    if (stem === 'thigh' || stem === 'shin') return qlimb(down, [0, 0, 1])
    if (FINGERS.includes(stem)) return lie('hand' + bone.slice(-1), by.get(side > 0 ? 'hand_r' : 'hand_l'))
    return Q0
  }
  skeleton.bones.forEach((b, i) => { const j = by.get(jointName(b.name)); if (j === undefined) throw new Error(`the body has no joint ${jointName(b.name)}`); own.set(j, [i, qinv(lie(b.name, j))]) })
  const links = rest.map((j, i) => {
    let u = i; while (u >= 0 && !own.has(u)) u = rest[u].up
    if (u < 0) u = by.get('pelvis')
    const [bone, back] = own.get(u); return { bone, at: u === i ? null : rot(back, sub(j.p, rest[u].p)), q: qmul(back, j.q) }
  })
  return { rest, place, turn, index: by, pose(rig, P, Q) { links.forEach((l, i) => { const q = rig.q[l.bone]; P[i] = l.at ? add(rig.p[l.bone], rot(q, l.at)) : rig.p[l.bone]; Q[i] = qmul(q, l.q) }) } }
}
