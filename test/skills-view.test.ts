import { createFx } from '../src/fx/index.ts'
import type { SceneOverrides } from '../src/cinema/overrides.ts'
import type { Uniforms } from '../src/fighter/shared/uniforms.ts'
import * as THREE from 'three'
import test from 'node:test'
import assert from 'node:assert/strict'
import { beginMove } from '../src/sim/attack.ts'
import { Craft, ROCK, coat, isRock } from '../src/fighter/shared/craft.ts'
import { Skills } from '../src/view/skills.ts'
import { ring } from './ring.ts'

test('a surface wears stone only while there is stone to see, never before it is built, and gets back exactly what it had', () => {
  const look = (defines: THREE.MeshPhysicalMaterial['defines'], more: THREE.MeshPhysicalMaterialParameters = {}) =>
      Object.assign(new THREE.MeshPhysicalMaterial(more), { defines }),
    was = { SKIN: '', LOW: '' },
    skin = look(was),
    cloth = look({ CLOTH: '', LOW: '' }, { side: 2 }),
    lids = look({ SKIN: '', BALLS: '' }),
    ball = look({ EYES: '', BALLS: '' }),
    hairs = look({ HAIR: '', GROWN: '' }),
    craft = new Craft({ meshes: [skin, cloth, hairs, lids, ball].map((material) => ({ material })) }, () => true),
    hard = () => [skin, cloth, hairs].map(isRock)
  craft.stone(1)
  assert.deepEqual(hard(), [false, false, false], 'not built yet: plain grey')
  craft.reset()
  craft.ready = true
  craft.stone(0.3)
  assert.deepEqual(hard(), [false, false, false], 'grey grows over it in its own program')
  craft.stone(0.5)
  assert.deepEqual(hard(), [true, true, false], 'single hairs are no stone')
  assert.ok(skin.version > 0)
  assert.deepEqual(
    [skin.defines, skin.side, skin.blending],
    [cloth.defines, cloth.side, cloth.blending],
    'everything of stone shares one program',
  )
  assert.ok('LOW' in skin.defines)
  assert.ok('BALLS' in lids.defines, 'lids stay on the eyeballs')
  assert.ok(!('BALLS' in ball.defines), 'which do not make room for themselves')
  craft.reset()
  assert.deepEqual(hard(), [false, false, false])
  assert.equal(skin.defines, was)
  assert.deepEqual([skin.side, cloth.side, skin.blending], [0, 2, 1])
  assert.equal(craft.u.uStone.value.x, 0)
})
test('a body with ordinary materials gets twins of stone, which stand on the same bones and share one small program', () => {
  const surface = (name: string, more: THREE.MeshPhysicalMaterialParameters = {}) => {
      const m = new THREE.SkinnedMesh(new THREE.BufferGeometry(), new THREE.MeshPhysicalMaterial({ name, ...more }))
      m.bind(bones)
      m.morphTargetInfluences = [0, 1]
      return m
    },
    bones = new THREE.Skeleton([new THREE.Bone()]),
    coatOf = surface('coat'),
    eye = surface('wet', { transparent: true, opacity: 0.2 }),
    craft = coat([coatOf, eye, surface('skin')]),
    twin = coatOf.children[0]
  assert.equal(craft.of().length, 2)
  assert.equal(eye.children.length, 0, 'glass over an eye gets none')
  assert.ok(twin instanceof THREE.SkinnedMesh)
  const own = (mesh: typeof eye) => {
    const uniforms: Uniforms = {}
    assert.match(mesh.material.customProgramCacheKey(), /-stone$/)
    craft.tint(mesh.material, { uniforms, vertexShader: '', fragmentShader: '' })
    return uniforms.uTwin
  }
  assert.notEqual(own(eye), craft.u.uTwin, 'and never makes room for one')
  assert.equal(own(coatOf), craft.u.uTwin)
  assert.equal(twin.skeleton, bones)
  assert.equal(twin.morphTargetInfluences, coatOf.morphTargetInfluences, 'the face it had')
  assert.equal(new Set(craft.of().map((m) => m.customProgramCacheKey() + Object.keys(m.defines).join(','))).size, 1)
  assert.ok(craft.of().every(isRock))
  craft.stone(1)
  assert.ok(!twin.visible, 'not built yet: plain grey')
  assert.equal(craft.u.uTwin.value, 0)
  craft.reset()
  craft.wear(true)
  assert.ok(twin.visible)
  craft.wear(false)
  craft.ready = true
  craft.stone(0.01)
  assert.ok(twin.visible, 'it grows from the start')
  assert.equal(craft.u.uTwin.value, 1)
  craft.reset()
  assert.ok(!twin.visible)
  assert.equal(craft.u.uTwin.value, 0)
})
test('only who burns carries the ash, and nobody carries the stone', () => {
  const text = (c: Craft) => (['top', 'cut', 'hurt', 'end'] as const).map((k) => c.glsl[k]('skin')).join('\n'),
    body = { meshes: [] },
    burns = text(new Craft(body, () => true)),
    other = text(new Craft(body))
  assert.match(burns, /ashLeft < 0/)
  assert.doesNotMatch(other, /craftNoise/)
  for (const t of [burns, other]) assert.doesNotMatch(t, /craftPlates|craftStone|uBreak/)
  assert.match(ROCK.map((c) => Object.values(c).join('')).join(''), /craftPlates/)
})

test('a body that a finisher took apart, or an entrance hides, stays hidden. Who burned up comes back', (t) => {
  const body = () => ({ group: new THREE.Group(), shade: { visible: true } }),
    cast = ['sable', 'mako'].map((id) => ({ id, body: body(), bone: () => [0, 1, 0], anim: { clips: {} } }))
  const fx = createFx({ base: '' }),
    view = new Skills({ cast, fx, scene: new THREE.Scene(), quality: 'high' }),
    { m, me, step } = ring('sable', 'mako', { gap: 2 }),
    none: SceneOverrides = [],
    scene: SceneOverrides = [
      { name: 'scene', key: 'scene', t: 0 },
      { name: 'scene', key: 'scene', t: 0 },
    ]
  t.after(() => {
    view.dispose()
    fx.dispose()
  })
  const seen = () => cast[0].body.group.visible
  view.update(m, 1, 1 / 60, 1 / 60, none)
  assert.ok(seen())
  const pose = { P: new Float32Array(), D: new Float32Array() },
    hidden: SceneOverrides = [undefined, { x: 0, y: 0, face: -1, tape: [pose, pose, 0], craft: [0, 0], gone: true }],
    guest = cast[1].body
  for (const over of [scene, none]) {
    assert.equal(guest.group.visible, true)
    view.update(m, 1, 1 / 60, 1 / 60, hidden)
    assert.equal(guest.group.visible, false)
    assert.equal(guest.shade.visible, false)
    view.update(m, 1, 1 / 60, 1 / 60, over)
    assert.equal(guest.group.visible, true)
    assert.equal(guest.shade.visible, true)
    guest.group.visible = false
    for (let i = 0; i < 5; i++) view.update(m, 1, 1 / 60, 1 / 60, over)
    assert.equal(guest.group.visible, false, 'leave the entrance in control of visibility')
    assert.equal(guest.shade.visible, false)
    guest.group.visible = true
  }
  beginMove(m, me, 'bS')
  let went = false
  for (let i = 0; i < 80; i++) {
    step()
    view.update(m, 1, 1 / 60, 1 / 60, none)
    went ||= !seen()
  }
  assert.ok(went, 'she was away')
  assert.ok(seen(), 'and is there again')
})
