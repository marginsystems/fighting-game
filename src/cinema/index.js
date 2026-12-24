// The director of the cut scenes: supers, throws, entrances, win poses, finishers. It plays both bodies, lets them touch, cuts from shot to shot,
// bends time, and gives the picture back. It reads the match and never changes it.
import * as THREE from 'three'
import { Track } from './track.js'
import { Touch } from './touch.js'
import { choose } from '../view/driver.js'
import { CINEMA } from '../sim/moves.js'
import { EDGE } from '../sim/match.js'
import { clamp, lerp, smooth } from '../math.js'
import { lastlight, flashSable } from './lastlight.js'
import { steelmill, flashMako } from './steelmill.js'
import { throwSable, throwMako } from './throws.js'
import { cuts } from './cuts.js'
import { breaker } from './breaker.js'
import { furnace } from './furnace.js'
import { gears } from './gears.js'

const SCENES = { lastlight, steelmill, throwSable, throwMako, cuts, breaker, furnace, gears }, FLASH = { sable: flashSable, mako: flashMako }
export const scenes = () => Object.keys(SCENES)

// a value from a list of [frame, value] keys, straight between them. 'cut' as third entry jumps
const read = (keys, t, mix = lerp) => { let i = 0; while (i < keys.length - 1 && keys[i + 1][0] <= t) i++; const a = keys[i], b = keys[i + 1]; return !b || b[2] === 'cut' || t <= a[0] ? a[1] : mix(a[1], b[1], (t - a[0]) / (b[0] - a[0])) }
const GRADE = { sat: 'uSat', con: 'uCon', vig: 'uVig', glow: 'uGlow', zoom: 'uZoom', fringe: 'uFringe', flash: 'uFlash', fade: 'uFade', lines: 'uLines' }

// list, flashes: the scenes this director knows, by name
export function createCinema({ world, events, list = SCENES, flashes = FLASH }) {
  const { cast, director } = world, u = world.post?.u, black = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide }), paper = new THREE.Color(1, 1, 1)
  let run = null, flash = null, tail = 0, rest = null, serial = 0, last = null, inkLeft = 0, before = null, dark = 0, armed = 0, match = null, sharp = null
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
  function begin(id, side, m, { own = false, face, x } = {}) {
    const make = list[id]; if (!make) return null; cancel(true)              // a name nobody knows leaves the running scene alone
    const f = m.f[side], o = m.f[1 - side], F = face ?? (Math.sign(o.x - f.x) || f.face), X = x ?? f.x, A = new Touch(cast[side], X, F, 1), B = new Touch(cast[1 - side], X, F, -1)
    const s = { id, side, m, own, face: F, x: X, t: 0, real: 0, r: 0, gap: Math.abs(o.x - X), A, B, who: f.who, foe: o.who, world, gore: world.blood === false ? 0 : cinema.gore, off: 0, shot: -1, hold: 0, held: 0, cued: 0, blow: 0, key: `scene${++serial}`, kit: kits[id] ||= {}, inkFor: (sec) => { inkLeft = sec }, cut }
    const w = (p) => [s.x + s.face * p[0], p[1], p[2]], way = (d) => [s.face * d[0], d[1], d[2]]
    Object.assign(s, { w, way,
      p: (q, bone, off) => (q === 'a' ? A : B).at(bone, off), body: (q) => (q === 'a' ? cast[side] : cast[1 - side]).body,
      cue: (name, x = .6, more) => events.send('cue', { name, x: s.x + s.face * x, ...more }), mood,
      sweat: (p, d, power = 1) => world.fx.sweat?.({ at: w(p), dir: way(d), power }), blood: (p, d, power = 1) => world.fx.blood?.({ at: w(p), dir: way(d), power }), sparks: (p, d, amount = 1, sec = .3) => world.fx.sparks?.(w(p), way(d), amount, sec),
      hit: (p, kind = 'solid', power = .6, dir = 1) => world.fx.hit({ x: w(p)[0], y: p[1], z: p[2], dir: s.face * dir, kind, power, who: s.foe, scene: id }), dust: (p, power = .6, dir = 0) => world.fx.dust({ x: w(p)[0], z: p[2] || 0, dir: s.face * dir, power, kind: 'land' }), slam: (p, power = 1) => { world.fx.slam({ x: w(p)[0], y: 0, power }); world.stage.slam?.({ x: w(p)[0], y: 0, power }); director.quake(power) },
      kick: (power, dir = 1) => director.blow(s.face * dir, power), feel: (q, name, k = 1) => s.body(q).face?.(name, k), xray: (q, k, bone) => s.body(q).xray?.(k, bone),
    })
    const d = make(s); s.d = d; s.len = own ? d.len : CINEMA[id].len; const [ta, tb] = [[d.a, 1, A, side], [d.b, -1, B, 1 - side]].map(([k, sign, body, i]) => (k ? new Track(body.h.anim.poses, Array.isArray(k) ? k : k.keys, { m: sign, ...(Array.isArray(k) ? {} : k) }) : null))
    if (ta) cast[side].anim.clips.scene = ta; if (tb) cast[1 - side].anim.clips.scene = tb; s.tracks = side ? [tb, ta] : [ta, tb]
    if (!own) { const e = CINEMA[id].end, need = s.x + s.face * e.gap; s.push = Math.max(0, Math.abs(need) - EDGE) * Math.sign(need); s.moveAt = d.move ?? d.shots[1]?.[0] ?? 0; s.from = s.x }        // the rules end a scene inside the walls: the whole scene moves over at its first cut, or glides while nobody stands
    // a scene of its own starts from any distance; at its first cut both stand where the scene wants them, with room for everything it needs
    if (own) { if (d.near !== undefined) s.off = s.gap - d.near; s.moveAt = d.shots[1]?.[0] ?? 0; s.room = d.room; s.go = d.moveAt ?? 1e9 }
    keep(); run = s; flash = null; armed = 0; tail = 0; cinema.active = id; cinema.own = own; director.film((real) => look(s, real), d.enter ?? .16); if (d.mood) mood(d.mood, 1); d.start?.(s); return s
  }
  function finish(s, blendOut) {
    if (run !== s) return; s.d.stop?.(s); run = null; ink(false); inkLeft = 0; tail = 2; dark = 1; last = s.d.grade ? read(s.d.grade, s.t, blend) : {}; cinema.active = null; cinema.own = false; cinema.pace = 1; cinema.over = []; director.stop(blendOut ?? s.d.leave ?? .5); if (s.d.mood) mood('fight', 1); s.done?.()
    for (const h of cast) { h.body.xray?.(0); h.body.face?.('neutral', 1) }
  }
  function cancel(quiet) { if (run) finish(run, 0); if (flash) { flash = null; director.stop(0) } ink(false); if (!quiet) { dark = 0; tail = 0; if (rest) { grade({}, 0); rest = null } mood('fight', 1) } }

  // ---- the camera of the scene, asked for by the director once both bodies stand
  function look(s, real) {
    const shots = s.d.shots; let i = 0; while (i < shots.length - 1 && shots[i + 1][0] <= s.t) i++
    const hard = i !== s.shot; if (hard) { if (s.shot >= 0 || !(s.d.enter ?? .16)) cutBlur(); s.shot = i; s.r = 0; s.mem = {} } else s.r += real
    const a = shots[i][0], b = shots[i + 1]?.[0] ?? s.len, c = shots[i][1]({ t: s.t, u: clamp((s.t - a) / Math.max(1, b - a), 0, 1), r: s.r, s, mem: s.mem, real }), e = s.w(c.eye)
    if (!s.d.wide) e[0] = clamp(e[0], -EDGE - .5, EDGE + .5); e[1] = Math.max(.09, e[1]); const view = { eye: e, at: s.w(c.at), fov: c.fov ?? 32, roll: (c.roll || 0) * s.face, focus: c.focus && { at: s.w(c.focus) }, open: c.open, hard }; lens(real, view); return view
  }

  const d0 = (s) => s.d.stay && s.over
  function overs(s) {
    const o = [0, 1].map((i) => (s.tracks[i] ? { name: 'scene', t: s.t, key: s.key, blend: s.d.melt ?? 7, x: s.x, y: 0, slide: true } : undefined))
    o.fix = (_, spots) => { for (const b of [s.A, s.B]) b.o = s.face * s.x; if (s.off) s.B.shift([s.off, 0, 0]); s.d.fix?.(s, s.t); for (const [b, i] of [[s.A, s.side], [s.B, 1 - s.side]]) if (s.tracks[i]) { const p = b.at('root'); spots[i].x = s.w(p)[0]; spots[i].y = Math.max(0, p[1] - b.rig.stand) } }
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
  // skipped: the scene runs to its last picture within one step, both bodies with it, so that everything that should have happened has happened. Nothing of it is heard, no sparks fly
  function leap(s, m) {
    const loud = {}, step = 2; for (const n of ['cue', 'sweat', 'blood', 'sparks', 'hit', 'dust', 'slam', 'kick', 'inkFor']) { loud[n] = s[n]; s[n] = () => {} }
    s.leap = false; s.hold = 0; s.held = 1e9; s.world = Object.create(world, { fx: { value: { rain: (...a) => world.fx.rain?.(...a) } } })
    while (s.t < s.len) { s.t = Math.min(s.len, s.t + step); move(s, step / 60, step / 60); const o = overs(s); cast.forEach((h, i) => { if (o[i]) h.anim.play({ df: step, dt: step / 60, ...o[i], x: s.x * (m?.f[i].face || h.face || 1) }) }); o.fix(cast, [{}, {}]) }
    Object.assign(s, loud, { world })
  }

  const cinema = {
    active: null, own: false, pace: 1, over: [], gore: 1, scenes, has: (id) => id in list, now: () => run,
    // finishers, entrances and win poses. The promise is kept when the scene is over or skipped; the last picture then stays until stop()
    play(id, side = 0, m) { return new Promise((done) => { const s = begin(id, side, m, { own: true }); if (s) s.done = done; else done() }) },
    skip() { const s = run; if (!s) return; if (!s.own) s.rush = true; else if (!s.over) s.leap = true },
    stop(blendOut) { if (run) finish(run, blendOut) },
    // dt: slowed seconds, real: true seconds, m: the match, a: how far between two of its steps
    update(dt, real, m = match, a = 1) {
      match = m
      if (tail > 0 && !run) { tail--; this.over = cast.map((h, i) => (m && tail ? { ...choose(h, m.f[i], m.stop > 0 ? 1 : a, dt * 60), blend: 8 } : undefined)) } else if (!run && !flash) this.over = []
      if (dark > 0 && !run && !flash) { dark = Math.max(0, dark - real / .4); if (rest) { grade(last || {}, smooth(0, 1, dark)); if (!dark) rest = null } }
      if (inkLeft > 0) { inkLeft -= real; ink(true) } else ink(false)
      if (armed > 0 && !run) { armed -= dt; if (armed <= 0) { mood('fight', 1); dark = 1 } }
      if (flash) this.flashing(real, m)
      const s = run; if (!s) { this.pace = 1; if (!flash) lens(real); return }
      s.real += real; if (s.leap) leap(s, m)
      if (s.own) s.t = d0(s) ? s.t + dt * 60 : Math.min(s.len, s.t + dt * 60); else if (m?.cinema) s.t = clamp(m.cinema.t - 1 + (m.stop > 0 ? 1 : a), s.t, s.len); if (!s.own && !m?.cinema) return finish(s)
      const d = s.d; move(s, dt, real); while (s.held < (d.holds?.length || 0) && d.holds[s.held][0] <= s.t) s.hold = d.holds[s.held++][1]
      if (s.hold > 0) s.hold -= real; this.pace = s.rush ? 6 : s.hold > 0 ? .012 : d.pace ? read(d.pace, s.t) : 1
      if (d.grade) grade(read(d.grade, s.t, blend), smooth(0, .15, s.real)); this.over = overs(s)
      if (s.own && s.t >= s.len && !s.over) { s.over = true; events.send('cinemaEnd', { id: s.id, side: s.side, own: true }); this.active = null; this.own = false; s.done?.(); s.done = null; if (!d.stay) finish(s) }
    },
    // the short stop when a super starts: the rules stand still, the fighter draws breath
    flashing(real, m) {
      const f = flash; f.t += real * 60; const h = cast[f.side]; if (f.t >= f.d.len || !(m?.stop > 0) && f.t > 3) { flash = null; armed = .6; director.stop(.2); this.over = []; tail = 0; return }
      this.over = []; this.over[f.side] = { name: 'flash', t: f.t, key: f.key, blend: 3, slide: true, df: real * 60, dt: real }; grade(f.d.grade, smooth(0, 8, f.t))
    },
  }

  // ---- what the match tells. A scene knows where a blow really lands, so it corrects the place before effects and sound hear of it
  events.on('cinema', (e) => { if (match && !cinema.own) begin(e.id, e.side, match, { face: e.face, x: e.x }) })
  events.on('cinemaEnd', (e) => { if (e.tech && run && !run.own) finish(run) })          // a throw torn loose: the scene stops at once
  events.on('hit', (e) => {
    if (e.scene && run && !run.own) { const s = run, b = s.d.blows?.[s.blow++]; e.dir = s.face * (b?.dir ?? 1); if (b) { const p = b.at(s); e.x = s.w(p)[0]; e.y = p[1]; e.z = p[2]; if (b.kind) e.kind = b.kind } return }
    if (e.counter) director.lean({ x: e.x, y: e.y, power: 1.5, time: .42, dir: e.dir }); else if ((e.kind === 'heavy' || e.kind === 'crush') && !e.dead) director.lean({ x: e.x, y: e.y, power: e.kind === 'crush' ? .8 : .5, time: .16, dir: 0 })
  })
  events.on('super', (e) => {
    const make = flashes[e.who]; if (!make || run) return; const h = cast[e.side], face = h.face || 1, body = new Touch(h, e.x, face, 1), s = { x: e.x, face, w: (p) => [e.x + face * p[0], p[1], p[2]], p: (bone, off) => body.at(bone, off) }, d = make(s)
    h.anim.clips.flash = new Track(h.anim.poses, d.a, { m: 1 }); keep(); dark = 0; flash = { side: e.side, t: 0, d, key: `flash${++serial}` }; mood('super', 1)
    director.film(() => { const f = flash || { t: d.len }, c = d.look(f.t / d.len, s); const view = { eye: s.w(c.eye), at: s.w(c.at), fov: c.fov, roll: (c.roll || 0) * face, open: c.open }; lens(1 / 60, view); return view }, .09)
  })
  events.on('ko', (e) => { const h = cast[e.side]; if (h.body.where) director.knock({ body: () => h.body.where('waist'), dir: e.x < 0 ? 1 : -1 }) })
  events.on('round', () => cancel())
  return cinema
}
