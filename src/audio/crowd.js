import { soundOf } from './fight.js'

// Sixty workers on the walkways. They talk and wait, breathe in at a heavy blow, cheer a good turn, and beat the railings when somebody is nearly down.
export function createCrowd(M, music) {
  let mood = 0, last = 0, murmur = null, chant = null, singing = 0, free = {}, chain = 0, hurt = 1, open = true, bed = 0, called = '', turned = 0
  const say = (name, t, { db = 0, wait = .16, rest = 1.6, odds = 1 } = {}) => { if (t < (free[name] || 0) || t < (free.any || 0) || M.r() > odds) return; free[name] = t + rest; free.any = t + .55; const p = (M.r() - .5) * .5; M.play(name, { at: t + wait + M.r() * .09, group: 'crowd', db: db + mood * 3 - 1.5, rate: .95 + M.r() * .1, pan: p }) }
  const stir = (v, t) => { mood = Math.min(1, mood + v); last = t }
  const hush = (t) => { if (chant) { M.stop(chant, t, .7); chant = null } singing = 0 }
  return {
    start(t) { murmur = M.play('murmur', { at: t, group: 'crowd', loop: true, rise: 1.8, from: M.r() * 12 }) },
    say, get mood() { return mood }, get singing() { return singing },
    hear(name, e, t) {
      switch (name) {
        case 'round': hush(t); open = true; hurt = 1; stir(.35, t); say('cheer', t, { db: e.final ? 0 : -4, wait: .5, rest: 3 }); break
        case 'fight': stir(.2, t); break
        case 'hit': {
          const big = e.kind === 'crush' ? 2 : e.kind === 'heavy' ? 1 : 0; stir([.03, .11, .22][big] + (e.counter ? .12 : 0), t); if (e.dead) return
          if (e.last || big === 2) say('gasp', t, { db: 0, rest: 2.2, odds: .85, wait: .1 }); else if (e.punish) say('cheer', t, { db: -5, rest: 2.6, wait: .1 }); else if (big || e.counter) say('ooh', t, { db: e.counter ? 0 : -2.5, rest: 1.8, odds: e.counter ? .9 : .5 }); break
        }
        case 'combo': if (e.hits) chain = e.hits; else { if (chain >= 5) say('cheer', t, { db: Math.min(0, chain - 9), rest: 3, wait: .1 }); chain = 0 } break
        case 'parry': stir(.15, t); say('ooh', t, { db: -1, odds: .8 }); break
        case 'wall': case 'slam': stir(.15, t); say('ooh', t, { db: -1, odds: .75 }); break
        case 'super': stir(.5, t); free.any = 0; say('gasp', t, { db: 0, wait: .12, rest: 2 }); break
        case 'cinemaEnd': say('cheer', t, { db: 0, rest: 3 }); break
        case 'ko': stir(1, t); hush(t); free = {}; open = false; say(e.double ? 'gasp' : 'roar', t, { wait: .22, rest: 5 }); if (e.match) M.play('cheer', { at: t + 3.4, group: 'crowd', db: 0, pan: -.3 }); break
        case 'timeup': stir(.4, t); hush(t); free = {}; open = false; say(e.by >= 0 ? 'cheer' : 'boo', t, { wait: .3, rest: 4 }); break
        case 'extra': stir(.4, t); say('cheer', t, { rest: 3 }); break
        case 'finish': stir(1, t); free = {}; open = true; hurt = 0; say('cheer', t, { db: 1, rest: 3 }); break
        case 'finisher': hush(t); free = {}; open = false; say('gasp', t, { wait: .3, rest: 3 }); break
        case 'win': stir(.6, t); free = {}; say('cheer', t, { wait: .2, rest: 3 }); M.play('clap', { at: t + .8, group: 'crowd' }); break
      }
    },
    update(m, t) {
      const past = Math.min(.5, Math.max(0, t - last)); last = t; mood = Math.max(0, mood - past / 9)
      if (m && open && (m.phase === 'fight' || m.phase === 'daze')) hurt = m.phase === 'daze' ? 0 : Math.min(...m.f.map((f) => f.hp / (f.max || 1)))
      const v = .75 + mood * 1.5; if (murmur && Math.abs(v - bed) > .05) M.level(murmur, bed = v, t, .8)
      // the chant builds: it begins on the beat of the music when somebody is under a third, and grows as they fall
      const k = open && hurt < .33 && music.song !== 'menu' ? .35 + .65 * (1 - hurt / .33) : 0
      // they call the one who is ahead by name, and "hey" while nobody is
      const share = m?.f?.map((f) => f.hp / (f.max || 1)), ahead = share && Math.abs(share[0] - share[1]) > .08 ? soundOf(m.f[share[0] > share[1] ? 0 : 1]) : '', call = ahead && M.has('chant_' + ahead) ? 'chant_' + ahead : 'chant'
      if (k && (!chant || (call !== called && t > turned)) && M.has(call)) { const at = music.song === 'fight' ? music.nextBar(t, 2) : t; if (chant) M.stop(chant, at, .2); chant = M.play(call, { at, group: 'crowd', loop: true, db: -80 }); called = call; turned = t + 5; singing = 0 }
      if (chant && Math.abs(k - singing) > .04) { singing = k; if (k) M.level(chant, k, Math.max(t, chant.at), 2); else hush(t) }
    },
  }
}
