import type { Duel, DuelCallbacks } from './online.ts'

const LIVED = 60_000,
  SOON = 0.5,
  FIRST = 5,
  LONGEST = 60

interface ScoutOptions {
  dial: (callbacks: Pick<DuelCallbacks, 'available' | 'end'>) => Duel
  wanted: () => boolean
  tell: (waiting: boolean) => void
  now?: () => number
}

interface Scout {
  readonly ready: boolean
  listen: () => void
  hush: () => void
  update(real: number): void
}

export function createScout({ dial, wanted, tell, now = () => performance.now() }: ScoutOptions): Scout {
  let line: Duel | null = null,
    ready = false,
    wait = 0,
    failed = 0
  const say = (waiting: boolean) => {
    ready = waiting
    tell(waiting)
  }
  function listen() {
    if (line || !wanted()) return
    wait = 0
    const began = now(),
      own = dial({
        available(waiting) {
          if (line !== own || !wanted()) return
          failed = 0
          say(waiting)
        },
        end(_, code) {
          if (line !== own) return
          line = null
          say(false)
          if (code === 'version') return
          wait = now() - began > LIVED ? SOON : Math.min(LONGEST, FIRST * 2 ** failed++)
        },
      })
    line = own
  }
  return {
    get ready() {
      return ready
    },
    listen,
    hush() {
      line?.close()
      line = null
      ready = false
      wait = 0
    },
    update(real) {
      if (wait > 0 && (wait -= real) <= 0) listen()
    },
  }
}
