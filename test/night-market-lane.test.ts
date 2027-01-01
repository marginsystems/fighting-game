import { mesh } from './mesh.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { basket, hangCarp, wicks } from '../src/stage/night-market/koi.ts'
import { hangLanterns, lanterns } from '../src/stage/night-market/lanterns.ts'
import { paving } from '../src/stage/night-market/water.ts'
import { createStreet } from '../src/stage/night-market/street.ts'
import { runoff } from '../src/stage/night-market/rain.ts'

const controls = () => ({
  clock: { value: 0 },
  koiAt: { value: new THREE.Vector3() },
  sources: { value: lanterns.slice(0, 12).map(() => new THREE.Vector3()) },
})
const material = new THREE.MeshBasicMaterial()
const close = (a: THREE.Vector3, b: THREE.Vector3) =>
  assert.ok(a.distanceTo(b) < 1e-5, `${a.toArray().join(',')} expected ${b.toArray().join(',')}`)

test('the tips stay tied to the cables when a rail takes a hit', () => {
  const group = new THREE.Group(),
    uniforms = controls()
  const lights = hangLanterns({ group, uniforms, materials: { metal: material }, simple: false })
  const strings = group.getObjectByName('Pendant cords')
  const caps = group.getObjectByName('Finials and tassels')
  assert.ok(strings instanceof THREE.InstancedMesh && caps instanceof THREE.InstancedMesh)
  const m = new THREE.Matrix4(),
    frame = new THREE.Matrix4()
  lights.shake(1.68, 1.65)
  for (const dt of [0, 0.04, 0.2, 0.5]) {
    uniforms.clock.value += dt
    lights.update(dt)
    lanterns.forEach(({ x, y, z, drop, r }, i) => {
      strings.getMatrixAt(i, m)
      close(new THREE.Vector3(0, 1, 0).applyMatrix4(m), new THREE.Vector3(x, y + drop, z))
      caps.getMatrixAt(i, frame)
      const center = new THREE.Vector3().setFromMatrixPosition(frame)
      close(center, new THREE.Vector3().setFromMatrixPosition(m))
      if (i < 12) close(center, uniforms.sources.value[i])
      close(new THREE.Vector3(0, drop / r, 0).applyMatrix4(frame), new THREE.Vector3(x, y + drop, z))
    })
  }
})

test('a tap only moves the selected shade and corresponding light', () => {
  const group = new THREE.Group(),
    uniforms = controls()
  const lights = hangLanterns({ group, uniforms, materials: { metal: material }, simple: false })
  const old = uniforms.sources.value.map((v) => v.clone())
  const origin = old[4].clone()
  origin.y += 0.16
  origin.z += 2
  const ray = new THREE.Raycaster(origin, old[4].clone().sub(origin).normalize())
  const [hit] = ray.intersectObject(lights.mesh, false)
  assert.equal(hit.instanceId, 4)
  for (let i = 0; i < 16; i++) lights.tap(hit.instanceId, 1)
  lights.update(0.2)
  uniforms.sources.value.forEach((v, i) => {
    if (i !== 4) return close(v, old[i])
    assert.ok(v.distanceTo(old[i]) > 0.03 && v.distanceTo(old[i]) < 0.2)
  })
})

for (const simple of [false, true])
  test('the carp swings about the beam in ' + (simple ? 'phone' : 'desktop') + ' geometry', () => {
    const group = new THREE.Group(),
      uniforms = controls()
    const carp = hangCarp({ group, uniforms, textures: {}, simple })
    const fish = mesh(group.getObjectByName('Silk carp'))
    for (const a of Object.values(fish.geometry.attributes)) assert.ok(a.array.every(Number.isFinite))
    assert.ok(fish.geometry.index?.array.every((i) => i < fish.geometry.attributes.position.count))
    carp.update(0)
    const start = uniforms.koiAt.value.clone(),
      pivot = fish.position.clone()
    const points = fish.geometry.attributes.position
    let tip = 0
    for (let i = 1; i < points.count; i++) if (points.getX(i) > points.getX(tip) && points.getX(i) < 1.4) tip = i
    const rest = fish.getVertexPosition(tip, new THREE.Vector3())
    assert.ok(wicks.every(([x, y, z]) => Math.hypot(x - basket[0], y - basket[1], z - basket[2]) < 0.7))
    carp.shake(0.66, 1.5)
    carp.update(0.18)
    assert.ok(start.distanceTo(uniforms.koiAt.value) > 0.05)
    assert.ok(fish.getVertexPosition(tip, new THREE.Vector3()).distanceTo(rest) > 0.01)
    const p = fish.getVertexPosition(tip, new THREE.Vector3())
    const radius = fish.geometry.boundingSphere
    assert.ok(radius?.containsPoint(p))
    assert.ok(Math.abs(pivot.distanceTo(start) - pivot.distanceTo(uniforms.koiAt.value)) < 1e-6)
    carp.reset()
    carp.update(0)
    close(start, uniforms.koiAt.value)
    close(rest, fish.getVertexPosition(tip, new THREE.Vector3()))
  })

test('each grounded fighter displaces water at their own stride, including after a pause', () => {
  const group = new THREE.Group()
  const drips = createStreet({ group, materials: {}, simple: true })
  const floor = paving({
    group,
    quality: 'low',
    simple: true,
    uniforms: controls(),
    textures: {},
    runoff: runoff(drips),
  })
  const { wake, stream } = floor.ground.material.uniforms
  const vectors: unknown = wake.value,
    lines: unknown = stream.value
  assert.ok(
    Array.isArray(vectors) && vectors.every((item: unknown): item is THREE.Vector4 => item instanceof THREE.Vector4),
  )
  assert.ok(Array.isArray(lines))
  assert.equal(lines.length, 4)
  const step = (x: number, z = 0, y = 0, dt = 1 / 60) =>
    floor.update(dt, [
      { x, y, vx: 0.03 },
      { x: 2, z },
    ])
  const live = () => vectors.filter((p) => p.w > 0)
  step(0)
  step(0.3)
  step(0.3, 0, 0, 0)
  step(0.5)
  assert.equal(live().length, 1)
  step(0.61, 0.34)
  step(0.74, 0.53)
  assert.equal(live().length, 2)
  assert.ok(Math.abs(live()[1].x - (2 - 0.113)) < 0.00001)
  assert.ok(Math.abs(live()[1].y - (0.53 + 0.145)) < 0.00001)
  step(1, 0.53)
  assert.equal(live().length, 3)
  assert.ok(live()[0].y * live()[2].y < 0)
  step(1.45, 0.53, 0.2)
  step(1.9, 0.53, 0)
  step(-3, 0.53, 0)
  assert.equal(live().length, 3)
  floor.update(2, [])
  assert.equal(live().length, 0)
  floor.ripple(0, -0.25, 1.33)
  assert.deepEqual(live()[0].toArray(), [0, -0.25, 0, 1.33])
  floor.still()
  assert.equal(live().length, 0)
})
