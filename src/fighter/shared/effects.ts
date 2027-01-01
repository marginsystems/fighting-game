import * as THREE from 'three'
import type { FlashLight } from '../../fx/lamps.ts'
import type { Chapter } from './glsl.ts'
import type { BodyPart } from './load.ts'
import type { BodyUniforms, Uniforms } from './uniforms.ts'
import type { Lamps } from './lamps.ts'

export interface SurfaceEffect {
  glsl?: Chapter
  u?: Uniforms
  own?(part: BodyPart): Uniforms | null | undefined
  update?(dt: number, real: number): void
  warm?(on: boolean): void
  reset?(keep: boolean): void
  dispose?(): void
}

type Colour = THREE.Color | number | number[]
type Pulse = Pick<FlashLight, 'at' | 'power'> & { radius?: number; colour?: Colour; color?: Colour }
export interface Lighting {
  field?: { uniforms: Uniforms } | null
  flashes?: Pulse[]
}

interface LitBody {
  field?: Lighting['field']
  lamps: Lamps
  ownRoom: boolean
  u: BodyUniforms
}
export function illuminate(body: LitBody, { field, flashes }: Lighting, fill: number): void {
  const { u, lamps } = body
  if (field !== undefined && field !== body.field) {
    body.field = field
    const targets: Uniforms = u
    if (field)
      for (const [key, source] of Object.entries(field.uniforms)) if (targets[key]) targets[key].value = source.value
    u.uField.value.set(field ? 1 : 0, field ? 0.72 : 1, field ? (body.ownRoom ? 0 : 0.72) : 1, fill)
  }
  if (!flashes) return
  const visible = flashes.filter(
    ({ at }) =>
      !lamps.points.some(
        ({ intensity, position }) =>
          intensity > 0 && Math.hypot(position.x - at[0], position.y - at[1], position.z - at[2]) < 1e-3,
      ),
  )
  for (let i = 0; i < 4; i++) {
    const f = visible[i],
      a = u.uFlashAt.value[i]
    if (!f || !(f.power > 0)) {
      a.w = 0
      continue
    }
    a.set(f.at[0], f.at[1], f.at[2], f.radius || 3)
    const c = f.colour ?? f.color ?? [1, 0.8, 0.55]
    const k = typeof c === 'number' ? new THREE.Color(c) : c
    const out = u.uFlashCol.value[i]
    if (k instanceof THREE.Color) out.set(k.r, k.g, k.b)
    else out.set(k[0], k[1], k[2])
    out.multiplyScalar(f.power)
  }
}
