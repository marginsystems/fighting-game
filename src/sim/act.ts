import type { Fighter } from './fighter.ts'
import type { Match } from './match.ts'
import type { FighterState } from './types.ts'
import { clamp, sign } from './scalar.ts'
import { EDGE, IN, SAFE, RISE } from './limits.ts'
import { away } from './fighter.ts'
import { beginMove, runAttack } from './attack.ts'
import { endCombo } from './damage.ts'
import { holds, nextMove, nextGroundMove, wants } from './input.ts'

interface Turn {
  match: Match
  f: Fighter
  o: Fighter
  live: boolean
}
type Act = (turn: Turn) => void

const rest: Act = () => undefined
const halt: Act = ({ f }) => {
  f.vx = 0
}
const ACTS: Record<FighterState, Act> = {
  idle: stand,
  walk: stand,
  crouch: stand,
  dash,
  backdash,
  squat,
  jump,
  land,
  attack: ({ match, f, o, live }) => runAttack(match, f, o, live),
  guard,
  hit: reel,
  wall: hangOnWall,
  down: lie,
  rise,
  daze: halt,
  float: rest,
  held: rest,
  cinema: rest,
}

export function act(match: Match, f: Fighter, o: Fighter): void {
  const live = match.phase === 'fight' || (match.phase === 'daze' && f.side === match.winner)
  ACTS[f.state]({ match, f, o, live })
}

const wayHeld = (f: Fighter): number => (holds(f, 'fwd') ? 1 : holds(f, 'back') ? -1 : 0)

function wayHome(match: Match, f: Fighter): number {
  if (match.phase !== 'between') return 0
  const d = f.home - f.x,
    v = f.state === 'walk' ? f.speed : 0
  return Math.abs(d) < 0.05 + (v * v) / ((120 * f.d.walk) / f.d.start) ? 0 : sign(d) * f.face
}

function tryMove({ match, f }: Turn): boolean {
  const id = nextGroundMove(match, f)
  if (id) beginMove(match, f, id)
  return !!id
}

function stand(turn: Turn): void {
  const { match, f, o, live } = turn
  if (sign(o.x - f.x) !== f.face && Math.abs(o.x - f.x) > 0.05 && !away(o)) f.face = sign(o.x - f.x)
  f.vx = 0
  if (live && leaveStand(turn)) return
  stepToward(f, live ? wayHeld(f) : wayHome(match, f))
}

function leaveStand(turn: Turn): boolean {
  const { match, f } = turn
  if (tryMove(turn)) return true
  if (f.tap && match.beat - f.tapT < 8) {
    const dir = f.tap
    f.tap = 0
    f.go(dir === f.face ? 'dash' : 'backdash')
    match.send('dash', { side: f.side, x: f.x, dir })
    return true
  }
  if (f.input & IN.U) {
    f.go('squat')
    f.jumpX = wayHeld(f)
    return true
  }
  if (!(f.input & IN.D)) return false
  if (f.state !== 'crouch') f.go('crouch')
  return true
}

function stepToward(f: Fighter, way: number): void {
  const want = way > 0 ? f.d.walk : way < 0 ? -f.d.back : 0,
    now = f.state === 'walk' ? f.speed : 0,
    grip = (f.d.walk / f.d.start) * (want * now <= 0 && now ? 1.7 : 1)
  f.speed = now + clamp(want - now, -grip, grip)
  if (Math.abs(f.speed) > 0.02) {
    const dir = sign(f.speed)
    if (f.state !== 'walk' || f.walkDir !== dir) f.go('walk', { walkDir: dir })
    f.vx = f.face * f.speed
  } else if (f.state !== 'idle') f.go('idle')
}

function dash(turn: Turn): void {
  const { f, live } = turn,
    t = f.f / f.d.dashF
  f.vx = f.face * f.d.dash * (t < 0.15 ? 0.5 + t * 3.33 : t < 0.6 ? 1 : 1 - 0.88 * ((t - 0.6) / 0.4) ** 1.15)
  if (live && f.f > 5) {
    const v = f.vx
    if (tryMove(turn)) {
      f.carry = v * 0.55
      return
    }
    if (f.input & IN.U) {
      f.go('squat')
      f.jumpX = 1.25
      return
    }
    if (f.f > 10 && holds(f, 'back')) {
      f.go('idle')
      return
    }
  }
  if (f.f >= f.d.dashF) f.go('idle')
}

function backdash({ f }: Turn): void {
  const t = f.f / f.d.backF
  f.vx = -f.face * f.d.dash * 0.92 * Math.min(1, 0.55 + t * 4) * Math.max(0, 1 - t * 1.15)
  if (f.f < 9) f.invincible = 1
  if (f.f >= f.d.backF) f.go('idle')
}

function squat({ match, f }: Turn): void {
  f.vx = 0
  if (f.f < 4) return
  const wall = f.y > 0
  f.go('jump')
  f.vy = f.d.jump * (wall ? 0.9 : 1)
  f.vx = f.jumpX * f.d.drift * f.face
  f.y = Math.max(f.y, 0.01)
  f.top = f.y
  if (!wall) {
    f.used = {}
    f.kicked = false
  }
  match.send('jump', { side: f.side, x: f.x, wall })
}

function jump({ match, f, live }: Turn): void {
  if (!live) return
  const id = nextMove(match, f, (d) => !!d.air && !f.used[d.clip])
  if (id) {
    beginMove(match, f, id)
    return
  }
  const off = f.x > 0 ? -1 : 1,
    tapped = match.beat - f.taps[off > 0 ? 1 : 0] < 8
  if (!tapped || !f.d.wallJump || f.kicked || f.y <= 0.45 || Math.abs(f.x) < EDGE - 0.02) return
  f.go('squat', { f: 1, kicked: true, jumpX: off * f.face * 1.2 })
  f.vy = 0
}

function land({ f }: Turn): void {
  f.vx = 0
  if (f.f < f.lag) return
  f.go('idle')
  f.lag = 0
}

function guard({ match, f, live }: Turn): void {
  f.vx *= 0.84
  if (live && f.meter >= 1 && wants(f, 'T')) {
    f.buf.length = 0
    f.press = 'T'
    f.easy = false
    beginMove(match, f, 'dS+')
    return
  }
  if (--f.stun > 0) return
  f.go(f.input & IN.D ? 'crouch' : 'idle')
  f.safe = SAFE
}

function reel({ match, f, o }: Turn): void {
  f.vx *= 0.86
  if (--f.stun > 0) return
  endCombo(match, o)
  f.go(f.beaten ? 'daze' : 'idle')
  f.safe = SAFE
}

function hangOnWall({ f }: Turn): void {
  f.vx = 0
  f.vy = 0
  if (f.f <= 16) return
  f.go('float')
  f.vy = f.vy0 = 2.2
  f.top = f.y
  f.vx = -f.hitDir * 1.1
  f.off = true
}

function lie({ match, f, o }: Turn): void {
  f.vx *= 0.8
  if (f.dead) return
  const base = f.kick ? 28 : 22,
    hurries = f.input & (IN.U | IN.A | IN.B | IN.C | IN.S),
    need = f.beaten ? 44 : hurries ? 14 : f.input & IN.D ? base + 14 : base
  if (f.f < need) return
  f.go('rise')
  f.invincible = RISE + 6
  endCombo(match, o)
}

function rise({ f }: Turn): void {
  f.vx = 0
  f.invincible = 3
  if (f.f < RISE) return
  f.go(f.beaten ? 'daze' : 'idle')
  f.safe = SAFE + 2
}
