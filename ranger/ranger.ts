// @ts-nocheck
import { Vector3, Quaternion } from 'three'
import { jointName } from '../src/fighter/pack.ts'
import { skeleton } from './skeleton.ts'
import * as base from '../src/anim/sable.ts'
import { Animator } from '../src/anim/animator.ts'
import { LIGHTNING } from './lightning.ts'
import { COVER } from './corner.ts'
import { drive, kickTime, stepIn } from './neural/motion.ts'
import { bridge, momentum } from './neural/predict.ts'
import { FOOTWORK } from './footwork.ts'
import { KICKS, prepareKicks } from './kicks.ts'
import { REACTIONS, FALLS, fallOf } from './reactions.ts'
import { JUMPS } from './jumps.ts'
import { lead } from './blow.ts'
import { IX, N, Rig } from '../src/anim/rig.ts'
import { choose, WALL, UPRIGHT } from '../src/view/driver.ts'
import { qmul, qinv, Q0, nlerp, mix3 } from '../src/math.ts'
import { createTakes } from './runtime/takes.ts'
import { bind } from './runtime/model.ts'
import { join } from './runtime/sequence.ts'
import { moves } from './runtime/moves.ts'
import weights from './runtime/weights.json' with { type: 'json' }

export function boxer(body, root) {
  const anim = new Animator(skeleton, {
    ...base,
    CLIPS: {
      ...base.CLIPS,
      ...FOOTWORK,
      ...KICKS,
      ...REACTIONS,
      ...FALLS,
      ...JUMPS,
      lightning: LIGHTNING,
      guard: COVER,
    },
  })
  drive(prepareKicks(anim, IX))
  const rig = anim.rig,
    { bones } = skeleton,
    q = [],
    pos = new Vector3(),
    rot = new Quaternion(),
    scale = new Vector3()
  body.fit.pose({ p: bones.map(() => [0, 0, 0]), q: bones.map(() => Q0) }, [], q)
  const map = bones.map(({ name }) => {
    const n = jointName(name),
      node = root.getObjectByName(n)
    if (!node) throw Error('Missing joint ' + n)
    return { node, back: qinv(q[body.fit.index.get(n)]) }
  })
  root.rotation.y = 0
  const make = createTakes(root, weights),
    apply = bind(root, weights)
  root.rotation.y = Math.PI / 2
  const guard = make({ hand: 1, y: 1.54, z: 0.85 })
  const normal = anim.play.bind(anim),
    cut = anim.cut.bind(anim)
  const visible = ['root', 'head', 'handL', 'handR', 'toeL', 'toeR'].map((n) => rig.ix.get(n))
  const ahead = { rig: new Rig(skeleton), v: new Float32Array(N) }
  anim.peek = (def) => {
    const at = def.hits[0].from
    if (def.hand && current) {
      const out = { p: [], q: [] }
      apply(current, at)
      for (const { node, back } of map) {
        node.matrixWorld.decompose(pos, rot, scale)
        out.p.push(pos.toArray())
        out.q.push(qmul(rot.toArray(), back))
      }
      return out
    }
    const name = anim.clips[def.motion] ? def.motion : 'idle'
    const t = name === 'frontKick' || name === 'roundKick' ? kickTime(name, at, def.total, at) : at
    anim.clips[name].at(t, ahead.v)
    return ahead.rig.solve(ahead.v, 0, 0)
  }
  const signature = (pose, x) => visible.flatMap((i) => [pose[i][0] - x, pose[i][1], pose[i][2]])
  let lastPose = null,
    oldPose = null,
    interval = 1
  let current = null,
    last = null,
    prior = null,
    age = 0,
    duration = 0
  anim.cut = () => {
    cut()
    anim.seen = null
    lastPose = oldPose = null
    current = last = prior = null
    age = duration = 0
  }
  for (const move of Object.values(moves)) anim.clips[move.id] = { strikes: [], end: move.length }
  anim.start = (info, gap) => {
    const { hand, serial, entry, linked, compact, at } = info
    const z = Math.max(0.805, Math.min(0.889, gap - info.span - 0.16))
    const motion = make({
      hand,
      y: hand === 4 ? 1.47 : 1.54,
      z,
      entry,
      seed: (serial * 2654435761) >>> 0,
      spread: 0.016,
    })
    if (linked && current) join(motion, current, at, compact)
    if (compact && motion.impact !== info.impact) {
      const sample = motion.sample,
        impact = motion.impact
      motion.sample = (t) => sample(t <= info.impact ? (t * impact) / info.impact : t + impact - info.impact)
      motion.impact = info.impact
      motion.length = info.total
    }
    if (motion.impact !== info.impact || motion.length !== info.total) throw Error('Impact out of sync')
    current = motion
    anim.motion = motion
  }
  anim.play = (p) => {
    const active = p.name === 'idle' || !!p.punch
    if (last !== active) {
      if (last !== null) {
        prior = { p: rig.p.map((v) => v.slice()), q: rig.q.map((v) => v.slice()), x: anim.place }
        age = 0
        duration = p.punch
          ? 4.5
          : p.name.startsWith('hit')
            ? 2.5
            : p.name.startsWith('float')
              ? 3.5
              : p.name === 'squat'
                ? 3
                : 11
        cut()
      }
      last = active
    }
    if (active) {
      const strike = p.punch && current
      apply(strike || guard, strike ? p.t : 0)
      const rise = strike ? 0 : 0.005 * Math.sin(p.t * 0.078)
      for (const [i, { node, back }] of map.entries()) {
        node.matrixWorld.decompose(pos, rot, scale)
        rig.p[i] = [p.x + pos.x, p.y + pos.y + rise * Math.min(1, Math.max(0, pos.y - 0.14)), pos.z]
        rig.q[i] = qmul(rot.toArray(), back)
      }
      if (strike) stepIn(rig, anim.seen, p.t, p.x)
    } else normal(p)
    if (prior) {
      if (prior.speed === undefined) {
        prior.speed = lastPose ? momentum(oldPose, lastPose, signature(rig.p, p.x), duration, interval) : 0
      }
      age += p.df
      const u = Math.min(1, age / duration),
        t = bridge(u, prior.speed)
      for (let i = 0; i < rig.p.length; i++) {
        const v = prior.p[i]
        rig.p[i] = mix3([v[0] + p.x - prior.x, v[1], v[2]], rig.p[i], t)
        rig.q[i] = nlerp(prior.q[i], rig.q[i], t)
      }
      if (u === 1) prior = null
    }
    if (p.df > 0) {
      oldPose = lastPose
      lastPose = signature(rig.p, p.x)
      interval = p.df
    }
    anim.place = p.x
    return rig
  }
  return anim
}
export function driver(id, anim, body) {
  return {
    who: 'sable',
    id,
    clock: 0,
    cycle: 0,
    face: 0,
    mocap: false,
    anim,
    body,
    bone: (b) => body.where(b),
    choose(h, f, a, df, foe, freeze = 0) {
      const dir = f.state === 'walk' ? f.walkDir : 0
      if (dir !== h.stepDir) {
        h.cycle = 0
        h.stepDir = dir
      }
      const pose = choose(h, f, a, df)
      const hurt = f.state === 'hit' || f.state === 'guard' || f.state === 'float'
      if (h.met !== f.state + f.count) {
        h.left = h.now
        h.now = f.state
        const falls = f.state === 'float'
        if (falls) {
          h.again = h.falls
          h.fall = h.falls ? h.fall : fallOf(f)
        }
        h.falls = falls
        h.met = f.state + f.count
        h.give = 0
      }
      if (h.seen !== false && h.clip === 'jB' && pose.name === 'jC') {
        pose.blend = 4.5
        pose.contact = true
      }
      if (f.state === 'float') {
        pose.name = h.fall
        const y = f.prevY + (f.y - f.prevY) * a
        pose.t = f.vy > 0 ? 50 * (1 - f.vy / Math.max(f.vy0, 0.5)) : 50 + 50 * (1 - y / Math.max(f.top, 0.05))
        if (f.off || f.bounced) pose.t = Math.max(pose.t, 46)
        if (!f.bounced) h.bounce = 0
        else {
          h.bounce ||= f.count
          if (h.bounce === f.count) {
            pose.t =
              100 -
              14 * Math.min(1, Math.max(0, f.vy > 0 ? 1 - f.vy / Math.max(f.vy0, 0.5) : y / Math.max(f.top, 0.05)))
            pose.key += 'b'
          }
        }
        pose.t = Math.min(100, Math.max(0, pose.t))
        if (h.again) pose.t = 40 + pose.t * 0.6
        pose.blend = h.again || f.off || f.bounced ? 5 : 3
      } else if (f.state === 'hit') pose.blend = 1.6
      else if (f.state === 'wall' && h.left === 'float') {
        pose.blend = WALL
        pose.y = Math.max(0, f.prevY + (f.y - f.prevY) * a - UPRIGHT)
      }
      if (f.state === 'squat') pose.t = f.pf + (f.f - f.pf) * a
      if (f.state === 'jump' && h.left === 'squat') {
        pose.blend = 3
        pose.contact = true
      }
      const y = f.prevY + (f.y - f.prevY) * a,
        d = f.def
      if (
        f.state === 'attack' &&
        d?.air &&
        y > 0 &&
        f.vy < 0 &&
        !d.dive &&
        !d.quake &&
        pose.t > (d.hits.at(-1)?.to ?? Infinity)
      ) {
        const left = ((f.vy + Math.sqrt(f.vy * f.vy + 2 * f.d.gravity * y)) / f.d.gravity) * 60
        if (left < 9)
          Object.assign(pose, {
            name: 'jumpN',
            key: 'reach' + f.count,
            t: 100 - left * 3,
            blend: Math.max(3, Math.min(7, left)),
          })
      }
      if (f.state === 'land') {
        h.landed = pose.name
        h.landing = pose.t
      } else if (f.state === 'idle' && h.high && (h.left === 'jump' || h.left === 'attack')) {
        h.left = 'land'
        h.landed = f.hard || f.lag > 8 ? 'landHard' : 'land'
        h.landing = 2
      }
      if (f.state === 'idle' && h.left === 'land') {
        const t = h.landing + Math.max(1, f.pf + (f.f - f.pf) * a)
        if (t < anim.clips[h.landed].end) Object.assign(pose, { name: h.landed, key: 'land', t })
      }
      h.high = y > 0.02
      if (f.state === 'idle' && h.enter <= anim.clips.enter.end)
        Object.assign(pose, { name: 'enter', key: 'enter', t: h.enter, blend: 10 })
      if (f.state === 'idle' && h.won > 0) {
        if (h.champion)
          Object.assign(pose, {
            name: 'champion',
            key: 'champion',
            t: h.won < 92 ? h.won : 115 - 23 * Math.cos((h.won - 92) * 0.034),
            blend: 10,
          })
        else if (h.won <= anim.clips.won.end)
          Object.assign(pose, { name: 'won', key: 'won' + f.count, t: h.won, blend: 10 })
      }
      if (freeze > 0 && hurt) {
        h.give += ((f.state === 'guard' ? 3 : 2.6) - h.give) * (1 - Math.exp(-freeze * 24))
        pose.reactionStep = freeze * 36
      }
      if (h.give && f.state !== 'float' && pose.t < 8)
        pose.t = Math.min(8, pose.t + h.give * (1 - Math.min(1, pose.t / 8)))
      if (f.state === 'attack' && f.def?.motion) {
        pose.name = f.def.motion
        if (h.primed && pose.name === 'lightning') pose.t = Math.max(pose.t, 8 + (pose.t * 3) / 11)
        if (pose.name === 'frontKick' || pose.name === 'roundKick') {
          pose.t = kickTime(pose.name, f.def.hits[0].from, f.def.total, lead(f.def, pose.t))
        }
      }
      if (f.state === 'attack' && f.def?.hand) {
        if (anim.seen !== f.stroke) {
          anim.start(f.stroke, Math.abs(f.x - foe.x))
          anim.seen = f.stroke
        }
        pose.t = lead(f.def, pose.t)
        pose.punch = true
      }
      return pose
    },
  }
}
