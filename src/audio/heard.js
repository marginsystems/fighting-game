// What the page around the game says about its sound: the arcade sends it as soon as the page of the game has loaded. The code of the sounds comes later than that, so boot.js listens.
// The arcade itself turns down what a game plays, with the same message: a sound that was built already needs nothing from here.
// quiet: the last word, null as long as there was none. wakers: who wants to know when the sound can be heard
export const heard = { quiet: null, wakers: new Set() }
globalThis.addEventListener?.('message', (e) => {
  if (e.source !== window.parent || e.data?.owa !== 'volume') return
  heard.quiet = e.data.muted === true || !(e.data.level > 0); if (!heard.quiet) for (const wake of heard.wakers) wake()
})
