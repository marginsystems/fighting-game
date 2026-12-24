// The scenes of the recorded fighters: throws, supers, finishers, entrances and win poses, all built from takes that two people performed together.
import { SCENES as SABLE, FLASH as BREATH } from './recorded_sable.js'
import { SCENES as MAKO, FLASH as ROAR } from './recorded_mako.js'
import { FINISH } from './recorded_finish.js'
import { POSES } from './recorded_pose.js'
export const SCENES = { ...SABLE, ...MAKO, ...FINISH, ...POSES }, FLASH = { sable: BREATH, mako: ROAR }

// who plays which scene
export const OWNER = Object.fromEntries([...Object.keys(SABLE).map((id) => [id, 'sable']), ...Object.keys(MAKO).map((id) => [id, 'mako']), ['cuts', 'sable'], ['gears', 'sable'], ['furnace', 'mako'], ['breaker', 'mako']])
