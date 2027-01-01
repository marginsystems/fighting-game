import * as THREE from 'three'

const base = import.meta.env?.BASE_URL || './'
const root = base + 'crossing/'

type Volume = { counts: number[]; origin: number[]; spacing: number[] }
type Bake = { field: { volumes: Volume[]; range: number; samples: number }; floorSamples: number }
type Device = { capabilities: { getMaxAnisotropy: () => number } }
type Atmosphere = { blue: { value: number }; gain: { value: number } }

export async function loadCrossing(renderer: Device, simple: boolean) {
  const loader = new THREE.TextureLoader(),
    textures: Record<string, THREE.Texture> = {}
  async function get(url: string) {
    const r = await fetch(url)
    if (!r.ok) throw Error('The Crossing file unavailable ' + url)
    return r
  }
  async function image(name: string, url: string, srgb = false, repeat = false) {
    const t = await loader.loadAsync(url)
    t.flipY = true
    if (srgb) t.colorSpace = THREE.SRGBColorSpace
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), repeat ? 16 : 4)
    textures[name] = t
  }
  const suffix = simple ? '-s.webp' : '.webp'
  const [bake, raw] = await Promise.all([
    get(root + 'bake.json').then(async (r): Promise<Bake> => r.json()),
    get(root + 'field.bin').then((r) => r.arrayBuffer()),
    ...['light-sky', 'light-warm'].map((k) => image(k, root + k + suffix)),
    ...['rock', 'wood', 'metal'].flatMap((k) =>
      ['', '-n', '-arm'].map((part) => image(k + part, root + k + part + suffix, !part, true)),
    ),
    image('sky', root + 'sky.webp'),
  ])
  function pbr(name: string) {
    return { map: textures[name], normalMap: textures[name + '-n'], roughnessMap: textures[name + '-arm'] }
  }
  return { textures, bake, raw, wood: pbr('wood'), metal: pbr('metal'), rock: pbr('rock') }
}

export function sky(group: THREE.Group, renderer: THREE.WebGLRenderer, texture: THREE.Texture, uniforms: Atmosphere) {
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
  dome.frustumCulled = false
  dome.renderOrder = 4
  const room = new THREE.Scene()
  let env: THREE.WebGLRenderTarget
  function redraw() {
    const gen = new THREE.PMREMGenerator(renderer),
      old = env
    const level = uniforms.gain.value,
      blue = uniforms.blue.value
    uniforms.gain.value = uniforms.blue.value = 1
    haze.value = 0
    room.add(dome)
    try {
      env = gen.fromScene(room, 0, 0.1, 100)
      if (old && group.parent instanceof THREE.Scene && group.parent.environment === old.texture)
        group.parent.environment = env.texture
      old?.dispose()
    } finally {
      uniforms.gain.value = level
      uniforms.blue.value = blue
      haze.value = 1
      group.add(dome)
      gen.dispose()
    }
  }
  redraw()
  renderer.domElement.addEventListener('webglcontextrestored', redraw)
  return {
    get texture() {
      return env.texture
    },
    dispose() {
      renderer.domElement.removeEventListener('webglcontextrestored', redraw)
      env.dispose()
    },
  }
}
