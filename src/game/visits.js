// The outer Arcade page owns the visit. No account, input sequence or room
// code crosses this bridge. A parent with no referrer can see a boot ping
// only, until it answers from a trusted origin.
export function createVisit(win = globalThis.window, now = () => performance.now()) {
  if (!win?.parent || win.parent === win) return null
  const origins = ['https://openwebarcade.com', 'https://last-rites.openwebarcade.com']
  if (['localhost', '127.0.0.1'].includes(win.location.hostname)) origins.push(win.location.origin)
  let target = win.location.ancestorOrigins?.[0]
  if (!target && win.document.referrer) {
    try { target = new URL(win.document.referrer).origin } catch { /* omitted */ }
  }
  if (target && !origins.includes(target)) return null
  const start = now(), steps = { boot: 0 }, n = { active: 0 }
  let at = 'boot', arm = null, last = start, hidden = !!win.document.hidden, seen = 0, lastPlay = -Infinity
  let active = 0, update = 0, played = false, matched = false, queued = null, publicDuel = false
  const seconds = () => Math.min(21600, Math.floor(seen / 1000))
  function time() {
    const t = now(), elapsed = Math.max(0, t - last)
    if (!hidden) seen += elapsed
    last = t
    return seconds()
  }
  function send() {
    const s = time()
    update = s
    if (!target && (s || at !== 'boot')) return
    try {
      win.parent.postMessage({ owa: 'play-log', log: { v: 'school-1', at, arm, s, n: { ...n }, steps: { ...steps } } }, target || '*')
    } catch { /* Play continues when the host goes away. */ }
  }
  const add = name => { n[name] = Math.min(9999, (n[name] || 0) + 1) }
  function mark(name) {
    if (steps[name] !== undefined) return
    steps[name] = time()
    send()
  }
  function assigned({ source, origin, data }) {
    if (source !== win.parent || !origins.includes(origin) || data?.owa !== 'school-1') return
    target = origin
    if ((data.arm === 'menu' || data.arm === 'guide') && steps.result === undefined && !arm) arm = data.arm
  }
  win.addEventListener('message', assigned)
  win.document.addEventListener('visibilitychange', () => {
    time(); hidden = win.document.hidden
    if (hidden) { lastPlay = -Infinity; send() }
  })
  win.addEventListener('pagehide', send)
  send()
  return {
    get guide() { return arm !== 'menu' },
    mark,
    ready() { at = 'menu'; mark('ready') },
    begin(kind, quick = false) {
      played = false
      publicDuel = quick
      lastPlay = -Infinity
      at = ({ world: 'world', ladder: 'solo', online: 'online', school: 'practice', training: 'practice', versus: 'solo' })[kind] || 'menu'
    },
    // Called on a confirmed tick only, from the local seat.
    input(kind) {
      if (hidden) return
      lastPlay = now()
      if (played) return
      played = true
      mark('play')
      if (kind === 'ladder') { add('solos'); mark('solo') }
      if (kind === 'online' && publicDuel && matched) mark('duel')
      if (steps.result !== undefined && (kind === 'ladder' || kind === 'online')) mark('again')
    },
    tick(inPlay) {
      const previous = last, s = time()
      if (!hidden && inPlay && last - lastPlay <= 8000) {
        active += Math.min(250, last - previous)
        n.active = Math.min(s, Math.floor(active / 1000))
      }
      if (!hidden && s - update >= 5) send()
    },
    result(offer) {
      at = 'result'
      if (played) { add('ends'); mark('result') }
      if (offer) mark('offer')
      send()
    },
    queue() { at = 'queue'; matched = false; queued = time(); mark('queue') },
    paired() {
      if (queued === null) return
      matched = true
      n.wait ??= time() - queued
      queued = null
      mark('matched')
    },
    cancel(screen = 'result') { at = screen; if (queued !== null) mark('cancel'); queued = null },
    start(id) { add(id + 'Start'); mark('lesson'); send() },
    rep(id, won, cleared) {
      add(id + 'Try')
      if (won) add(id + 'Win')
      if (cleared) add(id + 'Clear')
      mark('rep')
      if (cleared) mark('learned')
      send()
    },
    use(id) {
      if (!n[id + 'Clear']) return
      add(id + 'Use')
      mark('applied')
      send()
    },
  }
}
