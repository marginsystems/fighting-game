// Sable. A stand-in until the real body lands.
import { skeleton } from './skeleton.js'
import { createDummy } from '../dummy.js'
export async function createSable() { return createDummy('sable', skeleton, { colour: 0xb08468, cloth: 0x17181b }) }
