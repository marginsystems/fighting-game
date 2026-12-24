// The music: five layers of one piece that run together and rise with the match, a menu piece, single blows in the same key.
const BAR = 80000 / 48000, LAYERS = 5          // 144 beats a minute, felt at half speed

export function createMusic(M) {
  let song = null, asked = false, began = 0, layers = [], solo = [], heat = -1, health = 1, round = 1, final = false, busy = 0, over = false, extra = false, clock = 0, stirred = -99, alone = 0
  const nextBar = (t, bars = 1) => began + Math.ceil((t - began) / (BAR * bars) - 1e-6) * BAR * bars
  const drop = (list, t, fall) => { for (const h of list) M.stop(h, t, fall) }
  function begin(name, t) {
    if (name === song) return
    drop(layers, t, song === 'fight' ? .8 : 1.2); drop(solo, t, .8); layers = []; solo = []; song = name; heat = -1; over = false; if (!name) return
    began = t + .02
    if (name === 'fight') { busy = Math.max(busy, t); layers = [...Array(LAYERS)].map((_, i) => M.play(`fight_${i + 1}`, { at: began, group: 'music', loop: true, db: -80 })); settle(t) } else if (name === 'victory') layers = [M.play('victory', { at: began, group: 'music', db: 0 })]
    else layers = [M.play('menu', { at: began, group: 'music', loop: true, rise: 1.2 })]
  }
  // how far the match has come: 0 a calm start, 4 one of them nearly down
  function wanted(t) { if (extra) return 4; let k = (final ? 1.6 : round > 1 ? .8 : 0) + (t - busy > 12 ? .7 : 0) + (t - busy > 45 ? .5 : 0) + (health < .6 ? .6 : 0) + (health < .38 ? .9 : 0) + (health < .2 ? 1 : 0); if (t - stirred < 7) k += .5; return Math.max(0, Math.min(4, Math.floor(k))) }
  function settle(t) {
    if (song !== 'fight' || over) return; const k = wanted(t); if (k === heat) return
    const at = heat < 0 ? began : k > heat ? nextBar(t) : nextBar(t, 4); heat = k; layers.forEach((h, i) => M.level(h, i <= k ? 1 : 0, at, i <= k ? (i ? .12 : .02) : 1.6))
  }
  const sting = (name, t, db = 0) => M.play(name, { at: t, group: 'cue', db })
  return {
    // the game asks for a piece by name. Until it does, the rounds start the fight piece
    ask(name, t) { asked = true; begin(name, t) },
    // nobody asked: a match has the fight piece, everything else the menu piece
    idle(m, t) { if (asked) return; const on = m && m.phase !== 'off'; if (on) alone = t; if (!song) begin(on ? 'fight' : 'menu', t); else if (!on && song !== 'menu' && t - alone > 1.5) begin('menu', t) },
    get song() { return song }, bar: BAR, nextBar, get began() { return began },
    hear(name, e, t) {
      if (name === 'round') { extra = false; round = e.n; final = !!e.final; health = 1; busy = t + 1.2; over = false; stirred = -99; if (!asked || song === 'fight' || song === 'victory') { song = null; drop(layers, t, .5); layers = []; begin('fight', t + .05) } sting('hit_round', t, -3) }
      else if (name === 'hit') { if (e.kind === 'heavy' || e.kind === 'crush') stirred = t }
      else if (name === 'super') { stirred = t + 3; sting('hit_super', t) }
      else if (name === 'ko' || name === 'timeup') { if (song !== 'fight') return; over = true; layers.forEach((h) => M.level(h, 0, t + .1, name === 'ko' ? 1.6 : 2.4)); if (name === 'ko') sting('hit_ko', t, 0) }
      else if (name === 'extra') { extra = true; sting('hit_round', t, -3) }
      else if (name === 'finish') { drop(solo, t, .3); solo = [M.play('tension', { at: t + .3, group: 'music', loop: true, rise: .6 })] }
      else if (name === 'finisher') { sting('hit_finisher', t); for (const h of solo) M.level(h, .4, t, 1) }
      else if (name === 'win') { drop(solo, t, 1); solo = []; if (M.has('victory')) solo = [M.play('victory', { at: t + .4, group: 'music' })] }
    },
    update(m, t) { if (m) health = Math.min(...m.f.map((f) => f.hp / (f.max || 1))); if (t - clock > .1 || t < clock) { clock = t; settle(t) } },
  }
}
