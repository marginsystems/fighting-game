import { carLength, coachNames, coachWindows, loneSide, occupied, seatAt, seatDepth } from './coachLayout.ts'
import type { PassengerRig } from './passengerRig.ts'

export type Act =
  'talk' | 'fold' | 'chin' | 'insist' | 'calm' | 'laugh' | 'confide' | 'heed' | 'gaze' | 'doze' | 'muse' | 'watch'
export type Reaction = 'recoil' | 'guard' | 'gasp' | 'peer'

export interface Traveller {
  index: number
  type: number
  car: number
  bay: number
  side: number
  x: number
  z: number
  yaw: number
  size: number
  centre: number
  width: number
  timing: number
  speed: number
  beat: number
  partner: number
  bond: string
  idle: { name: Act }
  reaction: { name: Reaction; time: number }
  dye: [number, number, number]
}

interface Scene {
  bond: string
  acts: [Act, Act]
  cast: [string, string]
}

const scenes: Scene[] = [
  { bond: 'old friends', acts: ['talk', 'fold'], cast: ['ada', 'cole'] },
  { bond: 'colleagues', acts: ['insist', 'calm'], cast: ['walt', 'eli'] },
  { bond: 'sweethearts', acts: ['confide', 'heed'], cast: ['eli', 'june'] },
  { bond: 'father and daughter', acts: ['talk', 'chin'], cast: ['walt', 'june'] },
  { bond: 'travelling companions', acts: ['laugh', 'talk'], cast: ['amos', 'ada'] },
  { bond: 'strangers', acts: ['fold', 'insist'], cast: ['cole', 'amos'] },
  { bond: 'sisters', acts: ['heed', 'confide'], cast: ['june', 'ada'] },
  { bond: 'business partners', acts: ['calm', 'insist'], cast: ['cole', 'walt'] },
  { bond: 'newlyweds', acts: ['talk', 'laugh'], cast: ['amos', 'june'] },
  { bond: 'mentor and pupil', acts: ['chin', 'talk'], cast: ['eli', 'walt'] },
]
const alone: Act[] = ['gaze', 'watch', 'muse', 'doze', 'watch', 'fold', 'gaze']
const order = ['walt', 'june', 'cole', 'amos', 'eli', 'ada', 'amos', 'june', 'walt', 'eli', 'cole', 'ada']
const reactions: Reaction[] = ['guard', 'recoil', 'gasp', 'peer']
const lengths: Record<Reaction, number> = { recoil: 2.1, guard: 2.3, gasp: 2.4, peer: 2.6 }
const dyes: [number, number, number][] = [
  [1, 1, 1],
  [0.72, 0.95, 1.25],
  [1.25, 0.82, 0.78],
  [0.85, 1.12, 0.86],
  [1.1, 1.05, 0.95],
  [0.8, 0.8, 0.85],
]

const heroBay = { car: 1, bay: 6 }

export function seating(rig: PassengerRig): Traveller[] {
  const line: Traveller[] = []
  const find = (name: string, fallback: number) => {
    const i = rig.models.findIndex((m) => m.name === name)
    return i < 0 ? fallback % rig.models.length : i
  }
  let pairs = 1,
    singles = 0
  for (const [car] of coachNames.entries()) {
    for (const slot of coachWindows(car)) {
      const { x, bay, width } = slot
      const many = occupied(car, bay, width)
      if (!many) continue
      const hero = car === heroBay.car && bay === heroBay.bay
      const scene = hero ? scenes[0] : scenes[1 + ((pairs - 1) % (scenes.length - 1))]
      const repeat = Math.floor((pairs - 1) / (scenes.length - 1))
      const first = line.length
      const beat = hero ? 0 : ((car * 7.31 + bay * 3.77) % 11) + 1.3
      const lone = loneSide(car, bay)
      for (let k = 0; k < many; k++) {
        const index = line.length
        const side = many === 2 ? k * 2 - 1 : lone
        const timing = (index * 0.618034 + 0.083) % 1
        const act = many === 2 ? scene.acts[k] : alone[(singles * 3 + car) % alone.length]
        const type = many === 2 ? find(scene.cast[k], index) : find(order[singles % order.length], index)
        const reaction: Reaction = hero ? (k ? 'recoil' : 'gasp') : reactions[(index + car * 3) % 4]
        const open = hero
          ? k
            ? 0.55
            : 0.72
          : act === 'gaze' || act === 'watch'
            ? 0.75
            : act === 'doze'
              ? 0.4
              : 0.5 + 0.16 * timing
        line.push({
          index,
          type,
          car,
          bay,
          side,
          x: x + car * carLength + side * seatAt(car, slot, side),
          z: seatDepth + (many === 2 ? (k ? -0.04 : 0.02) : 0.03 * (timing - 0.5)),
          yaw: -side * (Math.PI / 2 - open),
          size: hero ? 1.06 : 1.03 + 0.05 * ((index * 0.7548) % 1),
          centre: x + car * carLength,
          width,
          timing,
          speed: 0.88 + 0.24 * timing,
          beat,
          partner: many === 2 ? first + 1 - k : -1,
          bond: many === 2 ? scene.bond : 'alone',
          idle: { name: act },
          reaction: { name: reaction, time: lengths[reaction] * (0.9 + 0.2 * timing) },
          dye: hero ? dyes[0] : dyes[(many === 2 ? repeat * (2 + k) : singles) % dyes.length],
        })
      }
      if (many === 2 && !hero) pairs++
      if (many === 1) singles++
    }
  }
  return line
}
