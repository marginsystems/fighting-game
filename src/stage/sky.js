// The night behind the broken windows: a real sky from Poly Haven (4096 x 2048), the same one that lit the place in Blender. It stays at the horizon, wherever the camera goes.
import * as THREE from 'three'
import { U, AIR } from './shade.js'
import L from './layout.json'

// sky(way): light from a direction. The picture was turned when it was made, so the moon stands behind the hall on the right
export const SKY = /* glsl */`
uniform sampler2D tSky; uniform float uSky;
vec3 sky(vec3 d) { vec3 c = textureLod(tSky, vec2(atan(d.z, d.x) * .15915494 + .5, .5 - asin(clamp(d.y, -1., 1.)) * .31830989), 0.).rgb; return -log(max(1. - c * c * (.9 * c + .1), .004)) * (uSky / 1.1); }
`

export function createSky(picture) {
  picture.wrapS = THREE.RepeatWrapping; picture.generateMipmaps = false; picture.minFilter = THREE.LinearFilter; picture.colorSpace = THREE.NoColorSpace; picture.flipY = false; picture.needsUpdate = true
  const uniforms = { ...U, tSky: { value: picture }, uSky: { value: L.sky.gain * 1.5 } }
  const material = new THREE.ShaderMaterial({ name: 'stage sky', uniforms, side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }',
    fragmentShader: `${AIR}${SKY} varying vec3 vD; void main() { vec3 d = normalize(vD); gl_FragColor = vec4(air(sky(d) * uCool, cameraPosition + d * 26.), 1.); }` })
  const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), material); dome.name = 'sky'; dome.frustumCulled = false; dome.renderOrder = 1; dome.matrixAutoUpdate = false
  return { dome, uniforms: { tSky: uniforms.tSky, uSky: uniforms.uSky }, dispose() { picture.dispose(); material.dispose(); dome.geometry.dispose() } }
}
