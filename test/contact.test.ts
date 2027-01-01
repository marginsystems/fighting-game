import type { Vec3 } from '../src/math.ts'
import type { Rig } from '../src/anim/rig.ts'
import type { Fighter } from '../src/sim/fighter.ts'
import { present } from './present.ts'
import { createEvents } from '../src/events.ts'
import { clamp } from '../src/math.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { reachOf } from '../src/sim/motion.ts'
import { Match } from '../src/sim/match.ts'
import { EDGE, NEAR } from '../src/sim/limits.ts'
import { FREE, FREE_RULES } from '../src/sim/moves.ts'
import { keysOf } from '../src/sim/frames.ts'
import { Animator } from '../src/anim/animator.ts'
import { choose } from '../src/anim/choose.ts'
import * as MAKO from '../src/anim/mako.ts'
import * as SABLE from '../src/anim/sable.ts'
import * as SK from '../src/fighter/sable/skeleton.ts'
import * as MK from '../src/fighter/mako/skeleton.ts'

const PARTS: Record<string, ConstructorParameters<typeof Animator>> = {
  sable: [SK.skeleton, SABLE],
  mako: [MK.skeleton, MAKO],
}
type Capsule = [from: number[], to: number[], radius: number]
const BODY: [string, string, number][] = [
  ['neck', 'chest', 0.13],
  ['chest', 'waist', 0.13],
  ['waist', 'root', 0.13],
  ['armR', 'foreR', 0.05],
  ['foreR', 'handR', 0.045],
  ['armL', 'foreL', 0.05],
  ['foreL', 'handL', 0.045],
  ['thighR', 'shinR', 0.08],
  ['shinR', 'footR', 0.055],
  ['thighL', 'shinL', 0.08],
  ['shinL', 'footL', 0.055],
]
const LIMBS = [
  ['foreR', 'handR', 'middle2R'],
  ['foreL', 'handL', 'middle2L'],
  ['shinR', 'footR', 'toeR'],
  ['shinL', 'footL', 'toeL'],
]
const flat = (rig: Rig, f: Fighter) => (name: string, off?: Vec3) => {
  const p = rig.at(name, off)
  return [f.x + (p[0] - f.x * f.face) * f.face, p[1]]
}
const near = (p: number[], a: number[], b: number[]) => {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    l = dx * dx + dy * dy,
    t = l ? clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l, 0, 1) : 0
  return [Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t), a[0] + dx * t]
}

function land(who: string, foe: string, id: string, gap: number) {
  let hits = 0
  const events = createEvents()
  events.on('hit', (e) => {
    if (e.by === 0 && e.move !== 'shot') hits++
  })
  const m = new Match(who, foe, events, { training: true, ...FREE_RULES })
  m.start(1)
  m.fight()
  const [p, q] = m.f,
    out = []
  const cast = m.f.map((f) => ({ who: f.who, anim: new Animator(...PARTS[f.who]), clock: 0, cycle: 0, face: f.face }))
  const step = (keys: number) => {
    m.step(keys, 0)
    cast.forEach((h, i) => {
      const f = m.f[i]
      h.anim.play({ ...choose(h, f, 1, 1), df: m.stop > 0 ? 0 : 1, x: f.x * f.face, y: f.y })
    })
  }
  p.meter = 2
  p.x = p.prevX = -gap / 2
  q.x = q.prevX = gap / 2
  for (let i = 0; i < 10; i++) step(0)
  p.x = p.prevX = -gap / 2
  q.x = q.prevX = gap / 2
  for (let t = 0, seen = 0; t < 90; t++) {
    const list = p.def?.hits
    step(t < 2 ? keysOf(id, p.face) : 0)
    if (hits === seen) continue
    seen = hits
    const active = list ?? p.def?.hits
    assert.ok(active)
    const h = active[p.hitDone - 1],
      want = reachOf(h, q),
      most = h.box[2] + present(q.d.front) + NEAR
    while (m.stop > 1) step(0)
    const over = Math.sign(q.x - p.x),
      side = (f: Fighter) => (n: string, off?: Vec3) => {
        const [x, y] = flat(cast[f.side].anim.rig, f)(n, off)
        return [x * over, y]
      }
    const a = side(p),
      b = side(q),
      thick = foe === 'mako' ? 1.35 : 1,
      limb = LIMBS.map((l) => l.map((n) => a(n))).sort((x, y) => y[2][0] - x[2][0])[0],
      all: Capsule[] = [
        ...BODY.map(([x, y, r]): Capsule => [b(x), b(y), r * thick]),
        [b('head'), b('head', [0.02, 0.14, 0]), 0.1 * thick],
      ]
    let air = 9,
      past = 0
    for (const [x, y, r] of all)
      for (let i = 0; i <= 20; i++) {
        const j = i < 10 ? 0 : 1,
          k = (i - j * 10) / 10,
          at = [0, 1].map((n) => limb[j][n] + (limb[j + 1][n] - limb[j][n]) * k),
          [d, bx] = near(at, x, y)
        if (d - r - 0.045 < air) {
          air = d - r - 0.045
          past = limb[2][0] - bx - r
        }
      }
    if (m.stop > 0) step(0)
    out.push({ want, most, apart: Math.abs(q.x - p.x), air, past })
  }
  return out
}
for (const who of ['sable', 'mako'])
  test(`${who}: every blow on the ground meets the skin`, () => {
    for (const foe of ['sable', 'mako'])
      for (const [id, d] of Object.entries(FREE[who].moves)) {
        if (!d.hits.length || d.air || d.rise || d.hits[0].fit === 0) continue
        const edge = Math.max(...d.hits.map((h) => h.box[2])) + (d.step || 0) + present(FREE[foe].front) + 0.1
        for (const gap of [0.8, 1.1, Math.min(edge, 2)]) {
          const list = land(who, foe, id, gap)
          assert.ok(list.length, `${who} ${id} does not reach ${foe} from ${gap.toFixed(2)}`)
          list.forEach(({ want, most, apart, air, past }, n) => {
            const text = `${who} ${id} blow ${n + 1} on ${foe} from ${gap.toFixed(2)}: `
            if (d.quakeAt) {
              assert.ok(
                apart > want - 0.03 && apart < most + 0.03,
                `${text}${apart.toFixed(2)} apart instead of ${want.toFixed(2)} to ${most.toFixed(2)}`,
              )
              return
            }
            assert.ok(Math.abs(apart - want) < 0.03, `${text}${apart.toFixed(2)} apart instead of ${want.toFixed(2)}`)
            assert.ok(air < 0.12, `${text}${Math.round(air * 100)} cm of air`)
            assert.ok(past < (id === 'dB' ? 0.45 : 0.25), `${text}${Math.round(past * 100)} cm behind the skin`)
          })
        }
      }
  })
test('in the corner the attacker gives way, and nobody leaves the stage', () => {
  for (const who of ['sable', 'mako']) {
    const m = new Match(who, 'sable', createEvents(), { training: true, ...FREE_RULES })
    m.start(1)
    m.fight()
    const [p, q] = m.f
    q.x = q.prevX = EDGE
    p.x = p.prevX = EDGE - 0.7
    const h = p.d.moves.A.hits[0],
      inside = () =>
        assert.ok(
          m.f.every((f) => Math.abs(f.x) <= EDGE + 0.0001),
          `${who} drives somebody off the stage: ${m.f.map((f) => f.x.toFixed(2)).join(',')}`,
        )
    m.step(keysOf('A', p.face), 0)
    let n = 0
    while (!p.landed && n++ < 40) {
      m.step(0, 0)
      inside()
    }
    assert.ok(p.landed)
    while (m.stop > 0) {
      m.step(0, 0)
      inside()
    }
    assert.ok(Math.abs(q.x - p.x - reachOf(h, q)) < 0.03, `${who} stands ${(q.x - p.x).toFixed(2)} away`)
    assert.ok(
      q.x > EDGE - 0.01 && p.x < EDGE - 0.75,
      `${who} pushes instead of giving way: ${m.f.map((f) => f.x.toFixed(2)).join(',')}`,
    )
  }
})
