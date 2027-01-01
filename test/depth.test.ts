// @ts-nocheck
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { compares } from '../src/fighter/shared/depth.ts'
import { OWN } from '../src/fighter/shared/glsl.ts'

const says = (left, right) => {
  const r = {
    asked: 0,
    autoClear: false,
    shadowMap: { autoUpdate: true },
    target: 'before',
    getRenderTarget() {
      return r.target
    },
    setRenderTarget(t) {
      r.target = t
    },
    render() {},
    readRenderTargetPixels(t, x, y, w, h, px) {
      r.asked++
      px[0] = left
      px[4] = right
    },
  }
  return r
}

test('depth: only a browser that tells shade from light compares by itself, each is asked once and left as it was', () => {
  for (const [left, right, can] of [
    [0, 255, true],
    [0, 0, false],
    [255, 255, false],
    [255, 0, false],
  ]) {
    const r = says(left, right)
    assert.equal(compares(r), can, `${left} and ${right}`)
    compares(r)
    assert.equal(r.asked, 1)
    assert.equal(r.target, 'before')
    assert.equal(r.autoClear, false)
    assert.equal(r.shadowMap.autoUpdate, true)
  }
})

test('depth: every shader that lets the browser compare has a way of its own beside it', () => {
  assert.match(OWN, /#ifdef BLIND[^#]*tOwnFar[^#]*#else[^#]*sampler2DShadow[^#]*#endif/)
  const root = new URL('../src/', import.meta.url),
    files = readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.ts')),
    text = (f) => readFileSync(new URL(f, root), 'utf8')
  assert.deepEqual(
    files
      .filter((f) => text(f).includes('sampler2DShadow'))
      .map((f) => f.replaceAll('\\', '/'))
      .sort(),
    ['fighter/actor/bake.ts', 'fighter/shared/depth.ts', 'fighter/shared/glsl.ts'],
  )
  assert.match(text('fighter/actor/bake.ts'), /can \? 'sampler2DShadow' : 'sampler2D'/)
  for (const f of ['fighter/shared/materials.ts', 'stage/floor.ts']) assert.match(text(f), /blind\) [\w.]*defines/)
})
