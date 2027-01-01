import { present } from './present.ts'
import type { SolvedPose } from '../src/anim/bones.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { Gait, mocapWardrobe, rigWardrobe } from '../src/anim/roam/gait.ts'
import { jointOf } from '../src/anim/mocap/joints.ts'
import { skeleton as mage } from '../ranger/skeleton.ts'
import { skeleton as sable } from '../src/fighter/sable/skeleton.ts'
import { skeleton as mako } from '../src/fighter/mako/skeleton.ts'
import { add, len, sub } from '../src/math.ts'

function turnedOut() {
  const bones: Parameters<typeof mocapWardrobe>[0]['bones'] = []
  for (const b of mako.bones) {
    const p: typeof b.at = b.up < 0 ? [...b.at] : add(bones[b.up].p, b.at)
    if (/^(shin|foot|toe)/.test(b.name)) p[2] += (b.name.endsWith('R') ? 1 : -1) * 0.045
    bones.push({ name: jointOf(b.name), p, up: b.up })
  }
  const w = mocapWardrobe({ bones })
  return {
    stand: w.stand,
    leg: w.leg,
    wear: (gait: Gait, rig: SolvedPose, share: number) => w.wear(gait, rig.p, rig.q, share),
  }
}
for (const [name, body] of Object.entries({ mage, sable, mako, turned: mako })) {
  test(name + ' keeps the knees over planted feet on entering the hall and after moving', () => {
    const wear = name === 'turned' ? turnedOut() : rigWardrobe(body)
    const rig: SolvedPose = { q: body.bones.map(() => [0, 0, 0, 1]), p: body.bones.map(() => [0, 0, 0]) }
    const p = (b: string) => rig.p[present(body.index.get(b))]
    for (const hz of [30, 60, 120]) {
      const gait = new Gait(wear)
      gait.time = 0
      const tick = (v: number, dance = false) => {
        gait.step(1 / hz, v, wear.leg, { dance })
        wear.wear(gait, rig, 1)
        assert.ok(rig.p.every((point) => point.every(Number.isFinite)))
      }
      tick(0)
      const anchors = [p('footR'), p('footL')]
      const planted = () => {
        const width = p('footR')[2] - p('footL')[2]
        assert.ok(width > 0.14 && width < 0.28)
        for (const [i, s] of ['R', 'L'].entries()) {
          const foot = p('foot' + s),
            knee = p('shin' + s),
            hip = p('thigh' + s)
          assert.ok(len(sub(foot, anchors[i])) < 0.001, 'ankle drift')
          assert.ok(Math.abs(knee[2] - foot[2]) < 0.03, 'bowed knee')
          assert.ok(knee[0] > (foot[0] + hip[0]) * 0.5, 'knee bends forward')
          const toe = sub(p('toe' + s), foot)
          assert.ok(Math.abs(Math.atan2(toe[2], toe[0])) < 0.2)
        }
      }
      for (let i = 0; i < 3 * hz; i++) {
        tick(0)
        planted()
      }
      for (const speed of [0.15, 1.2, 3.5, 0]) for (let i = 0; i < hz; i++) tick(speed)
      planted()
      for (let i = 0; i < hz * 2; i++) tick(0, i < hz)
      planted()
    }
  })
}
