import type * as THREE from 'three'
import type { Vec3, Quat } from '../../math.ts'
import type { SkinMesh } from './uniforms.ts'

export const MOST = 8,
  PIECES = 16,
  BONES = 32,
  ALL = 1023
export interface Plane {
  at: Vec3
  normal: Vec3
}
export interface BoundPlane extends Plane {
  joint: number
}
export interface Cuts {
  planes: Plane[]
  readonly pieces: Piece[]
  line(amount?: number, index?: number): Cuts
  open(push?: number): Cuts
  heal(): void
  land: ((at: number[], speed: number, piece: Piece) => void) | null
}
interface Bounds {
  lo: number[]
  hi: number[]
}
export interface Axis extends Bounds {
  u: Vec3
  v: Vec3
  loops: number[][][]
  from: number[]
  span: number
  dot: number
  tile: number[]
}
export interface Batch {
  kind: string
  cap?: boolean
  mesh?: SkinMesh
  geo: THREE.BufferGeometry
  mat: THREE.MeshPhysicalMaterial
  packed: THREE.ShaderMaterial
  dark: THREE.ShaderMaterial
  casts: boolean
  ranges: [number, number][]
  near: THREE.SkinnedMesh[]
  far: THREE.SkinnedMesh[]
}
export interface Shell extends Batch {
  mesh: SkinMesh
  limb: Uint8Array
  ix: Uint32Array
  own: THREE.TypedArray
  weld: Int32Array
  up: Int32Array
  solid: boolean
  at: Float32Array
  code: Uint8Array
}
export interface SectionBone {
  i: number
  a: number[]
  b: number[]
  r: number
  flesh: number
  limb: number
  spine: boolean
}
interface Tip {
  limb: number
  far: Float64Array
  tip: (Vec3 | null)[]
}
interface Partition {
  limbs: number
  side: number[]
}
interface Fragment extends Partition {
  cut: number
  box?: Bounds[]
  area: number
}
export interface Cell extends Fragment {
  code: number
  up?: Cell | null
  mid: number[]
  sq: number[]
  tips: Tip[]
  tris: number[][]
}
export interface Chain {
  kind: 'arm' | 'leg' | 'head'
  side: number
  limbs: number[]
  home: Vec3[]
  front: Vec3
  thick: number[]
  base: Quat
  bent?: Vec3
}
export interface Rope extends Chain {
  long: number[]
  ways: Vec3[]
  x: Vec3[]
  old: Vec3[]
  v: number[][]
}
interface Position {
  place: Vec3
  turn: Quat
}
interface Ball {
  r: Vec3
  size: number
}
export interface Piece extends Fragment, Position {
  centre: number[]
  speed: number[]
  spin: number[]
  size: number
  floor: number
  free: boolean
  mass: number
  inv: number[]
  points: Vec3[]
  tall: number[] | null
  balls: Ball[]
  ropes: Rope[]
  M: THREE.Matrix4
  rest: number
  asleep: boolean
  was: Position
  touch: number
  fall?: number[]
  X: Vec3
  R: number[]
  W: number[]
  im: number
  B: (Ball & { x: number; y: number; z: number })[]
  set: boolean
  at(): Vec3
}

export const WAYS = Array.from({ length: 48 }, (_, i) => {
  const y = 1 - (i + 0.5) / 24,
    r = Math.sqrt(1 - y * y),
    a = i * 2.39996
  return [Math.cos(a) * r, y, Math.sin(a) * r]
})
