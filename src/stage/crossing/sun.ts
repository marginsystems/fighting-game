import { Vector3 } from 'three'

export const SUN: readonly [number, number, number] = [-0.47759, 0.58269, 0.65756]
export const sunWay = new Vector3(...SUN).normalize()
export const sunGlsl = `vec3(${SUN.join(', ')})`
