import type { SaveStore } from '../data.ts'
import type { RewardEvent } from './play-log.ts'

type RewardSound = 'on' | 'off'
type PreviewMode = 'h5-test' | 'h5-control' | 'h5-off'
type AdState = 'loading' | 'ready' | 'showing' | 'started' | 'skipped' | 'complete'

export interface AdConfig {
  sound: RewardSound
  preloadAdBreaks: 'on'
  onReady(): void
}

export interface RewardAd {
  type: 'reward'
  name: 'title_gold_bars'
  beforeReward(show: () => void): void
  beforeAd(): void
  adDismissed(): void
  adViewed(): void
  afterAd(): void
  adBreakDone(result?: { breakStatus: string }): void
}
export type AdBreak = (options: RewardAd) => void

interface Request {
  state: AdState
  timer?: ReturnType<typeof setTimeout>
  show?: () => void
  locked: boolean
  muted: boolean
}
interface RewardOptions {
  eligible: () => boolean
  storage: () => SaveStore
  audio: { readonly muted: boolean; setMuted(on: boolean): void }
  draw: (state: AdState | 'hidden' | 'idle', message?: string) => void
  lock: (on: boolean) => void
  grant: () => void
  record: (event: RewardEvent) => void
  load?: (sound: RewardSound) => Promise<AdBreak>
  reset?: () => void
}

interface TitleReward {
  tap(): Promise<void> | void
  cancel(): void
}

const PREVIEW = 'https://last-rites-h5.openwebarcade.com'
const KEY = 'last-rites:gold:v1'
export function group(location: Location | URL): PreviewMode {
  const local = ['localhost', '127.0.0.1'].includes(location.hostname)
  const mode = new URLSearchParams(location.search).get('h5')
  return (location.origin === PREVIEW || local) && (mode === 'test' || mode === 'control') ? `h5-${mode}` : 'h5-off'
}

let ready: Promise<void> | undefined
function googleReward(sound: RewardSound): Promise<AdBreak> {
  if (!ready)
    ready = new Promise<void>((resolve, reject) => {
      const tag = document.createElement('script')
      tag.async = true
      tag.crossOrigin = 'anonymous'
      tag.setAttribute('data-adbreak-test', 'on')
      tag.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8918362164667928'
      tag.onerror = reject
      const queue = (window.adsbygoogle ||= [])
      window.adConfig = window.adBreak = (options: RewardAd | AdConfig) => {
        queue.push(options)
      }
      window.adConfig({ sound, preloadAdBreaks: 'on', onReady: resolve })
      document.head.append(tag)
    })
  return ready.then(() => {
    if (!window.adBreak) throw Error('No test ad available')
    return window.adBreak
  })
}

export function titleReward({
  eligible,
  storage,
  audio,
  draw,
  lock,
  grant,
  record,
  load = googleReward,
  reset = () => location.reload(),
}: RewardOptions): TitleReward | null {
  let current: Request | null = null
  let saved: string | null
  try {
    saved = storage().getItem(KEY)
  } catch {
    return null
  }
  if (saved) {
    if (saved === 'gold') grant()
    return null
  }
  let used = false
  const paint = () => draw(eligible() && !used ? current?.state || 'idle' : 'hidden')
  const finish = (request: Request, message?: string) => {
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
    const request: Request = { state: 'loading', locked: false, muted: false }
    current = request
    const valid = () => current === request && eligible()
    const unavailable = () => finish(request, 'No test ad available')
    request.timer = setTimeout(unavailable, 8000)
    paint()
    try {
      const adBreak = await load(audio.muted ? 'off' : 'on')
      if (!valid()) return finish(request)
      adBreak({
        type: 'reward',
        name: 'title_gold_bars',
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
          try {
            storage().setItem(KEY, 'gold')
          } catch {}
          record('claim')
        },
        afterAd: () => finish(request, request.state === 'complete' ? 'Gold health bars equipped' : ''),
        adBreakDone: () => (request.locked ? finish(request) : unavailable()),
      })
    } catch {
      unavailable()
    }
  }
  function tap() {
    if (used || !eligible()) return
    const request = current
    if (!request) return prepare()
    if (request.state !== 'ready' || !request.show) return
    try {
      if (storage().getItem(KEY)) {
        used = true
        return finish(request)
      }
      storage().setItem(KEY, 'spent')
    } catch {
      used = true
      return finish(request)
    }
    used = true
    request.state = 'showing'
    request.muted = audio.muted
    request.locked = true
    paint()
    lock(true)
    audio.setMuted(true)
    request.timer = setTimeout(reset, 12000)
    try {
      request.show()
    } catch {
      finish(request, 'No test ad available')
    }
  }
  paint()
  return { tap, cancel }
}
