import { SCENES as SABLE, FLASH as BREATH } from './recorded_sable.ts'
import { SCENES as MAKO, FLASH as ROAR } from './recorded_mako.ts'
import { FINISH } from './recorded_finish.ts'
import { POSES } from './recorded_pose.ts'
export const SCENES = { ...SABLE, ...MAKO, ...FINISH, ...POSES },
  FLASH = { sable: BREATH, mako: ROAR }

export const OWNER = Object.fromEntries([
  ...Object.keys(SABLE).map((id) => [id, 'sable']),
  ...Object.keys(MAKO).map((id) => [id, 'mako']),
  ['cuts', 'sable'],
  ['gears', 'sable'],
  ['furnace', 'mako'],
  ['breaker', 'mako'],
])
