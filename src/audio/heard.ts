import { isRecord } from '../data.ts'

export const heard: { quiet: boolean | null; wakers: Set<() => void> } = { quiet: null, wakers: new Set() }
globalThis.addEventListener?.('message', (e: MessageEvent<unknown>) => {
  if (e.source !== window.parent || !isRecord(e.data) || e.data.owa !== 'volume') return
  heard.quiet = e.data.muted === true || !(Number(e.data.level) > 0)
  if (!heard.quiet) for (const wake of heard.wakers) wake()
})
