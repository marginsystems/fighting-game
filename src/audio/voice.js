// Voices of the two fighters and the announcer. Nobody talks over themselves, a blow cuts an effort short, and everything makes room for the announcer.
const CALLS = { round1: 'call_round1', round2: 'call_round2', final: 'call_round3', fight: 'call_fight', ko: 'call_ko', perfect: 'call_perfect', time: 'call_time', rites: 'call_rites', cuts: 'call_cuts', gears: 'call_gears', furnace: 'call_furnace', breaker: 'call_breaker', lastlight: 'call_lastlight', steelmill: 'call_steelmill', untouched: 'call_untouched', double: 'call_double', extra: 'call_extra' }

export function createVoice(M, fight) {
  const now = [null, null], rest = [0, 0], breath = [0, 0]; let desk = null, end = null, said = [], done = false, mute = false, crown = false
  // rank: a stronger cry replaces a weaker one
  function cry(side, kind, t, { db = 0, odds = 1, rank = 1, wait = 0, still = .12, low = 0 } = {}) {
    if (M.r() > odds) return null; const name = `${fight.cast[side]}_${kind}`; if (!M.has(name)) return null
    const old = now[side], at = t + wait; if (old && at < old.until) { if (rank <= old.rank) return null; M.stop(old.h, at, .05) } else if (at < rest[side]) return null
    const h = M.play(name, { at, group: 'voice', db, low, rate: (.97 + M.r() * .06) * (side && fight.cast[0] === fight.cast[1] ? .93 : 1), pan: fight.at(side) }); if (!h) return null          // the same fighter twice: the second one speaks lower
    now[side] = { h, rank, until: h.end }; rest[side] = h.end + still; breath[side] = h.end + 1.5; return h
  }
  function announce(name, t, { wait = 0, db = 0, gap = .1, room = [] } = {}) {
    const id = CALLS[name] || (M.has('call_' + name) ? 'call_' + name : name); if (!M.has(id)) return null; const at = Math.max(t + wait, desk ? Math.min(desk.until + gap, t + wait + 1.2) : 0)
    const h = M.play(id, { at, group: 'call', db }); if (!h) return null; if (desk && desk.until > at) M.stop(desk.h, at - .06, .06)      // a line that would talk over the next one ends first, its hall may ring on
    desk = { h, until: h.word ?? h.end }; said = [...said.filter((l) => l.until > t), desk]; for (const [g, d] of [['music', -7], ['crowd', -7], ['place', -8], ['voice', -4]]) M.duck(g, d, at, room[0] ?? Math.max(.2, (h.word ?? h.end) - at + .1), room[1] ?? .7, true); return h
  }
  const hush = (side, t) => { const o = now[side]; if (o && t < o.until) M.stop(o.h, t, .05); now[side] = null; rest[side] = 0 }
  // nothing more is said about the last match, a word that is on its way breaks off. Only the names of the next one may end
  const drop = (t) => { hush(0, t); hush(1, t); for (const l of said) if (t < l.until) M.stop(l.h, t, .05); if (said.includes(desk)) desk = null; said = []; end = null }
  return {
    cry, call: announce,
    // no announcer while a menu lies over the fight
    mute(on) { mute = on },
    // both names before a match, one after the other: the second begins when the word before it is over, only the hall of that one still rings
    names(list, t) { drop(t); let at = t; for (const n of list) { const id = 'call_' + n, h = M.has(id) && M.play(id, { at, group: 'call' }); if (h) { desk = { h, until: h.word ?? h.end }; at = desk.until + .06 } } M.duck('music', -6, t, 1.7, .8, true) },
    // the free bodies show something when they have won: his fist, the hammer and a roar, her blade that falls into her hand. The last word waits for it, and his name does not drown in the hammer
    posed(t) {
      if (!end) return; const { side, who, name, t: began } = end; let at = end.at; end = null; hush(side, t)
      if (who === 'mako' && at && name?.at > t) { M.stop(name, t, .02); said = said.filter((l) => l.h !== name); if (desk?.h === name) desk = null; at = 3; announce(`${who}wins`, began, { wait: .3 + at }) }
      cry(side, 'win', began, { wait: Math.max(2.1 + at, { sable: 3.2, mako: 4.1 }[who] || 0), rank: 2 })
    },
    hear(name, e, t) {
      const call = (...a) => (mute ? null : announce(...a))
      switch (name) {
        case 'round': done = false; drop(t); call(e.final ? 'final' : e.n > 1 ? 'round2' : 'round1', t, { wait: .04 }); break
        case 'fight': call('fight', t, { gap: .01, room: [.28, .3] }); break         // the music has to be back at once
        case 'swing': if (e.special) cry(e.side, e.move === 'T' ? 'shout' : 'effort_heavy', t, { rank: 2, odds: .95, wait: .03 }); else if (e.level === 'heavy' || e.level === 'crush') cry(e.side, 'effort_heavy', t, { rank: 2, odds: .85, wait: .05 }); else cry(e.side, 'effort_light', t, { odds: e.level === 'light' ? .32 : .55, db: -2, wait: .02 }); break
        case 'hit': {
          const s = e.side, big = e.kind === 'heavy' || e.kind === 'crush'; if (now[s] && now[s].rank < 3) hush(s, t)
          if (e.dead && !e.scene) cry(s, 'ko', t, { rank: 6, wait: .05 }); else if (e.scene) { if (!(e.last && e.scene === 'lastlight')) cry(s, e.last ? 'pain_heavy' : 'pain_light', t, { rank: e.last ? 4 : 3, odds: e.last ? 1 : .5, wait: .04 }) }      // the quiet cut hurts when it opens
          else cry(s, big ? 'pain_heavy' : 'pain_light', t, { rank: big ? 4 : 3, odds: { light: .4, lash: .35, solid: .62, heavy: .92, crush: 1 }[e.kind] ?? .6, wait: .045, db: big ? 0 : -2 }); break
        }
        case 'block': if (e.kind === 'heavy' || e.kind === 'crush') cry(e.side, 'effort_light', t, { odds: .45, db: -5, wait: .05 }); break
        case 'jump': cry(e.side, 'jump', t, { odds: .35, db: -4 }); break
        case 'land': if (e.fall) cry(e.side, 'land_hurt', t, { rank: 3, odds: done ? .5 : .85, db: -2, wait: .04 }); break
        case 'throw': cry(e.side, 'effort_heavy', t, { rank: 3, wait: .1 }); break
        case 'super': cry(e.side, 'shout', t, { rank: 5, wait: .08 }); break
        case 'cinemaEnd': break
        case 'ko': done = true; for (const s of e.fallen || [e.side]) if (now[s] !== undefined && !(now[s]?.rank >= 6)) cry(s, 'ko', t, { rank: 6, wait: .05 }); if (e.double) call('double', t, { wait: .95 }); else if (!e.match || !crown) call('ko', t, { wait: .95 }); break          // before a finisher the next words are "Last rites"
        case 'extra': call('extra', t, { wait: .1 }); break
        case 'timeup': done = true; call('time', t, { wait: .1 }); break
        case 'finish': call('rites', t, { wait: .5 }); break
        case 'finisher': call(e.id, t, { wait: .2 }); break
        // the name, then the last word of the winner
        case 'win': { const who = fight.cast[e.side], at = e.perfect ? 1.5 : 0; if (e.perfect) call(M.has('call_untouched') ? 'untouched' : 'perfect', t, { wait: .2 }); end = { side: e.side, who, t, at, name: call(`${who}wins`, t, { wait: .3 + at }) }; cry(e.side, 'win', t, { wait: 2.1 + at, rank: 2 }); break }
      }
    },
    // breath between two exchanges, heavier the more they have taken
    update(m, t) { if (m) crown = !!m.finishers; if (!m || m.phase !== 'fight') return; m.f.forEach((f, i) => { const left = f.hp / (f.max || 1); if (left < .55 && f.free && t > breath[i]) { cry(i, 'breath', t, { rank: 0, db: -9 + (1 - left) * 6 }); breath[i] = t + 2.6 + M.r() * 2.4 + left * 3 } }) },
  }
}
