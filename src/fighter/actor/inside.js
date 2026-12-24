// What the look into the body (shared/xray.js) has to know about a recorded fighter: the same body, but standing with hanging arms and with the joint names of the game.
import { sub, qmul, qinv, Q0 } from '../../math.js'
import { jointOf } from '../../anim/mocap/joints.js'
import { FINGERS } from '../skeleton.js'

const UP = { waist: 'root', spine: 'waist', chest: 'spine', neck: 'chest', head: 'neck', collar: 'chest', arm: 'collar', fore: 'arm', hand: 'fore', thigh: 'root', shin: 'thigh', foot: 'shin', toe: 'foot' }
// the trunk first, then both sides, every bone after the one it hangs on
const LIST = [['root', null], ...['waist', 'spine', 'chest', 'neck', 'head'].map((n) => [n, UP[n]]), ...['R', 'L'].flatMap((s) => [...['collar', 'arm', 'fore', 'hand'].map((n) => [n + s, n === 'collar' ? 'chest' : UP[n] + s]), ...FINGERS.flatMap((f) => [1, 2, 3].map((i) => [f + i + s, i > 1 ? f + (i - 1) + s : 'hand' + s])), ...['thigh', 'shin', 'foot', 'toe'].map((n) => [n + s, n === 'thigh' ? 'root' : UP[n] + s])])]

// home: { P, D } place and turn of every joint with hanging arms
export function insideOf(body, home) {
  const own = LIST.map(([n]) => body.actor.index.get(jointOf(n))), index = new Map(LIST.map(([n], i) => [n, i]))
  const bones = LIST.map(([name, up], i) => { const u = up ? index.get(up) : -1; return { name, up: u, at: u < 0 ? home.P[own[i]].slice() : sub(home.P[own[i]], home.P[own[u]]) } })
  const back = own.map((i) => qinv(home.D[i])), rig = { p: own.map(() => [0, 0, 0]), q: own.map(() => Q0) }, plain = () => body.skeleton
  // everything that is not named here is read from the body itself
  return Object.create(body, {
    skeleton: { value: { bones, index } }, plainBones: { get: plain },
    rig: { get: () => { own.forEach((i, k) => { rig.p[k] = body.P[i]; rig.q[k] = qmul(body.D[i], back[k]) }); return rig } },
    solve: { value: (_, P, D) => { home.P.forEach((p, i) => { P[i] = p.slice(); D[i] = home.D[i] }) } },
  })
}
