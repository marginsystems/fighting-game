// Writes the sound of a whole match into a wav file, in step with the pictures: for the trailer and for checking.
import { load } from './index.js'
import { createMixer } from './mixer.js'
import { createStageSound } from './conductor.js'
import { createEvents } from '../events.js'
import { silentGame } from './silent.js'
import { createAI } from '../game/ai.js'

const RATE = 48000; let bank = null

export function toWav(buffer) {
  const n = buffer.length, ch = buffer.numberOfChannels, v = new DataView(new ArrayBuffer(44 + n * ch * 2)), s = (p, t) => [...t].forEach((c, i) => v.setUint8(p + i, c.charCodeAt(0))), d = [...Array(ch).keys()].map((c) => buffer.getChannelData(c))
  s(0, 'RIFF'); v.setUint32(4, 36 + n * ch * 2, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true); v.setUint32(24, buffer.sampleRate, true); v.setUint32(28, buffer.sampleRate * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, n * ch * 2, true)
  let p = 44; for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { v.setInt16(p, Math.max(-1, Math.min(1, d[c][i])) * 32767, true); p += 2 } return v.buffer
}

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
