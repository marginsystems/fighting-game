import type { WebGLRenderer } from 'three'
import type { Chapter } from './shared/glsl.ts'
import { type Kit, kitOf } from './shared/kit.ts'
import { type Look, LOOKS, CHAPTER, AFTER } from './actor/looks.ts'

interface DressingOptions {
  who: string
  renderer: WebGLRenderer
  quality?: string
}
export interface Outfit extends Required<DressingOptions> {
  kit: Kit
  look: Look
  glsl: Chapter
  after: Chapter | undefined
}

export const dressActor = async ({ who, renderer, quality = 'high' }: DressingOptions): Promise<Outfit> => ({
  who,
  renderer,
  quality,
  kit: await kitOf(renderer, quality),
  look: LOOKS[who],
  glsl: CHAPTER[who],
  after: AFTER[who],
})
