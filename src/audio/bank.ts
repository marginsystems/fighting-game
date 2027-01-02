import { finite, isList, isRecord } from '../data.ts'
import { toCaf } from './caf.ts'

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
interface SoundFile {
  name: string
  url: string
  v: string
  bytes: number
  sec?: number
}
type SoundSlice = [file: string, start: number, length: number, loop?: number, word?: number]
export interface BankIndex {
  mark: number
  without?: string[]
  files: SoundFile[]
  sounds: Record<string, SoundSlice[]>
}
interface DecodedFile extends Pick<SoundFile, 'v'> {
  buffer: AudioBuffer
  shift: number
}
export interface Take {
  file: string
  start: number
  length: number
  loop: boolean
  word: number
  buffer: AudioBuffer
}
export interface Bank {
  files: Record<string, DecodedFile>
  sounds: Record<string, Take[]>
}
interface BankOptions {
  base: string
  also?: string | null
  rate?: number
  small?: boolean
  from?: Bank | null
  onProgress?: (progress: number) => void
}

function validSlice(slice: unknown, sources: ReadonlyMap<string, number | undefined>): slice is SoundSlice {
  if (!isList(slice) || slice.length < 3 || slice.length > 5) return false
  const [file, start, length, loop, word] = slice
  if (typeof file !== 'string' || !sources.has(file)) return false
  if (!finite(start) || start < 0 || !finite(length) || length <= 0) return false
  const seconds = sources.get(file),
    end = start + length
  if (!finite(end) || end <= start || (seconds !== undefined && end > seconds)) return false
  if (slice.length >= 4 && loop !== 0 && loop !== 1) return false
  return slice.length < 5 || (finite(word) && word >= 0 && word <= length)
}

export function validIndex(data: unknown): data is BankIndex {
  if (!isRecord(data) || !finite(data.mark) || data.mark < 0 || !isList(data.files) || !isRecord(data.sounds))
    return false
  if (data.without !== undefined && (!isList(data.without) || !data.without.every((id) => typeof id === 'string')))
    return false
  const declared = new Map<string, number | undefined>()
  for (const file of data.files) {
    if (
      !isRecord(file) ||
      typeof file.name !== 'string' ||
      !file.name ||
      declared.has(file.name) ||
      file.name === '__proto__' ||
      typeof file.url !== 'string' ||
      !file.url ||
      typeof file.v !== 'string' ||
      !finite(file.bytes) ||
      !Number.isSafeInteger(file.bytes) ||
      file.bytes <= 0 ||
      (file.sec !== undefined && (!finite(file.sec) || file.sec <= 0))
    )
      return false
    declared.set(file.name, file.sec)
  }
  for (const [name, slices] of Object.entries(data.sounds)) {
    if (!name || name === '__proto__' || !isList(slices) || !slices.length) return false
    for (const slice of slices) if (!validSlice(slice, declared)) return false
  }
  return true
}

async function get(url: string, kind: 'json'): Promise<BankIndex>
async function get(url: string, kind: 'arrayBuffer'): Promise<ArrayBuffer>
async function get(url: string, kind: 'json' | 'arrayBuffer'): Promise<BankIndex | ArrayBuffer> {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url)
      if (!r.ok) throw new Error(`${r.status} ${url}`)
      if (kind === 'arrayBuffer') return await r.arrayBuffer()
      const data: unknown = await r.json()
      if (!validIndex(data)) throw new Error('Invalid audio index')
      return data
    } catch (e) {
      if (i > 3) throw e
      await wait(300 * 2 ** i)
    }
  }
}

type Read = (file: SoundFile) => Promise<DecodedFile>

function reader(base: string, mark: number, rate: number, small: boolean): Read {
  const decoders: Record<string, OfflineAudioContext> = {}
  let turn: Promise<AudioBuffer | void> = Promise.resolve()
  const queue = (fn: () => Promise<AudioBuffer>) => (small ? (turn = turn.then(fn, fn)) : fn())
  const decoder = (r: number) =>
    (decoders[r] ||= new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, r))
  const decode = async (raw: ArrayBuffer, r: number) => {
    const run = (data: ArrayBuffer) =>
      new Promise<AudioBuffer>((ok, no) => {
        const p = decoder(r).decodeAudioData(data, ok, no)
        p?.then?.(ok, no)
      })
    try {
      return await run(raw.slice(0))
    } catch {
      return run(toCaf(raw))
    }
  }
  return async (f) => {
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
    return {
      v: f.v,
      buffer: small && /^(place|crowd)/.test(f.name) ? narrow(buffer, decoder(buffer.sampleRate)) : buffer,
      shift: top > 0.2 ? at / buffer.sampleRate - mark - 0.0005 : 0,
    }
  }
}

const takesOf = (slices: SoundSlice[], files: Bank['files']): Take[] =>
  slices.map(([file, start, length, loop, word = length]) => {
    const { buffer, shift } = files[file]
    return { file, start: start + shift, length, loop: !!loop, word, buffer }
  })

export async function loadBank({
  base,
  also = null,
  rate = 48000,
  small = false,
  from = null,
  onProgress = () => {},
}: BankOptions): Promise<Bank> {
  const [first, more] = await Promise.all([
      get(base + 'bank.json', 'json'),
      also
        ? get(base + also, 'json').catch((e) => {
            console.warn('no sound of its own', e)
            return null
          })
        : null,
    ]),
    list = together(first, more),
    sounds: Bank['sounds'] = {},
    files: Bank['files'] = {},
    all = list.files.reduce((n, f) => n + f.bytes, 0),
    read = reader(base, list.mark, rate, small)
  let done = 0
  await Promise.all(
    list.files.map(async (f) => {
      const old = from?.files[f.name]
      if (old && old.v === f.v) {
        files[f.name] = old
        done += f.bytes
        return
      }
      files[f.name] = await read(f)
      done += f.bytes
      onProgress(done / all)
    }),
  )
  for (const [name, takes] of Object.entries(list.sounds)) sounds[name] = takesOf(takes, files)
  return { sounds, files }
}

export type Invite = (bank: Bank, kits: readonly string[]) => Promise<void>

export function createCast(base: string, small = false, rate = 48000): Invite {
  let index: Promise<{ list: BankIndex; read: Read }> | null = null,
    guests: readonly string[] = []
  const open = () =>
    (index ||= get(base + 'cast.json', 'json')
      .then((list) => ({ list, read: reader(base, list.mark, rate, small) }))
      .catch((e: unknown) => {
        index = null
        throw e
      }))
  return async (bank, kits) => {
    guests = kits
    const { list, read } = await open(),
      wanted = (name: string) => guests.some((kit) => name === `voice_${kit}1`),
      soundsOf = (name: string) => Object.entries(list.sounds).filter(([, takes]) => takes[0][0] === name)
    if (small)
      for (const { name } of list.files)
        if (bank.files[name] && !wanted(name)) {
          for (const [sound] of soundsOf(name)) delete bank.sounds[sound]
          delete bank.files[name]
        }
    await Promise.all(
      list.files.map(async (f) => {
        if (!wanted(f.name) || bank.files[f.name]) return
        const file = await read(f)
        if (!wanted(f.name)) return
        bank.files[f.name] = file
        for (const [sound, takes] of soundsOf(f.name)) bank.sounds[sound] = takesOf(takes, bank.files)
      }),
    )
  }
}

export function together(a: BankIndex, b: BankIndex | null): BankIndex {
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
type Channels = Pick<AudioBuffer, 'numberOfChannels' | 'sampleRate' | 'getChannelData'>
interface BufferMaker<T> {
  createBuffer(channels: number, length: number, sampleRate: number): T
}

export function narrow<T extends Channels & Pick<AudioBuffer, 'length'>>(b: T, ctx: BufferMaker<T>): T {
  if (b.numberOfChannels < 2) return b
  const out = ctx.createBuffer(1, b.length, b.sampleRate),
    to = out.getChannelData(0),
    l = b.getChannelData(0),
    r = b.getChannelData(1)
  for (let i = 0; i < to.length; i++) to[i] = (l[i] + r[i]) / 2
  return out
}
export function cut<T extends Channels>(
  ctx: BufferMaker<T> & Pick<BaseAudioContext, 'sampleRate'>,
  s: Pick<Take, 'start' | 'length'> & { buffer: Channels },
): T {
  const r = s.buffer.sampleRate,
    R = ctx.sampleRate || r,
    k = r / R,
    a = Math.max(0, Math.round(s.start * r)),
    n = Math.max(1, Math.round(s.length * R)),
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
