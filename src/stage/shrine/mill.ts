// @ts-nocheck
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import layout from '../layout.json'
import hammerSize from '../hammer.json'
import { createGears } from '../gears.ts'
import { createHammer } from '../hammer.ts'
import { createFurnace } from '../furnace.ts'
import { createCrane } from '../crane.ts'

const { PI, cos, sin } = Math,
  TAU = 2 * PI
const clamp = THREE.MathUtils.clamp

function frame(parent, name, x = 0, y = 0, z = 0) {
  const g = new THREE.Group()
  g.name = name
  g.position.set(x, y, z)
  parent.add(g)
  return g
}

function weather(g, w, h, shade) {
  const { position: p, normal: n, uv } = g.attributes
  const color = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const age = 0.5 + 0.5 * sin(17 * x + 7 * y + 28 * z)
    const light = shade * (0.79 + 0.15 * n.getY(i) + 0.16 * age)
    color.set([light, light * (0.98 + 0.02 * age), light * (0.91 + 0.09 * age)], i * 3)
    uv.setXY(i, 0.5 * w * uv.getX(i), 0.5 * h * uv.getY(i))
  }
  g.setAttribute('color', new THREE.BufferAttribute(color, 3))
  return g
}

function block(x, y, z, w, h, d, bevel = 0.023, shade = 1) {
  const g = bevel ? new RoundedBoxGeometry(w, h, d, 1, bevel) : new THREE.BoxGeometry(w, h, d)
  return weather(g.translate(x, y, z), Math.max(w, d), h, shade)
}

function pin(x, y, z, r, length, shade = 1, count = 12) {
  return weather(
    new THREE.CylinderGeometry(r, r, length, count).rotateX(PI / 2).translate(x, y, z),
    TAU * r,
    length,
    shade,
  )
}

function turned(x, y, z, section, shade, sides = 12, depth = 1) {
  const g = new THREE.LatheGeometry(
    section.map(([r, h]) => new THREE.Vector2(r, h)),
    sides,
  )
  const circumference = TAU * Math.max(...section.map(([r]) => r))
  return weather(
    g
      .rotateY(PI / sides)
      .scale(1, 1, depth)
      .translate(x, y, z),
    circumference,
    section.at(-1)[1] - section[0][1],
    shade,
  )
}

function eave(x, y, z, w, h, d, sweep, shade = 1) {
  const g = new THREE.BoxGeometry(w, h, d, 16, 1, 2),
    p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const t = (2 * p.getX(i)) / w
    p.setY(i, p.getY(i) + sweep * t ** 4 + 0.021 * sin(t * 4))
  }
  g.computeVertexNormals()
  return weather(g.translate(x, y, z), w, h, shade)
}

function cord(path, radius, shade = 1) {
  const curve = new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(...p)))
  return weather(new THREE.TubeGeometry(curve, 12, radius, 5), curve.getLength(), TAU * radius, shade)
}

function crag(x, y, z, w, h, d, shade = 1) {
  const g = new THREE.IcosahedronGeometry(1, 1),
    p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const a = p.getX(i),
      b = p.getY(i),
      c = p.getZ(i)
    const k = 0.9 + 0.19 * cos(a * 7 + x * 42) * sin(c * 9 + b * 2 + y * 19)
    p.setXYZ(i, x + (a * k + 0.17 * b) * w, y + Math.min(0.72, b * k) * h, z + c * k * d)
  }
  g.computeVertexNormals()
  return weather(g, 2 * w, 2 * h, shade)
}

function parts(parent, material, pieces) {
  const g = mergeGeometries(pieces.map((p) => (p.index ? p.toNonIndexed() : p)))
  const m = new THREE.Mesh(g, material)
  m.receiveShadow = true
  parent.add(m)
  return m
}

function fixed(batches) {
  return (parent, material, pieces) => {
    parent.updateMatrix()
    if (!batches.has(material)) batches.set(material, [])
    const all = batches.get(material)
    for (const p of pieces) all.push(p.applyMatrix4(parent.matrix))
  }
}

function rim({ teeth, module, depth }, simple) {
  const pitch = TAU / teeth,
    r = (teeth * module) / 2
  const shape = new THREE.Shape(),
    bore = new THREE.Path()
  const flank = [
    [-0.34, -0.112],
    [-0.21, 0],
    [-0.1, 0.082],
    [0.1, 0.082],
    [0.21, 0],
    [0.34, -0.112],
  ]
  for (let t = 0; t < teeth; t++)
    for (const [offset, delta] of flank) {
      const a = pitch * (t + offset)
      const x = (r + delta) * cos(a),
        y = (r + delta) * sin(a)
      if (t === 0 && offset === flank[0][0]) shape.moveTo(x, y)
      else shape.lineTo(x, y)
    }
  shape.closePath()
  bore.absarc(0, 0, r * (teeth < 12 ? 0.3 : 0.76), 0, TAU, true)
  shape.holes.push(bore)
  const bevel = simple ? 0 : 0.006
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: depth - 2 * bevel,
    bevelEnabled: !simple,
    bevelSegments: 1,
    bevelThickness: bevel,
    bevelSize: bevel,
    curveSegments: simple ? 14 : 30,
  })
  return weather(g.translate(0, 0, bevel - depth * 0.5), 1, 1, 1.1)
}

function wheels(root, { bark, stone, simple }) {
  const base = frame(root, 'Millrace'),
    nodes = {},
    piers = [],
    supports = []
  const master = layout.gears.list[0]
  for (const wheel of layout.gears.list.slice(0, 2)) {
    const { at, teeth, module, depth, spokes, name } = wheel
    const [x, y, z] = at,
      r = (teeth * module) / 2
    const shaft = (nodes[name] = frame(base, name, ...at))
    if (wheel !== master) {
      const axis = Math.atan2(y - master.at[1], x - master.at[0])
      shaft.rotation.z = axis + PI + (axis * master.teeth - PI) / teeth
    }
    const timberwork = [rim(wheel, simple), pin(0, 0, -0.272, 0.17, 1.42, 0.77)]
    const keys = [pin(0, 0, 0, spokes ? 0.337 : 0.269, depth + 0.12, 0.77, 16)]
    for (let i = 0; i < spokes; i++) {
      const a = (TAU * i) / spokes
      timberwork.push(block(0.435 * r, 0, 0, 0.79 * r, 0.211, depth * 0.65, 0.024).rotateZ(a))
      keys.push(pin(0.821 * r * cos(a), 0.821 * r * sin(a), 0.5 * depth, 0.073, 0.072, 0.87, 8))
    }
    parts(shaft, bark, timberwork)
    parts(shaft, stone, keys)
    piers.push(block(x, 0.06, z - 0.874, 1.18, 1.05, 0.968, 0.06, 0.64))
    supports.push(
      block(x, y * 0.5 + 0.27, z - 0.82, 0.48, y + 0.28, 0.55, 0.026),
      block(x, y, z - 0.573, 0.84, 0.54, 0.256, 0.022, 0.72),
    )
  }
  parts(base, stone, piers)
  parts(base, bark, supports)
  base.visible = false
  return { ...createGears(nodes), group: base }
}

function press(root, { bark, masonry: stone, moss, add, simple }) {
  const [x, y, z] = layout.hammer.at,
    face = y + hammerSize.die + hammerSize.billet
  const gate = frame(root, 'Stamp mill', x, 0, z),
    ram = frame(root, 'hammer_ram', x, face, z)
  const timberwork = [],
    rock = [
      block(0, -0.13, 0, 1.82, 0.72, 1.64, 0.075, 0.52),
      block(0, 0.315, 0, 1.54, 0.216, 1.46, 0.043),
      turned(
        0,
        0,
        0,
        [
          [0.622, 0.414],
          [0.62, 0.54],
          [0.525, 0.648],
          [0.51, 0.911],
          [0.433, 1.05],
          [0.441, 1.145],
          [0.576, 1.219],
          [0.594, 1.356],
        ],
        0.89,
        12,
        1.08,
      ),
      block(0, 1.378, 0, 1.205, 0.154, 1.205, 0.018, 0.55),
      block(0, face - 0.109, 0, 1.14, 0.218, 1.14, 0.026),
    ]
  const cap = []
  for (const side of [-1, 1]) {
    const post = side * 0.821
    rock.push(block(post, 0.351, 0, 0.504, 1.59, 0.947, 0.036, 0.74), block(post, 1.14, 0, 0.562, 0.145, 0.99, 0.042))
    rock.push(
      turned(
        post,
        0,
        0,
        [
          [0.247, 1.16],
          [0.247, 1.43],
          [0.209, 1.539],
          [0.211, 2.359],
          [0.187, 3.88],
          [0.224, 3.935],
          [0.23, 4.381],
          [0.187, 4.738],
        ],
        1.12,
        simple ? 12 : 24,
        1.52,
      ),
    )
    for (const y of [1.28, 1.49, 2.94, 3.11, 3.68]) {
      const r = y < 1.5 ? 0.251 : 0.223
      rock.push(
        turned(
          post,
          y,
          0,
          [
            [r - 0.026, -0.06],
            [r, -0.024],
            [r, 0.018],
            [r - 0.02, 0.036],
            [r - 0.05, 0.05],
          ],
          0.96,
          16,
          1.52,
        ),
      )
    }
    timberwork.push(
      block(side * 0.602, 2.985, 0, 0.055, 2.961, 0.25, 0.012, 0.67),
      eave(0, 4.48, side * 0.36, 3.12, 0.31, 0.276, 0.268, 0.79),
      eave(0, 4.716, side * 0.36, 3.806, 0.22, 0.371, 0.397, 0.63),
      block(0, 0, 0, 0.173, 1.104, 0.283, 0.02, 0.71)
        .rotateZ(-0.73 * side)
        .translate(side * 1.201, 4.088, 0),
      block(post, 4.21, 0, 0.655, 0.186, 0.85, 0.02, 0.8),
      pin(post, 4.471, 0.449, 0.067, 0.21, 0.56),
    )
    cap.push(eave(0, 4.864, side * 0.36, 3.74, 0.124, 0.387, 0.373))
    for (const level of [1.61, 3.36, 3.96]) {
      const r = level < 3.8 ? 0.227 : 0.246
      rock.push(
        turned(
          post,
          level,
          0,
          [
            [r * 0.78, -0.08],
            [r, -0.08],
            [r, -0.041],
            [r * 0.93, 0],
            [r, 0.036],
            [r, 0.09],
            [r * 0.78, 0.091],
          ],
          level === 3.36 ? 0.51 : 1.08,
          10,
          1.52,
        ),
      )
    }
    rock.push(crag(side * 1.17, 0.09, -0.1, 0.513, 0.752, 0.631, 0.65))
    cap.push(crag(side * 1.14, 0.516, -0.084, 0.431, 0.253, 0.533, 0.83))
    for (const height of simple ? [2.33] : [2.25, 2.32, 2.39]) {
      timberwork.push(
        weather(
          new THREE.TorusGeometry(0.223, 0.036, 5, 14)
            .rotateX(1.57 + 0.092 * side)
            .scale(1, 1, 1.51)
            .translate(post, height, 0),
          1.51,
          0.216,
          1.65,
        ),
      )
    }
    const s = side
    cap.push(
      cord(
        [
          [1.263 * s, 4.6, 0.08],
          [1.392 * s, 3.953, 0.342],
          [1.137 * s, 3.646, 0.398],
          [0.85 * s, 3.413, 0.328],
          [0.749 * s, 2.963, 0.309],
        ],
        0.046,
        0.74,
      ),
    )
    if (!simple) {
      for (let i = 0; i < 6; i++) {
        const k = i / 6
        cap.push(crag(s * (1.361 - k * 0.606), 3.93 - 0.694 * k, 0.381, 0.152, 0.137, 0.108, 0.92 + 0.36 * sin(i)))
      }
    }
  }
  add(gate, stone, rock)
  add(gate, bark, timberwork)
  add(gate, moss, cap)
  parts(ram, stone, [
    block(0, 0.092, 0, 1.098, 0.184, 1.132, 0.029, 0.76),
    turned(
      0,
      0,
      0,
      [
        [0.516, 0.158],
        [0.534, 0.214],
        [0.493, 0.243],
        [0.524, 0.303],
        [0.539, 0.544],
        [0.498, 0.618],
        [0.516, 0.713],
        [0.471, 0.749],
        [0.226, 0.853],
        [0, 0.882],
      ],
      0.94,
      12,
      1.067,
    ),
    pin(0, 0.417, 0.51, 0.274, 0.077, 0.48, 24),
    pin(0, 0.417, 0.559, 0.234, 0.048, 1.4, 12),
    pin(0, 0.417, 0.59, 0.178, 0.033, 0.59, 12),
    pin(0, 0.417, 0.617, 0.082, 0.042, 1.4, 6),
  ])
  parts(ram, bark, [block(0, 1.92, 0, 0.264, 2.25, 0.259)])
  const unlit = { uBlockAt: { value: new THREE.Vector3() }, uBlockCol: { value: new THREE.Vector3() } }
  return createHammer({ hammer_ram: ram }, unlit)
}

function sluice(root, { masonry: stone, bark, moss, add }) {
  const gate = frame(root, 'Spring gate', ...layout.furnace.at)
  gate.rotation.y = (layout.furnace.yaw * PI) / 180
  const door = frame(gate, 'furnace_door')
  const rock = [
    block(0, -1.848, -0.051, 3.98, 0.896, 4.63, 0.05, 0.84),
    block(0, -0.262, -2.375, 3.49, 2.876, 0.32, 0.04, 0.39),
    eave(0, 1.319, -1.104, 3.98, 0.486, 2.279, 0.248, 0.75),
    eave(0, 1.64, -1.117, 4.36, 0.21, 2.48, 0.379),
  ]
  const rails = [],
    planks = []
  for (const s of [-1, 1]) {
    rock.push(
      block(1.505 * s, -0.235, -1.101, 0.602, 2.76, 2.26, 0.057, 0.76),
      block(1.505 * s, -0.927, -0.22, 0.778, 0.936, 0.783, 0.038),
    )
    rails.push(block(1.373 * s, 1.07, 0.271, 0.202, 4.919, 0.27), block(1.389 * s, 3.47, 0.273, 0.372, 0.322, 0.416))
    planks.push(block(0, 0.772 * s, 0.335, 2.45, 0.192, 0.174, 0.022, 0.71))
  }
  for (let i = -4; i <= 4; i++)
    planks.push(block(0.27 * i, 0, 0.241, 0.27, 2.109, 0.219, 0.018, 0.9 + 0.11 * sin(71 * i)))
  rails.push(eave(0, 3.661, 0.231, 3.642, 0.235, 0.35, 0.287), eave(0, 3.849, 0.231, 4.126, 0.176, 0.483, 0.428, 0.69))
  add(gate, stone, rock)
  add(gate, moss, [eave(0, 1.764, -1.11, 4.162, 0.127, 2.381, 0.337)])
  add(gate, bark, rails)
  parts(door, bark, planks)
  const cords = parts(
    gate,
    bark,
    [-1, 1].map((s) => block(0.78 * s, -0.5, 0.26, 0.048, 1, 0.048, 0.016, 1.26)),
  )
  cords.position.y = 3.56
  const gateMotion = createFurnace({ furnace_door: door })
  const wind = () => {
    cords.scale.y = cords.position.y - door.position.y - 1
  }
  wind()
  return {
    api: gateMotion.api,
    get fire() {
      return gateMotion.fire
    },
    update(dt) {
      gateMotion.update(dt)
      wind()
    },
    reset() {
      gateMotion.reset()
      wind()
    },
  }
}

function hoist(root, { bark, stone }) {
  const rig = frame(root, 'Hoist'),
    hook = frame(rig, 'crane_hook')
  const path = new THREE.CatmullRomCurve3(
    [
      [0, 0.36],
      [0, 0.17],
      [0.084, 0.058],
      [0.061, -0.101],
      [-0.066, -0.111],
      [-0.093, 0.01],
    ].map(([x, y]) => new THREE.Vector3(x, y, 0)),
  )
  parts(hook, bark, [
    block(0, 0.57, 0, 0.44, 0.51, 0.496, 0.058),
    weather(new THREE.TubeGeometry(path, 18, 0.032, 7), 0.68, 0.209, 0.86),
  ])
  parts(hook, stone, [pin(0, 0.56, 0, 0.169, 0.54, 0.62)])
  const hemp = new THREE.MeshStandardMaterial({ color: 0x745336, roughness: 0.92 })
  const crane = createCrane({ crane_hook: hook }, null, { material: hemp })
  rig.add(crane.group)
  rig.visible = false
  const move = crane.api.move
  crane.api.move = (...args) => {
    rig.visible = true
    move(...args)
  }
  return {
    ...crane,
    group: rig,
    dispose() {
      crane.dispose()
      hemp.dispose()
    },
  }
}

function waterwheel(well, { bark, moss, stone, simple, add }) {
  const x = 1.254,
    y = 0.826
  const rotor = frame(well, 'Spring wheel', x, y, 0)
  const boards = [pin(0, 0, 0, 0.17, 0.528, 0.89, 14)],
    patches = []
  const rim = [
    [0.718, -0.042],
    [0.811, -0.042],
    [0.838, -0.026],
    [0.838, 0.026],
    [0.815, 0.042],
    [0.718, 0.042],
    [0.718, -0.042],
  ]
  for (const s of [-1, 1]) {
    boards.push(
      turned(0, 0, 0, rim, 0.84, simple ? 28 : 48)
        .rotateX(PI / 2)
        .translate(0, 0, 0.176 * s),
    )
    boards.push(pin(0, 0, 0.257 * s, 0.228, 0.064, 0.52))
  }
  for (let i = 0; i < 16; i++) {
    const a = (i * TAU) / 16
    boards.push(block(0.811, 0, 0, 0.192, 0.059, 0.402, simple ? 0 : 0.009, 0.65 + 0.26 * cos(9 * i)).rotateZ(a))
    if (!(i % 2)) {
      boards.push(block(0.445, 0, 0, 0.67, 0.104, 0.3, simple ? 0 : 0.016, 1.08).rotateZ(a))
      boards.push(pin(0.764 * cos(a), 0.764 * sin(a), 0.216, 0.041, 0.052, 1.46, 7))
    }
    if (i % 5 < 2) patches.push(crag(0.773, 0, 0.22, 0.063, 0.092, 0.042, 0.81).rotateZ(a + 0.12))
  }
  parts(rotor, bark, boards)
  parts(rotor, moss, patches)
  add(well, stone, [
    block(x, 0.159, -0.609, 0.602, 0.983, 0.461, 0.053, 0.77),
    block(x, 0.741, -0.591, 0.717, 0.269, 0.479, 0.041, 0.8),
    pin(x, y, -0.242, 0.097, 1.298, 0.49, 12),
  ])
  add(well, bark, [
    block(x, 0.819, -0.496, 0.416, 0.395, 0.28, 0.044, 0.81),
    block(x, 0.426, 0.419, 0.174, 1.209, 0.139, 0.019, 0.76),
    block(x, y, 0.416, 0.323, 0.181, 0.146, 0.018, 0.53),
    pin(x, y, 0.496, 0.072, 0.048, 1.42, 9),
  ])
  return rotor
}

function spring(root, { stone, bark, moss, cliff, boulder, simple, add }) {
  const [x, source, z] = layout.pour.lip,
    end = layout.low + 0.34
  const well = frame(root, 'Spring', x, end, z),
    h = source - end
  const rotor = waterwheel(well, { stone, bark, moss, add, simple })
  const ledges = [
    turned(
      0.53,
      0,
      0,
      [
        [1.594, -0.41],
        [1.606, -0.078],
        [1.532, 0.062],
        [1.474, 0.062],
        [1.44, -0.19],
        [0, -0.19],
      ],
      0.54,
      28,
      0.426,
    ),
    block(0, h - 0.063, -0.68, 0.96, 0.215, 0.81, 0.042, 0.84),
    block(0, h - 0.035, -0.448, 0.63, 0.178, 1.03, 0.048, 0.68),
  ]
  const outcrop = []
  for (const [cx, cy, cz, scale, angle, roll] of [
    [-0.49, 0.71, -1.78, 2.39, 1.68, 0.13],
    [-1.15, 1.98, -1.42, 1.68, -0.71, -0.48],
    [0.48, 1.82, -1.92, 2.09, 1.8, 0.17],
    [-0.45, 2.95, -1.49, 1.52, 1.1, 0.31],
    [-0.76, 3.65, -1.8, 1.19, -1.03, -0.36],
    [0.67, 3.1, -1.6, 1.17, -0.4, -0.21],
    [-1.32, 0.21, -0.41, 1.04, -0.78, 0.39],
    [-0.77, 0.3, -0.44, 0.68, -2.61, 0.18],
    [0.38, 0.26, -0.73, 0.88, -0.61, -0.34],
    [-0.644, h - 0.06, -0.38, 0.54, -0.24, 0.24],
    [0.55, h + 0.07, -0.41, 0.63, 1.76, -0.24],
    [-0.07, h + 0.38, -0.62, 0.97, 1.18, -0.09],
    [-0.57, h + 0.5, -0.78, 0.57, -0.94, 0.32],
    [-0.89, 0.026, 0.55, 0.6, 1.94, -0.27],
    [-0.48, -0.075, 0.74, 0.56, -0.32, -0.24],
    [0.094, -0.08, 0.736, 0.38, -1.08, 0.09],
    [0.51, -0.12, 0.73, 0.56, 0.67, 0.34],
    [0.98, -0.069, 0.862, 0.39, 0.17, -0.24],
    [1.62, -0.07, 0.74, 0.72, -0.87, 0.24],
  ]) {
    const g = boulder.clone().scale(scale, scale, scale).rotateZ(roll).rotateY(angle).translate(cx, cy, cz)
    const { position, normal } = g.attributes
    const colour = new Float32Array(position.count * 3)
    for (let j = 0; j < position.count; j++) {
      const l = 0.82 + 0.17 * normal.getY(j) + 0.08 * sin(position.getY(j) * 5 + angle)
      colour.set([l, l * 1.06, l * 0.91], 3 * j)
    }
    g.setAttribute('color', new THREE.BufferAttribute(colour, 3))
    outcrop.push(g)
  }
  add(well, cliff, outcrop)
  for (let i = 0; i < (simple ? 6 : 11); i++) {
    const a = i * 2.39996,
      size = 0.097 + 0.037 * sin(7 * i)
    ledges.push(crag(0.733 * cos(a), -0.012, 0.492 * sin(a), size, size, size, 0.85))
  }
  add(well, stone, ledges)
  add(well, bark, [
    cord(
      [
        [-0.5, 4.312, -0.871],
        [-0.91, 3.559, -0.522],
        [-1.329, 2.883, -0.863],
        [-1.378, 2.149, -0.721],
        [-0.93, 1.642, -0.923],
      ],
      0.092,
      0.79,
    ),
    cord(
      [
        [0.23, 3.475, -0.912],
        [0.69, 3.042, -0.658],
        [0.83, 2.177, -0.898],
        [1.15, 1.582, -0.91],
      ],
      0.066,
      0.74,
    ),
  ])
  const uniforms = {
    time: { value: 0 },
    flow: { value: 0 },
    mist: { value: 1 },
    wetCliff: { value: cliff.uniforms?.surfaceMap?.value || cliff.map || null },
    drop: { value: h + 0.083 },
    gain: stone.uniforms?.gain || { value: 1 },
    sunlight: stone.uniforms?.sunlight || { value: 1 },
    sun: stone.uniforms?.uGroveSun || { value: new THREE.Vector3(0.506, 0.478, -0.719) },
  }
  const sheets = waterfall(well, uniforms, simple)
  const pool = foam(well, uniforms, simple)
  const drops = spindrift(well, uniforms, simple)
  return {
    uniforms,
    advance(dt) {
      const load = 1 + 0.058 * sin(rotor.rotation.z * 8) + 0.23 * uniforms.flow.value
      rotor.rotation.z += dt * 0.336 * load
    },
    reset() {
      rotor.rotation.z = 0
    },
    dispose() {
      sheets.dispose()
      drops.dispose()
      pool.dispose()
    },
  }
}

const waterLight = `
  uniform float gain, sunlight, flow;
  uniform vec3 sun;
  vec3 litWater(vec3 cold, float white) {
    float ritual = smoothstep(.01,1.04,flow);
    vec3 gold = vec3(1.,.482,.144)*(.79 + 1.29*white) + .19*white*white;
    return gain * mix(cold*(.51+.49*sunlight),gold,ritual*.86);
  }
`

const flight = `
  uniform float time, drop;
  const float gravity = 9.81;
  const float start = .79;
  float travel() { return (sqrt(start*start+2.*gravity*drop)-start)/gravity; }
  float heightAt(float t) { return drop - start*t - .5*gravity*t*t; }
`

function waterfall(well, uniforms, simple) {
  const mouths = [
    [-0.193, 0.099, -0.096, -0.314],
    [-0.062, 0.166, -0.11, -0.064],
    [0.132, 0.181, -0.106, 0.357],
    [-0.149, 0.137, -0.039, -0.162],
    [0.073, 0.126, -0.026, 0.098],
    [0.179, 0.106, 0.018, 0.239],
    [-0.023, 0.122, 0.066, -0.011],
  ]
  const xyz = [],
    lips = [],
    faces = []
  const rows = simple ? 26 : 52,
    cols = simple ? 3 : 5
  for (let s = 0; s < mouths.length; s++) {
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++) {
        const a = xyz.length / 3,
          b = a + cols + 1
        xyz.push(i / cols, j / rows, s)
        lips.push(...mouths[s])
        if (i < cols && j < rows) faces.push(a, b, a + 1, a + 1, b, b + 1)
      }
  }
  const g = new THREE.BufferGeometry()
  g.setIndex(faces)
  g.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3))
  g.setAttribute('lip', new THREE.Float32BufferAttribute(lips, 4))
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.8, 0), 2.25)
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    vertexShader:
      flight +
      `
      attribute vec4 lip;
      varying vec4 current;
      varying vec3 place;
      void main() {
        float fraction = position.y, t = fraction*travel(), release = time - t;
        float turn = release*9.37 + position.z*2.41;
        float across = position.x - .5;
        float surge = .069*sin(release*6.87) + .035*cos(release*11.23);
        float wave = sin(turn + .85*sin(turn*1.6)) + .45*sin(2.97*turn + across*3.);
        float width = lip.y * (1.22 + fraction*(.97+.58*wave) + .21*cos(turn));
        vec3 p = vec3(lip.x + across*width + t*(lip.w + surge + .107*wave),
          heightAt(t),lip.z + t*(.209+.104*cos(turn)) + .037*wave);
        place = (modelMatrix*vec4(p,1.)).xyz;
        current = vec4(across,release,fraction,position.z);
        gl_Position = projectionMatrix*viewMatrix*vec4(place,1.);
      }`,
    fragmentShader:
      waterLight +
      `
      varying vec4 current;
      varying vec3 place;
      uniform sampler2D wetCliff;
      float waterHash(vec2 p) {
        vec3 h = fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
        h += dot(h,h.yzx+33.33);
        return fract((h.x+h.y)*h.z);
      }
      float waterNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f*f*(3.-2.*f);
        float a = mix(waterHash(i),waterHash(i+vec2(1.,0.)),f.x);
        float b = mix(waterHash(i+vec2(0.,1.)),waterHash(i+1.),f.x);
        return mix(a,b,f.y);
      }
      void main() {
        float u = current.x, t = current.y, depth = current.z, layer = current.w;
        vec2 p = vec2(2.44*u + 7.73*layer, t*6.83 + layer);
        float detail = 1.-smoothstep(.24,.92,length(fwidth(p)));
        float bend = waterNoise(.49*p) - .5;
        p.x += 1.43*bend + .24*sin(p.y + 3.04*layer);
        float flux = waterNoise(p);
        float grain = waterNoise(p*vec2(2.87,1.94) + flux);
        float lace = mix(.5,waterNoise(p*vec2(5.43,3.58) + grain),detail);
        float foam = .48*flux + .29*grain + .23*lace;
        float ridge = 1.-smoothstep(.01,.21,abs(foam-.52));
        float edge = .48 - abs(u) + .19*(foam-.5);
        float veil = smoothstep(.0,.128,edge) * smoothstep(.18,.57,foam+.17*(1.-depth));
        veil *= mix(.6,1.16,lace);
        vec3 view = cameraPosition - place;
        vec3 v = normalize(view);
        vec3 n = normalize(vec3(1.7*(flux-.5)+.67*bend,1.46*(grain-.5)+.54*(lace-.5),.711));
        vec3 ray = refract(-v,n,.7519);
        float path = clamp((-10.77-place.z)/min(-.07,ray.z),0.,1.32);
        vec3 cliff = texture2D(wetCliff,(place.xy + path*ray.xy)*.52).rgb;
        float fresnel = pow(1.-min(1.,abs(dot(v,n))),2.);
        float glint = pow(clamp(dot(reflect(-v,n),sun),0.,1.),18.);
        float froth = smoothstep(.83,1.,depth);
        float pearl = clamp(.44*foam + .32*ridge + .32*fresnel + .32*froth,.0,1.);
        vec3 col = mix(vec3(.036,.091,.097)+cliff*.32,vec3(.653,.744,.76),pearl);
        col += vec3(1.91,1.59,1.05)*glint*sunlight;
        float alpha = veil*(.12 + .32*pearl + .17*glint)*mix(.27,1.,smoothstep(1.8,5.1,length(view)));
        gl_FragColor = vec4(litWater(col,pearl),alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const water = new THREE.Mesh(g, mat)
  water.name = 'Cascade'
  water.renderOrder = 3
  well.add(water)
  return mat
}

function foam(well, uniforms, simple) {
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 p;
      void main(){
        p = position.xz;
        gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:
      waterLight +
      `
      uniform float time;
      varying vec2 p;
      void main(){
        float d = length(vec2(p.x*.76,p.y-.094));
        float w = length(p-vec2(1.34,.04));
        float a = d*32.-time*6.7 + sin(21.*p.x+time);
        float b = 23.*w - time*5.2 + .9*cos(17.*p.y);
        float ripple = .48*sin(a) + .28*sin(b) + .22*cos(a-4.*p.x);
        float fleck = sin(p.x*39.+time*2.)*cos(p.y*46.+ripple*2.);
        float white = 1. - smoothstep(.016,.571,min(d, w+.158)+.131*ripple+.097*fleck);
        vec3 col = mix(vec3(.037,.11,.096),vec3(.756,.887,.863), white*.86+.09*ripple);
        gl_FragColor = vec4(litWater(col,white),.79+.2*white);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const g = new THREE.CircleGeometry(1, simple ? 24 : 40)
    .rotateX(-PI / 2)
    .scale(1.497, 1, 0.643)
    .translate(0.53, 0.014, 0)
  const pool = new THREE.Mesh(g, mat)
  pool.name = 'Spring foam'
  pool.renderOrder = 2
  well.add(pool)
  return mat
}

function spindrift(well, uniforms, simple) {
  const count = simple ? 192 : 563,
    seeds = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) seeds.set([i / count, (i * 0.618034) % 1, (i * 0.754878) % 1], i * 3)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(seeds, 3))
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0.51, 1.8, 0), 2.65)
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    defines: { PIXEL_SCALE: simple ? '260.' : '510.' },
    vertexShader:
      flight +
      `
      varying vec4 density;
      float sprayHash(float i) {
        i = fract(i*.1031);
        i *= i+33.33;
        return fract(i*(i+i));
      }
      void main() {
        float kind = position.x, id = position.y*781.543 + position.z*557.39;
        float seed = sprayHash(id), r = sprayHash(id+35.117);
        float az = seed*6.2831853, phase = sprayHash(id+73.21);
        float radius = sprayHash(id+105.798);
        float life = .21 + r*.495;
        bool haze = kind < .087;
        bool falling = kind > .754;
        if (haze) life = 1.36+r;
        if (falling) life = travel();
        float age = fract(time/life + phase), t = age*life;
        vec2 dir = vec2(cos(az),sin(az));
        vec3 p;
        float opacity = .29 + .22*radius;
        float size = .009 + .016*radius;
        float tilt = .37*dir.x;
        if (falling) {
          float side = .94*(seed-.5);
          p = vec3((r-.5)*.366 + t*side,heightAt(t),.028+t*(.29*dir.y+.123));
          size = .009 + .013*radius;
          tilt = side/(.92+gravity*t);
          opacity = (.18 + .19*radius)*smoothstep(.04,.33,age);
        } else if (haze) {
          p = vec3(dir.x*(.29+.46*t)+.13*t,.08+t*(.33+.17*seed),.07+dir.y*.278);
          opacity = .103;
          size = .197+.229*t;
          tilt = 0.;
        } else {
          vec2 spread = dir*(.021 + t*(.39+.71*phase));
          p = vec3(.36*sin(phase*35.)+spread.x,.025+4.905*t*(life-t),.141+spread.y);
          if (kind>.626) {
            p.x += 1.291;
            p.y *= .56;
          }
        }
        vec4 eye = modelViewMatrix * vec4(p,1.);
        float near = smoothstep(.8,4.,-eye.z);
        float fade = smoothstep(.0,.14,age)*(1.-smoothstep(.68,1.,age));
        density = vec4(opacity*fade*(.48+.52*near), haze ? .0 : 1., tilt, falling ? 1. : 0.);
        gl_PointSize = clamp(size*projectionMatrix[1][1]*PIXEL_SCALE/max(.1,-eye.z),1.,haze ? 64. : 5.);
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader:
      waterLight +
      `
      varying vec4 density;
      uniform float mist;
      void main() {
        vec2 q = gl_PointCoord - .5;
        q.x = (q.x-q.y*density.z)*(1.+.29*density.y+1.07*density.w);
        float surf = 1.-smoothstep(.0,.5,length(q));
        float alpha = density.x*surf*mix(surf*mist,1.,density.y);
        vec3 col = vec3(.44,.599,.62) + .105*density.y*surf;
        gl_FragColor = vec4(litWater(col,.57),alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const spray = new THREE.Points(g, mat)
  spray.name = 'Shower'
  spray.renderOrder = 4
  well.add(spray)
  return mat
}

export function createMill({ simple, stone, bark, moss, cliff, boulder, masonry, group, gearsMask }) {
  const root = frame(group, 'Shrine mill')
  const batches = new Map()
  const mats = { simple, stone, bark, moss, cliff, boulder, masonry, add: fixed(batches) }
  const hammer = press(root, mats),
    furnace = sluice(root, mats),
    crane = hoist(root, mats)
  const gears = wheels(root, mats),
    water = spring(root, mats),
    u = water.uniforms
  for (const [material, pieces] of batches) parts(root, material, pieces)
  batches.clear()
  const masks = Array.isArray(gearsMask) ? gearsMask : gearsMask ? [gearsMask] : []
  let dust = 1,
    hidden = []
  function cut(on) {
    if (gears.group.visible === on) return
    gears.group.visible = on
    if (on) hidden = masks.filter((m) => m.visible)
    for (const m of hidden) m.visible = !on
    if (!on) hidden = []
  }
  const { spin, jam } = gears.api
  gears.api.spin = (speed = 1) => {
    cut(speed !== 1)
    spin(speed)
  }
  gears.api.jam = () => {
    cut(true)
    jam()
  }
  const flood = {
    dust(amount = 1, immediate = false) {
      dust = clamp(amount, 0, 1)
      if (immediate) {
        cut(true)
        u.mist.value = dust
      }
    },
  }
  return {
    props: { gears: gears.api, hammer: hammer.api, furnace: furnace.api, crane: crane.api, flood },
    shake(power) {
      if (crane.group.visible) crane.shake(power)
    },
    update(dt = 0, real = dt) {
      hammer.update(dt)
      furnace.update(dt)
      gears.update(dt)
      if (crane.group.visible) crane.update(dt)
      u.time.value += dt
      u.flow.value = furnace.fire.roar
      water.advance(dt)
      u.mist.value = THREE.MathUtils.damp(u.mist.value, dust, 3, real)
    },
    reset() {
      cut(false)
      hammer.reset()
      furnace.reset()
      gears.reset()
      crane.reset()
      crane.group.visible = false
      u.flow.value = u.time.value = 0
      water.reset()
      u.mist.value = dust = 1
    },
    dispose() {
      cut(false)
      root.removeFromParent()
      root.traverse((o) => o.geometry?.dispose())
      crane.dispose()
      water.dispose()
    },
  }
}
