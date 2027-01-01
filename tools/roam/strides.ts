// @license Makes src/anim/roam/strides.ts out of the Universal Animation Library by Quaternius (CC0 1.0): how somebody stands, walks, runs and dances when nobody fights.
import fs from 'node:fs'
import { loadGlb } from '../anim/glb.ts'
import { prepareStrides } from './pose.ts'
import type { SolvedPose } from '../../src/anim/bones.ts'
import type { StrideClip } from '../../src/anim/roam/stand.ts'
import type { Vec3, Quat } from '../../src/math.ts'
import { add, dot, len, qbetween, qinv, qmul, qy, rot, sub, unit } from '../../src/math.ts'

const CLIPS: Record<string, [take: string, fps: number, metres?: number]> = {
  stand: ['Idle_Loop', 15],
  walk: ['Walk_Loop', 30, 1.3],
  run: ['Jog_Fwd_Loop', 30, 5],
  dance: ['Dance_Loop', 20],
}
const BONES: Record<string, string> = {
  root: 'pelvis',
  waist: 'spine_01',
  spine: 'spine_02',
  chest: 'spine_03',
  neck: 'neck_01',
  head: 'Head',
  ...Object.fromEntries(
    ['R', 'L'].flatMap((s) => {
      const e = '_' + s.toLowerCase()
      return [
        ['collar', 'clavicle'],
        ['arm', 'upperarm'],
        ['fore', 'lowerarm'],
        ['hand', 'hand'],
        ['thigh', 'thigh'],
        ['shin', 'calf'],
        ['foot', 'foot'],
        ['toe', 'ball'],
      ].map(([a, b]) => [a + s, b + e])
    }),
  ),
}
const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'].flatMap((f) =>
  [1, 2, 3].flatMap((i) => ['R', 'L'].map((s) => [`${f}${i}${s}`, `${f}_0${i}_${s.toLowerCase()}`])),
)

const source = process.argv[2]
if (!source) throw new Error('Expected UAL1_Standard.glb')
const { clip, node } = prepareStrides(loadGlb(fs.readFileSync(source)))
const side = qy(Math.PI / 2),
  turn = (q: Quat) => qmul(qmul(side, q), qinv(side)),
  way = (p: Vec3) => rot(side, p)
const T0 = clip('A_TPose').pose(0),
  hip0 = way(T0.p[node('pelvis')]),
  delta = (p: SolvedPose, b: number) => turn(qmul(p.q[b], qinv(T0.q[b]))),
  ids = Object.values(BONES).map(node),
  leg = hip0[1]
{
  const a = way(T0.p[node('hand_r')]),
    b = way(T0.p[node('upperarm_r')]),
    f = way(T0.p[node('ball_r')]),
    g = way(T0.p[node('foot_r')])
  console.log(
    'T pose: arm',
    a.map((x, i) => +(x - b[i]).toFixed(2)),
    'foot',
    f.map((x, i) => +(x - g[i]).toFixed(2)),
    'hips at',
    leg.toFixed(3),
  )
}
const ball = ['_r', '_l'].map((s) => node('ball' + s)),
  heel = ['_r', '_l'].map((s) => node('foot' + s)),
  low = (p: SolvedPose) =>
    Math.min(
      ...[0, 1].flatMap((i) => {
        const q = delta(p, heel[i]),
          a = way(p.p[heel[i]]),
          down = rot(q, [-0.045, -way(T0.p[heel[i]])[1], 0]),
          b = way(p.p[ball[i]])[1] - way(T0.p[ball[i]])[1]
        return [a[1] + down[1], b]
      }),
    )
const swing = (a: Vec3, b: Vec3) => qbetween(unit(a), unit(b))
function closer(p: SolvedPose) {
  const hips = p.p[node('pelvis')]
  for (const b of ['pelvis', 'thigh_l', 'thigh_r']) p.p[node(b)] = add(p.p[node(b)], [0, 0.03, 0])
  for (const s of ['_l', '_r']) {
    const [T, C, F, B] = ['thigh', 'calf', 'foot', 'ball'].map((b) => node(b + s)),
      [t, c, f, b] = [T, C, F, B].map((i) => p.p[i]),
      l1 = len(sub(c, t)),
      l2 = len(sub(f, c)),
      to = [hips[0] + (f[0] - hips[0]) * 0.6, f[1], hips[2] + (f[2] - hips[2]) * 0.34],
      d = sub(to, t),
      far = Math.min(len(d), (l1 + l2) * 0.992),
      dir = unit(d)
    const k = (l1 * l1 - l2 * l2 + far * far) / (2 * far),
      bend = sub(
        sub(c, t),
        dir.map((x) => x * dot(sub(c, t), dir)),
      ),
      out = unit(add(bend, [0, 0, 0.02])),
      side = unit(
        sub(
          out,
          dir.map((x) => x * dot(out, dir)),
        ),
      ),
      r = Math.sqrt(Math.max(0, l1 * l1 - k * k)),
      knee = add(
        t,
        add(
          dir.map((x) => x * k),
          side.map((x) => x * r),
        ),
      ),
      foot = add(
        t,
        dir.map((x) => x * far),
      )
    p.q[T] = qmul(swing(sub(c, t), sub(knee, t)), p.q[T])
    p.q[C] = qmul(swing(sub(f, c), sub(foot, knee)), p.q[C])
    p.p[C] = knee
    p.p[F] = foot
    p.p[B] = add(foot, sub(b, f))
  }
  return p
}
const out: Record<string, Omit<StrideClip, 'turns'> & { turns: string }> = {}
for (const [name, [from, fps, far = 0]] of Object.entries(CLIPS)) {
  const c = clip(from),
    time = c.duration,
    n = Math.round(time * fps),
    at = (i: number) => {
      const p = c.pose(((((i % n) + n) % n) / n) * time)
      return name === 'stand' ? closer(p) : p
    }
  if (!Number.isSafeInteger(n) || n <= 0) throw new Error('No frames for ' + from)
  let first = 0
  if (far) {
    const X = Array.from({ length: n }, (_, i) => {
      const p = at(i)
      return way(p.p[ball[0]])[0] - way(p.p[ids[0]])[0]
    })
    first = X.indexOf(Math.max(...X))
  }
  const q = new Int16Array(n * ids.length * 4),
    h = [],
    last: (Quat | null)[] = ids.map(() => null)
  for (let i = 0; i < n; i++) {
    const p = at(i + first),
      H = way(p.p[ids[0]])
    h.push(...[H[0] - hip0[0], H[1], H[2] - hip0[2], low(p)].map((x) => +(x / leg).toFixed(4)))
    ids.forEach((b, k) => {
      let d = delta(p, b)
      const prev = last[k]
      if (prev && d.reduce((s, x, m) => s + x * prev[m], 0) < 0) d = [-d[0], -d[1], -d[2], -d[3]]
      last[k] = d
      d.forEach((x, m) => {
        q[(i * ids.length + k) * 4 + m] = Math.round(x * 32767)
      })
    })
  }
  out[name] = {
    n,
    time: +time.toFixed(4),
    way: +(far / leg).toFixed(4),
    hip: h,
    turns: Buffer.from(q.buffer).toString('base64'),
  }
  console.log(
    name,
    n,
    'pictures',
    time.toFixed(2),
    's',
    'first',
    first,
    'low',
    Math.min(...h.filter((_, i) => i % 4 === 3)).toFixed(3),
    Math.max(...h.filter((_, i) => i % 4 === 3)).toFixed(3),
  )
}
const calm = clip('Idle_Loop').pose(0),
  hand = Object.fromEntries(['R', 'L'].map((s) => [s, qinv(delta(calm, node('hand_' + s.toLowerCase())))])),
  fingers = Object.fromEntries(
    FINGERS.map(([a, b]) => [a, qmul(hand[a.slice(-1)], delta(calm, node(b))).map((x) => +x.toFixed(4))]),
  )
fs.writeFileSync(
  new URL('../../src/anim/roam/strides.ts', import.meta.url),
  `// @license Made by tools/roam/strides.ts from the Universal Animation Library by Quaternius (CC0 1.0). Do not change it by hand.\nexport const BONES = ${JSON.stringify(Object.keys(BONES))}\nexport const FINGERS = ${JSON.stringify(fingers)}\nexport const STRIDES = ${JSON.stringify(out, null, 1)}\n`,
)
