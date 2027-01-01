import * as THREE from 'three'
import type { ColorRepresentation } from 'three'
import type { Finishes } from './coachLivery.ts'

const { PI, cos, sin } = Math
type Batch = { p: number[]; uv: number[]; rgb: number[]; index: number[] }
type Sample = [number, number, number, number?, number?, number?, number?]
type Rect = [number, number, number, number]
export type Finish = keyof Finishes

function recess(mat: Finish, y: number, z: number) {
  if (mat === 'pane' || mat === 'lens' || y < 0.84 || y > 2.64) return 1
  const { smoothstep } = THREE.MathUtils
  const eave = 1 - 0.63 * smoothstep(y, 2.33, 2.63)
  if (z >= 1.33) return eave
  const reveal = 0.31 + 0.69 * smoothstep(z, 0.71, 1.38)
  const shadow = 1 - 0.64 * smoothstep(y, 1.55, 2.13)
  return eave * reveal * shadow
}

export interface Builder {
  sheet: (
    mat: Finish,
    colour: ColorRepresentation,
    w: number,
    h: number,
    cols: number,
    rows: number,
    point: (u: number, v: number) => Sample,
    rect?: Rect,
  ) => void
  plate: (
    mat: Finish,
    colour: ColorRepresentation,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    rect?: Rect,
  ) => void
  box: (
    mat: Finish,
    colour: ColorRepresentation,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) => void
  drum: (
    mat: Finish,
    colour: ColorRepresentation,
    x: number,
    y: number,
    z: number,
    r: number,
    length: number,
    axis?: 'x' | 'y' | 'z',
    sides?: number,
  ) => void
  finish: () => void
}
export function builder(group: THREE.Group, materials: Finishes): Builder {
  const batches = new Map<Finish, Batch>()
  const tint = new THREE.Color()
  const metalGain = new THREE.Color(6.1, 8.8, 11.8)
  const enamelGain = new THREE.Color(7.85, 11.8, 14.4)
  function sheet(
    mat: Finish,
    colour: ColorRepresentation,
    w: number,
    h: number,
    cols: number,
    rows: number,
    point: (u: number, v: number) => Sample,
    rect?: Rect,
  ) {
    if (!materials[mat]) return
    const batch: Batch = batches.get(mat) ?? { p: [], uv: [], rgb: [], index: [] }
    batches.set(mat, batch)
    const { p, uv, rgb, index } = batch
    const base = p.length / 3
    function same(i: number, j: number) {
      return p[3 * i] === p[3 * j] && p[3 * i + 1] === p[3 * j + 1] && p[3 * i + 2] === p[3 * j + 2]
    }
    const tile = mat === 'wood' ? 1.4 : 2
    tint.set(colour)
    if (mat === 'metal') tint.multiply(metalGain)
    if (mat === 'enamel') tint.multiply(enamelGain)
    if (mat === 'wood') tint.multiplyScalar(2.05)
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++) {
        const u = i / cols,
          v = j / rows
        const [x, y, z, shade = 1, tu = u, tv = v, opacity = 1] = point(u, v)
        p.push(x, y, z)
        const exposure = shade * recess(mat, y, z)
        rgb.push(tint.r * exposure, tint.g * exposure, tint.b * exposure)
        if (mat === 'pane') rgb.push(opacity)
        if (rect) uv.push((rect[0] + tu * rect[2]) / 1024, 1 - (rect[1] + (1 - tv) * rect[3]) / 256)
        else uv.push((u * w + (base % 19) * 0.15) / tile, (v * h + (base % 23) * 0.09) / tile)
        if (i && j) {
          const a = base + (j - 1) * (cols + 1) + i - 1,
            b = a + cols + 1
          if (!same(a, b)) index.push(a, a + 1, b)
          if (!same(b, b + 1) && !same(a + 1, b + 1)) index.push(b, a + 1, b + 1)
        }
      }
  }
  function plate(
    mat: Finish,
    colour: ColorRepresentation,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    rect?: Rect,
  ) {
    sheet(mat, colour, w, h, 1, 1, (u, v) => [x + (u - 0.5) * w, y + (v - 0.5) * h, z], rect)
  }
  function box(
    mat: Finish,
    colour: ColorRepresentation,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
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
  function drum(
    mat: Finish,
    colour: ColorRepresentation,
    x: number,
    y: number,
    z: number,
    r: number,
    length: number,
    axis: 'x' | 'y' | 'z' = 'z',
    sides = 12,
  ) {
    function at(u: number, radius: number, depth: number): Sample {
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
      const material = materials[mat]
      if (!material) continue
      const geometry = new THREE.BufferGeometry()
      geometry.setIndex(index)
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(rgb, mat === 'pane' ? 4 : 3))
      geometry.computeVertexNormals()
      const mesh = new THREE.Mesh(geometry, material)
      mesh.name = group.name + ' ' + mat
      mesh.receiveShadow = mat !== 'pane' && mat !== 'lens'
      group.add(mesh)
    }
  }
  return { sheet, plate, box, drum, finish }
}
