import test from 'node:test'
import assert from 'node:assert/strict'
import { Mesh, MeshStandardMaterial } from 'three'
import { createGuardian } from '../src/stage/shrine/guardian.ts'

test('the guardian keeps separate shader keys for roots and moss when enabling vertex colours', () => {
  const stone = new MeshStandardMaterial(),
    bark = new MeshStandardMaterial(),
    moss = new MeshStandardMaterial()
  bark.onBeforeCompile = (shader) => {
    shader.defines = { ...shader.defines, ROOTS: 1 }
  }
  moss.onBeforeCompile = (shader) => {
    shader.defines = { ...shader.defines, MOSS: 1 }
  }
  const guardian = createGuardian({ simple: true, stone, bark, moss })
  const key = (name: string, original: MeshStandardMaterial) => {
    const mesh = guardian.getObjectByName(name)
    assert.ok(mesh instanceof Mesh && mesh.material instanceof MeshStandardMaterial)
    const material: MeshStandardMaterial = mesh.material
    assert.notEqual(material, original)
    assert.equal(original.vertexColors, false)
    assert.equal(material.vertexColors, true)
    assert.equal(material.customProgramCacheKey(), original.customProgramCacheKey())
    return material.customProgramCacheKey()
  }
  assert.notEqual(key('Guardian • roots', bark), key('Guardian • moss', moss))
})
