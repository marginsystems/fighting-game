// Timber shops, galleries, the old footbridge and the temple beyond the market.
import * as THREE from 'three'
import { supports } from './koi.js'
import { dressStalls } from './stalls.js'

const { sin, cos, PI } = Math
const timber = [1, .88, .77], lacquer = [1.65, .5, .36], zinc = [.42, .62, .76]
const brass = [1, .88, .62], chalk = [.77, .72, .69], white = [1, 1, 1]
const scale = ([r, g, b], k) => [r * k, g * k, b * k]

// Write indexed surfaces directly into one mesh per material. A metre of UV
// space means a metre of wall, wood grain or cloth, also on the side streets.
function builder(group, materials, simple) {
  const batches = new Map()
  let ox = 0, oz = 0, c = 1, s = 0
  function place(x, z, yaw = 0) {
    ox = x
    oz = z
    c = cos(yaw)
    s = sin(yaw)
  }
  function sheet(mat, tint, width, height, cols, rows, point, wrap = false) {
    if (!batches.has(mat)) batches.set(mat, { pos: [], uv: [], rgb: [], flex: [], index: [], seams: [] })
    const { pos, uv, rgb, flex, index, seams } = batches.get(mat)
    const offset = pos.length / 3
    const tx = (offset * .17) % 1, ty = (offset * .51) % 1
    for (let j = 0; j <= rows; j++) {
      const v = j / rows, start = pos.length / 3
      for (let i = 0; i <= cols; i++) {
        const u = i / cols, [x, y, z, shade = 1, free = 0] = point(u, v, i, j)
        pos.push(ox + c * x + s * z, y, oz - s * x + c * z)
        uv.push(u * width + tx, v * height + ty)
        rgb.push(tint[0] * shade, tint[1] * shade, tint[2] * shade)
        if (mat === 'fabric') flex.push(free)
        if (i < cols && j < rows) {
          const a = start + i, b = a + cols + 1
          index.push(a, a + 1, b, b, a + 1, b + 1)
        }
      }
      if (wrap) seams.push(start, start + cols)
    }
  }
  function face(mat, tint, origin, across, up) {
    const { x, y, z } = origin
    sheet(mat, tint, across.length(), up.length(), 1, 1, (u, v) => [
      x + u * across.x + v * up.x, y + u * across.y + v * up.y, z + u * across.z + v * up.z
    ])
  }
  function prism(mat, tint, centre, length, width, depth) {
    const a = centre.clone().addScaledVector(length, -.5).addScaledVector(width, -.5).addScaledVector(depth, -.5)
    const x = a.clone().add(length), y = a.clone().add(width), z = a.clone().add(depth)
    face(mat, tint, z, length, width)
    face(mat, tint, x, width, depth)
    face(mat, tint, y, depth, length)
    face(mat, tint, a, width, length)
    face(mat, tint, a, depth, width)
    face(mat, tint, a, length, depth)
  }
  const V = (x, y, z) => new THREE.Vector3(x, y, z)
  function box(mat, tint, x, y, z, w, h, d) {
    prism(mat, tint, V(x, y, z), V(w, 0, 0), V(0, h, 0), V(0, 0, d))
  }
  function beam(mat, tint, from, to, w, d = w) {
    const a = V(...from), length = V(...to).sub(a), centre = a.addScaledVector(length, .5)
    const normal = Math.abs(length.z) < .95 * length.length() ? V(0, 0, 1) : V(0, 1, 0)
    const width = normal.cross(length).setLength(w)
    prism(mat, tint, centre, length, width, V().crossVectors(length, width).setLength(d))
  }
  // Profiles run up the outside, over the lip and back down the inside.
  function turn(mat, tint, x, y, z, profile, sides = 14) {
    const radius = Math.max(...profile.map(([r]) => r))
    const height = Math.max(...profile.map(([, h]) => h)) - Math.min(...profile.map(([, h]) => h))
    sheet(mat, tint, radius * PI * 2, height || radius, simple ? Math.max(6, sides >> 1) : sides,
      profile.length - 1, (u, v, i, j) => {
        const [r, h, k] = profile[j], a = u * PI * 2
        return [x + r * sin(a), y + h, z + r * cos(a), k]
      }, true)
  }
  function finish() {
    for (const [name, { pos, uv, rgb, flex, index, seams }] of batches) {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
      g.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3))
      if (flex.length) g.setAttribute('flex', new THREE.Float32BufferAttribute(flex, 1))
      g.setIndex(index)
      g.computeVertexNormals()
      const n = g.attributes.normal
      for (let i = 0; i < seams.length; i += 2) {
        const a = seams[i], b = seams[i + 1]
        const sum = V().fromBufferAttribute(n, a).add(V().fromBufferAttribute(n, b)).normalize()
        n.setXYZ(a, sum.x, sum.y, sum.z)
        n.setXYZ(b, sum.x, sum.y, sum.z)
      }
      const mesh = new THREE.Mesh(g, materials[name])
      mesh.name = 'market-street-' + name
      mesh.receiveShadow = true
      mesh.matrixAutoUpdate = false
      group.add(mesh)
    }
  }
  return { simple, place, sheet, box, beam, turn, finish }
}

// A folded hip roof. The bottom row of glazed caps turns upwards towards
// the corner ridges, and the curved timber fascia follows it from below.
function eaves({ simple, sheet, beam }, y, z, width, depth, rise, detailed) {
  const close = detailed && !simple
  const tiles = Math.ceil(width / (close ? .19 : .58)), n = close ? tiles * 4 : tiles
  const profile = (u, v) => y + rise * v ** 1.75 + .31 * (2 * u - 1) ** 6 * (1 - .87 * v)
  const x = (u, v) => width * (u - .5) * (1 - .22 * v)
  sheet('roof', white, width, depth, n, close ? 6 : 3, (u, v, i) => {
    const tile = close ? cos(i * PI * .5) : 0
    return [x(u, v), profile(u, v) + tile * .024, z - v * depth, .98 + .21 * tile]
  })
  sheet('wood', timber, width, depth, tiles, 3, (u, v) => [x(1 - u, v), profile(u, v) - .11, z - v * depth])
  sheet('wood', lacquer, width, .14, n, 1, (u, v, i) =>
    [x(u, 0), profile(u, 0) - .135 + v * (.14 + (close ? .024 * cos(i * PI / 2) : 0)), z + .005])
  sheet('metal', brass, width, .023, tiles, 1, (u, v) =>
    [x(u, 0), profile(u, 0) - .121 + v * .023, z + .014])
  for (const side of [0, 1]) {
    let end
    for (let i = 0; i <= 4; i++) {
      const v = i / 4, at = [x(side, v), profile(side, v), z - v * depth]
      if (end) beam('roof', zinc, end, at, .15, .16)
      end = at
    }
  }
  if (!close) return
  for (let i = 0; i <= tiles; i++) {
    const u = i / tiles, cx = x(u, 0), cy = profile(u, 0)
    sheet('roof', zinc, .34, .068, 8, 1, (a, v) => {
      const t = a * PI * 2, r = v ? .052 : .028
      return [cx + sin(t) * r, cy - .016 + cos(t) * r, z + .07 * v]
    }, true)
    if (i % 2 === 0) beam('wood', timber, [cx, cy - .16, z - .05], [x(u, .5), profile(u, .5) - .15, z - depth * .5], .084)
  }
}

function windowBay({ simple, sheet, box, beam }, x, y, width, height, seed, close) {
  const k = .5 + .5 * sin(seed * 23.64)
  const light = scale(k < .22 ? [.18, .38, .55] : [1, .66 + k * .26, .44 + k * .38], .09 + .64 * k)
  const w = width - .34, h = height * .61, sill = y + .68
  const bars = Math.max(3, Math.round(w / (close && !simple ? .24 : .48)))
  sheet('glow', light, w, h, bars, 4, (u, v) => [
    x + (u - .5) * w, sill + v * h, .047, .42 + .59 * sin(v * PI) * (.52 + .48 * sin(u * PI))
  ])
  for (const s of [-1, 1]) {
    const a = x + s * (w / 2 + .032)
    box('wood', timber, a, sill + h / 2, .086, .114, h + .18, .138)
    if (close && !simple) beam('wood', lacquer, [a, sill + h + .045, .17], [a - s * .29, sill + h - .24, .17], .053)
  }
  for (const t of [0, 1]) box('wood', timber, x, sill + t * h, .101, w + .32, .095, .215)
  for (let i = 1; i < bars; i++) {
    box('wood', timber, x + w * (i / bars - .5), sill + h / 2, .076, i % 3 ? .033 : .063, h, .053)
  }
  for (const t of close && !simple ? [.15, .23, .51, .81, .87] : [.23, .76]) {
    box('wood', timber, x, sill + t * h, .097, w, .032, .038)
  }
}

// Local +Z always faces the street. Build the lit interiors before their
// shutters so that oblique views and the mirror see the recess behind them.
function shop(b, x, z, yaw, width, bays, levels, storey, close = false) {
  const { place, box, beam, simple } = b
  place(x, z, yaw)
  const span = width / bays, h = levels * storey
  box('plaster', scale(chalk, .62 + .2 * sin(x)), 0, h / 2, -1.75, width, h, 3.5)
  box('stone', zinc, 0, .245, .09, width + .12, .49, .34)
  for (let i = 0; i <= bays; i++) {
    const at = span * (i - bays / 2)
    box('wood', timber, at, h / 2, .10, .18, h, .2)
    box('stone', chalk, at, .35, .154, .268, .46, .25)
    if (close) box('metal', brass, at, .61, .16, .234, .076, .226)
  }
  for (let j = 0; j < levels; j++) {
    const y = j * storey
    for (let i = 0; i < bays; i++) {
      const at = span * (i + .5 - bays / 2)
      windowBay(b, at, y, span, storey, at + x * 13 + z - j * 6, close)
    }
    box('wood', timber, 0, y + storey - .19, .092, width + .34, .29, .36)
    box('wood', lacquer, 0, y + storey - .36, .205, width + .12, .075, .153)
    if (!j || (!close && j > 1)) continue
    const depth = close ? .83 : .56
    box('wood', timber, 0, y, depth / 2, width + .25, .16, depth + .18)
    for (const t of [.27, .84]) box('wood', lacquer, 0, y + t, depth, width + .26, .078, .108)
    if (close) box('metal', brass, 0, y + .88, depth, width + .29, .026, .114)
    const steps = close && !simple ? 9 : 4
    for (let i = 0; i <= steps * bays; i++) {
      const at = span * (i / steps - bays / 2), post = i % steps === 0
      const size = post ? .157 : .054
      box('wood', post ? lacquer : timber, at, y + .49, depth, size, post ? 1.02 : .66, size)
      if (!post) continue
      box('metal', brass, at, y + 1, depth, .20, .076, .2)
      if (!close) continue
      beam('wood', timber, [at, y - .65, .14], [at, y - .086, depth], .128)
      box('wood', timber, at, y - .19, depth * .49, .18, .174, depth + .56)
      box('wood', lacquer, at, y - .304, depth * .52, .29, .109, depth + .2)
    }
  }
  eaves(b, h - .16, 1.29, width + 1.08, 3.25, 1.18, close)
  if (!close) return
  for (let i = 0; i <= bays; i++) {
    const at = span * (i - bays / 2)
    beam('wood', lacquer, [at, h - .86, .14], [at, h - .32, 1.02], .132)
    for (let j = 0; j < 3; j++) {
      box('wood', j % 2 ? timber : lacquer, at, h - .65 + .13 * j, .39 + .101 * j, .29 + .23 * j, .132, .7 + .22 * j)
    }
  }
}

function bridge({ place, beam, box, turn, sheet, simple }) {
  place(.85, -10)
  const n = simple ? 10 : 20
  const arch = t => 3.46 - .68 * (2 * t - 1) ** 2
  const x = t => (t - .5) * 4.6
  sheet('wood', timber, 4.6, 1.38, n, 1, (t, v) => [x(t), arch(t), .69 - 1.38 * v])
  sheet('wood', timber, 4.6, 1.38, n, 1, (t, v) => [x(t), arch(t) - .16, 1.38 * v - .69])
  for (const z of [-.68, .68]) {
    sheet('wood', lacquer, 4.6, .33, n, 1, (t, v) => [x(z < 0 ? 1 - t : t), arch(t) + .025 - .33 * (1 - v), z])
    for (let i = 0; i <= n; i++) {
      const t = i / n, y = arch(t), major = i % (n / 5) === 0
      const w = major ? .145 : .056
      box('wood', major ? lacquer : timber, x(t), y + .417, z, w, major ? 1.12 : .764, w)
      if (major) turn('metal', brass, x(t), y + .955, z, [[.11, 0], [.106, .063], [.08, .09], [.074, .16], [.014, .256]], 10)
      if (!i) continue
      const a = (i - 1) / n
      for (const dy of [.82, .305, -.257]) {
        beam(dy < 0 ? 'metal' : 'wood', dy < 0 ? brass : lacquer,
          [x(a), arch(a) + dy, z], [x(t), y + dy, z], dy === .82 ? .106 : .054, .147)
      }
      if (z > 0 && i % 2 === 0) box('wood', timber, x(t), y - .13, 0, .128, .195, 1.75)
    }
  }
  for (const side of [-1, 1]) {
    const at = side * 1.85
    box('stone', zinc, at, .26, 0, .68, .52, 1.93)
    box('stone', chalk, at, .59, 0, .74, .14, 2.04)
    for (const z of [-.64, .64]) {
      turn('wood', lacquer, at, .66, z, [[.204, 0], [.172, .18], [.15, 2.24]], 12)
      beam('wood', timber, [at, 2.01, z], [at - side * 1.01, 3.19, z], .182)
      for (const y of [.84, 2.37]) turn('metal', brass, at, y, z, [[.182, 0], [.182, .077]], 10)
    }
  }
}

function temple(b) {
  const { place, box, turn, simple } = b
  place(1.12, -26)
  // The receding steps sit under the bridge in the opening fight shot.
  box('stone', zinc, 0, .744, -1.492, 6.194, 1.488, 3.69)
  for (let i = 0; i < 10; i++) {
    const h = (i + 1) * .154
    box('stone', i % 2 ? chalk : zinc, 0, h / 2, 4.65 - i * .452, 5, h, .452)
  }
  for (let j = 0; j < 4; j++) {
    const y = j * 2.63 + 1.54, width = 5.49 - j * .735
    box('wood', timber, 0, y + 1.285, -1.5, width, 2.57, 3)
    for (let i = -1; i <= 1; i++) {
      const x = i * width / 3
      windowBay(b, x, y, width / 3, 2.54, x + j + 1, false)
    }
    for (const side of [-1, 1]) {
      const x = side * (width / 2 + .26)
      box('wood', lacquer, x, y + 1.11, .224, .204, 2.22, .219)
      box('metal', brass, x, y + .24, .224, .249, .12, .263)
    }
    box('wood', lacquer, 0, y, .134, width + .92, .24, .58)
    box('wood', lacquer, 0, y + 2.11, .132, width + 1.27, .28, .62)
    eaves(b, y + 2.287, 1.69, width + 2.55, 3.44, 1.13, false)
  }
  box('wood', timber, 0, 12.18, -1.7, .241, 2.82, .22)
  for (let i = 0; i < 5; i++) {
    const r = .52 - .072 * i
    turn('metal', brass, 0, 12.56 + .216 * i, -1.7, [[r, 0], [.095, .18]], simple ? 10 : 16)
  }
}

export function createStreet({ group, materials, simple = false }) {
  const b = builder(group, materials, simple)
  b.drips = []
  dressStalls(b)
  supports(b)
  shop(b, -4.94, -5.49, 0, 7.94, 4, 2, 3.04, true)
  shop(b, 5.83, -5.66, 0, 6.36, 3, 3, 2.92, true)
  // Leave the positive-Z lane free for the travelling camera.
  shop(b, -8.61, .15, PI / 2, 11.46, 5, 3, 2.88, true)
  shop(b, 8.72, .78, -PI / 2, 12.95, 6, 2, 3.16, true)
  bridge(b)
  shop(b, -1.19, -9.83, PI / 2, 8.54, 4, 3, 2.99, true)
  shop(b, 2.95, -10.16, -PI / 2, 8.84, 4, 2, 3.14, true)
  shop(b, -2.32, -18.62, 1.76, 9.86, 4, 2, 2.73)
  shop(b, 4.16, -19.45, -1.44, 10.24, 4, 3, 2.86)
  temple(b)
  b.finish()
  return b.drips
}
