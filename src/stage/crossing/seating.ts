import { carLength, coachNames, coachWindows } from './coachLayout.ts'
import type { PassengerRig, Motion } from './passengerRig.ts'

export type Traveller = {
  index: number
  type: number
  x: number
  z: number
  seat: number
  size: number
  yaw: number
  timing: number
  speed: number
  coat: number
  skin: number
  hair: number
  hat: boolean
  idle: Motion
  reaction: Motion
}

const wear = [0x157879, 0x752027, 0x25486e, 0x9c5626, 0x36473c, 0x643453, 0x184e53, 0xc19459, 0x7c3122]
const skin = [0xe7ad82, 0xa65d38, 0xeda379, 0xbe794c, 0x84452f, 0xcf855a, 0xe8ad80]
const hair = [0x311d18, 0x482716, 0x15171a, 0x732c16, 0x291e18, 0x855639]
const activity = ['talk', 'fold', 'no', 'wave', 'stand', 'talk', 'fold', 'stand', 'no', 'talk', 'stand']
const reactions = ['mouth', 'back', 'ward', 'gasp']

export function seating(rig: PassengerRig): Traveller[] {
  const line: Traveller[] = []
  for (const [car] of coachNames.entries()) {
    for (const { x, bay, width } of coachWindows(car)) {
      const code = bay + car * 13
      if ((bay + 2 * car) % 6 === 3) continue
      const pair = width > 1.23 && [0, 3, 6].includes(code % 8)
      const offset = width > 1.5 ? 0.415 : 0.366
      for (const side of pair ? [-1, 1] : [0]) {
        const index = line.length
        const key = car * 17 + bay * 11 + (side + 1) * 7
        const type = [3, 0, 4, 1, 2, 3, 1, 0, 4, 2, 1, 3, 0][key % 13]
        const pose = pair ? (side === -1 ? 'talk' : 'fold') : activity[(index * 7 + car) % activity.length]
        const timing = (index * 0.618034 + 0.083) % 1
        line.push({
          type,
          index,
          x: x + car * carLength + side * offset + (pair ? 0 : (timing - 0.5) * 0.33),
          z: 0.744 + 0.098 * timing,
          seat: 1.528 + 0.21 * timing + (pair ? side * 0.033 : 0),
          size: rig.models[type].size * (1.005 + timing * 0.117),
          yaw: pair ? -side * 1.075 : [0.11, -1.25, 0.92, -0.74, -0.28, 1.38, -0.98][(code + index * 3) % 7],
          timing,
          speed: 0.84 + 0.29 * timing,
          coat: wear[(car * 2 + 5 * index + (bay >> 1)) % wear.length],
          skin: skin[(index + 3 * code) % skin.length],
          hair: type === 2 ? 0xb2a28b : hair[(index + car) % hair.length],
          hat: (index + car * 3) % 3 === 0 && pose !== 'wave',
          idle: rig.clip(pose),
          reaction: rig.clip(reactions[(index + car) % 4]),
        })
      }
    }
  }
  return line
}
