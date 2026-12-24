// The people on the walkways take part in the fight. They are seen at the same moments at which they are heard (src/audio/crowd.js): they duck back
// at a crushing blow, cheer a good turn, and beat the railings while somebody is nearly down.
const LOW = 1 / 3, REST = 1.5          // under this share of health they chant. So many seconds until the same reaction comes again

// crowd(name, amount): how they move, 'cheer' | 'gasp' | 'chant' | 'idle', and how many join in (0 to 1)
export function createHall({ events, crowd }) {
  let time = 0, busy = 0, now = '', size = 0, singing = 0, open = false; const free = {}, chain = [0, 0]          // chain: how many blows each side has landed in a row
  // a bigger reaction takes over at once, a smaller one waits until this one is through
  const react = (name, amount, force) => { if (!force && (time < (free[name] || 0) || (time < busy && amount <= size))) return; free[name] = time + REST; busy = time + (name === 'cheer' ? 2.2 + amount * 1.2 : 2.2); now = name; size = amount; singing = 0; crowd(name, amount) }
  const cheer = (amount, force) => react('cheer', amount, force), gasp = (amount, force) => react('gasp', amount, force)
  events.on('round', ({ final }) => { open = true; chain.fill(0); cheer(final ? .9 : .6, true) })
  events.on('hit', (e) => { if (e.last && !e.scene) return; if (e.kind === 'crush') gasp(.75); else if (e.counter) gasp(.55); else if (e.punish) cheer(.4) })
  events.on('combo', ({ side, hits }) => { if (hits) chain[side] = hits; else { if (chain[side] >= 5) cheer(Math.min(1, .3 + chain[side] * .06)); chain[side] = 0 } })
  events.on('parry', (e) => cheer(e.tech ? .3 : .45)); events.on('wall', () => gasp(.6)); events.on('super', () => gasp(.95, true)); events.on('cinemaEnd', (e) => { if (!e.tech) cheer(.8) })
  events.on('ko', (e) => { open = !!e.match; if (e.double) gasp(1, true); else cheer(1, true) }); events.on('timeup', () => { open = false; cheer(.5, true) }); events.on('extra', () => cheer(.8, true))
  events.on('finish', () => { open = true; cheer(1, true) }); events.on('finisher', () => { open = false; gasp(1, true) }); events.on('win', () => { open = false; cheer(1, true) })
  return {
    get now() { return now },
    // another match: they stand and wait
    reset() { for (const k in free) free[k] = 0; busy = singing = 0; chain.fill(0); now = ''; open = false; crowd('idle', 0) },
    // once per picture. real: true seconds
    update(real, m) {
      time += real; if (time < busy) return
      const share = open && m && (m.phase === 'fight' || m.phase === 'daze') ? (m.phase === 'daze' ? 0 : Math.min(...m.f.map((f) => f.hp / (f.max || 1)))) : 1, want = share < LOW ? .35 + .65 * (1 - share / LOW) : 0
      if (want > singing + .12 || (want && !singing)) { singing = want; now = 'chant'; crowd('chant', want) } else if (!want && now) { if (now === 'chant') crowd('idle', 0); now = ''; singing = 0 }
    },
  }
}
