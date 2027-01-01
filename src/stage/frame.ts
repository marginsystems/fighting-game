import type { Stage, Textures, Lights } from './options.ts'
import type { Reflections } from './environment.ts'
import type { Post } from '../view/post.ts'
import { isDrawing, isInstancedMesh } from '../geometry.ts'
import { CanvasTexture, type Material, Sprite, InstancedBufferGeometry, type BufferGeometry } from 'three'
import type { Group } from 'three'
import type { FlashUniforms, StageFlash } from './options.ts'
import { clamp, lerp, damp } from '../math.ts'

export function flashesAt(uniforms: FlashUniforms, lights: (StageFlash | null)[], clearRadius = false): void {
  for (let i = 0; i < 4; i++) {
    const light = lights[i],
      at = uniforms.uFlashAt.value[i],
      colour = uniforms.uFlashCol.value[i]
    if (!light) {
      colour.setScalar(0)
      if (clearRadius) at.w = 0
      continue
    }
    const p = light.at,
      c = light.colour,
      r = light.radius || 4
    if ('x' in p) at.set(p.x, p.y, p.z, r)
    else at.set(p[0], p[1], p[2], r)
    if ('r' in c) colour.set(c.r, c.g, c.b)
    else colour.fromArray(c)
    colour.multiplyScalar(light.power ?? 1)
  }
}

type Values = Record<string, number>
export function change(now: Values, target: Values, speed: number, elapsed: number): void {
  for (const k in now) now[k] = damp(now[k], target[k], speed, elapsed)
}
export function mood(want: Values, moods: Record<string, Values>, name: string, amount: number): void {
  const target = Object.hasOwn(moods, name) ? moods[name] : moods.fight
  for (const k in want) want[k] = lerp(moods.fight[k], target[k], amount)
}
export function tune(settings: Values, options: Record<string, number | boolean>): void {
  for (const key in settings) {
    const value = options[key]
    if (typeof value === 'number' && Number.isFinite(value)) settings[key] = clamp(value)
  }
}
export function instances(base: BufferGeometry): InstancedBufferGeometry {
  const geometry = new InstancedBufferGeometry()
  geometry.setIndex(base.index)
  for (const key in base.attributes) geometry.setAttribute(key, base.attributes[key])
  return geometry
}

export function disposeGroup(group: Group): void {
  const used = new Set<Material>()
  const geometries = new Set<BufferGeometry>()
  group.traverse((o) => {
    if (isDrawing(o) || o instanceof Sprite) {
      if (!(o instanceof Sprite)) geometries.add(o.geometry)
      if (isInstancedMesh(o)) o.dispose()
      const material: Material | Material[] = o.material
      if (Array.isArray(material)) material.forEach((m) => used.add(m))
      else used.add(material)
    }
    if (o.customDepthMaterial) used.add(o.customDepthMaterial)
  })
  for (const geometry of geometries) geometry.dispose()
  for (const material of used) {
    if ('map' in material && material.map instanceof CanvasTexture) material.map.dispose()
    material.dispose()
  }
}
interface StageMood<T> {
  now: T
  set: (name?: string, amount?: number) => void
  update(elapsed: number): void
  reset(): void
}
export function stageMood<M extends Record<string, Values> & { fight: Values }>(moods: M): StageMood<M['fight']> {
  const now = { ...moods.fight },
    want = { ...now }
  let speed = 6
  return {
    now,
    set: (name = 'fight', amount = 1) => {
      mood(want, moods, name, amount)
      speed = name === 'super' ? 16 : 6
    },
    update(elapsed) {
      change(now, want, speed, elapsed)
    },
    reset() {
      Object.assign(now, moods.fight)
      Object.assign(want, now)
    },
  }
}

export function stageFocus(simple: boolean, aperture: number, glow: number, offset: number): (stage: Stage) => void {
  let lens: Post['lens'] | undefined
  return (stage: Stage): void => {
    const world = globalThis.window?.world
    if (!simple && world?.stage === stage && world.post?.high) {
      const post = world.post
      if (!lens) {
        lens = post.lens
        lens.open = aperture
        post.u.uGlow.value = glow
      }
      if (lens.open === aperture && post.behind.x > 0) lens.focus = post.behind.x + offset
    }
  }
}
export function disposeLighting(textures: Textures, { key, moon, door, pour }: Lights): void {
  for (const t of Object.values(textures)) t.dispose()
  for (const lamp of [key, moon, door, pour]) lamp.dispose()
}
export function disposeScene(stage: Stage, textures: Textures, pmrem: Reflections): void {
  disposeGroup(stage.group)
  disposeLighting(textures, stage.lights)
  stage.light.dispose()
  pmrem.dispose()
}
