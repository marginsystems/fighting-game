// A fighter from Mixamo: the body, its joints and (in the same file or in a second one) every recorded take. Brings all of it into the space of a fighter
// (metres, looking along +x, own right toward +z), dresses it with the shared skin, cloth, leather, metal, hair and eyes, and lets it follow the pose of the player.
// The files are not part of this repository, see docs/MOCAP.md. What a fighter is made of stands in actor/looks.js.
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { readTakes, clean } from '../anim/mocap/takes.js'
import { jointOf } from '../anim/mocap/joints.js'
import { nameBones } from './actor/names.js'
import { growStrands } from './actor/strands.js'
import { mendSeams } from './actor/seams.js'
import { Ground } from './actor/ground.js'
import { splitActor, ball } from './actor/parts.js'
import { paintActor } from './actor/paint.js'
import { bytes, through } from './actor/steps.js'
import { bakeActor } from './actor/bake.js'
import { insideOf } from './actor/inside.js'
import { faceOf } from './actor/faces.js'
import { Flesh } from './shared/flesh.js'
import { Joints, turnTo } from './shared/joints.js'
import { Face } from './shared/face.js'
import { Hurt } from './shared/hurt.js'
import { Burn } from './shared/burn.js'
import { Xray } from './shared/xray.js'
import { lidsOf, skinOf } from './shared/hair.js'
import { Lamps, caster, noField } from './shared/lamps.js'
import { dress, solid } from './shared/materials.js'
import { CUTS } from './shared/cuts.js'
import { Craft } from './shared/craft.js'
import { Swing } from './actor/swing.js'
import { add, sub, rot, qmul, qinv, qx, Q0, clamp, smooth, unit } from '../math.js'
import LAYOUT from '../stage/layout.json'

export async function loadActor(url, { tall = 1.8, takes: bin = null, data } = {}) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const gltf = data ? await loader.parseAsync(data, THREE.LoaderUtils.extractUrlBase(url)) : await loader.loadAsync(url)
  const scene = gltf.scene, skins = [], order = []; scene.rotation.y = Math.PI / 2; scene.updateMatrixWorld(true)
  scene.traverse((o) => { if (o.isBone) order.push(o); if (o.isSkinnedMesh) skins.push(o) })
  const number = new Map(order.map((b, i) => [b, i])), m = new THREE.Matrix4(), v = new THREE.Vector3(), N = new THREE.Matrix3(), parts = []; let top = -9, low = 9
  for (const s of skins) {
    const g = s.geometry, all = s.skeleton.bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, s.skeleton.boneInverses[i]).multiply(s.bindMatrix)), off = Math.max(...all.map((a) => Math.max(...a.elements.map((x, k) => Math.abs(x - all[0].elements[k]))))); if (off > 5e-3) console.warn(url, 'the resting body is not the bound one', off)
    m.copy(all[0]); N.getNormalMatrix(m); const p = g.attributes.position, n = g.attributes.normal, si = g.attributes.skinIndex, count = p.count, P = new Float32Array(count * 3), M = new Float32Array(count * 3), S = new Uint16Array(count * 4), map = s.skeleton.bones.map((b) => number.get(b))
    for (let i = 0; i < count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m).toArray(P, i * 3); top = Math.max(top, v.y); low = Math.min(low, v.y); v.fromBufferAttribute(n, i).applyMatrix3(N).normalize().toArray(M, i * 3); for (let k = 0; k < 4; k++) S[i * 4 + k] = map[si.getComponent(i, k)] }
    const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(M, 3)); out.setAttribute('uv', g.attributes.uv); out.setAttribute('skinIndex', new THREE.BufferAttribute(S, 4)); out.setAttribute('skinWeight', g.attributes.skinWeight); out.setIndex(g.index); parts.push({ name: s.material.name, geometry: out, src: s.material })
  }
  const k = tall / (top - low); for (const x of parts) { const a = x.geometry.attributes.position.array; for (let i = 0; i < a.length; i += 3) { a[i] *= k; a[i + 1] = (a[i + 1] - low) * k; a[i + 2] *= k } }
  const q = new THREE.Quaternion(), one = new THREE.Vector3(), bones = order.map((b) => { b.matrixWorld.decompose(v, q, one); return { name: clean(b.name), up: number.get(b.parent) ?? -1, p: [v.x * k, (v.y - low) * k, v.z * k], q: q.toArray() } }), index = new Map(bones.map((b, i) => [b.name, i]))
  const rest = bones.map((b) => (b.up < 0 ? b.q : qmul(qinv(bones[b.up].q), b.q))); scene.scale.setScalar(k); scene.position.y = -low * k; scene.updateMatrixWorld(true)
  const takes = bin ? bin(bones) : readTakes(gltf.animations, order[0].parent.matrixWorld, index, rest); return { bones, index, parts, takes, tall, size: k }
}

// a picture of the file that is painted over: off the card, and its unpacked copy, 16 MB for a large one, out of the memory
const put = (t) => { t.dispose(); t.image?.close?.() }

const BLUSH = [['shinR', [.05, .02, 0], .05], ['shinL', [.05, .02, 0], .05], ['foreR', [-.03, 0, 0], .035], ['foreL', [-.03, 0, 0], .035], ['index1R', [0, .01, 0], .03], ['index1L', [0, .01, 0], .03], ['ring1R', [0, .01, 0], .03], ['ring1L', [0, .01, 0], .03]]

export class MocapBody {
  // actor: from loadActor, player: moves it (places P and turns D of every joint), style: from outfit.js
  // It takes a second to put a body together. Step by step, so that a game that is running goes on drawing
  static async make(who, actor, player, style) { const body = new MocapBody(); await through(body.rise(who, actor, player, style)); return body }
  *rise(who, actor, player, style) {
    const { kit, renderer, quality, look } = style; Object.assign(this, { who, actor, player, renderer, quality, kit, fill: look.fill ?? 1 }); actor.who = who
    this.group = new THREE.Group(); this.group.name = who; this.shade = new THREE.Group(); this.facing = 1; this.time = 0; this.key = ' ' + who; this.count = actor.bones.length
    Object.assign(this, nameBones(actor.bones)); if (look.shape && !actor.shaped) this.reshape(actor, look.shape); yield; this.painted = yield* this.paint(actor, look); yield; const all = yield* splitActor(actor, quality === 'low' ? { ...look.plan, round: null } : look.plan, this.painted.shares); this.under = all.find((p) => p.kind === 'under'); this.parts = all.filter((p) => p !== this.under)
    yield; this.relief = yield* bakeActor(renderer, this.parts, ['armR', 'foreR', 'handR', 'thighR', 'shinR', 'footR', 'root', 'chest', 'neck', 'head'].map((n) => actor.bones[actor.index.get(jointOf(n))].p), { normal: this.painted.normal, zone: this.painted.zone, mask: this.painted.mask, green: look.green, relief: look.relief, size: quality === 'low' ? 1024 : 2048 }); put(this.painted.normal)
    for (const p of this.parts) Object.assign(p, { map: this.painted.map, normalMap: this.relief.texture, orm: this.painted.orm, mask: this.painted.mask })
    yield; yield* this.loosen(look); yield; yield* this.mend(look); yield
    this.lamps = Lamps.of(renderer, quality); this.eyes = this.findEyes(); this.lids = this.findLids(); yield; const mouth = yield* faceOf(this.parts, this.eyes, this.lids, this.index.get('Head'), who); if (mouth) this.parts.push(mouth); this.sockets = [0, 1].map((i) => { const e = this.eyes[i]; return e ? new THREE.Vector4(e.mid[0] + e.r * .8, e.mid[1], e.mid[2], 1 / (2 * (e.r * 1.65) ** 2)) : new THREE.Vector4(0, -9, 0, 9) }); this.mouth = { value: .35 }; this.pupil = { value: .34 }; this.lid = { value: 0 }
    yield; const home = this.hanging(); this.joints = new Joints(this.bones, this.index); this.swing = new Swing(this, look.swing); const n = this.bones.length; this.pose = new Float32Array(n * 4 * 4); this.P = this.bones.map((b) => b.p.slice()); this.D = this.bones.map(() => Q0)
    this.tPose = new THREE.DataTexture(this.pose, n, 4, THREE.RGBAFormat, THREE.FloatType); this.tPose.needsUpdate = true
    this.flesh = new Flesh(this.ours, this.bones, this.index, home); const four = () => [0, 1, 2].map(() => new THREE.Vector4(0, 0, 0, 0))
    this.u = {
      uPose: { value: this.tPose }, uDqs: { value: .82 }, uSwell: { value: this.flesh.swell }, uWork: { value: new Float32Array(24) }, uWaveAt: { value: four() }, uWaveGo: { value: four() }, uWaveDir: { value: four() }, uTime: { value: 0 }, uWet: { value: 0 }, uSweat: { value: 0 },
      uField: { value: new THREE.Vector4(0, 1, 1, 1) }, ...noField(), uFlashAt: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0)) }, uFlashCol: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) },
      uRim: { value: [new THREE.Vector4(-.72, .38, -.80, 1), new THREE.Vector4(.80, .22, -.72, 1)] }, uRimCol: { value: (look.rim || [[1.15, 1.45, 1.9], [2.3, 1.25, .62]]).map((c) => new THREE.Vector3(...c)) },
      tZone: { value: this.painted.zone }, tGlow: { value: this.painted.glow || kit.black }, uOwn2: { value: new THREE.Vector4(look.glow ?? 0, 0, 0, 0) }, uBlush: { value: this.blush() }, uPour: { value: new THREE.Vector3(...LAYOUT.pour.hit) }, uBrim: { value: new THREE.Vector3(...(look.edge || [.1, .2, 3])) }, uFront: { value: new THREE.Vector4(...(look.front || [.75, .5, .7, 1.6])) }, uFace: { value: new THREE.Vector4() }, uFaceAt: { value: mouth ? new THREE.Vector4(this.eyes[0].mid[1], (this.eyes[0].mid[2] + this.eyes[1].mid[2]) / 2, Math.abs(this.eyes[0].mid[2] - this.eyes[1].mid[2]) / 2, 1) : new THREE.Vector4(0, 0, 1, 0) }, uMid: { value: new THREE.Vector3(0, 1.3, 0) }, uCalm: { value: 1 },
    }
    this.flesh.u = this.u; this.wounds = new Hurt(this, kit, renderer, quality); this.fire = new Burn(this); this.inside = new Xray(insideOf(this, home), kit, renderer, quality); this.craft = new Craft(this, who !== 'mako');          // only Sable burns, but the others with her kind of look share her programs as long as the text is the same to the letter
     this.extras = [{ glsl: style.glsl }, this.wounds, this.craft.lit, { glsl: style.after }, this.fire, this.craft, this.inside, { glsl: CUTS, u: { uCutOn: { value: 0 } } }]; for (const e of this.extras) Object.assign(this.u, e.u)
    this.shares = !!style.glsl.cut; this.openness = (kind) => (who === 'mako' && kind === 'cloth' ? .35 : .9)          // for the stone, as in actor/looks.js
    this.chapters = [...this.extras.map((e) => e.glsl || {}), { end: () => (this.debug ? `c = vec3(${this.debug});` : '') }]
    // a plain three.js skeleton as well, so that other passes over the scene still move the body
    const joints = this.bones.map((b) => { const o = new THREE.Bone(); o.name = b.name; return o }); this.skeleton = new THREE.Skeleton(joints, joints.map(() => new THREE.Matrix4())); this.skeleton.update = () => {}; this.skeleton.computeBoneTexture()
    yield; yield* this.flesh.marking(this.under); this.joints.share(this.under); for (const part of this.parts) { yield; yield* this.flesh.marking(part) } yield
    this.meshes = []; for (const part of this.parts) {
      yield; this.joints.share(part); this.swing.share(part); if (part.kind === 'metal') { const f = part.geometry.attributes.flesh.array; for (let i = 1; i < f.length; i += 4) f[i] = 0 }
      const m = new THREE.SkinnedMesh(part.geometry, dress(part, this, kit, quality, look.look)); m.name = part.name; m.bindMode = 'detached'; m.bind(this.skeleton, new THREE.Matrix4()); m.receiveShadow = true; m.frustumCulled = false; m.customDepthMaterial = caster(m.material.userData.u, part.kind, true, this.chapters); m.material.alphaToCoverage = false; solid(m.material); if (part.kind === 'cloth') m.material.side = THREE.DoubleSide
      part.weights = m.morphTargetInfluences; if (part.tooth) m.material.userData.u.uTooth.value.set(...part.tooth)
      m.userData.casts = part.kind !== 'eyes' && part.kind !== 'teeth'; m.castShadow = m.userData.casts && quality === 'low'; if (m.userData.casts) { const c = new THREE.Mesh(part.geometry, caster(m.material.userData.u, part.kind, false, this.chapters)); c.frustumCulled = false; c.morphTargetInfluences = m.morphTargetInfluences; c.morphTargetDictionary = m.morphTargetDictionary; this.shade.add(c) }
      m.onBeforeRender = (r, scene) => { if (this.ownRoom !== !scene.environment) { this.ownRoom = !scene.environment; if (this.field) this.u.uField.value.z = this.ownRoom ? 0 : .72 } if (!scene.environment && !m.material.envMap) { m.material.envMap = kit.env(); m.material.envMapIntensity = .8; m.material.needsUpdate = true } else if (scene.environment && m.material.envMap && m.material.envMap === kit.studio) { m.material.envMap = null; m.material.needsUpdate = true } }
      this.group.add(m); this.meshes.push(m)
    }
    this.ground = new Ground(this)
    this.act = new Face(this.parts, who.charCodeAt(0) * 7 + 3, look.moods); this.act.has = this.lids.some(Boolean); if (look.level) { this.act.fit(this.lids); if (this.act.room && look.level !== true) this.act.room[1] -= look.level } this.lamps.add(this); this.reset()
  }
  // how full the meter is, 0..1: the lamps on the suit say so
  charge(full, dt) { const o = this.u.uOwn2.value; o.y += (full - o.y) * Math.min(1, dt * 5) }
  // one number of the light instead of the picture, for the test pages
  peek(expression) { this.debug = expression; this.key = ' ' + this.who + (expression || ''); for (const m of this.meshes) m.material.needsUpdate = true }

  // loose locks and strands on the smooth shell of the hair
  *loosen({ strands }) {
    const part = this.parts.find((p) => p.kind === 'hair'); if (!part || !strands || this.quality === 'low') return
    const { target } = this.painted, size = target.width, data = yield* bytes(this.renderer, target, size, 2), joint = this.index.get('Head'); yield; this.loose = growStrands(part, { data, size }, this.bones[joint].p, { ...strands, joint })
  }
  // one tone on both sides of a seam in the picture of the skin
  *mend({ seams }) {
    const part = this.parts.find((p) => p.kind === 'skin'); if (!part || !seams) return
    const { target } = this.painted, size = target.width, data = yield* bytes(this.renderer, target, size); yield; part.geometry.setAttribute('mend', new THREE.BufferAttribute(mendSeams(part, { data, size }), 3))
  }
  // small changes of the head: shape gets a point (counted from the joint of the head), its normal and its place in the picture, and gives the new place
  reshape(actor, shape) {
    const i = this.index.get('Head'), h = this.bones[i].p; actor.shaped = true
    for (const { geometry: g } of actor.parts) { const P = g.attributes.position, N = g.attributes.normal, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, uv = g.attributes.uv; for (let k = 0; k < P.count; k++) { let w = 0; for (let j = 0; j < 4; j++) if (si.getComponent(k, j) === i) w += sw.getComponent(k, j); if (w < .3) continue; const p = shape([P.getX(k) - h[0], P.getY(k) - h[1], P.getZ(k) - h[2]], [N.getX(k), N.getY(k), N.getZ(k)], uv.getX(k) * 1400, uv.getY(k) * 1400); P.setXYZ(k, p[0] + h[0], p[1] + h[1], p[2] + h[2]) } }
  }
  *paint(actor, look) {
    const best = actor.parts.find((p) => p.src.map && (p.src.transparent || p.src.alphaTest > 0)) || actor.parts[0], s = best.src, out = yield* paintActor(this.renderer, { map: s.map, spec: s.specularColorMap || s.specularIntensityMap, gloss: s.roughnessMap, normal: s.normalMap, glow: s.emissiveMap }, look.recipe, { size: this.quality === 'low' ? 1024 : 2048, green: look.green, tools: look.tools })
    out.glow = s.emissiveMap; for (const p of actor.parts) for (const t of [p.src.map, p.src.specularColorMap, p.src.specularIntensityMap, p.src.roughnessMap, p.src.metalnessMap, p.src.normalMap]) if (t && t !== out.glow && t !== s.normalMap) put(t); out.normal = s.normalMap; return out
  }
  // the resting body holds its arms out; muscles are written for hanging arms: places and turns of that stance
  hanging() {
    const B = this.bones, H = B.map(() => Q0), at = (n) => this.index.get(n), down = [0, -1, 0]
    for (const [e, s] of [['_r', 1], ['_l', -1]]) {
      const q = qx(s * Math.PI / 2), way = (a, b) => unit(sub(B[at(b + e)].p, B[at(a + e)].p)), hang = (a, b, base) => qmul(turnTo(rot(base, way(a, b)), down), base), arm = hang('upperarm', 'lowerarm', q), fore = hang('lowerarm', 'hand', q), hand = hang('hand', 'middle_01', q)
      B.forEach((b, i) => { if (!b.name.endsWith(e)) return; const n = b.name.slice(0, -2); if (n === 'upperarm') H[i] = arm; else if (n === 'lowerarm') H[i] = fore; else if (/^(hand|thumb|index|middle|ring|pinky)/.test(n)) H[i] = hand; else if (n === 'thigh') H[i] = hang('thigh', 'calf', Q0); else if (n === 'calf') H[i] = hang('calf', 'foot', Q0) })
    }
    const P = B.map((b) => b.p.slice()); B.forEach((b, i) => { if (b.up >= 0) P[i] = add(P[b.up], rot(H[b.up], sub(b.p, B[b.up].p))) })
    // the same body in the words of the game, for the muscles: turn of every bone away from hanging
    const names = ['root', 'chest', ...['R', 'L'].flatMap((s) => ['arm', 'fore', 'hand', 'middle2', 'thigh', 'shin', 'foot'].map((n) => n + s))], own = names.map((n) => this.actor.index.get(jointOf(n))); this.ours = { index: new Map(names.map((n, i) => [n, i])) }; this.back = own.map((i) => qinv(H[i])); this.own = own; this.view = { q: own.map(() => Q0) }
    return { P, D: H }
  }
  blush() {
    const at = (n) => this.bones[this.actor.index.get(jointOf(n))].p, head = at('head'), out = BLUSH.map(([n, o, r]) => { const p = add(at(n), o); return new THREE.Vector4(p[0], p[1], p[2], 1 / (r * r)) }); let tip = null
    const skin = this.parts.find((p) => p.kind === 'skin'); if (skin) { const p = skin.geometry.attributes.position.array; for (let i = 0; i < p.length; i += 3) if (Math.abs(p[i + 2] - head[2]) < .012 && p[i + 1] > head[1] - .02 && p[i + 1] < head[1] + .12 && (!tip || p[i] > tip[0])) tip = [p[i], p[i + 1], p[i + 2]] }
    tip ||= add(head, [.1, .05, 0]); this.nose = tip; for (const s of [1, -1]) out.push(new THREE.Vector4(tip[0] - .03, tip[1] - .004, tip[2] + .032 * s, 1 / .024 ** 2)); return out
  }
  // every eye ball turns around its own middle
  findEyes() {
    const out = [], head = this.index.get('Head'); this.gaze = Q0
    for (const part of this.parts.filter((p) => p.kind === 'eyes')) {
      const a = part.geometry.attributes, p = a.position.array, n = p.length / 3, mid = this.bones[head].p[2]
      for (const s of [1, -1]) {
        const own = []; for (let i = 0; i < n; i++) if ((p[i * 3 + 2] - mid) * s > 0) own.push(i); if (!own.length) continue
        const b = ball(p, own), k = this.bones.length; this.bones.push({ name: s > 0 ? 'eyeR' : 'eyeL', up: head, p: b.mid, q: Q0, ours: 'head', eye: true }); this.index.set(s > 0 ? 'eyeR' : 'eyeL', k); out.push({ k, ...b })
        for (const i of own) { a.skinIndex.array.set([k, 0, 0, 0], i * 4); a.skinWeight.array.set([1, 0, 0, 0], i * 4); a.normal.array.set(unit(sub([p[i * 3], p[i * 3 + 1], p[i * 3 + 2]], b.mid)), i * 3) }
      }
    }
    return out
  }

  // where the lids (or the slits of a mask) end around every eye
  findLids() {
    if (!this.eyes.length) return []; const m = this.eyes.map((e) => e.mid), lo = [0, 1, 2].map((c) => Math.min(...m.map((x) => x[c])) - .05), hi = [0, 1, 2].map((c) => Math.max(...m.map((x) => x[c])) + .05)
    const face = skinOf(this.parts.filter((p) => p.kind !== 'eyes' && p.kind !== 'hair').map((p) => ({ kind: 'skin', geometry: p.geometry })), lo, hi); return this.eyes.map((e) => lidsOf(face, e))
  }

  // the pose of the player, with everything that hangs on it
  follow() {
    const { P, D, bones: B } = this; for (let i = 0; i < this.count; i++) { P[i] = this.player.P[i]; D[i] = this.player.D[i] }
    for (const { k } of this.eyes) { const b = B[k]; P[k] = add(P[b.up], rot(D[b.up], sub(b.p, B[b.up].p))); D[k] = qmul(D[b.up], this.act ? this.act.gaze : Q0) } this.joints.solve(P, D); this.swing.show(P, D)
  }
  // hands every joint's way from rest to now over to the drawing
  send() {
    const B = this.bones, n = B.length, T = this.pose, M = this.skeleton.boneMatrices
    for (let i = 0; i < n; i++) {
      const q = this.D[i], t = sub(this.P[i], rot(q, B[i].p)), o = (n + i) * 4, m = i * 16, [x, y, z, w] = q; T[i * 4] = x; T[i * 4 + 1] = y; T[i * 4 + 2] = z; T[i * 4 + 3] = w; T[o] = t[0]; T[o + 1] = t[1]; T[o + 2] = t[2]
      if (T[o + 3] > .5) { M.fill(0, m, m + 16); M[m + 12] = this.P[i][0]; M[m + 13] = this.P[i][1]; M[m + 14] = this.P[i][2]; M[m + 15] = 1; continue }
      M[m] = 1 - 2 * (y * y + z * z); M[m + 1] = 2 * (x * y + z * w); M[m + 2] = 2 * (x * z - y * w); M[m + 3] = 0; M[m + 4] = 2 * (x * y - z * w); M[m + 5] = 1 - 2 * (x * x + z * z); M[m + 6] = 2 * (y * z + x * w); M[m + 7] = 0; M[m + 8] = 2 * (x * z + y * w); M[m + 9] = 2 * (y * z - x * w); M[m + 10] = 1 - 2 * (x * x + y * y); M[m + 11] = 0; M[m + 12] = t[0]; M[m + 13] = t[1]; M[m + 14] = t[2]; M[m + 15] = 1
    }
    this.tPose.needsUpdate = true; this.skeleton.boneTexture.needsUpdate = true; this.ground?.update()
  }
  setPose(_, facing, dt = 0) {
    const old = this.facing !== facing && !this.swing.empty ? this.P.map((p) => p.slice()) : null; this.facing = facing; this.group.scale.x = facing; this.follow(); if (old) { this.swing.turn(this.P, this.D, old); this.swing.show(this.P, this.D) } this.own.forEach((i, k) => { this.view.q[k] = qmul(this.D[i], this.back[k]) })
    this.flesh.tense(this.view, dt); this.u.uWork.value.set(this.flesh.work); this.send()
  }
  // some points of the body in the world, for the shadow box
  *marks() { for (const n of ['head', 'handR', 'handL', 'middle3R', 'middle3L', 'foreR', 'foreL', 'shinR', 'shinL', 'footR', 'footL', 'toeR', 'toeL', 'root']) { const p = this.P[this.actor.index.get(jointOf(n))]; yield this.out([p[0], p[1] + (n === 'head' ? .2 : 0), p[2]]) } }
  // from the space of the body to the world. In a fight it looks to one side or the other, in the hall it turns any way (src/view/roam.js)
  out([a, y, z]) { const g = this.group.position, h = this.group.rotation.y, x = a * this.facing; if (!h) return [x + g.x, y + g.y, z + g.z]; const c = Math.cos(h), s = Math.sin(h); return [x * c + z * s + g.x, y + g.y, z * c - x * s + g.z] }
  // x: place in the ring
  put(x) { this.group.position.x = x }
  where(bone, off = [0, 0, 0]) { const i = this.actor.index.get(jointOf(bone)) ?? this.index.get(bone); if (i === undefined) throw new Error(`${this.who} has no bone ${bone}`); return this.out(add(this.P[i], rot(this.D[i], off))) }
  // the opponent, so that the eyes can follow: a point in the world
  watch(at) { this.target = at }
  aim() {
    if (!this.target || this.group.rotation.y) return [0, 0]; const h = this.index.get('Head'), g = this.group.position, eye = add(this.P[h], rot(this.D[h], [.09, .08, 0])), to = [(this.target[0] - g.x) * this.facing - eye[0], this.target[1] - g.y - eye[1], this.target[2] - g.z - eye[2]], d = rot(qinv(this.D[h]), to), l = Math.hypot(...d); if (l < .05 || d[0] < 0) return [0, 0]
    // the whites never take over: a soft limit, and far to the side the eyes give up and look ahead
    const turn = Math.atan2(d[2], d[0]), lift = Math.asin(clamp(d[1] / l, -1, 1)), k = 1 - smooth(.55, 1.15, Math.abs(turn)); return [.30 * Math.tanh(turn / .30) * k, .10 * Math.tanh(lift / .10) * k]
  }
  // a blow at a place in the world, dir = the way it pushes along x
  hurt(e = {}) { const { power = .5 } = e; this.act.react('pain', clamp(.45 + power * .6), .25 + power * .45); this.act.flinch(clamp(power)); const m = this.wounds.blow(e); this.sweat(this.u.uSweat.value + power * .02); if (m) this.flesh.wave(m.at, rot(qinv(this.D[m.b]), [(e.dir || 1) * this.facing, 0, 0]), power) }
  face(name, amount = 1) { this.act.set(name, amount) }
  // field: the baked probes of the stage, flashes: up to four short lights { at, colour, power, radius }
  light({ field, flashes } = {}) {
    const u = this.u; u.uMid.value.set(...this.where('chest')); if (field !== undefined && field !== this.field) { this.field = field; for (const [k, v] of Object.entries(field?.uniforms || {})) if (u[k]) u[k].value = v.value; u.uField.value.set(field ? 1 : 0, field ? .72 : 1, field ? (this.ownRoom ? 0 : .72) : 1, this.fill) }
    // the effects put lamps of their own into the scene: a flash that already shines there is left out here
    if (flashes) flashes = flashes.filter((f) => !this.lamps.points.some((p) => p.intensity > 0 && Math.hypot(p.position.x - f.at[0], p.position.y - f.at[1], p.position.z - f.at[2]) < 1e-3))
    if (flashes) for (let i = 0; i < 4; i++) { const f = flashes[i], a = u.uFlashAt.value[i]; if (!f || !(f.power > 0)) { a.w = 0; continue } a.set(f.at[0], f.at[1], f.at[2], f.radius || 3); const c = f.colour ?? f.color ?? [1, .8, .55], k = c.isColor ? c : typeof c === 'number' ? new THREE.Color(c) : { r: c[0], g: c[1], b: c[2] }; u.uFlashCol.value[i].set(k.r, k.g, k.b).multiplyScalar(f.power) }
  }
  update(dt, real = dt) {
    this.time += real; this.u.uTime.value = this.time % 1000; const work = this.flesh.work, i = this.flesh.index, hard = Math.max(work[i.tricepsR], work[i.tricepsL], work[i.quadR] * .6, work[i.quadL] * .6)
    this.act.update(real, this.aim(), hard); this.mouth.value = Math.min(1, .42 + this.act.x.jaw * 1.3); { const x = this.act.x; this.u.uFace.value.set(x.brow_down, Math.max(x.snarl, x.mouth_wide * .8, x.smile * .8), x.brow_up, x.jaw) } this.lid.value = this.act.lid || 0; this.pupil.value = this.act.pupil; this.follow(); this.swing.update(this.P, this.D, dt, real, this.went ?? this.group.position.x, this.facing); this.flesh.follow(this.P, this.D, this.pose, dt, real, this.facing); this.send(); for (const e of this.extras) e.update?.(dt, real)
    // sweat builds up with time, work and blows
    const s = this.u.uSweat; if (dt > 0) s.value = Math.min(1, s.value + dt * (.0035 + .011 * this.flesh.heat)); this.lamps.ready(this)
  }
  soak(amount) { this.u.uWet.value = clamp(amount) }
  sweat(amount) { this.u.uSweat.value = clamp(amount) }
  // the named parts of the body and all that hangs on them
  hide(names = []) { const set = new Set(names.map((n) => this.actor.index.get(jointOf(n)) ?? this.index.get(n))), n = this.bones.length; for (let i = 0; i < n; i++) { let b = i, off = false; while (b >= 0 && !off) { off = set.has(b); b = this.bones[b].up } this.pose[(n + i) * 4 + 3] = off ? 1 : 0 } this.tPose.needsUpdate = true }
  // a look at the bones: amount 0..1, bone: a name, a place in the world, or nothing for the whole body. crack breaks a bone in there, burn sets the body on fire: see shared/xray.js and burn.js
  xray(...a) { this.inside.set(...a) }
  crack(...a) { this.inside.crack(...a) }
  burn(...a) { this.fire.set(...a) }
  // keep: the next round of the same match, so wounds and sweat stay
  reset({ keep = false } = {}) { this.act.reset(); this.flesh.last = null; this.flesh.fast = {}; this.soak(0); if (!keep) this.sweat(.12); this.hide([]); this.flesh.still(); this.swing.still(); this.follow(); this.send(); for (const e of this.extras) e.reset?.(keep) }
  dispose() { for (const e of this.extras) e.dispose?.(); this.ground.dispose(); this.lamps.remove(this); this.group.removeFromParent(); for (const m of this.meshes) { m.geometry.dispose(); m.material.dispose(); m.customDepthMaterial.dispose() } for (const c of this.shade.children) c.material.dispose(); this.painted.target.dispose(); this.relief.dispose(); this.painted.glow?.dispose(); for (const p of this.parts) if (p.tooth) p.map.dispose(); this.tPose.dispose(); this.skeleton.dispose() }
}
