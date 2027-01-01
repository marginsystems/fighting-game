// @ts-nocheck
import * as THREE from 'three'

const { PI, cos, sin } = Math
const names = ['Overlook', 'Juniper', 'Cathedral', 'Painted Rock', 'Copper Bell', 'Mirage']
const teal = 0x1f6363,
  shadow = 0x112e32,
  red = 0xbd3d21,
  cream = 0xe3d8b8
const brass = 0xeab365,
  bronze = 0x916333,
  iron = 0x333234,
  black = 0x191822

function atlas(low) {
  const canvas = globalThis.document?.createElement?.('canvas')
  if (!canvas) return null
  canvas.width = canvas.height = low ? 1024 : 2048
  const ctx = canvas.getContext?.('2d')
  if (!ctx) return null
  ctx.scale(canvas.width / 1024, canvas.height / 1024)
  function fill(colour, x, y, w, h) {
    ctx.fillStyle = colour
    ctx.fillRect(x, y, w, h)
  }
  function oval(colour, x, y, rx, ry, tilt = 0) {
    ctx.fillStyle = colour
    ctx.beginPath()
    ctx.ellipse(x, y, rx, ry, tilt, 0, PI * 2)
    ctx.fill()
  }
  function traveller(x, y, direction, hat) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(direction, 1)
    oval('#422b28', -9, 77, 38, 57, -0.17)
    fill('#492f2a', -9, 10, 15, 23)
    ctx.fillStyle = '#56332b'
    ctx.beginPath()
    ctx.moveTo(-14, 7)
    ctx.bezierCurveTo(-29, -28, 14, -29, 14, -7)
    ctx.lineTo(19, 2)
    ctx.lineTo(15, 3)
    ctx.lineTo(13, 12)
    ctx.quadraticCurveTo(11, 17, 2, 15)
    ctx.fill()
    oval('#392628', -5, -9, 18, 15, -0.35)
    oval('#392628', -12, 2, 9, 12)
    if (hat) {
      oval('#302529', 1, -11, 32, 4, 0.07)
      fill('#302529', -17, -27, 33, 16)
      oval('#302529', -1, -27, 16, 4)
      fill('#57322a', -17, -19, 33, 4)
    } else oval('#392628', -22, -4, 10, 11)
    ctx.restore()
  }
  for (let i = 0; i < 12; i++) {
    ctx.save()
    ctx.translate((i % 4) * 256, Math.floor(i / 4) * 256)
    const x = i % 2 ? 91 : 165
    const light = ctx.createRadialGradient(x, 84, 4, x, 84, 185)
    light.addColorStop(0, '#ffdf98')
    light.addColorStop(0.37, '#f4a755')
    light.addColorStop(1, '#512d28')
    fill(light, 0, 0, 256, 256)
    fill('#5a2e23', x - 2, 0, 4, 65)
    oval('#ffedbf', x, 72, 13, 12)
    oval('#a26738', x, 62, 16, 4)
    fill('#793d25', 0, 154, 256, 5)
    fill('#763821', 0, 159, 256, 97)
    oval('#563127', 47, 204, 24, 94, -0.16)
    oval('#563127', 212, 207, 24, 94, 0.16)
    if (i % 4 !== 1) traveller(68 + i * 2, 115 + (i % 3) * 6, 1, i % 3)
    if (i % 3 === 1 || i === 6) traveller(181, 130 - i, -1, i % 2)
    for (const side of [-1, 1]) {
      ctx.save()
      if (side < 0) {
        ctx.translate(256, 0)
        ctx.scale(-1, 1)
      }
      const width = (i + side) % 6 === 0 ? 115 : 38 + (i % 4) * 6
      for (let j = 0; j < width; j += 3) {
        const r = Math.round(101 + 33 * sin(j / 3) + 12 * cos(j / 8))
        ctx.strokeStyle = 'rgb(' + r + ',' + r * 0.4 + ',30)'
        ctx.lineWidth = 5
        ctx.beginPath()
        ctx.moveTo(j, 0)
        ctx.quadraticCurveTo(j * 0.78, 97, j * 0.46, 160)
        ctx.lineTo(j * 0.79, 256)
        ctx.stroke()
      }
      fill('#b18448', 0, 157, width * 0.48, 6)
      ctx.restore()
    }
    const shade = [36, 64, 106, 37, 244, 35, 74, 42, 244, 116, 36, 39][i]
    fill('#b5854a', 0, 0, 256, shade)
    for (let j = 3; j < shade; j += 5) fill('#895a36', 0, j, 256, 2)
    fill('#563122', 0, shade, 256, 5)
    const glare = ctx.createLinearGradient(50, 0, 185, 236)
    glare.addColorStop(0, '#8ecadc76')
    glare.addColorStop(0.55, '#749eae0a')
    glare.addColorStop(1, '#19272f74')
    fill(glare, 0, 0, 256, 256)
    ctx.restore()
  }
  ctx.fillStyle = '#ffe4a7'
  ctx.textAlign = 'center'
  ctx.font = 'bold 77px Georgia, serif'
  ctx.fillText('S U N W A K E   L I M I T E D', 512, 853, 950)
  ctx.font = 'bold 32px Georgia, serif'
  names.forEach((name, i) => {
    const x = (i % 3) * 340 + 170,
      y = i < 3 ? 924 : 996
    ctx.fillText('·  ' + name.toUpperCase() + '  ·', x, y, 298)
  })
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 16
  return map
}

function finishes(metal, wood, low) {
  const map = atlas(low)
  const standard = (options) => new THREE.MeshStandardMaterial({ vertexColors: true, ...options })
  const materials = {
    metal: standard({ ...metal, normalScale: new THREE.Vector2(0.34, 0.34), metalness: 0.32, roughness: 0.91 }),
    wood: standard({ ...wood, normalScale: new THREE.Vector2(0.52, 0.52), roughness: 0.94 }),
    brass: standard({ metalness: 0.73, roughness: 0.34 }),
    glass: standard({
      map,
      emissiveMap: map,
      emissive: map ? 0xffffff : 0x8e491e,
      emissiveIntensity: 0.68,
      roughness: 0.19,
      metalness: 0.25,
    }),
    signs: map && standard({ map, alphaTest: 0.36, metalness: 0.38, roughness: 0.4 }),
    lens: new THREE.MeshBasicMaterial({ vertexColors: true }),
  }
  for (const [name, mat] of Object.entries(materials)) if (mat) mat.name = 'Express ' + name
  return materials
}

function builder(group, materials) {
  const batches = new Map()
  const tint = new THREE.Color()
  const metalGain = new THREE.Color(6.1, 8.8, 11.8)
  function sheet(mat, colour, w, h, cols, rows, point, rect) {
    if (!materials[mat]) return
    if (!batches.has(mat)) batches.set(mat, { p: [], uv: [], rgb: [], index: [] })
    const { p, uv, rgb, index } = batches.get(mat)
    const base = p.length / 3
    function same(i, j) {
      return p[3 * i] === p[3 * j] && p[3 * i + 1] === p[3 * j + 1] && p[3 * i + 2] === p[3 * j + 2]
    }
    const tile = mat === 'wood' ? 1.4 : 2
    tint.set(colour)
    if (mat === 'metal') tint.multiply(metalGain)
    if (mat === 'wood') tint.multiplyScalar(3.1)
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++) {
        const u = i / cols,
          v = j / rows
        const [x, y, z, shade = 1, tu = u, tv = v] = point(u, v)
        p.push(x, y, z)
        rgb.push(tint.r * shade, tint.g * shade, tint.b * shade)
        if (rect) uv.push((rect[0] + tu * rect[2]) / 1024, 1 - (rect[1] + (1 - tv) * rect[3]) / 1024)
        else uv.push((u * w + (base % 19) * 0.15) / tile, (v * h + (base % 23) * 0.09) / tile)
        if (i && j) {
          const a = base + (j - 1) * (cols + 1) + i - 1,
            b = a + cols + 1
          if (!same(a, b)) index.push(a, a + 1, b)
          if (!same(b, b + 1) && !same(a + 1, b + 1)) index.push(b, a + 1, b + 1)
        }
      }
  }
  function plate(mat, colour, x, y, z, w, h, rect) {
    sheet(mat, colour, w, h, 1, 1, (u, v) => [x + (u - 0.5) * w, y + (v - 0.5) * h, z], rect)
  }
  function box(mat, colour, x, y, z, w, h, d) {
    for (const dir of [-1, 1]) {
      plate(mat, colour, x, y, z + d * 0.5 * dir, w * dir, h)
      sheet(mat, colour, d, h, 1, 1, (u, v) => [x + w * 0.5 * dir, y + (v - 0.5) * h, z - (u - 0.5) * d * dir, 0.82])
      sheet(mat, colour, w, d, 1, 1, (u, v) => [
        x + (u - 0.5) * w,
        y + h * 0.5 * dir,
        z - (v - 0.5) * d * dir,
        dir > 0 ? 1 : 0.5,
      ])
    }
  }
  function drum(mat, colour, x, y, z, r, length, axis = 'z', sides = 12) {
    function at(u, radius, depth) {
      const a = cos(u * 2 * PI) * radius,
        b = sin(u * 2 * PI) * radius
      if (axis === 'x') return [x + depth, y + a, z + b]
      if (axis === 'y') return [x + b, y + depth, z + a]
      return [x + a, y + b, z + depth]
    }
    sheet(mat, colour, 2 * PI * r, length, sides, 1, (u, v) => at(u, r, (v - 0.5) * length))
    for (const dir of [-1, 1]) {
      sheet(mat, colour, 2 * PI * r, r, sides, 1, (u, v) => at(dir * u, (1 - v) * r, dir * length * 0.5))
    }
  }
  function finish() {
    for (const [mat, { p, uv, rgb, index }] of batches) {
      const geometry = new THREE.BufferGeometry()
      geometry.setIndex(index)
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3))
      geometry.computeVertexNormals()
      const mesh = new THREE.Mesh(geometry, materials[mat])
      mesh.name = group.name + ' ' + mat
      mesh.receiveShadow = true
      group.add(mesh)
    }
  }
  return { sheet, plate, box, drum, finish }
}

function coachwork(b, id, start, low) {
  const { sheet, plate, box } = b
  const width = 17.73 - start,
    x = start + width / 2
  const count = [7, 10, 8, 9, 10, 8][id]
  const gap = 0.235,
    shoulder = 0.59 - gap / 2,
    vestibule = 1.47 + gap / 2
  const spacing = (width - shoulder - vestibule) / count
  const paint = id === 2 ? 0x80301f : id === 5 ? 0x25545d : teal
  const stripe = id === 2 ? teal : red
  box('metal', shadow, x, 1.416, 0, width - 0.042, 2.48, 2.602)
  box('metal', paint, x, 0.624, 0, width, 0.88, 2.842)
  box('metal', paint, x, 2.462, 0, width, 0.392, 2.842)
  box('metal', paint, x, 1.665, -1.35, width, 1.202, 0.13)
  box('metal', stripe, x, 2.446, 1.431, width, 0.278, 0.043)
  box('metal', stripe, x, 0.343, 1.43, width, 0.105, 0.035)
  box('metal', shadow, x, 0.935, 1.434, width, 0.102, 0.048)
  for (const y of [0.277, 0.406, 0.928, 1.02, 2.298, 2.6]) {
    box('brass', y === 1.02 ? bronze : brass, x, y, 1.456, width, y === 0.928 ? 0.03 : 0.017, 0.026)
  }
  plate('signs', 0xffffff, x, 2.45, 1.458, 4.61, 0.226, [4, 779, 1016, 96])
  box('metal', shadow, x, 0.663, 1.458, 2.32, 0.284, 0.05)
  for (const y of [0.528, 0.798]) box('brass', brass, x, y, 1.485, 2.28, 0.015, 0.022)
  plate('signs', 0xffffff, x, 0.661, 1.492, 1.84, 0.242, [(id % 3) * 340 + 2, id < 3 ? 884 : 956, 336, 63])
  function sash(cx, w, panel) {
    const cols = low ? 5 : 10
    const arch = (u) => 2.197 - 0.154 * (2 * u - 1) ** 2
    const rect = [(panel % 4) * 256 + 7, Math.floor(panel / 4) * 256 + 7, 242, 242]
    const point = (u) => cx + (u - 0.5) * w
    sheet(
      'glass',
      glassTint(panel),
      w,
      1.1,
      cols,
      1,
      (u, v) => [point(u), 1.104 + v * (arch(u) - 1.104), 1.329, 0.91 - 0.26 * v, u, (v * (arch(u) - 1.104)) / 1.093],
      rect,
    )
    sheet('metal', paint, w, 0.2, cols, 1, (u, v) => [point(u), arch(u) + (2.273 - arch(u)) * v, 1.418])
    sheet('wood', 0x713e25, w, 0.1, cols, 1, (u, v) => [point(u), arch(u), 1.326 + v * 0.116, 0.59])
    sheet('brass', brass, w, 0.045, cols, 1, (u, v) => [point(u), arch(u) + v * 0.045, 1.442 + 0.008 * (1 - v)])
    box('wood', 0xab6537, cx, 1.085, 1.391, w + 0.09, 0.062, 0.17)
    box('brass', brass, cx, 1.971, 1.392, w, 0.03, 0.065)
    for (const dir of [-1, 1]) {
      const edge = cx + (dir * w) / 2
      box('wood', 0x8f522d, edge + dir * 0.03, 1.568, 1.385, 0.06, 0.944, 0.119)
      box('brass', brass, edge + dir * 0.019, 1.587, 1.438, 0.038, 1, 0.033)
      if (!low) box('brass', bronze, cx + dir * w * 0.157, 2.074, 1.397, 0.019, 0.207, 0.035)
    }
    if (w > 1.4) box('wood', 0x9a5b35, cx, 1.537, 1.392, 0.052, 0.864, 0.104)
  }
  function glassTint(i) {
    return [0xbcced4, 0xffdca4, 0x959fbb, 0xf6bd8c][i % 4]
  }
  for (let i = 0; i < count; i++) {
    const left = start + shoulder + gap / 2 + i * spacing
    const cx = left + spacing / 2
    box('metal', paint, left, 1.665, 1.36, gap, 1.202, 0.122)
    sash(cx, spacing - gap, (i * 7 + id * 5) % 12)
    if (low) continue
    box('metal', shadow, left, 1.685, 1.428, 0.096, 1.092, 0.018)
    box('brass', bronze, left, 1.68, 1.441, 0.029, 0.935, 0.019)
    for (const y of [0.471, 0.651, 0.838, 1.19, 2.174, 2.56]) {
      const z = y > 2.4 ? 1.455 : y > 1 ? 1.453 : 1.423
      sheet('brass', y > 1 ? brass : bronze, 0.11, 0.02, 6, 1, (u, v) => [
        left + cos(u * PI * 2) * 0.018 * (1 - v),
        y + sin(u * PI * 2) * 0.018 * (1 - v),
        z + v * 0.012,
      ])
    }
    if (Math.abs(cx - x) > 1.16 + spacing * 0.45) {
      box('metal', shadow, cx, 0.649, 1.429, spacing - 0.13, 0.342, 0.018)
      box('metal', paint, cx, 0.641, 1.443, spacing - 0.166, 0.298, 0.02)
      plate('brass', bronze, cx, 0.793, 1.455, spacing - 0.187, 0.014)
    }
  }
  box('metal', paint, start + shoulder / 2, 1.665, 1.36, shoulder, 1.202, 0.122)
  box('metal', paint, start + width - vestibule / 2, 1.665, 1.36, vestibule, 1.202, 0.122)
  box('metal', shadow, 17.035, 1.236, 1.469, 1.131, 2.094, 0.034)
  box('wood', 0x974726, 17.035, 1.236, 1.487, 1.013, 2.04, 0.025)
  plate('glass', 0xd2ae90, 17.035, 1.659, 1.505, 0.723, 0.94, [14, 526, 221, 221])
  for (const dir of [-1, 1]) {
    box('brass', bronze, 17.035 + dir * 0.374, 1.661, 1.512, 0.026, 1.002, 0.026)
    box('brass', brass, 17.035 + dir * 0.535, 0.897, 1.541, 0.034, 1.146, 0.037)
    for (const y of [0.35, 1.46]) box('brass', bronze, 17.035 + dir * 0.535, y, 1.501, 0.058, 0.058, 0.118)
  }
  for (const y of [1.162, 2.14]) box('brass', bronze, 17.035, y, 1.512, 0.77, 0.032, 0.034)
  for (let j = 0; j < 3; j++) {
    box('metal', iron, 17.035, 0.124 - j * 0.208, 1.388 + j * 0.087, 1.159, 0.072, 0.244)
    box('brass', bronze, 17.035, 0.134 - j * 0.208, 1.517 + j * 0.087, 1.159, 0.025, 0.029)
  }
  for (let j = 0; j < 8; j++) box('metal', shadow, 17.035, 0.477 + j * 0.057, 1.509, 0.776, 0.039, 0.048)
}

function canopy({ sheet, box, drum }, low) {
  const sections = low ? 10 : 20
  const shell = (x, w, rise, colour) => {
    sheet('metal', colour, w, 3.3, 1, sections, (u, v) => [
      x + w * u,
      2.64 + (0.431 + rise) * sin(v * PI),
      (1.513 + rise) * cos(v * PI),
      0.62 + 0.38 * sin(v * PI),
    ])
  }
  shell(0.115, 17.69, 0, cream)
  for (const dir of [-1, 1]) {
    const end = dir > 0 ? 17.805 : 0.115
    sheet('metal', cream, 3.026, 0.431, sections, 1, (u, v) => [
      end,
      2.64 + v * 0.431 * sin(u * PI),
      dir * 1.513 * cos(u * PI),
    ])
    box('metal', shadow, 8.96, 2.626, dir * 1.477, 17.69, 0.082, 0.104)
  }
  box('metal', shadow, 8.96, 2.642, 0, 17.688, 0.016, 3)
  for (let i = 0; i < 12; i++) shell(0.13 + i * 1.598, 0.054, 0.018, 0x908679)
  for (let i = 0; i < 5; i++) {
    const x = 2.28 + 3.018 * i
    box('metal', iron, x, 3.085, 0, 1.086, 0.116, 0.74)
    box('metal', cream, x, 3.159, 0, 1.177, 0.046, 0.802)
    if (!low) {
      for (let j = 0; j < 8; j++) box('metal', 0x978b79, x - 0.481 + 0.136 * j, 3.08, 0.368, 0.029, 0.12, 0.027)
    }
  }
  drum('metal', iron, 16.5, 3.09, 0, 0.114, 0.223, 'y')
  drum('metal', 0xbda881, 16.5, 3.21, 0, 0.189, 0.05, 'y')
}

function chassis({ box, drum }, low) {
  box('metal', black, 8.96, 0.013, 0, 17.721, 0.267, 2.641)
  box('metal', iron, 8.96, 0.12, 0, 17.721, 0.135, 2.856)
  box('metal', iron, 17.945, -0.205, 0, 0.648, 0.237, 0.393)
  box('metal', black, 17.965, 1.318, 0, 0.49, 2.363, 1.649)
  for (let i = 0; i < 4; i++) box('metal', iron, 17.797 + 0.106 * i, 1.327, 0, 0.066, 2.421, 1.806)
  box('metal', iron, 7.123, -0.414, 0.482, 3.88, 0.584, 1.385)
  drum('metal', iron, 11.114, -0.428, 0.788, 0.287, 3.346, 'x')
  for (let j = 0; j < 3; j++) {
    box('metal', black, 5.812 + j * 1.292, -0.414, 1.188, 1.16, 0.484, 0.051)
    drum('metal', black, 9.696 + 1.404 * j, -0.428, 0.788, 0.319, 0.104, 'x', 10)
  }
  for (const truck of [2.714, 15.165]) {
    box('metal', black, truck, -0.416, 0, 3.35, 0.517, 1.305)
    box('metal', iron, truck, -0.484, 1.019, 3.273, 0.236, 0.185)
    box('metal', iron, truck, -0.723, 1.026, 1.947, 0.122, 0.21)
    for (const dir of [-1, 1]) {
      const x = truck + dir * 1.087
      for (const z of [-0.749, 0.749]) {
        drum('metal', iron, x, -0.666, z, 0.434, 0.144, 'z', low ? 12 : 20)
        if (!low && z > 0) drum('metal', black, x, -0.666, 0.836, 0.359, 0.127)
      }
      box('metal', iron, x, -0.596, 1.065, 0.432, 0.432, 0.266)
      drum('metal', bronze, x, -0.666, 1.19, 0.103, 0.121, 'z', 8)
      if (!low) {
        for (let j = 0; j < 4; j++)
          box('metal', iron, truck + dir * 0.426, -0.277 - j * 0.057, 1.024, 0.22, 0.037, 0.211)
      }
    }
  }
}

function veranda({ sheet, box, drum }, low) {
  box('wood', 0x955228, 1.037, 0.232, 0, 1.847, 0.09, 2.82)
  box('metal', red, 1.037, 0.226, 1.413, 1.847, 0.085, 0.03)
  box('wood', 0x955228, 1.884, 1.39, 0, 0.126, 2.241, 1.101)
  sheet(
    'glass',
    0xf4ba77,
    0.839,
    1.054,
    1,
    1,
    (u, v) => [1.818, 1.205 + v * 1.054, (u - 0.5) * 0.839],
    [16, 267, 222, 221],
  )
  for (const z of [-0.486, 0, 0.486]) box('brass', brass, 1.812, 1.729, z, 0.039, 1.146, 0.03)
  for (const y of [0.381, 1.179, 1.825, 2.265]) box('brass', brass, 1.811, y, 0, 0.04, 0.046, 1.039)
  for (const y of [0.425, 1.197]) {
    box('brass', brass, 0.223, y, 0, 0.061, 0.061, 2.809)
    for (const s of [-1, 1]) box('brass', brass, 1.074, y, s * 1.36, 1.738, 0.061, 0.061)
  }
  for (let j = 0; j < 13; j++) box('brass', bronze, 0.223, 0.801, -1.236 + 0.206 * j, 0.029, 0.774, 0.029)
  for (const dir of [-1, 1]) {
    const z = dir * 1.36
    for (let j = 1; j <= 7; j++) {
      const x = 0.223 + 0.211 * j
      box('brass', bronze, x, 0.801, z, 0.03, 0.774, 0.03)
      if (!low) box('brass', brass, x, 0.824, z, 0.054, 0.132, 0.054)
    }
    for (const x of [0.223, 1.846]) {
      drum('brass', bronze, x, 1.406, z, 0.046, 2.391, 'y', 8)
      for (const y of [0.371, 1.174, 2.526]) drum('brass', brass, x, y, z, 0.069, 0.124, 'y', 8)
    }
    const x = 0.228,
      y = 1.519
    drum('metal', black, x, y, z, 0.146, 0.326, 'y')
    drum('brass', brass, x, y + 0.153, z, 0.175, 0.042, 'y')
    drum('brass', bronze, x, y - 0.157, z, 0.175, 0.041, 'y')
    drum('brass', brass, x - 0.137, y, z, 0.127, 0.114, 'x')
    drum('lens', new THREE.Color(4.2, 0.044, 0.005), x - 0.204, y, z, 0.09, 0.037, 'x')
    drum('brass', brass, x, y, z + dir * 0.136, 0.112, 0.083)
    drum('lens', new THREE.Color(2.81, 0.031, 0.004), x, y, z + dir * 0.182, 0.084, 0.026)
  }
  function badge(x, z, rear) {
    const axis = rear ? 'x' : 'z'
    const face = (mat, colour, radius, offset) => {
      drum(mat, colour, x - (rear ? offset : 0), 0.811, z + (rear ? 0 : offset), radius, 0.049, axis, low ? 12 : 24)
    }
    for (const s of [-1, 1])
      for (let j = 0; j < 3; j++) {
        const d = s * (0.464 - j * 0.044),
          size = 0.541 - j * 0.088
        box(
          'brass',
          brass,
          x + (rear ? 0 : d),
          0.948 - j * 0.104,
          z + (rear ? d : 0),
          rear ? 0.037 : size,
          0.067,
          rear ? size : 0.037,
        )
      }
    face('brass', brass, 0.375, 0.026)
    face('metal', red, 0.331, 0.061)
    for (let i = 0; i < 12; i++) {
      sheet('brass', brass, 0.074, 0.18, 1, 1, (u, v) => {
        const a = (PI * (i + (0.5 - u) * 0.662 * (1 - v))) / 6
        const span = cos(a) * (0.113 + v * 0.18)
        return [x + (rear ? -0.09 : span), 0.811 + sin(a) * (0.113 + v * 0.18), z + (rear ? span : 0.09)]
      })
    }
    face('brass', brass, 0.127, 0.099)
  }
  badge(0.164, 0, true)
  badge(1.062, 1.399, false)
}

export function createExpress({ metal, wood, low }) {
  const group = new THREE.Group()
  group.name = 'Sunwake Limited'
  const materials = finishes(metal, wood, low)
  for (const [id, name] of names.entries()) {
    const car = new THREE.Group()
    car.name = 'Express ' + name
    car.position.x = 18 * id
    group.add(car)
    const b = builder(car, materials)
    chassis(b, low)
    coachwork(b, id, id === 0 ? 1.94 : 0.19, low)
    canopy(b, low)
    if (id === 0) veranda(b, low)
    b.finish()
  }
  return group
}
