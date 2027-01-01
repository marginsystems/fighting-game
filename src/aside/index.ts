import { isRecord } from '../data.ts'
import type { distances } from './distances.ts'
import type { press } from './press.ts'

type Task =
  [job: 'distances', ...given: Parameters<typeof distances>] | [job: 'press', ...given: Parameters<typeof press>]
type Result = Float32Array | null
export interface Asked {
  id: number
  task: Task
}
export interface Helper<E extends Event = Event> {
  onmessage: ((e: MessageEvent<unknown>) => void) | null
  onerror: ((e: E) => void) | null
  postMessage(asked: Asked): void
  terminate(): void
}
interface Aside {
  helping(this: void): Promise<boolean>
  aside(this: void, ...task: Task): Promise<Result>
}

function result(value: unknown, length: number): Result {
  if (!(value instanceof Float32Array) || value.length !== length) return null
  for (let i = 0; i < length; i++) if (!Number.isFinite(value[i])) return null
  return value
}

export function createAside<E extends Event>(make: () => Helper<E>, late = 3000, silent = 12000): Aside {
  const open = new Map<number, (made: unknown) => void>()
  let count = 0,
    helper: Promise<Helper<E> | null> | null = null,
    quiet: ReturnType<typeof setTimeout> | undefined,
    stopped = false,
    alone = () => {}
  const listen = () => {
    clearTimeout(quiet)
    if (open.size) quiet = setTimeout(alone, silent)
  }
  const start = () =>
    new Promise<Helper<E> | null>((go) => {
      let w: Helper<E>
      const without = () => {
        if (stopped) return
        stopped = true
        clearTimeout(clock)
        clearTimeout(quiet)
        go(null)
        helper = Promise.resolve(null)
        w?.terminate()
        for (const one of open.values()) one(null)
        open.clear()
      }
      alone = without
      const clock = setTimeout(without, late)
      try {
        w = make()
      } catch {
        return without()
      }
      w.onerror = without
      w.onmessage = ({ data }) => {
        if (!isRecord(data) || data.id !== 0 || 'error' in data || 'made' in data) return without()
        clearTimeout(clock)
        w.onmessage = ({ data }) => {
          if (!isRecord(data) || typeof data.id !== 'number' || !Number.isSafeInteger(data.id)) return without()
          const one = open.get(data.id)
          if (!one) return
          open.delete(data.id)
          listen()
          if (typeof data.error === 'string') console.warn('the second core:', data.error)
          one('error' in data ? null : data.made)
        }
        go(w)
      }
    })
  return {
    helping: async () => !!(await (helper ||= start())) && !stopped,
    async aside(...task: Task): Promise<Result> {
      const w = await (helper ||= start())
      if (!w || stopped) return null
      const length = task[0] === 'press' ? task[1].p.length : task[2] * task[3]
      return new Promise((go) => {
        const id = ++count
        open.set(id, (made) => go(result(made, length)))
        if (open.size === 1) listen()
        try {
          w.postMessage({ id, task })
        } catch {
          alone()
        }
      })
    },
  }
}
export const { aside, helping } = createAside(
  () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
)
