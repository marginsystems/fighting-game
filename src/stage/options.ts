import type {
  PlaneGeometry,
  ShaderMaterial,
  DirectionalLight,
  SpotLight,
  Group,
  Texture,
  Mesh,
  Object3D,
  PerspectiveCamera,
  Vector3,
  Vector4,
  Raycaster,
} from 'three'
import type { FlashLight } from '../fx/lamps.ts'
import type { Volume } from './bake.ts'
import type { StageLight } from './light.ts'
import type { createGears } from './gears.ts'
import type { createFurnace } from './furnace.ts'
import type { createHammer } from './hammer.ts'
import type { createFlood } from './flood.ts'
import type { createCrane } from './crane.ts'
import type layout from './layout.json'
import type { WebGLRenderer, WebGLRenderTarget } from 'three'

export interface StageOptions {
  renderer: WebGLRenderer
  quality?: string
  reflection?: WebGLRenderTarget | null
  id?: string | null
}

export type StageNodes = Record<string, Object3D>
export type { Uniforms } from '../uniforms.ts'
export type Textures = Record<string, Texture>
export interface StageFighter {
  x: number
  y?: number
  z?: number
  vx?: number
  vy?: number
  face?: number
}
export interface StageFlash extends Partial<Pick<FlashLight, 'power' | 'radius'>> {
  at: FlashLight['at'] | { x: number; y: number; z: number }
  colour: FlashLight['colour'] | { r: number; g: number; b: number }
}
export interface StageFrame {
  camera?: PerspectiveCamera
  fighters?: StageFighter[]
  flashes?: (StageFlash | null)[]
  stroll?: { x: number; z: number } | null
}
export interface Slam {
  x?: number
  z?: number
  power?: number
}
export interface Wall {
  side?: number
  y?: number
  power?: number
}
export interface Gust {
  x?: number
  dir?: number
  power?: number
}
export interface FlashUniforms {
  uFlashAt: { value: Vector4[] }
  uFlashCol: { value: Vector3[] }
}
export interface Environment {
  blue: { value: number }
  gain: { value: number }
}
export interface Props {
  gears?: NonNullable<ReturnType<typeof createGears>>['api']
  hammer?: NonNullable<ReturnType<typeof createHammer>>['api']
  furnace?: NonNullable<ReturnType<typeof createFurnace>>['api']
  crane?: NonNullable<ReturnType<typeof createCrane>>['api']
  flood?: NonNullable<ReturnType<typeof createFlood>>['api']
}
export interface Lights {
  key: DirectionalLight
  moon: DirectionalLight
  door: DirectionalLight
  pour: SpotLight
}
interface Ripples {
  ripple(x: number, z: number, power: number): void
  still(): void
}
export interface StageFloor extends Ripples {
  update(dt: number, fighters: StageFighter[]): void
}
export interface PavedSurface extends StageFloor {
  ground: Mesh<PlaneGeometry, ShaderMaterial>
  meshes: Mesh<PlaneGeometry, ShaderMaterial>[]
}
export interface Stage {
  place: string
  paved?: string
  group: Group
  readonly env: Texture
  field: StageLight['field']
  ground: Mesh | null
  light: StageLight
  lights: Lights
  steel: { shared: FlashUniforms }
  floor?: Ripples
  props: Props
  nodes: StageNodes
  layout: typeof layout | { probes: Volume[]; pools?: number[][]; sun?: number[] }
  update(dt?: number, real?: number, frame?: StageFrame): void
  slam(hit?: Slam): void
  wall(hit?: Wall): number
  gust(hit?: Gust): void
  crowd?(name: string, amount?: number): void
  mood(name?: string, amount?: number): void
  tapLantern?(raycaster: Raycaster): boolean
  weather?(options?: Record<string, number | boolean>): void
  reveal?(): void
  reset(): void
  dispose(): void
}
