import type { StageNodes } from './options.ts'
import { clamp, smoother } from '../math.ts'
import * as THREE from 'three'
import L from './layout.json' with { type: 'json' }
import D from './crane.json' with { type: 'json' }

const PARK = L.crane.park,
  G = 9.81,
  SIDES = 7,
  ROPE = D.rope.r,
  TOP = D.rope.top,
  BLOCK = D.rope.block,
  R = D.range
const { most: MOST, part: PART, lag: LAG, calm: CALM } = D.swing

interface CraneControls {
  hook: THREE.Vector3
  move: (x: number, y: number, z?: number, seconds?: number) => void
  park(seconds?: number): void
  sway(x?: number, z?: number): number
  readonly moving: boolean
}
interface Crane {
  api: CraneControls
  group: THREE.Group
  update: (dt: number) => void
  reset: () => void
  dispose(): void
  shake(power?: number): void
}
export function createCrane(
  nodes: StageNodes,
  _uniforms?: object | null,
  { material }: { material?: THREE.Material } = {},
): Crane {
  const trolley = nodes.crane_trolley,
    block = nodes.crane_hook,
    bridge = nodes.crane_bridge,
    group = new THREE.Group()
  group.name = 'crane ropes'
  const railY = trolley ? trolley.position.y : D.trolley.y,
    pivotY = railY + TOP[0][1],
    bridgeZ = bridge ? bridge.position.z : PARK[2]

  const count = 4 * 2 * (SIDES + 1),
    pos = new Float32Array(count * 3),
    nor = new Float32Array(count * 3),
    uv = new Float32Array(count * 2),
    col = new Uint8Array(count * 4),
    ao = new Uint8Array(count).fill(215),
    edge = new Int16Array(count * 4),
    index: number[] = []
  for (let r = 0; r < 4; r++)
    for (let e = 0; e < 2; e++)
      for (let i = 0; i <= SIDES; i++) {
        const k = (r * 2 + e) * (SIDES + 1) + i
        uv[k * 2] = ((i / SIDES) * 0.08 + r * 0.3) * 800
        col[k * 4] = 120
        col[k * 4 + 1] = 90
        edge[k * 4 + 2] = edge[k * 4 + 3] = 27000
        if (e === 0 && i < SIDES) {
          const a = k,
            b = k + SIDES + 1
          index.push(a, b + 1, b, a, a + 1, b + 1)
        }
      }
  const geo = new THREE.BufferGeometry()
  geo.setIndex(index)
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage))
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3).setUsage(THREE.DynamicDrawUsage))
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2).setUsage(THREE.DynamicDrawUsage))
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4, true))
  geo.setAttribute('_edge', new THREE.BufferAttribute(edge, 4, true))
  geo.setAttribute('ao', new THREE.BufferAttribute(ao, 1, true))
  const ropes = new THREE.Mesh(
    geo,
    material || new THREE.MeshStandardMaterial({ color: 0x3a3a3c, roughness: 0.55, metalness: 0.8 }),
  )
  ropes.name = 'crane_ropes'
  ropes.frustumCulled = false
  ropes.castShadow = true
  group.add(ropes)

  const hook = new THREE.Vector3(),
    from = new THREE.Vector3(),
    to = new THREE.Vector3(),
    base = new THREE.Vector3(),
    a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    d = new THREE.Vector3(),
    u = new THREE.Vector3(),
    w = new THREE.Vector3()
  const tilt = new THREE.Quaternion(),
    twistQ = new THREE.Quaternion(),
    rest = block ? block.quaternion.clone() : new THREE.Quaternion(),
    UP = new THREE.Vector3(0, 1, 0),
    dir = new THREE.Vector3()
  let t: number,
    span: number,
    vx: number,
    vz: number,
    ox: number,
    oz: number,
    px: number,
    pz: number,
    twist: number,
    twistV: number,
    bounce: number,
    bounceV: number,
    time: number,
    hum: number

  function drive(h: number) {
    if (span > 0 && t < span) {
      t = Math.min(span, t + h)
      base.lerpVectors(from, to, smoother(t / span))
    } else base.copy(to)
  }

  function step(h: number) {
    const x0 = base.x,
      z0 = base.z,
      len0 = pivotY - base.y
    drive(h)
    const ax = (base.x - x0) / h,
      az = (base.z - z0) / h,
      len = Math.max(0.4, pivotY - base.y),
      k = G / len,
      reel = (len - len0) / h / len
    vx -= (ax - px) * LAG
    vz -= (az - pz) * LAG
    px = ax
    pz = az
    vx += (-k * ox - (CALM + 2 * reel) * vx) * h
    vz += (-k * oz - (CALM + 2 * reel) * vz) * h
    ox += vx * h
    oz += vz * h
    const r = Math.hypot(ox, oz),
      m = Math.min(MOST, len * PART)
    if (r > m) {
      const q = m / r
      ox *= q
      oz *= q
      vx *= 0.4
      vz *= 0.4
    }
    const x1 = clamp(ox, D.reach.x[0] - base.x, D.reach.x[1] - base.x),
      z1 = clamp(oz, D.reach.z[0] - base.z, D.reach.z[1] - base.z)
    if (x1 !== ox) {
      ox = x1
      vx *= -0.2
    }
    if (z1 !== oz) {
      oz = z1
      vz *= -0.2
    }
    twistV += (-twist * 1.7 - twistV * 0.32) * h
    twist += twistV * h
    bounceV += (-bounce * 900 - bounceV * 7) * h
    bounce = clamp(bounce + bounceV * h, -0.03, 0.03)
  }

  function show() {
    const len = Math.max(0.4, pivotY - base.y)
    dir.set(ox, -Math.sqrt(Math.max(len * len - ox * ox - oz * oz, 0.01)), oz).multiplyScalar(1 / len)
    hook.set(base.x, pivotY, base.z).addScaledVector(dir, len + bounce)
    if (trolley) trolley.position.set(base.x, railY, base.z)
    if (bridge) bridge.position.z = bridgeZ + base.z - PARK[2]
    tilt.setFromUnitVectors(UP, d.copy(dir).negate())
    tilt.multiply(twistQ.setFromAxisAngle(UP, twist))
    if (block) {
      block.position.copy(hook)
      block.quaternion.copy(tilt).multiply(rest)
    }
    for (let r = 0; r < 4; r++) {
      const p = TOP[r],
        q = BLOCK[r]
      a.set(base.x + p[0], railY + p[1], base.z + p[2])
      b.set(q[0], q[1], q[2]).applyQuaternion(tilt).add(hook)
      d.subVectors(b, a)
      const l = d.length() || 1
      d.divideScalar(l)
      u.set(1, 0, 0).addScaledVector(d, -d.x).normalize()
      w.crossVectors(d, u)
      const hx = hum * 0.006 * Math.sin(time * 71 + r * 2)
      for (let e = 0; e < 2; e++) {
        const o = e ? b : a
        for (let i = 0; i <= SIDES; i++) {
          const f = (i / SIDES) * 6.28318531,
            c = Math.cos(f),
            s = Math.sin(f),
            n = (r * 2 + e) * (SIDES + 1) + i,
            j = n * 3,
            nx = u.x * c + w.x * s,
            ny = u.y * c + w.y * s,
            nz = u.z * c + w.z * s
          pos[j] = o.x + nx * ROPE + hx * e
          pos[j + 1] = o.y + ny * ROPE
          pos[j + 2] = o.z + nz * ROPE
          nor[j] = nx
          nor[j + 1] = ny
          nor[j + 2] = nz
          uv[n * 2 + 1] = e ? l * 800 : 0
        }
      }
    }
    geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = geo.attributes.uv.needsUpdate = true
  }

  function move(x: number, y: number, z = 0, seconds = 0) {
    from.copy(base)
    to.set(clamp(+x || 0, R.x[0], R.x[1]), clamp(+y || 0, R.y[0], R.y[1]), clamp(+z || 0, R.z[0], R.z[1]))
    const s = from.distanceTo(to)
    span = seconds > 0 ? seconds : clamp(s / 1.6 + 0.5, 0.6, 5)
    t = 0
    if (s < 1e-4) span = 0
  }

  function reset() {
    from.fromArray(PARK)
    to.fromArray(PARK)
    base.fromArray(PARK)
    t = span = vx = vz = ox = oz = px = pz = twist = twistV = bounce = bounceV = time = hum = 0
    twist = 0.1
    show()
  }

  function update(dt: number) {
    const h = Math.min(dt || 0, 0.1),
      n = Math.ceil(h / 0.008)
    time += h
    hum *= Math.exp(-2.2 * h)
    for (let i = 0; i < n; i++) step(h / n)
    vx += Math.sin(time * 0.9) * 0.0035 * h * 60 * 0.1
    twistV += Math.sin(time * 0.37 + 1) * 0.012 * h
    show()
  }

  reset()
  return {
    api: {
      hook,
      move,
      park(seconds = 0) {
        move(PARK[0], PARK[1], PARK[2], seconds)
      },
      sway(x = 0, z = 0) {
        vx += x
        vz += z
        twistV += x * 0.3
        return Math.hypot(ox, oz)
      },
      get moving() {
        return span > 0 && t < span
      },
    },
    group,
    update,
    reset,
    dispose() {
      geo.dispose()
    },
    shake(power = 1) {
      const s = Math.sin(time * 57.3 + 1) >= 0 ? 1 : -1
      bounceV += 0.55 * power
      vx += s * 0.16 * power
      vz += 0.07 * power
      twistV += s * 0.22 * power
      hum = Math.min(1.5, hum + power)
    },
  }
}
