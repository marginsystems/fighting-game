import type { Bank } from '../../src/audio/bank.ts'
import type { RecordOptions } from '../../src/audio/record.ts'
import type { TapedEvent } from '../../src/events.ts'
import type { TapeData } from '../../src/game/replay.ts'
import type { Match } from '../../src/sim/match.ts'
import { finite, isList, isRecord } from '../../src/data.ts'
import { readTape } from '../../src/game/replay.ts'
import { host, load } from '../../src/audio/index.ts'
import { createMixer, type Mixer } from '../../src/audio/mixer.ts'
import { createStageSound, type StageSound } from '../../src/audio/conductor.ts'
import { createEvents } from '../../src/events.ts'
import { silentGame } from './silent.ts'
import { createAI } from '../../src/game/ai.ts'
import { toWav } from '../../src/audio/wav.ts'

export { toWav }
const RATE = 48000
let bank: Bank | null = null

type Play = (show: StageSound, mixer: Mixer) => void | Promise<void>
interface TapeOptions extends Pick<RecordOptions, 'seed' | 'only' | 'seconds'> {
  beds?: boolean
}
interface RenderOptions extends TapeOptions {
  cast?: string[]
  wav?: boolean
  log?: TapedEvent[] | null
}

interface Recording {
  cast?: string[]
  input: number[][]
}
type Source = number | string | Recording | TapeData

function recording(data: unknown): Recording {
  if (
    !isRecord(data) ||
    !isList(data.input) ||
    !data.input.every((row): row is number[] => isList(row) && row.every(finite))
  )
    throw new Error('Expected a list of input frames')
  const cast = data.cast
  if (cast === undefined) return { input: data.input }
  if (!isList(cast) || cast.length !== 2 || !cast.every((name) => typeof name === 'string'))
    throw new Error('Expected two fighters')
  return { input: data.input, cast }
}

export async function renderSound(
  seconds: number,
  play: Play,
  { seed = 7, only = null }: Pick<RecordOptions, 'seed' | 'only'> = {},
): Promise<AudioBuffer> {
  bank ||= await load({ small: false })
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE),
    M = createMixer(ctx, bank, { seed }),
    show = createStageSound(M)
  if (only) for (const g of Object.keys(M.groups)) if (!only.includes(g)) M.groups[g].own.value = 0
  await play(show, M)
  return ctx.startRendering()
}

export const renderTape = (
  log: readonly TapedEvent[],
  { seconds = (log.at(-1)?.t || 0) + 4, beds = true, ...opt }: TapeOptions = {},
): Promise<AudioBuffer> =>
  renderSound(
    seconds,
    (show) => {
      if (beds) show.start(0)
      let done = 0
      for (const e of [...log].sort((a, b) => a.t - b.t)) {
        while (done < e.t) show.update(null, (done += 1 / 60))
        show.hear(e.name, e.data, e.t)
      }
      while (done < seconds) show.update(null, (done += 1 / 60))
    },
    opt,
  )

export function renderMatch(seed?: Source, options?: RenderOptions & { wav?: true }): Promise<ArrayBuffer>
export function renderMatch(seed: Source, options: RenderOptions & { wav: false }): Promise<AudioBuffer>
export function renderMatch(seed: Source, options: RenderOptions): Promise<ArrayBuffer | AudioBuffer>
export async function renderMatch(
  seed: Source = 1,
  { seconds = 60, cast = ['sable', 'mako'], beds = true, wav = true, log = null, ...opt }: RenderOptions = {},
): Promise<AudioBuffer | ArrayBuffer> {
  const played: unknown = typeof seed === 'string' ? JSON.parse(seed) : typeof seed === 'object' ? seed : null,
    tape = isRecord(played) && 'keys' in played ? readTape(played).data : null,
    trial = !tape && played ? recording(played) : null,
    rows = trial?.input,
    who = tape?.who || trial?.cast || cast
  bank ||= await load({ small: false })
  await host(bank, who).catch((e: unknown) => console.warn('own voices missing, the family ones are used', e))
  const buffer = await renderSound(
    seconds,
    (show) => {
      const events = createEvents(),
        n = typeof seed === 'number' ? seed : 1,
        brains = [createAI(n * 2 + 1), createAI(n * 2 + 2)]
      let t = 0,
        k = 0
      const read = (i: number, m: Match) => {
        if (!rows) return brains[i].read(m.f[i], m.f[1 - i], m)
        const row = rows[Math.min(k, rows.length - 1)] || [0, 0]
        if (i) k++
        return row[i] || 0
      }
      if (log) events.tape(true)
      events.on('*', (e, name) => show.hear(name, e, t))
      if (beds) show.start(0)
      const game = silentGame({ who, events, read, tape, audio: { slow: (k) => show.slow(k, t) } })
      while (t < seconds) {
        t += 1 / 60
        if (log) events.at(t)
        game.tick(1 / 60)
        show.update(game.match, t, game.stage)
      }
      if (log) for (const event of events.log) log.push(event)
    },
    { seed: typeof seed === 'number' ? seed : 7, ...opt },
  )
  return wav ? toWav(buffer) : buffer
}
