import * as THREE from 'three'
import { clamp, smooth } from '../../math.js'
import { dapple } from './dapple.js'
import { wildlife } from './wildlife.js'

const { sin, cos, exp, PI } = Math
const TAU = 2 * PI

// Everything here stays out of the floor reflection, like the Foundry's rain.
function add(group, name, mesh, order) {
  mesh.name = name
  mesh.renderOrder = order
  mesh.layers.set(3)
  mesh.frustumCulled = false
  group.add(mesh)
  return mesh
}

function material(uniforms, vertexShader, fragmentShader) {
  return new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader, transparent: true,
    depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
  })
}

// Sunlit motes and the much larger, short-lived clouds of dry earth share one
// pass. Neither needs a simulation tick. Size is in metres until projection.
function air(group, uniforms, simple, random) {
  const n = simple ? 160 : 580, count = n + (simple ? 20 : 40)
  const geo = new THREE.BufferGeometry()
  const pos = new THREE.BufferAttribute(new Float32Array(count * 3), 3)
  const motion = new THREE.BufferAttribute(new Float32Array(count * 4), 4)
  geo.setAttribute('position', pos)
  geo.setAttribute('motion', motion)
  for (let i = 0; i < n; i++) {
    pos.setXYZ(i, random() * 15 - 7.5, random() * 4.4, random() * 6.3 - 5.5)
    motion.setXYZW(i, random() * TAU, .08 + random() * .1, .009 + random() * .014, .35 + .55 * random())
  }
  // A negative fourth component marks a puff. Zero marks a free slot.
  const viewport = new THREE.Vector4(), height = { value: 1080 }
  const mat = material({ ...uniforms, height }, `
    ${dapple}
    uniform float height, time, gain;
    attribute vec4 motion;
    varying vec4 tint;
    varying float seed;
    void main() {
      vec3 p = position;
      float diameter = motion.z;
      if (motion.w > 0.) {
        float t = time * motion.y, a = motion.x + 2.3 * t;
        p.x = mod(p.x + t + 7.5, 15.) - 7.5 + .21 * sin(a);
        p.y += .16 * cos(a * 1.3) + .05 * sin(a * 3.);
        p.z += .24 * sin(a * .7);
        float shaft = smoothstep(.24,.94,canopy(p));
        float fade = smoothstep(.08,.48,p.y) * (1. - smoothstep(6.3,7.25,abs(p.x)));
        tint = vec4(vec3(1.28,1.01,.51) * gain, motion.w * fade * shaft);
        seed = -1.;
      } else {
        float age = (time - motion.x) / max(.01, -motion.w);
        if (motion.w == 0. || age < 0. || age >= 1.) {
          gl_Position = vec4(2.,2.,2.,1.);
          gl_PointSize = 1.;
          return;
        }
        float rise = 1. - exp(-2.6 * age);
        p.x += motion.y * rise;
        p.y += diameter * rise * .55;
        diameter *= .38 + age;
        tint = vec4(mix(vec3(.095,.074,.056),vec3(.59,.39,.18),canopy(p)) * gain,
                    .34 * smoothstep(0.,.18,age) * (1. - smoothstep(.2,1.,age)));
        seed = age + 18. * abs(motion.y);
      }
      vec4 view = modelViewMatrix * vec4(p,1.);
      float px = diameter * height * .5 * projectionMatrix[1][1] / max(.1,-view.z);
      tint.a *= smoothstep(.45,1.55,-view.z) * min(1.,px * px * .25);
      gl_PointSize = clamp(px,2.,144.);
      gl_Position = projectionMatrix * view;
      // WebGL clips whole points as soon as their centre crosses the frame.
      vec2 edge = abs(gl_Position.xy) / max(.01,gl_Position.w);
      tint.a *= smoothstep(0.,max(.012,gl_PointSize / height),1. - max(edge.x,edge.y));
    }`, `
    varying vec4 tint;
    varying float seed;
    void main() {
      vec2 q = gl_PointCoord * 2. - 1.;
      if (seed >= 0.) q += .12 * sin(5. * q.yx + seed + sin(q * 10.)) * (1. - smoothstep(.43,1.,dot(q,q)));
      float a = max(0., 1. - dot(q,q));
      gl_FragColor = vec4(tint.rgb, tint.a * a * a);
    }`)
  const mesh = add(group, 'Dust and pollen', new THREE.Points(geo, mat), 1)
  mesh.onBeforeRender = renderer => { renderer.getCurrentViewport(viewport); height.value = viewport.w }
  return {
    puff(x, y, z, dir, power) {
      const t = uniforms.time.value
      for (let i = n; i < count; i++) {
        if (motion.getW(i) && t < motion.getX(i) - motion.getW(i)) continue
        pos.setXYZ(i, x, y, z)
        motion.setXYZW(i, t, dir * power * (.13 + random() * .56), (.15 + random() * .25) * power, -.35 - random() * .57)
        pos.needsUpdate = motion.needsUpdate = true
        break
      }
    },
    reset() { motion.array.fill(0, 4 * n); motion.needsUpdate = true },
    mesh,
  }
}

// Small folded surfaces in local space, with a brightness per vertex. The
// darker underside of a curl or chipped edge turns as the piece tumbles.
function shape() {
  const xyz = [], light = [], indices = []
  function point(x, y, z, k) { xyz.push(x, y, z); return light.push(k) - 1 }
  function quad(a, b, c, d) { indices.push(a, b, c, a, c, d) }
  function geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3))
    g.setAttribute('shade', new THREE.Float32BufferAttribute(light, 1))
    g.setIndex(indices)
    return g
  }
  return { point, quad, geometry }
}

function leaf() {
  const { point, quad, geometry } = shape()
  for (const [x, h, width] of [[-.56,.02,.009],[-.35,0,.012],[-.26,.01,.13],[-.05,.025,.21],[.12,.05,.175],[.29,.07,.11],[.54,.025,0]]) {
    const m = point(x, h, 0, 1.3)
    point(x, h + width * .35, width, .78)
    point(x + width * .14, h + width * .19, -width * .92, .5)
    if (m) { quad(m - 3, m - 2, m + 1, m); quad(m - 3, m, m + 2, m - 1) }
  }
  return geometry()
}

function chip() {
  const { point, quad, geometry } = shape()
  point(-.48, -.2, -.25, .4); point(-.39, .24, -.15, 1.25)
  point(-.34, .18, .29, .85); point(-.5, -.3, .22, .65)
  point(.51, -.12, -.26, .62); point(.37, .32, -.13, 1.3)
  point(.48, .21, .09, 1); point(.2, -.26, .32, .35)
  quad(0, 1, 2, 3); quad(4, 5, 6, 7)
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(i, j, j + 4, i + 4) }
  return geometry()
}

// A starling faces along +X. Body sections from rump to bill, a short fanned
// tail and two swept wings, with the outer flight feathers behind the wrist.
function starling() {
  const { point, quad, geometry } = shape()
  for (const [x, y, r] of [[-.081,.004,.01],[-.035,0,.032],[.016,.002,.034],[.047,.012,.023],[.068,.018,.022],[.083,.019,.011],[.108,.017,.001]]) {
    for (let j = 0; j < 8; j++) {
      const a = j * PI / 4, k = point(x, y + r * cos(a), r * .83 * sin(a), .75 + .25 * cos(a))
      const next = j === 7 ? k - 7 : k + 1
      if (k >= 8) quad(k - 8, next - 8, next, k)
    }
  }
  quad(point(-.05,0,.012,.84), point(-.05,0,-.012,.84), point(-.128,.005,-.023,.68), point(-.137,.007,.022,.8))
  for (const side of [-1, 1]) {
    let last
    for (const [z, front, back] of [[.009,.035,-.064],[.061,.034,-.055],[.115,.05,-.045],[.154,.033,-.054],[.195,-.014,-.063],[.213,-.045,-.055]]) {
      const k = point(front, .009, z * side, 1.18)
      point((front + back) / 2, .016, z * side, .84)
      point(back, .005, z * side, .57)
      if (last !== undefined) { quad(last, last + 1, k + 1, k); quad(last + 1, last + 2, k + 2, k + 1) }
      last = k
    }
  }
  return geometry()
}

// The outer wing lags the shoulder and folds back on the recovery stroke.
const wing = `
  float r = abs(p.z);
  if (r > .028) {
    float beat = pigment.x;
    float shoulder = .19 + .89 * sin(beat);
    float tip = .14 + 1.03 * sin(beat - .71);
    float wrist = min(.115,r), hand = max(0.,r - .115);
    float tuck = .43 * max(0.,cos(beat));
    p.x -= tuck * hand;
    p.y += wrist * sin(shoulder) + hand * sin(tip);
    p.z = sign(p.z) * (wrist * cos(shoulder) + hand * (1. - tuck) * cos(tip));
  }
  vec3 colour = vec3(.073,.085,.087) * (.74 + .26 * shade);
`

// A full pool skips new pieces so every visible one finishes its fade.
function batch(group, uniforms, geo, name, capacity, bird = false) {
  const pigments = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage)
  geo.setAttribute('pigment', pigments)
  const mat = material(uniforms, `
    ${dapple}
    uniform float gain;
    attribute float shade;
    attribute vec4 pigment;
    varying vec4 tint;
    void main() {
      vec3 p = position;
      ${bird ? wing : ''}
      vec4 world = modelMatrix * instanceMatrix * vec4(p,1.);
      ${bird ? '' : `
      float sunlit = canopy(world.xyz) * (.61 + .39 * abs(dot(normalize(instanceMatrix[1].xyz), uGroveSun)));
      vec3 colour = pigment.rgb * shade * mix(vec3(.31,.37,.48),vec3(1.,.94,.78),sunlit);
      `}
      vec4 view = viewMatrix * world;
      tint = vec4(colour * gain, pigment.w * smoothstep(.36,1.24,-view.z));
      gl_Position = projectionMatrix * view;
    }`, `
    varying vec4 tint;
    void main() { gl_FragColor = tint; }`)
  const mesh = add(group, name, new THREE.InstancedMesh(geo, mat, capacity), bird ? -3 : 0)
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mesh.count = 0
  mesh.visible = false
  const active = [], pose = new THREE.Object3D()
  return {
    mesh,
    emit(p) { if (active.length < capacity) active.push(p) },
    reset() { active.length = mesh.count = 0; mesh.visible = false },
    update(dt, animate) {
      let count = 0
      for (let i = active.length - 1; i >= 0; i--) {
        const p = active[i]
        p.age += dt
        if (p.age >= p.life) { active[i] = active[active.length - 1]; active.pop(); continue }
        if (p.age <= 0) continue
        const alpha = animate(p, pose)
        pose.updateMatrix()
        mesh.setMatrixAt(count, pose.matrix)
        pigments.setXYZW(count++, p.r, p.g, p.b, alpha)
      }
      mesh.count = count
      mesh.visible = count > 0
      if (count) mesh.instanceMatrix.needsUpdate = pigments.needsUpdate = true
    },
  }
}

// Branches just in front of the lens. Each twig or blade gets only a
// local patch of blur, leaving the centre of the picture entirely untouched.
function framing(group, uniforms, simple, random) {
  const pos = [], extent = [], uv = [], indices = []
  function blade(x, y, dx, dy, width, phase) {
    const i = pos.length / 3
    for (let j = 0; j < 4; j++) {
      pos.push(x, y, 0)
      extent.push(dx, dy, width, phase)
      uv.push(j & 1, j >> 1)
    }
    indices.push(i, i + 1, i + 2, i + 2, i + 1, i + 3)
  }
  function bough(side, y, dx, dy, n) {
    const x = 1.075 * side
    blade(x, y, dx, dy, -.012, 0)
    for (let i = 0; i < n; i++) {
      const t = .13 + .87 * i / (n - 1)
      const angle = Math.atan2(dy, dx) + (i % 2 ? 1 : -1) * (.55 + .9 * random())
      const size = (.32 - .17 * t) * (.68 + .49 * random())
      blade(x + dx * t, y + dy * t, cos(angle) * size, sin(angle) * size, size * (.125 + random() * .12), random() * TAU)
    }
  }
  bough(-1, -1.035, .39, .265, simple ? 7 : 12)
  bough(1, 1.085, -.29, -.32, simple ? 6 : 10)
  if (!simple) bough(1, -.76, -.21, -.37, 8)
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setAttribute('extent', new THREE.Float32BufferAttribute(extent, 4))
  geo.setIndex(indices)
  const mat = material(uniforms, `
    uniform float time;
    attribute vec4 extent;
    varying vec2 q;
    varying vec4 blade;
    void main() {
      float aspect = clamp(projectionMatrix[0][0] / projectionMatrix[1][1],.39,.81);
      float side = sign(position.x), phase = extent.w;
      vec2 p = position.xy;
      float len = length(extent.xy);
      vec2 axis = extent.xy / len;
      float blur = .023 + .006 * sin(phase);
      q = vec2(mix(-blur,len + blur,uv.x), (uv.y * 2. - 1.) * (abs(extent.z) + 1.5 * blur));
      p += axis * q.x + vec2(-axis.y,axis.x) * q.y;
      p.x = side + (p.x - side) * aspect + .018 * sin(.89 * time + side) - .014 * cameraPosition.x;
      p.y += .012 * cos(.63 * time + side) - .018 * (cameraPosition.y - 1.4);
      if (extent.z > 0.) p.y += q.x * .057 * sin(1.8 * time + phase);
      float alpha = smoothstep(2.8,4.75,cameraPosition.z) * smoothstep(.72,.96,viewMatrix[2][2]);
      blade = vec4(extent.z, len, blur, alpha);
      gl_Position = vec4(p,-.94,1.);
    }`, `
    uniform float gain;
    varying vec2 q;
    varying vec4 blade;
    void main() {
      float t = clamp(q.x / blade.y,0.,1.), f = 4. * t * (1. - t);
      float w = blade.x < 0. ? -blade.x * (1. - .55 * t) : blade.x * f * (1.26 - .64 * t);
      float d = max(abs(q.y + .20 * f * blade.x) - w, max(-q.x,q.x - blade.y));
      float a = 1. - smoothstep(-blade.z,blade.z,d);
      vec3 c = mix(vec3(.009,.019,.011),vec3(.075,.089,.018), f * smoothstep(.15,.33,blade.y));
      gl_FragColor = vec4(c * gain, a * blade.w * .76);
    }`)
  return add(group, 'Near leaves', new THREE.Mesh(geo, mat), 12)
}

// Absolute paths in seconds, including deceleration and the point of first
// contact. A frame held for a blow can resume without missing the floor.
function fly(p, pose) {
  const t = p.age, lift = 1 - exp(-3 * t)
  const beat = p.phase + t * p.rate + lift * 2.5
  pose.position.set(p.x + p.vx * (t - .17 * lift), p.y + p.vy * t + lift * .41 - .016 * sin(beat), p.z - t * 2.1)
  pose.scale.setScalar(p.size)
  pose.rotation.set(.21 * sin(p.phase + t * 3.1), Math.atan2(2.1, p.vx), .65 - lift * .45, 'YZX')
  p.r = beat
  return .87 * smooth(0, .19, t) * smooth(p.life, p.life - .6, t)
}

function tumble(p, pose) {
  const t = Math.min(p.age, p.land), phase = p.phase + t * p.rate
  const y = p.y + p.vy * t - .5 * p.gravity * t * t
  const flutter = p.leaf ? smooth(0, .37, y) : 0
  const travel = (1 - exp(-p.drag * t)) / p.drag
  pose.position.set(
    p.x + p.vx * travel + .19 * flutter * (cos(phase) - cos(p.phase)),
    Math.max(0, y) + p.size * (p.leaf ? .015 : .21 * p.width),
    p.z + p.vz * travel + .08 * flutter * sin(phase * 1.4),
  )
  pose.scale.set(p.size, p.size * p.width, p.size * p.width)
  // Flatten into the closest full turn. Interpolating the accumulated spin
  // back to zero would run every turn backwards just above the ground.
  const settle = smooth(Math.min(.33, p.land * .65), 0, p.land - t)
  pose.rotation.set(phase + settle * p.align, phase * .74, (1 - settle) * .89 * cos(phase * .7), 'YXZ')
  return smooth(0, .09, p.age) * smooth(p.life, p.land, p.age)
}

export function createLife({ simple, group, uniforms, onLanding }) {
  const spring = wildlife({ simple, group, uniforms })
  let seed = 1337
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
  const jitter = () => random() * 2 - 1
  const mist = air(group, uniforms, simple, random)
  const boughs = framing(group, uniforms, simple, random)
  const flock = batch(group, uniforms, starling(), 'Starlings', simple ? 3 : 6, true)
  const litter = batch(group, uniforms, leaf(), 'Falling leaves', simple ? 21 : 48)
  const fragments = batch(group, uniforms, chip(), 'Wood, grit and stone', simple ? 20 : 44)
  const feet = [{}, {}]
  const initial = seed
  let quiet = 0, shed = 0, impact = 0, centre = 0

  function startle() {
    if (quiet > 0) return
    quiet = 7.5
    spring.startle()
    const dir = centre > 0 ? -1 : 1
    for (let i = 0; i < (simple ? 3 : 6); i++) {
      flock.emit({
        x: centre - dir * (1.1 + jitter() * 1.65), y: .79 + random() * .7, z: -4.7 - random() * 1.9,
        vx: dir * (2.4 + 2 * random()), vy: 1.6 + 1.1 * random(), size: .95 + random() * .29,
        age: -.045 - i * .058 - random() * .09, life: 1.72 + random() * .5,
        phase: random() * TAU, rate: TAU * (5.4 + random() * 1.7), g: 0, b: 0,
      })
    }
  }

  function scatter(x, y, z, vx, vy, vz, type, delay = 0) {
    const leaf = type === 'leaf', wood = type === 'wood'
    const tint = leaf ? [.47,.192,.034] : wood ? [.39,.22,.096] : type === 'grit' ? [.105,.057,.027] : [.23,.24,.218]
    const brightness = .68 + random() * .6
    const falling = leaf && y > 1
    const gravity = falling ? .22 : leaf ? 5.3 : 9.81
    const land = (vy + Math.sqrt(vy * vy + 2 * gravity * y)) / gravity
    const length = leaf ? .105 : wood ? .14 : type === 'grit' ? .021 : .068
    const particles = leaf ? litter : fragments
    const phase = random() * TAU, rate = (leaf ? 3.7 : 10) * (.8 + random())
    const end = phase + land * rate, align = TAU * Math.round(end / TAU) - end
    particles.emit({
      x, y, z, vx, vy, vz, leaf, gravity, land, age: -delay, life: land + (leaf ? 1.6 : .38),
      drag: falling ? .13 : leaf ? 1.3 : .32, size: length * (.52 + random() * .72), width: wood ? .18 : .7 + random() * .44,
      phase, rate, align,
      r: tint[0] * brightness, g: tint[1] * brightness, b: tint[2] * brightness,
    })
  }

  function ko() {
    if (shed > 0) return
    shed = 5
    startle()
    for (let i = 0; i < (simple ? 10 : 28); i++) {
      scatter(centre + jitter() * 4.25 - .6, 2.75 + random() * 1.55, .45 - random() * 3.95,
        .32 + .22 * jitter(), -.8 - random() * .73, jitter() * .28, 'leaf', random() * .88)
    }
  }

  function scuff(x, z, power, dir = 0) {
    const n = Math.ceil(power * (simple ? 4 : 9))
    for (let i = 0; i < n; i++) {
      const side = dir || (i % 2 ? 1 : -1)
      const px = x + side * random() * .21, pz = z + jitter() * .16
      if (i % 2 === 0 || n <= 2) mist.puff(px, .025, pz, side, power)
      scatter(px, .01, pz, side * power * (.45 + random() * 1.9), power * (.63 + random() * 1.25),
        power * jitter() * .73, power > .53 && i % 3 === 0 ? 'leaf' : 'grit')
    }
  }

  function wall({ side = 1, y = 1, power = 1 } = {}) {
    const s = side < 0 ? -1 : 1, force = clamp(power / 3, .3, 1)
    startle()
    for (let i = 0; i < (simple ? 9 : 21); i++) {
      const h = Math.max(.1, y + jitter() * .32), z = jitter() * .28
      if (i % 4 === 0) mist.puff(s * 5.02, h, z, -s, force)
      scatter(s * 5.02, h, z, -s * (.59 + random() * 2.9) * force, (.87 + 2.3 * jitter()) * force,
        jitter() * 1.09, i % 3 ? 'stone' : 'wood', random() * .078)
    }
  }

  // The stage is given root positions. Count only travel along the lane,
  // and forget the last stride across a camera cut or a replay seek.
  function stride(p, f) {
    if (!f) { p.seen = false; return }
    const dx = f.x - p.x
    if (!p.seen || Math.abs(dx) > .52) { p.run = 0; p.side = 1; p.air = false }
    else if (f.y > .075) { p.air = true; p.run = 0 }
    else if (f.y <= .018) {
      if (p.air) {
        if (impact <= 0) {
          scuff(f.x, 0, .76)
          onLanding?.({ x: f.x, z: 0, power: .62 })
        }
        p.air = false
      } else {
        p.run += Math.abs(dx)
        if (p.run > .53) {
          p.run -= .53
          p.side *= -1
          scuff(f.x - Math.sign(dx) * .17, p.side * .095, .32, -Math.sign(dx))
        }
      }
    }
    p.x = f.x
    p.seen = true
  }

  return {
    update(dt = 0, real = dt, { fighters = [], flashes = [] } = {}) {
      quiet -= dt; shed -= dt; impact -= dt
      if (fighters.length === 2) centre = (fighters[0].x + fighters[1].x) * .5
      for (let i = 0; i < 2; i++) stride(feet[i], fighters[i])
      for (const f of flashes) if (f?.power > 2.8) startle()
      spring.update(dt)
      flock.update(dt, fly)
      litter.update(dt, tumble)
      fragments.update(dt, tumble)
    },
    slam({ x = 0, z = 0, power = 1 } = {}) {
      impact = .14
      if (power > .78) startle()
      scuff(x, z, clamp(power, .1, 1.35))
    },
    gust({ x = 0, dir = 1, power = 1 } = {}) { scuff(x, 0, clamp(power, .1, 1), Math.sign(dir)) },
    wall,
    crowd(name, amount = 1) {
      if (name === 'gasp' && amount > .59) startle()
      if ((name === 'cheer' || name === 'gasp') && amount === 1) ko()
    },
    ko,
    reset() {
      seed = initial
      quiet = shed = impact = centre = 0
      for (const p of feet) p.seen = false
      spring.reset()
      for (const b of [mist, flock, litter, fragments]) b.reset()
    },
    dispose() {
      spring.dispose()
      for (const mesh of [mist.mesh, flock.mesh, litter.mesh, fragments.mesh, boughs]) {
        mesh.removeFromParent()
        mesh.geometry.dispose()
        mesh.material.dispose()
        mesh.dispose?.()
      }
    },
  }
}
