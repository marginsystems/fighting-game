import * as THREE from 'three'
import { present } from './present.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { Ahead, PART, Turns, type AheadRenderer } from '../src/view/ahead.ts'
import { naming, titled } from '../src/fighter/shared/glsl.ts'
import { mixes, solid } from '../src/fighter/shared/materials.ts'

function renderer(programs: NonNullable<AheadRenderer['info']['programs']> = []): AheadRenderer {
  return {
    info: { programs },
    properties: { get: () => undefined },
    getContext: () => null,
    getRenderTarget: () => null,
    clippingPlanes: [],
    render() {},
    renderBufferDirect() {},
    compile() {},
  }
}
function drawMesh(gl: AheadRenderer, material: THREE.Material) {
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material)
  gl.renderBufferDirect(new THREE.Camera(), new THREE.Scene(), mesh.geometry, material, mesh, null)
}
const DONE = 0x91b1
const fake = () => {
  const log: string[] = [],
    done = new Set<string>()
  return {
    log,
    done,
    linkProgram: (p: string) => log.push('link ' + p),
    getProgramParameter: (p: string, what: number) => (what === DONE ? done.has(p) : 'about ' + p),
    useProgram: (p: string | null) => log.push('use ' + p),
    deleteProgram: (p: string | null) => log.push('drop ' + p),
  }
}

const until = async (is: () => boolean) => {
  while (!is()) await new Promise((go) => setTimeout(go, 1))
}

test('one thread stays free: no more programs than there is room for are built at the same time', () => {
  const c = fake()
  let again: (() => void) | null = null
  const t = new Turns(c, (f) => {
    again = f
  })
  c.linkProgram('a')
  c.linkProgram('b')
  c.linkProgram('c')
  assert.deepEqual(c.log, ['link a', 'link b', 'link c'])
  t.room = 2
  for (const p of ['d', 'e', 'f', 'g']) c.linkProgram(p)
  assert.deepEqual(c.log.slice(3), ['link d', 'link e'])
  assert.equal(c.getProgramParameter('f', DONE), false)
  assert.equal(c.getProgramParameter('d', DONE), false)
  present<() => void>(again)()
  assert.equal(c.log.length, 5)
  c.done.add('d')
  present<() => void>(again)()
  assert.deepEqual(c.log.slice(5), ['link f'])
  c.done.add('e').add('f')
  present<() => void>(again)()
  assert.deepEqual(c.log.slice(6), ['link g'])
})

test('the clock of the page brings the next one', async () => {
  const c = fake(),
    own = globalThis.setTimeout
  globalThis.setTimeout = new Proxy(own, {
    apply(target, that, args: unknown[]) {
      if (that !== undefined && that !== globalThis) throw new TypeError('Illegal invocation')
      const result: unknown = Reflect.apply(target, that, args)
      return result
    },
  })
  try {
    const t = new Turns(c)
    t.room = 1
    c.linkProgram('a')
    c.linkProgram('b')
  } finally {
    globalThis.setTimeout = own
  }
  c.done.add('a')
  await new Promise((go) => own(go, 40))
  assert.deepEqual(c.log, ['link a', 'link b'])
})

test('what is asked for in a rush goes before all that waits, in its own order', () => {
  const c = fake()
  let again: (() => void) | null = null
  const t = new Turns(c, (f) => {
      again = f
    }),
    log = () => c.log.filter((l) => l.startsWith('link')).map((l) => l.slice(5))
  t.room = 1
  for (const p of ['a', 'b', 'c']) c.linkProgram(p)
  new Ahead(renderer()).rush.call({ turns: t }, () => {
    c.linkProgram('x')
    c.linkProgram('y')
  })
  assert.equal(t.rush, 0)
  c.linkProgram('d')
  for (const p of ['a', 'x', 'y', 'b', 'c']) {
    c.done.add(p)
    present<() => void>(again)()
  }
  assert.deepEqual(log(), ['a', 'x', 'y', 'b', 'c', 'd'])
})
test('a program that is needed is built at once, one that is thrown away never', () => {
  const c = fake(),
    t = new Turns(c, () => {})
  t.room = 1
  for (const p of ['a', 'b', 'c', 'd']) c.linkProgram(p)
  assert.equal(c.getProgramParameter('c', 1), 'about c')
  c.useProgram('d')
  c.deleteProgram('b')
  assert.deepEqual(c.log, ['link a', 'link c', 'link d', 'use d', 'drop b'])
  assert.equal(t.wait.length, 0)
  c.done.add('a').add('c').add('d')
  t.next()
  c.linkProgram('e')
  assert.equal(c.log.at(-1), 'link e')
})

test('fighters whose parts are written the same share a program, others do not', () => {
  const one = { key: ' vesper' },
    two = { key: ' flint' },
    a = naming('fighter skin ', one, () => 'the same text'),
    b = naming('fighter skin ', two, () => 'the same text'),
    c = naming('fighter skin ', two, () => 'the same texT')
  assert.equal(a(), b())
  assert.notEqual(a(), c())
  let text = 'plain',
    n = 0
  const body = { key: '' },
    name = naming('x ', body, () => {
      n++
      return text
    }),
    was = name()
  text = 'looked into'
  assert.equal(name(), was)
  assert.equal(n, 1)
  body.key = 'c.r'
  assert.notEqual(name(), was)
  assert.match(titled('abc'), /^3 [0-9a-z]+$/)
})

test(
  'the wait asks only for the oldest program that is not done, takes newcomers along and leaves out what was thrown away',
  { timeout: 20000 },
  async () => {
    const made = (name: string) => ({
        name,
        ok: false,
        asked: 0,
        known: 0,
        isReady() {
          this.asked++
          return this.ok
        },
        getUniforms() {
          this.known++
        },
        getAttributes() {},
      }),
      [a, b, c, d] = ['a', 'b', 'c', 'd'].map(made),
      gl = renderer([a, b, c]),
      said: number[] = []
    let over = false
    const wait = new Ahead(gl)
      .ready((k) => said.push(k), null, 1)
      .then(() => {
        over = true
      })
    await until(() => a.asked > 2)
    assert.equal(b.asked + c.asked, 0)
    a.ok = true
    await until(() => b.asked > 1)
    assert.equal(c.asked, 0)
    assert.equal(over, false)
    gl.info.programs = [a, c, d]
    c.ok = true
    await until(() => d.asked > 1)
    assert.equal(over, false)
    d.ok = true
    await wait
    assert.deepEqual(
      [a, b, c, d].map((p) => p.known),
      [1, 0, 1, 1],
    )
    assert.ok(said.every((k) => k >= 0 && k <= 1))
  },
)

test('while others are still being built, what is done is drawn with once, and only once', async () => {
  const made = (name: string) => ({
      name,
      ok: false,
      isReady() {
        return this.ok
      },
      getUniforms() {},
      getAttributes() {},
    }),
    [a, b, c] = ['a', 'b', 'c'].map(made),
    at = new Map([
      ['skin', a],
      ['cloth', b],
      ['hall', c],
    ]),
    log: string[] = []
  const gl: AheadRenderer = {
      ...renderer([a, b, c]),
      properties: { get: (m) => ({ currentProgram: at.get(m.name) }) },
      renderBufferDirect(_cam, _scene, _g, m) {
        log.push(m.name)
      },
    },
    real = gl.renderBufferDirect,
    ahead = new Ahead(gl),
    draw = () => {
      for (const m of ['hall', 'skin', 'cloth', 'new'])
        drawMesh(gl, Object.assign(new THREE.MeshBasicMaterial(), { name: m }))
    }
  assert.equal(ahead.some(draw), 0)
  a.ok = true
  assert.equal(ahead.some(draw), 1)
  assert.equal(ahead.some(draw), 0)
  assert.deepEqual(log, ['skin'])
  assert.equal(gl.renderBufferDirect, real)
  assert.throws(() =>
    ahead.some(() => {
      throw new Error('broken')
    }),
  )
  assert.equal(gl.renderBufferDirect, real, 'a picture that breaks leaves nothing behind')
  let over = false
  const wait = ahead.ready(null, null, 1, draw).then(() => {
      over = true
    }),
    rest = () => new Promise((go) => setTimeout(go, 20))
  c.ok = true
  await rest()
  assert.equal(over, false)
  b.ok = true
  await wait
  assert.ok(log.filter((m) => m === 'skin').length === 1 && !log.includes('new'))
  const f = made('f'),
    g = made('g')
  let looks = 0,
    late = false
  gl.info.programs = [f, g]
  f.ok = true
  const last = new Ahead(gl).ready(null, null, 1, () => {
    looks++
    if (!late) return false
  })
  await until(() => looks > 2)
  late = true
  const before = looks
  await until(() => looks > before)
  const once = looks
  await rest()
  assert.equal(looks, once, 'nothing new is done: the same picture is not drawn again')
  g.ok = true
  await last
  const warn = console.warn,
    d = made('d'),
    e = made('e')
  let tries = 0,
    told = 0
  console.warn = () => {
    told++
  }
  gl.info.programs = [d, e]
  d.ok = true
  try {
    const still = new Ahead(gl)
      .ready(null, null, 1, () => {
        tries++
        throw new Error('broken')
      })
      .then(() => 'all there')
    await until(() => tries > 0)
    await rest()
    assert.equal(tries, 1, 'not again and again')
    e.ok = true
    assert.equal(await still, 'all there', 'the wait ends when everything is built')
    assert.equal(told, 1)
  } finally {
    console.warn = warn
  }
})

test('behind the loading picture everything is drawn with in small portions, and the card is waited for after each', async () => {
  const pairs = Array.from(
      { length: PART * 2 + 3 },
      () => [new THREE.MeshBasicMaterial(), { isReady: () => true, getUniforms() {}, getAttributes() {} }] as const,
    ),
    programs = new Map<THREE.Material, (typeof pairs)[number][1]>(pairs),
    drawn = new Set<THREE.Material>(),
    portions: number[] = [],
    said: number[] = []
  let here = 0,
    early = 3
  const gl: AheadRenderer = {
      ...renderer([...programs.values()]),
      properties: { get: (m) => ({ currentProgram: programs.get(m) }) },
      renderBufferDirect(_cam, _scene, _g, m) {
        here++
        drawn.add(m)
      },
    },
    draw = () => {
      if (early-- > 0) return false
      for (const m of programs.keys()) drawMesh(gl, m)
    }
  await new Ahead(gl).ready(
    (k) => said.push(k),
    null,
    1,
    draw,
    () => {
      if (here) portions.push(here)
      here = 0
      return Promise.resolve()
    },
  )
  assert.deepEqual(portions, [PART, PART, 3])
  assert.equal(drawn.size, programs.size)
  assert.equal(said.at(-1), 1)
  assert.ok(
    said.every((k, i) => !i || k >= said[i - 1]) && new Set(said).size > 3,
    'the line goes on with every portion',
  )
})

test(
  'one program that is not done for long does not keep the card from all the others',
  { timeout: 20000 },
  async () => {
    const pairs = Array.from({ length: PART + 3 }, (_, i) => {
        const program = { isReady: () => i > 0 || drawn.size > PART, getUniforms() {}, getAttributes() {} }
        return [new THREE.MeshBasicMaterial(), program] as const
      }),
      programs = new Map<THREE.Material, (typeof pairs)[number][1]>(pairs),
      drawn = new Set<THREE.Material>(),
      gl: AheadRenderer = {
        ...renderer([...programs.values()]),
        properties: { get: (m) => ({ currentProgram: programs.get(m) }) },
        renderBufferDirect(_cam, _scene, _g, m) {
          drawn.add(m)
        },
      }
    await new Ahead(gl).ready(
      null,
      null,
      1,
      () => {
        for (const m of programs.keys()) drawMesh(gl, m)
      },
      async () => {},
    )
    assert.equal(drawn.size, programs.size)
  },
)

test('the line never goes back, also when more programs are asked for while one waits', async () => {
  const now = new Set(['soon']),
    made = (when: string) => ({ isReady: () => now.has(when), getUniforms() {}, getAttributes() {} }),
    list = ['soon', 'late', 'late'].map(made),
    said: number[] = []
  let looks = 0
  await new Ahead(renderer(list)).ready(
    (k) => {
      said.push(k)
      if (said.length === 3) list.push(...Array.from({ length: 6 }, () => made('last')))
      if (said.length === 6) now.add('late')
      if (said.length === 10) now.add('last')
    },
    null,
    1,
    () => {
      looks++
    },
    async () => {},
  )
  assert.ok(looks > 0 && said.length >= 10)
  assert.ok(
    said.every((k, i) => k >= 0 && k <= 1 && (!i || k >= said[i - 1])),
    said.join(),
  )
})

test('what is left is drawn with bit by bit: so many for each picture, and once for each way it is mixed with what lies behind', () => {
  const made = (ok = true) => ({ isReady: () => ok }),
    [skin, hall, late] = [made(), made(), made(false)],
    solid = new THREE.MeshBasicMaterial(),
    clear = new THREE.MeshBasicMaterial({ transparent: true }),
    wall = new THREE.MeshBasicMaterial(),
    slow = new THREE.MeshBasicMaterial(),
    own = new THREE.MeshBasicMaterial(),
    programs = new Map<THREE.Material, ReturnType<typeof made>>([
      [solid, skin],
      [clear, skin],
      [wall, hall],
      [slow, late],
      [own, made()],
    ]),
    log: THREE.Material[] = []
  const gl: AheadRenderer = {
      ...renderer(),
      properties: { get: (m) => ({ currentProgram: programs.get(m) }) },
      renderBufferDirect(_cam, _scene, _g, m) {
        log.push(m)
      },
    },
    ahead = new Ahead(gl),
    draw = () => {
      for (const m of [solid, clear, wall, slow, own]) drawMesh(gl, m)
    }
  const visible = new THREE.Group()
  visible.add(new THREE.Mesh(new THREE.BufferGeometry(), solid), new THREE.Mesh(new THREE.BufferGeometry(), [wall]))
  ahead.met(visible)
  assert.equal(ahead.some(draw, 1), 1)
  assert.deepEqual(log, [clear], 'the skin stands there already, but not as something to look through')
  assert.equal(ahead.some(draw, 1), 1)
  assert.deepEqual(log, [clear, own], 'nothing that is not there yet, and nothing twice')
  assert.equal(ahead.some(draw), 0)
  assert.equal(ahead.behind, 1, 'one is still on its way: whoever waits for all of them has to come back')
  late.isReady = () => true
  assert.equal(ahead.some(draw), 1)
  assert.equal(ahead.some(draw), 0)
  assert.equal(ahead.behind, 0)
})

test('a dry run takes the planes of a cut over without building or drawing anything, and waits for no card', async () => {
  const cut = new THREE.MeshBasicMaterial({ clippingPlanes: [new THREE.Plane(), new THREE.Plane()] }),
    whole = new THREE.MeshBasicMaterial(),
    broken = new THREE.MeshBasicMaterial(),
    built: string[] = []
  let planes = 0,
    drawn = 0
  const gl: AheadRenderer = {
      ...renderer(),
      renderBufferDirect(_cam, _scene, _g, m) {
        planes = m.clippingPlanes?.length ?? 0
        m.customProgramCacheKey()
        drawn++
      },
      compile(scene) {
        scene.traverse((o) => {
          if (o instanceof THREE.Mesh) built.push(`${o.material === cut ? 'cut' : 'whole'} ${planes}`)
        })
      },
    },
    ahead = new Ahead(gl)
  const real = gl.renderBufferDirect
  await ahead.dry(() => {
    drawMesh(gl, cut)
    drawMesh(gl, whole)
    drawMesh(gl, cut)
  })
  assert.deepEqual(built, ['cut 2', 'whole 0'])
  assert.equal(drawn, 0)
  assert.equal(gl.renderBufferDirect, real, 'without a wait the renderer is itself again at once')
  gl.compile = () => {
    throw new Error('something else')
  }
  await assert.rejects(
    ahead.dry(() => drawMesh(gl, broken)),
    /something else/,
  )
  assert.equal(gl.renderBufferDirect, real)
})
test('until the start is over nothing is left out because it lies beside the picture', () => {
  const near = new THREE.Mesh(),
    far = new THREE.Mesh(),
    own = new THREE.Mesh(),
    group = new THREE.Group(),
    ahead = new Ahead(renderer())
  own.frustumCulled = false
  group.add(near, new THREE.Group(), far, own)
  const back = ahead.everywhere(group)
  assert.ok([near, far, own].every((o) => !o.frustumCulled))
  back()
  back()
  assert.deepEqual(
    [near, far, own].map((o) => o.frustumCulled),
    [true, true, false],
  )
})

const film = () => solid(new THREE.MeshPhysicalMaterial({ transparent: true, depthWrite: false }), true)

test('on a phone the film over a body needs nothing the body has not been drawn with', () => {
  const ahead = new Ahead(renderer()),
    program = {}
  ahead.used(program, solid(new THREE.MeshPhysicalMaterial(), true), true)
  assert.equal(ahead.used(program, film()), true)
})

test('a body that is drawn without mixing leaves the film to be drawn ahead', () => {
  const ahead = new Ahead(renderer()),
    program = {}
  ahead.used(program, solid(new THREE.MeshPhysicalMaterial()), true)
  assert.equal(ahead.used(program, film()), false)
})

test('whoever wears the programs of a body can take over its way of mixing', () => {
  for (const mixed of [true, false]) {
    const body = solid(new THREE.MeshPhysicalMaterial(), mixed),
      double = solid(new THREE.MeshPhysicalMaterial(), mixes(body))
    assert.equal(mixes(body), mixed)
    assert.equal(double.blending, body.blending)
    assert.equal(double.transparent, false)
  }
})

test('what only a scene shows is noted in the dry run and drawn once, in the kind of target it belongs to', async () => {
  const drops = new THREE.ShaderMaterial({ name: 'drops' }),
    steel = new THREE.MeshStandardMaterial({ name: 'steel' }),
    stone = new THREE.MeshStandardMaterial({ name: 'stone' }),
    skin = new THREE.MeshPhysicalMaterial({ name: 'skin' }),
    late = new THREE.ShaderMaterial({ name: 'late' }),
    programs = new Map<THREE.Material, object>([drops, steel, stone, skin, late].map((m) => [m, {}])),
    picture = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType }),
    shadow = new THREE.WebGLRenderTarget(8, 8),
    many = new THREE.InstancedBufferGeometry(),
    log: string[] = []
  many.instanceCount = 0
  let target = picture
  const gl: AheadRenderer = {
      ...renderer(),
      properties: {
        get(m) {
          const p = programs.get(m)
          return p && { currentProgram: p, programs: new Map([['', p]]) }
        },
      },
      getRenderTarget: () => target,
      renderBufferDirect(_cam, _scene, g, m) {
        m.customProgramCacheKey()
        const copies = g instanceof THREE.InstancedBufferGeometry ? ` x${g.instanceCount}` : ''
        log.push(`${m.name}${copies} in ${target === picture ? 'picture' : 'shadow'}`)
      },
    },
    ahead = new Ahead(gl),
    put = (m: THREE.Material, g = new THREE.BufferGeometry()) =>
      gl.renderBufferDirect(new THREE.Camera(), new THREE.Scene(), g, m, new THREE.Mesh(g, m), null),
    all = () => {
      put(drops, many)
      for (const m of [steel, stone, skin]) put(m)
    },
    draw = () => {
      for (target of [shadow, picture]) for (let i = 0; i < 3; i++) put(skin)
    }
  await new Ahead(gl).dry(all)
  let scene = false
  await ahead.dry(
    () => {
      put(skin)
      scene = true
      all()
    },
    () => scene,
  )
  assert.deepEqual(log, [])
  assert.equal(ahead.debts.length, 3, 'a body is no matter of a scene')
  ahead.used(programs.get(stone) ?? {}, stone, true)
  assert.equal(ahead.pay(draw), true)
  assert.deepEqual(log, ['drops x1 in picture'])
  assert.equal(many.instanceCount, 0)
  assert.equal(ahead.pay(draw), true)
  assert.deepEqual(log.slice(1), ['steel in picture'])
  assert.equal(ahead.pay(draw), false, 'the stone has been on the screen already')
  assert.equal(log.length, 2)
  ahead.debts.push({ geometry: many, material: late, object: new THREE.Mesh(), group: null, at: 'elsewhere' })
  assert.equal(ahead.pay(draw), false, 'no target of its kind in this picture')
  assert.equal(log.length, 2)
  assert.equal(ahead.used(programs.get(late) ?? {}, late), false, 'and it does not count as drawn')
})

test('a shower without a single drop has not been drawn, until there is one', () => {
  const program = {},
    material = new THREE.ShaderMaterial(),
    drops = new THREE.InstancedBufferGeometry(),
    splash = new THREE.Mesh(drops, material),
    scene = new THREE.Scene().add(splash)
  let drawn = 0
  const gl: AheadRenderer = {
      ...renderer(),
      properties: { get: () => ({ currentProgram: program }) },
      renderBufferDirect() {
        drawn++
      },
    },
    ahead = new Ahead(gl),
    some = () => ahead.some(() => gl.renderBufferDirect(new THREE.Camera(), scene, drops, material, splash, null))
  drops.instanceCount = 0
  ahead.met(scene)
  assert.equal(some(), 0)
  assert.equal(ahead.used(program, material), false)
  drops.instanceCount = 5
  assert.equal(some(), 1)
  assert.equal(some(), 0)
  assert.equal(drawn, 1)
})
