// @ts-nocheck
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { add, sub, rot, qmul, qinv, len } from '../src/math.ts'
import { fitPack } from '../src/fighter/pack.ts'
import { Clip, makePoses } from '../src/anim/clip.ts'
import { Rig, HANDS } from '../src/anim/rig.ts'
import { skeleton as mako } from '../src/fighter/mako/skeleton.ts'
import { skeleton as sable } from '../src/fighter/sable/skeleton.ts'
import * as M from '../src/anim/mako.ts'
import * as S from '../src/anim/sable.ts'

export function jointsOf(url) {
  const d = readFileSync(url),
    j = JSON.parse(d.subarray(20, 20 + d.readUInt32LE(12)).toString()),
    up = new Map(),
    at = new Map()
  j.nodes.forEach((n, i) => (n.children || []).forEach((c) => up.set(c, i)))
  const world = (i) => {
    if (!at.has(i)) {
      const n = j.nodes[i],
        p = n.translation || [0, 0, 0],
        q = n.rotation || [0, 0, 0, 1],
        u = up.has(i) ? world(up.get(i)) : null
      at.set(i, u ? { p: add(u.p, rot(u.q, p)), q: qmul(u.q, q) } : { p, q })
    }
    return at.get(i)
  }
  const list = j.skins[0].joints
  return list.map((i) => ({ name: j.nodes[i].name, parent: list.indexOf(up.get(i)), ...world(i) }))
}

const CAST = [
  ['mako', mako, M, 1.96],
  ['sable', sable, S, 1.74],
]
for (const [who, skeleton, lib] of CAST) {
  const joints = jointsOf(new URL(`../public/fighters/base/${who}.glb`, import.meta.url)),
    fit = fitPack(skeleton, joints)
  test(`${who}: the pack body has the 65 joints we know`, () => {
    assert.equal(joints.length, 65)
    assert.equal(skeleton.bones.length, 52)
  })
  test(`${who}: joints keep their place in the skin in every clip`, () => {
    const poses = makePoses(lib.POSES),
      rig = new Rig(skeleton),
      v = new Float32Array(poses.stance.length),
      P = [],
      Q = []
    for (const [n, d] of Object.entries(lib.CLIPS)) {
      const c = new Clip({ name: n, ...d }, poses)
      for (let t = 0; t <= c.end; t += Math.max(1, c.end / 12)) {
        fit.pose(rig.solve(c.at(t, v)), P, Q)
        fit.rest.forEach((r, i) => {
          if (r.up < 0 || r.name.startsWith('upperarm')) return
          const now = rot(qinv(Q[r.up]), sub(P[i], P[r.up])),
            then = rot(qinv(fit.rest[r.up].q), sub(r.p, fit.rest[r.up].p))
          assert.ok(
            len(sub(now, then)) < 0.004,
            `${who} ${n} ${t.toFixed(1)}: ${r.name} is off by ${len(sub(now, then)).toFixed(4)}`,
          )
        })
      }
    }
  })
}
test('every hand an animator can write exists', () => {
  for (const n of [
    'open',
    'flat',
    'fist',
    'claw',
    'point',
    'grip',
    'pinch',
    'half',
    'spread',
    'blade',
    'snap',
    'cup',
    'relax',
  ])
    assert.ok(HANDS[n], n)
})
