import { capture, stageImages, type Device, type Reflections } from '../environment.ts'
import type { Environment } from '../options.ts'
import type { Group, Texture, WebGLRenderer } from 'three'
import * as THREE from 'three'

const base = import.meta.env?.BASE_URL || './'
const root = base + 'night-market/'

interface MarketFiles {
  textures: Record<string, Texture>
  bake: unknown
  raw: ArrayBuffer
  file: ArrayBuffer
  near: ArrayBuffer | null
}
export async function loadMarket(renderer: Device, simple: boolean): Promise<MarketFiles> {
  const actors = import.meta.env?.kit ? root : base + 'stage/'
  const portrait = simple && !import.meta.env?.kit ? base + 'phone/' : actors
  const { textures, image } = stageImages(renderer)
  async function request(url: string) {
    const r = await fetch(url)
    if (!r.ok) throw Error('Night Market file unavailable ' + url)
    return r
  }
  const get = async (url: string) => (await request(url)).arrayBuffer()
  const suffix = simple ? '-s.webp' : '.webp'
  const portraitSuffix = simple && import.meta.env?.kit ? '-s.webp' : '.webp'
  const [bake, raw, file, near] = await Promise.all([
    request(root + 'bake.json').then(async (r): Promise<unknown> => r.json()),
    get(root + 'field.bin'),
    get(actors + 'crowd.bin'),
    simple ? null : get(actors + 'crowd_near.bin').catch(() => null),
    ...['color', 'normal', 'mask'].map((k) =>
      image(k, portrait + 'crowd_' + k + portraitSuffix, k === 'color', false, true),
    ),
    ...['light-sky', 'light-warm'].map((k) => image(k, root + k + suffix)),
    ...['paving', 'timber', 'silk'].flatMap((k) =>
      ['', '-n', '-arm'].map((part) => image(k + part, root + k + part + suffix, !part, true)),
    ),
    image('sky', root + 'sky.webp'),
  ])
  return { textures, bake, raw, file, near }
}

export function sky(group: Group, renderer: WebGLRenderer, texture: Texture, uniforms: Environment): Reflections {
  const dome = new THREE.Mesh(
    new THREE.BoxGeometry(10, 10, 10),
    new THREE.ShaderMaterial({
      uniforms: { night: { value: texture }, blue: uniforms.blue, gain: uniforms.gain },
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;
      }`,
      fragmentShader: `varying vec3 ray;
      uniform sampler2D night;
      uniform float gain,blue;
      void main(){
        vec3 n=normalize(ray);
        vec2 st=vec2(.5+atan(n.z,n.x)/6.2831853,.5+asin(n.y)/3.14159265);
        vec3 rgb=texture2D(night,st).rgb;
        gl_FragColor=vec4(rgb*rgb*2.6*gain*blue,1.);
      }`,
    }),
  )
  return capture(group, renderer, dome, uniforms.gain, uniforms.blue)
}
