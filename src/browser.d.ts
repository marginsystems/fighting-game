import type { AdBreak, AdConfig, RewardAd } from './game/reward.ts'

interface Arcade {
  open?(url: string): void
  score?(value: number, options: { unit: string; board: string }): void
}

declare global {
  interface Window {
    replay(tape?: string): void
    OWA?: Arcade
    adsbygoogle?: Array<AdConfig | RewardAd>
    adConfig?: (config: AdConfig) => void
    adBreak?: AdBreak
  }

  interface Navigator {
    readonly deviceMemory?: number
  }
}
