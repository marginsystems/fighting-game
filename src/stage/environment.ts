import { PMREMGenerator, Scene, TextureLoader, RepeatWrapping, SRGBColorSpace } from 'three'
import type { Group, Mesh, Texture, WebGLRenderer, WebGLRenderTarget } from 'three'
import type { Textures } from './options.ts'

export interface Device {
  capabilities: { getMaxAnisotropy: () => number }
}
interface Images {
  textures: Textures
  image: (name: string, url: string, srgb?: boolean, repeat?: boolean, crowd?: boolean) => Promise<void>
}
export function stageImages(renderer: Device): Images {
  const loader = new TextureLoader()
  const textures: Textures = {}
  const image = async (name: string, url: string, srgb = false, repeat = false, crowd = false) => {
    const t = await loader.loadAsync(url)
    t.flipY = !crowd
    if (srgb) t.colorSpace = SRGBColorSpace
    if (repeat) t.wrapS = t.wrapT = RepeatWrapping
    t.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), repeat ? 16 : 4)
    textures[name] = t
  }
  return { textures, image }
}

export interface Reflections {
  readonly texture: Texture
  dispose(): void
}
type Level = { value: number }
export function capture(
  group: Group,
  renderer: WebGLRenderer,
  dome: Mesh,
  gain: Level,
  blue?: Level,
  haze?: Level,
): Reflections {
  dome.frustumCulled = false
  dome.renderOrder = 4
  const room = new Scene()
  let env: WebGLRenderTarget
  function redraw() {
    const gen = new PMREMGenerator(renderer),
      old = env
    const level = gain.value,
      cool = blue?.value
    gain.value = 1
    if (blue) blue.value = 1
    if (haze) haze.value = 0
    room.add(dome)
    try {
      env = gen.fromScene(room, 0, 0.1, 100)
      if (old && group.parent instanceof Scene && group.parent.environment === old.texture)
        group.parent.environment = env.texture
      old?.dispose()
    } finally {
      gain.value = level
      if (blue && cool !== undefined) blue.value = cool
      if (haze) haze.value = 1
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
