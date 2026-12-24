// The surfaces of the recorded fighters: gives their bodies the shared drawing kit and the plan of what they are made of (actor/looks.js).
import { kitOf } from './shared/kit.js'
import { LOOKS, CHAPTER, AFTER } from './actor/looks.js'

export const dressActor = async ({ who, renderer, quality = 'high' }) => ({ who, renderer, quality, kit: await kitOf(renderer, quality), look: LOOKS[who], glsl: CHAPTER[who], after: AFTER[who] })
