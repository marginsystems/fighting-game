export type RewardEvent = 'offer' | 'start' | 'view' | 'claim'
type Screen = 'play' | 'pause' | 'over' | 'menu'
type Counts = Record<'active' | `${RewardEvent}s`, number>
type Steps = Partial<Record<RewardEvent | 'play', number>>

interface PlayState {
  paused?: boolean
  flow: { playing: boolean; player?: object | null }
  match?: { phase: string } | null
}

export interface PlayReport {
  v: string
  s: number
  at: Screen
  n: Counts
  steps: Steps
}

export interface PlayLog {
  frame(gap: number, game: PlayState, screen: string | null): void
  record(event: RewardEvent): void
  report(): void
}

export function playLog(version: string, send: (event: { owa: 'play-log'; log: PlayReport }) => void): PlayLog {
  const n: Counts = { active: 0, offers: 0, starts: 0, views: 0, claims: 0 },
    steps: Steps = {}
  let elapsed = 0,
    active = 0,
    at: Screen = 'menu',
    last = -1
  function report() {
    last = Math.floor(elapsed)
    n.active = Math.round(active)
    send({ owa: 'play-log', log: { v: version, s: Math.round(elapsed), at, n: { ...n }, steps: { ...steps } } })
  }
  return {
    frame(gap, game, screen) {
      const phase = game.match?.phase
      const playing =
        game.flow.playing && !game.paused && !screen && !game.flow.player && (phase === 'fight' || phase === 'daze')
      const next = playing ? 'play' : game.paused ? 'pause' : screen === 'result' ? 'over' : 'menu'
      elapsed += gap
      if (playing) {
        steps.play ??= Math.round(elapsed)
        active += gap
      }
      const changed = next !== at
      at = next
      if (changed || elapsed >= last + 1) report()
    },
    record(event) {
      n[`${event}s`]++
      steps[event] ??= Math.round(elapsed)
      report()
    },
    report,
  }
}
