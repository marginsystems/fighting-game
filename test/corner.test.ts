import test from 'node:test'
import assert from 'node:assert/strict'
import { Quaternion, Vector3 } from 'three'
import { enter_ranger, win_ranger } from '../ranger/corner.ts'
import { toClip, type Motion } from '../ranger/runtime/model.ts'
import { hangingDynamics, type RigDynamics } from '../ranger/dynamics/bone-dynamics.ts'
import profile from '../ranger/dynamics/hero-mage.json' with { type: 'json' }

test('Dawn slips, jabs once, then returns to guard for the final hold', () => {
  const { a, len, shots } = enter_ranger()
  assert.deepEqual(a.keys[0].slice(0, 1), [0])
  assert.equal(a.keys.at(-1)?.[0], len)
  const reaches = a.keys.filter(([, pose]) => (pose.aL?.[0] ?? 0) > 0.98)
  assert.deepEqual(
    reaches.map(([at]) => at),
    [60],
  )
  assert.deepEqual(a.keys.at(-1)?.[1], a.keys.find(([at]) => at === 33)?.[1])
  assert.ok(shots[1][0] < reaches[0][0])
})

test('Dawn raises the rear fist and the victory camera follows her side only on wide screens', () => {
  const shot = (face: number, aspect: number) => {
    const scene = win_ranger({ face, world: { director: { cam: { aspect } } } })
    return scene.shots[1][1]({ u: 0.5 })
  }
  const right = shot(1, 2),
    left = shot(-1, 2)
  assert.ok(Math.abs(left.at[0] - right.at[0] - 0.86) < 1e-8)
  assert.ok(Math.abs(left.eye[0] - right.eye[0] - 0.86) < 1e-8)
  assert.deepEqual(shot(1, 0.6), shot(-1, 0.6))
  const { a } = win_ranger({ face: 1, world: { director: { cam: { aspect: 1 } } } })
  const high = a.keys.find(([t]) => t === 100)?.[1]
  assert.equal(high?.aR?.[1], 76)
  assert.deepEqual(high?.hR, ['fist', 36, 0, 0])
})

test('exported motion keeps nonuniform ticks, pelvis and local bone rotations', () => {
  const ticks = [0, 6, 24]
  const motion: Motion = {
    hand: 1,
    y: 1.44,
    z: 0.84,
    entry: 0,
    bones: ['handL'],
    impact: 6,
    length: 24,
    frames: ticks.map((t) => ({
      p: new Vector3(t, 0, 0),
      q: [new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), (t * Math.PI) / 24)],
    })),
    ticks: (i) => ticks[i],
    sample: (t) => ticks.indexOf(t),
  }
  const clip = toClip(motion)
  assert.equal(clip.duration, 0.4)
  const [pelvis, hand] = clip.tracks
  assert.equal(pelvis.name, 'pelvis.position')
  assert.equal(hand.name, 'handL.quaternion')
  for (const track of clip.tracks)
    assert.deepEqual(
      [...track.times].map((t) => Math.round(t * 60)),
      ticks,
    )
  assert.deepEqual([...pelvis.values], [0, 0, 0, 6, 0, 0, 24, 0, 0])
  assert.deepEqual([...hand.values.slice(-4)].map(Math.round), [0, 1, 0, 0])
  assert.throws(() => toClip({ ...motion, spread: 1 }), /seed/)
})

test('hanging chains keep the collider set without changing the full rig', () => {
  const full: RigDynamics = { ...profile, chains: profile.chains.map((chain, i) => ({ ...chain, hangs: i === 1 })) }
  const selected = hangingDynamics(full)
  assert.deepEqual(selected.chains, [full.chains[1]])
  assert.equal(selected.colliders, full.colliders)
  assert.equal(full.chains.length, profile.chains.length)
})
