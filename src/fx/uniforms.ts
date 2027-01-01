import * as THREE from 'three'
export function uniforms(): FxUniforms {
  const v3 = () => new THREE.Vector3()
  return {
    uClock: { value: new THREE.Vector2() },
    uShut: { value: 1 },
    uPix: { value: 0.001 },
    uLampDir: { value: [v3(), v3(), v3()] },
    uLampCol: { value: [v3(), v3(), v3()] },
    uSky: { value: v3() },
    uGround: { value: v3() },
    uOpen: { value: 0 },
    uFlashAt: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) },
    uFlashCol: { value: [v3(), v3(), v3(), v3()] },
  }
}
export function projection(): Projection {
  return {
    on: false,
    x: 0,
    z: 0,
    ux: 1,
    uz: 0,
    vx: 0,
    vz: 1,
    back: false,
    sparks: 0,
    slag: 0,
    smoke: 0,
    flash: 0,
    liquid: 0,
    stones: 0,
    warp: 0,
  }
}
export type FxUniforms = {
  uClock: { value: THREE.Vector2 }
  uShut: { value: number }
  uPix: { value: number }
  uLampDir: { value: THREE.Vector3[] }
  uLampCol: { value: THREE.Vector3[] }
  uSky: { value: THREE.Vector3 }
  uGround: { value: THREE.Vector3 }
  uOpen: { value: number }
  uFlashAt: { value: THREE.Vector4[] }
  uFlashCol: { value: THREE.Vector3[] }
}
export interface Projection {
  on: boolean
  x: number
  z: number
  ux: number
  uz: number
  vx: number
  vz: number
  back: boolean
  sparks: number
  slag: number
  smoke: number
  flash: number
  liquid: number
  stones: number
  warp: number
}
export type FxMesh = THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
export type FxInstances = THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>
export interface LightOptions {
  real?: boolean
  key?: number
  flick?: number
}
export type FxLight = (
  x: number,
  y: number,
  z: number,
  c: number[],
  power: number,
  radius: number,
  fade: number,
  more?: LightOptions,
) => void
export type Locate = (bone: string) => number[] | null | undefined

export type FadingMesh = FxInstances & { fade: THREE.InstancedBufferAttribute }
