// From the state of the rules to a clip and a frame. a: how far we are between two steps (0..1).
import { lerp, clamp } from '../math.js'
import { walkDistance } from '../anim/stride.js'

const blend = { idle: 9, walk: 6, crouch: 6, squat: 2, jump: 4, land: 2, dash: 3, backdash: 3, guard: 1.5, hit: 0, float: 0, wall: 1, down: 3, rise: 5, daze: 14, attack: 2.5 }
// A body that flies into the wall: so many steps until it is upright, and so much lower it is drawn then. The rules count the height of a lying body, and the hips of one that stands are that much higher over the same point. So they are level when it hits, and level again when it lets go and lies in the air
export const WALL = 7, UPRIGHT = .7
const HOLD = (f) => f.state + (f.move || '')

// h: { anim, clock, cycle }  f: fighter of the match  df: steps since the last picture
export function choose(h, f, a, df) {
  const t = Math.max(0, lerp(f.pf, f.f, a) - 1), s = f.state; h.clock += df
  const out = { name: 'idle', t, key: s, blend: blend[s] ?? 4, slide: false }
  const distance = walkDistance(h, f, lerp(f.prevX, f.x, a), df)
  switch (s) {
    case 'walk': { const v = (f.walkDir > 0 ? f.d.walk : f.d.back) / 60; h.cycle += distance / v; out.name = f.walkDir > 0 ? 'walkF' : 'walkB'; out.key = out.name; out.t = h.cycle; break }
    case 'crouch': out.name = 'crouchIdle'; out.t = h.clock; break
    case 'squat': out.name = 'squat'; break
    case 'jump': out.name = f.jumpX > 0 ? 'jumpF' : f.jumpX < 0 ? 'jumpB' : 'jumpN'; out.t = rise(f, a); break
    case 'land': out.name = f.hard || f.lag > 8 ? 'landHard' : 'land'; break
    case 'dash': out.name = 'dash'; break
    case 'backdash': out.name = 'backdash'; break
    case 'attack': out.name = f.move; out.key = f.move + f.count; break
    case 'guard': out.name = f.crouched ? 'guardLow' : 'guard'; out.key = 'guard' + f.count; out.slide = true; if (t > 10) out.t = 10; break
    case 'hit': {
      const n = f.crouched ? 'hitCrouch' : f.level === 'low' ? 'hitLow' : (f.level === 'high' ? 'hitHigh' : 'hitMid') + (f.heavy > 1 ? '2' : ''), end = h.anim.clips[n].end, all = f.stunAll || 20
      out.name = n; out.key = 'hit' + f.count; out.slide = true; if (t > 8) out.t = 8 + (t - 8) / Math.max(1, all - 8) * (end - 8); break
    }
    case 'float': {
      out.name = f.kick ? 'floatDown' : f.spun ? 'floatSpin' : 'float'; out.key = 'float' + f.count; const y = lerp(f.prevY, f.y, a)
      out.t = f.vy > 0 ? 50 * (1 - f.vy / Math.max(f.vy0, .5)) : 50 + 50 * (1 - y / Math.max(f.top, .05)); if (f.off) out.t = Math.max(out.t, 46); out.t = clamp(out.t, 0, 100); if (f.kick) out.t = Math.max(out.t, Math.min(100, t * 7)); if (f.off || f.bounced) out.blend = 5
      break
    }
    case 'wall': out.name = 'wall'; break
    case 'down': out.name = 'down'; break
    case 'rise': out.name = 'rise'; break
    case 'daze': out.name = 'daze'; out.t = h.clock; break
    default: out.name = 'idle'; out.key = 'idle'; out.t = h.clock
  }
  return out
}
function rise(f, a) { const v = f.vy, v0 = f.d.jump, y = lerp(f.prevY, f.y, a); return clamp(v > 0 ? 50 * (1 - v / v0) : 50 + 50 * (1 - y / Math.max(f.top, .3)), 0, 100) }
export { HOLD }
