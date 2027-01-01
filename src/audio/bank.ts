// @ts-nocheck
import { toCaf } from './caf.ts'

const wait = (ms) => new Promise((done) => setTimeout(done, ms))
async function get(url, kind) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url)
      if (!r.ok) throw new Error(`${r.status} ${url}`)
      return await r[kind]()
    } catch (e) {
      if (i > 3) throw e
      await wait(300 * 2 ** i)
    }
  }
}

export async function loadBank({ base, also = null, rate = 48000, small = false, from = null, onProgress = () => {} }) {
  const [first, more] = await Promise.all([
      get(base + 'bank.json', 'json'),
      also &&
        get(base + also, 'json').catch((e) => {
          console.warn('no sound of its own', e)
          return null
        }),
    ]),
    list = together(first, more),
    sounds = {},
    files = {},
    all = list.files.reduce((n, f) => n + f.bytes, 0),
    decoders = {}
  let done = 0,
    turn = Promise.resolve()
  const queue = (fn) => (small ? (turn = turn.then(fn, fn)) : fn())
  const decoder = (r) => (decoders[r] ||= new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, r))
  const decode = async (raw, r) => {
    const run = (data) =>
      new Promise((ok, no) => {
        const p = decoder(r).decodeAudioData(data, ok, no)
        if (p?.then) p.then(ok, no)
      })
    try {
      return await run(raw.slice(0))
    } catch {
      return run(toCaf(raw))
    }
  }
  for (const [name, takes] of Object.entries(list.sounds))
    sounds[name] = takes.map(([file, start, length, loop, word = length]) => ({
      file,
      start,
      length,
      loop: !!loop,
      word,
    }))
  await Promise.all(
    list.files.map(async (f) => {
      const old = from?.files[f.name]
      if (old && old.v === f.v) {
        files[f.name] = old
        done += f.bytes
        return
      }
      const raw = await get(`${base}${f.url}?v=${f.v}`, 'arrayBuffer'),
        buffer = await queue(() =>
          decode(raw, !small ? rate : /^(place|crowd|music|score|voice)/.test(f.name) ? 24000 : 32000),
        )
      const d = buffer.getChannelData(0),
        n = Math.min(d.length, Math.round(0.14 * buffer.sampleRate))
      let top = 0,
        at = 0
      for (let i = 0; i < n; i++)
        if (Math.abs(d[i]) > top) {
          top = Math.abs(d[i])
          at = i
        }
      files[f.name] = {
        v: f.v,
        buffer: small && /^(place|crowd)/.test(f.name) ? narrow(buffer, decoder(buffer.sampleRate)) : buffer,
        shift: top > 0.2 ? at / buffer.sampleRate - list.mark - 0.0005 : 0,
      }
      done += f.bytes
      onProgress(done / all)
    }),
  )
  for (const takes of Object.values(sounds))
    for (const s of takes) {
      const f = files[s.file]
      s.buffer = f.buffer
      s.start += f.shift
    }
  return { sounds, files }
}
export function together(a, b) {
  if (!b) return a
  const files = [...a.files.filter((f) => !b.without?.includes(f.name)), ...b.files],
    there = new Set(files.map((f) => f.name))
  return {
    ...a,
    files,
    sounds: Object.fromEntries(
      Object.entries({ ...a.sounds, ...b.sounds }).filter(([, takes]) => takes.every(([file]) => there.has(file))),
    ),
  }
}
export function narrow(b, ctx) {
  if (b.numberOfChannels < 2) return b
  const out = ctx.createBuffer(1, b.length, b.sampleRate),
    to = out.getChannelData(0),
    l = b.getChannelData(0),
    r = b.getChannelData(1)
  for (let i = 0; i < to.length; i++) to[i] = (l[i] + r[i]) / 2
  return out
}
export function cut(ctx, s) {
  const r = s.buffer.sampleRate,
    R = ctx.sampleRate || r,
    k = r / R,
    a = Math.max(0, Math.round(s.start * r)),
    n = Math.round(s.length * R),
    out = ctx.createBuffer(s.buffer.numberOfChannels, n, R)
  for (let c = 0; c < s.buffer.numberOfChannels; c++) {
    const from = s.buffer.getChannelData(c),
      to = out.getChannelData(c)
    if (k === 1) {
      to.set(from.subarray(a, a + n))
      continue
    }
    for (let i = 0; i < n; i++) {
      const x = a + i * k,
        j = Math.floor(x),
        f = x - j
      to[i] = (from[j] || 0) * (1 - f) + (from[j + 1] || 0) * f
    }
  }
  return out
}
