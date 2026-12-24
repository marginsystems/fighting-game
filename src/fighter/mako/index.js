// Mako, the heavyweight. His body, face, clothes and pictures come out of tools/fighters/mako, the shared loader moves and draws him.
import { skeleton } from './skeleton.js'
import { createFighter } from '../create.js'

export const createMako = ({ renderer, quality } = {}) => createFighter({ who: 'mako', url: 'fighters/mako/mako.glb', skeleton, renderer, quality, look: { eyes: { iris: 0x8ba3b2, iris2: 0x6b6a58 } } })          // pale steel eyes, readable under the heavy brow
