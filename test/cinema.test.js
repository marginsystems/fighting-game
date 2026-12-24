// Every scene played from start to end without a picture: real numbers only, no limb that jumps, planted feet that stay, hands that reach what they hold.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createEvents } from '../src/events.js'
import { createCinema } from '../src/cinema/index.js'
import { Touch } from '../src/cinema/touch.js'
import { Director } from '../src/view/camera.js'
import { choose } from '../src/view/driver.js'
import { Animator } from '../src/anim/animator.js'
import { IX } from '../src/anim/rig.js'
import { Match, DT, EDGE } from '../src/sim/match.js'
import * as MAKO from '../src/anim/mako.js'
import * as SABLE from '../src/anim/sable.js'
import * as SK from '../src/fighter/sable/skeleton.js'
import * as MK from '../src/fighter/mako/skeleton.js'

const art = (m) => Object.values(m).find((x) => x?.bones && x?.index), any = () => new Proxy(() => {}, { get: (_, k) => (k === 'then' ? undefined : any()), apply: () => undefined })
const RULES = { lastlight: ['sable', 'T', 1.2], steelmill: ['mako', 'T', 1.2], throwSable: ['sable', 'G', .85], throwMako: ['mako', 'G', 1] }

// the same loop as src/game/game.js and src/view/world.js, without drawing
function stage(id, side, x, fps = 60) {
  const events = createEvents(), make = (who) => ({ who, anim: new Animator(who === 'sable' ? art(SK) : art(MK), who === 'sable' ? SABLE : MAKO), clock: 0, cycle: 0, face: 0, body: { group: new THREE.Group(), where: () => [0, 1, 0] } })
  const [who, move, gap] = RULES[id] || [null, null, 1.3], first = who || 'sable', cast = side ? [make(first === 'sable' ? 'mako' : 'sable'), make(first)] : [make(first), make(first === 'sable' ? 'mako' : 'sable')], director = new Director(), scene = new THREE.Scene()
  const world = { cast, director, scene, stage: any(), fx: any(), post: null }, m = new Match(cast[0].who, cast[1].who, events), cinema = createCinema({ world, events }); m.start(1); m.fight()
  const f = m.f[side], o = m.f[1 - side], face = side ? -1 : 1; f.x = f.prevX = x * face; o.x = o.prevX = (x + gap) * face; f.face = face; o.face = -face; f.meter = 3; let left = 0
  const tick = (real) => {
    const pace = m.stop > 0 ? 1 : cinema.pace; left = Math.min(left + real * pace, DT * 5); while (left >= DT) { left -= DT; if (cinema.own) continue; m.step(0, 0) }
    const a = left / DT, dt = m.stop > 0 ? 0 : real * pace, over = (cinema.update(dt, real, m, a), cinema.over), still = m.stop > 0 ? 1 : a, spots = []
    cast.forEach((h, i) => { const q = m.f[i]; if (q.face !== h.face) { if (h.face) h.anim.flip(); h.face = q.face } const p = { x: q.prevX + (q.x - q.prevX) * still, y: q.prevY + (q.y - q.prevY) * still, df: dt * 60, dt, ...(over[i] || choose(h, q, still, dt * 60)) }; h.anim.play({ ...p, x: p.x * q.face }); spots.push({ x: p.x, y: p.y, vx: q.vx, vy: q.vy }) })
    over.fix?.(cast, spots); director.update(real, spots[0], spots[1])
  }
  if (move) { m.begin(f, move); for (let i = 0; i < 400 && !cinema.active; i++) tick(1 / fps) } else cinema.play(id, side, m)
  return { cinema, cast, m, tick, director, face, f, o }
}

for (const id of Object.keys(RULES)) for (const [side, x, fps] of [[0, -.6, 60], [1, -.6, 60], [0, EDGE - 1.3, 60], [0, -.6, 30], [1, .2, 120]]) test(`${id}, side ${side}, from ${x.toFixed(1)}, ${fps} pictures a second`, () => {
  const g = stage(id, side, x, fps); assert.equal(g.cinema.active, id); let last = null, shot = -1, slide = [0, 0], worst = { d: 0 }, miss = { d: 0 }, at = 0; const fast = [], two = Touch.prototype.two
  Touch.prototype.two = function (a, b, c, to, k, pole) { const far = two.call(this, a, b, c, to, k, pole); if (k > .999 && far > miss.d) miss = { d: far, who: this.h.who, c, t: at }; return far }
  try {
    for (let i = 0; i < 60 * fps && g.cinema.active; i++) {
      const s = g.cinema.now(); g.tick(1 / fps); if (!g.cinema.active) break; at = s.t; const now = g.cast.map((h) => h.anim.rig.p.map((p) => p.slice()))
      now.forEach((b, k) => b.forEach((p, j) => assert.ok(p.every(Number.isFinite), `${g.cast[k].who} bone ${j} at ${at}`)))
      const dash = s.d.dash && at > s.d.dash[0] && at < s.d.dash[1]          // a move that is meant to be too fast for the eye
      if (last && s.shot === shot && !dash) now.forEach((b, k) => { const r = g.cast[k].anim.rig, v = g.cast[k].anim.raw
        b.forEach((p, j) => { const d = Math.hypot(p[0] - last.b[k][j][0], p[1] - last.b[k][j][1], p[2] - last.b[k][j][2]) * fps / 60; if (d > .55) fast.push(`${at.toFixed(1)} ${g.cast[k].who} ${r.bones[j].name} ${d.toFixed(2)}`); if (d > worst.d) worst = { d, who: g.cast[k].who, bone: r.bones[j].name, t: at } })
        if (k === side) for (const q of ['R', 'L']) { const y = v[IX['fy' + q]], j = r.ix.get('toe' + q), n = b[j], o = last.b[k][j]; if (v[IX['km' + q]] < .1 && y < .004 && last.y[k][q] < .004 && v[IX['fp' + q]] < 40) slide[q === 'R' ? 0 : 1] += Math.hypot(n[0] - o[0], n[2] - o[2]) } })
      shot = s.shot; last = { b: now, y: g.cast.map((h) => ({ R: h.anim.raw[IX.fyR] + h.anim.raw[IX.kmR], L: h.anim.raw[IX.fyL] + h.anim.raw[IX.kmL] })) }
    }
  } finally { Touch.prototype.two = two }
  assert.ok(!g.cinema.active, 'the scene ends'); if (process.env.SAY) console.log(id, side, fps, 'fastest', { d: worst.d, t: worst.t, list: fast.filter((f, i, all) => all.findIndex((q) => q.split(' ')[0] === f.split(' ')[0]) === i).join(', ') }, 'slide', slide.map((n) => +n.toFixed(2)), 'miss', miss)
  // metres in 1/60 s: the hardest slam stays under 48 m/s. At 120 pictures a second a whip is measured over half the time, so its short peak is seen and not the mean of two steps: that peak may reach 60 m/s
  assert.ok(worst.d < (fps > 60 ? 1 : .8), `a limb jumps: ${JSON.stringify(worst)}`); assert.ok(Math.max(...slide) < .30, `feet slide ${slide.map((n) => n.toFixed(2))}`); assert.ok(miss.d < .03, `a hand does not reach: ${JSON.stringify(miss)}`)
  for (const q of g.m.f) assert.ok(Math.abs(q.x) <= EDGE + .001)
})
