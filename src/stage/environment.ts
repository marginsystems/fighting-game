import { PMREMGenerator, Scene } from 'three'
import type { Group, Mesh, Texture, WebGLRenderer, WebGLRenderTarget } from 'three'
import type { Textures } from './options.ts'
import { fresh, pictureBank, type PictureBank, type PictureCard } from './pictures.ts'

export interface Device {
  capabilities: { getMaxAnisotropy: () => number }
  initTexture?: WebGLRenderer['initTexture']
  domElement?: EventTarget
}
interface Images {
  textures: Textures
  image: (name: string, url: string, srgb?: boolean, repeat?: boolean, crowd?: boolean, four?: boolean) => Promise<void>
}
function asCard(renderer: Device): PictureCard | null {
  return renderer.initTexture
    ? { initTexture: renderer.initTexture.bind(renderer), domElement: renderer.domElement }
    : null
}
export function stageImages(renderer: Device, small = false, bank?: PictureBank): Images {
  const own = bank ?? pictureBank(asCard(renderer), small)
  const textures: Textures = {}
  const image = async (name: string, url: string, srgb = false, repeat = false, crowd = false, four = false) => {
    textures[name] = await own.load(url, {
      srgb,
      wrap: repeat,
      aniso: Math.min(renderer.capabilities.getMaxAnisotropy(), repeat ? 16 : 4),
      four,
      flip: !crowd,
    })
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
  sky?: Texture,
): Reflections {
  dome.frustumCulled = false
  dome.renderOrder = 4
  const room = new Scene()
  let env: WebGLRenderTarget
  let gone = false
  function redraw() {
    if (gone) return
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
  const restore = () => {
    if (gone) return
    if (!sky) {
      redraw()
      return
    }
    fresh(sky)
      .then(() => redraw())
      .catch((e: unknown) => console.warn('stage: without new reflections', e instanceof Error ? e.message : String(e)))
  }
  redraw()
  renderer.domElement.addEventListener('webglcontextrestored', restore)
  return {
    get texture() {
      return env.texture
    },
    dispose() {
      gone = true
      renderer.domElement.removeEventListener('webglcontextrestored', restore)
      env.dispose()
    },
  }
}
