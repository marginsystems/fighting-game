import { Group } from 'three'
import type { Vec3 } from '../src/math.ts'
import type { RecordedMember } from '../src/fighter/cast.ts'
import { MocapBody } from '../src/fighter/mixamo.ts'
import type { Player } from '../src/anim/mocap/player.ts'
import { choose } from '../src/anim/mocap/choose.ts'
import { Balls } from '../src/anim/mocap/apart.ts'
import { jointOf } from '../src/anim/mocap/joints.ts'
import { joint } from './take-fixtures.ts'

export function recordedActor(who: string, anim: Player): RecordedMember {
  const group = new Group()
  function where(name: string): Vec3 {
    const p = anim.P[joint(anim, jointOf(name))]
    return [p[0] * h.face + group.position.x, p[1] + group.position.y, p[2] + group.position.z]
  }
  const body = Object.assign(new MocapBody(), { group, where, hurt() {}, meshes: [] })
  const h: RecordedMember = {
    mocap: true,
    who,
    id: who,
    anim,
    clock: 0,
    cycle: 0,
    face: 0,
    body,
    choose,
    bone: where,
    balls: new Balls(anim),
  }
  return h
}
