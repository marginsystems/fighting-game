interface QueueCard<Fence> {
  readonly UNSIGNALED: number
  readonly SYNC_STATUS?: number
  readonly SYNC_GPU_COMMANDS_COMPLETE?: number
  fenceSync(command: number, flags: number): Fence | null
  getSyncParameter(mark: Fence, name: number): unknown
  deleteSync(mark: Fence): void
  flush(): void
}
type Card<Fence> = QueueCard<Fence> | WebGLRenderingContext | { fenceSync?: undefined }
interface LineOptions {
  most?: number
  clock?: () => number
}
interface RenderLine {
  full(): boolean
  sent(): void
  readonly long: number
  took(): number
}

const MOST = 3,
  SLOW = 22,
  STUCK = 500,
  LOST = 10000

export type Room = (most?: number) => Promise<void>
interface RoomOptions {
  clock?: () => number
  later?: (run: () => void) => void
}
export function createRoom<Fence extends object = WebGLSync>(
  gl: Card<Fence> | { getContext(): Card<Fence> },
  { clock = () => performance.now(), later = (run) => setTimeout(run, 4) }: RoomOptions = {},
): Room {
  const c = 'getContext' in gl ? gl.getContext() : gl,
    way: Fence[] = []
  if (!('fenceSync' in c) || !c.fenceSync) return async () => {}
  const long = () => {
    while (way.length && c.getSyncParameter(way[0], c.SYNC_STATUS ?? 0x9114) !== c.UNSIGNALED) {
      c.deleteSync(way[0])
      way.shift()
    }
    return way.length
  }
  return async (most = 1) => {
    const mark = c.fenceSync(c.SYNC_GPU_COMMANDS_COMPLETE ?? 0x9117, 0)
    if (!mark) return
    way.push(mark)
    c.flush()
    const from = clock()
    while (long() > most && clock() - from < LOST) await new Promise<void>(later)
  }
}

export function createLine<Fence extends object = WebGLSync>(
  gl: Card<Fence> | { getContext(): Card<Fence> },
  { most = MOST, clock = () => performance.now() }: LineOptions = {},
): RenderLine {
  const c = 'getContext' in gl ? gl.getContext() : gl,
    way: Fence[] = []
  let pace = 0,
    last: number | null = null
  if (!('fenceSync' in c) || !c.fenceSync)
    return {
      full: () => false,
      sent() {},
      get long() {
        return 0
      },
      took: () => 0,
    }
  let wait = STUCK,
    progress = 0,
    retry = false,
    late = 0
  const since: number[] = []
  return {
    get long() {
      return way.length
    },
    took() {
      const was = late
      late = 0
      return was
    },
    full() {
      const count = way.length
      while (way.length && c.getSyncParameter(way[0], c.SYNC_STATUS ?? 0x9114) !== c.UNSIGNALED) {
        c.deleteSync(way[0])
        way.shift()
        late = clock() - (since.shift() ?? 0)
      }
      if (!way.length) wait = STUCK
      else if (way.length < count) {
        const now = clock()
        if (wait > STUCK) wait = Math.max(wait, now - progress + STUCK)
        progress = now
      }
      const full = way.length >= most && (pace > SLOW || way.length >= most * 2)
      retry = full && clock() - Math.max(last ?? 0, progress) >= wait
      return full && !retry
    },
    sent() {
      const now = clock()
      if (last !== null) pace += (Math.min(50, now - last) - pace) * 0.05
      last = now
      const mark = c.fenceSync(c.SYNC_GPU_COMMANDS_COMPLETE ?? 0x9117, 0)
      if (!mark) return
      if (retry) {
        const tail = way.pop()
        since.pop()
        if (tail) c.deleteSync(tail)
        if (wait < 4000) wait *= 2
      }
      if (!way.length) progress = now
      way.push(mark)
      since.push(now)
      c.flush()
    },
  }
}
