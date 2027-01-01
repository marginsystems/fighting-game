import { Quaternion, Vector3 } from 'three'
import type { Hand } from './passengerActs.ts'
import type { Limb, Skeleton } from './passengerPose.ts'

const chest = new Quaternion()
const back = new Quaternion()
const sh = new Vector3(),
  el = new Vector3(),
  wr = new Vector3(),
  o1 = new Vector3(),
  o2 = new Vector3(),
  pt = new Vector3(),
  pm = new Vector3(),
  tmp = new Vector3()

function toChest(sk: Skeleton, p: Vector3, out: Vector3) {
  const j = sk.f.spine[3]
  return out.subVectors(p, sk.at[j]).applyQuaternion(back).add(sk.f.rest[j]).sub(sk.f.hip)
}
function fromChest(sk: Skeleton, p: Vector3, out: Vector3) {
  return sk.carry(sk.f.spine[3], tmp.copy(p).add(sk.f.hip), out)
}

export function tieHand(sk: Skeleton, h: Hand, l: Limb, other: Limb): void {
  const f = sk.f
  chest.copy(sk.rot[f.spine[3]])
  back.copy(chest).invert()
  toChest(sk, sk.place(l.upper), sh)
  const s = l.side
  const front = Math.max(f.chest.z, f.belly.z) - f.hip.z
  const lift = h.at.y - (f.rise - 0.22)
  const y = f.rise - 0.235 + lift
  if (h.tie === 1) {
    el.set(s * (sh.x * s - 0.045), y - 0.03, front + 0.02)
      .sub(sh)
      .setLength(l.a)
      .add(sh)
    wr.set(-s, 0.14, 0.06).setLength(l.b).add(el)
    pt.set(-s, 0.2, -0.7)
    pm.set(0, 0.3, -1)
  } else {
    toChest(sk, sk.at[other.upper], o1)
    toChest(sk, sk.at[other.lower], o2)
    tmp.lerpVectors(o1, o2, 0.7)
    wr.set(tmp.x + s * 0.015, tmp.y, tmp.z + 0.095)
    el.set(s * (sh.x * s - 0.06), y + 0.03, front + 0.12)
    pt.set(-s, 0.3, -0.6)
    pm.set(s * 0.55, -0.15, -1)
    el.sub(sh).setLength(l.a).add(sh)
    wr.sub(el).setLength(l.b).add(el)
  }
  fromChest(sk, el, h.elbow)
  fromChest(sk, wr, h.at)
  h.pole.subVectors(h.elbow, sk.at[l.upper]).normalize()
  h.point.copy(pt).normalize().applyQuaternion(chest)
  h.palm.copy(pm).normalize().applyQuaternion(chest)
  h.hold = 0
  h.prop = 0
}
