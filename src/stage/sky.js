// The night behind the broken windows: a real sky from Poly Haven (4096 x 2048), the same one that lit the place in Blender, and in front of it the works outside, from the blast furnace to
// the last chimney (tools/stage/works.py). Both stay at the horizon, wherever the camera goes.
import * as THREE from 'three'
import { U, AIR } from './shade.js'
import L from './layout.json'

// the part of the night that works.py has painted: degrees from left to right, the lowest and the highest line, and how much brighter it can be than sky.webp
const WORKS = { wide: 90, low: -3, high: 22.3, light: 2.5 }, f = (x) => Number(x).toFixed(4), TALL = f(WORKS.high - WORKS.low)
// sky(way): light from a direction. The picture was turned when it was made, so the moon stands behind the hall on the right
// outside(way, blur): what stands out there. The picture fills the 90 degrees behind the pour. To both long sides it goes on, turned over and half as large again: there chimneys, lamps and lit steam stand in the
// high windows too. Behind the camera its middle stands once more, in the windows over the gallery. Above it is only sky. The flame on its mast flickers
export const SKY = /* glsl */`
uniform sampler2D tSky, tWorks; uniform float uSky, uWorks;
vec3 dark(vec3 c) { return -log(max(1. - c * c * (.9 * c + .1), .004)) * (uSky / 1.1); }
vec3 sky(vec3 d) { vec3 c = dark(textureLod(tSky, vec2(atan(d.z, d.x) * .15915494 + .5, .5 - asin(clamp(d.y, -1., 1.)) * .31830989), 0.).rgb); return mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, .6); }
vec3 painted(vec2 w, vec2 gx, vec2 gy) {
  vec2 f = (w - vec2(.3862, .418)) * vec2(${f(WORKS.wide)}, ${TALL}); float near = exp(-dot(f * f, vec2(.9, .22))), t = uTime * 11.; w.x += near * .0009 * sin(t + f.y * 2.6) * clamp(.8 - f.y * .5, 0., 2.);
  return dark(textureGrad(tWorks, vec2(w.x, min(w.y, .998)), gx, gy).rgb) * uWorks * (1. + near * (.16 * sin(t * 1.3) + .12 * sin(t * 2.9 + 1.)));
}
vec3 outside(vec3 d, float blur) {
  const vec2 size = vec2(${f(WORKS.wide)}, ${TALL}); float az = atan(d.x, -d.z) * 57.29578, past = abs(az) - ${f(WORKS.wide / 2)}, turn = past / ${f(180 - WORKS.wide / 2)}, big = 1. + .5 * smoothstep(0., 25., past), high = (${f(WORKS.high)} - asin(clamp(d.y, -1., 1.)) * 57.29578 / big) / size.y, end = smoothstep(82., 96., past);
  vec2 w = vec2(past < 0. ? az / size.x + .5 : az < 0. ? turn : 1. - turn, high), b = vec2(.5 + sign(az) * (180. - abs(az)) / (size.x * 1.5), high), gx = dFdx(w) * blur, gy = dFdy(w) * blur, bx = dFdx(b) * blur, by = dFdy(b) * blur; if (uWorks < .5 || high < .001) return sky(d);
  vec3 c = end < 1. ? painted(w, gx, gy) : vec3(0.); if (end > 0.) c = mix(c, painted(b, bx, by), end);
  float gone = smoothstep(0., 12., past) * smoothstep(.30, .04, high); return gone > 0. ? mix(c, sky(d), gone) : c;
}
`

export function createSky(picture, works) {
  const uniforms = { ...U, tSky: { value: picture }, uSky: { value: L.sky.gain * .95 }, tWorks: { value: works }, uWorks: { value: works?.image?.width > 1 ? WORKS.light : 0 } }
  const material = new THREE.ShaderMaterial({ name: 'stage sky', uniforms, side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }',
    fragmentShader: `${AIR}${SKY} varying vec3 vD; void main() { vec3 d = normalize(vD); gl_FragColor = vec4(air(outside(d, 1.) * uCool, cameraPosition + d * 26.), 1.); }` })
  const dome = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), material);          // the direction is exact at every pixel, so 12 triangles are enough
  dome.name = 'sky'; dome.frustumCulled = false; dome.renderOrder = 1; dome.matrixAutoUpdate = false
  return { dome, uniforms: { tSky: uniforms.tSky, uSky: uniforms.uSky, tWorks: uniforms.tWorks, uWorks: uniforms.uWorks }, dispose() { picture.dispose(); works?.dispose(); material.dispose(); dome.geometry.dispose() } }
}
