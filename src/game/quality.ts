import { clamp } from '../math.ts'
import type { Quality } from './settings.ts'

interface QualityOptions {
  sample?: number
  even?: boolean
  told?: (k: number) => void
  weak?: () => void
}

interface PictureQuality {
  readonly k: number
  readonly auto: boolean
  readonly looking: boolean
  readonly every: number
  beat(real: number): void
  choose(choice: Quality | number | `${number}`): void
  tick(real: number, free?: boolean, busy?: boolean): void
}

const SLOW = 1 / 55,
  FINE = 1 / 58.5,
  STEP = 0.9,
  LEAST = 0.5,
  REST = 20,
  LOOK = 12,
  CRAWL = 1 / 40,
  FEW = 10,
  STOP = 0.05,
  QUICKER = 0.8,
  TURN = 1 / 60,
  AGAIN = 1800,
  BRISK = 1 / 50,
  LAZY = 1 / 42,
  SURE = 8

export function createQuality(
  apply: (k: number) => void,
  { sample = 45, even = false, told, weak }: QualityOptions = {},
): PictureQuality {
  const bare: number[] = []
  let beats: number[] = []
  let k = 1,
    fixed: number | null = null,
    times: number[] = [],
    rest = REST,
    slow = 0,
    calm = 0,
    room = 12,
    trial = false,
    last = 0,
    useless = 0,
    good = 1,
    back = 0,
    sleep = 0,
    young = 0,
    spoken = false,
    given = false,
    look = LOOK,
    pace = 0,
    dull = 0,
    sum = 0,
    crawls = false,
    every = 1,
    held = 0,
    again = AGAIN,
    proof = 0,
    turn = 0,
    lazy = 0
  const empty = () => {
    times = []
    dull = sum = 0
  }
  const set = (to: number) => {
    to = Math.round(clamp(to, LEAST, 1) * 1000) / 1000
    empty()
    slow = calm = 0
    rest = trial ? 4 : crawls ? 5 : REST
    if (to === k) return false
    k = to
    apply(k)
    return true
  }
  const mean = () => {
    const s = times.map((t: number) => (crawls ? t : Math.min(t, STOP))).sort((a: number, b: number) => a - b),
      n = Math.ceil(s.length * (crawls ? 0.75 : 0.92))
    let all = 0
    for (let i = 0; i < n; i++) all += s[i]
    empty()
    return all / n
  }
  const due = () => pace * every
  const forget = () => {
    empty()
    slow = calm = last = useless = sleep = back = 0
  }
  const halve = (size: number) => {
    forget()
    every = 2
    held = proof = lazy = 0
    back = size
    room = 4
  }
  const whole = () => {
    const kept = k
    forget()
    every = 1
    proof = SURE
    good = kept
    again = Math.min(again * 2, AGAIN * 8)
    set(LEAST)
  }
  const release = () => {
    const kept = back || k
    forget()
    every = 1
    lazy = 0
    back = kept > k ? kept : 0
    rest = REST
  }
  const tell = (time: number) => {
    if (!given && time > 1 / 45) {
      given = true
      weak?.()
    }
  }
  return {
    get k() {
      return k
    },
    get auto() {
      return fixed == null
    },
    get looking() {
      return look > 0
    },
    get every() {
      return every
    },
    beat(real) {
      if (look > 0 || !(real > 0)) return
      beats.push(real)
      if (beats.length < LOOK) return
      const usual = beats.sort((a, b) => a - b)[LOOK >> 1]
      beats = []
      turn = usual
      lazy = every > 1 && usual > LAZY ? lazy + 1 : 0
      if (lazy >= 3) release()
      if (usual > pace * QUICKER) return
      pace = usual
      forget()
    },
    choose(choice) {
      fixed = choice === 'auto' || choice === 'light' ? null : choice === 'full' ? 1 : Number(choice) || 1
      trial = false
      last = useless = sleep = back = young = held = proof = 0
      every = 1
      again = AGAIN
      good = 1
      room = 12
      set(fixed ?? 1)
    },
    tick(real: number, free = true, busy = false) {
      if (look > 0) {
        look--
        if (real > 0) bare.push(real)
        if (!look && bare.length > 5) pace = bare.sort((a: number, b: number) => a - b)[2]
        return
      }
      if (fixed != null || !(real > 0)) return
      if (busy) {
        empty()
        slow = 0
        crawls = false
        rest = Math.max(rest, REST)
        return
      }
      if (back && free) {
        const to = back
        back = 0
        set(to)
        return
      }
      if (every > 1 && ++held > again && free) {
        whole()
        return
      }
      if (young > 0) young--
      if (sleep > 0) {
        sleep--
        return
      }
      if (rest > 0) {
        rest--
        return
      }
      times.push(Math.min(real, 1))
      sum += real
      if (real > (every > 1 ? Math.max(CRAWL, due() * 1.3) : CRAWL)) dull++
      crawls = dull >= FEW && dull > times.length * 0.8
      if (times.length < (trial ? 10 : sample) && !(crawls && sum >= sample / 60)) return
      const time = mean()
      if (time > Math.max(SLOW, due() * 1.12)) {
        calm = 0
        if (proof) {
          halve(good)
          return
        }
        if (trial) {
          trial = false
          room = Math.min(160, room * 2)
          last = 0
          set(k * STEP)
          return
        }
        if (++slow < 2) return
        if (even && every === 1 && pace < TURN * 1.2 && turn < BRISK && k <= LEAST) {
          tell(time)
          halve(useless ? good : k)
          return
        }
        if (last && time > last * 0.95) {
          if (++useless >= 2 && k <= LEAST) {
            useless = 0
            last = 0
            sleep = 7200
            back = good
            tell(time)
            return
          }
        } else {
          useless = 0
          good = k
        }
        if (young > 0) {
          young = 0
          room = Math.min(160, room * 2)
        }
        last = time
        if (k <= LEAST) tell(time)
        set(k * STEP ** (time > 1 / 25 ? 3 : time > 1 / 40 ? 2 : 1))
      } else if (time < Math.max(FINE, due() * 1.05)) {
        if (proof) proof--
        if (k < 1 && !spoken) {
          spoken = true
          told?.(k)
        }
        slow = 0
        useless = 0
        last = 0
        trial = false
        if (k < 1 && ++calm >= room && free) {
          trial = true
          young = 1500
          set(k / STEP)
        }
      } else slow = 0
    },
  }
}
