import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import type { CinemaWorld } from '../src/cinema/scene.ts'
import type { MocapBody } from '../src/fighter/mixamo.ts'
import type { LiveShot } from '../src/sim/types.ts'
import { createEvents } from '../src/events.ts'
import { createCinema } from '../src/cinema/index.ts'
import { fx, make } from './cinema-stage.ts'
import { Director } from '../src/view/camera.ts'
import { Deck } from '../src/fx/deck.ts'
import { uniforms } from '../src/fx/uniforms.ts'
import { pictures } from '../src/stage/pictures.ts'
import { createFlood } from '../src/stage/flood.ts'
import { U } from '../src/stage/shade.ts'
import { surfaces } from '../src/stage/shrine/surfaces.ts'
import { activeStage, mountChoice } from '../src/stage/choice.ts'
import { createStageSound } from '../src/audio/conductor.ts'
import { desk } from './sound.ts'
import { createPartner } from '../src/game/training.ts'
import { Match } from '../src/sim/match.ts'
import { table } from './table.ts'
import { Echoes } from '../src/view/echo.ts'

test('cinema tracks world.mocap changes dynamically and respects cast in scenes()', () => {
  const world: CinemaWorld = {
    cast: [make('sable'), make('mako')],
    director: new Director(),
    scene: new THREE.Scene(),
    mocap: false,
    hasMage: true,
    stage: { props: {}, slam() {} },
    fx,
    post: null,
  }
  const cinema = createCinema({ world, events: createEvents() })
  assert.deepEqual(cinema.scenes(), [])
  world.hasMage = false
  assert.ok(cinema.scenes().includes('cuts'))
  assert.ok(cinema.scenes().includes('enter_sable'))
  assert.equal(cinema.has('cuts'), true)
  world.mocap = true
  assert.ok(cinema.has('throwSable'))
  assert.equal(cinema.scenes().includes('enter_sable'), true)
})

test('Deck.stone switches between prebuilt materials without bumping material.version', () => {
  const deck = new Deck(uniforms(), false)
  assert.equal(deck.stone, false)
  const steelVersion = deck.steel.version
  const flagVersion = deck.flag.version
  for (let i = 0; i < 10; i++) {
    deck.stone = true
    assert.equal(deck.stone, true)
    assert.equal(deck.plates.material, deck.flag)
    deck.stone = false
    assert.equal(deck.stone, false)
    assert.equal(deck.plates.material, deck.steel)
  }
  assert.equal(deck.steel.version, steelVersion)
  assert.equal(deck.flag.version, flagVersion)
  let disposed = 0
  deck.steel.addEventListener('dispose', () => disposed++)
  deck.flag.addEventListener('dispose', () => disposed++)
  deck.dispose()
  assert.equal(disposed, 2)
})

test('pictures() owner release cannot clear a newer renderer registration', () => {
  const a = new EventTarget()
  const b = new EventTarget()
  let removedA = 0
  let removedB = 0
  const wrap = (target: EventTarget, onRemove: () => void) => {
    const orig = target.removeEventListener.bind(target)
    target.removeEventListener = (type, fn, opts) => {
      if (type === 'webglcontextrestored') onRemove()
      return orig(type, fn, opts)
    }
    return { initTexture() {}, domElement: target }
  }
  const releaseA = pictures(wrap(a, () => removedA++))
  const releaseB = pictures(wrap(b, () => removedB++))
  assert.equal(removedA, 1)
  releaseA()
  assert.equal(removedB, 0)
  releaseB()
  assert.equal(removedB, 1)
})

test('shrine surfaces.dispose() disposes masonry and all owned shader materials', () => {
  const group = new THREE.Group()
  const tex = new THREE.Texture()
  const renderer = {
    capabilities: { getMaxAnisotropy: () => 1 },
    autoClear: true,
    shadowMap: { autoUpdate: true },
    getRenderTarget: () => null,
    setRenderTarget() {},
    render() {},
    readRenderTargetPixels() {},
  } as unknown as THREE.WebGLRenderer
  const floor = surfaces({
    group,
    simple: true,
    renderer,
    uniforms: { time: { value: 0 }, gain: { value: 1 } },
    textures: {
      stone: tex,
      stoneNR: tex,
      cliff: tex,
      cliffNR: tex,
      masonry: tex,
      masonryNR: tex,
      bark: tex,
      barkNR: tex,
      ground: tex,
      groundNR: tex,
      sprig: tex,
      sprigNR: tex,
      skyLight: tex,
      bounce: tex,
    },
  })
  let masonryDisposed = 0
  let groundDisposed = 0
  floor.masonry.addEventListener('dispose', () => masonryDisposed++)
  floor.ground.material.addEventListener('dispose', () => groundDisposed++)
  floor.dispose()
  assert.equal(masonryDisposed, 1)
  assert.equal(groundDisposed, 1)
  tex.dispose()
})

test('flood.dispose() clears global U.tWheel.value only when still owned by that flood', () => {
  const wheel = new THREE.Group()
  const flood = createFlood({ gear_a: wheel }, { quality: 'low' })
  assert.ok(flood)
  assert.equal(U.tWheel.value, flood.texture)
  const newer = new THREE.DataTexture(new Uint8Array(4), 1, 1)
  U.tWheel.value = newer
  flood.dispose()
  assert.equal(U.tWheel.value, newer)
  const flood2 = createFlood({ gear_a: wheel }, { quality: 'low' })
  assert.ok(flood2)
  assert.equal(U.tWheel.value, flood2.texture)
  flood2.dispose()
  assert.equal(U.tWheel.value, null)
  newer.dispose()
})

test('Dawn Mage voice cries fall back to Sable bank entries when ranger clips are absent', () => {
  const M = desk(new Set(['sable_effort_light', 'sable_pain_heavy', 'move', 'whoosh_light']))
  const show = createStageSound(M)
  show.fight.cast[0] = 'ranger'
  show.fight.kits[0] = 'ranger'
  show.voice.cry(0, 'effort_light', 1, { odds: 1 })
  assert.ok(M.played.includes('sable_effort_light'))
})

test('The Crossing does not play Foundry stadium crowd cheers or murmur', (t) => {
  const prev = activeStage()
  t.after(() => mountChoice(prev))
  mountChoice('crossing')
  const catalog: unknown = JSON.parse(readFileSync('public/audio/bank.json', 'utf8'))
  assert.ok(catalog && typeof catalog === 'object' && 'sounds' in catalog)
  const bank = catalog.sounds
  assert.ok(bank && typeof bank === 'object')
  const M = desk(new Set(Object.keys(bank)))
  const show = createStageSound(M)
  show.start(0)
  show.hear('ko', { x: 0, y: 1, side: 1, by: 0, fallen: [1], match: true, double: false }, 2)
  const crowdSounds = ['murmur', 'cheer', 'roar', 'chant', 'clap', 'gasp', 'ooh', 'boo']
  assert.ok(!M.played.some((name) => crowdSounds.includes(name)), M.played.join(','))
})

function liveShot(over: Partial<LiveShot> = {}): LiveShot {
  return {
    id: 1,
    side: 0,
    who: 'ranger',
    hot: false,
    prevX: 0,
    dir: 1,
    t: 0,
    at: 0,
    x: 0,
    y: 1.2,
    v: 0.4,
    r: 0.35,
    life: 4,
    look: 'lightning',
    level: 'mid',
    kind: 'solid',
    dmg: 40,
    stop: 6,
    stun: 16,
    guard: 12,
    push: 1,
    ball: true,
    signature: true,
    gone: false,
    ...over,
  }
}

test('fight audio stops projectile spark loop handles on round reset', () => {
  const M = desk(new Set(['sparks', 'blaze', 'flare', 'boom']))
  const show = createStageSound(M)
  const m = new Match('ranger', 'mako', createEvents())
  m.shots.push(liveShot({ id: 7, hot: true }))
  show.fight.steps(m, 1)
  show.fight.steps(m, 2.5)
  const spark = M.last.sparks
  const blaze = M.last.blaze
  assert.ok(spark && blaze)
  assert.notEqual(spark.over, true)
  assert.notEqual(blaze.over, true)
  show.fight.on.round({ n: 2, final: false }, 3)
  assert.equal(spark.over, true)
  assert.equal(blaze.over, true)
})

test('training partner reset preserves mode while clearing cached AI matchup state', () => {
  const partner = createPartner(5)
  partner.does = 'fight'
  const m1 = new Match('sable', 'mako', createEvents())
  m1.phase = 'fight'
  partner.read(m1.f[1], m1.f[0], m1)
  partner.reset()
  assert.equal(partner.does, 'fight')
  const m2 = new Match('sable', 'ranger', createEvents())
  m2.phase = 'fight'
  const mask = partner.read(m2.f[1], m2.f[0], m2)
  assert.equal(typeof mask, 'number')
})

test('stormReady allows Stormbreak while Dawn Mage Ball Lightning is active', () => {
  const fxHits: { stormReady?: boolean }[] = []
  const t = table()
  const origHit = t.world.fx.hit
  t.world.fx.hit = (e) => {
    fxHits.push(e)
    origHit(e)
  }
  t.world.cast[0].id = 'ranger'
  t.world.cast[0].who = 'ranger'
  t.g.begin({ who: ['ranger', 'mako'], rules: {} })
  const m = t.g.match
  assert.equal(m.f[0].kit, 'ranger')
  m.phase = 'fight'
  m.f[0].links = 3
  m.f[0].landed = 'hit'
  m.shots.push(liveShot({ id: 1, x: 0.5, v: 0.3, r: 0.3, life: 3, ball: true }))
  t.events.send('hit', { x: 0, y: 1, dir: 1, dmg: 50, kind: 'heavy', by: 0, side: 1, combo: 3, move: 'C' })
  assert.equal(fxHits.at(-1)?.stormReady, true)
  m.shots.push(liveShot({ id: 2, x: 0.5, v: 0.3, r: 0.3, life: 3, ball: false }))
  t.events.send('hit', { x: 0, y: 1, dir: 1, dmg: 50, kind: 'heavy', by: 0, side: 1, combo: 3, move: 'C' })
  assert.equal(fxHits.at(-1)?.stormReady, false)
})

test('Echoes ref-counts shared body geometry and rebuilds cleanly after last dispose', () => {
  const g = new THREE.BoxGeometry(0.4, 1.4, 0.3)
  const n = g.attributes.position.count
  g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(n * 4), 4))
  g.setAttribute(
    'skinWeight',
    new THREE.BufferAttribute(
      new Float32Array(n * 4).map((_, i) => (i % 4 === 0 ? 1 : 0)),
      4,
    ),
  )
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial())
  mesh.name = 'body'
  const tex = new THREE.DataTexture(new Uint8Array(4), 1, 1)
  const body = {
    quality: 'low',
    under: mesh,
    parts: [],
    bones: [{ name: 'pelvis', p: [0, 1, 0], up: -1 }],
    painted: { map: tex },
    relief: { texture: tex },
    u: { tGlow: { value: tex } },
    pose: new Float32Array(16),
    group: new THREE.Group(),
    facing: 1,
  } as unknown as MocapBody
  const scene = new THREE.Scene()
  const first = new Echoes(body, scene, 1)
  const second = new Echoes(body, scene, 1)
  const sharedShape = first.all[0].group.children[0]
  assert.ok(sharedShape instanceof THREE.Mesh && sharedShape.geometry instanceof THREE.BufferGeometry)
  let disposed = 0
  sharedShape.geometry.addEventListener('dispose', () => disposed++)
  first.dispose()
  assert.equal(disposed, 0)
  second.dispose()
  assert.equal(disposed, 1)
  const third = new Echoes(body, scene, 1)
  const freshShape = third.all[0].group.children[0]
  assert.ok(freshShape instanceof THREE.Mesh && freshShape.geometry instanceof THREE.BufferGeometry)
  assert.notEqual(freshShape.geometry, sharedShape.geometry)
  third.dispose()
  g.dispose()
  mesh.material.dispose()
  tex.dispose()
})
