// The stage: a steel foundry at night. Loads the built place and its baked light, sets the few real lamps, and lets everything move and react.
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { stageChoice, mountChoice, arenaName } from './choice.js'
import L from './layout.json'
import D from './furnace.json'
import { U } from './shade.js'
import { createSteel } from './steel.js'
import { loadPicture, pictures, fresh, again } from './pictures.js'
import { createFloor } from './floor.js'
import { createSky } from './sky.js'
import { createLight, onFighters, opened } from './light.js'
import { zones, turn, FLOOR } from './order.js'

const BASE = import.meta.env?.BASE_URL || './', part = import.meta.glob(['./molten.js', './air.js', './crowd.js', './gears.js', './flood.js', './hammer.js', './furnace.js', './crane.js', './fire.js']), use = (n) => (part[`./${n}.js`] ? part[`./${n}.js`]().catch((e) => (console.warn('stage: without', n, e.message), {})) : Promise.resolve({}))
// the four real lamps on the fighters. Pour and door draw the bright edge that parts a dark suit from the hall behind it
const LIVE = { key: 5, pour: 7, door: 2, moon: 6 }
const get = (n, how) => again(() => fetch(`${BASE}stage/${n}`)).then((r) => (r.ok ? r[how]() : null)).catch(() => null), clamp = THREE.MathUtils.clamp, damp = THREE.MathUtils.damp

const blurred = (renderer, make) => { const gen = new THREE.PMREMGenerator(renderer), env = make(gen); gen.dispose(); return env }
// the baked panorama becomes blurred reflections for steel, skin and leather. into: the picture that is already in use, it is drawn once more
function reflections(renderer, pic, bake, into) {
  const w = 1024, h = 512, rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }), was = renderer.getRenderTarget()
  const m = new THREE.ShaderMaterial({ uniforms: { t: { value: pic }, k: { value: bake?.range?.env || 1 } }, vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 v; uniform sampler2D t; uniform float k; void main() { vec3 c = texture2D(t, vec2(v.x, 1. - v.y)).rgb; gl_FragColor = vec4(c * c * sqrt(c) * k, 1.); }', depthTest: false }), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), s = new THREE.Scene(); q.frustumCulled = false; s.add(q)
  renderer.setRenderTarget(rt); renderer.render(s, new THREE.Camera()); rt.texture.mapping = THREE.EquirectangularReflectionMapping; const env = blurred(renderer, (gen) => { const fresh = gen.fromEquirectangular(rt.texture); if (!into) return fresh; gen.fromEquirectangular(rt.texture, into); fresh.dispose(); return into }); rt.dispose(); m.dispose(); q.geometry.dispose(); renderer.setRenderTarget(was); return env
}

// the haze and the furnaces of the foundry as they are at rest: its light moves around these numbers
const home = U.uFogHot.value.clone(), mouths = U.uPitCol.value.map((c) => c.clone())
const LANES = {
  crossing: async (o) => (await import('./crossing/index.js')).createCrossing(o),
  'night-market': async (o) => (await import('./night-market/index.js')).createNightMarket(o),
}
// Without an id the address decides, and an arena that does not come is replaced by the foundry: the game has to start. It says itself which one stands there.
// id: another arena while the game goes on (src/view/world.js). That one comes whole or not at all, and it only counts once it stands in the picture
export async function createStage({ renderer, quality = 'high', reflection = null, id = null } = {}) {
  const choice = id || stageChoice()
  if (LANES[choice]) {
    try {
      const lane = await LANES[choice]({ renderer, quality, reflection })
      if (!id) mountChoice(choice)
      return lane
    } catch (error) {
      if (id) throw error
      console.warn(`${arenaName(choice)} unavailable, opening Foundry`, error)
    }
  }
  if (!id) mountChoice(choice === 'shrine' ? 'shrine' : 'foundry')
  if (choice === 'shrine') {
    const { createShrine } = await import('./shrine/index.js')
    return createShrine({ renderer, quality, reflection })
  }
  const touch = !!globalThis.matchMedia?.('(pointer: coarse)').matches, simple = quality === 'low' || touch; pictures(renderer, simple); const group = new THREE.Group(); group.name = 'stage'; const low = quality === 'low', bake = await get('bake.json', 'json')
  const [gltf, dots, grid, raw, picture, night, works, molten, air, flood_, crowd_, gears_, hammer_, furnace_, crane_, fire] = await Promise.all([again(() => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${BASE}stage/stage.glb`)).catch((e) => (console.warn('stage: without the built place', e.message), null)), get('dots.bin', 'arrayBuffer'), get('grid.json', 'json'), get('field.bin', 'arrayBuffer'), bake?.env ? loadPicture('env.webp', { aniso: 1 }) : null, loadPicture('sky.webp', { aniso: 1, mips: false }), loadPicture('works.webp', { wrap: false, aniso: 4 }), use('molten'), use('air').then((m) => m.createAir?.({ quality, simple })).catch((e) => (console.warn('stage: without the air', e.message), null)), use('flood'), use('crowd'), use('gears'), use('hammer'), use('furnace'), use('crane'), use('fire').then((m) => m.createFire?.()).catch((e) => (console.warn('stage: without the flames', e.message), null))])
  if (id && !(gltf && bake && raw && dots && picture)) { for (const p of [picture, night, works, air, fire]) p?.dispose?.(); pictures(null); throw new Error('the foundry did not come') }
  const pmrem = picture ? reflections(renderer, picture, bake) : blurred(renderer, (gen) => gen.fromScene(new THREE.Scene())), env = pmrem.texture; picture?.dispose()
  // the graphics card forgets what was drawn on it when the browser takes it away: the reflections are the only drawn picture of the stage that has to last
  const redraw = () => { if (picture) fresh(picture).then(() => { reflections(renderer, picture, bake, pmrem); picture.dispose() }).catch((e) => console.warn('stage: without new reflections', e.message)) }; renderer.domElement?.addEventListener?.('webglcontextrestored', redraw)
  const light = createLight({ raw, bake }), sky = createSky(night, works), steel = await createSteel({ bake, env, sky: sky.uniforms, light, quality }), floor = await createFloor({ steel, bake, reflection, renderer, quality }), nodes = {}, drop = []

  // the built place: every mesh is named <node>__<material>[__dots]
  const place = gltf?.scene || new THREE.Group(); group.add(place, sky.dome); const meshes = []; place.traverse((o) => { const n = o.userData.name || o.name; if (o.isMesh) meshes.push([o, n]); else if (n && n !== 'Scene') nodes[n] = o })
  // the baked light of a moving part was measured in front of its middle (machines() in tools/stage/bake.py)
  const box = {}; place.updateMatrixWorld(true); for (const [o, n] of meshes) { const k = n.split('__')[0]; if (!k.startsWith('static')) (box[k] ||= new THREE.Box3()).expandByObject(o, true) }
  for (const k in box) steel.places[k] = box[k].getCenter(new THREE.Vector3()).setZ(box[k].max.z + .22)
  for (const [o, n] of meshes) {
    const [node, mat, tag] = n.split('__'), g = o.geometry, fixed = node.startsWith('static'), at = bake?.dots?.[n], count = g.attributes.position.count, ok = at && dots && at[1] === count
    if (tag && fixed) { const a = new Uint8Array(count * 4).fill(ok ? 0 : 90), b = new Uint8Array(count * 4).fill(ok ? 0 : 60); if (ok) { const s = new Uint8Array(dots, at[0], count * 6); for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) { a[i * 4 + k] = s[i * 6 + k]; b[i * 4 + k] = s[i * 6 + 3 + k] } } g.setAttribute('cool', new THREE.BufferAttribute(a, 4, true)); g.setAttribute('hot', new THREE.BufferAttribute(b, 4, true)) }
    if (!fixed) g.setAttribute('ao', new THREE.BufferAttribute(ok ? new Uint8Array(dots, at[0], count).slice() : new Uint8Array(count).fill(200), 1, true))
    if (mat === 'floor') floor.lay(o)
    else if (mat === 'molten' && molten.moltenMaterial) { o.material = drop[0] || (drop[0] = molten.moltenMaterial({ heat: 1, crust: .45, vertexHeat: true })) } else o.material = fixed ? steel.of(mat, tag ? 'dots' : 'mapped') : steel.of(mat, 'moving', node)
    if (mat === 'tread' && fixed && !tag) floor.level(o, steel.of(mat, 'level'))
    if (mat === 'mesh') o.renderOrder = 5          // the wire lies over the people behind it, the steam over the wire
    o.name = n; if (fixed) { o.updateMatrix(); o.matrixAutoUpdate = false } else if (o.material.uniforms?.uRest) { o.updateWorldMatrix(true, false); o.material.uniforms.uRest.value.copy(o.matrixWorld) }
  }

  // near things first (order.js). Not on touch devices: their chips hide what is covered by themselves, and a draw costs them more. The parts of a machine go together, in the order of the file: letters lie on its plates
  if (!touch) { const solid = []; place.updateMatrixWorld(true); place.traverse((o) => { if (o.isMesh && !o.material.transparent && !floor.meshes.includes(o)) solid.push(o) }); for (const o of solid) if (o.name.startsWith('static')) zones(o, !o.name.includes('__paint')); else turn(o, box[o.name.split('__')[0]].getCenter(new THREE.Vector3()).z); for (const o of floor.meshes) o.renderOrder = FLOOR }

  if (!floor.meshes.length) { const o = new THREE.Mesh(new THREE.PlaneGeometry(10.8, 9.2).rotateX(-Math.PI / 2), steel.of('steel', 'moving', '')); o.name = 'static__floor'; place.add(o); floor.lay(o) }        // without the built place there is still a floor to stand on

  // Between the platform and the walkways beside it is a slot as wide as a hand, and its inside is baked far too bright. No fight looks in there, but whoever walks around in the hall does
  for (const s of [-1, 1]) { const o = new THREE.Mesh(new THREE.BoxGeometry(.2, .4, 7.62), new THREE.MeshBasicMaterial({ color: new THREE.Color(.011, .009, .008) })); o.name = 'static__slot'; o.position.set(s * 5.44, -.24, .6); group.add(o) }

  // the real lamps. They light the fighters; the place itself keeps its baked light
  const key = new THREE.DirectionalLight(0xfff3e4, LIVE.key), pour = new THREE.SpotLight(0xffffff, LIVE.pour, 0, .54, .5, 0), door = new THREE.DirectionalLight(0xffffff, LIVE.door), moon = new THREE.DirectionalLight(0xdde9ff, LIVE.moon); moon.userData.back = true
  pour.color.setRGB(...L.pour.colour); door.color.setRGB(...L.furnace.colour)
  key.castShadow = true; key.shadow.mapSize.setScalar(low ? 1024 : 2048); Object.assign(key.shadow.camera, { left: -4.4, right: 4.4, top: 3.6, bottom: -2.4, near: 2, far: 22 }); key.shadow.bias = -.0006; key.shadow.normalBias = .012; key.shadow.radius = 2.2
  pour.position.set(L.pour.lip[0], 2.5, L.pour.lip[2]); pour.target.position.set(0, .7, 0)
  door.position.set(7.5, 2.6, -9); for (const l of [key, pour, door, moon]) group.add(l, l.target)

  const stream = molten.createPour?.({ quality }), crowd = await Promise.resolve(crowd_.createCrowd?.({ renderer, quality, light, env, simple, sort: !touch })).catch((e) => (console.warn('stage: without the crowd', e.message), null)), gears = gears_.createGears?.(nodes, U), flood = flood_.createFlood?.(nodes, { quality }), hammer = hammer_.createHammer?.(nodes, U), furnace = furnace_.createFurnace?.(nodes, U), crane = crane_.createCrane?.(nodes, U, { material: steel.of('steel', 'moving', 'crane_hook') })
  for (const p of [stream, air, flood, crowd, crane, fire]) if (p?.group) group.add(p.group)
  air?.group?.traverse((o) => o.layers.set(3))                           // steam and dust stay out of the floor's mirror. The flames are drawn there on purpose, the wet floor catches their orange: 16 cards, .12 million points at 1080p

  // lamps on their cords: small pendulums, each with its own length and light
  const lamps = L.lamps.map((l, i) => ({ node: nodes[`lamp_${i}`], cord: l.cord, x: l.at[0], z: l.at[2], y: l.at[1] + l.cord, a: 0, b: 0, va: 0, vb: 0, w: Math.sqrt(9.81 / l.cord) * 1.5 }))
  const walls = { [-1]: { node: nodes.barrier_l, x: 0, v: 0, y: 0, home: nodes.barrier_l?.position.x }, 1: { node: nodes.barrier_r, x: 0, v: 0, y: 0, home: nodes.barrier_r?.position.x } }
  const MOODS = { fight: { sat: 1, gain: 1, cool: 1, hot: 1, key: 1, rim: 1, red: 0 }, super: { sat: .66, gain: .46, cool: .95, hot: .60, key: 1, rim: 1.1, red: 0 }, finish: { sat: .95, gain: .85, cool: .32, hot: 1.4, key: .72, rim: 1.2, red: .45 } }, now = { ...MOODS.fight }; let want = MOODS.fight, speed = 6, time = 0, flash = 1, shake = 0
  const cold = key.color.clone(), hot = new THREE.Color(0xff9a58), flashAt = U.uFlashAt.value, flashCol = U.uFlashCol.value

  const stage = {
    group, env, field: light.field, ground: floor.meshes[0] || null, light, steel, floor, nodes, layout: L, lights: { key, pour, door, moon },
    // real: true seconds, dt: slowed seconds. flashes: the lights of the hit effects { at, colour, power, radius }
    update(dt = 0, real = dt, { camera, fighters = [], flashes = [], stroll = null } = {}) {
      time += dt; U.uTime.value = time; for (const k in now) now[k] = damp(now[k], want[k], speed, real)
      stream?.update(dt, real); const f = stream ? stream.flicker : 1 + .05 * Math.sin(time * 9.7) + .04 * Math.sin(time * 23.1 + 1) + .03 * Math.sin(time * 4.3); flash = damp(flash, f, 20, Math.max(dt, .001))
      U.uHot.value = now.hot * flash; U.uCool.value = now.cool; U.uSat.value = now.sat; U.uGain.value = now.gain; U.uFogHot.value.copy(home).multiplyScalar(1 - .1 * now.red); U.uFogHot.value.x *= 1 + .25 * now.red
      mouths.forEach((c, i) => U.uPitCol.value[i].copy(c).multiplyScalar(1 + .09 * Math.sin(time * 6.1 + i * 2.4) + .06 * Math.sin(time * 14.7 + i * 4.1)))          // each of the furnaces behind the fight burns at its own pace
      floor.update(dt, fighters); key.intensity = LIVE.key * now.key; key.color.copy(cold).lerp(hot, now.red * .7); pour.intensity = LIVE.pour * now.rim * flash; door.intensity = LIVE.door * now.rim * (.5 + U.uDoor.value) * (.9 + .1 * flash); moon.intensity = LIVE.moon * (.4 + .6 * now.cool)
      light.mix(...onFighters(now, flash, bake?.field?.share, { key: key.intensity / LIVE.key, pour: pour.intensity / LIVE.pour, furnace: door.intensity / LIVE.door / (.5 + opened(D.motion)) }))
      let x = 0; for (const s of fighters) x += s.x / fighters.length; const kx = stroll ? x : clamp(x, -3.6, 3.6), kz = stroll ? stroll.z : 0; key.target.position.set(kx, .6, kz); key.position.set(kx - 4.6, 7.4, kz + 6.4); moon.target.position.set(kx, 0, kz); moon.position.set(kx, 0, kz).addScaledVector(U.uSkyDir.value, 12)
      for (let i = 0; i < 4; i++) { const s = flashes[i]; if (s) { const a = s.at, c = s.colour, p = s.power ?? 1; flashAt[i].set(a.x ?? a[0], a.y ?? a[1], a.z ?? a[2], s.radius || 4); const r = c.r ?? c[0], g = c.g ?? c[1], b = c.b ?? c[2]; flashCol[i].set(r * p, g * p, b * p) } else { flashCol[i].set(0, 0, 0); flashAt[i].w = 0 } }          // without a reach nobody works out a lamp that gives no light: with its old one every dot near the last blow went on doing so
      lamps.forEach((l, i) => { if (!l.node) return; const h = Math.min(dt, .033); l.va -= (l.a * l.w * l.w + l.va * .35) * h; l.vb -= (l.b * l.w * l.w + l.vb * .35) * h; l.a += l.va * h; l.b += l.vb * h; const a = l.a + .006 * Math.sin(time * .9 + i * 2), b = l.b + .005 * Math.sin(time * .7 + i); l.node.rotation.set(b, 0, a); U.uLampAt.value[i].set(l.x + Math.sin(a) * l.cord, l.y - Math.cos(a) * Math.cos(b) * l.cord, l.z - Math.sin(b) * l.cord) })
      for (const s of [-1, 1]) { const w = walls[s]; if (!w.node) continue; const n = Math.max(1, Math.ceil(dt / .006)); for (let i = 0; i < n; i++) { w.v += (-w.x * 900 - w.v * 13) * dt / n; w.x += w.v * dt / n } w.node.rotation.x = -w.x; w.node.position.x = w.home + s * Math.abs(w.x) * .10 }
      shake = damp(shake, 0, 3, dt); gears?.update(dt, real); flood?.update(real); hammer?.update(dt, real); furnace?.update(dt, real); fire?.update(dt, furnace?.fire); crane?.update(dt, real); crowd?.update(dt, real, { x, camera }); air?.update(dt, real, { camera, x })
    },
    // a body hits the ground: dust falls, lamps swing, the water jumps
    slam({ x = 0, z = 0, power = 1 } = {}) { const p = Math.min(power, 1.6); floor.ripple(x, z, p); air?.slam(x, p, z); crane?.shake?.(p * .6); lamps.forEach((l) => { const d = l.x - x, k = p * .34 / (1 + Math.abs(d) * .16); l.va += Math.sign(d || 1) * k; l.vb += k * .5 }); shake = Math.max(shake, p); crowd?.slam?.({ power: p }) },
    // a body hits the side barrier. side -1 or 1
    wall({ side = 1, y = 1, power = 1 } = {}) { const s = side < 0 ? -1 : 1, p = Math.min(power, 3) / 3, w = walls[s]; w.v += 5.2 * p; crowd?.jolt?.(s, p); lamps.forEach((l) => { l.va += s * .10 * p }); floor.ripple(s * 5, 0, p * .6); return 0 },
    gust({ x = 0, dir = 1, power = 1 } = {}) { air?.gust?.(x, dir, power) },
    crowd(name, amount = 1) { crowd?.mood?.(name, amount) },
    // fight, super (colour and light leave the place), finish (dark and red hot)
    mood(name = 'fight', amount = 1) { const t = MOODS[name] || MOODS.fight; want = {}; for (const k in now) want[k] = MOODS.fight[k] + (t[k] - MOODS.fight[k]) * amount; speed = name === 'super' ? 16 : name === 'finish' ? 5 : 6 },
    props: { gears: gears?.api, hammer: hammer?.api, furnace: furnace?.api, crane: crane?.api, flood: flood?.api },
    reset() { want = MOODS.fight; Object.assign(now, want); floor.still(); for (const l of lamps) l.a = l.b = l.va = l.vb = 0; for (const s of [-1, 1]) walls[s].x = walls[s].v = 0; gears?.reset(); flood?.reset(); hammer?.reset(); furnace?.reset(); fire?.reset(); crane?.reset(); crowd?.reset(); air?.reset() },
    dispose() { renderer.domElement?.removeEventListener?.('webglcontextrestored', redraw); pictures(null); group.removeFromParent()
      steel.dispose(); sky.dispose(); light.dispose(); floor.dispose(); stream?.dispose?.(); air?.dispose?.(); flood?.dispose(); crowd?.dispose?.(); crane?.dispose?.(); fire?.dispose(); drop[0]?.dispose(); for (const l of [key, pour, door, moon]) l.dispose(); pmrem.dispose(); place.traverse((o) => o.geometry?.dispose()) },
  }
  if (hammer) hammer.onHit = (p) => { stream?.strike?.(p); lamps.forEach((l) => { l.va += .05 * p * (Math.random() - .3) }); air?.slam(L.hammer.at[0], .4 * p, L.hammer.at[2]) }
  stage.update(0, 0); return stage
}
