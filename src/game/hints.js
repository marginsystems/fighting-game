// The first minute: one short hint at a time with the keys drawn. It stays until it is done or closed, and each comes only once.
const LESSONS = [
  { id: 'walk', text: (k) => `[${k('L')}] [${k('R')}] Walk` },
  { id: 'strike', text: (k) => `[${k('A')}] Strike` },
  { id: 'string', text: (k, back, kit) => kit === 'ranger' ? `[${k('A')}] [${k('B')}] [${k('C')}] Jab · cross · hook` : `[${k('A')}] [${k('A')}] [${k('A')}] Keep hitting` },
  { id: 'block', text: (k, back) => `[${k(back)}] Hold back to block` },
  { id: 'special', text: (k, back, kit) => kit === 'ranger' ? `[${k(back)}] + [${k('S')}] Lightning bolt` : `[${k('S')}] Special` },
  { id: 'skill', kits: { sable: 'Vanish', flint: 'Stone double', vesper: 'Low arrow' }, text: (k, back, kit) => `[${k(back)}] + [${k('S')}] ${LESSONS.find((l) => l.kits).kits[kit]}` },          // the odd one of each, only for those who have it
  { id: 'throw', text: (k) => `[${k('G')}] Throw a blocker` },
]

// say(text): shows a hint, an empty text takes it away
export function createHints({ say, label, memory }) {
  let now = null, on = false, walked = 0, wait = 0, shown = '', bars = 0; const { data, settings } = memory, known = (id) => data.taught.includes(id)
  const learn = (id) => { if (known(id)) return; data.taught.push(id); memory.save(); if (now?.id === id) { now = null; wait = .9 } }
  const show = (text) => { if (text !== shown) { shown = text; say(text) } }
  return {
    // while a fight against the computer runs
    get on() { return on }, set on(v) { on = !!v && settings.hints; if (!on) { now = null; show('') } else wait = 1.2 },
    get left() { return LESSONS.filter((l) => !known(l.id)).length },
    close() { if (now) learn(now.id) },
    // from the start again, from the settings or the pause screen
    again() { data.taught.length = 0; memory.save(); now = null; wait = .5 },
    // what the player did. side 0 is the player
    hear(name, e) {
      if (!on) return
      if (name === 'hit' && e.by === 0 && !e.armor) { learn('strike'); if (e.combo >= 3) learn('string'); if (/^[bdf]?S/.test(e.move || '') || e.move === 'shot') learn('special') }
      if ((name === 'vanish' || name === 'statue' || (name === 'shot' && e.look === 'arrow')) && e.side === 0) learn('skill')
      if (name === 'block' && e.side === 0) learn('block'); if (name === 'throw' && e.side === 0) learn('throw')
    },
    // away: a menu is open
    update(real, m, away = false) {
      if (!on) return; const f = m.f[0]; if (away || m.phase !== 'fight') { show(''); return }
      if (f.state === 'walk') { walked += real; if (walked > .35) learn('walk') } bars = f.meter
      if (wait > 0) { wait -= real; show(''); return }
      now ||= LESSONS.find((l) => !known(l.id) && (!l.kits || l.kits[f.kit])) || null
      show(now ? now.text(label, f.face > 0 ? 'L' : 'R', f.kit) : '')
    },
  }
}
