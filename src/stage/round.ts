import * as THREE from 'three'
import { envDefines } from './steel.ts'

const WIDE = 64
const LEVELS = [0.0525, 0.105, 0.21, 0.605, 1, 1, 1]

interface Round {
  texture: THREE.CubeTexture
  draw(from: THREE.Texture): void
  dispose(): void
}

export function createRound(renderer: THREE.WebGLRenderer): Round {
  const target = new THREE.WebGLCubeRenderTarget(WIDE, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    generateMipmaps: false,
    depthBuffer: false,
  })
  const { texture } = target
  texture.mipmaps = LEVELS.map((_, level) => ({ data: new Uint8Array(0), width: WIDE >> level, height: WIDE >> level }))
  const draw = (from: THREE.Texture) => {
    const uniforms = { envMap: { value: from }, uRough: { value: 0 }, uFace: { value: 0 } }
    const material = new THREE.ShaderMaterial({
      uniforms,
      defines: { ...envDefines(from), ENVMAP_TYPE_CUBE_UV: '' },
      depthTest: false,
      depthWrite: false,
      vertexShader: 'varying vec2 at; void main() { at = uv * 2. - 1.; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `
uniform sampler2D envMap; uniform float uRough; uniform int uFace; varying vec2 at;
#include <common>
#include <cube_uv_reflection_fragment>
void main() {
  vec3 d = uFace == 0 ? vec3(1., -at.y, -at.x) : uFace == 1 ? vec3(-1., -at.y, at.x) : uFace == 2 ? vec3(at.x, 1., at.y) : uFace == 3 ? vec3(at.x, -1., -at.y) : uFace == 4 ? vec3(at, 1.) * vec3(1., -1., 1.) : vec3(-at, -1.);
  gl_FragColor = vec4(textureCubeUV(envMap, d, uRough).rgb, 1.);
}`,
    })
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material)
    quad.frustumCulled = false
    const scene = new THREE.Scene()
    scene.add(quad)
    const camera = new THREE.Camera()
    const was = renderer.getRenderTarget()
    for (const [level, rough] of LEVELS.entries())
      for (let face = 0; face < 6; face++) {
        uniforms.uRough.value = rough
        uniforms.uFace.value = face
        target.viewport.set(0, 0, WIDE >> level, WIDE >> level)
        renderer.setRenderTarget(target, face, level)
        renderer.render(scene, camera)
      }
    renderer.setRenderTarget(was)
    quad.geometry.dispose()
    material.dispose()
  }
  return { texture, draw, dispose: () => target.dispose() }
}
