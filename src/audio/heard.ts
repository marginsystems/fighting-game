// @ts-nocheck
export const heard = { quiet: null, wakers: new Set() }
globalThis.addEventListener?.('message', (e) => {
  if (e.source !== window.parent || e.data?.owa !== 'volume') return
  heard.quiet = e.data.muted === true || !(e.data.level > 0)
  if (!heard.quiet) for (const wake of heard.wakers) wake()
})
