import { capture, stageImages, type Device, type Reflections } from '../environment.ts'
import type { PictureBank } from '../pictures.ts'
import { readBake, type Bake } from '../bake.ts'
import type { Environment } from '../options.ts'
import * as THREE from 'three'

const base = import.meta.env?.BASE_URL || './'
const root = base + 'crossing/'

interface SurfaceMaps {
  map: THREE.Texture
  normalMap: THREE.Texture
  roughnessMap: THREE.Texture
}
interface CrossingFiles {
  textures: Record<string, THREE.Texture>
  bake: Bake
  raw: ArrayBuffer
  cabin: ArrayBuffer
  boulders: ArrayBuffer
  wood: SurfaceMaps
  metal: SurfaceMaps
  rock: SurfaceMaps
}
export async function loadCrossing(renderer: Device, simple: boolean, bank?: PictureBank): Promise<CrossingFiles> {
  const { textures, image } = stageImages(renderer, simple, bank)
  async function get(url: string) {
    const r = await fetch(url)
    if (!r.ok) throw Error('The Crossing file unavailable ' + url)
    return r
  }
  const suffix = simple ? '-s.webp' : '.webp'
  const [bake, raw, cabin, boulders] = await Promise.all([
    get(root + 'bake.json').then(async (r) => readBake(await r.json())),
    get(root + 'field.bin').then((r) => r.arrayBuffer()),
    get(root + 'cabin.bin').then((r) => r.arrayBuffer()),
    get(root + 'boulders.bin').then((r) => r.arrayBuffer()),
    ...['light-sky', 'light-warm'].map((k) => image(k, root + k + suffix)),
    ...['rock', 'wood', 'metal'].flatMap((k) =>
      ['', '-n', '-arm'].map((part) => image(k + part, root + k + part + suffix, !part, true)),
    ),
    image('sky', root + 'sky.webp'),
  ])
  function pbr(name: string) {
    return { map: textures[name], normalMap: textures[name + '-n'], roughnessMap: textures[name + '-arm'] }
  }
  return { textures, bake, raw, cabin, boulders, wood: pbr('wood'), metal: pbr('metal'), rock: pbr('rock') }
}

export function sky(
  group: THREE.Group,
  renderer: THREE.WebGLRenderer,
  texture: THREE.Texture,
  uniforms: Environment,
): Reflections {
  const haze = { value: 1 }
  const dome = new THREE.Mesh(
    new THREE.BoxGeometry(10, 10, 10),
    new THREE.ShaderMaterial({
      uniforms: { haze, skyPhoto: { value: texture }, blue: uniforms.blue, gain: uniforms.gain },
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;
      }`,
      fragmentShader: `varying vec3 ray;
      uniform sampler2D skyPhoto;
      uniform float gain,blue,haze;
      void main(){
        vec3 n=normalize(ray);
        vec2 st=vec2(.5+atan(n.z,n.x)/6.2831853,.5+asin(n.y)/3.14159265);
        vec3 rgb=texture2D(skyPhoto,st).rgb;
        vec3 light=rgb*rgb*5.;
        float veil=1.-smoothstep(.075,.255,n.y);
        gl_FragColor=vec4(mix(light,vec3(.55,.69,.97),.82*veil*haze)*gain*blue,1.);
      }`,
    }),
  )
  return capture(group, renderer, dome, uniforms.gain, uniforms.blue, haze, texture)
}
