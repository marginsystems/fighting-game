import type { Bank } from './bank.ts'
import { createMixer } from './mixer.ts'
import { createStageSound } from './conductor.ts'
import { toWav } from './wav.ts'

const RATE = 48000
export interface RecordOptions {
  seconds?: number
  seed?: number
  without?: readonly string[]
  only?: readonly string[] | null
}
export interface OutputOptions {
  tail?: number
  wav?: boolean
}
export interface Recording {
  M: ReturnType<typeof createMixer>
  show: ReturnType<typeof createStageSound>
  t: number
  done(options?: OutputOptions): Promise<ArrayBuffer | AudioBuffer>
}

export function createRecord(
  bank: Bank,
  { seconds = 120, seed = 7, without = [], only = null }: RecordOptions = {},
): Recording {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE),
    M = createMixer(ctx, bank, { seed }),
    show = createStageSound(M)
  for (const g of Object.keys(M.groups))
    if (without.includes(g) || (only && !only.includes(g))) M.groups[g].own.value = 0
  return {
    M,
    show,
    t: 0,
    async done({ tail = 0, wav = true }: OutputOptions = {}) {
      const all = await ctx.startRendering(),
        n = Math.max(1, Math.min(all.length, Math.round((this.t + tail) * RATE))),
        cut = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: RATE }),
        f = Math.min(n, 960)
      for (const c of [0, 1]) {
        const d = all.getChannelData(c).slice(0, n)
        for (let i = 0; i < f; i++) d[n - 1 - i] *= i / f
        cut.copyToChannel(d, c)
      }
      return wav ? toWav(cut) : cut
    },
  }
}
