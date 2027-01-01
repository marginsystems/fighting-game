import type { Audio } from './audio/index.ts'
import type { AdBreak, AdConfig, RewardAd } from './game/reward.ts'
import type { Game } from './game/game.ts'
import type { Events } from './events.ts'
import type { World } from './view/world.ts'

interface Arcade {
  open?(url: string): void
  score?(value: number, options: { unit: string; board: string }): void
}

declare global {
  interface Window {
    OWA?: Arcade
    adsbygoogle?: Array<AdConfig | RewardAd>
    adConfig?: (config: AdConfig) => void
    adBreak?: AdBreak
    ready: Promise<boolean>
    sound: Audio
    webkitAudioContext?: typeof AudioContext
    webkitOfflineAudioContext?: typeof OfflineAudioContext
    game: Game
    world: World
    events: Events
    film(steps?: number): [state: string, move: string | null, hp: number][]
    replay(tape?: string): Promise<boolean>
  }

  interface Navigator {
    readonly deviceMemory?: number
  }
}
