import type { RailMaterials } from './deck-joinery.ts'
import * as THREE from 'three'
import type { MeshStandardMaterialParameters } from 'three'
import { coachNames } from './coachLayout.ts'

const peacock = 0x0c5960
export const red = 0xb73920
export const cream = 0xc2b7a2
export const brass = 0xc39764
export const bronze = 0x825634
export const iron = 0x373436
export const shadow = 0x0c171b
export const black = 0x1d1819

const livery = [
  { paint: peacock, belt: red, curtain: 0xb52516 },
  { paint: 0x872017, belt: 0x01474a, curtain: 0x145753 },
  { paint: 0x064347, belt: red, curtain: 0x9e1a12 },
  { paint: 0x015343, belt: 0x983421, curtain: 0x892119 },
  { paint: 0x8b2a1c, belt: 0x024748, curtain: 0x065050 },
  { paint: peacock, belt: 0x922719, curtain: 0x862021 },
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

export type CoachOptions = RailMaterials

export interface Finishes {
  metal: THREE.MeshStandardMaterial
  enamel: THREE.MeshStandardMaterial
  wood: THREE.MeshStandardMaterial
  brass: THREE.MeshStandardMaterial
  velvet: THREE.MeshStandardMaterial
  pane: THREE.MeshStandardMaterial
  signs: THREE.MeshStandardMaterial | null
  lens: THREE.MeshBasicMaterial
}
export function finishes({ metal, wood, low }: CoachOptions): Finishes {
  const map = lettering(low)
  const standard = (options: MeshStandardMaterialParameters) =>
    new THREE.MeshStandardMaterial({ vertexColors: true, ...options })
  const materials = {
    metal: standard({ ...metal, normalScale: new THREE.Vector2(0.34, 0.34), metalness: 0.5, roughness: 0.84 }),
    enamel: standard({
      ...metal,
      normalScale: new THREE.Vector2(0.195, 0.195),
      metalness: 0.26,
      roughness: 0.49,
      envMapIntensity: 0.46,
    }),
    wood: standard({ ...wood, normalScale: new THREE.Vector2(0.44, 0.44), roughness: 0.9, envMapIntensity: 0.31 }),
    brass: standard({
      normalMap: metal.normalMap ?? null,
      roughnessMap: metal.roughnessMap ?? null,
      normalScale: new THREE.Vector2(0.086, 0.086),
      metalness: 0.8,
      roughness: 0.42,
      envMapIntensity: 0.81,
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
  }
  for (const [name, mat] of Object.entries(materials)) if (mat) mat.name = 'Express ' + name
  return materials
}
