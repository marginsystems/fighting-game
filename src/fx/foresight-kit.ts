import type { Effects } from './context.ts'
import type { Chance } from '../math.ts'
import { chance } from '../math.ts'
import { Glass, sparing } from './foresight-glass.ts'
import { Motes, MOTE, GLINT, CRACK, SPIKE, HAZE, BLADE } from './foresight-motes.ts'
import { FREE, type Bit, type Bits } from './foresight-bits.ts'

export const PLATINUM = [1, 0.93, 0.82],
  GOLD = [1, 0.72, 0.36]

interface Throw {
  n: number
  a: number
  spread: number
  reach: number
  size: number
  hold: number
  tag: number
  life: number
  kick: number
  heat: number
  keep: number
  deep: number
  long: number
  from: number
  wait: number
  drop: number
  align: number
  drag: number
  clumps: number
  quick: number
  late: number
  even: number
  free: number
  form: number
}

const MIX = [0, 1, 2, 4, 5, 1, 0, 2, 5, 4, 5, 2]

const BASE: Throw = {
  n: 20,
  a: 0,
  spread: 0.8,
  reach: 0.6,
  size: 0.07,
  hold: 0.12,
  tag: FREE,
  life: 0.5,
  kick: 4,
  heat: 1.2,
  keep: 0.55,
  deep: 0.6,
  long: 1,
  from: 0.05,
  wait: 0,
  drop: 6,
  align: 1,
  drag: 16,
  clumps: 5,
  quick: 1,
  late: 0,
  even: 0,
  free: 0,
  form: -1,
}

export type Kit = ReturnType<typeof kit>
export const createKit = (ctx: Effects): Kit => kit(ctx)

function kit(ctx: Effects) {
  const r: Chance = chance(90210),
    few = ctx.few,
    spare = sparing(),
    glass = new Glass(ctx.shared, spare, ctx.group, r, Math.round(260 * few)),
    motes = new Motes(ctx.shared, spare, ctx.group, r, Math.round(1200 * few)),
    S = glass.bits,
    M = motes.bits,
    bell = () => (r() + r() + r() - 1.5) / 1.5,
    mood = { thin: 1, free: 0, back: 0, edge: 0 },
    many = (n: number) => Math.max(1, Math.round(n * few * mood.thin)),
    some = (n: number) => Math.max(1, Math.round(n * (0.4 + 0.6 * few) * mood.thin)),
    ca = new Float32Array(12),
    cr = new Float32Array(12),
    cd = new Float32Array(12),
    o: Throw = { ...BASE }

  const behind = (k = 1) => (r() < 0.85 ? -(0.15 + r() * 0.55) * k : (0.1 + r() * 0.25) * k)
  const room = (x: number, dx: number, len: number) => {
    if (!mood.edge || Math.abs(dx) < 0.05) return 1
    const left = (mood.edge - x * Math.sign(dx)) / (Math.abs(dx) * len)
    return Math.min(1, Math.max(0.3, left))
  }

  function aim(p: Partial<Throw>): Throw {
    Object.assign(o, BASE, p)
    for (let i = 0; i < 12; i++) {
      ca[i] = o.a + (r() * 2 - 1) * o.spread
      cr[i] = 0.45 + r() * 0.75
      cd[i] = (bell() * 0.7 - 0.35) * o.deep
    }
    return o
  }
  function pick(b: Bit, x: number, y: number, z: number): number {
    const c = (r() * o.clumps) | 0,
      loose = r() < 0.25,
      a = loose ? o.a + bell() * o.spread * 1.5 : ca[c] + bell() * (0.12 + o.spread * 0.12),
      k = o.even + (1 - o.even) * (loose ? 0.2 + r() * 0.8 : cr[c] * (0.35 + 0.75 * r())),
      dz = loose ? (bell() * 0.7 - 0.3) * o.deep : cd[c] + bell() * 0.25 * o.deep
    b.dx = Math.cos(a)
    b.dy = Math.sin(a)
    b.dz = dz
    const fit = room(x, b.dx, o.reach * k + o.from + 0.01)
    let depth = dz
    if (fit < 1) {
      const side = Math.sign(b.dx),
        pickd = r(),
        up = pickd < 0.35 ? 0.8 + r() * 0.7 : pickd < 0.75 ? 0.05 + r() * 0.7 : -0.25 - r() * 0.6,
        turn = 1 - fit * 0.6,
        nx = side * Math.cos(up),
        ny = Math.sin(up)
      b.dx += (nx - b.dx) * turn
      b.dy += (ny - b.dy) * turn
      depth = dz - (1 - fit) * (0.3 + r() * 0.9)
      b.dz = depth
    }
    const f = o.from * (0.3 + r()) * (0.5 + 0.5 * fit)
    b.x = x + b.dx * f
    b.y = Math.max(0.03, y + b.dy * f)
    b.z = z + depth * f
    b.ox = x
    b.oy = y
    b.oz = z
    b.vx = b.dx
    b.vy = b.dy
    b.vz = depth
    const v = o.kick * (0.4 + r() * 0.9) * (0.6 + k * 0.5) * (0.5 + 0.5 * fit)
    b.kx = b.dx * v
    b.ky = b.dy * v
    b.kz = depth * v
    b.drop = o.drop
    b.wait = o.wait * r() + o.late
    b.quick = o.quick
    b.free = o.free || mood.free
    b.heat = o.heat * (0.75 + r() * 0.3)
    b.keep = o.keep * (0.7 + r() * 0.6)
    return fit < 1 ? (0.5 + 0.65 * r()) * (0.75 + 0.25 * fit) : k
  }
  function launch(bits: Bits, b: Bit, k: number) {
    const hold = o.hold > 0 ? o.hold * (o.tag ? 1 : 0.7 + r() * 0.6) : 0
    if (hold > 0) bits.hang(b, o.reach * k, hold, o.tag, o.drag)
    else {
      b.slip = o.drag * 0.5
      const v = o.reach * k * b.slip * 1.6
      b.vx *= v
      b.vy *= v
      b.vz *= v
      b.kx = b.ky = b.kz = 0
    }
  }
  function shape(b: Bit, long = 1, form = -1) {
    const pickd = r()
    const kind =
      form >= 0 ? form : long > 1.4 && pickd < 0.5 ? (pickd < 0.25 ? 1 : 4) : MIX[Math.floor(r() * MIX.length)]
    b.form = kind
    if (kind === 0) {
      b.wide = 0.5 + r() * 0.25
      b.thick = 0.9 + r() * 0.5
      b.size *= 0.85
    } else if (kind === 1) {
      b.wide = 0.32 + r() * 0.14
      b.thick = 0.9 + r() * 0.4
      b.size *= 1.1
    } else if (kind === 2) {
      b.wide = 0.42 + r() * 0.22
      b.thick = 1 + r() * 0.5
    } else if (kind === 3) {
      b.wide = 0.6 + r() * 0.2
      b.thick = 0.9 + r() * 0.4
      b.size *= 0.68
    } else if (kind === 4) {
      b.wide = 0.26 + r() * 0.14
      b.thick = 0.9 + r() * 0.4
      b.size *= 1.2
    } else {
      b.wide = 0.48 + r() * 0.28
      b.thick = 1 + r() * 0.5
      b.size *= 0.9
    }
    const stretch = Math.sqrt(Math.min(long, 1.8))
    b.wide /= Math.sqrt(stretch)
    b.size *= Math.sqrt(stretch)
    const tone = r()
    b.glass = tone < 0.8 ? 0.85 + r() * 0.15 : 0.45 + r() * 0.25
    const lean = 0.25 + r() * 0.65
    b.turn = (r() < 0.5 ? lean : -lean) + (r() < 0.5 ? 0 : 3.14)
    b.spin = (r() < 0.5 ? -1 : 1) * (2.5 + r() * 6)
    b.tilt = (r() < 0.5 ? -1 : 1) * (0.15 + r() * 0.55)
    b.grow = 0.05
    b.cool = 7
    b.fade = 0.55
  }
  function place(
    x: number,
    y: number,
    z: number,
    tx: number,
    ty: number,
    tz: number,
    size: number,
    hold: number,
    tag: number,
    form = -1,
    drag = 13,
  ): Bit {
    if (mood.edge && Math.abs(tx) > mood.edge - 0.6) {
      const side = Math.sign(tx),
        over = Math.abs(tx) - (mood.edge - 0.6)
      if (r() < 0.6) {
        tx = side * (mood.edge - 0.6) - side * (over * 0.5 + r() * 1.2)
        ty = 1.7 + r() * 0.3
      } else {
        tx = side * (mood.edge - 0.5 - r() * 0.6)
        ty = 0.3 + r() * 0.6
      }
      tz -= r() * 0.5
    }
    ty = Math.max(ty, size + 0.05)
    const dx = tx - x,
      dy = ty - y,
      dz = tz - z,
      l = Math.hypot(dx, dy, dz) || 1e-3,
      b = S.add(x, y, z, dx / l, dy / l, dz / l, size, 0.5)
    S.hang(b, l, hold, tag, drag)
    shape(b, 1, form)
    b.kind = b.form === 1 || b.form === 4 ? 1 : 0
    if (!b.kind) {
      const a = Math.atan2(dy, dx) + bell() * 1.2
      b.dx = Math.cos(a)
      b.dy = Math.sin(a)
    }
    b.dz = bell() * 0.4
    b.kx = (dx / l) * 3
    b.ky = (dy / l) * 3
    b.kz = -0.5
    b.heat = 1.2 + r() * 0.15
    b.keep = 0.75 + r() * 0.2
    b.free = mood.free
    return b
  }
  function shards(x: number, y: number, z: number, p: Partial<Throw>) {
    aim(p)
    const count = some(o.n * 0.36 * (0.8 + 0.2 * room(x, Math.cos(o.a), o.reach + o.from + 0.01))),
      first = (r() * 6) | 0
    for (let i = 0; i < count; i++) {
      const big = i === 0 ? 0.8 + r() * 0.2 : i < count * 0.35 ? 0.4 + r() * 0.35 : r() * 0.35,
        b = S.add(x, y, z, 1, 0, 0, o.size * (0.45 + big * 1.05), o.life * (0.6 + r() * 0.6))
      const k = pick(b, x, y, z) * (1.15 - big * 0.35)
      launch(S, b, k)
      const off = big > 0.3 ? -(0.25 + r() * 0.5) : behind()
      b.z = Math.min(z, 0) + off * 0.7 - mood.back
      if (b.after < 0 && o.hold > 0) b.vz += off * 0.5 * b.drag
      if (big > 0.3) {
        b.vz = Math.min(b.vz, 0)
        b.kz = Math.min(b.kz, 0)
      }
      b.heat = Math.min(b.heat * 1.05, 1.4) * (big > 0.4 ? 1 : 0.92)
      b.keep = Math.min(b.keep * 1.1, 0.95)
      shape(b, o.long, o.form >= 0 ? o.form : o.long > 1.4 && i % 2 ? -1 : MIX[(first + i * 5) % MIX.length])
      b.kind = o.align && (b.form === 1 || b.form === 4 || b.form === 2) ? 1 : 0
      if (!b.kind) {
        const a = Math.atan2(b.dy, b.dx) + bell() * (o.align ? 1.4 : 3)
        b.dx = Math.cos(a)
        b.dy = Math.sin(a)
      }
      b.dz = b.dz * 0.6 + bell() * 0.35
    }
  }
  function dust(x: number, y: number, z: number, p: Partial<Throw>, kind = MOTE, tail = 0.035, power = 1) {
    aim(p)
    for (let i = many(o.n * 0.32); i > 0; i--) {
      const b = M.add(x, y, z, 1, 0, 0, o.size * (0.5 + r() ** 3 * 1.2), o.life * (0.5 + r()))
      launch(M, b, pick(b, x, y, z))
      b.z = Math.min(z, 0.05) + behind(0.7) - mood.back
      b.kind = kind
      b.tail = tail * 0.6 * (0.4 + r() * 1.1)
      b.power = power * (0.5 + r() * 0.85)
      b.heat = Math.min(b.heat * 0.95, 1.35)
      b.fade = 0.6
      b.glass = 0.3 + r() * 0.7
      b.thick = 1
    }
  }
  function spike(
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    dz: number,
    w: number,
    life: number,
    heat = 1.1,
    power = 1,
  ): Bit {
    const b = M.add(x, Math.max(y, 0.03), z, 0, 0, 0, w * 1.0, life * 0.9),
      l = Math.hypot(dx, dy, dz) || 1,
      k = Math.min(0.7, 0.7 / l) * room(x, dx / l, Math.min(l * 0.7, 0.7))
    b.kind = SPIKE
    b.dx = dx * k
    b.dy = Math.max(dy * k, 0.03 - b.y)
    b.dz = dz * k
    b.bend = (r() < 0.5 ? -1 : 1) * (0.03 + r() * 0.07)
    b.drop = 0
    b.heat = Math.min(heat, 1.3)
    b.keep = b.heat * 0.75
    b.power = power * 0.95
    b.grow = Math.min(0.06, life * 0.4)
    b.fade = 0.75
    b.free = mood.free
    return b
  }
  function streak(
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    w: number,
    life: number,
    power = 1,
    bend = 0,
  ): Bit {
    const l = Math.hypot(dx, dy) || 1,
      n = Math.max(1, Math.min(3, Math.round(l / 0.7))),
      curve = bend || (r() < 0.5 ? -1 : 1) * (0.05 + r() * 0.06)
    let px = x,
      py = y,
      a = Math.atan2(dy, dx) - curve * 1.2,
      b = spike(x, y, z, dx, dy, 0, w, life, 1, power)
    for (let i = 0; i < n; i++) {
      const seg = l / n,
        m = n === 1 ? l : seg * (0.55 + r() * 0.3),
        c = Math.cos(a),
        s = Math.sin(a)
      if (i) b = spike(px, py, z, c * m, s * m, 0, w * (1 - i * 0.22), life, 0.75 + r() * 0.3, power * (1 - i * 0.2))
      else {
        const q = Math.min(0.75, 0.7 / m)
        b.dx = c * m * q
        b.dy = Math.max(s * m * q, 0.03 - b.y)
      }
      b.bend = -curve * 0.7
      b.wait = i * 0.03 + r() * 0.02
      px += c * seg
      py += s * seg
      a += curve * 1.6
    }
    return b
  }
  function spikes(
    x: number,
    y: number,
    z: number,
    a: number,
    spread: number,
    n: number,
    len: number,
    w: number,
    life: number,
    power = 1,
  ) {
    const lean = bell() * spread * 0.5
    for (let i = many(n * 0.36); i > 0; i--) {
      const t = a + lean + bell() * spread * 1.6,
        l = len * (0.25 + r() ** 1.8 * 1.2),
        c = Math.cos(t),
        s = Math.sin(t),
        f = len * (0.05 + 0.3 * r())
      const b = spike(
        x + c * f,
        y + s * f,
        z + behind(0.4),
        c * l,
        s * l,
        bell() * l * 0.3,
        w * (0.4 + r() * 1.1),
        life * (0.6 + r() * 0.8),
        0.7 + r() * 0.55,
        power * (0.6 + r() * 0.5),
      )
      b.wait = r() * 0.03
    }
  }
  function blade(x: number, y: number, z: number, a: number, len: number, w: number, life: number, power = 1): Bit {
    const c = Math.cos(a),
      s = Math.sin(a),
      l = len * room(x, c, len),
      b = M.add(x, Math.max(y, 0.04), z, 0, 0, 0, w, life)
    b.kind = BLADE
    b.dx = c * l
    b.dy = Math.max(s * l, 0.04 - b.y)
    b.dz = 0
    b.drop = 0
    b.heat = 1.1
    b.keep = 0.7
    b.power = power
    b.grow = 0.04
    b.fade = 0.6
    b.free = 1
    return b
  }
  function snap(x: number, y: number, z: number, a: number, spread: number, n: number, len: number, k = 1) {
    const count = some(n),
      lean = bell() * spread * 0.4
    for (let i = 0; i < count; i++) {
      const u = count > 1 ? (i + r()) / count - 0.5 : 0,
        t = a + lean + u * 2 * spread + bell() * spread * 0.5,
        main = i % 3 === 1,
        l = len * (main ? 0.75 + r() * 0.3 : 0.3 + r() * 0.35) * (1 - Math.abs(u) * 0.6),
        f = len * (0.1 + r() * (main ? 0.1 : 0.3))
      const b = blade(
        x + Math.cos(t) * f,
        y + Math.sin(t) * f,
        z,
        t,
        l,
        (main ? 0.03 : 0.015 + r() * 0.01) * k,
        (main ? 0.15 : 0.1) + r() * 0.05,
        main ? 1.0 : 0.8,
      )
      b.heat = main ? 1.2 : 0.9 + r() * 0.2
    }
    const g = glint(x, y, z + 0.05, len * 0.8, 0.12, 1.1, a + 0.25)
    g.grow = 0.012
    g.free = 1
  }
  function glint(x: number, y: number, z: number, size: number, life: number, power = 1, turn = 0): Bit {
    const b = M.add(x, y, z, 0, 0, 0, size, life)
    b.kind = GLINT
    b.turn = turn
    b.spin = 0
    b.drop = 0
    b.power = power * 0.95
    b.grow = Math.min(0.04, life * 0.3)
    b.fade = 1
    b.free = 0.7
    return b
  }
  function haze(x: number, y: number, z: number, size: number, life: number, power: number, turn = 0, wide = 0.6): Bit {
    const b = M.add(x, y, z, 0, 0, 0, size, life)
    b.kind = HAZE
    b.turn = turn
    b.spin = 0
    b.wide = wide
    b.drop = 0
    b.power = power * 0.55
    b.heat = 0.6
    b.keep = 0.5
    b.grow = 0.03
    b.fade = 1
    b.free = 0.6
    return b
  }
  function crack(
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    dz: number,
    w: number,
    life: number,
    wait = 0,
    power = 1,
  ): Bit {
    const b = M.add(x, Math.max(y, 0.02), z, 0, 0, 0, w, life)
    b.kind = CRACK
    b.dx = dx
    b.dy = Math.max(dy, 0.02 - b.y)
    b.dz = dz
    b.wide = 0.6
    b.drop = 0
    b.heat = 1.1
    b.keep = 0.6
    b.cool = 6
    b.power = power * 0.75
    b.wait = wait
    b.grow = 0.03
    b.fade = 0.6
    b.free = 0.6
    return b
  }
  function web(
    x: number,
    y: number,
    z: number,
    a: number,
    spread: number,
    arms: number,
    len: number,
    w: number,
    life: number,
    sx = 1,
    sy = 1,
    power = 1,
  ) {
    for (let i = 0; i < arms; i++) {
      let t = a + ((i + r()) / arms - 0.5) * 2 * spread,
        px = x,
        py = y,
        pz = z
      const L = len * (0.4 + r() * 0.8),
        steps = 2 + ((r() * 3) | 0)
      for (let j = 0; j < steps; j++) {
        t += bell() * 0.45
        const l = (L / steps) * (0.6 + r() * 0.8),
          dx = Math.cos(t) * l * sx,
          dy = Math.sin(t) * l * sy,
          dz = bell() * l * 0.4,
          ww = w * (1 - (j / steps) * 0.7)
        crack(px, py, pz, dx, dy, dz, ww, life * (0.7 + r() * 0.5), j * 0.012, power)
        px += dx
        py = Math.max(0.02, py + dy)
        pz += dz
        if (j < steps - 1 && r() < 0.4) {
          const u = t + r.sign() * (0.5 + r() * 0.6),
            m = l * (0.6 + r() * 0.8)
          crack(
            px,
            py,
            pz,
            Math.cos(u) * m * sx,
            Math.sin(u) * m * sy,
            bell() * 0.05,
            ww * 0.6,
            life * 0.8,
            j * 0.012 + 0.015,
            power,
          ).wide = 0.2
        }
      }
    }
  }
  const both = (tag: number, fn: (b: Bit) => void) => {
    S.each(tag, fn)
    M.each(tag, fn)
  }
  function fling(tag: number, dx: number, dy: number, speed: number, out: number, stagger = 0.08, life = 0.6) {
    both(tag, (b) => {
      let ox = b.x - b.ox,
        oy = b.y - b.oy,
        oz = b.z - b.oz
      const l = Math.hypot(ox, oy, oz) || 1
      ox /= l
      oy /= l
      oz /= l
      const v = speed * (0.35 + r() * 0.9),
        w = out * (0.4 + r())
      b.kx = dx * v + ox * w + bell() * speed * 0.25
      b.ky = dy * v + oy * w + bell() * speed * 0.25
      b.kz = Math.min(oz, 0.2) * w - r() * speed * 0.25
      b.hold = b.age + r() * stagger + 1e-4
      b.life = life * (0.5 + r())
      b.heat = Math.max(b.heat, 1.05)
      b.keep = 0.7
      b.tag = FREE
      b.pull = 0
      b.quick = 0.7
      b.free = mood.free
      b.spin *= 1.5
      b.slip = 4
    })
  }
  function settle(tag: number, life = 0.35, drop = 3) {
    both(tag, (b) => {
      b.kx = bell() * 0.4
      b.ky = bell() * 0.3
      b.kz = 0
      b.drop = drop
      b.hold = b.age + r() * 0.15 + 1e-4
      b.life = life * (0.6 + r() * 0.8)
      b.tag = FREE
      b.pull = 0
      b.fade = 0.9
    })
  }
  return {
    ctx,
    r,
    few,
    bell,
    many,
    some,
    room,
    mood,
    spare,
    behind,
    glass,
    motes,
    S,
    M,
    both,
    shape,
    place,
    shards,
    dust,
    spike,
    streak,
    spikes,
    glint,
    blade,
    snap,
    haze,
    crack,
    web,
    fling,
    settle,
  }
}
