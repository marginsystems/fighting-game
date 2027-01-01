import { isMesh } from '../../geometry.ts'
import type { Grove } from './surfaces.ts'
import type { Uniforms } from '../options.ts'
import type { Vector2 } from 'three'
import type { Bone, Vector3 } from 'three'
import * as THREE from 'three'
import { clamp, lerp, smooth } from '../../math.ts'
import { dapple, air } from './dapple.ts'
import { perches } from './offerings.ts'

const { sin, cos, PI, atan2, sqrt, max, floor } = Math
const tau = 2 * PI
const sides = [-1, 1]

interface Joint extends Bone {
  slot: number
  pivot: Vector3
}
type Section = [x: number, y: number, z: number, height: number, width?: number, joint?: Joint]
type Paint = number | ((j: number, u: number, v: number, k: number) => number)
function anatomy(simple: boolean) {
  const bones: Bone[] = [],
    xyz: number[] = [],
    colours: number[] = [],
    faces: number[] = [],
    jointIDs: number[] = [],
    weights: number[] = []
  const paints = new Map<number, THREE.Color>()
  const vector = (row: Section, v: Vector3) => v.set(row[0], row[1], row[2])
  const tangent = new THREE.Vector3(),
    up = new THREE.Vector3(),
    across = new THREE.Vector3()
  function joint(parent?: Joint, x = 0, y = 0, z = 0) {
    const b = Object.assign(new THREE.Bone(), { slot: bones.length, pivot: new THREE.Vector3(x, y, z) })
    bones.push(b)
    if (parent) {
      parent.add(b)
      b.position.copy(b.pivot).sub(parent.pivot)
    }
    return b
  }
  function loft(bone: Joint, rows: Section[], count: number, paint: Paint) {
    const n = simple ? max(4, Math.round(count * 0.61)) : count
    for (let j = 0; j < rows.length; j++) {
      const [x, y, z, h, w = h, link = bone] = rows[j]
      vector(rows[Math.min(j + 1, rows.length - 1)], tangent)
        .sub(vector(rows[max(0, j - 1)], up))
        .normalize()
      if (Math.abs(tangent.y) > 0.95) up.set(1, 0, 0)
      else up.set(0, 1, 0)
      across.crossVectors(tangent, up).normalize()
      up.crossVectors(across, tangent)
      const start = xyz.length / 3
      for (let k = 0; k < n; k++) {
        const a = (tau * k) / n,
          u = cos(a),
          v = sin(a)
        xyz.push(
          x + h * u * up.x + w * v * across.x,
          y + h * u * up.y + w * v * across.y,
          z + h * u * up.z + w * v * across.z,
        )
        const hex = typeof paint === 'number' ? paint : paint(j, u, v, k)
        let c = paints.get(hex)
        if (!c) {
          c = new THREE.Color(hex)
          paints.set(hex, c)
        }
        colours.push(c.r, c.g, c.b)
        jointIDs.push(link.slot, 0, 0, 0)
        weights.push(1, 0, 0, 0)
        if (j) {
          const l = start + k,
            r = start + ((k + 1) % n)
          faces.push(l - n, r - n, l, l, r - n, r)
        }
      }
    }
  }
  function bead(bone: Joint, x: number, y: number, z: number, r: number, colour: number) {
    loft(
      bone,
      [-1, -0.7, 0, 0.7, 1].map((k): Section => [x + r * k, y, z, r * sqrt(1 - k * k)]),
      8,
      colour,
    )
  }
  function eye(bone: Joint, x: number, y: number, z: number, r: number, rim: number) {
    for (const s of sides) {
      bead(bone, x, y, s * z, r, rim)
      bead(bone, x + 0.12 * r, y, s * (z + 0.35 * r), 0.87 * r, 0x151214)
      bead(bone, x + 0.38 * r, y + 0.38 * r, s * (z + 1.05 * r), 0.2 * r, 0xd9ddcb)
    }
  }
  function finish(group: THREE.Group, uniforms: Uniforms) {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3))
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(jointIDs, 4))
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4))
    geo.setIndex(faces)
    geo.computeVertexNormals()
    const material = new THREE.ShaderMaterial({
      uniforms,
      vertexColors: true,
      defines: { SHAFT_STEPS: simple ? 1 : 3 },
      vertexShader,
      fragmentShader,
    })
    const mesh = new THREE.SkinnedMesh(geo, material)
    mesh.name = 'Kingfishers and striped skinks'
    mesh.castShadow = true
    mesh.frustumCulled = false
    mesh.add(...bones.filter((b) => !b.parent))
    mesh.bind(new THREE.Skeleton(bones))
    group.add(mesh)
    return () => {
      mesh.removeFromParent()
      mesh.skeleton.dispose()
      geo.dispose()
      material.dispose()
    }
  }
  return { simple, joint, loft, eye, finish }
}

const vertexShader = `
  #include <common>
  #include <skinning_pars_vertex>
  varying vec3 at, surface, pigment;
  void main() {
    #include <skinbase_vertex>
    #include <beginnormal_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    surface = mat3(modelMatrix) * objectNormal;
    at = (modelMatrix * vec4(transformed,1.)).xyz;
    pigment = color;
    gl_Position = projectionMatrix * viewMatrix * vec4(at,1.);
  }
`
const fragmentShader = `
  ${dapple}
  ${air}
  varying vec3 at, surface, pigment;
  uniform highp sampler3D tHall;
  uniform vec3 uFieldAt[2], uFieldStep[2], uFieldN[2];
  uniform vec2 uWarm;
  vec3 field(float z, vec2 uv) {
    return uWarm.x * texture(tHall,vec3(uv,z)).rgb * vec3(.75,.92,1.1)
         + uWarm.y * texture(tHall,vec3(uv,z+.5)).rgb;
  }
  void main() {
    vec3 n = normalize(surface + vec3(0.,1e-7,0.)), v = normalize(cameraPosition-at);
    vec3 cell = (at + n*.065 - uFieldAt[1])/uFieldStep[1];
    vec3 q = (clamp(cell,vec3(0.),uFieldN[1]-1.)+.5)/uFieldN[1];
    vec3 face = (vec3(0.,2.,4.) + step(n,vec3(0.)) + q.z)/12.;
    vec3 w = n*n;
    vec3 bounce = w.x*field(face.x,q.xy)+w.y*field(face.y,q.xy)+w.z*field(face.z,q.xy);
    float sun = canopy(at) * sunlight;
    float lit = max(0.,dot(n,uGroveSun));
    float rim = pow(1.-clamp(dot(v,n),0.,1.),3.);
    vec3 h = uGroveSun+v;
    float gloss = pow(clamp(dot(n,h)*inversesqrt(max(.0001,dot(h,h))),0.,1.),37.);
    vec3 warm = vec3(1.,.714,.391) * sun;
    float plumage = smoothstep(.2,.68,at.y);
    float mantle = smoothstep(.016,.18,pigment.b-pigment.r);
    vec3 sky = field((2.+q.z)/12.,q.xy);
    vec3 c = pigment * (bounce + 2.674 * warm * lit);
    c += sky * plumage * (.23*pigment + mantle*vec3(.07,.28,.36)*(.13+rim));
    c += warm * (.15 * gloss + .21 * rim * lit);
    gl_FragColor = vec4(atmosphere(c,at),1.);
  }
`

function kingfisher({ joint, loft, eye, simple }: Anatomy, hen: boolean) {
  const base = joint(),
    body = joint(base, 0, 0.082, 0),
    head = joint(body, 0.041, 0.11, 0)
  const tail = joint(body, -0.06, 0.085, 0)
  const blue = hen ? 0x217b84 : 0x15678c,
    bright = hen ? 0x49c6b9 : 0x3dbfd6
  const copper = hen ? 0xd47a37 : 0xea8738,
    dark = 0x9b4925,
    navy = 0x162d39,
    cream = 0xffefd6
  loft(
    body,
    [
      [-0.092, 0.082, 0, 0.006],
      [-0.074, 0.082, 0, 0.018, 0.02],
      [-0.047, 0.081, 0, 0.033, 0.034],
      [-0.028, 0.08, 0, 0.042, 0.041],
      [-0.009, 0.079, 0, 0.047, 0.043],
      [0.013, 0.079, 0, 0.049, 0.044],
      [0.032, 0.082, 0, 0.046, 0.043],
      [0.053, 0.092, 0, 0.039, 0.037],
      [0.065, 0.104, 0, 0.026, 0.028],
      [0.072, 0.119, 0, 0.008],
    ],
    24,
    (j: number, u: number, v, k) => {
      if (u > 0.21) return u > 0.71 ? bright : blue
      if (j > 6 && u < -0.43) return cream
      if (j < 3 || u > -0.18) return dark
      return (3 * j + k) % 4 ? copper : 0xf3a554
    },
  )
  loft(
    head,
    [
      [-0.011, 0.137, 0, 0.002],
      [0.001, 0.135, 0, 0.024, 0.019],
      [0.012, 0.134, 0, 0.033, 0.028],
      [0.024, 0.134, 0, 0.04, 0.035],
      [0.035, 0.134, 0, 0.043, 0.039],
      [0.047, 0.134, 0, 0.044, 0.041],
      [0.059, 0.134, 0, 0.043, 0.04],
      [0.071, 0.134, 0, 0.038, 0.036],
      [0.083, 0.133, 0, 0.031, 0.029],
      [0.092, 0.131, 0, 0.021, 0.022],
      [0.099, 0.13, 0, 0.011, 0.014],
    ],
    28,
    (j: number, u: number, v, k) => {
      if (u > 0.29) return (3 * j + k) % 5 < 2 ? bright : blue
      if (j > 2 && u > -0.05) return navy
      if (u < -0.72 || (j < 4 && u < 0.01)) return cream
      if (j > 3 && j < 8 && u > -0.52) return copper
      return blue
    },
  )
  loft(
    head,
    [
      [0.08, 0.129, 0, 0.014, 0.018],
      [0.098, 0.13, 0, 0.012, 0.013],
      [0.117, 0.129, 0, 0.009, 0.01],
      [0.163, 0.125, 0, 0.004, 0.0035],
      [0.196, 0.12, 0, 0.0003],
    ],
    14,
    (j: number, u: number) => {
      if (u > 0.74) return 0x6b7475
      if (u < -0.34 && hen && j < 3) return 0xd26539
      return u < -0.12 && u > -0.33 ? 0xb1a98e : 0x17191a
    },
  )
  eye(head, 0.075, 0.138, 0.0325, 0.0072, 0x93704a)
  for (let i = -3; i <= 3; i++) {
    const z = i * 0.007,
      y = 0.162 - 0.0016 * i * i
    loft(
      head,
      [
        [-0.029 + 0.001 * i * i, y - 0.011 + 0.005 * sin(i * 5), z, 0.0003],
        [0.009, y, z, 0.006, 0.006],
        [0.043, y + 0.009, z, 0.005],
      ],
      6,
      i % 2 ? blue : bright,
    )
    loft(
      tail,
      [
        [-0.134 + 0.0013 * i * i, 0.087, z * 1.21, 0.001, 0.003],
        [-0.105, 0.087, z, 0.003, 0.005],
        [-0.055, 0.085, z * 0.72, 0.005],
      ],
      6,
      (j: number, u: number) => (u < 0.26 ? navy : j === 2 ? bright : blue),
    )
  }
  const arms: {
    side: number
    shoulder: Bone
    elbow: Bone
    wrist: Bone
    leg: Bone
    fan: { quill: Bone; sweep: number; drop: number }[]
  }[] = []
  for (const side of sides) {
    const z = (v: number) => v * side
    const shoulder = joint(body, 0.022, 0.102, z(0.028)),
      elbow = joint(shoulder, -0.013, 0.102, z(0.075))
    const wrist = joint(elbow, 0.028, 0.102, z(0.129))
    loft(
      shoulder,
      [
        [0.012, 0.102, z(0.021), 0.011, 0.019],
        [0, 0.103, z(0.046), 0.014, 0.023],
        [-0.013, 0.102, z(0.075), 0.012, 0.018, elbow],
        [0.005, 0.107, z(0.102), 0.011, 0.018, elbow],
        [0.028, 0.102, z(0.129), 0.009, 0.015, wrist],
        [0.02, 0.102, z(0.149), 0.004, 0.012, wrist],
      ],
      12,
      (j, u: number, v, k: number) => (j && k % 4 === 2 ? bright : u < -0.34 ? navy : blue),
    )
    const fan: { quill: Bone; sweep: number; drop: number }[] = []
    const featherCount = simple ? 6 : 10
    for (let i = 0; i < featherCount; i++) {
      const f = i / (featherCount - 1),
        x = lerp(0.019, 0.039, f)
      const length = 0.066 + 0.073 * sin(2.33 * f),
        dx = lerp(-0.088, 0.007, f)
      const quill = joint(wrist, x, 0.102, z(0.128))
      fan.push({ quill, sweep: atan2(-dx, length), drop: 0.36 - 0.31 * f })
      loft(
        quill,
        [
          [x, 0.102, z(0.128), 0.004, 0.009],
          [x + 0.45 * dx, 0.1 + 0.003 * f, z(0.128 + 0.48 * length), 0.003, 0.011],
          [x + 0.88 * dx, 0.097, z(0.128 + 0.9 * length), 0.002, 0.008],
          [x + dx, 0.095, z(0.128 + length), 0.0006, 0.002],
        ],
        6,
        (j, u: number) => (!j ? bright : u > 0.2 ? (i % 2 ? 0x395c6e : blue) : navy),
      )
      const row = 0.075 + 0.054 * f,
        root = -0.013 + 0.041 * f
      loft(
        elbow,
        [
          [root, 0.108, z(row), 0.005, 0.008],
          [root - 0.025, 0.104, z(row - 0.015), 0.004, 0.01],
          [root - 0.053, 0.093, z(row - 0.036), 0.001, 0.005],
        ],
        6,
        (j: number, u: number) => (j === 2 ? navy : u > 0.56 ? blue : 0x25495d),
      )
    }
    for (let i = 0; i < (simple ? 4 : 7); i++) {
      const x = 0.015 - 0.007 * i,
        y = 0.108 - 0.003 * i,
        edge = 0.043 - 0.001 * i
      loft(
        body,
        [
          [x - 0.046, y - 0.019, z(edge - 0.012), 0.001],
          [x - 0.04, y - 0.014, z(edge - 0.003), 0.006, 0.004],
          [x - 0.019, y - 0.006, z(edge + 0.003), 0.008, 0.005],
          [x, y, z(edge), 0.005],
        ],
        6,
        (j: number, u: number) => (j === 1 && u > 0.23 ? bright : u < -0.36 ? navy : blue),
      )
    }
    const leg = joint(base, 0.004, 0.046, z(0.009))
    loft(
      leg,
      [
        [0.005, 0.049, z(0.009), 0.005],
        [-0.011, 0.021, z(0.009), 0.0035],
        [0, 0.004, z(0.009), 0.0026],
      ],
      6,
      0xb66234,
    )
    for (const d of [-1, 0, 1]) {
      loft(
        leg,
        [
          [0, 0.004, z(0.009), 0.0025],
          [0.01, 0.002, z(0.009 + 0.004 * d), 0.002],
          [0.017, 0.0005, z(0.009 + 0.006 * d), 0.0006],
        ],
        5,
        0x82401f,
      )
    }
    loft(
      leg,
      [
        [0, 0.004, z(0.009), 0.002],
        [-0.011, 0.002, z(0.011), 0.0017],
        [-0.016, 0.001, z(0.011), 0.0006],
      ],
      5,
      0x82401f,
    )
    arms.push({ side, shoulder, elbow, wrist, leg, fan })
  }
  return { base, body, head, tail, arms }
}

const west = [...perches[0], 0.03]
const east = [...perches[1], -PI - 0.05]
const bank = [...perches[2], -PI - 0.14]
const round = 13.81
function fish(bird: Kingfisher, second: boolean, clock: number) {
  const t = clock % round,
    wait = second ? 0.91 : 0
  const leader = Boolean(floor(clock / round) % 2) === second
  const returning = leader && t > 7
  const start = returning ? bank : leader ? west : east
  const end = returning ? east : leader ? bank : west
  const duration = returning ? 0.97 : leader ? 2.13 : 1.95
  const elapsed = t - (returning ? 8.7 : leader ? 1.84 : 4.91)
  const a = clamp(elapsed / duration)
  const airborne = smooth(0, 0.18, elapsed) * smooth(duration, duration - 0.28, elapsed)
  const open = smooth(-0.12, 0.16, elapsed) * smooth(duration + 0.19, duration - 0.13, elapsed)
  const crouch = smooth(-0.24, -0.06, elapsed) * smooth(0.14, 0, elapsed)
  const travel = a - (0.68 * sin(tau * a)) / tau
  const arch = sin(PI * a),
    dip = returning ? 0 : arch ** 4
  const beat = tau * (clock * (second ? 6.71 : 6.19) + 0.14 * sin(clock * 4))
  const flap = open * (1 - 0.68 * dip)
  const y = lerp(start[1], end[1], travel) + 0.52 * arch - (leader ? 1.36 : 1.21) * dip
  const yaw = lerp(start[3], end[3], smooth(0.82, 1, a))
  const { base, body, head, tail, arms } = bird
  base.position.set(
    lerp(start[0], end[0], travel),
    y - 0.012 * sin(beat) * airborne,
    lerp(start[2], end[2], travel) + (returning ? 0.23 : 1.16) * arch,
  )
  base.rotation.y = yaw + (returning || leader ? -0.27 : 0.27) * sin(tau * a)
  const rest = 0.405 + 0.021 * sin(clock * 3.4 + wait)
  const pitch = lerp(rest, 0.39 * cos(tau * a * 1.43), airborne) - 0.19 * crouch
  body.rotation.set(airborne * 0.24 * sin(tau * a), 0, pitch)
  body.position.y = 0.082 + 0.002 * sin(clock * 5.2 + wait) - 0.013 * crouch
  const search = sin(clock * 2.37 + wait * 4) + 0.5 * sin(clock * 4.6 - wait)
  head.rotation.set(
    0,
    (1 - open) * 0.32 * Math.tanh(4 * search),
    -0.79 * pitch - 0.035 - (1 - open) * 0.19 * smooth(0.1, 0.8, sin(clock * 3.55 + wait)),
    'YZX',
  )
  tail.rotation.z = 0.08 * sin(3.5 * clock + wait) + 0.26 * open - 0.24 * crouch
  for (const { side, shoulder, elbow, wrist, leg, fan } of arms) {
    const tuck = 1 - open
    shoulder.rotation.set(-side * (0.14 * open + 0.93 * flap * sin(beat)), -side * 0.8 * tuck, -0.11 * tuck, 'YXZ')
    elbow.rotation.set(side * 0.12 * open, side * 1.54 * tuck, 0.11 * tuck, 'YXZ')
    wrist.rotation.set(-side * 0.34 * flap * sin(beat - 0.94), -side * 2.4 * tuck, 0, 'YXZ')
    for (const { quill, drop, sweep } of fan) quill.rotation.set(side * drop * tuck, side * sweep * tuck, 0)
    leg.rotation.z = -1.32 * airborne
  }
}

function ledge(group: THREE.Group, x: number, z: number) {
  const mesh = group.getObjectByName('Tumbled walls')
  const geo: THREE.BufferGeometry | undefined = isMesh(mesh) ? mesh.geometry : undefined
  if (!geo?.index) return () => 0
  const p = geo.attributes.position,
    faces = geo.index.array
  const size = 45,
    step = 0.029,
    left = x - 22 * step,
    front = z - 22 * step
  const levels = new Float32Array(size * size)
  for (let i = 0; i < faces.length; i += 3) {
    const a = faces[i],
      b = faces[i + 1],
      c = faces[i + 2]
    const ya = p.getY(a),
      yb = p.getY(b),
      yc = p.getY(c)
    if (max(ya, yb, yc) > 0.095 || max(ya, yb, yc) < 0) continue
    const ax = (p.getX(a) - left) / step,
      bx = (p.getX(b) - left) / step,
      cx = (p.getX(c) - left) / step
    const az = (p.getZ(a) - front) / step,
      bz = (p.getZ(b) - front) / step,
      cz = (p.getZ(c) - front) / step
    const u0 = max(0, Math.ceil(Math.min(ax, bx, cx))),
      u1 = Math.min(size - 1, max(ax, bx, cx))
    const v0 = max(0, Math.ceil(Math.min(az, bz, cz))),
      v1 = Math.min(size - 1, max(az, bz, cz))
    const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az)
    if (u1 < u0 || v1 < v0 || Math.abs(area) < 0.0001) continue
    for (let v = v0; v <= v1; v++)
      for (let u = u0; u <= u1; u++) {
        const j = ((u - ax) * (cz - az) - (v - az) * (cx - ax)) / area
        const k = ((v - az) * (bx - ax) - (u - ax) * (bz - az)) / area
        if (j >= 0 && k >= 0 && j + k <= 1) {
          const index = v * size + u
          levels[index] = max(levels[index], ya + j * (yb - ya) + k * (yc - ya))
        }
      }
  }
  return (a: number, b: number) => {
    const u = clamp((a - left) / step, 0, size - 1.001),
      v = clamp((b - front) / step, 0, size - 1.001)
    const i = floor(v) * size + floor(u)
    return lerp(lerp(levels[i], levels[i + 1], u % 1), lerp(levels[i + size], levels[i + size + 1], u % 1), v % 1)
  }
}

function skink({ joint, loft, eye, simple }: Anatomy, group: THREE.Group, x: number, z: number, young: boolean) {
  const base = joint()
  const back = young ? 0x75673c : 0x806338,
    pale = 0xe3c689,
    stripe = 0x31291d
  const throat = young ? 0xa2b29b : 0xd98b46
  const sections = [
    [-0.326, 0.006, 0.0004],
    [-0.281, 0.007, 0.004],
    [-0.237, 0.009, 0.007],
    [-0.194, 0.014, 0.009],
    [-0.16, 0.017, 0.011],
    [-0.129, 0.022, 0.014],
    [-0.104, 0.025, 0.016],
    [-0.078, 0.027, 0.019],
    [-0.052, 0.028, 0.021],
    [-0.027, 0.029, 0.024],
    [0, 0.028, 0.024],
    [0.027, 0.028, 0.023],
    [0.052, 0.03, 0.02],
    [0.072, 0.033, 0.017],
    [0.087, 0.039, 0.015],
    [0.103, 0.043, 0.019],
    [0.119, 0.046, 0.018],
    [0.137, 0.046, 0.012],
    [0.151, 0.045, 0.006],
    [0.154, 0.045, 0.0006],
  ]
  const spine = sections.slice(0, 16).map(([a, b]) => joint(base, a, b, 0))
  const head = spine[15]
  const rings: Section[] = sections.map(([a, b, r], i) => [a, b, 0, r * 0.84, r, i > 15 ? head : spine[i]])
  loft(base, rings, 28, (j: number, u: number, v, k: number) => {
    if (j < 6 && young) return u > -0.23 ? 0x25677c : 0x62837f
    if (u < -0.44) return j > 12 ? throat : pale
    if (j > 15 && u > 0.2) return back
    if (u > 0.71) return u > 0.985 ? 0xb69756 : back
    if (u > 0.42 || u < -0.24) return pale
    return j % 3 === 0 && k % 2 ? 0x92572b : stripe
  })
  eye(head, 0.121, 0.051, 0.015, 0.0049, 0xb7a057)
  for (const side of sides) {
    loft(
      head,
      [
        [0.105, 0.041, 0.017 * side, 0.0012],
        [0.127, 0.042, 0.016 * side, 0.001],
        [0.149, 0.043, 0.007 * side, 0.0004],
      ],
      5,
      0x423522,
    )
    loft(
      head,
      [
        [0.107, 0.056, 0.013 * side, 0.001],
        [0.12, 0.057, 0.015 * side, 0.002],
        [0.135, 0.054, 0.01 * side, 0.0004],
      ],
      5,
      0xa48c51,
    )
  }
  const limbs: { s: number; d: number; knee: Bone; paw: Bone; i: number }[] = []
  for (const s of sides)
    for (const d of sides) {
      const i = d > 0 ? 12 : 7,
        [a, b] = sections[i]
      const knee = joint(base, a - d * 0.021, 0.021, s * 0.043),
        paw = joint(base, a, 0.005, s * 0.058)
      loft(
        base,
        [
          [a, b, 0.009 * s, 0.01, 0.009, spine[i]],
          [a - d * 0.014, 0.024, s * 0.034, 0.009, 0.008, knee],
          [a - d * 0.021, 0.021, s * 0.043, 0.0067, 0.006, knee],
          [a, 0.005, s * 0.058, 0.004, 0.004, paw],
          [a + 0.012, 0.003, s * 0.061, 0.002, 0.004, paw],
        ],
        10,
        (j, u: number) => (u > 0.35 ? back : u > -0.25 ? stripe : pale),
      )
      for (let digit = -2; digit <= 2; digit++) {
        if (simple && Math.abs(digit) === 2) continue
        const tip = a + 0.035 - 0.004 * Math.abs(digit)
        loft(
          paw,
          [
            [a + 0.007, 0.003, s * 0.061, 0.0014],
            [a + 0.017, 0.002, s * (0.062 + digit * 0.004), 0.0012],
            [tip, 0.0007, s * (0.061 + digit * 0.007), 0.0003],
          ],
          5,
          0x9d7948,
        )
      }
      limbs.push({ s, d, knee, paw, i })
    }
  return {
    base,
    spine,
    limbs,
    sections,
    head,
    x,
    z,
    young,
    height: ledge(group, x, z),
    clock: 0,
    cycle: young ? 6.94 : 8.07,
    from: new THREE.Vector2(),
    to: new THREE.Vector2(),
  }
}

const halfSteps = 10
function heading(a: number) {
  return atan2(0.104 * sin(a), 0.226 * cos(a))
}
function localHeading(step: number, yaw: number) {
  const difference = heading((PI * step) / halfSteps) - yaw
  return atan2(sin(difference), cos(difference))
}
function contact(out: Vector2, step: number, x: number, z: number) {
  const a = (PI * step) / halfSteps,
    yaw = heading(a)
  out.set(0.226 * sin(a) + cos(yaw) * x + sin(yaw) * z, 0.104 * cos(a) - sin(yaw) * x + cos(yaw) * z)
}
function bask(skink: Skink, dt: number, time: number) {
  const { base, spine, limbs, sections, head, height, x, z, cycle, young, from, to } = skink
  skink.clock += dt
  const t = skink.clock % cycle
  const advance = smooth(cycle - 1.47, cycle, t)
  const step = (floor(skink.clock / cycle) + advance) * halfSteps
  const phase = (PI * step) / halfSteps,
    run = sin(PI * advance)
  const yaw = heading(phase),
    c = cos(yaw),
    s = sin(yaw)
  const dx = 0.226 * sin(phase),
    dz = 0.104 * cos(phase),
    h = height(x + dx, z + dz)
  base.position.set(x + dx, h, z + dz)
  base.rotation.y = yaw
  const breath = 0.0018 * sin(4.6 * time + x)
  for (let j = 0; j < spine.length; j++) {
    const [a, b] = sections[j]
    const tail = smooth(-0.07, -0.33, a)
    const wave = run * (0.008 + 0.039 * tail) * sin(tau * step + 30 * a)
    const sway = wave + tail * (0.051 * sin(1.26 * time + 11 * a) + 0.036)
    const rise = height(x + dx + c * a + s * sway, z + dz - s * a + c * sway) - h
    spine[j].position.set(a, b + rise + breath * (1 - tail), sway)
  }
  const look = 0.36 * sin(1.74 * time + (young ? 0.72 : 0)) + 0.14 * sin(4.8 * time)
  head.rotation.set(0, look * (1 - run), 0.04 + 0.19 * smooth(0.05, 0.9, sin(time * 1.29 + x)))
  for (const { paw, knee, i, s: side, d } of limbs) {
    const [a] = sections[i]
    const shift = d === side ? 0.25 : -0.25
    const stride = floor(step + shift) - shift
    const swing = smooth(0.25, 0.75, step - stride)
    contact(from, stride, a, side * 0.058)
    contact(to, stride + 1, a, side * 0.058)
    const u = lerp(from.x, to.x, swing),
      v = lerp(from.y, to.y, swing)
    const lift = sin(PI * swing)
    const px = c * (u - dx) - s * (v - dz),
      pz = s * (u - dx) + c * (v - dz)
    const py = height(x + u, z + v) - h + 0.005 + 0.019 * lift
    paw.position.set(px, py, pz)
    paw.rotation.y = lerp(localHeading(stride, yaw), localHeading(stride + 1, yaw), swing)
    knee.position.set(
      lerp(a, px, 0.48) - d * 0.021,
      lerp(spine[i].position.y, py, 0.47) + 0.005 + 0.007 * lift,
      side * 0.019 + pz * 0.46,
    )
  }
}

interface Wildlife {
  update: (dt: number) => void
  reset: () => void
  dispose: () => void
  startle(): void
}
export function wildlife({ group, uniforms, simple }: Grove): Wildlife {
  const art = anatomy(simple)
  const birds = [kingfisher(art, false), kingfisher(art, true)]
  const skinks = [skink(art, group, 0.02, -1.13, false), skink(art, group, 2.18, -1.12, true)]
  const dispose = art.finish(group, uniforms)
  let time = 0
  function update(dt: number) {
    time += dt
    fish(birds[0], false, time)
    fish(birds[1], true, time)
    for (const animal of skinks) bask(animal, dt, time)
  }
  function reset() {
    time = skinks[0].clock = 0
    skinks[1].clock = 3.17
    update(0)
  }
  reset()
  return {
    update,
    reset,
    dispose,
    startle() {
      for (const animal of skinks) {
        const rest = animal.cycle - (animal.clock % animal.cycle)
        if (rest > 2.35) animal.clock += rest - (animal.young ? 1.59 : 1.74)
      }
    },
  }
}
type Anatomy = ReturnType<typeof anatomy>
type Kingfisher = ReturnType<typeof kingfisher>
type Skink = ReturnType<typeof skink>
