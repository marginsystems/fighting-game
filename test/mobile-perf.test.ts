import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import * as THREE from 'three'
import { fresh, pictureBank, type PictureCard } from '../src/stage/pictures.ts'
import { capture } from '../src/stage/environment.ts'
import { Optics, type OpticalRenderer } from '../src/view/optics.ts'
import { Hurt } from '../src/fighter/shared/hurt.ts'
import type { Painted } from '../src/fighter/shared/wound-paint.ts'
import { Xray } from '../src/fighter/shared/xray.ts'
import type { BoneFile, XrayBody } from '../src/fighter/shared/xray_fit.ts'
import { disposeTexture } from '../src/fighter/shared/images.ts'
import { LAYERS, kitOf, releaseKit } from '../src/fighter/shared/kit.ts'
import { createEvents } from '../src/events.ts'
import { isRecord } from '../src/data.ts'
import { isMesh } from '../src/geometry.ts'
import { CAST, passengerRig } from '../src/stage/crossing/passengerRig.ts'
import { inflate } from '../src/stage/crossing/passengerFile.ts'
import { passengers } from '../src/stage/crossing/passengers.ts'
import type { CabinUniforms } from '../src/stage/crossing/cabinLight.ts'
import type { createAudio } from '../src/audio/index.ts'
import type { Fighter } from '../src/fighter/create.ts'
import type { BodyPart } from '../src/fighter/shared/load.ts'
import type { Kit } from '../src/fighter/shared/kit.ts'

interface MockBitmap {
  shut: boolean
  width: number
  height: number
  orientation: string | undefined
  close(): void
}
interface DrawRecord {
  target: THREE.WebGLRenderTarget | null
  what: THREE.Object3D
}

function opticalRenderer(samples: (format: number) => readonly number[]): OpticalRenderer {
  return {
    getContext: () => ({
      RGBA16F: 1,
      DEPTH_COMPONENT24: 2,
      RENDERBUFFER: 3,
      SAMPLES: 4,
      getInternalformatParameter: (_target, format) => samples(format),
      drawElements() {},
      drawArrays() {},
    }),
    shadowMap: { autoUpdate: true },
    info: { render: { triangles: 0 } },
    setRenderTarget() {},
    clear() {},
    render() {},
  }
}

function fakeHurtRenderer(draws: DrawRecord[], cleared: (THREE.WebGLRenderTarget | null)[]): THREE.WebGLRenderer {
  let current: THREE.WebGLRenderTarget | null = null
  const renderer = {
    autoClear: true,
    shadowMap: { autoUpdate: true },
    getRenderTarget: () => current,
    setRenderTarget(target: THREE.WebGLRenderTarget | null) {
      current = target
    },
    getClearColor: (out: THREE.Color) => out.set(0),
    setClearColor() {},
    getClearAlpha: () => 1,
    clear() {
      cleared.push(current)
    },
    render(what: THREE.Object3D) {
      draws.push({ target: current, what })
    },
  }
  return renderer as unknown as THREE.WebGLRenderer
}

function simpleBodyPart(kind: BodyPart['kind'] = 'skin'): BodyPart {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0.2, 1, 0, 0, 1.2, 0]), 3))
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), 3))
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0.1, 0.1, 0.5, 0.1, 0.1, 0.5]), 2))
  g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), 4))
  g.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]), 4))
  g.setIndex([0, 1, 2])
  return {
    name: kind,
    kind,
    geometry: g,
    twin: { id: new Uint32Array([0, 1, 2]), count: 3 },
    shapes: null,
    dict: null,
    extras: {},
    src: { map: false, color: null, roughness: 1 },
  }
}

function fakeHurtBody(sweat = 0): Fighter {
  const body = {
    who: 'sable',
    facing: 1,
    group: new THREE.Group(),
    bones: [{ name: 'pelvis', up: -1, p: [0, 1, 0], q: [0, 0, 0, 1], ours: 'chest' }],
    index: new Map([
      ['pelvis', 0],
      ['Head', 0],
    ]),
    P: [[0, 1, 0]],
    D: [[0, 0, 0, 1]],
    pose: new Float32Array(16),
    u: { uSweat: { value: sweat } },
  }
  return body as unknown as Fighter
}

function fakeKit(): Kit {
  const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1)
  return { black } as unknown as Kit
}

function globals() {
  const old = new Map<string, PropertyDescriptor | undefined>()
  return {
    put(key: string, value: unknown) {
      if (!old.has(key)) old.set(key, Object.getOwnPropertyDescriptor(globalThis, key))
      Object.defineProperty(globalThis, key, { value, configurable: true, writable: true })
    },
    end() {
      for (const [key, desc] of old) {
        if (desc) Object.defineProperty(globalThis, key, desc)
        else Reflect.deleteProperty(globalThis, key)
      }
      old.clear()
    },
  }
}

function hasWebpAlpha(file: string): boolean {
  const b = readFileSync(file),
    k = b.toString('latin1', 12, 16)
  return k === 'VP8X' ? !!(b[20] & 16) : k === 'VP8L' ? !!(b[24] & 16) : false
}

test('pictureBank isolates per-stage restore registries, bounds decodes, and preserves flipY orientation across webglcontextrestored', async (t) => {
  const env = globals()
  const orientations = new Map<string, (string | undefined)[]>()
  const bits: MockBitmap[] = []
  const uploaded: [THREE.Texture, boolean][] = []
  let open = 0
  let peak = 0
  let loaderCalls = 0
  const dom = new EventTarget()
  const card: PictureCard = {
    domElement: dom,
    initTexture(tex) {
      const img: unknown = tex.image
      assert.ok(isRecord(img) && img.shut === false)
      uploaded.push([tex, tex.flipY])
    },
  }
  const rest = (ms: number) => new Promise<void>((go) => setTimeout(go, ms))
  t.mock.method(THREE.TextureLoader.prototype, 'loadAsync', (url: string) => {
    loaderCalls++
    const tex = new THREE.Texture()
    tex.name = url
    return Promise.resolve(tex)
  })
  env.put('ImageData', class {})
  env.put('fetch', (url: string) => Promise.resolve({ ok: true, status: 200, blob: () => Promise.resolve({ url }) }))
  env.put('createImageBitmap', async (from: { url?: string }, wish: ImageBitmapOptions = {}) => {
    const { premultiplyAlpha, colorSpaceConversion, imageOrientation } = wish
    if (!from.url) return { close() {} }
    assert.deepEqual([premultiplyAlpha, colorSpaceConversion], ['none', 'none'])
    const list = orientations.get(from.url) ?? []
    list.push(imageOrientation)
    orientations.set(from.url, list)
    peak = Math.max(peak, ++open)
    await rest(2)
    const b: MockBitmap = {
      shut: false,
      width: 32,
      height: 16,
      orientation: imageOrientation,
      close() {
        assert.ok(!b.shut)
        b.shut = true
        open--
      },
    }
    bits.push(b)
    return b
  })
  try {
    const bankA = pictureBank(card, true)
    const bankB = pictureBank(card, true)
    const [flipped, unflipped, alpha, ...extra] = await Promise.all([
      bankA.load('crossing/sky.webp', { flip: true }),
      bankA.load('crossing/rider.webp', { flip: false }),
      bankA.load('shrine/fern.webp', { flip: true, four: true }),
      bankB.load('market/a.webp', { flip: true }),
      bankB.load('market/b.webp', { flip: false }),
      bankB.load('market/c.webp', { flip: true }),
    ])
    assert.ok(peak <= 2, `peak concurrency was ${peak}`)
    assert.equal(loaderCalls, 1)
    assert.equal(alpha.flipY, true)
    assert.equal(flipped.flipY, false)
    assert.equal(unflipped.flipY, false)
    assert.ok(bits.every((b) => b.shut) && open === 0)
    assert.deepEqual(orientations.get('crossing/sky.webp'), ['flipY'])
    assert.deepEqual(orientations.get('crossing/rider.webp'), [undefined])
    assert.deepEqual(orientations.get('market/a.webp'), ['flipY'])
    assert.deepEqual(orientations.get('market/b.webp'), [undefined])

    bankB.dispose()
    uploaded.length = 0
    dom.dispatchEvent(new Event('webglcontextrestored'))
    await rest(40)
    assert.deepEqual(
      uploaded.map(([tex]) => tex),
      [flipped, unflipped],
    )
    assert.deepEqual(orientations.get('crossing/sky.webp'), ['flipY', 'flipY'])
    assert.deepEqual(orientations.get('crossing/rider.webp'), [undefined, undefined])
    assert.deepEqual(orientations.get('market/a.webp'), ['flipY'])
    assert.equal(extra.length, 3)

    const refreshed = await fresh(flipped)
    assert.equal(refreshed, flipped)
    assert.deepEqual(orientations.get('crossing/sky.webp'), ['flipY', 'flipY', 'flipY'])
    assert.ok(bits.every((b) => b.shut) && open === 0)

    bankA.dispose()
    uploaded.length = 0
    dom.dispatchEvent(new Event('webglcontextrestored'))
    await rest(20)
    assert.equal(uploaded.length, 0)

    const bankC = pictureBank(card, true)
    const disposed = new Set<THREE.Texture>()
    const [c1, c2] = await Promise.all([
      bankC.load('crossing/wood.webp', { flip: true }),
      bankC.load('shrine/grass.webp', { flip: true, four: true }),
    ])
    c1.addEventListener('dispose', () => disposed.add(c1))
    c2.addEventListener('dispose', () => disposed.add(c2))
    let releaseLate: (() => void) | null = null
    const lateFetch = new Promise<void>((go) => {
      releaseLate = go
    })
    env.put('fetch', async (url: string) => {
      await lateFetch
      return { ok: true, status: 200, blob: () => Promise.resolve({ url }) }
    })
    uploaded.length = 0
    const pendingLate = bankC.load('crossing/late.webp', { flip: true })
    bankC.dispose(true)
    assert.equal(disposed.has(c1), true)
    assert.equal(disposed.has(c2), true)
    const finishLate = releaseLate as (() => void) | null
    assert.ok(finishLate)
    finishLate()
    await pendingLate
    assert.equal(uploaded.length, 0)
  } finally {
    env.end()
  }
})

test('capture() awaits fresh(sky) before rebuilding PMREM on webglcontextrestored', async (t) => {
  const env = globals()
  const order: string[] = []
  const dom = new EventTarget()
  let releaseRestore: (() => void) | null = null
  let restoreCount = 0
  const renderer = {
    domElement: dom,
    compile() {},
    initTexture() {
      order.push('upload-sky')
    },
  } as unknown as THREE.WebGLRenderer
  t.mock.method(THREE.PMREMGenerator.prototype, 'fromScene', () => {
    order.push('pmrem')
    return new THREE.WebGLRenderTarget(8, 8)
  })
  t.mock.method(THREE.PMREMGenerator.prototype, 'dispose', () => {})
  env.put('ImageData', class {})
  env.put('fetch', () => Promise.resolve({ ok: true, status: 200, blob: () => Promise.resolve({ sky: true }) }))
  env.put('createImageBitmap', async (from: { sky?: boolean }, wish: ImageBitmapOptions = {}) => {
    void wish.premultiplyAlpha
    void wish.colorSpaceConversion
    void wish.imageOrientation
    if (!from.sky) return { close() {} }
    if (++restoreCount === 2) {
      await new Promise<void>((go) => {
        releaseRestore = go
      })
    }
    return { width: 16, height: 8, close() {} }
  })
  try {
    const bank = pictureBank(renderer, false)
    const sky = await bank.load('crossing/sky.webp', { flip: true })
    const group = new THREE.Group()
    const dome = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial())
    const reflections = capture(group, renderer, dome, { value: 1 }, undefined, undefined, sky)
    assert.deepEqual(order, ['upload-sky', 'pmrem'])
    order.length = 0
    dom.dispatchEvent(new Event('webglcontextrestored'))
    await new Promise((go) => setTimeout(go, 10))
    assert.deepEqual(order, [])
    const finish = releaseRestore as (() => void) | null
    assert.ok(finish)
    finish()
    await new Promise((go) => setTimeout(go, 20))
    assert.deepEqual(order, ['upload-sky', 'pmrem'])
    reflections.dispose()
    bank.dispose()
    dome.geometry.dispose()
    dome.material.dispose()
  } finally {
    env.end()
  }
})

test('non-Foundry alpha WebP files stay on TextureLoader while opaque files use bounded bitmaps', () => {
  const crossingAlpha = readdirSync('public/crossing')
    .filter((f) => f.endsWith('.webp') && hasWebpAlpha('public/crossing/' + f))
    .sort()
  const marketAlpha = readdirSync('public/night-market')
    .filter((f) => f.endsWith('.webp') && hasWebpAlpha('public/night-market/' + f))
    .sort()
  const shrineAlpha = readdirSync('public/shrine')
    .filter((f) => f.endsWith('.webp') && hasWebpAlpha('public/shrine/' + f))
    .sort()
  assert.deepEqual(crossingAlpha, [])
  assert.deepEqual(marketAlpha, [])
  assert.deepEqual(shrineAlpha, [
    'fern-s.webp',
    'fern.webp',
    'grass-s.webp',
    'grass.webp',
    'meadow-s.webp',
    'meadow.webp',
    'sprig-s.webp',
    'sprig.webp',
  ])
  const marketCode = readFileSync('src/stage/night-market/load.ts', 'utf8')
  const shrineCode = readFileSync('src/stage/shrine/scans.ts', 'utf8')
  assert.match(marketCode, /k !== 'normal'/)
  assert.match(shrineCode, /SHRINE_ALPHA = new Set\(\['fern', 'grass', 'meadow', 'sprig'\]\)/)
})

test('Xray.dispose() detaches shared BoneFile index, tint, and pool borrowed attributes before geometry.dispose()', async () => {
  const boneIndex = new THREE.BufferAttribute(new Uint32Array([0, 1, 2]), 1)
  const boneTint = new THREE.BufferAttribute(new Uint8Array(12).fill(255), 4, true)
  const shared: BoneFile = {
    p: new Float32Array([0, 1, 0, 0.1, 1, 0, 0, 1.1, 0]),
    n: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]),
    tint: boneTint,
    index: boneIndex,
    nodes: [{ name: 'head', first: 0, count: 3, from: 0, to: 3 }],
    by: new Map([['head', 0]]),
    firm: true,
  }
  const makeBody = (): XrayBody => {
    const skel = new THREE.Skeleton([new THREE.Bone()])
    const meshGeo = new THREE.BufferGeometry()
    meshGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0.1, 1, 0, 0, 1.1, 0]), 3))
    meshGeo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), 3))
    meshGeo.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(12), 4))
    meshGeo.setAttribute(
      'skinWeight',
      new THREE.BufferAttribute(new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]), 4),
    )
    meshGeo.setIndex([0, 1, 2])
    const mat = new THREE.MeshPhysicalMaterial()
    mat.userData.u = {}
    const skinMesh = new THREE.SkinnedMesh(meshGeo, mat)
    const bones = [
      {
        name: 'pelvis',
        up: -1,
        p: [0, 1, 0] as [number, number, number],
        q: [0, 0, 0, 1] as [number, number, number, number],
      },
      {
        name: 'spine_01',
        up: 0,
        p: [0, 1.1, 0] as [number, number, number],
        q: [0, 0, 0, 1] as [number, number, number, number],
      },
      {
        name: 'spine_02',
        up: 1,
        p: [0, 1.2, 0] as [number, number, number],
        q: [0, 0, 0, 1] as [number, number, number, number],
      },
      {
        name: 'spine_03',
        up: 2,
        p: [0, 1.3, 0] as [number, number, number],
        q: [0, 0, 0, 1] as [number, number, number, number],
      },
      {
        name: 'neck_01',
        up: 3,
        p: [0, 1.5, 0] as [number, number, number],
        q: [0, 0, 0, 1] as [number, number, number, number],
      },
      {
        name: 'Head',
        up: 4,
        p: [0, 1.65, 0] as [number, number, number],
        q: [0, 0, 0, 1] as [number, number, number, number],
      },
      {
        name: 'clavicle_r',
        up: 3,
        p: [0, 1.45, 0.08] as [number, number, number],
        q: [0, 0, 0, 1] as [number, number, number, number],
      },
      {
        name: 'upperarm_r',
        up: 6,
        p: [0, 1.42, 0.18] as [number, number, number],
        q: [0, 0, 0, 1] as [number, number, number, number],
      },
      {
        name: 'lowerarm_r',
        up: 7,
        p: [0, 1.12, 0.18] as [number, number, number],
        q: [0, 0, 0, 1] as [number, number, number, number],
      },
      {
        name: 'hand_r',
        up: 8,
        p: [0, 0.85, 0.18] as [number, number, number],
        q: [0, 0, 0, 1] as [number, number, number, number],
      },
      {
        name: 'thigh_r',
        up: 0,
        p: [0, 0.95, 0.1] as [number, number, number],
        q: [0, 0, 0, 1] as [number, number, number, number],
      },
      {
        name: 'calf_r',
        up: 10,
        p: [0, 0.5, 0.1] as [number, number, number],
        q: [0, 0, 0, 1] as [number, number, number, number],
      },
      {
        name: 'foot_r',
        up: 11,
        p: [0, 0.08, 0.1] as [number, number, number],
        q: [0, 0, 0, 1] as [number, number, number, number],
      },
    ]
    const skelNames = [
      'root',
      'waist',
      'spine',
      'chest',
      'neck',
      'head',
      'collarR',
      'armR',
      'foreR',
      'handR',
      'thighR',
      'shinR',
      'footR',
    ]
    const skelBones = skelNames.map((name, i) => ({
      name,
      parent: i === 0 ? null : skelNames[i - 1],
      up: i === 0 ? -1 : i - 1,
      at: [0, i === 0 ? 1 : 0.15, i >= 6 ? 0.1 : 0] as [number, number, number],
    }))
    return {
      who: 'sable',
      facing: 1,
      group: new THREE.Group(),
      skeleton: { bones: skelBones, index: new Map(skelNames.map((n, i) => [n, i])) },
      plainBones: skel,
      index: new Map(bones.map((b, i) => [b.name, i])),
      bones,
      eyes: [{ mid: [0.08, 1.72, 0.03] }],
      meshes: [skinMesh],
      parts: [{ geometry: meshGeo, kind: 'skin' }],
      rig: { p: skelNames.map(() => [0, 1, 0]), q: skelNames.map(() => [0, 0, 0, 1]) },
      pose: new Float32Array(bones.length * 16),
      solve() {},
      joints: { solve() {} },
    }
  }
  const a = new Xray(makeBody())
  const b = new Xray(makeBody())
  await a.build(shared, 100)
  await b.build(shared, 100)
  a.crack('head', 1)
  const poolMesh = a.pool.get(0)
  const mainGeo = a.geometry
  assert.ok(poolMesh && mainGeo)
  const events: [string, boolean, string[]][] = []
  poolMesh.geometry.addEventListener('dispose', () => {
    events.push(['pool', poolMesh.geometry.index === null, Object.keys(poolMesh.geometry.attributes)])
  })
  mainGeo.addEventListener('dispose', () => {
    events.push(['main', mainGeo.index === null, Object.keys(mainGeo.attributes)])
  })
  a.dispose()
  assert.deepEqual(events, [
    ['pool', true, []],
    ['main', true, ['position', 'normal', 'own']],
  ])
  assert.equal(b.geometry?.index, boneIndex)
  assert.equal(b.geometry?.getAttribute('tint'), boneTint)
  b.dispose()
})

test('Hurt lazily allocates wound/cover RenderTargets on first write in stamp() and update(), skips dry when unused, and warms against a temporary 4x4 target', () => {
  const draws: DrawRecord[] = []
  const cleared: (THREE.WebGLRenderTarget | null)[] = []
  const kit = fakeKit()
  const hurtA = new Hurt(fakeHurtBody(0), kit, fakeHurtRenderer(draws, cleared), 'low')
  const partA = simpleBodyPart('skin')
  const uniformsA = hurtA.own(partA)
  assert.equal(uniformsA.tHurt.value, kit.black)
  assert.equal(hurtA.sides.length, 1)
  assert.equal(hurtA.sides[0].target, null)
  assert.equal(hurtA.sides[0].cover, null)

  const warmTargets = new Set<THREE.WebGLRenderTarget>()
  hurtA.warm(true)
  assert.equal(draws.length, 3)
  for (const d of draws) {
    assert.ok(d.target instanceof THREE.WebGLRenderTarget)
    assert.deepEqual([d.target.width, d.target.height], [4, 4])
    warmTargets.add(d.target)
  }
  assert.equal(warmTargets.size, 1)
  assert.equal(hurtA.sides[0].target, null)
  assert.equal(hurtA.sides[0].cover, null)
  assert.equal(hurtA.sides[0].used, false)
  assert.equal(uniformsA.tHurt.value, kit.black)

  draws.length = 0
  hurtA.count = 1
  hurtA.update(0.7, 0.7)
  assert.equal(draws.length, 0)
  assert.equal(hurtA.sides[0].target, null)

  hurtA.stamp(0, [9, 9, 9], [0, 0, 1], [1, 0, 0], 0.05, [1, 0, 0, 0])
  assert.equal(hurtA.sides[0].target, null)

  const readTarget = (side: Painted) => side.target
  const readCover = (side: Painted) => side.cover
  hurtA.stamp(0, [0.05, 1.05, 0], [0, 0, 1], [1, 0, 0], 0.2, [1, 0, 0, 0])
  const targetA = readTarget(hurtA.sides[0])
  const coverA = readCover(hurtA.sides[0])
  assert.ok(targetA instanceof THREE.WebGLRenderTarget)
  assert.ok(coverA instanceof THREE.WebGLRenderTarget)
  assert.equal(uniformsA.tHurt.value, targetA.texture)
  assert.equal(hurtA.sides[0].used, true)
  assert.equal(hurtA.sides[0].covered, true)

  draws.length = 0
  hurtA.update(0.7, 0.7)
  assert.ok(draws.some((d) => d.what === hurtA.dry && d.target === targetA))

  hurtA.reset()
  assert.equal(hurtA.sides[0].used, false)
  draws.length = 0
  hurtA.count = 1
  hurtA.update(0.7, 0.7)
  assert.equal(draws.length, 0)
  hurtA.dispose()
  partA.geometry.dispose()

  const drawsB: DrawRecord[] = []
  const clearedB: (THREE.WebGLRenderTarget | null)[] = []
  const hurtB = new Hurt(fakeHurtBody(0), kit, fakeHurtRenderer(drawsB, clearedB), 'low')
  const partB = simpleBodyPart('skin')
  const uniformsB = hurtB.own(partB)
  const sideB = hurtB.sides[0]
  assert.equal(readTarget(sideB), null)
  hurtB.line(
    { s: sideB, tri: 0, b: 0.4, c: 0.2, size: 0.5, blood: true, dir: null, sway: 0, rest: 0, gone: 0 },
    [0.1, 0.1],
  )
  assert.equal(sideB.at, 1)
  assert.equal(readTarget(sideB), null)
  hurtB.update(0.016, 0.016)
  const targetB = readTarget(sideB)
  const coverB = readCover(sideB)
  assert.ok(targetB instanceof THREE.WebGLRenderTarget)
  assert.ok(coverB instanceof THREE.WebGLRenderTarget)
  assert.equal(uniformsB.tHurt.value, targetB.texture)
  assert.equal(sideB.used, true)
  assert.equal(sideB.at, 0)
  assert.equal(sideB.stroke.geometry.instanceCount, 1)
  assert.ok(drawsB.some((d) => d.what === sideB.stroke && d.target === targetB))
  hurtB.dispose()
  partB.geometry.dispose()
  kit.black.dispose()
})

test('Optics.setMirror shrinks mirror to 4x4 in The Crossing without replacing the target or mutating mipmap settings', () => {
  const optics = new Optics(opticalRenderer(() => [4]))
  const mirrorRef = optics.mirror
  const origMipmaps = mirrorRef.texture.generateMipmaps
  const origMinFilter = mirrorRef.texture.minFilter
  optics.size(1280, 720)
  assert.deepEqual([optics.mirror.width, optics.mirror.height], [1280, 720])
  optics.setMirror(false)
  assert.equal(optics.mirror, mirrorRef)
  assert.deepEqual([optics.mirror.width, optics.mirror.height], [4, 4])
  assert.equal(optics.mirror.texture.generateMipmaps, origMipmaps)
  assert.equal(optics.mirror.texture.minFilter, origMinFilter)
  optics.size(1600, 900)
  assert.deepEqual([optics.main.width, optics.main.height], [1600, 900])
  assert.deepEqual([optics.mirror.width, optics.mirror.height], [4, 4])
  optics.setMirror(true)
  assert.equal(optics.mirror, mirrorRef)
  assert.deepEqual([optics.mirror.width, optics.mirror.height], [1600, 900])
  optics.dispose()
})

test('disposeTexture closes ImageBitmap once and skips non-bitmap images', () => {
  const env = globals()
  let closedCount = 0
  class FakeBitmap {
    closed = false
    close() {
      assert.equal(this.closed, false)
      this.closed = true
      closedCount++
    }
  }
  env.put('ImageBitmap', FakeBitmap)
  try {
    const bmp = new FakeBitmap()
    const t1 = new THREE.Texture()
    const t2 = new THREE.Texture()
    t1.image = bmp
    t2.image = bmp
    const closed = new Set<ImageBitmap>()
    disposeTexture(t1, closed)
    disposeTexture(t2, closed)
    assert.equal(closedCount, 1)
    const plain = new THREE.DataTexture(new Uint8Array(4), 1, 1)
    disposeTexture(plain, closed)
    assert.equal(closedCount, 1)
  } finally {
    env.end()
  }
})

test('audio pauses follow rAF while hidden and recovers on pageshow and Safari interrupted statechange', async () => {
  const env = globals()
  const docListeners = new Map<string, (() => void)[]>()
  const winListeners = new Map<string, (() => void)[]>()
  const ctxListeners = new Map<string, (() => void)[]>()
  const doc = {
    hidden: false,
    baseURI: 'http://game/',
    getElementById: () => null,
    addEventListener(type: string, fn: () => void) {
      const list = docListeners.get(type) ?? []
      list.push(fn)
      docListeners.set(type, list)
    },
  }
  let rafSeq = 0
  const pendingRaf = new Map<number, () => void>()
  let resumed = 0
  let suspended = 0
  let ctxState = 'suspended'
  let ctxCreated = false
  class FakeAudioContext {
    constructor() {
      ctxCreated = true
    }
    get state() {
      return ctxState
    }
    set state(value: string) {
      ctxState = value
    }
    resume() {
      resumed++
      ctxState = 'running'
      return Promise.resolve()
    }
    suspend() {
      suspended++
      ctxState = 'suspended'
      return Promise.resolve()
    }
    addEventListener(type: string, fn: () => void) {
      const list = ctxListeners.get(type) ?? []
      list.push(fn)
      ctxListeners.set(type, list)
    }
  }
  const win: { parent: unknown; AudioContext: typeof FakeAudioContext } = {
    parent: null,
    AudioContext: FakeAudioContext,
  }
  win.parent = win
  env.put('window', win)
  env.put('document', doc)
  env.put('matchMedia', () => ({ matches: false }))
  env.put('location', { search: '' })
  env.put('fetch', () => new Promise(() => {}))
  env.put('addEventListener', (type: string, fn: () => void) => {
    const list = winListeners.get(type) ?? []
    list.push(fn)
    winListeners.set(type, list)
  })
  env.put('requestAnimationFrame', (fn: () => void) => {
    const id = ++rafSeq
    pendingRaf.set(id, fn)
    return id
  })
  env.put('cancelAnimationFrame', (id: number) => {
    pendingRaf.delete(id)
  })
  try {
    const tag = 'mobile-perf-test'
    const mod: unknown = await import(`../src/audio/index.ts?${tag}`)
    assert.ok(isRecord(mod) && typeof mod.createAudio === 'function')
    const makeAudio = mod.createAudio as typeof createAudio
    const audio = makeAudio(createEvents())
    assert.equal(pendingRaf.size, 1)
    audio.wake()
    assert.equal(ctxCreated, true)
    assert.equal(resumed, 1)

    doc.hidden = true
    for (const fn of docListeners.get('visibilitychange') ?? []) fn()
    assert.equal(pendingRaf.size, 0)
    assert.equal(suspended, 1)

    ctxState = 'interrupted'
    for (const fn of ctxListeners.get('statechange') ?? []) fn()
    assert.equal(resumed, 1)

    doc.hidden = false
    for (const fn of winListeners.get('pageshow') ?? []) fn()
    assert.equal(pendingRaf.size, 1)
    assert.equal(resumed, 2)

    ctxState = 'interrupted'
    for (const fn of ctxListeners.get('statechange') ?? []) fn()
    assert.equal(resumed, 3)

    audio.setMuted(true)
    ctxState = 'interrupted'
    for (const fn of ctxListeners.get('statechange') ?? []) fn()
    assert.equal(resumed, 3)
  } finally {
    env.end()
  }
})

test('kit tiles decodes sequentially and zeroes its scratch 2D canvas after upload', async () => {
  const env = globals()
  let openBitmaps = 0
  let peakBitmaps = 0
  let closedBitmaps = 0
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ({
      drawImage() {},
      getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    }),
  }
  env.put('document', { createElement: () => canvas })
  env.put('fetch', () => Promise.resolve({ ok: true, status: 200, blob: () => Promise.resolve({}) }))
  env.put('createImageBitmap', async () => {
    peakBitmaps = Math.max(peakBitmaps, ++openBitmaps)
    await new Promise((go) => setTimeout(go, 1))
    return {
      close() {
        openBitmaps--
        closedBitmaps++
      },
    }
  })
  const fakeGl = {} as unknown as THREE.WebGLRenderer
  try {
    const kit = await kitOf(fakeGl, 'low')
    assert.equal(peakBitmaps, 1)
    assert.equal(closedBitmaps, LAYERS.length)
    assert.deepEqual([canvas.width, canvas.height], [0, 0])
    assert.equal(kit.detail.image.depth, LAYERS.length)
  } finally {
    releaseKit(fakeGl)
    env.end()
  }
})

test('Crossing passengers hide empty batches and skip rows.needsUpdate when visible seats do not change', async () => {
  const read = (key: string) =>
    inflate(new Uint8Array(readFileSync(new URL('../public/crossing/rider-' + key + '.bin', import.meta.url))).buffer)
  const rig = passengerRig(await Promise.all(CAST.map((c) => read(c + '-s'))))
  const train = new THREE.Group()
  const renderer = {
    autoClear: true,
    shadowMap: { autoUpdate: true },
    getRenderTarget: () => null,
    setRenderTarget() {},
    getClearColor: (out: THREE.Color) => out.set(0),
    setClearColor() {},
    getClearAlpha: () => 1,
    clear() {},
    render() {},
  } as unknown as THREE.WebGLRenderer
  const tex = new THREE.DataTexture(new Uint8Array(4), 1, 1)
  const cabin = {
    cabinShade: { value: null },
    cabinShadeAt: { value: new THREE.Matrix4() },
    cabinShadeTexel: { value: new THREE.Vector4() },
    cabinTail: { value: 0 },
  } as unknown as CabinUniforms
  const skins = CAST.map(() => ({ colour: tex, relief: tex, finish: tex }))
  const system = passengers(train, renderer, { rig, skins, strands: tex, low: true }, cabin)
  const group = train.children[0]
  assert.ok(group instanceof THREE.Group)
  const hook = group.getObjectByName('Passenger shade')
  assert.ok(isMesh(hook) && hook.material instanceof THREE.Material)
  const hookGeometry = hook.geometry
  const hookMaterial = hook.material
  const cam = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 100)
  cam.position.set(0, 1.5, 5)
  cam.lookAt(0, 1.5, -5)
  cam.updateMatrixWorld()
  cam.updateProjectionMatrix()

  const dummyGroup = new THREE.Group()
  train.position.set(-300, 0, -6.6)
  hook.onBeforeRender(renderer, new THREE.Scene(), cam, hookGeometry, hookMaterial, dummyGroup)
  const travellerMeshes = group.children.filter((o): o is THREE.Mesh => o instanceof THREE.Mesh && o !== hook)
  assert.ok(travellerMeshes.length > 0)
  assert.ok(travellerMeshes.every((m) => !m.visible))

  train.position.set(-38, 0, -6.6)
  hook.onBeforeRender(renderer, new THREE.Scene(), cam, hookGeometry, hookMaterial, dummyGroup)
  const visible = travellerMeshes.filter((m) => m.visible)
  assert.ok(visible.length > 0)
  const versions = visible.map((m) => (m.geometry.getAttribute('row') as THREE.InstancedBufferAttribute).version)
  hook.onBeforeRender(renderer, new THREE.Scene(), cam, hookGeometry, hookMaterial, dummyGroup)
  const versionsAfter = visible.map((m) => (m.geometry.getAttribute('row') as THREE.InstancedBufferAttribute).version)
  assert.deepEqual(versionsAfter, versions)
  system.dispose()
  tex.dispose()
})

test('world renderer disables unused default FBO depth/stencil and guards hidden/lost renders and main.ts gates hidden GPU flushes', () => {
  const worldCode = readFileSync('src/view/world.ts', 'utf8')
  const mainCode = readFileSync('src/main.ts', 'utf8')
  assert.match(worldCode, /depth:\s*false,\s*stencil:\s*false/)
  assert.match(
    worldCode,
    /if \(gl\.getContext\(\)\.isContextLost\(\) \|\| \(!target && globalThis\.document\?\.hidden\)\) return/,
  )
  assert.match(worldCode, /drop\(old\)\s*\n\s*post\.optics\.setMirror\(next\.ground !== null\)/)
  assert.match(mainCode, /const canSubmit = \(\) => !document\.hidden && !world\.gl\.getContext\(\)\.isContextLost\(\)/)
  assert.match(mainCode, /const shouldRun = \(\) => !document\.hidden \|\| !!game\.flow\.net/)
})
