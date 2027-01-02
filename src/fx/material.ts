import type { Vec3, Chance } from '../math.ts'
import type { Sparks } from './sparks.ts'
import type { Smoke } from './smoke.ts'
import type { Liquid } from './liquid.ts'
import type { Splash } from './splash.ts'
import type { Stones } from './stones.ts'
export const DUSTY: Vec3 = [0.151, 0.141, 0.126],
  SOOT: Vec3 = [0.081, 0.076, 0.069],
  ASH: Vec3 = [0.102, 0.0965, 0.089],
  STEAM: Vec3 = [0.8, 0.84, 0.9],
  SWEATY: Vec3 = [0.22, 0.213, 0.2],
  HIDE: Vec3 = [0.133, 0.117, 0.097],
  LINT: Vec3 = [0.238, 0.229, 0.214],
  GREY: Vec3 = [0.18, 0.182, 0.187],
  PALE: Vec3 = [0.195, 0.186, 0.17],
  RUST: Vec3 = [0.205, 0.158, 0.114],
  SPRAY: Vec3 = [0.235, 0.262, 0.3]
export interface MatterOptions {
  sparks: Sparks
  smoke: Smoke
  liquid: Liquid
  splash: Splash
  stones: Stones
  r: Chance
  few: number
  paved?: string
}
export interface Sole {
  on: boolean
  x: number
  z: number
  dust: number
  fire: number
  wet: number
  sx: number
  sz: number
  way: number
}
export interface Shower {
  fine: number
  long: number
  speed: number
  life: number
  power?: number
}
export interface Floor {
  wet: boolean
  paved?: string
}
export function scatter() {
  const direction: Vec3 = [0, 0, 0]
  return (dx: number, dy: number, a: number, b: number): Vec3 => {
    const c = Math.cos(a),
      s = Math.sin(a),
      u = Math.cos(b) * s,
      w = Math.sin(b) * s
    direction[0] = dx * c - dy * u
    direction[1] = dy * c + dx * u
    direction[2] = w * 0.75
    return direction
  }
}
