import type { Force } from './types.ts'

export const REVISION = 8
export const DT = 1 / 60,
  EDGE = 4.55,
  FAR = 5.1,
  BARS = 3
export const IN = { L: 1, R: 2, U: 4, D: 8, A: 16, B: 32, C: 64, S: 128, T: 256, G: 512, X: 1024, Y: 2048 }

export const BUFFER = 10,
  TAP = 14,
  JUST = 6,
  SAFE = 6,
  CHOOSE = 330,
  RISE = 32

export const NEAR = 0.12,
  DEEP = 0.03,
  LIES = 0.95
export const STATUE = { wide: 0.34, tall: 1.76, over: 0.55, room: 0.84, slide: 0.09 }
export const CRANE = { high: 2.3, tall: 0.9 }

export const EASY = 0.65,
  JUGGLE = 8
export const COST: Record<Force, number> = { light: 1.2, solid: 1.6, lash: 0.4, heavy: 1.8, crush: 2.2 }
const SCALE = [1, 0.95, 0.87, 0.78, 0.69, 0.61, 0.53, 0.46, 0.4, 0.35, 0.31, 0.28]
export const comboScale = (worn: number): number => {
  const i = Math.min(SCALE.length - 1, Math.floor(worn)),
    j = Math.min(SCALE.length - 1, i + 1)
  return SCALE[i] + (SCALE[j] - SCALE[i]) * (worn - Math.floor(worn))
}

export const DRAG = (60 * 0.14) / 0.86,
  HALF = (60 * 0.16) / 0.84 / 2
export const reaches = (fall: number, tall: number): number => fall * Math.sqrt(Math.max(0, 1 - tall / CRANE.high))
