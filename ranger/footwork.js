import { transfer,phase } from './neural/predict.js'
// Ranger's in-place boxing steps. The Last Rites match owns travel and facing.
// Foot targets in a CLIP are the balls of the feet. The held ball stays still
// in the world as the step removes the same metres the rules advance.
export const FOOTWORK_SPEED = Object.freeze({ walk: 2.18, back: 1.82, start: 5, dash: 5.6, dashF: 13, backF: 16 })

const clamp = n => Math.max(0,Math.min(1,n))
export const WALK_TICKS=15
// At tick zero the match enters dash without advancing. Following ticks use
// the same velocity envelope as sim/match.js until the fighter is free again.
function travel(forward, quick, ticks) {
  const speed = FOOTWORK_SPEED, x = [0]
  for (let i = 1; i <= ticks; ++i) {
    const t = i / ticks
    let v = forward ? speed.walk : -speed.back
    if (quick && forward) v = speed.dash * (t < .15 ? .5 + t * 3.33 : t < .6 ? 1 : 1 - .88 * ((t - .6) / .4) ** 1.15)
    if (quick && !forward) v = -speed.dash * .92 * Math.min(1, .55 + t * 4) * Math.max(0, 1 - t * 1.15)
    x.push(x.at(-1) + v / 60)
  }
  return x
}

function step(forward, quick) {
  const ticks = quick ? forward ? FOOTWORK_SPEED.dashF : FOOTWORK_SPEED.backF : WALK_TICKS
  const track = travel(forward, quick, ticks), span = track.at(-1)
  const [first,last] = forward ? ['advancelead','advancerear'] : ['retreatrear','retreatlead']
  const torso=forward?'advanceback':'retreatback'
  // Keep both shoes grounded on an exact simulation tick at the transfer,
  // so interpolating two rendered frames never lifts both shoes together.
  // At competitive speed the forward dash spans almost a metre. Divide
  // it at the midpoint of travel so the rear boot can catch up without
  // forcing the solver to drop the pelvis between widely spread legs.
  const middle=quick&&forward?track.findIndex(x=>x>=span/2):ticks
  const keys = track.map((x, tick) => {
    const start=tick<=middle?0:middle, end=tick<=middle?middle:ticks
    const split=start+Math.round((end-start)*(forward?27/57:33/63))
    const u=clamp((tick-start)/(split-start)),v=clamp((tick-split)/(end-split))
    const offset=track[start], length=track[end]-offset
    const a = transfer(first,u,quick), b = transfer(last,v,quick)
    const [down,lag]=phase(torso,tick/ticks)
    const envelope=Math.sin(Math.PI*tick/ticks)
    const drop=.014*down*envelope, sway=lag*envelope
    const lead = forward ? a : b, rear = forward ? b : a
    const lift = s => s === 0 || s === 1 ? 0 : Math.sin(Math.PI * s)
    const l = lift(forward ? u : v), r = lift(forward ? v : u)
    const stride = a - b, compression = stride * stride
    const drive = quick ? 1.25 : 1
    const lean = (forward ? 1 : -1) * drive * stride
    // Stance, hand height and ball locations were fitted to the Ranger's
    // generated jab at its guard frame. Hip and heel changes are authored.
    return [tick, {
      from: 'stance',
      root: [-.110 - .026 * compression, -.114 - .024 * compression * drive + .009 * (l + r) - drop, -.006 + .012 * (l - r)],
      turn: [21 + 4 * (l - r), 4 + 2.4 * lean, 1.4 * (l - r)],
      waist: [2 - 2 * (l - r), 2, 0], chest: [4 - 2 * (l - r), 4 + .9 * lean + 2.5 * sway, -1],
      neck: [-13, -2 * lean, 1], head: [2, 10, 0],
      aL: [.494, 5.7 + 2 * r - 1.6 * sway, 10.4, 20.6], aR: [.549, 2.85 + 2 * l, 10.9, 14.8],
      hL: ['fist', 76.6, 14.4, -1], hR: ['fist', 57.5, 15.5, 9.3],
      pL: [.247 + offset + length * lead - x, -.172, -7, .043 * l * drive, (forward ? 4 : 12) * l, -2],
      pR: [-.304 + offset + length * rear - x, .269, 35, .038 * r * drive, 6 + 14 * compression * drive + 5 * r, 3],
    }]
  })
  // The hand timing and foot timing are already expressed on the same clock.
  return { keys, loop: !quick, flow: 'none' }
}

export const FOOTWORK = {
  walkF: step(true, false), walkB: step(false, false),
  dash: step(true, true), backdash: step(false, true),
}
