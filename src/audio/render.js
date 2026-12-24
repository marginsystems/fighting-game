// Writes the sound of a whole match into a wav file, in step with the pictures: for the trailer and for checking.
import { load } from './index.js'
import { createMixer } from './mixer.js'
import { createStageSound } from './conductor.js'
import { createEvents } from '../events.js'
import { silentGame } from './silent.js'
import { createAI } from '../game/ai.js'
import { toWav } from './wav.js'

export { toWav }
const RATE = 48000; let bank = null

// runs `play(show, M)` against a silent film of `seconds` and returns the sound as an AudioBuffer
export async function renderSound(seconds, play, { seed = 7, only = null } = {}) {
  bank ||= await load({ small: false }); const ctx = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE), M = createMixer(ctx, bank, { seed }), show = createStageSound(M)
  if (only) for (const g of Object.keys(M.groups)) if (!only.includes(g)) M.groups[g].own.value = 0
  await play(show, M); return ctx.startRendering()
}

// log: the tape of src/events.js, [{ t, name, data }], t in seconds of the finished film
export const renderTape = (log, { seconds = (log.at(-1)?.t || 0) + 4, beds = true, ...opt } = {}) => renderSound(seconds, (show) => {
  if (beds) show.start(0); let done = 0
  for (const e of [...log].sort((a, b) => a.t - b.t)) { while (done < e.t) show.update(null, done += 1 / 60); show.hear(e.name, e.data, e.t) }
  while (done < seconds) show.update(null, done += 1 / 60)
}, opt)

// seed: a number, the computer plays both sides. Or a fight that was played: the tape of src/game/replay.js, or { cast, input: [[left, right], ...] } with the held buttons of every step
export async function renderMatch(seed = 1, { seconds = 60, cast = ['sable', 'mako'], beds = true, wav = true, log = null, ...opt } = {}) {
  const played = typeof seed === 'string' ? JSON.parse(seed) : typeof seed === 'object' ? seed : null, tape = played?.keys ? played : null, rows = played?.input, who = tape?.who || played?.cast || cast, buffer = await renderSound(seconds, (show) => {
    const events = createEvents(), n = played ? 1 : seed, brains = [createAI(n * 2 + 1), createAI(n * 2 + 2)]; let t = 0, k = 0
    const read = (i, m) => { if (!rows) return brains[i].read(m.f[i], m.f[1 - i], m); const row = rows[Math.min(k, rows.length - 1)] || [0, 0]; if (i) k++; return row[i] || 0 }
    events.on('*', (e, name) => { log?.push({ t, name, data: { ...e } }); show.hear(name, e, t) }); if (beds) show.start(0); const game = silentGame({ who, events, read, tape, audio: { slow: (k) => show.slow(k, t) } })
    while (t < seconds) { t += 1 / 60; game.tick(1 / 60); show.update(game.match, t, game.stage) }
  }, { seed: played ? 7 : seed, ...opt })
  return wav ? toWav(buffer) : buffer
}
