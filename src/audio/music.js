// Five synchronized parts: pulse, kit, bass and brass, bells and strings, double-time alarm.
const BAR = 80000 / 48000, LAYERS = 5          // 144 beats a minute, felt at half speed
const RISE = 1.6          // seconds the piece for a finisher climbs before it strikes

export function createMusic(M) {
  let song = null, asked = false, began = 0, layers = [], solo = [], heat = -1, health = 1, round = 1, final = false, busy = 0, over = false, extra = false, alone = 0
  let driveUntil = 0, rushUntil = 0, closing = false, pulse = null
  const nextBar = (t, bars = 1) => began + Math.ceil((t - began) / (BAR * bars) - 1e-6) * BAR * bars
  const drop = (list, t, fall) => { for (const h of list) M.stop(h, t, fall) }
  function hush(t) {
    if (pulse) M.stop(pulse, t, .06)
    pulse = null; closing = false
  }
  function begin(name, t) {
    if (name === song) return
    hush(t); drop(layers, t, song === 'fight' ? .8 : 1.2); drop(solo, t, .8)
    layers = []; solo = []; song = name; heat = -1; over = false
    if (!name) return
    began = t + .02
    if (name === 'fight') {
      // Each section opens on the same downbeat across all five recordings.
      const from = (final ? 24 : round > 1 ? 8 : 0) * BAR
      busy = t; driveUntil = rushUntil = t
      layers = Array.from({ length: LAYERS }, (_, i) => M.play(`fight_${i + 1}`, { at: began, from, group: 'music', loop: true, db: -80 }))
      settle(t)
    } else if (name === 'victory') layers = [M.play('victory', { at: began + .38, group: 'music' })]
    else layers = [M.play(name === 'tension' ? name : 'menu', { at: began, group: 'music', loop: true, rise: 1.2 })]
  }
  function wanted(t) {
    if (extra || closing || health < .2) return 4
    const floor = final ? 3 : round > 1 || health < .65 || t - busy > 12 ? 2 : 1
    if (t < rushUntil || health < .38 || t - busy > 45) return 3
    return Math.min(3, floor + (t < driveUntil ? 1 : 0))
  }
  function settle(t) {
    if (song !== 'fight' || over) return
    const k = wanted(t)
    if (k === heat) return
    // Answer a change of momentum on the next beat. Let the phrase finish before backing off.
    const at = heat < 0 ? began : nextBar(t, k > heat ? .25 : 2)
    heat = k
    layers.forEach((h, i) => M.level(h, i <= k ? 1 : 0, at, i <= k ? (i ? .12 : .02) : .8))
  }
  // A short strike on steel every half bar, doubling for the last four seconds.
  // Schedule only the imminent beat so pausing, a KO or leaving a fight can cut it off.
  function countdown(m, t) {
    if (m?.phase !== 'fight' || m.training || !(m.time > 0 && m.time <= 600)) { hush(t); return }
    closing = true
    const fast = m.time <= 240 || extra, at = nextBar(t, fast ? .25 : .5)
    if (at > t + .12 || (pulse && at <= pulse.at + .01)) return
    const down = Math.round((at - began) * 4 / BAR) % 4 === 0
    pulse = M.play('latch', { at, group: 'music', db: down ? -4 : -7, rate: down ? .84 : 1.26, last: .24, fall: .07, high: 145 })
  }
  const sting = (name, t, db = 0, from = 0) => M.play(name, { at: t, group: 'cue', db, from })
  return {
    first: RISE,
    ask(name, t) { asked = true; if (name === 'fight') { if (song !== 'fight' || over) begin('tension', t) } else begin(name, t) },
    idle(m, t) { if (asked) return; const on = m && m.phase !== 'off'; if (on) alone = t; if (!song) begin(on ? (m.phase === 'fight' ? 'fight' : 'tension') : 'menu', t); else if (!on && song !== 'menu' && t - alone > 1.5) begin('menu', t) },
    get song() { return song }, bar: BAR, nextBar, get began() { return began },
    hear(name, e, t) {
      if (asked && song === 'menu') return
      if (name === 'round') { extra = false; round = e.n; final = !!e.final; health = 1; begin('tension', t); sting('hit_round', t, -3) }
      else if (name === 'fight') { begin('fight', t); sting('hit_fight', began, -4) }
      else if (name === 'hit' && !e.armor && !e.opener && !e.scene && !e.dead) {
        if (e.combo >= 3) rushUntil = t + 2 * BAR
        else if (e.counter || e.punish || e.kind === 'heavy' || e.kind === 'crush') driveUntil = t + 2 * BAR
      } else if (name === 'parry' && !e.tech) driveUntil = t + 2 * BAR
      else if (name === 'super') { rushUntil = t + 4 * BAR; sting('hit_super', t) }
      else if (name === 'ko' || name === 'timeup') { if (song !== 'fight') return; over = true; hush(t); layers.forEach((h) => M.level(h, 0, t + .1, name === 'ko' ? 1.6 : 2.4)); if (name === 'ko') sting('hit_ko', t) }
      else if (name === 'extra') { extra = true; sting('hit_round', t, -3) }
      else if (name === 'finish') { drop(solo, t, .3); solo = [M.play('tension', { at: t + .3, group: 'music', loop: true, rise: .6 })] }
      else if (name === 'finisher') { sting('hit_finisher', t, 0, Math.max(0, RISE - this.first)); for (const h of solo) M.level(h, .4, t, 1) }
      else if (name === 'win') begin('victory', t)
    },
    update(m, t) {
      if (song === 'victory' && t > began + M.length('victory') + .8) begin('menu', t)
      // The audio bank may finish loading after the round announcement.
      if (song === 'tension' && m?.phase === 'fight') {
        round = m.round || round
        if (m.need) final = m.need > 1 && m.f.every(f => f.wins === m.need - 1)
        extra = !!m.sudden
        begin('fight', t)
      }
      if (song !== 'fight' || over) return
      if (m) health = Math.min(...m.f.map((f) => f.hp / (f.max || 1)))
      countdown(m, t); settle(t)
    },
  }
}
