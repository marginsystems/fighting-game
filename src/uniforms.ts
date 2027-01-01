import type { Data3DTexture, IUniform, Vector2, Vector3 } from 'three'
import { isRecord } from './data.ts'

export type ProbeUniforms<T = Data3DTexture> = {
  tField: IUniform<T>
  tHall: IUniform<T>
  uFieldAt: IUniform<Vector3[]>
  uFieldStep: IUniform<Vector3[]>
  uFieldN: IUniform<Vector3[]>
  uWarm: IUniform<Vector2>
}

export type Uniforms = Record<string, IUniform<unknown>>
export function uniforms(u: unknown): u is Uniforms {
  return isRecord(u) && Object.values(u).every((entry) => isRecord(entry) && 'value' in entry)
}
