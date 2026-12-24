// Supers and finishers. A scene says what happens in the picture: events.send('cue', { name, x }), and here is how it sounds.
// Names, and what they do:
//   whip     a limb crosses the camera        swell    rises for { time } seconds (1 to 2) and ends on the blow       boom    a deep blow
//   freeze   time stops, rain hangs            release  time goes on, all drops fall     heart  beats until the next loud thing    silence  { time } seconds
//   drops    she walks through hanging rain    line     a thin cut      cut  the last quiet one     open  all cuts at once     gore     sheathe   the blade is home
//   hook     the chain bites (.35 s later)     drag     over the floor  door  kicked shut           blaze  fire bursts out     fists   from inside
//   crane    lifts     bell   knuckles on the casting      burst   it breaks      gears  turn until they jam      jam      grind      sparks
//   rise     the hammer goes up      latch   boot on the release      press   it lands      snap   a bone gives way      stomp   one step in the silence
//   draw     the blade comes out     grab    a hand closes            wrap    the chain bites   leap   heavy boots leave the floor
// Other words with the same sense are understood too, also as 'scene.word'. The supers have words of their own (CUES), and follow their own clock when nobody sends them.
// The one who loses cries where it hurts, and the men on the walkways see it all.
const WORDS = [
  [/hammer.*(rise|raise|up|wind)|(rise|raise|wind).*hammer/, 'rise'], [/hammer.*releas|latch|lever/, 'latch'], [/press|hammer|crush/, 'press'], [/silen|hush|hold|nothing/, 'silence'], [/heart|pulse/, 'heart'], [/(rain|time|world|drop).*(stop|hang|still|freez|slow)|freez|bullet/, 'freeze'], [/(rain|time|world).*(start|go|run|fall|back|on$)|resum/, 'release'], [/drop|bead/, 'drops'],
  [/draw|unsheath/, 'draw'], [/sheath|holster/, 'sheathe'], [/open|apart|pieces|burst.*cut/, 'open'], [/quiet|last.*cut|final.*cut/, 'cut'], [/line|thin|slice|slash/, 'line'], [/cut|blade|knife/, 'line'], [/gore|blood|wet|rip|tear/, 'gore'],
  [/grab|grip|clutch|chok|throat/, 'grab'], [/wrap|coil/, 'wrap'], [/leap|jump/, 'leap'], [/hook/, 'hook'], [/drag|pull|scrape/, 'drag'], [/jam|catch|strain|stuck|squeal/, 'jam'], [/grind|chew|mangle/, 'grind'], [/gear|wheel|cog/, 'gears'], [/spark/, 'sparks'], [/door|gate|shut/, 'door'], [/fist|knock|pound|beat/, 'fists'], [/bell|ring|cast/, 'bell'],
  [/shatter|burst|explo|break.*(cast|steel|iron)/, 'burst'], [/fire|flame|blaze|furnace|roar|ignit/, 'blaze'], [/crane|hoist|winch|lift/, 'crane'], [/release|trigger/, 'latch'], [/rise|raise|wind/, 'rise'], [/bone|snap|crack|break|xray/, 'snap'],
  [/step|stomp|foot|walk/, 'stomp'], [/swell|charge|build/, 'swell'], [/whoosh|whip|pass|swing|kick|turn/, 'whip'], [/boom|impact|slam|hit|land|blow/, 'boom'], [/chain/, 'chain'],
]
// the words of the supers and throws, each with all that is heard then
export const CUES = {
  'lastlight.in': [['whip'], ['swell', { time: 1.05, db: -6 }]], 'lastlight.quiet': [['freeze', { rate: 1.7, db: -3 }], ['heart']], 'lastlight.draw': [['whip', { db: -3 }]], 'lastlight.cut': [['cut'], ['silence', { time: 1.6 }]], 'lastlight.sheath': [['sheathe']], 'lastlight.open': [['release'], ['open', { cry: 'pain_heavy', crowd: 'gasp' }]],
  'steelmill.chain': [['chain']], 'steelmill.whip': [['whip'], ['chain', { db: -4 }]], 'steelmill.wrap': [['wrap']], 'steelmill.yank': [['wrap', { db: -7 }], ['drag', { last: .85, db: -2 }]], 'steelmill.ram': [['boom', { db: -5 }]], 'steelmill.upper': [['boom', { db: -8 }], ['swell', { time: 1.05, wait: .02 }]],
  'steelmill.choke': [['grab', { db: 3 }]], 'steelmill.ribs': [['snap']], 'steelmill.lift': [['grab', { db: -3 }], ['swell', { time: .85 }]], 'steelmill.leap': [['leap']], 'steelmill.slam': [['press', { crowd: 'roar' }], ['sparks', { db: -4, wait: .14 }]],
  'throw.grab': [['grab']], 'throw.break': [['snap', { db: -3, crowd: 'ooh' }]],
}
// the supers by their own clock, in steps of 1/60 s. Words with a dot are only needed while no picture sends them, the others are the air between the blows
export const PLANS = {
  lastlight: [[2, 'lastlight.in'], ...[26, 38, 50, 60, 69, 77].map((f) => [f - 3, 'line']), [84, 'snap', { db: -7 }], ...[90, 95, 100, 104].map((f) => [f - 3, 'line']), [106, 'lastlight.quiet'], [141, 'draw'], [148, 'lastlight.draw'], [152, 'lastlight.cut'], [184, 'slide'], [200, 'lastlight.sheath'], [205, 'lastlight.open']],
  steelmill: [[5, 'steelmill.chain'], [26, 'steelmill.whip'], [34, 'steelmill.wrap'], [44, 'steelmill.yank'], [63, 'whip', { db: -2 }], [72, 'steelmill.ram'], [102, 'whip', { db: -2 }], [110, 'steelmill.upper'], [129, 'steelmill.choke'], [150, 'steelmill.ribs'], [170, 'steelmill.lift'], [186, 'steelmill.leap'], [196, 'steelmill.slam']],
  throwSable: [[2, 'throw.grab'], [8, 'whip', { db: -4 }], [32, 'whip', { db: -2 }]], throwMako: [[2, 'throw.grab'], [44, 'whip', { db: -2 }], [52, 'throw.break']],
}
// who is heard at a cue: the cry of the loser (odds, dB, dull behind steel), and the crowd
const PEOPLE = {
  hook: { cry: 'pain_heavy' }, snap: { cry: 'pain_heavy', crowd: 'gasp', odds: .8 }, jam: { cry: 'pain_heavy', wait: .3 }, grind: { cry: 'ko', crowd: 'gasp' }, fists: { cry: 'pain_heavy', low: 560, db: -4, odds: .75, wait: .12 }, blaze: { cry: 'ko', low: 700, db: -4, wait: .3 },
  open: { crowd: 'gasp' }, press: { crowd: 'roar' }, burst: { crowd: 'roar' }, gore: { crowd: 'ooh', odds: .6 },
}

export const NAMES = ['whip', 'swell', 'boom', 'freeze', 'release', 'silence', 'heart', 'drops', 'line', 'cut', 'open', 'gore', 'sheathe', 'hook', 'drag', 'door', 'blaze', 'fists', 'crane', 'bell', 'burst', 'gears', 'jam', 'grind', 'sparks', 'rise', 'latch', 'press', 'snap', 'stomp', 'chain', 'draw', 'slide', 'grab', 'wrap', 'leap']
// which of the names a word means. 'cuts.walk' is the word walk in the scene cuts
export const sense = (word) => { const text = String(word).toLowerCase().split('.').pop(); return NAMES.includes(text) ? text : WORDS.find(([k]) => k.test(text))?.[1] }

export function createScene(M, fight, voice, crowd) {
  let plan = null, next = 0, id = null, beat = null, wheels = null, cued = false, told = false, rules = false, side = 1, stopped = false, began = 0, loser = -1, match = null, clock = null
  const AROUND = ['music', 'crowd', 'place', 'body', 'cue'], back = (t, db, hold, home) => { for (const g of AROUND) M.duck(g, db, t, hold, home) }
  const calm = (t, fall = .25) => { M.stop(beat, t, fall); beat = null }
  const wake = (t, home = .5) => { if (!stopped) return; stopped = false; for (const g of AROUND) M.free(g, t, home) }
  function cue(word, e, t) {
    if (!cued && !rules) { cued = true; M.duck('cue', -9, t, 30, .8) }      // from here on the picture has the say, not the music
    for (const [name, more] of CUES[word] || [[sense(word)]]) if (name) sound(name, { ...more, ...e }, t + (more?.wait || 0))
  }
  function sound(name, e, t) {
    const pan = fight.pan(e.x ?? fight.centre), o = { at: t, group: 'scene', db: e.db || 0, rate: .97 + M.r() * .06, pan }; if (e.last) o.last = e.last
    SOUNDS[name](o, e, t, name); if (loser < 0) return; const p = rules ? e : PEOPLE[name] || {}, dead = rules && match?.f?.[loser]?.hp <= 0      // in a super the blows make their own cries
    if (p.cry) voice.cry(loser, dead ? 'ko' : p.cry, t, { rank: dead ? 6 : 5, odds: p.odds ?? 1, wait: rules ? .06 : p.wait ?? .06, db: rules ? 0 : p.db || 0, low: p.low || 0 }); if (p.crowd) crowd.say(p.crowd, t, { odds: p.odds ?? 1, wait: .3, rest: 1.5 })
  }
  const once = (o, e, t, name) => M.play(name, o), hard = (db, hold, home, up = 0) => (o, e, t, name) => { calm(t); wake(t); back(t, db, hold, home); for (const h of M.live) if (h.group === 'scene' && !h.loop && h.at < t && h.end > t + .2) M.stop(h, t, .3); M.play(name, { ...o, db: o.db + up, pan: o.pan * .4 }) }
  const SOUNDS = {
    whip(o) { side = -side; M.play('whip', { ...o, pan: -.75 * side, to: .75 * side }) },
    swell(o, e) { const s = e.time || 1.4, k = s < 1.25 ? 0 : s < 1.65 ? 1 : 2; M.play('swell', { ...o, db: o.db - 4, take: k, rate: (M.length('swell', k) || s) / s, pan: 0 }) },
    boom: hard(-14, .4, .7), open: hard(-18, .6, 1), press: hard(-22, .7, 1.2), burst: hard(-16, .5, .9), door: hard(-12, .35, .7), snap: hard(-17, .35, .7, 1.5), grind: hard(-12, 2, .8),
    freeze(o, e, t) { stopped = true; back(t + .15, -34, e.time || 9, .8); M.play('freeze', { ...o, pan: 0, rate: e.rate || 1 }); M.play('ring', { ...o, at: t + .7 / (e.rate || 1), db: -4, pan: 0, rate: 1 }) },
    release(o, e, t) { calm(t); wake(t + .16); M.play('release', { ...o, pan: 0 }) },
    silence(o, e, t) { back(t, -34, e.time || .8, .5); for (const h of M.live) if (h.group === 'scene' && h !== beat && h.at < t && h.end > t + .2) M.stop(h, t, .22); wheels = null },
    heart(o, e, t) { if (!beat) beat = M.play('heart', { ...o, loop: true, rise: .02, pan: 0, rate: e.rate || 1 }) },
    gears(o) { if (!wheels) wheels = M.play('gears', { ...o, loop: true, rise: .25 }) },
    jam(o, e, t) { if (wheels) { wheels.src.playbackRate.setTargetAtTime(.45, t, .5); M.stop(wheels, t + .3, 1.6); wheels = null } back(t, -8, 2, .8); M.play('jam', { ...o, pan: o.pan * .5 }) },
    chain(o) { M.play('chain', { ...o, group: 'body' }); M.play('chain_air', { ...o, db: o.db - 3 }) },
    cut(o, e, t) { calm(t, .08); M.play('cut', { ...o, pan: 0 }) },
    leap(o) { M.play('jump_mako', { ...o, db: o.db + 4 }); M.play('whoosh_huge', { ...o, at: o.at + .05, db: o.db - 2, rate: o.rate * 1.1 }) },
  }
  for (const n of ['drops', 'line', 'gore', 'sheathe', 'hook', 'drag', 'blaze', 'fists', 'crane', 'bell', 'sparks', 'rise', 'latch', 'stomp', 'draw', 'slide', 'grab', 'wrap']) SOUNDS[n] = once
  const over = (t) => { calm(t); wake(t); if (cued) M.free('cue', t, .4); cued = false; if (wheels) { M.stop(wheels, t, .4); wheels = null } plan = null; id = null; told = rules = false }
  return {
    cue, names: NAMES,
    // a super or a finisher runs: the machines of the stage belong to it now. A throw leaves them alone
    get on() { return !!id && !id.startsWith('throw') },
    // true: this blow belongs to the scene and has its own sound
    hear(name, e, t) {
      if (name === 'cue') { if (plan && !told) { plan = plan.slice(next).filter(([, w]) => !w.includes('.')); next = 0 } told = true; cue(String(e.name).toLowerCase(), e, t) } else if (name === 'cinema') { over(t); id = e.id; rules = true; plan = PLANS[e.id] || null; next = 0; began = t; clock = e.clock; loser = 1 - e.side; M.duck('cue', -9, t, Math.max(.3, (e.len || 80) / 60 - .5), .6) }
      else if (name === 'finisher') { over(t); id = e.id; loser = 1 - e.side } else if (name === 'cinemaEnd' || name === 'win' || name === 'round') { over(t); loser = -1 }
      else if (name === 'hit' && e.scene && e.last && id === 'lastlight') return true
      return false
    },
    // follows the clock of the super itself, so slow motion moves its sounds too. Without a match the event may bring one: seconds in, steps out
    update(m, t) { match = m; const c = m ? m.cinema : { id, t: clock ? clock(t - began) : (t - began) * 60 }; if (!plan || !c || c.id !== id) return; while (next < plan.length && c.t >= plan[next][0]) { const [, name, e] = plan[next++]; cue(name, e || {}, t) } },
  }
}
