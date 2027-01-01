import test from 'node:test'
import assert from 'node:assert/strict'
import { CHAPTER, LOOKS } from '../src/fighter/actor/looks.ts'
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
