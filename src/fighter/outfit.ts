// @ts-nocheck
import { kitOf } from './shared/kit.ts'
import { LOOKS, CHAPTER, AFTER } from './actor/looks.ts'

export const dressActor = async ({ who, renderer, quality = 'high' }) => ({
  who,
  renderer,
  quality,
  kit: await kitOf(renderer, quality),
  look: LOOKS[who],
  glsl: CHAPTER[who],
  after: AFTER[who],
})
