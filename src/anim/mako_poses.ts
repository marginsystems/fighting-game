import type { Pose } from './pose.ts'

export const CHAIN_CAST: Pose = {
  root: [0.18, -0.28, 0],
  turn: [40, 34, 0],
  chest: [-6, 14, 0],
  neck: [0, -30, 0],
  aL: [0.98, 4, -30, 60],
  hL: ['claw', 40, 0, 0],
  aR: [0.98, 2, 44, 60],
  hR: ['claw', 40, 0, 0],
  pL: [0.62, -0.16, 16, 0.02, -8, 22],
  pR: [-0.6, 0.2, 50, 0, 60, 16],
}
export const MAKO_GRAB: Pose = {
  root: [0.2, -0.26, 0],
  turn: [14, 28, 0],
  chest: [-22, 12, 0],
  neck: [0, -20, 0],
  aR: [1, 4, 4, 60],
  hR: ['claw', 84, 0, 0],
  aL: [0.9, -4, -20, 60],
  hL: ['claw', 84, 0, 0],
  pL: [0.54, -0.16, 14, 0, 0, 24],
  pR: [-0.44, 0.2, 50, 0, 44, 18],
}
export const MAKO_LAND: Pose = {
  root: [0, -0.32, 0],
  turn: [46, 24, 0],
  chest: [-8, 14, 0],
  aL: [0.84, -6, 8, 60],
  aR: [0.84, -10, 100, 60],
  pL: [0.42, -0.18, 16, 0, 0, 30],
  pR: [-0.38, 0.22, 62, 0, 10, 30],
}
export const MAKO_FALL: Pose = {
  aL: [0.9, 40, 0, 50],
  aR: [0.9, 50, 100, 50],
  kL: [0.8, -60, -10, 20, 20],
  kR: [0.9, -108, 18, 30, 18],
}
export const MAKO_STAGGER: Pose = {
  root: [-0.02, -0.14, 0],
  turn: [56, 10, 3],
  waist: [0, 6, 0],
  chest: [0, 12, 2],
  neck: [0, 4, 0],
  head: [24, 24, 12],
  aL: [0.93, -80, 20, 24],
  hL: ['relax', 30, 0, 0],
  aR: [0.93, -84, 70, 24],
  hR: ['relax', 30, 0, 0],
}
