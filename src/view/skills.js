// The skills in the picture: who burns up is not drawn while she is gone, a figure of stone stands where somebody left it, and who touches it turns to stone.
// It only reads the match. The surfaces are a chapter in the programs the fighters have anyway (fighter/shared/craft.js), the ash, the fire and the rubble come from fx/craft.js.
import * as THREE from 'three'
import { FIGHTERS } from '../sim/moves.js'
import { away, comesOut } from '../sim/match.js'
import { solid } from '../fighter/shared/materials.js'
import { caster } from '../fighter/shared/lamps.js'
import { harden, SHARDS } from '../fighter/shared/craft.js'
import { clamp, lerp, smooth } from '../math.js'

// how much of a body has burned up at step t of a move
export const ashAt = (f, t) => { const gone = f.state === 'attack' && f.def?.gone; return gone ? clamp(t < gone[1] ? (t - gone[0]) / FADE + 1 : 1 - (t - gone[1]) / BACK) : 0 }
// a move whose second half is another take: out of the statue, up for the second arrow
export function second(p, f, clips) { const d = f.state === 'attack' && f.def, at = d && (d.statue?.at ?? (d.shots[1] ? d.shots[0].at + 1 : 99)); if (d && f.f > at && clips?.[p.name + 'go']) { p.name += 'go'; p.key += 'go'; p.blend = d.statue ? 3.5 : 9 } return p }
const FADE = 9, BACK = 6, ARRIVE = 20, PIECES = .95, PARK = -40          // steps of a move in which a body burns away, in which it is whole again, and in which the camera has caught up with it; seconds until the pieces of a statue are gone; how far under the floor it waits until the card has drawn it once

// whether somebody leaves a double of stone. Then the program for it is needed (world.js)
export const leaves = (id) => Object.values(FIGHTERS[id]?.moves || {}).some((d) => d.statue)

// The body of somebody once more, in a pose that is copied once, all of stone. It shares every picture, every vertex and every program with the body, so the driver has nothing to build when it is raised. Only its shadow falls to pieces with it: that is a small program of its own
export class Statue {
  constructor(body, scene, quality) {
    const n = body.bones.length, own = (o) => o.map((m) => m.clone().multiplyScalar(0)); this.body = body; this.pose = new Float32Array(body.pose.length); this.tPose = new THREE.DataTexture(this.pose, n, 4, THREE.RGBAFormat, THREE.FloatType); this.tPose.needsUpdate = true
    this.u = { uPose: { value: this.tPose }, uSwell: { value: body.u.uSwell.value.slice() }, uWork: { value: body.u.uWork.value.slice() }, uWaveAt: { value: own(body.u.uWaveAt.value) }, uWet: { value: 0 }, uSweat: { value: 0 }, uMid: { value: new THREE.Vector3(0, 1.3, 0) }, uAsh: { value: new THREE.Vector2(0, 1) }, uStone: { value: new THREE.Vector2(0, 1.7) }, uBreak: { value: new THREE.Vector3(0, 0, 1) } }
    this.group = new THREE.Group(); this.group.name = 'statue of ' + body.who; this.shade = new THREE.Group(); this.meshes = []; this.on = false; this.drawn = 0; this.rich = false; this.age = 0; this.off = 0; this.x = 0; const joints = body.bones.map(() => new THREE.Bone()); this.skeleton = new THREE.Skeleton(joints, joints.map(() => new THREE.Matrix4())); this.skeleton.update = () => {}; this.skeleton.computeBoneTexture()
    body.meshes.forEach((m, i) => {
      const part = body.parts[i], base = m.material; if (part.grown || part.kind === 'teeth') return          // single hairs are no stone, and its mouth is shut
      const c = solid(new THREE.MeshPhysicalMaterial({ side: base.side, transparent: base.transparent, depthWrite: base.depthWrite })); c.name = base.name; c.defines = { ...(base.userData.soft?.defines || base.defines) }; delete c.defines.BURN; c.shadowSide = base.shadowSide; c.forceSinglePass = base.forceSinglePass
      c.onBeforeCompile = (s, r) => { base.onBeforeCompile(s, r); Object.assign(s.uniforms, this.u) }; c.customProgramCacheKey = () => base.customProgramCacheKey.call(c)
      const o = new THREE.SkinnedMesh(part.geometry, c), u = { ...base.userData.u, ...this.u }; o.name = 'statue ' + m.name; if (m.morphTargetInfluences) { o.morphTargetInfluences = m.morphTargetInfluences.slice(); o.morphTargetDictionary = m.morphTargetDictionary } o.bindMode = 'detached'; o.bind(this.skeleton, new THREE.Matrix4()); o.frustumCulled = false; o.receiveShadow = true; o.castShadow = false; o.userData.of = m
      if (m.castShadow) o.customDepthMaterial = caster(u, part.kind, true, SHARDS); if (quality === 'low') o.layers.set(3)
      o.onBeforeRender = () => { if (c.envMap !== base.envMap) { c.envMap = base.envMap; c.envMapIntensity = base.envMapIntensity; c.needsUpdate = true } }
      if (m.userData.casts) { const k = new THREE.Mesh(part.geometry, caster(u, part.kind, false, SHARDS)); k.material.side = THREE.DoubleSide; k.visible = false; k.frustumCulled = false; k.morphTargetInfluences = o.morphTargetInfluences; k.morphTargetDictionary = o.morphTargetDictionary; this.shade.add(k) }
      this.group.add(o); this.meshes.push(o)
    })
    this.meshes.at(-1).onAfterRender = () => { this.drawn++ }; this.group.position.y = PARK; this.copy(); scene.add(this.group); body.lamps.add(this)
  }
  // rich: stone is built. Then it has a shadow, and it is drawn under the floor once more
  dress(rich) { if (this.rich === rich || this.on) return; this.rich = rich; this.drawn = 0; this.throws(rich) }
  shadows() { return [...this.shade.children.map((c) => c.material), ...this.meshes.map((m) => m.customDepthMaterial).filter(Boolean)] }
  throws(on) { for (const c of this.shade.children) c.visible = on; for (const m of this.meshes) m.castShadow = on && m.userData.of.castShadow }
  // under the floor it wears stone, so that nothing is new when it stands there. It grows out of the body in the body's own programs
  wear() { const rock = this.rich && (!this.on || this.u.uStone.value.x >= .5); if (this.rock === rock) return; this.rock = rock; for (const m of this.meshes) harden(m.material, rock) }
  copy() {
    const { body } = this; this.pose.set(body.pose); this.tPose.needsUpdate = true; this.skeleton.boneMatrices.set(body.skeleton.boneMatrices); this.skeleton.boneTexture.needsUpdate = true
    for (const k of ['uSwell', 'uWork']) this.u[k].value.set?.(body.u[k].value); for (const o of this.meshes) { const from = o.userData.of.morphTargetInfluences; if (from) for (let i = 0; i < from.length; i++) o.morphTargetInfluences[i] = from[i] } this.points = [...body.marks()].map((p) => [p[0] - body.group.position.x, p[1], p[2]])
  }
  // it stands where the rules have it. The picture may have shown the body a little beside that place: the difference melts away
  raise(s) { this.copy(); const { group } = this.body; this.on = true; this.broken = -1; this.age = 0; this.x = s.x; this.off = clamp(group.position.x - s.x, -.3, .3); this.group.scale.x = group.scale.x; this.group.position.set(s.x + this.off, 0, group.position.z); this.u.uStone.value.x = 0; this.u.uBreak.value.set(0, 0, 1); this.u.uMid.value.set(s.x, 1.3, 0) }
  shatter(dir, p) { if (!this.on || this.broken >= 0) return; if (!this.rich) return this.hide(); this.broken = 0; this.u.uStone.value.x = 1; this.u.uBreak.value.set(1e-3, dir * this.group.scale.x, p) }
  update(dt, real) { this.step(dt, real); this.wear() }
  step(dt, real) {
    if (!this.on) { this.group.visible = this.drawn < 3; this.group.position.y = PARK; return }
    this.group.visible = true; this.age += dt; this.off *= Math.exp(-dt * 9); this.group.position.x = this.x + this.off; this.group.position.y = 0; if (this.broken < 0) { this.u.uStone.value.x = clamp(this.age / .20); return }
    this.broken += dt || real * .1; this.u.uBreak.value.x = Math.max(1e-3, this.broken); if (this.broken > PIECES) this.hide()
  }
  hide() { this.on = false; this.broken = -1; this.group.position.y = PARK; this.group.visible = this.drawn < 3 }
  // for the shadow box: nothing as long as it waits under the floor
  *marks() { if (this.on) for (const p of this.points) yield [p[0] + this.group.position.x, p[1], p[2]] }
  dispose() { this.body.lamps.remove(this); this.group.removeFromParent(); for (const m of this.meshes) { m.material.dispose(); m.customDepthMaterial?.dispose() } for (const c of this.shade.children) c.material.dispose(); this.tPose.dispose(); this.skeleton.dispose() }
}

export class Skills {
  // world: scene, fx, cast. Everything is found again when others step into the ring
  constructor({ scene, fx, cast, quality }) { Object.assign(this, { scene, fx, cast, quality }); this.of = [null, null]; this.one = [0, 1].map(() => ({ x: null, stone: 0, was: false, ash: 0, still: null })); this.statue = [null, null]; this.raised = [null, null]; this.eye = [{}, {}]; this.held = [] }
  listen(events) {
    const { craft } = this.fx, where = (i) => this.cast[i].bone, look = (e) => { try { return where(e.side) } catch { return null } }
    events.on('vanish', (e) => craft.vanish(look(e), e.dir, e.hot)); events.on('appear', (e) => craft.appear(e.x, e.dir, e.hot))
    events.on('statue', (e) => { this.raised[e.side] = e; craft.statue(e.x, e.face) }); events.on('chip', (e) => craft.chip(e.x, e.y, e.dir))
    events.on('crumble', (e) => { const s = this.statue[e.side], struck = /^(body|touched|shot|own)$/.test(e.why), dir = e.why === 'time' || e.why === 'end' ? 0 : -e.face; if (this.raised[e.side]) this.raised[e.side] = null; if (e.why !== 'old') s?.shatter(dir, struck ? 1.1 : .35); craft.crumble(e.x, dir, struck ? 1.1 : .35, struck) })
    // the crane: a chain is let down to a hand, a casting comes down, and breaks on what it meets
    events.on('drop', (e) => this.fx.forge.loose(e.side, e.x)); events.on('crash', (e) => this.fx.forge.crash(e))
    // the floor: he tears it toward himself, and somebody comes along
    events.on('haul', (e) => this.fx.deck.pull(e.side, e.x, e.face, e.reach, e.hot)); events.on('tow', (e) => this.fx.deck.tow(e.side, e.from, e.by))
    // the storm: a ball is wound up in another way than a bolt
    events.on('swing', (e) => this.fx.casts?.(e.side, FIGHTERS[e.kit]?.moves[e.id]?.shots[0]))
    events.on('grow', (e) => { const { [e.id]: m, bS } = FIGHTERS[e.kit].moves, s = m.shots[0]; this.fx.casts?.(e.side, s, bS.keep[0] / s.at) })
    // the coals: they lie, somebody burns their feet, they are out
    events.on('coals', (e) => this.fx.coals.lay(e.side, e)); events.on('scorch', (e) => { this.fx.coals.scorch(e); this.trod = e.x }); events.on('quench', (e) => this.fx.coals.quench(e.side, e.why, this.trod))
    events.on('petrify', (e) => craft.crust(where(e.side), 0, 0)); events.on('hit', (e) => { if (e.stone) craft.crust(where(e.side), .9, e.dir || 1) })
  }
  // the pose of a fighter. Stone does not move: it keeps the picture in which it was caught, and only falls
  pose(i, f, choose) {
    const o = this.one[i]; if (!f.stone || !o.still) { return second(o.still = choose(), f, this.cast[i].anim.clips) }
    o.still.y = lerp(f.prevY, f.y, 1); o.still.reactionStep = 0; return o.still
  }
  // where the camera thinks they are: somebody who is gone wanders over to where they will come out, and what is missing when they do melts away, so that it does not have to jump
  eyes(m, a, spots) {
    const now = m.tick + a
    for (let i = 0; i < 2; i++) {
      const f = m.f[i], o = this.one[i], e = this.eye[i], s = spots[i], g = f.def?.gone; Object.assign(e, s)
      if (away(f)) { e.x = lerp(o.left ?? s.x, comesOut(f, m.f[1 - i]), smooth(g[0], g[1], lerp(f.pf, f.f, a))); o.seen = e.x; o.lag = null; continue }
      if (o.seen != null) { o.lag = o.seen - s.x; o.since = now; o.seen = null } o.left = s.x
      if (o.lag) { const k = 1 - smooth(0, ARRIVE, now - o.since); if (k > 0) e.x += o.lag * k; else o.lag = null }
    }
    return this.eye
  }
  // over: poses of a scene or of the replay. dt: slowed seconds
  update(m, a, dt, real, over) {
    if (!over[0]) this.crane(m, a, dt)
    this.cast.forEach((h, i) => {
      if (this.of[i] !== h) { this.of[i] = h; this.statue[i]?.dispose(); this.statue[i] = h.body.craft && leaves(h.id) ? new Statue(h.body, this.scene, this.quality) : null; Object.assign(this.one[i], { x: null, stone: 0, was: false, still: null }) }
      const f = m.f[i], o = this.one[i], s = this.statue[i], { body } = h, tape = over[i]?.tape, scene = over[i] && !tape
      s?.dress(body.craft.ready); if (this.raised[i] && !over[i]) { s?.raise(this.raised[i]); this.raised[i] = null } s?.update(over[i] && !tape ? 0 : dt, real)
      // burning up and coming back. A picture right after the jump would smear the body over the whole way
      const gone = !over[i] && f.state === 'attack' && f.def?.gone, t = gone ? lerp(f.pf, f.f, a) : 0, ash = gone ? ashAt(f, t) : 0, jump = o.x !== null && Math.abs(f.x - o.x) > .5; o.x = f.x
      // only what a skill has hidden comes back here: a scene hides bodies too, a finisher the one it took apart
      const hidden = tape ? !!over[i].gone : !over[i] && (away(f) || (gone && jump)); if (hidden !== o.gone) body.group.visible = !hidden; if (body.shade) body.shade.visible = body.group.visible && (tape ? over[i].craft[0] : ash) < .5; o.gone = hidden
      if (gone && !hidden && ash > 0 && dt > 0) this.fx.craft.ashes(h.bone, dt, 1 - ash, t > gone[0], f.face)
      // stone grows over a body from step to step, and falls off it when it is free
      const to = !over[i] && f.stone ? 1 : 0; if (o.was && !f.stone && !over[i] && f.state !== 'hit' && f.state !== 'float') this.fx.craft.crust(h.bone, 0, 0); o.was = f.stone; o.stone = scene ? 0 : to ? Math.min(1, o.stone + (real || 0) * 7) : Math.max(0, o.stone - (real || 0) * 4.5)
      o.ash = tape ? over[i].craft[0] : ash; const k = tape ? over[i].craft[1] : o.stone; body.craft?.ash(o.ash, 1); body.craft?.stone(k)
    })
  }
  // who hauls has the chain in the hand from the moment the place is chosen until a few steps after the last one has been let go
  crane(m, a, dt) {
    const { forge } = this.fx; m.f.forEach((f, i) => { const d = f.state === 'attack' && f.def?.drops; if (d && f.f >= d[0].mark - 3 && f.f < d.at(-1).at + 5) this.fx.haul(i, this.cast[i].bone) })
    m.f.forEach((f, i) => { const h = f.state === 'attack' && f.def?.hits[0]; if (!h?.haul) return; const t = lerp(f.pf, f.f, a); if (f.f < h.from) this.fx.deck.warm(i, f.x, f.face, h.box[2], clamp((t - 3) / (h.from - 4)), f.def.hot); else this.fx.deck.hold(i, Math.max(0, t - h.from)) })
    m.f.forEach((f, i) => { const c = f.state === 'attack' && f.def?.coals; if (!c || dt <= 0 || f.f < f.def.hits[0].from - 2 || f.f > c.at + 1) return; const [p, q] = ['footR', 'footL'].map((n) => this.cast[i].bone(n)); this.fx.coals.strike(i, (p[0] - q[0]) * f.face > 0 ? p : q, f.face, f.def.hot, dt) })          // the foot that is further out is the one that scrapes
    for (const s of m.coals || []) if (s) this.fx.coals.hold(s.side, Math.max(0, s.t - 1 + a))
    let n = 0; for (const s of m.drops) { const q = this.held[n++] ||= {}; q.id = s.id; q.x = s.x; q.y = lerp(s.prevY, s.y, a); q.k = s.k < 0 ? -1 : Math.max(0, s.k - 1 + a); q.age = s.t - 1 + a; q.fall = s.fall; q.wide = s.wide; q.hot = s.hot } this.held.length = n; forge.fall(this.held, dt)
  }
  // what the replay keeps of a body besides its pose
  state(i, to) { const o = this.one[i]; to[0] = o.ash; to[1] = o.stone; return o.gone }
  clear() { this.raised.fill(null); for (const o of this.one) Object.assign(o, { x: null, stone: 0, was: false, ash: 0, still: null, gone: false, left: null, seen: null, lag: null }); for (const s of this.statue) s?.hide(); for (const h of this.cast) { h.body.group.visible = true; h.body.craft?.reset() } }
  dispose() { for (const s of this.statue) s?.dispose() }
}
