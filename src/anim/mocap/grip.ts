import type { Player } from './player.ts'
import type { Quat, Vec3 } from '../../math.ts'
import { RAD, add, cross, dot, len, mad, mix3, qaxis, qinv, qmul, rot, sub, unit } from '../../math.ts'

export const PUNCH: Record<string, string> = {
  jab: 'LR',
  cross2: 'LR',
  right_hook: 'LR',
  hook_body: 'LR',
  uppercut: 'LR',
  a_uppercut: 'LR',
  a_brutal: 'LR',
  combo_quad: 'LR',
  roar: 'LR',
  win_box: 'LR',
}

export function gripOf(player: Player): Map<number, Quat> {
  const grip = new Map<number, Quat>()
  const { n, fingers, bones, rest } = player,
    q = new Float32Array(n * 4),
    hip = [0, 0, 0],
    best = [0, 0]
  if (!fingers[0].length) return grip
  const home = bones.map((b, i) => (b.up < 0 ? rest[i] : qmul(qinv(rest[b.up]), rest[i])))
  for (const name of [...Object.keys(PUNCH), 'idle_box', 'idle_mma']) {
    const take = player.takes[name]
    if (!take) continue
    for (let f = 0; f < take.n; f += 4) {
      player.sample(take, f, q, hip, false)
      fingers.forEach((list, s) => {
        let sum = 0
        for (const i of list)
          if (!bones[i].name.includes('Thumb')) {
            const h = home[i],
              k = i * 4
            sum +=
              2 * Math.acos(Math.min(1, Math.abs(h[0] * q[k] + h[1] * q[k + 1] + h[2] * q[k + 2] + h[3] * q[k + 3])))
          }
        if (sum > best[s]) {
          best[s] = sum
          for (const i of list) grip.set(i, [q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]])
        }
      })
    }
  }
  let way: Vec3 | null = null
  for (const list of fingers)
    for (const i of list) {
      const g = grip.get(i)
      if (!g) continue
      const thumb = bones[i].name.includes('Thumb'),
        k = Number(bones[i].name.at(-1)),
        d = qmul(g, qinv(home[i])),
        s = d[3] < 0 ? -1 : 1,
        l = Math.hypot(d[0], d[1], d[2]),
        a = (2 * Math.atan2(l, Math.abs(d[3]))) / RAD,
        to = thumb ? (k === 3 ? 58 : 0) : [0, 82, 106, 76][k]
      let u: Vec3 | null = l > 0.02 ? [(d[0] * s) / l, (d[1] * s) / l, (d[2] * s) / l] : null
      if (thumb && k === 3 && a < 40) u = way
      way = u
      if (u && a < to) {
        const h = (to * RAD) / 2,
          r = Math.sin(h)
        grip.set(i, qmul([u[0] * r, u[1] * r, u[2] * r, Math.cos(h)], home[i]))
      }
    }
  for (const s of ['LeftHand', 'RightHand']) {
    const H = player.index.get(s),
      at = (name: string) => {
        const chain: number[] = []
        for (let i = player.index.get(s + name); i !== undefined && i !== H; i = bones[i].up) chain.unshift(i)
        let p: Vec3 = [0, 0, 0],
          r: Quat = [0, 0, 0, 1]
        for (const b of chain) {
          p = add(p, rot(r, player.t[b]))
          r = qmul(r, grip.get(b) || home[b])
        }
        return p
      }
    if (H === undefined || !['Thumb1', 'Thumb4', 'Index1', 'Middle2', 'Middle3'].every((x) => player.index.has(s + x)))
      continue
    const root = player.index.get(s + 'Thumb1')
    if (root === undefined) continue
    const thumb = grip.get(root),
      a = at('Thumb1'),
      m = mix3(at('Middle2'), at('Middle3'), 0.5),
      goal = mad(m, unit(sub(m, mix3([0, 0, 0], at('Index1'), 0.55))), 0.02)
    const x = unit(sub(at('Thumb4'), a)),
      y = unit(sub(goal, a)),
      c = cross(x, y),
      l = len(c),
      w = Math.min(0.95, Math.atan2(l, dot(x, y)))
    if (l > 0.01 && thumb) grip.set(root, qmul(qaxis(...unit(c), w), thumb))
  }
  return grip
}
