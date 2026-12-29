// The moods of the faces.
import test from 'node:test'
import assert from 'node:assert/strict'
import { Face } from '../src/fighter/shared/face.js'
import { LOOKS } from '../src/fighter/actor/looks.js'

test('a fighter can show a mood in a way of its own, and Sable keeps her mouth shut when she is angry or strains', () => {
  const common = new Face([], 3), own = new Face([], 3, LOOKS.sable.moods), wait = (f, name) => { f.reset(); f.set(name); for (let i = 0; i < 60; i++) f.update(1 / 60, [0, 0], 0); return { ...f.x } }
  const a = wait(common, 'rage'); assert.ok(a.snarl > .85 && a.mouth_wide > .4 && a.jaw > .25)
  for (const name of ['rage', 'effort']) { const x = wait(own, name); assert.ok(x.snarl < .2 && x.mouth_wide < .05 && x.jaw < .1 && x.lips_tight > .55 && x.brow_down > .75, name) }
  assert.ok(wait(own, 'grin').smile > .8)          // what she does not have of her own stays as it is
})

test('eye contact follows the ring position, facing and height of both fighters', async () => {
  const { eye, pitch } = await import('../src/view/gaze.js')
  const fighter = (x, y, face) => ({ seen: true, mocap: true, face, body: {
    where(name, [dx, dy, dz]) {
      assert.equal(name, 'head')
      return [x + dx * face, y + dy, dz]
    },
  } })
  assert.equal(eye({ seen: false }), null)
  assert.equal(pitch(null, [0, 0, 0]), 0)
  for (const side of [-1, 1]) {
    const me = eye(fighter(4 * side, 1.5, -side))
    const far = eye(fighter(1 * side, 1.8, side))
    const near = eye(fighter(3 * side, 1.8, side))
    assert.deepEqual(me, [3.91 * side, 1.58, 0])
    assert.ok(pitch(me, far) > 5 && pitch(me, far) < 7)
    assert.ok(pitch(me, near) > 19 && pitch(me, near) < 21)
    assert.equal(pitch(me, far), -pitch(far, me))
  }
  const free = { seen: true, face: -1, anim: { rig: { at: () => [2, 1.6, 0] } } }
  assert.deepEqual(eye(free), [-2, 1.6, 0])
})
