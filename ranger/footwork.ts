import type { ClipDraft, PoseKey } from '../src/anim/pose.ts'
import { clamp } from '../src/math.ts'
import { transfer, phase } from './neural/predict.ts'

export const FOOTWORK_SPEED = Object.freeze({ walk: 2.18, back: 1.82, start: 5, dash: 5.6, dashF: 13, backF: 16 })

export const WALK_TICKS = 15
function travel(forward: boolean, quick: boolean, ticks: number): number[] {
  const speed = FOOTWORK_SPEED,
    track = [0]
  let x = 0
  for (let i = 1; i <= ticks; ++i) {
    const t = i / ticks
    let v = forward ? speed.walk : -speed.back
    if (quick && forward)
      v = speed.dash * (t < 0.15 ? 0.5 + t * 3.33 : t < 0.6 ? 1 : 1 - 0.88 * ((t - 0.6) / 0.4) ** 1.15)
    if (quick && !forward) v = -speed.dash * 0.92 * Math.min(1, 0.55 + t * 4) * Math.max(0, 1 - t * 1.15)
    x += v / 60
    track.push(x)
  }
  return track
}

function step(forward: boolean, quick: boolean): ClipDraft {
  const ticks = quick ? (forward ? FOOTWORK_SPEED.dashF : FOOTWORK_SPEED.backF) : WALK_TICKS
  const track = travel(forward, quick, ticks),
    span = track[ticks]
  const [first, last] = forward ? (['advancelead', 'advancerear'] as const) : (['retreatrear', 'retreatlead'] as const)
  const torso = forward ? 'advanceback' : 'retreatback'
  const middle = quick && forward ? track.findIndex((x) => x >= span / 2) : ticks
  const keys = track.map((x, tick): PoseKey => {
    const start = tick <= middle ? 0 : middle,
      end = tick <= middle ? middle : ticks
    const split = start + Math.round((end - start) * (forward ? 27 / 57 : 33 / 63))
    const u = clamp((tick - start) / (split - start)),
      v = clamp((tick - split) / (end - split))
    const offset = track[start],
      length = track[end] - offset
    const a = transfer(first, u, quick),
      b = transfer(last, v, quick)
    const [down, lag] = phase(torso, tick / ticks)
    const envelope = Math.sin((Math.PI * tick) / ticks)
    const drop = 0.014 * down * envelope,
      sway = lag * envelope
    const lead = forward ? a : b,
      rear = forward ? b : a
    const lift = (s: number) => (s === 0 || s === 1 ? 0 : Math.sin(Math.PI * s))
    const l = lift(forward ? u : v),
      r = lift(forward ? v : u)
    const stride = a - b,
      compression = stride * stride
    const drive = quick ? 1.25 : 1
    const lean = (forward ? 1 : -1) * drive * stride
    return [
      tick,
      {
        from: 'stance',
        root: [
          -0.11 - 0.026 * compression,
          -0.114 - 0.024 * compression * drive + 0.009 * (l + r) - drop,
          -0.006 + 0.012 * (l - r),
        ],
        turn: [21 + 4 * (l - r), 4 + 2.4 * lean, 1.4 * (l - r)],
        waist: [2 - 2 * (l - r), 2, 0],
        chest: [4 - 2 * (l - r), 4 + 0.9 * lean + 2.5 * sway, -1],
        neck: [-13, -2 * lean, 1],
        head: [2, 10, 0],
        aL: [0.494, 5.7 + 2 * r - 1.6 * sway, 10.4, 20.6],
        aR: [0.549, 2.85 + 2 * l, 10.9, 14.8],
        hL: ['fist', 76.6, 14.4, -1],
        hR: ['fist', 57.5, 15.5, 9.3],
        pL: [0.247 + offset + length * lead - x, -0.172, -7, 0.043 * l * drive, (forward ? 4 : 12) * l, -2],
        pR: [
          -0.304 + offset + length * rear - x,
          0.269,
          35,
          0.038 * r * drive,
          6 + 14 * compression * drive + 5 * r,
          3,
        ],
      },
    ]
  })
  return { keys, loop: !quick, flow: 'none' }
}

export const FOOTWORK = {
  walkF: step(true, false),
  walkB: step(false, false),
  dash: step(true, true),
  backdash: step(false, true),
}
