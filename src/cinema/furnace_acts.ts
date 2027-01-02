import type { Body, Frame } from './furnace_body.ts'
import { full, spin } from './touch.ts'
import { dirIn, faceTo, frameOf, hold, scale } from './furnace_body.ts'
import { BEAT, heave } from './furnace_beat.ts'
import { add, clamp, nlerp, qmul, qy, smooth } from '../math.ts'

export interface Mood {
  k: number
  lean: number
  chin: number
  sway: number
  twist: number
  open: number
  gaze: number
}
const VIEW = { open: 0.32, gaze: 0.3 }
const CHAIN: [string, number][] = [
  ['root', 0.5],
  ['waist', 0.7],
  ['spine', 0.85],
  ['chest', 1],
]
export function opened(w: Frame, a: number): Frame {
  return a ? frameOf(dirIn(w, Math.cos(a), 0, Math.sin(a))) : w
}
export function trunk(b: Body, w: Frame, o: Mood): void {
  if (o.k <= 0) return
  const face = scale(opened(w, o.open).f, -1),
    neck = b.j('neck'),
    head = b.j('head')
  for (const [n, f] of CHAIN) {
    const i = b.j(n)
    b.set(i, nlerp(b.q[i], qmul(qy(o.twist * f), faceTo(face, o.lean * f, o.sway)), 0.85 * o.k))
  }
  b.set(neck, nlerp(b.q[neck], faceTo(face, o.lean + o.chin * 0.4, o.sway * 0.5), o.k))
  b.set(head, nlerp(b.q[head], qmul(qy(o.twist * 1.5 - o.gaze), faceTo(face, o.lean + o.chin, o.sway)), 0.92 * o.k))
}

export const alive = (t: number): number => 1 - smooth(116, 158, t)
export function kickAt(t: number, s: number): number {
  const beat = t * 0.215 + 0.75 * Math.sin(t * 0.083 + 1.1 + s * 0.6) + s * 2.7,
    power = 0.68 + 0.32 * Math.sin(t * 0.127 + 0.7 + s * 1.9)
  return Math.sin(beat) * power
}
export function mood(t: number): Mood {
  const live = alive(t) * smooth(BEAT.grab, BEAT.grab + 20, t),
    first = t < BEAT.pour,
    ph = t * 0.21,
    swing = first ? -0.06 * Math.sin(clamp((t - BEAT.grab - 6) / 40) * Math.PI) : 0,
    up = first ? smooth(BEAT.grab, BEAT.grab + 24, t) : 0
  return {
    k: smooth(BEAT.grab - 8, BEAT.grab + 4, t),
    lean: 0.08 + swing + 0.02 * Math.sin(ph * 0.7) * live,
    chin: 0.3,
    sway: (0.04 * Math.sin(ph * 0.53 + 1) + 0.025 * Math.sin(ph * 1.17 + 0.4)) * live + 0.03,
    twist: (0.08 * Math.sin(ph * 0.61) + 0.05 * Math.sin(ph * 1.37 + 2)) * live,
    open: VIEW.open * up,
    gaze: VIEW.gaze * up,
  }
}

export function daze(b: Body, w: Frame, t: number): void {
  const k = 1 - smooth(BEAT.grab - 7, BEAT.grab + 3, t)
  if (k <= 0) return
  const roll = 0.16 + 0.1 * Math.sin((t - BEAT.up) * 0.19)
  b.turn(b.j('waist'), spin(w.s, 0.1 * k))
  b.turn(b.j('chest'), spin(w.s, 0.14 * k))
  b.turn(b.j('neck'), qmul(spin(w.f, roll * 0.5 * k), spin(w.s, 0.16 * k)))
  b.turn(b.j('head'), qmul(spin(w.f, roll * k), spin(w.s, 0.26 * k)))
  for (const s of [0, 1]) {
    const l = b.arms[s],
      L = full(l),
      out = s ? -1 : 1,
      to = add(b.p[l.a], dirIn(w, -0.16 * L, -0.93 * L, out * 0.16 * L))
    b.glide(l, to, dirIn(w, 1, 0, out * 0.4), b.q[l.c], 0.75 * k)
  }
}

export function clench(a: Body, w: Frame, t: number): void {
  const k = t < BEAT.pour ? smooth(BEAT.up - 8, BEAT.grab + 14, t) : 1,
    up = t < BEAT.pour ? heave(t) : 1,
    l = a.arms[0],
    L = full(l),
    to = add(a.p[l.a], dirIn(w, (-0.16 - 0.1 * up) * L, -0.74 * L, -0.2 * L)),
    q = hold(a.m.palms[0], dirIn(w, 0.35, -1, 0.1), dirIn(w, 0.15, 0.1, 1))
  a.glide(l, to, dirIn(w, -1, 0.1, -0.35), q, 0.85 * k)
  a.curl(0, 1, k)
}
