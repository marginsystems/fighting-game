import { renderer } from './render-callbacks.ts'
import { isMesh } from '../src/geometry.ts'
import type { Projectile } from '../src/fx/emission.ts'
import type { Vec3 } from '../src/math.ts'
import { chance } from '../src/math.ts'
import { present } from './present.ts'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createFx } from '../src/fx/index.ts'
import { createLightning } from '../src/fx/lightning.ts'
import { Smoke } from '../src/fx/smoke.ts'
import { uniforms } from '../src/fx/uniforms.ts'
import { FIGHTERS } from '../src/sim/moves.ts'

function attributes(mesh: THREE.Mesh) {
  const a = mesh.geometry.attributes.iA
  assert.ok(a instanceof THREE.InterleavedBufferAttribute)
  return a.data
}
function find(group: THREE.Group, name: string): THREE.Mesh {
  const obj = group.getObjectByName(name)
  assert.ok(isMesh(obj))
  return obj
}

test('warm shows the effects once, as often as it is called, and then puts them away', async () => {
  const warn = console.warn
  console.warn = () => {}
  const fx = createFx({ base: '' }),
    cam = new THREE.PerspectiveCamera(),
    next = () => {
      fx.update(1 / 60, cam, 1 / 60)
      fx.bolts([])
    },
    visible = () => {
      const all: THREE.Mesh[] = []
      fx.group.traverse((m) => {
        if (isMesh(m) && m.visible) all.push(m)
      })
      return all
    }
  for (const time of ['the shaders', 'the picture that is really drawn']) {
    await fx.warm(null, null, cam)
    next()
    const seen = visible()
    assert.ok(seen.length > 6, `for ${time} ${seen.length} effects are there`)
    assert.ok(
      ['fx floor plates', 'fx floor bed', 'fx coals', 'fx casting'].every((n) => seen.some((m) => m.name === n)),
      `for ${time} the floor of Bram, the coals of Wren and the casting of Mako are there`,
    )
    assert.ok(
      seen.some((m) => /lightning/.test(m.name)),
      `for ${time} the lightning of the Dawn Mage is there`,
    )
    const scene = new THREE.Scene()
    for (const m of seen) {
      const material = Array.isArray(m.material) ? m.material[0] : m.material
      m.onAfterRender(renderer, scene, cam, m.geometry, material, fx.group)
    }
    next()
    assert.equal(visible().length, 0, `after ${time} nothing is left`)
  }
  console.warn = warn
  fx.dispose()
})

test('a slam throws everything up where it lands: the same slam in the back of the hall is the one of the ring, only further back', () => {
  const warn = console.warn
  console.warn = () => {}
  const seen = new Map<string, number>()
  const [ring, back] = [undefined, -4].map((z) => {
    const fx = createFx({ base: '' }),
      all: [string, THREE.TypedArray][] = []
    fx.slam({ x: 1, z, power: 1 })
    fx.group.traverse((m) => {
      if (isMesh(m) && m.geometry.attributes.iA instanceof THREE.InterleavedBufferAttribute)
        all.push([m.name, attributes(m).array])
    })
    return all
  })
  console.warn = warn
  ring.forEach(([name, a], k) => {
    const b = back[k][1]
    a.forEach((v, i) => {
      if (v === b[i]) return
      assert.ok(Math.abs(b[i] - v + 4) < 1e-4, `${name}: ${v} became ${b[i]}`)
      seen.set(name, (seen.get(name) || 0) + 1)
    })
  })
  for (const [name, least] of [
    ['fx sparks', 50],
    ['fx stones', 10],
    ['fx smoke', 10],
    ['fx marks', 2],
  ] as const)
    assert.ok(present(seen.get(name)) >= least, `${name}: ${seen.get(name)}`)
})

test('only the one who strikes leaves a smear: not who gets up or falls, nobody whose whole body is carried along, and whoever is struck loses it at once', () => {
  const trail = (swings: boolean, hit = false, flash = false) => {
    const fx = createFx({ base: '' }),
      cam = new THREE.PerspectiveCamera()
    cam.position.set(0, 1, 5)
    let x = 0
    const at: Record<string, Vec3> = { head: [0, 1.6, 0], shinR: [0, 0.5, 0], footR: [0, 0.1, 0], toeR: [0.1, 0.1, 0] },
      where = (n: string) => at[n],
      seen = []
    const mesh = find(fx.group, 'fx trails')
    const strong = () => {
      const w = mesh.geometry.attributes.way.array
      let k = 0
      for (let i = 3; i < w.length; i += 4) k = Math.max(k, w[i])
      return mesh.visible ? k : 0
    }
    for (let i = 0; i < 14; i++) {
      if (i === 8 && hit) fx.hit({ x: 0, y: 1, side: 0, by: 1, kind: 'solid', dir: 1, level: 'mid' })
      x += 0.35
      at.shinR[0] = flash ? x : x * 0.4
      at.footR[0] = x
      at.toeR[0] = x + 0.1
      if (flash) at.root = [x, 1, 0]
      fx.follow(0, where, 1 / 60, swings)
      fx.update(1 / 60, cam, 1 / 60)
      seen.push(strong())
    }
    fx.dispose()
    return seen
  }
  const kick = trail(true),
    rise = trail(false),
    struck = trail(true, true),
    flash = trail(true, false, true)
  assert.ok(Math.max(...kick) > 0.3 && present(kick.at(-1)) > 0.3, 'a kick shows its way')
  assert.equal(Math.max(...rise), 0, 'getting up shows none')
  assert.equal(Math.max(...flash), 0, 'a flash step of the whole body shows none')
  assert.ok(struck[7] > 0.3, 'the kick was seen until the blow')
  assert.equal(struck.at(-1), 0, 'and is gone five pictures later')
})

const SHOT = { x: -1, y: 1.15, v: 5.6, r: 0.26, life: 1.6, look: 'fire', dir: 1, side: 0 }
type Flight = typeof SHOT & Projectile & { prevX: number }
function ring(quality = 'high') {
  const fx = createFx({ base: '', quality }),
    cam = new THREE.PerspectiveCamera()
  cam.position.set(0, 1.2, 5)
  let id = 1
  const list: Flight[] = [],
    mesh: Record<string, THREE.Mesh> = {}
  fx.group.traverse((m) => {
    if (isMesh(m)) mesh[m.name] = m
  })
  const flash = attributes(mesh['fx flash'])
  const burning = () => {
    const all = []
    for (let i = 0; i < 14; i++) {
      const k = i * flash.stride,
        d = flash.array
      if (d[k + 7] > 0 && d[k + 11] === 4)
        all.push({
          i,
          x: d[k],
          y: d[k + 1],
          size: d[k + 8],
          tear: d[k + 12],
          run: d[k + 13],
          left: d[k + 8] * (1 - d[k + 12]),
        })
    }
    return all
  }
  const next = (n = 1, each?: (i: number) => void, dt = 1 / 60) => {
    for (let i = 0; i < n; i++) {
      each?.(i)
      fx.update(dt, cam, dt)
      for (const s of list) {
        s.prevX = s.x
        s.x += s.dir * s.v * dt
      }
      fx.shots(list)
    }
  }
  return {
    fx,
    list,
    mesh,
    burning,
    next,
    add: (o: Partial<Flight> = {}) => {
      const s = { ...SHOT, id: id++, prevX: SHOT.x, ...o }
      s.prevX = s.x
      list.push(s)
      return s
    },
  }
}
const silent = (fn: () => void) => () => {
  const warn = console.warn
  console.warn = () => {}
  try {
    fn()
  } finally {
    console.warn = warn
  }
}

test(
  'a ball of fire burns only while it flies: one card, its depth in the full picture, nothing before and nothing after',
  silent(() => {
    for (const quality of ['high', 'low']) {
      const { fx, list, mesh, burning, next, add } = ring(quality),
        depth = () => !!mesh['fx flash depth']?.visible
      assert.equal('fx flash depth' in mesh, quality === 'high')
      next(5)
      assert.equal(mesh['fx flash'].visible, false)
      assert.equal(depth(), false, 'no ball, no draw call')
      add()
      next(12)
      assert.equal(burning().length, 1)
      assert.ok(mesh['fx flash'].visible)
      assert.equal(depth(), quality === 'high')
      assert.ok(Math.abs(burning()[0].x - list[0].x) < 0.2, 'it is where the rules have it')
      list.length = 0
      next(1)
      assert.equal(burning().length, 1, 'nothing vanishes in one picture')
      next(60)
      assert.equal(burning().length, 0)
      assert.equal(depth(), false)
      fx.dispose()
    }
  }),
)

test(
  'nothing of a ball jumps from one picture to the next: it grows, flies and tears apart',
  silent(() => {
    const { fx, list, burning, next, add } = ring()
    let was = 0,
      x: number | null = null
    add()
    const look = () => {
      const q = burning()[0],
        left = q?.left ?? 0
      if (q && x !== null) assert.ok(Math.abs(q.x - x) < 0.14, `it jumped ${q.x - x}`)
      assert.ok(Math.abs(left - was) < 0.11, `from ${was} to ${left}`)
      was = left
      x = q ? q.x : null
    }
    for (let i = 0; i < 40; i++) {
      next()
      look()
    }
    assert.ok(was > 0.2)
    list.length = 0
    for (let i = 0; i < 50; i++) {
      next()
      look()
    }
    assert.equal(was, 0)
    fx.dispose()
  }),
)

test(
  'a slow machine, a pause and a hit stop do not blow the ball out',
  silent(() => {
    const { fx, burning, next, add } = ring()
    add({ v: 1 })
    next(12, undefined, 0.05)
    assert.ok(burning().length === 1 && burning()[0].tear < 0.01, 'twenty pictures a second')
    next(30, undefined, 0)
    assert.ok(burning().length === 1 && burning()[0].tear < 0.01, 'a pause')
    fx.dispose()
  }),
)

test(
  'a larger, hot ball is larger in the picture',
  silent(() => {
    const size = (o: Partial<Flight>) => {
      const { fx, burning, next, add } = ring()
      add(o)
      next(30)
      const s = burning()[0].size
      fx.dispose()
      return s
    }
    assert.ok(size({ r: 0.34, hot: true }) / size({}) > 1.2)
  }),
)

test(
  'fire that gathers between the hands goes over into the shot, and goes out when the throw is stopped',
  silent(() => {
    const { fx, burning, next, add } = ring(),
      charge = (i: number) => fx.charge(0, [-1.3, 1, 0.2], [-1.2, 1, 0.3], i / 20, 0.26, false, 1)
    next(20, charge)
    const [a] = burning()
    assert.equal(burning().length, 1)
    assert.ok(a.size > 0.1 && a.run < 0.4)
    add({ x: -1 })
    next(4)
    assert.equal(burning().length, 1, 'the same fire flies on')
    assert.equal(burning()[0].i, a.i)
    next(12)
    assert.ok(burning()[0].run > 0.8)
    fx.dispose()
    const b = ring()
    b.next(12, (i) => b.fx.charge(1, [1, 1, 0], [1.1, 1, 0], i / 20))
    assert.equal(b.burning().length, 1)
    b.next(2)
    assert.equal(b.burning().length, 1)
    b.next(40)
    assert.equal(b.burning().length, 0)
    b.fx.dispose()
  }),
)

test(
  'the hands are found by their bones, whoever throws',
  silent(() => {
    const { fx, burning, next } = ring(),
      at: Record<string, Vec3> = { foreL: [0, 1, 0], handL: [0.2, 1, 0], foreR: [0, 0.9, 0], handR: [0.2, 0.9, 0] }
    next(8, (i) => fx.gather(0, (b) => at[b], i / 20, 0.26, false, 1))
    const [q] = burning()
    assert.ok(Math.abs(q.x - 0.29) < 0.02 && Math.abs(q.y - 0.95) < 0.02)
    fx.dispose()
  }),
)

test(
  'two balls that meet blow out together, one that dies alone does not, and a hot one that survives burns on',
  silent(() => {
    const count = (both: boolean) => {
      const { fx, list, mesh, next, add } = ring()
      add({ x: -0.5 })
      if (both) add({ x: 0.5, dir: -1, side: 1 })
      next(4)
      const d = attributes(mesh['fx sparks']),
        n = () => {
          let k = 0
          for (let i = 96; i < d.count; i++) if (d.array[i * d.stride + 8]) k++
          return k
        },
        was = n()
      fx.burst({ x: 0, y: 1.15, small: true, look: 'fire' })
      const more = n() - was
      list.length = 0
      next(1)
      fx.dispose()
      return more
    }
    assert.ok(count(true) > count(false) * 2, 'only a meeting blows out')
    const { fx, list, burning, next, add } = ring()
    add({ x: -0.5, hot: true, r: 0.34 })
    add({ x: 0.5, dir: -1, side: 1 })
    next(4)
    fx.burst({ x: 0, y: 1.15, small: true, look: 'fire' })
    list.pop()
    next(50)
    assert.equal(burning().length, 1)
    assert.ok(burning()[0].size > 0.3 && burning()[0].tear < 0.01)
    fx.dispose()
  }),
)

test(
  'a throw right in front of a body bursts as well, although no picture has shown the ball, and then goes out',
  silent(() => {
    const flames = (look: string, quality: string) => {
      const { fx, burning, next } = ring(quality)
      next(2)
      fx.shoot({ side: 0, look, dir: 1, x: 0, y: 1.1 })
      fx.hit({ x: 0, y: 1.1, side: 1, by: 0, dir: 1, kind: 'solid', level: 'mid', move: 'shot' })
      next(2)
      const n = burning().length
      next(50)
      assert.equal(burning().length, 0)
      fx.dispose()
      return n
    }
    assert.ok(flames('fire', 'high') >= 3)
    assert.ok(flames('fire', 'low') < flames('fire', 'high'), 'a phone draws fewer')
    assert.equal(flames('knife', 'high'), 0)
  }),
)

test('a flash that has died has no reach either, here and in the hall: nobody works out a lamp without light', () => {
  const v4 = () => [0, 1, 2, 3].map(() => new THREE.Vector4()),
    v3 = () => [0, 1, 2, 3].map(() => new THREE.Vector3()),
    hall = {
      uFlashAt: { value: v4() },
      uFlashCol: { value: v3() },
      uPourAt: { value: new THREE.Vector3() },
      uDoorAt: { value: new THREE.Vector3() },
      uHot: { value: 1 },
      uDoor: { value: 0 },
    }
  const fx = createFx({ base: '', quality: 'high' }),
    scene = new THREE.Scene(),
    cam = new THREE.PerspectiveCamera()
  cam.position.set(0, 1.2, 5)
  scene.add(
    fx.group,
    Object.assign(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ uniforms: hall })), {
      name: 'wall',
    }),
  )
  fx.lamp([1, 1, 0], [1, 0.5, 0.2], 3, 5)
  fx.update(1 / 60, cam)
  const lit = hall.uFlashAt.value.filter((a) => a.w > 0),
    on = hall.uFlashCol.value.filter((c) => c.x > 0)
  assert.ok(lit.some((a) => a.w === 5 && a.x === 1))
  assert.equal(lit.length, on.length, 'as many with a reach as give light')
  for (let i = 0; i < 180; i++) fx.update(1 / 60, cam)
  assert.ok(hall.uFlashCol.value.every((c) => c.x + c.y + c.z === 0))
  assert.ok(hall.uFlashAt.value.every((a) => a.w === 0))
  fx.dispose()
})

test('where the floor is stone, slabs of stone come up, and steel stays steel everywhere else', () => {
  const plates = (paved?: string) => {
    const fx = createFx({ base: '', paved })
    const m = find(fx.group, 'fx floor plates')
    assert.ok(m.material instanceof THREE.ShaderMaterial)
    const d = m.material.defines
    fx.dispose()
    return d
  }
  assert.ok('FLAG' in plates('stone'))
  assert.ok(!('FLAG' in plates()))
  assert.ok('PLATE' in plates('stone'))
  assert.match(readFileSync(new URL('../src/stage/shrine/index.ts', import.meta.url), 'utf8'), /paved: 'stone'/)
  assert.match(readFileSync(new URL('../src/view/world.ts', import.meta.url), 'utf8'), /paved: stage\.paved/)
})

test('the ball of lightning stays up where one can crouch under it, bursts when it meets somebody and only goes out at its end', () => {
  const group = new THREE.Group(),
    l = createLightning(group, () => {}, { add() {} }),
    ball = { ...FIGHTERS.ranger.moves['bS+'].shots[0], id: 4, side: 0, dir: 1, prevX: 0, x: 0, y: 1.62 },
    mesh = group.children[0]
  assert.ok(isMesh(mesh))
  const { position, color } = mesh.geometry.attributes
  const seen = (shots: Parameters<typeof l.draw>[0], dt = 1 / 60) => {
    l.draw(shots)
    const n = mesh.visible ? mesh.geometry.drawRange.count / 6 : 0
    let low = 9,
      light = 0
    for (let i = 0; n && i < position.count; i++) {
      const k = color.getX(i) + color.getY(i) + color.getZ(i)
      if (i < (n / 6 + 1) * 7 && k > 0.05) {
        low = Math.min(low, position.getY(i))
        light = Math.max(light, k)
      }
    }
    l.pass(dt)
    return { low, light }
  }
  for (let t = 1; t < ball.life * 60 - 30; t += 3) {
    const { low, light } = seen([{ ...ball, t }])
    assert.ok(light > 5, `step ${t}`)
    assert.ok(low > 1, `step ${t}: down to ${low}`)
  }
  assert.ok(present(l.near(0.2, 1.6)).left > 0.1)
  assert.equal(l.near(2, 1.6), undefined)
  seen([{ ...ball, t: ball.life * 60 }])
  assert.ok(present(l.near(0, 1.62)).left < 0.1, 'at its end one knows that it only goes out')
  seen([])
  assert.equal(l.near(0, 1.62), undefined, 'a bolt that ends there later is no ball')
  l.pop(0, 1.62, 0.25, 1)
  assert.ok(seen([]).light > 5)
  for (let i = 0; i < 20; i++) seen([])
  assert.equal(seen([]).light, 0)
})

test('an effect sends the places it has used since it was empty, not all it has', async () => {
  const { Pool, quad } = await import('../src/fx/pool.ts'),
    p = new Pool({ count: 40, rows: 1, base: quad(), material: new THREE.ShaderMaterial() }),
    count = () => p.geometry.instanceCount
  p.flush(0)
  assert.equal(count(), 0)
  for (let i = 0; i < 5; i++) p.take(2)
  p.flush(1)
  assert.deepEqual([count(), p.mesh.visible], [5, true])
  p.take(4)
  p.flush(3)
  assert.equal(count(), 6)
  p.flush(5)
  assert.equal(p.mesh.visible, false)
  p.take(9)
  p.flush(6)
  assert.deepEqual([count(), p.at], [1, 1])
  for (let i = 0; i < 45; i++) p.take(9)
  p.flush(7)
  assert.equal(count(), 40)
  p.flush(20, true)
  assert.deepEqual([count(), p.mesh.visible], [40, true])
  p.clear()
  p.flush(0)
  assert.equal(count(), 0)
})
test('what lays the smoke into its sheets is asked for at once and goes again, also when no picture comes', async () => {
  const gone: string[] = [],
    unavailable = (): never => {
      throw new Error('A missing smoke sheet cannot be rendered')
    },
    renderer = {
      domElement: null,
      toneMapping: THREE.NoToneMapping,
      renderBufferDirect: unavailable,
      render: unavailable,
      getRenderTarget: unavailable,
      setRenderTarget: unavailable,
      compile(scene: THREE.Scene) {
        scene.traverse((o) => {
          if (!isMesh(o)) return
          assert.ok(o.material instanceof THREE.ShaderMaterial)
          o.material.addEventListener('dispose', () => gone.push('program'))
          o.geometry.addEventListener('dispose', () => gone.push('shape'))
          gone.push('asked')
        })
      },
    },
    { warn } = console
  console.warn = () => {}
  try {
    const smoke = new Smoke(uniforms(), chance(7), { renderer, quality: 'low', count: 4, base: 'nowhere/' })
    assert.deepEqual(gone, ['asked'])
    await smoke.ready
    assert.deepEqual(gone, ['asked', 'program', 'shape'])
    assert.equal(smoke.full, false)
  } finally {
    console.warn = warn
  }
})
