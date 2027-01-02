import { isMesh } from '../geometry.ts'
import type { StageNodes } from './options.ts'
import type { U as Lights } from './shade.ts'
import { clamp } from '../math.ts'
import * as THREE from 'three'
import L from './layout.json' with { type: 'json' }
import D from './furnace.json' with { type: 'json' }

const F = L.furnace,
  LIFT = F.door[1],
  { fight: FIGHT, seams: SEAMS, speed: SPEED, pull: PULL } = D.motion,
  PITCH = D.chain.pitch,
  OVER = D.door.over,
  SWAY = D.door.sway

interface FurnaceControls {
  at: THREE.Vector3
  door: (open: number, seconds?: number) => void
  heat(amount: number): void
  readonly open: number
}
interface Furnace {
  api: FurnaceControls
  readonly fire: { roar: number; open: number }
  update: (dt: number) => void
  reset: () => void
}
export function createFurnace(nodes: StageNodes, U?: Partial<Pick<typeof Lights, 'uDoor' | 'uFireCol'>>): Furnace {
  const keep = (n: THREE.Object3D) => n && { n, y: n.position.y, q: n.quaternion.clone() }
  const door = keep(nodes.furnace_door),
    weight = keep(nodes.furnace_weight),
    shaft = keep(nodes.furnace_shaft)
  const turn = new THREE.Quaternion(),
    X = new THREE.Vector3(1, 0, 0),
    Z = new THREE.Vector3(0, 0, 1)
  const chain = (n: THREE.Object3D, from: number, end: number) => {
    if (!n) return null
    const meshes: { g: THREE.BufferGeometry; one: number }[] = [],
      links = Math.round((from - end) / PITCH)
    n.traverse?.((o) => {
      if (isMesh(o) && o.geometry.index) meshes.push({ g: o.geometry, one: o.geometry.index.count / links })
    })
    return { n, y: n.position.y, meshes, links, from }
  }
  const up = chain(nodes.furnace_chain, D.chain.top, D.chain.doorEnd),
    down = chain(nodes.furnace_chain_b, D.chain.top, D.chain.weightEnd)
  const run = (c: ReturnType<typeof chain>, moved: number, pin: number) => {
    if (!c) return
    const p = PITCH * 2,
      s = ((moved % p) + p) % p,
      n = clamp(Math.floor((c.from + s - pin) / PITCH + 0.5), 1, c.links)
    const k = Math.min(Math.floor(s / PITCH), n - 1)
    c.n.position.y = c.y + s
    for (const m of c.meshes) m.g.setDrawRange(Math.round(k * m.one), Math.round((n - k) * m.one))
  }

  let want: number,
    hot: number,
    wantHot: number,
    pull: number,
    speed: number,
    limit: number,
    force: number,
    y: number,
    v: number,
    tilt: number,
    tiltV: number,
    stuck: boolean,
    time: number
  const at = new THREE.Vector3(...F.at)

  function reset() {
    want = pull = y = FIGHT
    hot = wantHot = 0
    speed = v = tilt = tiltV = 0
    limit = SPEED
    force = PULL
    stuck = true
    time = 0
    show()
  }

  function show() {
    const s = y * LIFT
    if (door) {
      door.n.position.y = door.y + s
      door.n.quaternion.copy(door.q).multiply(turn.setFromAxisAngle(Z, tilt))
    }
    if (weight) weight.n.position.y = weight.y - s
    if (shaft) shaft.n.quaternion.copy(shaft.q).multiply(turn.setFromAxisAngle(X, s / D.wheel.pitch))
    run(up, s, D.door.pin + s)
    run(down, -s, D.weight.pin - s)
    const breath =
        0.55 * Math.sin(time * 2.3) * Math.sin(time * 0.83 + 1) +
        0.3 * Math.sin(time * 6.1 + 2 * Math.sin(time * 1.7)) +
        0.15 * Math.sin(time * 15.7),
      roar = hot * (1 + 0.16 * breath + 0.1 * Math.sin(time * 23) * Math.sin(time * 7.3))
    if (U?.uDoor) U.uDoor.value = (SEAMS + (1 - SEAMS) * clamp(y, 0, OVER)) * (1 + 0.05 * breath + 0.75 * roar)
    if (U?.uFireCol) U.uFireCol.value.set(1, 0.47, 0.155).multiplyScalar(17 * roar)
  }

  function step(h: number) {
    const breath = want === FIGHT ? 0.01 * Math.sin(time * 0.53) + 0.006 * Math.sin(time * 1.31 + 1) : 0,
      gap = want + breath - pull
    const wish = Math.sign(gap) * Math.min(limit, Math.sqrt(1.6 * force * Math.abs(gap)))
    speed += clamp(wish - speed, -force * h, force * h)
    pull += speed * h
    if (Math.abs(gap) < 1e-4 && Math.abs(speed) < 0.01) {
      pull = want + breath
      speed = 0
    }
    const d = pull - y
    if (stuck) {
      if (Math.abs(d) < 0.016) return settle(h)
      stuck = false
      v += Math.sign(d) * 0.16
      tiltV += 0.07 * (Math.sin(time * 91) > 0 ? 1 : -1)
    }
    v += (d * 420 - (v - speed) * 11) * h
    y += v * h
    if (y < 0) {
      y = 0
      if (v < -0.05) tiltV += v * 0.12
      v *= -0.22
    } else if (y > OVER) {
      y = OVER
      v *= -0.25
    }
    if (Math.abs(d) < 0.004 && Math.abs(v) < 0.012 && speed === 0) {
      stuck = true
      v = 0
    }
    settle(h)
  }
  function settle(h: number) {
    tiltV += (-tilt * 260 - tiltV * 6) * h
    tilt = clamp(tilt + tiltV * h, -SWAY, SWAY)
  }

  function update(dt: number) {
    const d = Math.min(dt || 0, 0.1),
      n = Math.ceil(d / 0.005)
    time += d
    hot += (wantHot - hot) * (1 - Math.exp(-3.5 * d))
    for (let i = 0; i < n; i++) step(d / n)
    show()
  }

  const winch = (open: number, seconds = 0) => {
    want = clamp(+open || 0)
    limit = seconds > 0 ? clamp(1.25 / seconds, 0.1, 6) : SPEED
    force = Math.max(PULL, limit * limit * 4)
  }

  reset()
  return {
    api: {
      at,
      door: winch,
      heat(amount: number) {
        wantHot = clamp(+amount || 0)
        if (!wantHot) winch(FIGHT, 2)
      },
      get open() {
        return y
      },
    },
    get fire() {
      return { roar: hot, open: y }
    },
    update,
    reset,
  }
}
