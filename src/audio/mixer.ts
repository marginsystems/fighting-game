import { cut, type Bank } from './bank.ts'
import { clamp, dice } from '../math.ts'

interface Channel {
  into: GainNode
  step: AudioParam
  own: AudioParam
  bend: number
  depth: number
  until: number
}
interface Bag {
  left: number[]
  last: number
}

export interface PlayOptions {
  at?: number
  db?: number
  rate?: number
  pan?: number
  to?: number | null
  group?: string
  from?: number
  last?: number
  rise?: number
  low?: number
  high?: number
  loop?: boolean
  fall?: number
  take?: number
}
export interface Handle {
  src: { playbackRate: { setTargetAtTime(target: number, at: number, timeConstant: number): void } }
  name: string
  group: string
  at: number
  loop: boolean
  word: number
  end: number
  own?: boolean
}
interface Playing extends Handle {
  src: AudioBufferSourceNode
  amp: GainNode
  side: AudioParam | null
  v: number
  old?: number
  over?: boolean
}
export interface Desk extends Pick<Mixer, 'r' | 'duck' | 'free' | 'away' | 'pace' | 'length' | 'has'> {
  live: ReadonlySet<Handle>
  play(name: string, options?: PlayOptions): Handle | null
  stop(h: Handle | null | undefined, at?: number, fall?: number): void
  move(h: Handle | null | undefined, pan: number, at?: number, time?: number): void
  level(h: Handle | null | undefined, v: number, at?: number, time?: number): void
}

const gain = (db: number) => 10 ** (db / 20)
const GROUPS = {
  hits: [0, 1, 0.16],
  body: [0, 1, 0.22],
  voice: [2.5, 1, 0.2],
  call: [1, 0, 0.1],
  crowd: [-2.5, 1, 0.1],
  place: [-1, 1, 0],
  music: [-4.5, 0, 0],
  scene: [0, 0, 0.12],
  cue: [-2, 0, 0],
  ui: [0, 0, 0],
}
const USER: Record<string, string[]> = {
  hits: ['hits', 'body', 'scene', 'ui'],
  voices: ['voice', 'call'],
  crowd: ['crowd'],
  place: ['place'],
  music: ['music', 'cue'],
}

interface ReverbGain {
  cancelScheduledValues(time: number): void
  setTargetAtTime(target: number, start: number, constant: number): void
}

export function createReverb(
  ctx: Pick<BaseAudioContext, 'sampleRate' | 'currentTime' | 'createBuffer'>,
  hall: Pick<ConvolverNode, 'buffer'>,
  gain: ReverbGain,
  bank: Bank,
) {
  let room = bank.sounds.hall?.[0],
    change: ReturnType<typeof setTimeout> | undefined
  if (room) hall.buffer = cut(ctx, room)
  return (next: Bank): void => {
    const other = next.sounds.hall?.[0] || room,
      t = ctx.currentTime
    clearTimeout(change)
    if (!other) return
    gain.cancelScheduledValues(t)
    if (other.buffer === room?.buffer && other.start === room.start) {
      gain.setTargetAtTime(1, t, 0.12)
      return
    }
    gain.setTargetAtTime(0, t, 0.06)
    change = setTimeout(() => {
      room = other
      hall.buffer = cut(ctx, other)
      gain.setTargetAtTime(1, ctx.currentTime, 0.12)
    }, 300)
  }
}

export interface Mixer {
  swap(next: Bank): void
  ctx: BaseAudioContext
  bank: Bank
  groups: Record<string, Channel>
  r: () => number
  live: Set<Playing>
  hall: ConvolverNode
  has: (name: string) => boolean
  readonly now: number
  length: (name: string, nth?: number) => number
  play(name: string, options?: PlayOptions): Playing | null
  stop(h: Playing | null | undefined, at?: number, fall?: number): void
  move(h: Playing | null | undefined, pan: number, at?: number, time?: number): void
  level(h: Playing | null | undefined, v: number, at?: number, time?: number): void
  duck(name: string, db: number, at: number, hold: number, back: number, speech?: boolean): void
  free(name: string, at: number, back: number): void
  pace(k: number, at?: number, time?: number): void
  bent: boolean
  volume(kind: string, v: number, at?: number): void
  still(on: boolean, at?: number): void
  away(on: boolean, at?: number): void
  mute(on: boolean, at?: number): void
  out: GainNode
}

export function createMixer(ctx: BaseAudioContext, bank: Bank, { seed = 7 }: { seed?: number } = {}): Mixer {
  const r = dice(seed),
    groups: Record<string, Channel> = {},
    bags: Record<string, Bag> = {},
    live = new Set<Playing>()
  const G = (v: number, to: AudioNode) => {
    const g = ctx.createGain()
    g.gain.value = v
    if (to) g.connect(to)
    return g
  }
  const F = (type: BiquadFilterType, f: number, to: AudioNode, q = 0.7) => {
    const n = ctx.createBiquadFilter()
    n.type = type
    n.frequency.value = f
    n.Q.value = q
    n.connect(to)
    return n
  }

  const out = G(1, ctx.destination),
    edge = ctx.createWaveShaper(),
    n = 2049,
    curve = new Float32Array(n),
    knee = 0.84
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 4 - 2,
      a = Math.abs(x)
    curve[i] = Math.sign(x) * (a < knee ? a : knee + (0.972 - knee) * Math.tanh((a - knee) / (0.972 - knee)))
  }
  edge.curve = curve
  edge.oversample = '4x'
  edge.connect(out)
  const squeeze = (
    threshold: number,
    ratio: number,
    attack: number,
    release: number,
    kneeDb: number,
    to: AudioNode,
  ) => {
    const c = ctx.createDynamicsCompressor()
    c.threshold.value = threshold
    c.ratio.value = ratio
    c.attack.value = attack
    c.release.value = release
    c.knee.value = kneeDb
    c.connect(to)
    return c
  }
  const trim = G(0.5 * gain(-0.86), edge),
    wall = squeeze(-1.5, 20, 0.001, 0.08, 0, trim),
    glue = squeeze(-8, 1.5, 0.02, 0.15, 6, G(gain(-1.6), wall)),
    sum = F('highpass', 26, glue),
    user = G(1, sum),
    glass = G(1, user),
    pane = F('lowpass', 20000, glass, 0.5)
  const far = G(1, pane),
    haze = F('lowpass', 20000, far, 0.5),
    world2 = F('lowpass', 20000, haze, 0.5),
    world = F('lowpass', 20000, world2, 0.6),
    song = F('lowpass', 20000, pane, 0.6),
    hall = ctx.createConvolver(),
    wet = G(1, world)
  if (bank.sounds.hall?.[0]) hall.normalize = true
  const changeRoom = createReverb(ctx, hall, wet.gain, bank)
  if (bank.sounds.hall?.[0]) hall.connect(wet)

  const pitch = ctx.createConstantSource()
  pitch.offset.value = 0
  pitch.start()
  let backdrop = false
  for (const [name, [db, bend, send]] of Object.entries(GROUPS)) {
    const own = G(1, name === 'music' ? song : bend ? world : name === 'ui' ? user : pane),
      step = G(1, own),
      into = G(gain(db), step)
    if (send) own.connect(G(send, hall))
    groups[name] = { into, step: step.gain, own: own.gain, bend, depth: 1, until: -1 }
  }

  function take(name: string, nth: number) {
    const takes = bank.sounds[name]
    if (!takes?.length) return null
    if (takes.length === 1) return takes[0]
    if (nth >= 0) return takes[Math.min(nth, takes.length - 1)]
    const bag = (bags[name] ||= { left: [], last: -1 })
    if (!bag.left.length) {
      bag.left = takes.map((_, i) => i).filter((i) => i !== bag.last)
      for (let i = bag.left.length - 1; i > 0; i--) {
        const j = Math.floor(r() * (i + 1))
        ;[bag.left[i], bag.left[j]] = [bag.left[j], bag.left[i]]
      }
    }
    return takes[(bag.last = bag.left.pop()!)]
  }
  const M = {
    swap(next: Bank) {
      if (next === bank) return
      bank = M.bank = next
      for (const k in bags) delete bags[k]
      changeRoom(next)
    },
    ctx,
    bank,
    groups,
    r,
    live,
    hall,
    has: (name: string) => !!bank.sounds[name],
    get now() {
      return ctx.currentTime
    },
    length: (name: string, nth = 0) => bank.sounds[name]?.[nth]?.length ?? 0,
    play(
      name: string,
      {
        at = ctx.currentTime,
        db = 0,
        rate = 1,
        pan = 0,
        to = null,
        group = 'hits',
        from = 0,
        last = 0,
        rise = 0,
        low = 0,
        high = 0,
        loop = false,
        fall = 0.03,
        take: nth = -1,
      }: PlayOptions = {},
    ) {
      const s = take(name, nth)
      if (!s) return null
      if (live.size > 70) {
        for (const h of live) if (h.end + 4 < at) live.delete(h)
        if (live.size > 90 && db < -3 && !loop) return null
      }
      const src = ctx.createBufferSource(),
        amp = ctx.createGain(),
        g = groups[group],
        v = gain(db)
      let node: AudioNode = src,
        side: AudioParam | null = null
      src.buffer = s.buffer
      src.playbackRate.value = rate
      if (low) {
        const f = ctx.createBiquadFilter()
        f.type = 'lowpass'
        f.frequency.value = low
        f.Q.value = 0.5
        node.connect(f)
        node = f
      }
      if (high) {
        const f = ctx.createBiquadFilter()
        f.type = 'highpass'
        f.frequency.value = high
        f.Q.value = 0.5
        node.connect(f)
        node = f
      }
      node.connect(amp)
      if (pan || to !== null) {
        const p = ctx.createStereoPanner()
        p.pan.setValueAtTime(clamp(pan, -1, 1), at)
        if (to !== null) p.pan.linearRampToValueAtTime(clamp(to, -1, 1), at + (last || s.length))
        amp.connect(p)
        p.connect(g.into)
        side = p.pan
      } else amp.connect(g.into)
      if (rise || from) {
        amp.gain.value = 0
        amp.gain.setValueAtTime(0, at)
        amp.gain.linearRampToValueAtTime(v, at + (rise || 0.004))
      } else amp.gain.value = v
      const bend = g.bend && pitch,
        h: Playing = {
          src,
          amp,
          side,
          v,
          name,
          group,
          at,
          loop,
          word: at + ((s.word ?? s.length) - from) / rate,
          end: loop ? Infinity : at + (s.length - from) / rate,
        }
      if (bend) {
        if (src.detune) bend.connect(src.detune)
        else h.old = rate
      }
      if (loop) {
        src.loop = true
        src.loopStart = s.start
        src.loopEnd = s.start + s.length
        src.start(at, s.start + (from % s.length))
      } else src.start(at, s.start + from, Math.max(0.01, last && last < s.length - from ? last : s.length - from))
      if (last && !loop && last < s.length - from) {
        amp.gain.setValueAtTime(v, at + Math.max(0, last / rate - fall))
        amp.gain.linearRampToValueAtTime(0, at + last / rate)
      }
      live.add(h)
      src.onended = () => {
        live.delete(h)
        if (bend && src.detune)
          try {
            bend.disconnect(src.detune)
          } catch {}
        amp.disconnect()
      }
      return h
    },
    stop(h: Playing | null | undefined, at = ctx.currentTime, fall = 0.03) {
      if (!h || h.over) return
      h.over = true
      if (at <= h.at) {
        h.src.stop(h.at)
        return
      }
      h.amp.gain.cancelScheduledValues(at)
      h.amp.gain.setTargetAtTime(0, at, fall / 3)
      h.src.stop(at + fall * 2)
    },
    move(h: Playing | null | undefined, pan: number, at = ctx.currentTime, time = 0.05) {
      if (!h?.side || h.over) return
      h.side.cancelScheduledValues(at)
      h.side.setTargetAtTime(clamp(pan, -1, 1), at, time / 3)
    },
    level(h: Playing | null | undefined, v: number, at = ctx.currentTime, time = 0.3) {
      if (!h) return
      h.v = v
      h.amp.gain.cancelScheduledValues(at)
      h.amp.gain.setTargetAtTime(v, at, time / 3)
    },
    duck(name: string, db: number, at: number, hold: number, back: number, speech = false) {
      if (backdrop && name === 'music' && !speech) return
      const g = groups[name]
      let v = gain(db),
        until = at + hold
      if (at < g.until && g.depth < v) {
        v = g.depth
        until = Math.max(until, g.until)
      }
      g.depth = v
      g.until = until
      g.step.cancelScheduledValues(at)
      g.step.setTargetAtTime(v, at, 0.005)
      g.step.setTargetAtTime(1, until, back / 3)
    },
    free(name: string, at: number, back: number) {
      const g = groups[name]
      g.until = at
      g.depth = 1
      g.step.cancelScheduledValues(at)
      g.step.setTargetAtTime(1, at, back / 3)
    },
    pace(k: number, at = ctx.currentTime, time = 0.08) {
      const c = 1200 * Math.log2(Math.max(0.28, k)),
        open = clamp((k - 0.1) / 0.9, 0, 1),
        f = 650 * (20000 / 650) ** (open ** 0.8),
        t = time / 3
      pitch.offset.cancelScheduledValues(at)
      pitch.offset.setTargetAtTime(c * 0.92, at, t)
      for (const [node, m] of [
        [world, 1],
        [world2, 1.3],
        [song, 1.4],
      ] as const) {
        if (backdrop && node === song) continue
        node.frequency.cancelScheduledValues(at)
        node.frequency.setTargetAtTime(clamp(f * m, 200, 20000), at, t)
      }
      if (!M.bent)
        for (const h of live)
          if (h.old) {
            h.src.playbackRate.cancelScheduledValues(at)
            h.src.playbackRate.setTargetAtTime(h.old * 2 ** ((c * 0.92) / 1200), at, t)
          }
    },
    bent: typeof AudioBufferSourceNode !== 'undefined' && 'detune' in AudioBufferSourceNode.prototype,
    volume(kind: string, v: number, at = ctx.currentTime) {
      const x = clamp(v, 0, 1) ** 1.6
      if (kind === 'master' || kind === 'all') user.gain.setTargetAtTime(x, at, 0.02)
      for (const g of USER[kind] || []) groups[g].own.setTargetAtTime(x, at, 0.02)
    },
    still(on: boolean, at = ctx.currentTime) {
      for (const [p, v] of [
        [pane.frequency, on ? 420 : 20000],
        [glass.gain, on ? 0.45 : 1],
      ] as const) {
        p.cancelScheduledValues(at)
        p.setTargetAtTime(v, at, on ? 0.06 : 0.09)
      }
    },
    away(on: boolean, at = ctx.currentTime) {
      backdrop = on
      if (on) {
        M.free('music', at, 0.2)
        song.frequency.cancelScheduledValues(at)
        song.frequency.setTargetAtTime(20000, at, 0.06)
      }
      for (const [p, v] of [
        [haze.frequency, on ? 520 : 20000],
        [far.gain, on ? 0.5 : 1],
      ] as const) {
        p.cancelScheduledValues(at)
        p.setTargetAtTime(v, at, on ? 0.25 : 0.12)
      }
    },
    mute(on: boolean, at = ctx.currentTime) {
      out.gain.cancelScheduledValues(at)
      out.gain.setTargetAtTime(on ? 0 : 1, at, 0.015)
    },
    out,
  }
  return M
}
