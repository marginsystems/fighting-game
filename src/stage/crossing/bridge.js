// One repeating deck span. All diagonal work stays below the tracks, with
// only the maintenance walk and telegraph line above the far deck edge.
import * as THREE from 'three'

const span = 24, rail = -1.1
const iron = 0x373338, oxide = 0x774433, red = 0x9f4124, zinc = 0xb1a693
const cedar = 0xaf764e, oak = 0x905f44, yellow = 0xedb74d

function fabrication({ metal, wood, low }) {
  const steel = new THREE.MeshStandardMaterial({
    ...metal, vertexColors: true, metalness: .49, roughness: .86, normalScale: new THREE.Vector2(.56, .56)
  })
  const timber = new THREE.MeshStandardMaterial({
    ...wood, vertexColors: true, roughness: .94, normalScale: new THREE.Vector2(.74, .74)
  })
  const amber = new THREE.MeshBasicMaterial({ vertexColors: true })
  steel.name = 'Trestle metal'
  timber.name = 'Trestle wood'
  amber.name = 'Trestle signal'
  const parts = new Map()
  const cube = new THREE.BoxGeometry()
  const round = new THREE.CylinderGeometry(.5, .5, 1, low ? 6 : 8).rotateZ(-Math.PI / 2)
  const x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3()
  const point = new THREE.Vector3(), start = new THREE.Vector3(), colour = new THREE.Color()
  const tint = new THREE.Color(5.4, 7.3, 9.2)

  // Stamp solids into one indexed batch per finish. Grain follows the beam
  // regardless of its angle. Match the same scan scale as the passing cars.
  function beam(mat, hex, from, to, height, depth = height, primitive = cube) {
    if (!parts.has(mat)) parts.set(mat, { pos: [], uv: [], rgb: [], index: [] })
    const { pos, uv, rgb, index } = parts.get(mat)
    const offset = pos.length / 3
    const { position, normal, uv: tex } = primitive.attributes
    start.fromArray(from)
    x.fromArray(to).sub(start)
    const length = x.length()
    start.addScaledVector(x, .5)
    if (Math.abs(x.y) > length * .95) y.set(0, 0, 1)
    else y.set(0, 1, 0)
    z.crossVectors(x, y).setLength(depth)
    y.crossVectors(z, x).setLength(height)
    colour.set(hex)
    if (mat === steel) colour.multiply(tint)
    if (mat === timber) colour.multiplyScalar(3.65)
    const tile = mat === timber ? 1.4 : 2
    for (let i = 0; i < position.count; i++) {
      point.copy(start).addScaledVector(x, position.getX(i))
        .addScaledVector(y, position.getY(i)).addScaledVector(z, position.getZ(i))
      pos.push(point.x, point.y, point.z)
      const end = Math.abs(normal.getX(i)) > .9, top = Math.abs(normal.getY(i)) > .9
      const w = primitive === round ? Math.PI * depth : end ? depth : length
      const h = primitive === round ? end ? height : length : top ? depth : height
      uv.push((tex.getX(i) * w + offset % 17 * .123) / tile, (tex.getY(i) * h + offset % 23 * .149) / tile)
      const ao = normal.getY(i) < -.75 ? .67 : 1
      rgb.push(colour.r * ao, colour.g * ao, colour.b * ao)
    }
    for (const i of primitive.index.array) index.push(offset + i)
  }
  function block(mat, hex, x, y, z, w, h, d) {
    beam(mat, hex, [x - w / 2, y, z], [x + w / 2, y, z], h, d)
  }
  function rod(mat, hex, a, b, diameter) {
    beam(mat, hex, a, b, diameter, diameter, round)
  }
  function assemble(group) {
    cube.dispose()
    round.dispose()
    const transform = new THREE.Matrix4()
    for (const [mat, { pos, uv, rgb, index }] of parts) {
      const geometry = new THREE.BufferGeometry()
      geometry.setIndex(index)
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3))
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
      geometry.computeVertexNormals()
      const mesh = new THREE.InstancedMesh(geometry, mat, 5)
      mesh.name = mat.name
      mesh.receiveShadow = true
      for (let i = 0; i < mesh.count; i++) mesh.setMatrixAt(i, transform.makeTranslation((i - 2) * span, 0, 0))
      group.add(mesh)
    }
  }
  return { steel, timber, amber, beam, block, rod, assemble }
}

function deck({ steel, timber, beam, block, rod }, low) {
  for (const dir of [-1, 1]) {
    const z = dir * .749
    // Rail head, web, foot and plate. The wheel treads run at y = -1.10.
    block(steel, zinc, 12, rail - .022, z, span, .044, .082)
    block(steel, iron, 12, rail - .088, z, span, .088, .031)
    block(steel, oxide, 12, rail - .146, z, span, .028, .162)
    for (let i = 0; i < 4; i++) {
      const x = i * 6 + 1.3
      block(steel, oxide, x, rail - .085, z + .036, .684, .079, .041)
      if (!low) for (const dx of [-.25, -.09, .09, .25]) {
        block(steel, zinc, x + dx, rail - .084, z + .065, .031, .031, .026)
      }
    }
    const girder = dir * 1.061
    block(steel, oxide, 12, -2.021, girder, span, .812, .141)
    for (const y of [-1.566, -2.459]) block(steel, red, 12, y, girder, span, .103, .335)
    for (let i = 0; i < 16; i++) {
      const x = .75 + i * 1.5
      block(steel, red, x, -2.025, girder, .078, .811, .291)
      if (!low && dir === 1) {
        for (const y of [-1.727, -2.025, -2.315]) block(steel, zinc, x, y, girder + .154, .039, .039, .027)
      }
    }
    for (const x of [4, 8]) {
      block(steel, iron, x, -2.569, girder, .575, .142, .51)
      const foot = x === 4 ? 1 : 11
      beam(steel, oxide, [x, -2.627, girder], [foot, -25, dir * 3.089], .43, .436)
    }
    beam(steel, red, [4, -2.671, girder], [8.563, -6.91, dir * 1.449], .183, .18)
    beam(steel, red, [8, -2.671, girder], [3.437, -6.91, dir * 1.449], .183, .18)
    block(steel, iron, 6, -6.909, dir * 1.449, 5.529, .243, .329)
  }
  for (let i = 0; i < 40; i++) {
    const x = i * .6 + .3
    const y = low ? -1.388 : -1.398
    beam(timber, i % 3 ? oak : cedar, [x, y, -1.374], [x, y, 1.374], low ? .256 : .236, .249)
    if (!low) for (const z of [-.749, .749]) block(steel, iron, x, -1.269, z, .187, .022, .297)
  }
  // Narrow maintenance walk with a dropped cable to preserve the sightline.
  for (let i = 0; i < 3; i++) block(timber, i === 1 ? oak : cedar, 12, -1.381, -1.496 - i * .206, span, .103, .184)
  for (let i = 0; i < 6; i++) {
    const x = i * 4
    block(steel, oxide, x, -1.535, -1.601, .16, .206, 1.14)
    beam(steel, iron, [x, -1.43, -2.037], [x, -2.34, -1.112], .097)
    block(steel, oxide, x, -1.021, -1.981, .068, .882, .074)
    block(steel, yellow, x, -.627, -1.981, .076, .087, .079)
    for (let j = 0; j < 4; j++) {
      const height = a => -.688 - .031 * a * (4 - a)
      beam(steel, iron, [x + j, height(j), -1.981], [x + j + 1, height(j + 1), -1.981], .026)
    }
  }
  for (const x of [4, 8]) {
    rod(steel, iron, [x, -2.557, -1.186], [x, -2.557, 1.186], .31)
  }
}

function lineside({ steel, timber, amber, beam, rod, block }, low) {
  // A single pole carries the two wires. Their sag ends on the same pair of
  // ceramic insulators on the following span, including at the wrap point.
  const pole = 16, post = -2.079
  rod(timber, cedar, [pole, -1.634, post], [pole, 3.379, post], .183)
  for (const y of [-1.51, -1.169, -.279, 2.524, 3.142]) {
    rod(steel, iron, [pole, y, post], [pole, y + .069, post], .215)
  }
  block(timber, oak, pole, 2.968, post, .149, .154, 1.011)
  for (const side of [-1, 1]) {
    const z = post + side * .378
    beam(steel, iron, [pole, 2.502, post], [pole, 2.913, z], .041)
    rod(steel, zinc, [pole, 3.034, z], [pole, 3.268, z], .05)
    for (const y of [3.099, 3.192]) rod(steel, 0x7eada1, [pole, y, z], [pole, y + .054, z], .136)
    const point = t => [pole + t * span, 3.153 - 1.948 * t * (1 - t), z]
    const steps = low ? 8 : 16
    for (let j = 0; j < steps; j++) beam(steel, iron, point(j / steps), point((j + 1) / steps), .017)
  }
  // Cast service box, porcelain fuse and a screened amber oil lamp.
  const x = 8
  block(steel, iron, x, -.424, post, .123, 2.212, .129)
  block(steel, oxide, x, -.673, post, .546, .742, .294)
  block(steel, iron, x, -.651, -1.927, .46, .63, .042)
  block(steel, red, x, -.278, post, .624, .074, .381)
  if (!low) {
    for (let j = 0; j < 4; j++) block(steel, zinc, x, -.49 - j * .054, -1.892, .284, .017, .047)
    rod(steel, oxide, [x + .174, -.326, post], [x + .174, .265, post], .048)
    block(steel, zinc, x + .174, .254, post, .093, .119, .082)
    block(steel, oxide, x + .08, .211, post, .242, .062, .062)
  }
  block(steel, yellow, x, .177, post, .131, .246, .138)
  rod(steel, iron, [x, .513, post], [x, .933, post], .316)
  rod(steel, red, [x, .901, post], [x, .975, post], .396)
  rod(steel, iron, [x, .96, post], [x, 1.059, post], .172)
  rod(steel, zinc, [x, .737, post + .065], [x, .737, post + .234], .252)
  rod(amber, new THREE.Color(2.76, .792, .087), [x, .737, post + .227], [x, .737, post + .256], .185)
}

export function createBridge({ metal, wood, low }) {
  const group = new THREE.Group()
  group.name = 'Canyon trestle'
  group.position.z = -6.6
  const b = fabrication({ metal, wood, low })
  deck(b, low)
  lineside(b, low)
  b.assemble(group)
  return {
    group,
    update(distance) {
      // Use absolute metres, so seeking a replay does not lose the track phase.
      group.position.x = -THREE.MathUtils.euclideanModulo(distance, span)
    }
  }
}
