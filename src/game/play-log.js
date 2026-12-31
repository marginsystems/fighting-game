// Send cumulative checkpoints to the Arcade host. Its beacon keeps only the last report per visit.
export function playLog(version, send) {
  const n = { active: 0, offers: 0, starts: 0, views: 0, claims: 0 }, steps = {}
  let elapsed = 0, active = 0, at = 'menu', last = -1
  function report() {
    last = Math.floor(elapsed)
    n.active = Math.round(active)
    send({ owa: 'play-log', log: { v: version, s: Math.round(elapsed), at, n: { ...n }, steps: { ...steps } } })
  }
  return {
    frame(gap, game, screen) {
      // game.intro records whether the match had an entrance, even after it ends.
      const phase = game.match?.phase
      const playing = game.flow.playing && !game.paused && !screen && !game.flow.player &&
        (phase === 'fight' || phase === 'daze')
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
      n[event + 's']++
      steps[event] ??= Math.round(elapsed)
      report()
    },
    report,
  }
}
