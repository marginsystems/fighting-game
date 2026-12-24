// Loads the packed sounds: a few files, all at once, each tried again when a connection breaks. bank.json says where every sound lies.
import { toCaf } from './caf.js'

const wait = (ms) => new Promise((done) => setTimeout(done, ms))
async function get(url, kind) {
  for (let i = 0; ; i++) {
    try { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`); return await r[kind]() } catch (e) { if (i > 3) throw e; await wait(300 * 2 ** i) }
  }
}

// rate: samples a second the sounds are kept at. small: for phones, music, beds and voices take half the memory, blows two thirds, and one file is decoded after the other, so there is never room needed for all of them at once
export async function loadBank({ base, rate = 48000, small = false, onProgress = () => {} }) {
  const list = await get(base + 'bank.json', 'json'), sounds = {}, files = {}, all = list.files.reduce((n, f) => n + f.bytes, 0), decoders = {}
  let done = 0, turn = Promise.resolve()
  const queue = (fn) => (small ? (turn = turn.then(fn, fn)) : fn())
  // an offline context may decode before the first click, and brings the sound to its own rate
  const decoder = (r) => (decoders[r] ||= new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, r))
  const decode = async (raw, r) => {
    const run = (data) => new Promise((ok, no) => { const p = decoder(r).decodeAudioData(data, ok, no); if (p?.then) p.then(ok, no) })
    try { return await run(raw.slice(0)) } catch { return run(toCaf(raw)) }      // older Safari reads the same packets only in Apple's own box
  }
  for (const [name, takes] of Object.entries(list.sounds)) sounds[name] = takes.map(([file, start, length, loop, word = length]) => ({ file, start, length, loop: !!loop, word }))      // word: when a spoken line is over and only the hall still rings
  await Promise.all(list.files.map(async (f) => {
    const raw = await get(`${base}${f.url}?v=${f.v}`, 'arrayBuffer'), buffer = await queue(() => decode(raw, !small ? rate : /^(place|crowd|music|score|voice)/.test(f.name) ? 24000 : 32000))
    // the tick at the head tells how far this browser's decoder shifted everything
    const d = buffer.getChannelData(0), n = Math.min(d.length, Math.round(.14 * buffer.sampleRate)); let top = 0, at = 0
    for (let i = 0; i < n; i++) if (Math.abs(d[i]) > top) { top = Math.abs(d[i]); at = i }
    files[f.name] = { buffer, shift: top > .2 ? at / buffer.sampleRate - list.mark - .0005 : 0 }; done += f.bytes; onProgress(done / all)
  }))
  for (const takes of Object.values(sounds)) for (const s of takes) { const f = files[s.file]; s.buffer = f.buffer; s.start += f.shift }
  return { sounds, files }
}
// one sound of the bank as a buffer of its own
export function cut(ctx, s) {
  const r = s.buffer.sampleRate, a = Math.max(0, Math.round(s.start * r)), n = Math.round(s.length * r), out = ctx.createBuffer(s.buffer.numberOfChannels, n, r)
  for (let c = 0; c < s.buffer.numberOfChannels; c++) out.getChannelData(c).set(s.buffer.getChannelData(c).subarray(a, a + n)); return out
}
