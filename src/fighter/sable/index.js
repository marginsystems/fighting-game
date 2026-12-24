// Sable: her file from tools/fighters/sable on the joints of the pack, with a face that acts and a braid that swings.
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { skeleton } from './skeleton.js'
import { Braid } from './braid.js'
import { fitPack } from '../pack.js'
import { add, rot, clamp, damp, chance, Q0 } from '../../math.js'

// what a mood does to the face at amount 1
const MOODS = {
  neutral: {}, effort: { brow_down: .75, snarl: .45, lips_tight: .55, blinkL: .14, blinkR: .14 }, pain: { brow_down: .85, snarl: .75, mouth_wide: .55, jaw: .28, blinkL: .75, blinkR: .85 },
  shout: { jaw: .90, brow_down: .70, snarl: .50, mouth_wide: .30 }, ko: { jaw: .32, blinkL: .88, blinkR: .82, brow_up: .20 }, rage: { brow_down: 1, snarl: .85, jaw: .25, mouth_wide: .35 }, grin: { smile: .75, brow_down: .30, blinkL: .12, blinkR: .08 },
}

export async function createSable({ renderer, quality = 'high', url = 'fighters/sable/sable.glb' } = {}) {
  const { scene } = await new GLTFLoader().loadAsync((import.meta.env?.BASE_URL ?? '/') + url), group = new THREE.Group(), found = [], meshes = [], one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3()
  group.name = 'sable'; scene.updateMatrixWorld(true); scene.traverse((o) => { if (o.isSkinnedMesh) found.push(o) })
  const from = found[0].skeleton.bones, fit = fitPack(skeleton, from.map((b) => { b.matrixWorld.decompose(v, q, s); return { name: b.name, parent: from.indexOf(b.parent), p: v.toArray(), q: q.toArray() } })), P = from.map(() => [0, 0, 0]), Q = from.map(() => Q0)
  const bones = fit.rest.map((r) => { const b = new THREE.Bone(); b.name = r.name; b.matrixAutoUpdate = false; group.add(b); return b }), bind = new THREE.Skeleton(bones, fit.rest.map((r) => new THREE.Matrix4().compose(v.fromArray(r.p), q.fromArray(r.q), one).invert()))
  const sharp = quality === 'low' ? 2 : Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() || 8), turn = fit.turn(Q0), low = fit.place([0, 0, 0])
  for (const m of found) {       // points, normals and face shapes come into the fighter's own space once, then the joints carry them
    const g = m.geometry, move = (a, f) => { const out = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) out.set(f([a.getX(i), a.getY(i), a.getZ(i)]), i * 3); return new THREE.BufferAttribute(out, 3) }, way = (p) => rot(turn, p)
    g.setAttribute('position', move(g.attributes.position, fit.place)); g.setAttribute('normal', move(g.attributes.normal, way)); g.deleteAttribute('tangent')
    if (g.morphAttributes.position) { g.morphAttributes.position = g.morphAttributes.position.map((a) => move(a, (p) => { const w = fit.place(p); return [w[0] - low[0], w[1] - low[1], w[2] - low[2]] })); delete g.morphAttributes.normal; g.morphTargetsRelative = true }
    const c = m.material, o = new THREE.SkinnedMesh(g, c); o.name = m.name; o.morphTargetDictionary = m.morphTargetDictionary; o.frustumCulled = false; o.castShadow = o.receiveShadow = true; o.bind(bind, new THREE.Matrix4()); group.add(o); meshes.push(o)
    for (const t of [c.map, c.normalMap, c.roughnessMap]) if (t) t.anisotropy = sharp
    if (c.name === 'hair_cards') { c.alphaToCoverage = quality !== 'low'; c.alphaTest = .4 }
  }
  const sims = fit.rest.map((r, i) => (r.name.startsWith('sim_braid') ? i : -1)).filter((i) => i >= 0), braid = sims.length > 1 ? new Braid(fit.rest, sims, skeleton.index) : null
  const faces = meshes.filter((m) => m.morphTargetDictionary && m.morphTargetInfluences?.length), shapes = [...new Set(faces.flatMap((m) => Object.keys(m.morphTargetDictionary)))], now = {}, rand = chance(77); let rig = null, mood = {}, sting = 0, blink = 2, facing = 1
  const show = () => bones.forEach((b, i) => { b.matrix.compose(v.fromArray(P[i]), q.fromArray(Q[i]), one); b.matrixWorldNeedsUpdate = true })
  const body = {
    who: 'sable', group, skeleton, meshes,
    setPose(r, f = 1) { rig = r; facing = f; group.scale.x = f; fit.pose(r, P, Q); show() },
    where(bone, off = [0, 0, 0]) { const i = skeleton.index.get(bone), a = add(rig.p[i], rot(rig.q[i], off)); return [a[0] * facing, a[1], a[2]] },
    face(name, amount = 1) { if (name === 'blink') { blink = 0; return } mood = Object.fromEntries(Object.entries(MOODS[name] || {}).map(([k, x]) => [k, x * amount])) },
    hurt({ power = .5 } = {}) { sting = .30 + power * .40 },
    update(dt, real = dt) {
      if (!rig) return
      if (braid) { braid.update(rig, facing, P, Q, sims[0], dt); show() }
      sting = Math.max(0, sting - real); blink -= real; if (blink < -.17) blink = rand() < .15 ? .2 : 1.4 + rand() * 3.4
      const lid = blink < 0 ? Math.sin(Math.PI * clamp(-blink / .17)) : 0, pain = clamp(sting / .15)
      for (const k of shapes) { const want = Math.max(mood[k] || 0, (MOODS.pain[k] || 0) * pain); now[k] = damp(now[k] || 0, want, want > (now[k] || 0) ? 26 : 9, real) }
      for (const m of faces) for (const [k, i] of Object.entries(m.morphTargetDictionary)) m.morphTargetInfluences[i] = k.startsWith('blink') ? Math.max(now[k], lid) : now[k]
    },
    light() {}, xray() {}, burn() {}, soak() {}, slice() {}, hide() {},
    reset() { if (braid) braid.fresh = true; mood = {}; sting = 0; blink = 2; for (const k of shapes) now[k] = 0 },
    dispose() { group.removeFromParent(); bind.dispose(); for (const m of meshes) { m.geometry.dispose(); const c = m.material; for (const t of [c.map, c.normalMap, c.roughnessMap, c.metalnessMap, c.aoMap]) t?.dispose(); c.dispose() } },
  }
  return body
}
