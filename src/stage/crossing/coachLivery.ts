import type { RailMaterials } from './deck-joinery.ts'
import * as THREE from 'three'
import type { MeshStandardMaterialParameters } from 'three'
import { coachNames } from './coachLayout.ts'
import type { CabinUniforms } from './cabinLight.ts'
import { glaze, shadeCabin, vista } from './cabinShade.ts'

const peacock = 0x0a4a58
const oxblood = 0x6a1214
export const red = 0x7a1a16
export const cream = 0xb9b0a0
export const brass = 0xb08a58
export const bronze = 0x6e4c30
export const iron = 0x373436
export const shadow = 0x0c171b
export const black = 0x1d1819

const livery = [
  { paint: peacock, belt: oxblood, curtain: 0x6e1c1a },
  { paint: oxblood, belt: 0x0a4250, curtain: 0x1d4a4c },
  { paint: 0x0a3c46, belt: oxblood, curtain: 0x6a1e1a },
  { paint: 0x0d4440, belt: 0x6a1c16, curtain: 0x7a5a34 },
  { paint: 0x66181a, belt: 0x0a3a44, curtain: 0x1f4650 },
  { paint: peacock, belt: 0x6a1a16, curtain: 0x64201c },
]

interface Colours {
  paint: number
  belt: number
  curtain: number
}
export function colours(id: number): Colours {
  return livery[id]
}

function lettering(low: boolean) {
  const canvas = globalThis.document?.createElement?.('canvas')
  if (!canvas) return null
  canvas.width = low ? 1024 : 2048
  canvas.height = canvas.width / 4
  const ctx = canvas.getContext?.('2d')
  if (!ctx) return null
  ctx.scale(canvas.width / 1024, canvas.height / 256)
  ctx.textAlign = 'center'
  ctx.font = 'bold 80px Georgia, serif'
  ctx.fillStyle = '#fff4cf'
  ctx.fillText('S U N W A K E   L I M I T E D', 512, 76, 982)
  ctx.font = 'bold 40px Georgia, serif'
  coachNames.forEach((name, i) => {
    const x = (i % 3) * 340 + 170
    ctx.fillText('·  ' + name.toUpperCase() + '  ·', x, i < 3 ? 155 : 227, 310)
  })
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 16
  return map
}

export type CoachOptions = RailMaterials & { cabin?: CabinUniforms }

export interface Finishes {
  metal: THREE.MeshStandardMaterial
  enamel: THREE.MeshStandardMaterial
  wood: THREE.MeshStandardMaterial
  brass: THREE.MeshStandardMaterial
  velvet: THREE.MeshStandardMaterial
  pane: THREE.MeshStandardMaterial
  signs: THREE.MeshStandardMaterial | null
  lens: THREE.MeshBasicMaterial
  vista: THREE.ShaderMaterial
}
export function finishes({ metal, wood, low, cabin }: CoachOptions): Finishes {
  const map = lettering(low)
  const standard = (options: MeshStandardMaterialParameters) =>
    new THREE.MeshStandardMaterial({ vertexColors: true, ...options })
  const materials = {
    metal: standard({ ...metal, normalScale: new THREE.Vector2(0.34, 0.34), metalness: 0.5, roughness: 0.84 }),
    enamel: standard({
      ...metal,
      normalScale: new THREE.Vector2(0.16, 0.16),
      metalness: 0.18,
      roughness: 0.42,
      envMapIntensity: 0.5,
    }),
    wood: standard({ ...wood, normalScale: new THREE.Vector2(0.44, 0.44), roughness: 0.9, envMapIntensity: 0.31 }),
    brass: standard({
      normalMap: metal.normalMap ?? null,
      roughnessMap: metal.roughnessMap ?? null,
      normalScale: new THREE.Vector2(0.086, 0.086),
      metalness: 0.85,
      roughness: 0.5,
      envMapIntensity: 0.7,
    }),
    velvet: standard({ roughness: 0.98, envMapIntensity: 0.22 }),
    pane: standard({
      roughnessMap: metal.roughnessMap ?? null,
      normalMap: metal.normalMap ?? null,
      normalScale: new THREE.Vector2(0.027, 0.027),
      roughness: 0.24,
      metalness: 1,
      transparent: true,
      opacity: 0.37,
      depthWrite: false,
      envMapIntensity: 0.39,
    }),
    signs: map && standard({ map, alphaTest: 0.35, emissiveMap: map, emissive: 0x442b13, roughness: 0.42 }),
    lens: new THREE.MeshBasicMaterial({ vertexColors: true }),
    vista: vista(cabin),
  }
  for (const [name, mat] of Object.entries(materials)) if (mat) mat.name = 'Express ' + name
  if (cabin) {
    for (const mat of [materials.metal, materials.enamel, materials.wood]) shadeCabin(mat, cabin, low, 'plain')
    shadeCabin(materials.brass, cabin, low, 'patina')
    shadeCabin(materials.velvet, cabin, low, 'weave')
    Object.assign(materials.pane, { roughness: 0.12, envMapIntensity: 1, opacity: 1 })
    glaze(materials.pane, cabin)
  }
  return materials
}
