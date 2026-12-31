// Only the isolated Arcade preview can load the tag. There is no live mode.
const PREVIEW = 'https://last-rites-h5.openwebarcade.com'
const KEY = 'last-rites:gold:v1'
export function group(location) {
  const local = ['localhost', '127.0.0.1'].includes(location.hostname)
  const mode = new URLSearchParams(location.search).get('h5')
  return (location.origin === PREVIEW || local) && (mode === 'test' || mode === 'control') ? 'h5-' + mode : 'h5-off'
}

// The title's first tap asks about availability. Google supplies the callback for a second, explicit tap.
let ready
export function googleReward(sound) {
  if (!ready) ready = new Promise((resolve, reject) => {
    const tag = document.createElement('script')
    tag.async = true
    tag.crossOrigin = 'anonymous'
    tag.setAttribute('data-adbreak-test', 'on')
    tag.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8918362164667928'
    tag.onerror = reject
    window.adsbygoogle ||= []
    window.adConfig = window.adBreak = options => window.adsbygoogle.push(options)
    window.adConfig({ sound, preloadAdBreaks: 'on', onReady: resolve })
    document.head.append(tag)
  })
  return ready.then(() => window.adBreak)
}

export function titleReward({ eligible, storage, audio, draw, lock, grant, record, load = googleReward, reset = () => location.reload() }) {
  let used, current = null
  try { used = storage().getItem(KEY) } catch { return null } // no reliable cap
  if (used) {
    if (used === 'gold') grant()
    return null
  }
  const paint = () => draw(eligible() && !used ? current?.state || 'idle' : 'hidden')
  const finish = (request, message) => {
    if (request !== current) return
    current = null
    clearTimeout(request.timer)
    if (request.locked) {
      audio.setMuted(request.muted)
      lock(false)
    }
    if (message && eligible()) draw('hidden', message)
    else paint()
  }
  function cancel() {
    if (current && !current.locked) finish(current)
    paint()
  }
  async function prepare() {
    const request = current = { state: 'loading' }
    const valid = () => current === request && eligible()
    const unavailable = () => finish(request, 'No test ad available')
    request.timer = setTimeout(unavailable, 8000)
    paint()
    try {
      const adBreak = await load(audio.muted ? 'off' : 'on')
      if (!valid()) return finish(request)
      adBreak({
        type: 'reward', name: 'title_gold_bars',
        beforeReward(show) {
          if (!valid() || request.state !== 'loading' || typeof show !== 'function') return
          clearTimeout(request.timer)
          request.show = show
          request.state = 'ready'
          record('offer')
          paint()
        },
        beforeAd() {
          if (current !== request || request.state !== 'showing') return
          clearTimeout(request.timer)
          request.state = 'started'
          record('start')
        },
        adDismissed() {
          if (current === request && request.state === 'started') request.state = 'skipped'
        },
        adViewed() {
          if (current !== request || request.state !== 'started') return
          request.state = 'complete'
          record('view')
          grant()
          try { storage().setItem(KEY, 'gold') } catch { /* still earned in this document */ }
          record('claim')
        },
        afterAd: () => finish(request, request.state === 'complete' ? 'Gold health bars equipped' : ''),
        adBreakDone: () => request.locked ? finish(request) : unavailable(),
      })
    } catch { unavailable() }
  }
  function tap() {
    if (used || !eligible()) return
    const request = current
    if (!request) return prepare()
    if (request.state !== 'ready') return
    // Reserve before calling Google so a refresh or dismissal cannot buy another start.
    try {
      if (storage().getItem(KEY)) { used = true; return finish(request) }
      storage().setItem(KEY, 'spent')
    } catch { used = true; return finish(request) }
    used = true
    request.state = 'showing'
    request.muted = audio.muted
    request.locked = true
    paint()
    lock(true)
    audio.setMuted(true)
    // Once handed to the SDK, a delayed show cannot be cancelled. Discard its
    // document on a silent failure rather than let it open over the next fight.
    request.timer = setTimeout(reset, 12000)
    try { request.show() } catch { finish(request, 'No test ad available') }
  }
  paint()
  return { tap, cancel }
}
