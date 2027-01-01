import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createBody } from '../src/fighter/body.ts'
import type { ClipDraft } from '../src/anim/pose.ts'
import type { Joint } from '../src/fighter/pack.ts'
import type { Quat, Vec3 } from '../src/math.ts'
import { isRecord, isList, finite } from '../src/data.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { add, sub, rot, qmul, qinv, len } from '../src/math.ts'
import { fitPack } from '../src/fighter/pack.ts'
import { Clip, makePoses } from '../src/anim/clip.ts'
import { Rig, HANDS } from '../src/anim/rig.ts'
import { skeleton as mako } from '../src/fighter/mako/skeleton.ts'
import { skeleton as sable } from '../src/fighter/sable/skeleton.ts'
import { CLIPS as makoClips, POSES as makoPoses, CHAIN } from '../src/anim/mako.ts'
import { CLIPS as sableClips, POSES as sablePoses } from '../src/anim/sable.ts'

type Transform = Pick<Joint, 'p' | 'q'>

function jointsOf(url: URL): Joint[] {
  const d = readFileSync(url)
  const j: unknown = JSON.parse(d.subarray(20, 20 + d.readUInt32LE(12)).toString())
  assert.ok(isRecord(j) && isList(j.nodes) && isList(j.skins))
  const { nodes, skins } = j
  assert.ok(nodes.every(isRecord) && isRecord(skins[0]))
  const list = skins[0].joints
  assert.ok(isList(list) && list.every(finite))
  const up = new Map<number, number>()
  const at = new Map<number, Transform>()
  nodes.forEach(({ children }, i) => {
    if (children === undefined) return
    assert.ok(isList(children) && children.every(finite))
    for (const child of children) up.set(child, i)
  })
  const world = (i: number): Transform => {
    const known = at.get(i)
    if (known) return known
    const { translation = [0, 0, 0], rotation = [0, 0, 0, 1] } = nodes[i]
    assert.ok(isList(translation) && translation.length === 3 && translation.every(finite))
    assert.ok(isList(rotation) && rotation.length === 4 && rotation.every(finite))
    const p: Vec3 = [translation[0], translation[1], translation[2]]
    const q: Quat = [rotation[0], rotation[1], rotation[2], rotation[3]]
    const parent = up.get(i)
    const u = parent === undefined ? null : world(parent)
    const transform = u ? { p: add(u.p, rot(u.q, p)), q: qmul(u.q, q) } : { p, q }
    at.set(i, transform)
    return transform
  }
  return list.map((i) => {
    const name = nodes[i].name
    assert.ok(typeof name === 'string')
    return { name, parent: list.indexOf(up.get(i) ?? -1), ...world(i) }
  })
}

test('Mako’s four chain strikes alternate sides and finish at the floor', () => {
  for (let i = 1; i < CHAIN.length; i++) assert.ok(CHAIN[i][0] > CHAIN[i - 1][0])
  const strikes = CHAIN.filter(([, x]) => x >= 2)
  assert.deepEqual(
    strikes.map(([frame]) => frame),
    [17, 22, 27, 32],
  )
  assert.ok(strikes[3][2] < strikes[0][2])
  assert.ok(CHAIN.some(([frame, , , z]) => frame < 22 && z < -1))
  assert.ok(CHAIN.some(([frame, , , z]) => frame > 22 && z > 1))
  assert.ok(CHAIN.some(([frame, , height]) => frame > 32 && height < 0.1))
})

const CAST = [
  ['mako', mako, { POSES: makoPoses, CLIPS: makoClips }, 1.96],
  ['sable', sable, { POSES: sablePoses, CLIPS: sableClips }, 1.74],
] as const
for (const [who, skeleton, lib] of CAST) {
  const joints = jointsOf(new URL(`../public/fighters/base/${who}.glb`, import.meta.url)),
    fit = fitPack(skeleton, joints)
  test(`${who}: the pack body has the 65 joints we know`, () => {
    assert.equal(joints.length, 65)
    assert.equal(skeleton.bones.length, 52)
  })
  test(`${who} pack example follows the solved hand on both sides`, async (t) => {
    const scene = new THREE.Group()
    const bones = joints.map((j) => {
      const b = new THREE.Bone()
      b.name = j.name
      b.position.fromArray(j.p)
      b.quaternion.fromArray(j.q)
      scene.add(b)
      return b
    })
    const mesh = new THREE.SkinnedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial())
    mesh.bind(new THREE.Skeleton(bones))
    scene.add(mesh)
    t.mock.method(GLTFLoader.prototype, 'loadAsync', () => Promise.resolve({ scene }))
    const body = await createBody(who, skeleton)
    const rig = new Rig(skeleton).solve(makePoses(lib.POSES).stance)
    const hand = skeleton.index.get('handR')
    assert.ok(hand !== undefined)
    try {
      for (const side of [1, -1]) {
        body.setPose(rig, side)
        const [x, y, z]: Vec3 = rig.p[hand]
        assert.deepEqual(body.where('handR'), [x * side, y, z])
      }
      assert.throws(() => body.where('missing'), /No posed joint/)
    } finally {
      body.dispose()
      mesh.skeleton.dispose()
    }
  })
  test(`${who}: joints keep their place in the skin in every clip`, () => {
    const poses = makePoses(lib.POSES),
      rig = new Rig(skeleton),
      v = new Float32Array(poses.stance.length),
      P: Vec3[] = [],
      Q: Quat[] = []
    for (const [n, d] of Object.entries<ClipDraft>(lib.CLIPS)) {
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
