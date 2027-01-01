import type { Jobs } from './worker.ts'

type Name = keyof Jobs
type Given<K extends Name> = Parameters<Jobs[K]>
type Made<K extends Name> = ReturnType<Jobs[K]>
export interface Asked<K extends Name = Name> {
  id: number
  job: K
  given: Given<K>
}
export interface Answer {
  id: number
  made?: unknown
  error?: string
}
export interface Helper {
  onmessage: ((e: MessageEvent<Answer>) => void) | null
  onerror: ((e: ErrorEvent) => void) | null
  postMessage(asked: Asked): void
  terminate(): void
}

export function createAside(make: () => Helper, late = 3000, silent = 12000) {
  const open = new Map<number, (made: unknown) => void>()
  let count = 0,
    helper: Promise<Helper | null> | null = null,
    quiet: ReturnType<typeof setTimeout> | undefined,
    alone = () => {}
  const listen = () => {
    clearTimeout(quiet)
    if (open.size) quiet = setTimeout(alone, silent)
  }
  const start = () =>
    new Promise<Helper | null>((go) => {
      let w: Helper | null = null
      const without = () => {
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
      w.onmessage = () => {
        if (!w) return
        clearTimeout(clock)
        w.onmessage = ({ data }) => {
          const one = open.get(data.id)
          open.delete(data.id)
          listen()
          if (data.error) console.warn('the second core:', data.error)
          one?.(data.error ? null : data.made)
        }
        go(w)
      }
    })
  return {
    helping: async () => !!(await (helper ||= start())),
    async aside<K extends Name>(job: K, ...given: Given<K>): Promise<Made<K> | null> {
      const w = await (helper ||= start())
      if (!w) return null
      return new Promise((go) => {
        const id = ++count
        open.set(id, (made) => go(made as Made<K> | null))
        if (open.size === 1) listen()
        w.postMessage({ id, job, given })
      })
    },
  }
}
export const { aside, helping } = createAside(
  () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
)
