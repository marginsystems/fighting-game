// Mako. A stand-in until the real body lands.
import { skeleton } from './skeleton.js'
import { createDummy } from '../dummy.js'
export async function createMako() { return createDummy('mako', skeleton, { colour: 0x9a6f55, cloth: 0x2b2a26, bulk: 1.32 }) }
