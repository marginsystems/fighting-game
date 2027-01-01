import { isRecord } from '../../data.ts'
import * as THREE from 'three'
import { noField } from './lamps.ts'

type BodyLights = ReturnType<typeof noField> & {
  uPose: THREE.IUniform<THREE.DataTexture>
  uDqs: THREE.IUniform<number>
  uSwell: THREE.IUniform<Float32Array>
  uWork: THREE.IUniform<Float32Array>
  uTime: THREE.IUniform<number>
  uWet: THREE.IUniform<number>
  uSweat: THREE.IUniform<number>
  uField: THREE.IUniform<THREE.Vector4>
  uFlashAt: THREE.IUniform<THREE.Vector4[]>
  uFlashCol: THREE.IUniform<THREE.Vector3[]>
  uBurning: THREE.IUniform<number>
  uRim: THREE.IUniform<THREE.Vector4[]>
} & Record<'uWaveAt' | 'uWaveGo' | 'uWaveDir', THREE.IUniform<THREE.Vector4[]>>
type Lit = Pick<THREE.PointLight, 'intensity'>
export function burning(at: THREE.Vector4[], points: () => Lit[]): THREE.IUniform<number> {
  return {
    get value() {
      const own = points()
      return !own.length || own.some((l) => l.intensity > 0) || at.some((a) => a.w > 0) ? 1 : 0
    },
  }
}
export function bodyUniforms(pose: THREE.DataTexture, swell: Float32Array, points: () => Lit[] = () => []): BodyLights {
  const four = () => [0, 1, 2].map(() => new THREE.Vector4(0, 0, 0, 0)),
    flashes = [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0))
  return {
    uPose: { value: pose },
    uDqs: { value: 0.82 },
    uSwell: { value: swell },
    uWork: { value: new Float32Array(24) },
    uWaveAt: { value: four() },
    uWaveGo: { value: four() },
    uWaveDir: { value: four() },
    uTime: { value: 0 },
    uWet: { value: 0 },
    uSweat: { value: 0 },
    uField: { value: new THREE.Vector4(0, 1, 1, 1) },
    ...noField(),
    uFlashAt: { value: flashes },
    uBurning: burning(flashes, points),
    uFlashCol: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) },
    uRim: { value: [new THREE.Vector4(-0.72, 0.38, -0.8, 1), new THREE.Vector4(0.8, 0.22, -0.72, 1)] },
  }
}
export type BodyUniforms = BodyLights & {
  uRimCol: THREE.IUniform<THREE.Vector3[]>
}
export type SkinMesh = THREE.SkinnedMesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>

export { uniforms, type Uniforms } from '../../uniforms.ts'

export function materialDefines(m: THREE.Material): Record<string, unknown> | undefined {
  const soft: unknown = m.userData.soft
  if (isRecord(soft) && isRecord(soft.defines)) return soft.defines
  return 'defines' in m && isRecord(m.defines) ? m.defines : undefined
}
