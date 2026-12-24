// Writes down what the page plays while somebody films it picture by picture. The clock is the time the game counts, so it does not matter
// how long a picture takes, and it works with ?muted too:
//   await sound.record({ seconds: 120 }); film(60 * 40); const wav = await sound.recorded()
// seconds: the longest it can become. without: groups that stay silent (music, call, crowd ...), only: groups that are heard
import { createMixer } from './mixer.js'
import { createStageSound } from './conductor.js'
import { toWav } from './wav.js'

const RATE = 48000
export function createRecord(bank, { seconds = 120, seed = 7, without = [], only = null } = {}) {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE), M = createMixer(ctx, bank, { seed }), show = createStageSound(M)
  for (const g of Object.keys(M.groups)) if (without.includes(g) || (only && !only.includes(g))) M.groups[g].own.value = 0
  return {
    M, show, t: 0,
    // as long as the pictures, `tail` seconds longer if the hall may ring on. wav: false gives the AudioBuffer
    async done({ tail = 0, wav = true } = {}) {
      const all = await ctx.startRendering(), n = Math.max(1, Math.min(all.length, Math.round((this.t + tail) * RATE))), cut = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: RATE }), f = Math.min(n, 960)
      for (const c of [0, 1]) { const d = all.getChannelData(c).slice(0, n); for (let i = 0; i < f; i++) d[n - 1 - i] *= i / f; cut.copyToChannel(d, c) }
      return wav ? toWav(cut) : cut
    },
  }
}
