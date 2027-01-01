import test from 'node:test'
import assert from 'node:assert/strict'
import { CHAPTER, LOOKS } from '../src/fighter/actor/looks.ts'
import { Craft } from '../src/fighter/shared/craft.ts'
import { FRAGMENT, VERTEX, bind } from '../src/fighter/shared/glsl.ts'

const FAMILY = ['sable', 'vesper', 'flint', 'wren', 'bram'] as const,
  KINDS = {
    skin: 'skin',
    eyes: 'eyes',
    hair: 'hair',
    cloth: 'solid',
    leather: 'solid',
    metal: 'solid',
    teeth: 'solid',
  } as const

test('the fighters of one family bring no shader of their own, so looking at another one builds nothing new', () => {
  for (const [kind, chapter] of Object.entries(KINDS)) {
    const text = (who: (typeof FAMILY)[number]) =>
        bind(VERTEX, [CHAPTER[who]], kind) + bind(FRAGMENT[chapter](), [CHAPTER[who]], kind),
      first = text('sable')
    for (const who of FAMILY) assert.equal(text(who), first, `${kind} of ${who}`)
  }
})
test('Mako wears his own suit, and everything else like the others', () => {
  const text = (who: string, kind: keyof typeof KINDS) => {
    const body = { meshes: [] },
      alone = who === 'mako',
      craft = new Craft(body, (k) => !alone || k !== 'cloth', !alone)
    return (
      bind(VERTEX, [CHAPTER[who], craft.glsl], kind) + bind(FRAGMENT[KINDS[kind]](), [CHAPTER[who], craft.glsl], kind)
    )
  }
  for (const kind of ['skin', 'eyes', 'metal'] as const) assert.equal(text('mako', kind), text('sable', kind), kind)
  assert.notEqual(text('mako', 'cloth'), text('sable', 'cloth'))
  const ash = (whole: boolean) => {
    const craft = new Craft({ meshes: [] }, () => true, whole)
    craft.ash(0.5)
    return craft.u.uAsh.value.x
  }
  assert.equal(ash(true), 0.5)
  assert.equal(ash(false), 0, 'whose suit cannot burn to ash does not burn in parts')
})
test('what sets them apart is a number: socks, the edge of the hair, how the soot lies', () => {
  for (const who of ['wren', 'bram'] as const) {
    assert.equal(LOOKS[who].sock, -1, 'bare legs')
    assert.equal(LOOKS[who].mane, true)
    assert.deepEqual(LOOKS[who].soot, [0.6, 0.42, 0.84])
  }
  const { hurt } = CHAPTER.sable,
    skin = typeof hurt === 'function' ? hurt('skin') : ''
  assert.match(skin, /vRest\.y < uKin\.x/)
  assert.match(skin, /uGrimy\.x \* smoothstep\(uGrimy\.y, uGrimy\.z/)
})
