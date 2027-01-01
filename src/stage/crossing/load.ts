// @ts-nocheck
import * as THREE from 'three'

const base = import.meta.env?.BASE_URL || './'
const root = base + 'crossing/'

export async function loadCrossing(renderer, simple) {
  const loader = new THREE.TextureLoader(),
    textures = {}
  async function get(url, json = false) {
    const r = await fetch(url)
    if (!r.ok) throw Error('The Crossing file unavailable ' + url)
    return json ? r.json() : r.arrayBuffer()
  }
  async function image(name, url, srgb = false, repeat = false) {
    const t = await loader.loadAsync(url)
    t.flipY = true
    if (srgb) t.colorSpace = THREE.SRGBColorSpace
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), repeat ? 16 : 4)
    textures[name] = t
  }
  const suffix = simple ? '-s.webp' : '.webp'
  const [bake, raw] = await Promise.all([
    get(root + 'bake.json', true),
    get(root + 'field.bin'),
    ...['light-sky', 'light-warm'].map((k) => image(k, root + k + suffix)),
    ...['rock', 'wood', 'metal'].flatMap((k) =>
      ['', '-n', '-arm'].map((part) => image(k + part, root + k + part + suffix, !part, true)),
    ),
    image('sky', root + 'sky.webp'),
  ])
  function pbr(name) {
    return { map: textures[name], normalMap: textures[name + '-n'], roughnessMap: textures[name + '-arm'] }
  }
  return { textures, bake, raw, wood: pbr('wood'), metal: pbr('metal'), rock: pbr('rock') }
}

export function sky(group, renderer, texture, uniforms) {
  const dome = new THREE.Mesh(
    new THREE.BoxGeometry(10, 10, 10),
    new THREE.ShaderMaterial({
      uniforms: { skyPhoto: { value: texture }, blue: uniforms.blue, gain: uniforms.gain },
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;
      }`,
      fragmentShader: `varying vec3 ray;
      uniform sampler2D skyPhoto;
      uniform float gain,blue;
      void main(){
        vec3 n=normalize(ray);
        vec2 st=vec2(.5+atan(n.z,n.x)/6.2831853,.5+asin(n.y)/3.14159265);
        vec3 rgb=texture2D(skyPhoto,st).rgb;
        vec3 light=rgb*rgb*5.;
        float veil=1.-smoothstep(.01,.225,n.y);
        gl_FragColor=vec4(mix(light,vec3(.68,.67,.83),.76*veil)*gain*blue,1.);
      }`,
    }),
  )
  dome.frustumCulled = false
  dome.renderOrder = 4
  const room = new THREE.Scene()
  let env
  function redraw() {
    const gen = new THREE.PMREMGenerator(renderer),
      old = env
    const level = uniforms.gain.value,
      blue = uniforms.blue.value
    uniforms.gain.value = uniforms.blue.value = 1
    room.add(dome)
    try {
      env = gen.fromScene(room, 0, 0.1, 100)
      if (old && group.parent?.environment === old.texture) group.parent.environment = env.texture
      old?.dispose()
    } finally {
      uniforms.gain.value = level
      uniforms.blue.value = blue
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
