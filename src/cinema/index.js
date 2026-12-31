// The director of the cut scenes: supers, throws, entrances, win poses, finishers. It plays both bodies, lets them touch, cuts from shot to shot,
// bends time, and gives the picture back. It reads the match and never changes it.
import { arenaOnly, needsMachine } from '../stage/choice.js'
import { createAgain } from './again.js'
import { releasePieces } from './pieces.js'
import { Pieces as RecordedPieces } from './recorded_pieces.js'
import * as THREE from 'three'
import { Track } from './track.js'
import { TakeTrack } from './takes.js'
import * as RECORDED from './recorded.js'
import { Touch } from './touch.js'
import { choose } from '../view/driver.js'
import { CINEMA, CINEMA_RECORDED } from '../sim/moves.js'
import { EDGE } from '../sim/match.js'
import { clamp, lerp, smooth } from '../math.js'
import { wide, upright } from './shots.js'
import { lastlight, flashSable } from './lastlight.js'
import { steelmill, flashMako } from './steelmill.js'
import { flashMage } from './dawn.js'
import { throwSable, throwMako } from './throws.js'
import { cuts } from './cuts.js'
import { breaker } from './breaker.js'
import { furnace } from './furnace.js'
import { gears } from './gears.js'
import { enter_sable, enter_mako, win_sable, win_mako } from './entrances.js'

const SCENES = { lastlight, steelmill, throwSable, throwMako, cuts, breaker, furnace, gears, enter_sable, enter_mako, win_sable, win_mako }, FLASH = { sable: flashSable, mako: flashMako }
export const scenes = () => Object.keys(SCENES)

// a value from a list of [frame, value] keys, straight between them. 'cut' as third entry jumps
const read = (keys, t, mix = lerp) => { let i = 0; while (i < keys.length - 1 && keys[i + 1][0] <= t) i++; const a = keys[i], b = keys[i + 1]; return !b || b[2] === 'cut' || t <= a[0] ? a[1] : mix(a[1], b[1], (t - a[0]) / (b[0] - a[0])) }
const GRADE = { exp: 'uExp', sat: 'uSat', con: 'uCon', vig: 'uVig', glow: 'uGlow', zoom: 'uZoom', fringe: 'uFringe', flash: 'uFlash', fade: 'uFade', lines: 'uLines' }

// the effects of a scene that nobody sees, because it is skipped or drawn before the first fight: whatever it asks for does nothing. Only the rain listens, its mood stays
export const quietFx = (fx) => new Proxy({}, { get: (_, name) => (name === 'rain' ? (...a) => fx.rain?.(...a) : () => {}) })

// list, flashes: the scenes this director knows, by name
export function createCinema({ world, events, list = world.mocap ? RECORDED.SCENES : SCENES, flashes = world.mocap ? RECORDED.FLASH : FLASH, table = world.mocap ? CINEMA_RECORDED : CINEMA }) {
  const { cast, director } = world, u = world.post?.u, black = new THREE.MeshBasicMaterial({ name: 'ink', color: 0x000000, side: THREE.DoubleSide }), paper = new THREE.Color(1, 1, 1)
  let lie = null, run = null, flash = null, tail = 0, rest = null, serial = 0, last = null, inkLeft = 0, before = null, dark = 0, armed = 0, match = null, sharp = null
  const mood = (name, k) => world.stage.mood?.(name, k), kits = {}, post = world.post, cutBlur = () => post?.motion?.cut?.()

  // ---- the look of the picture. What the last step had before is kept and comes back
  const keep = () => { if (u && !rest) { rest = {}; for (const n of Object.values(GRADE)) if (u[n]) rest[n] = u[n].value } }
  const grade = (g, k) => { if (!u || !rest) return; for (const [c, n] of Object.entries(GRADE)) if (n in rest) u[n].value = g[c] === undefined ? rest[n] : lerp(rest[n], g[c], k) }
  const blend = (a, b, w) => { const o = {}; for (const c of new Set([...Object.keys(a), ...Object.keys(b)])) { const r = rest?.[GRADE[c]] ?? 0; o[c] = lerp(a[c] ?? r, b[c] ?? r, w) } return o }
  // one pure black and white picture: bodies as cut-outs, the hall gone
  function ink(on) {
    if (on === !!before || !world.scene) return; const sc = world.scene
    if (on) { before = { bg: sc.background, over: sc.overrideMaterial, stage: world.stage.group?.visible, fx: world.fx.group?.visible }; sc.background = paper; if (world.fx.group) world.fx.group.visible = false; sc.overrideMaterial = black; if (world.stage.group) world.stage.group.visible = false; if (u?.uInk) u.uInk.value = 1 }
    else { sc.background = before.bg; sc.overrideMaterial = before.over; if (world.stage.group) world.stage.group.visible = before.stage; if (world.fx.group) world.fx.group.visible = before.fx; if (u?.uInk) u.uInk.value = 0; before = null }
  }

  // the lens: near things have a shallow focus. view: what a shot asks for, in the world; none: the scene is over
  function lens(real, view) {
    if (!post?.lens) return; const k = view?.hard ? 1 : 1 - Math.exp(-real * 9)
    // the fight keeps the lens it had: after a scene the values glide back and are then left alone
    if (!view) { if (!sharp) return; post.lens.focus = lerp(post.lens.focus, sharp.focus, k); post.lens.open = lerp(post.lens.open, sharp.open, k); if (Math.abs(post.lens.open - sharp.open) < .02) { Object.assign(post.lens, sharp); sharp = null } return }
    sharp ||= { focus: post.lens.focus, open: post.lens.open }; const { eye, at } = view, p = view.focus?.at || at, d = Math.hypot(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]), open = view.open ?? clamp(15 / (d * d + .25), 1.6, 13); post.lens.focus = lerp(post.lens.focus, d, k); post.lens.open = lerp(post.lens.open, open, k)
  }
  // the picture itself is cut in two along a line through a place: slide and gap in picture heights, light of the edge
  function cut(k, at, angle = .1) { if (!u?.uCut) return; u.uCut.value.set(angle, k ? k.slide || 0 : 0, k ? k.gap || 0 : 0, k ? k.light || 0 : 0); if (at && u.uAt) u.uAt.value.set(...director.toScreen(...at)) }

  // ---- start and end
  // Flow keeps the same finisher buttons and tape. Returning false leaves
  // the fall to the arena camera, without building a machine on the lane.
  function available(id, m) {
    if (world.hasMage || !Object.hasOwn(list, id) || typeof list[id] !== 'function') return false
    if (!arenaOnly(world.stage?.place)) return true
    if (needsMachine(id) || list[id] === win_mako) return false  // his free-cast victory drops the hammer too
    // The recorded win poses hide the loser after a finisher. A fighter
    // who fell in the arena should still be there in the victory shot.
    return !(world.mocap && id.startsWith('win_') && needsMachine(m?.finisher))
  }
  const has = (id) => available(id, match)
  const choices = () => Object.keys(list).filter(has)

  function begin(id, side, m, { own = false, face, x } = {}) {
    if (!available(id, m)) return null          // a name nobody knows leaves the running scene alone
    const make = list[id]
    cancel(true)
    const f = m.f[side], o = m.f[1 - side], F = face ?? (Math.sign(o.x - f.x) || f.face), X = x ?? f.x, A = new Touch(cast[side], world.mocap ? 0 : X, F, 1), B = new Touch(cast[1 - side], world.mocap ? 0 : X, F, world.mocap ? 1 : -1)
    const s = { id, side, m, own, face: F, x: X, t: 0, real: 0, r: 0, gap: Math.abs(o.x - X), A, B, who: f.who, foe: o.who, world, gore: world.blood === false ? 0 : cinema.gore, off: 0, shot: -1, hold: 0, held: 0, cued: 0, blow: 0, key: `scene${++serial}`, kit: kits[id] ||= {}, inkFor: (sec) => { inkLeft = sec }, cut }
    const w = (p) => [s.x + s.face * p[0], p[1], p[2]], way = (d) => [s.face * d[0], d[1], d[2]]
    Object.assign(s, { w, way,
      p: (q, bone, off) => (q === 'a' ? A : B).at(bone, off), body: (q) => (q === 'a' ? A : B).h.body,
      cue: (name, x = .6, more) => events.send('cue', { name, x: s.x + s.face * x, ...more }), mood,
      sweat: (p, d, power = 1) => world.fx.sweat?.({ at: w(p), dir: way(d), power }), blood: (p, d, power = 1) => world.fx.blood?.({ at: w(p), dir: way(d), power }), sparks: (p, d, amount = 1, sec = .3) => world.fx.sparks?.(w(p), way(d), amount, sec),
      hit: (p, kind = 'solid', power = .6, dir = 1) => world.fx.hit({ x: w(p)[0], y: p[1], z: p[2], dir: s.face * dir, kind, power, who: s.foe, scene: id }), dust: (p, power = .6, dir = 0) => world.fx.dust({ x: w(p)[0], z: p[2] || 0, dir: s.face * dir, power, kind: 'land' }), slam: (p, power = 1) => { const at = { x: w(p)[0], y: 0, z: p[2] || 0, power }; world.fx.slam(at); world.stage.slam?.(at); director.quake(power) },          // z too: at the furnace or the wheels the dust falls and the water jumps there, not in the ring
      kick: (power, dir = 1) => director.blow(s.face * dir, power), feel: (q, name, k = 1) => s.body(q).face?.(name, k), xray: (q, k, bone) => s.body(q).xray?.(k, bone),
    })
    // A finisher can now target either player, including a second copy of the
    // same fighter. Its cut meshes belong to one particular skeleton.
    clearPieces(s.kit, B.h)
    const d = make(s); s.d = d; s.len = own ? d.len ?? table[id].len : table[id].len; const [ta, tb] = [[d.a, 1, A, side], [d.b, -1, B, 1 - side]].map(([k, sign, body, i]) => (k && world.mocap ? new TakeTrack(body.h.anim, k, d.level, d.planted) : k ? new Track(body.h.anim.poses, Array.isArray(k) ? k : k.keys, { m: sign, ...(Array.isArray(k) ? {} : k) }) : null))
    if (ta) (world.mocap ? cast[side].anim.tracks : cast[side].anim.clips).scene = ta; if (tb) (world.mocap ? cast[1 - side].anim.tracks : cast[1 - side].anim.clips).scene = tb; s.tracks = side ? [tb, ta] : [ta, tb]
    if (!own && d.level && (Math.abs(d.level.own - table[id].end.own) > .06 || Math.abs(d.level.gap - table[id].end.gap) > .06)) console.warn(id, 'ends at', d.level.own.toFixed(2), d.level.gap.toFixed(2))
    if (!own) { const e = table[id].end, need = s.x + s.face * (Math.abs(e.gap) > Math.abs(e.own || 0) ? e.gap : e.own); s.push = Math.max(0, Math.abs(need) - EDGE) * Math.sign(need); s.moveAt = d.move ?? d.shots[1]?.[0] ?? 0; s.from = s.x }        // the rules end a scene inside the walls: the whole scene moves over at its first cut, or glides while nobody stands
    // a scene of its own starts from any distance; at its first cut both stand where the scene wants them, with room for everything it needs. Recorded scenes know both places from the start
    if (own && !world.mocap) { if (d.near !== undefined) s.off = s.gap - d.near; s.moveAt = d.shots[1]?.[0] ?? 0; s.room = d.room; s.go = d.moveAt ?? 1e9 }
    keep(); run = s; flash = null; armed = 0; tail = 0; cinema.active = id; cinema.own = own; s.film = () => director.film((real) => look(s, real), d.enter ?? .16); s.open = !own && d.opens && world.mocap && m.stop > 0 ? opener(s, m, d.opens) : null; if (!s.open) s.film(); if (d.mood) mood(d.mood, d.deep ?? (world.mocap ? .5 : 1)); A.h.body.act?.stay?.('focus'); B.h.body.act?.stay?.('pain', .7); d.start?.(s); return s
  }
  function finish(s, blendOut) {
    if (run !== s) return; s.d.stop?.(s); run = null; const i = 1 - s.side; if (!s.own && table[s.id].end.lie && s.t >= s.len - 3) lie = { i, over: { name: 'scene', t: s.len, key: s.key, blend: 0, y: 0, face: s.face }, x: s.x, at: null }; ink(false); inkLeft = 0; tail = 2; dark = 1; last = s.d.grade ? read(s.d.grade, s.t, blend) : {}; cinema.active = null; cinema.own = false; cinema.pace = 1; cinema.over = []; director.stop(blendOut ?? s.d.leave ?? .5); if (s.d.mood) mood('fight', 1); s.done?.()
    for (const h of cast) { h.body.xray?.(0); h.body.face?.('neutral', 1); h.was = 'cinema' }          // was: what choose.js takes for the state before
  }
  function cancel(quiet) { if (run) finish(run, 0); if (flash) { flash = null; director.stop(0) } ink(false); if (!quiet) { dark = 0; tail = 0; if (rest) { grade({}, 0); rest = null } mood('fight', 1) } }

  /* The blow that opens a super. The rules stand still for a moment while the scene waits at its first step, and in that moment one sees it land: still in the picture of the fight, the limb lies on
     the head of the rival and he gives way. Then comes the cut. clip, step: the attack and where in it the reach is longest, limb: what lands, from: the side of the head it comes from, far: metres from the
     middle of the head to that joint, lift: how much higher or lower than performed a body in the air may fly, yields: how far he gives way (a head that goes down leaves a fist behind) */
  function opener(s, m, { clip, step, limb, from, far, lift = 0, yields = 2.7 }) {
    const i = s.side, j = 1 - i, a = cast[i], b = cast[j], same = a.clip === clip, c = a.anim.clips[clip], hurt = ['hitHigh2:0', 'hitHigh2', 'hitHigh:0', 'hitHigh'].find((n) => b.anim.clips[n]), [rest, full] = b.anim.clips[hurt].hit
    const start = same ? a.anim.pic : c.map(10), pic = clamp(start, c.map(step), c.map(step) + 1.5), key = same ? a.anim.key : s.key + 'a', at = (h, x, bone) => { const p = h.anim.rig.at(bone); return [x + h.face * p[0], p[1], p[2]] }, last = a.body.where('root'); let t = 0, give = 0, off = null, back = 0
    // where the sparks fly: at his head as it was drawn last, on the side the blow comes from
    const spot = () => { const h = b.body.where('head', [0, .09, 0]); return [h[0] + s.face * from[0] * far * .8, h[1], h[2] + from[1] * far * .8] }
    const over = (real) => {
      const df = real * 60; t += df; give += (yields - give) * (1 - Math.exp(-real * 24)); const k = Math.min(1, t), o = []
      o[i] = { name: clip, t: 11, pic: start + (pic - start) * k, key, blend: 3, reactionStep: t < 3 ? df : 0, x: m.f[i].x, y: 0, how: c.how || 'floor', slide: true, face: a.face }
      o[j] = { name: hurt, t: 0, pic: rest + (full - rest) * smooth(-1.5, 4, give), key: s.key + 'b', blend: 4, contact: true, reactionStep: df, x: m.f[j].x, y: 0, slide: true, face: b.face }; o.by = i
      o.fix = (_, spots) => {
        const l = at(a, spots[i].x, limb), top = at(b, spots[j].x, 'head'), low = at(b, spots[j].x, 'chest'), y = clamp(l[1], low[1] + .06, top[1] + .10), u = (y - low[1]) / Math.max(.05, top[1] - low[1]), mid = [0, 2].map((n) => low[n] + (top[n] - low[n]) * u)
        // he comes from where he was drawn last and closes in on the head, which moves. He never steps back for it
        const d = [clamp(mid[0] + s.face * from[0] * far - l[0], -.45, .85) * a.face, clamp(top[1] + .08 - l[1], -lift, lift), clamp(mid[1] + from[1] * far - l[2], -.35, .35)], r = at(a, spots[i].x, 'root'); if (!off) { off = [(last[0] - r[0]) * a.face, 0, last[2] - r[2]]; back = off[0] } d[0] = Math.max(d[0], back)
        off = off.map((v, n) => v + (d[n] - v) * (1 - Math.exp(-df * .9))); for (const p of a.anim.P) for (let n = 0; n < 3; n++) p[n] += off[n]
      }; return o
    }
    return { over, spot }
  }

  // ---- the camera of the scene, asked for by the director once both bodies stand
  function look(s, real) {
    const shots = s.d.shots; let i = 0; while (i < shots.length - 1 && shots[i + 1][0] <= s.t) i++
    const hard = i !== s.shot; if (hard) { if (s.shot >= 0 || !(s.d.enter ?? .16)) cutBlur(); s.shot = i; s.r = 0; s.mem = {} } else s.r += real
    const a = shots[i][0], b = shots[i + 1]?.[0] ?? s.len, c = shots[i][1]({ t: s.t, u: clamp((s.t - a) / Math.max(1, b - a), 0, 1), r: s.r, s, mem: s.mem, real }), e = s.w(c.eye)
    // no room beside them: the lens goes round them toward the front and keeps its distance
    if (!s.d.wide && Math.abs(e[0]) > EDGE + .3) { const p = s.w(c.at), x = Math.sign(e[0]) * (EDGE + .3), far = Math.hypot(e[0] - p[0], e[2] - p[2]); e[0] = x; e[2] = p[2] + (e[2] < p[2] ? -1 : 1) * Math.sqrt(Math.max(.4, far * far - (x - p[0]) ** 2)) } e[1] = Math.max(.09, e[1]); const view = { eye: e, at: s.w(c.at), fov: c.fov ?? 32, roll: (c.roll || 0) * s.face, focus: c.focus && { at: s.w(c.focus) }, open: c.open, hard }; // in entrances, win poses and finishers only the shots marked 'both' make room for two on an upright screen: a near picture stays near
    s.tall = wide(s) < 1 && (!s.d.stay || shots[i][2] === 'both') ? upright(view, cast.flatMap((h) => ['head', 'chest', 'root', 'shinL', 'shinR'].map((b) => h.body.where(b))), director.cam.aspect, { room: s.d.wide ? 9 : EDGE + .3, was: hard ? null : s.tall, real }) : null; lens(real, view); film(s, view, c.lamp ?? s.d.lamp ?? 1); return view
  }

  // the light of a film: a lamp beside and above the camera, always as strong on what the shot looks at
  function film(s, { eye, at }, k) {
    if (!world.mocap || !(k > 0) || !world.fx.lamp) return; const x = eye[0] - at[0], z = eye[2] - at[2], l = Math.hypot(x, eye[1] - at[1], z), a = -.85 * s.face, c = Math.cos(a), q = Math.sin(a)
    world.fx.lamp([at[0] + (x * c - z * q) * .85, at[1] + .35 * l + .2, at[2] + (x * q + z * c) * .85], [1, .94, .86], k * .75 * l * l, l * 2.6)
  }

  const again = world.again = createAgain({ world, events, lens, grade, keep, cutBlur, edge: EDGE })
  const d0 = (s) => s.d.stay && s.over
  function overs(s) {
    const o = [0, 1].map((i) => (s.tracks[i] ? { name: 'scene', t: s.t, key: s.key, blend: s.d.melt ?? 7, x: s.x, y: 0, slide: true, ...(world.mocap ? { face: s.face } : {}) } : undefined)); o.by = s.side          // by: who carries it out
    o.fix = (_, spots) => { for (const b of [s.A, s.B]) { b.o = world.mocap ? 0 : s.face * s.x; b.rig.open?.() } if (s.off) s.B.shift([s.off, 0, 0]); s.d.fix?.(s, s.t); for (const b of [s.A, s.B]) b.rig.close?.(); for (const [b, i] of [[s.A, s.side], [s.B, 1 - s.side]]) if (s.tracks[i]) { const p = b.at('root'); spots[i].x = s.w(p)[0]; spots[i].y = Math.max(0, p[1] - b.rig.stand) } }
    return o
  }

  // the clock of the scene has moved on: places, cues, and what the scene does in every picture
  function move(s, dt, real) {
    s.dt = dt; if (s.push && s.d.glide) s.x = s.from - s.push * smooth(...s.d.glide, s.t); else if (s.push && s.t >= s.moveAt) { s.x -= s.push; s.push = 0 }
    if (s.own && s.t >= s.moveAt && s.room !== null) { s.x += s.face * s.off; s.off = 0; if (s.room) { const [a, b] = s.room.map((n) => s.x + s.face * n), lo = Math.min(a, b), hi = Math.max(a, b); s.x += lo < -EDGE ? -EDGE - lo : hi > EDGE ? EDGE - hi : 0 } s.room = null }
    if (s.own && s.t >= s.go) { s.go = 1e9; s.x = s.d.stand(s) }                  // to one of the machines of the hall, at a hard cut
    const d = s.d; while (s.cued < (d.cues?.length || 0) && d.cues[s.cued][0] <= s.t) d.cues[s.cued++][1](s)
    d.each?.(s, s.t, real)
  }
  // what the bodies do right after a scene: they melt out of it, and who was left on the floor goes on lying the way the scene laid them down
  function ended(dt, m, a) {
    if (tail > 0 && !run) { tail--; cinema.over = cast.map((h, i) => (m && tail ? { ...(h.choose || choose)(h, m.f[i], m.stop > 0 ? 1 : a, dt * 60, m.f[1 - i]), blend: 8 } : undefined)) } else if (!run && !flash) cinema.over = []
    if (lie) { const f = m?.f[lie.i]; if (f?.state !== 'down' || run) lie = null; else { lie.at ??= f.x; cinema.over = cinema.over.slice(); cinema.over[lie.i] = { ...lie.over, t: lie.over.t + Math.max(0, f.pf + (f.f - f.pf) * a - 1), x: lie.x + f.x - lie.at } } }          // a take with keys behind the end of the scene comes to rest on the floor
  }

  // skipped: the scene runs to its last picture within one step, both bodies with it, so that everything that should have happened has happened. Nothing of it is heard, no sparks fly
  function leap(s, m) { const loud = hush(s); s.leap = false; while (s.t < s.len) jump(s, m, Math.min(s.len, s.t + 2)); Object.assign(s, loud, { world }) }
  function hush(s) {
    const loud = {}; for (const n of ['cue', 'sweat', 'blood', 'sparks', 'hit', 'dust', 'slam', 'kick', 'inkFor']) { loud[n] = s[n]; s[n] = () => {} }
    s.hold = 0; s.held = 1e9; s.world = Object.create(world, { fx: { value: quietFx(world.fx) } }); return loud
  }
  function jump(s, m, t) { const df = t - s.t; s.t = t; move(s, df / 60, df / 60); const o = overs(s); cast.forEach((h, i) => { if (o[i]) h.anim.play({ df, dt: df / 60, ...o[i], x: s.x * (m?.f[i].face || h.face || 1) }) }); o.fix(cast, [{}, {}]) }

  function clearPieces(kit, keep) {
    for (const [key, part] of Object.entries(kit)) {
      if (part instanceof RecordedPieces && part.h !== keep) { part.dispose(); delete kit[key] }
    }
  }
  world.releaseCast = () => {
    cancel()
    again.clear()
    lie = null
    cinema.over = []
    if (!world.mocap) cast.forEach(releasePieces)
    for (const kit of Object.values(kits)) clearPieces(kit)
  }

  const cinema = {
    active: null, own: false, pace: 1, over: [], gore: 1, scenes: () => arenaOnly(world.stage?.place) ? choices() : scenes(), has, now: () => run,
    // finishers, entrances and win poses. The promise is kept when the scene is over or skipped; the last picture then stays until stop()
    play(id, side = 0, m) { return new Promise((done) => { const s = begin(id, side, m, { own: true }); if (s) s.done = done; else done() }) },
    // every scene once, a few of its pictures, drawn small and unseen, with everything its cues bring in: pieces, castings, machines. draw(share) draws one of them
    // only: these and no others, when an arena comes in which they can be played for the first time
    async warm(m, draw, only = null) {
      match = m; const all = choices().filter((id) => !/^(enter|win)_/.test(id) && (!only || only.includes(id))), AT = [.06, .16, .3, .37, .5, .62, .72, .9]; let n = 0
      for (const id of all) {
        const s = begin(id, cast[0].who === (RECORDED.OWNER[id] || 'sable') ? 0 : 1, m, { own: true }); if (!s) continue; hush(s); const stops = (s.d.cues || []).map((c) => c[0])
        for (const k of AT) { const t = k * s.len; while (stops.length && stops[0] <= t) jump(s, m, Math.max(s.t, stops.shift())); jump(s, m, t); if (s.d.grade) grade(read(s.d.grade, s.t, blend), 1); this.over = overs(s); await draw((n += 1) / all.length / AT.length) } finish(s, 0)
      }
      ink(true); await draw(1); ink(false); cancel(); world.reset?.(m); this.over = []; tail = 0; lie = null
    },
    // another arena comes: whatever still glides back is at home at once, so what its lens and its colours were is not taken for those of the next one
    settle() { cancel(); if (sharp) { Object.assign(post.lens, sharp); sharp = null } },
    skip() { if (again.on) return again.stop(); const s = run; if (!s) return; if (!s.own) s.rush = true; else if (!s.over) s.leap = true },
    stop(blendOut) { if (run) finish(run, blendOut) },
    // dt: slowed seconds, real: true seconds, m: the match, a: how far between two of its steps
    update(dt, real, m = match, a = 1) {
      match = m; if (!run && !flash && m && again.ready(m, dt, real)) again.start()
      if (again.on) { again.update(dt); if (again.on) { this.own = true; this.pace = again.pace; this.over = again.over; return } } if (again.fresh) { again.fresh = false; this.own = false; this.pace = 1; this.over = []; dark = 1; last = { sat: .92, con: 1.12, vig: .42 }; director.fight(m.f[0], m.f[1], 1, true) }
      ended(dt, m, a)
      if (dark > 0 && !run && !flash) { dark = Math.max(0, dark - real / .4); if (rest) { grade(last || {}, smooth(0, 1, dark)); if (!dark) rest = null } }
      if (inkLeft > 0) { inkLeft -= real; ink(true) } else ink(false)
      if (armed > 0 && !run) { armed -= dt; if (armed <= 0) { mood('fight', 1); dark = 1 } }
      if (flash) this.flashing(real, m)
      const s = run; if (!s) { this.pace = 1; const a = director.arc; if (!flash) lens(real, a ? { eye: director.now.eye, at: director.now.at, open: 5.5 * a.w } : null); return }
      s.real += real; if (s.leap) leap(s, m)
      if (s.own) {
        // A dash can cross the whole target in one picture. Land on the contact frame
        // before firing its cues and keep the pose there while the camera moves on.
        const from = s.t, stop = s.d.holds?.[s.held]?.[0] ?? Infinity
        if (s.hold <= 0) s.t = Math.min(from + dt * 60, stop, d0(s) ? Infinity : s.len)
        dt = (s.t - from) / 60
      } else if (m?.cinema) s.t = clamp(m.cinema.t - 1 + (m.stop > 0 ? 1 : a), s.t, s.len)
      else { finish(s); return ended(dt, m, a) }          // in this very picture: one without it shows the first step of a clip nobody is in
      if (s.open) { if (m.stop > 0 && s.t <= 0) { this.pace = 1; this.over = s.open.over(real); return } s.open = null; s.real = 0; s.film() }
      const d = s.d; move(s, dt, real); while (s.held < (d.holds?.length || 0) && d.holds[s.held][0] <= s.t) s.hold = d.holds[s.held++][1]
      if (s.hold > 0) s.hold -= real; this.pace = s.rush ? 6 : s.hold > 0 ? .012 : d.pace ? read(d.pace, s.t) : 1
      if (d.grade) grade(read(d.grade, s.t, blend), smooth(0, .15, s.real)); this.over = overs(s)
      if (s.own && s.t >= s.len && !s.over) { s.over = true; events.send('cinemaEnd', { id: s.id, side: s.side, own: true }); this.active = null; this.own = false; s.done?.(); s.done = null; if (!d.stay) finish(s) }
    },
    // the short stop when a super starts: the rules stand still, the fighter draws breath
    flashing(real, m) {
      const f = flash; f.t += real * 60; const h = cast[f.side]; if (f.t >= f.d.len || !(m?.stop > 0) && f.t > 3) { flash = null; armed = .6; director.stop(.2); this.over = []; tail = 0; return }
      this.over = []; this.over[f.side] = { name: 'flash', t: f.t, key: f.key, blend: f.d.melt ?? 3, slide: true, reactionStep: real * 60 }; this.over.by = f.side; grade(f.d.grade, smooth(0, 8, f.t)); f.d.each?.(f.t, h)
    },
  }

  Object.defineProperty(cinema, 'clock', { get: () => run?.t ?? -1 })          // for tools that look at a scene picture by picture
  let struck = null                                       // the last blow, for a counter that is worth a look
  // ---- what the match tells. A scene knows where a blow really lands, so it corrects the place before effects and sound hear of it
  events.on('cinema', (e) => { if (match && !cinema.own) begin(e.id, e.side, match, { face: e.face, x: e.x }) })
  events.on('cinemaEnd', (e) => { if (e.tech && run && !run.own) finish(run) })          // a throw torn loose: the scene stops at once
  events.on('hit', (e) => {
    if (e.scene && run && !run.own) { const s = run, b = s.d.blows?.[s.blow++]; e.dir = s.face * (b?.dir ?? 1); if (b) { const p = b.at(s); e.x = s.w(p)[0]; e.y = p[1]; e.z = p[2]; if (b.kind) e.kind = b.kind } return }
    struck = e; if (e.opener && run?.open) { [e.x, e.y, e.z] = run.open.spot(); e.placed = true; director.lean({ x: e.x, y: e.y, power: 1.2, time: .2, dir: 0 }); return }
    if (e.counter) director.lean({ x: e.x, y: e.y, power: 1.5, time: .42, dir: e.dir }); else if ((e.kind === 'heavy' || e.kind === 'crush') && !e.dead) director.lean({ x: e.x, y: e.y, power: e.kind === 'crush' ? .8 : .5, time: .16, dir: 0 })
  })
  events.on('slow', (e) => { if (e.why === 'counter' && struck?.counter && !struck.last) director.swing(struck) })        // the match says so right after the blow
  events.on('super', (e) => {
    // Dawn Mage keeps her own body in the ring, so each of the two draws breath the way that body does
    const h = cast[e.side], taken = world.mocap || h.mocap, mage = e.kit === 'ranger', make = mage ? flashMage : world.hasMage && taken ? RECORDED.FLASH[e.who] : flashes[e.who]; if (!make || run) return; const face = h.face || 1, body = new Touch(h, taken ? 0 : e.x, face, 1), s = { x: e.x, face, w: (p) => [e.x + face * p[0], p[1], p[2]], p: (bone, off) => body.at(bone, off) }, d = make(s)
    if (taken) h.anim.tracks.flash = new TakeTrack(h.anim, d.a); else if (!mage) h.anim.clips.flash = new Track(h.anim.poses, d.a, { m: 1 }); keep(); dark = 0; flash = { side: e.side, t: 0, d, key: `flash${++serial}` }; mood('super', world.recorded || mage ? .5 : 1)
    // the arms of a rival close by would hide the face: the lens stays on this side of them and goes round toward the front, as far from the face as before. Where they reach past a face as low as they are, it looks from above
    const foe = cast[1 - e.side].body, reach = () => ['handL', 'handR', 'foreL', 'foreR'].map((b) => { const p = foe.where(b); return [face * (p[0] - e.x), p[1], p[2]] }), arms = reach(), edge = (list) => Math.min(...list.map((p) => p[0])) + .06; let near = edge(arms), up = null
    director.film(() => {
      near += Math.min(0, edge(reach()) - near) * .25; body.rig.open?.()          // the rival moves on meanwhile: the lens gives way, and never comes back
      const f = flash || { t: d.len }, c = d.look(f.t / d.len, s), [ax, ay, az] = c.at, dx = c.eye[0] - ax, x = Math.max(-.05, Math.min(dx, near - ax)); up ??= arms.some((p) => p[0] < ax + .15 && p[2] > az && Math.abs(p[1] - ay) < .35)
      if (x < dx) c.eye = [ax + x, c.eye[1], az + Math.sqrt(dx * dx + (c.eye[2] - az) ** 2 - x * x)]; if (up) c.eye = [c.eye[0], ay + .62, az + (c.eye[2] - az) * .8]
      const view = { eye: s.w(c.eye), at: s.w(c.at), fov: c.fov, roll: (c.roll || 0) * face, open: c.open }; lens(1 / 60, view); return view
    }, .09)
  })
  events.on('ko', (e) => { again.ask(!match?.online && !e.double && !(e.match && match?.finishers) && !match?.training); const h = cast[e.side]; if (h.body.where) director.knock({ body: () => h.body.where('waist'), dir: e.x < 0 ? 1 : -1 }) })
  events.on('round', () => { again.clear(); cancel() })
  return cinema
}
