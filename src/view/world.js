// Puts the picture together: stage, both fighters, effects, camera, last step. It only reads the match, it never changes it.
import * as THREE from 'three'
import { createStage } from '../stage/index.js'
import { createFx } from '../fx/index.js'
import { Post } from './post.js'
import { Director } from './camera.js'
import { createFighterOf } from '../fighter/cast.js'
import { touch } from '../anim/contact.js'
import { Apart, LANE, gap, room } from '../anim/mocap/apart.js'
import { Aim } from '../anim/mocap/aim.js'
import { EDGE, BARS } from '../sim/match.js'
import { Feel } from './feel.js'
import { Moods } from './moods.js'
import { Ahead } from './ahead.js'
import { lerp, clamp, RAD } from '../math.js'

const BUSY = /^(hit|float|down|rise|wall|daze|cinema|held)$/, FREE = /^(cinema|held)$/, LIES = /^(down|rise)$/, GIVE = 2.7      // steps of its reaction a body is ahead at the end of a long hit stop

export async function createWorld({ canvas, quality = 'high', pair = ['sable', 'mako'] }) {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
  gl.toneMapping = THREE.NoToneMapping; gl.outputColorSpace = THREE.LinearSRGBColorSpace; gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap; gl.setPixelRatio(1)
  const scene = new THREE.Scene(), post = new Post(gl, { quality }), stage = await createStage({ renderer: gl, quality, reflection: post.reflection }), fx = createFx({ renderer: gl, quality }), director = new Director()
  scene.add(stage.group, fx.group); if (stage.env) scene.environment = stage.env
  const cast = await Promise.all(pair.map((who) => createFighterOf(who, { renderer: gl, quality }))), mocap = cast.every((h) => h.mocap), apart = new Apart(), moods = new Moods(cast), aim = mocap ? new Aim(cast) : null
  for (const h of cast) { scene.add(h.body.group); post.motion?.add(h.body.group); if (mocap) h.anim.lane = LANE[h.who] || 0 }
  let time = 0, last = 1 / 60, feel = null, landed = null
  const eye = (h) => { if (!h.seen) return null; if (h.mocap) { const p = h.anim.P[h.anim.eyes[0]]; return [p[0] * h.face, p[1] + .08, p[2]] } const p = h.anim.rig.at('head', [.06, .06, 0]); return [p[0] * h.face, p[1], p[2]] }

  // both stand where the rules have them, but never inside each other
  function stand(m, spots, df, real, scene) {
    const [p, q] = m.f, on = (f) => f.state === 'attack'
    if (scene) { apart.clear(); cast.forEach((h) => h.body.put(h.place)); return }
    apart.land = m.f.map((f) => (f.y > 0 && f.vy < 0 ? Math.max(1, f.y / -f.vy * 60) : Infinity))
    const [a, b] = m.f.map((f) => LIES.test(f.state))          // who lies on the floor stays there, the other one steps aside
    if (FREE.test(p.state) || FREE.test(q.state) || (a && b)) apart.fade(df); else apart.solve([spots[0].x, spots[1].x], cast.map((h) => h.face), cast.map((h) => h.balls), a ? [0, 1] : b ? [1, 0] : on(p) === on(q) ? [.5, .5] : on(p) ? [.35, .65] : [.65, .35], df, EDGE + .1)
    if (df > 0) aim.update(m, apart, df); cast.forEach((h, i) => { spots[i].x += apart.off[i] + apart.reach[i] })
    // while both stand still after a blow, the body gives way and the limb stays on it and drives it. left: metres it may still follow, a freeze is a freeze
    if (landed) {
      const { by, side } = landed, h = cast[by], o = cast[side], limbs = h.anim.clips[h.clip]?.strikes || [], dir = Math.sign(spots[side].x - spots[by].x) || 1; if (m.stop <= 0) landed = null
      if (limbs.length && !m.f[by].def?.quakeAt) { h.balls.put(spots[by].x, h.face); o.balls.put(spots[side].x, o.face); const g = gap(h.balls, o.balls, dir, limbs); if (landed && g.gap > .004 && g.gap < .5) { const go = Math.min(g.gap * (1 - Math.exp(-real * 24)), Math.max(0, room(h.balls, o.balls, dir, limbs)), landed.left) * dir; landed.left -= Math.abs(go); apart.reach[by] += go; spots[by].x += go } }
    }
    // in the freeze after a blow every picture is looked at. What is still inside the other body comes out at once, and the one who was hit gives way
    if (m.stop > 0) { cast.forEach((h, i) => h.balls.put(spots[i].x, h.face)); apart.out([spots[0].x, spots[1].x], cast.map((h) => h.balls), on(p) === on(q) ? [.5, .5] : on(p) ? [0, 1] : [1, 0], EDGE + .1).forEach((v, i) => { spots[i].x += v }) }
    cast.forEach((h, i) => h.body.put(spots[i].x))
  }

  const world = {
    aim,
    gl, scene, stage, fx, post, director, cast, apart, mocap, ahead: new Ahead(gl),
    // k: share of the canvas that is really drawn. The canvas itself is only touched when it changes, because that is what stops the picture
    size(w, h, ratio = 1, k = 1) { const c = gl.domElement, W = Math.floor(w * ratio), H = Math.floor(h * ratio); if (gl.getPixelRatio() !== ratio) gl.setPixelRatio(ratio); if (c.width !== W || c.height !== H) gl.setSize(w, h, false); gl.drawn = Math.max(2, Math.round(H * k)); post.size(Math.max(2, Math.round(W * k)), gl.drawn, W, H);          // drawn: dots of height the sparks and lines measure their thickness by
      director.cam.aspect = w / h; director.brow = w > h ? Math.min(.11, Math.max(.06, 43 / h)) : .06 },
    where(side, bone) { return cast[side].body.where(bone) },
    reset(m) { cast.forEach((h, i) => { h.anim.cut(); h.body.reset(); h.seen = false; h.face = m.f[i].face; h.clock = i * 31; h.cycle = 0; h.stateKey = '' }); moods.clear(); apart.clear(); aim?.clear(); fx.clear(); stage.reset(); director.reset(m.f[0], m.f[1]); feel?.clear(); landed = null; post.motion?.cut() },
    listen(events) { for (const name of ['hit', 'block']) events.on(name, (e) => { if (!mocap || e.move === 'shot' || e.scene || e.by === undefined) return; landed = { by: e.by, side: e.side, left: .12 }; const p = aim.at[e.by]; if (p) { e.x = p[0]; e.y = p[1]; e.z = p[2] + .05 } }); feel = world.feel = new Feel(world); feel.listen(events); moods.listen(events) },          // the spark sits where the limb touches, so this comes before everybody who looks at the place
    // m: the match, a: how far between two steps (0..1), df: steps since the last picture, dt: slowed seconds, real: true seconds
    // over: what a scene puts in place of the fight, [{ name, t, key, x, y, ... }, ...]. over.fix(cast, spots) may move the solved bodies so that they touch, over.by is the side that strikes in it (a replay names none: in slow motion the smear of a kick would hang there like paint)
    update(m, a, df, dt, real, over = []) {
      time += real; last = real; const still = m.stop > 0 ? 1 : a, eyes = cast.map(eye)
      const spots = cast.map((h, i) => {
        // the last blow once more: kept poses instead of clips. What the body did before waits and goes on
        const o = over[i]; if (o?.tape) { h.before ??= h.face; h.face = o.face; h.place = o.x; h.anim.show(o.tape); return { x: o.x, y: 0, vx: 0, vy: 0, face: o.face } } if (h.before) { h.face = h.before; h.before = null }
        const f = m.f[i], way = over[i]?.face ?? f.face, mode = over[i]?.key || 'fight', was = h.seen && mode !== h.mode && mocap ? h.body.group.position.x + h.face * h.anim.hip[0] : null; if (way !== h.face) { if (h.face) h.anim.flip(); h.face = way } h.mode = mode
        let x = lerp(f.prevX, f.x, still); const y = lerp(f.prevY, f.y, still); if (m.stop > 0 && (f.state === 'hit' || f.state === 'float')) x += (m.stop % 2 ? 1 : -1) * .012 * Math.min(1, m.stop / 6)
        // a blow stops the rules and the one who strikes. The one who takes it gives way at once, or he would stand there unhurt for a fifth of a second
        let step = df; if (mocap && m.stop > 0 && !over[i] && (f.state === 'hit' || f.state === 'float')) { step = real * 36; h.give = GIVE + ((h.give || 0) - GIVE) * Math.exp(-real * 24) }
        const p = { x, y, ...(over[i] || h.choose(h, f, still, df, m.f[1 - i])) }, me = eyes[i], you = eyes[1 - i]; if (mocap && !over[i]) p.y = apart.high(i, p.y); const look = !over[i] && !BUSY.test(f.state) && me && you ? clamp(Math.atan2(you[1] - me[1], Math.max(.55, Math.abs(you[0] - me[0]))) / RAD, -34, 40) : 0
        if (was !== null) h.anim.hip[0] = (was - p.x) * way               // a scene counts from another place: the body stays where it is
        h.clip = p.name; h.place = p.x; h.anim.play({ look, ...p, df: step, dt, x: p.x * h.face }); h.seen = true; if (you) h.body.watch?.(you)
        return { x: p.x, y: p.y, vx: f.vx, vy: f.vy, face: f.face }
      })
      over.fix?.(cast, spots)
      if (mocap) stand(m, spots, df, real, !!(over[0] && over[1])); else cast.forEach((h, i) => { if (m.f[i].state === 'attack' && !over[i]) touch(h, cast[1 - i], h.anim.clips[h.clip].strikes) })
      moods.update(m, over, real); cast.forEach((h, i) => { h.body.setPose(h.anim.rig, h.face, dt); h.body.update(dt, real); h.body.charge?.(m.f[i].meter / BARS, real); fx.follow?.(i, h.bone, dt, over[i] ? over.by === i : m.f[i].state === 'attack') })
      if (!over[0]) world.again?.record(df, m.stop > 0 ? real : 0)
      const view = director.update(real, spots[0], spots[1]); post.behind.x = Math.hypot(director.cam.position.x - (spots[0].x + spots[1].x) / 2, director.cam.position.y - 1, director.cam.position.z); stage.update(dt, real, { camera: director.cam, fighters: spots, flashes: fx.flashes }); fx.update(dt, director.cam, real); for (const h of cast) h.body.light?.({ field: stage.field, flashes: fx.flashes }); post.u.uTime.value = time; feel?.update(real, director.cam); return view
    },
    render(target = null) { post.render(scene, director.cam, { ground: stage.ground, warp: fx.warp, real: last, target }) },
    dispose() { for (const h of cast) h.body.dispose(); fx.dispose(); stage.dispose(); post.dispose(); gl.dispose() },
  }
  return world
}
