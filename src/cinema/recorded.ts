import type { FlashList } from './scene.ts'
import { SCENES as SABLE, FLASH as BREATH } from './recorded_sable.ts'
import { SCENES as MAKO, FLASH as ROAR } from './recorded_mako.ts'
import { FINISH } from './recorded_finish.ts'
import { POSES } from './recorded_pose.ts'
export const SCENES = { ...SABLE, ...MAKO, ...FINISH, ...POSES },
  FLASH: FlashList = { sable: BREATH, mako: ROAR }

export const OWNER: Record<string, string> = Object.fromEntries<string>([
  ...Object.keys(SABLE).map((id) => [id, 'sable'] as const),
  ...Object.keys(MAKO).map((id) => [id, 'mako'] as const),
  ['cuts', 'sable'],
  ['gears', 'sable'],
  ['furnace', 'mako'],
  ['breaker', 'mako'],
])
