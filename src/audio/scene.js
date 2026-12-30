// Supers and finishers. A scene says what happens in the picture: events.send('cue', { name, x }), and here is how it sounds.
// Names, and what they do:
//   whip     a limb crosses the camera        swell    rises for { time } seconds (1 to 2) and ends on the blow       boom    a deep blow
//   freeze   time stops, rain hangs            release  time goes on, all drops fall     heart  beats until the next loud thing    silence  { time } seconds
//   drops    she walks through hanging rain    line     a thin cut      cut  the last quiet one     open  all cuts at once     gore     sheathe   the blade is home
//   hook     the chain bites (.35 s later)     drag     over the floor  door  kicked shut           blaze  fire bursts out     fists   from inside
//   crane    lifts     bell   knuckles on the casting      burst   it breaks      gears  turn until they jam      jam      grind      sparks
//   rise     the hammer goes up      latch   boot on the release      press   it lands      snap   a bone gives way      stomp   one step in the silence      finger  she snaps her fingers
//   draw     the blade comes out     grab    a hand closes            wrap    the chain bites   leap   heavy boots leave the floor
//   air, sweep, huge   what a limb moves      blow   as in the fight     floor  a body onto steel  fall   it drops     hiss   steam     effort   the winner's voice
// Other words with the same sense are understood too, also as 'scene.word'. The supers have words of their own (CUES), and follow their own clock when nobody sends them.
// The one who loses cries where it hurts, and the men on the walkways see it all.
import { CINEMA } from '../sim/moves.js'
const WORDS = [
  [/hammer.*(rise|raise|up|wind)|(rise|raise|wind).*hammer/, 'rise'], [/hammer.*releas|latch|lever/, 'latch'], [/press|hammer|crush/, 'press'], [/silen|hush|hold|nothing/, 'silence'], [/heart|pulse/, 'heart'], [/(rain|time|world|drop).*(stop|hang|still|freez|slow)|freez|bullet/, 'freeze'], [/(rain|time|world).*(start|go|run|fall|back|on$)|resum/, 'release'], [/drop|bead/, 'drops'],
  [/draw|unsheath/, 'draw'], [/sheath|holster/, 'sheathe'], [/open|apart|pieces|burst.*cut/, 'open'], [/quiet|last.*cut|final.*cut/, 'cut'], [/line|thin|slice|slash/, 'line'], [/cut|blade|knife/, 'line'], [/gore|blood|wet|rip|tear/, 'gore'],
  [/grab|grip|clutch|chok|throat/, 'grab'], [/wrap|coil/, 'wrap'], [/leap|jump/, 'leap'], [/hook/, 'hook'], [/drag|pull|scrape/, 'drag'], [/jam|catch|strain|stuck|squeal/, 'jam'], [/grind|chew|mangle/, 'grind'], [/gear|wheel|cog/, 'gears'], [/spark/, 'sparks'], [/door|gate|shut/, 'door'], [/fist|knock|pound|beat/, 'fists'], [/bell|ring|cast/, 'bell'],
  [/shatter|burst|explo|break.*(cast|steel|iron)/, 'burst'], [/fire|flame|blaze|furnace|roar|ignit/, 'blaze'], [/crane|hoist|winch|lift/, 'crane'], [/release|trigger/, 'latch'], [/rise|raise|wind/, 'rise'], [/bone|snap|crack|break|xray/, 'snap'],
  [/step|stomp|foot|walk/, 'stomp'], [/swell|charge|build/, 'swell'], [/whoosh|whip|pass|swing|kick|turn/, 'whip'], [/boom|impact|slam|hit|land|blow/, 'boom'], [/chain/, 'chain'],
]
// all that is heard at a word: [sound, { db, wait in seconds, time, ... }]. 'cuts.whip' is the word whip in the scene cuts, 'breaker.snap.3' only its third time there
export const CUES = {
  'lastlight.in': [['whip'], ['swell', { time: 1.05, db: -6 }]], 'lastlight.quiet': [['freeze', { rate: 1.7, db: -3 }], ['heart']], 'lastlight.draw': [['whip', { db: -3 }]], 'lastlight.cut': [['cut'], ['silence', { time: 1.6 }]], 'lastlight.sheath': [['sheathe']], 'lastlight.open': [['release'], ['open', { cry: 'pain_heavy', crowd: 'gasp' }]],
  'steelmill.chain': [['chain']], 'steelmill.whip': [['whip'], ['chain', { db: -4 }]], 'steelmill.wrap': [['wrap']], 'steelmill.yank': [['wrap', { db: -7 }], ['drag', { last: .85, db: -2 }]], 'steelmill.ram': [['boom', { db: -5 }]], 'steelmill.upper': [['boom', { db: -8 }], ['swell', { time: 1.05, wait: .02 }]],
  'steelmill.choke': [['grab', { db: 3 }]], 'steelmill.ribs': [['snap']], 'steelmill.lift': [['grab', { db: -3 }], ['swell', { time: .85 }]], 'steelmill.leap': [['leap']], 'steelmill.slam': [['press', { crowd: 'roar' }], ['sparks', { db: -4, wait: .14 }]],
  'throw.grab': [['grab']], 'throw.break': [['snap', { db: -3, crowd: 'ooh' }]],
  // THOUSAND CUTS: she walks round him through the rain that hangs, fourteen steps. The click, and half a second later he comes apart
  'cuts.freeze': [['freeze'], ['draw', { wait: .3, db: -3 }]], 'cuts.drops.1': [['tour', { steps: 14, every: .393 }], ['strokes', { at: [.77, 1.2, 1.55, 1.97, 3.1, 3.35, 3.57, 3.82] }], ['swell', { wait: .4, time: 4.1, db: -8 }]], 'cuts.line': [],      // the eight thin cuts belong to her walk, however the picture sends them
  'cuts.whip': [['twirl']], 'cuts.open': [['gore', { db: -4, cry: 'pain_heavy', crowd: 'gasp', odds: 1 }], ['open', { wait: .56, db: 2, crowd: '' }], ['boom', { wait: .56, db: -7 }], ['gore', { wait: .85, crowd: '' }], ['gore', { wait: 1.3, db: -4 }], ['fall', { wait: 1.95 }]], 'cuts.gore': [['gore'], ['spill', { wait: .35 }]],
  // BONEBREAKER: up in the air, over the knee, three bones, across the hall onto the block, and the ram
  'breaker.whip.1': [['effort'], ['whip']], 'breaker.whip.2': [['whip', { db: -3 }], ['grab', { wait: .02 }]], 'breaker.whip.3': [['effort', { kind: 'shout' }], ['whip'], ['swell', { time: .85, db: -3 }]],
  'breaker.snap.1': [['blow', { kind: 'heavy' }], ['snap']], 'breaker.snap.2': [['blow', { kind: 'heavy' }], ['snap']], 'breaker.snap.3': [['blow', { kind: 'light' }], ['snap', { db: 1 }]],
  'breaker.boom': [['floor', { cry: 'pain_heavy', crowd: 'ooh' }], ['boom', { db: -6 }], ['hiss', { wait: .08 }]], 'breaker.rise': [['hiss', { db: -6 }]], 'breaker.latch': [['latch', { db: 4 }], ['swell', { time: 1.12, wait: .06 }]], 'breaker.press': [['press', { db: 2 }], ['boom', { db: -3 }], ['gore', { wait: .1, crowd: '' }], ['hiss', { wait: .3 }], ['spill', { wait: .7 }]],
  // FURNACE: the chain round an ankle, five steps to the fire, in. A hand comes out, his boot, a ton of door. Fists on the glass. The crane, a casting that rings like a bell, one finger
  'furnace.whip.1': [['sweep']], 'furnace.hook.1': [['hook', { from: .3 }]], 'furnace.hook.2': [['wrap', { db: -2 }]], 'furnace.boom.1': [['floor', { cry: 'pain_heavy' }], ['boom', { db: -7 }]], 'furnace.drag': [['drag', { last: 1.55 }], ['march', { steps: 5, every: .3 }]],
  'furnace.blaze.1': [['blaze', { low: 0, quiet: -2, cry: 'pain_light', after: .5, db: -3 }]], 'furnace.whip.2': [['effort', { kind: 'shout' }], ['huge'], ['swell', { time: .9, db: -4 }]], 'furnace.blaze.2': [['blaze', { low: 0, quiet: 0, after: .1, db: 2, crowd: 'gasp' }]], 'furnace.boom.2': [['blow', { kind: 'crush' }], ['boom', { db: -4 }]],
  'furnace.fists.1': [['fists', { crowd: 'gasp', odds: 1 }]], 'furnace.crane.1': [['crane'], ['hiss', { db: -5 }]], 'furnace.crane.2': [['crane', { db: -3 }]], 'furnace.bell.2': [['bell', { db: 2 }]], 'furnace.bell.3': [['flick']], 'furnace.grind': [['ticks', { time: .6, db: 4 }]], 'furnace.door': [['door', { db: 2 }], ['boom', { db: -3 }], ['hiss', { wait: .12 }]], 'furnace.burst': [['burst', { db: 2 }], ['boom', { db: -3 }], ['cheer', { wait: 2.2 }]],
  // INTO THE GEARS: three steps, one kick, across the hall. The wheels take a leg, pull, jam. A snap of her fingers, four teeth. She does not turn round for the boot
  'gears.whip.1': [['scuff'], ['effort', { wait: .3 }]], 'gears.whip.2': [['huge']], 'gears.boom.1': [['blow', { kind: 'crush', cry: 'pain_heavy', crowd: 'gasp' }], ['boom', { db: -5 }]], 'gears.boom.2': [['floor', { cry: 'pain_heavy' }], ['snap', { cry: '', crowd: '' }]], 'gears.grind.1': [['gears', { db: 3 }], ['strain', { db: -7 }]],
  'gears.sparks': [['sparks', { db: -3 }]], 'gears.latch': [['finger', { db: 4 }]], 'gears.grind.2': [['grind'], ['boom', { db: -5 }], ['gears', { db: 4 }]], 'gears.gore.1': [['gore', { crowd: '' }]], 'gears.snap.1': [['bite', { crowd: '' }], ['gore', { wait: .05, crowd: '' }]], 'gears.gore.2': [['gore', { db: 2, crowd: '' }], ['bite', { wait: .05 }]], 'gears.snap.2': [['bite', { db: 3 }], ['gore', { db: 3, wait: .06, crowd: 'roar' }], ['spill', { wait: .5 }]], 'gears.stomp': [['boot']],
  // the way into the ring. Her blade falls out of the light, turning; she catches it, a boot stops before the lens. He walks at the lens through the wet, steel on steel, a roar, steam left and right
  'enter_sable.swell': [['swell', { db: 2 }], ['twirl', { wait: .1, db: 7 }], ['twirl', { wait: .48, db: 9 }]], 'enter_sable.draw': [['grab', { db: 6 }], ['draw', { db: 5 }]], 'enter_sable.whip.2': [['effort'], ['huge']], 'enter_sable.boom': [['chest', { db: 9 }], ['boom', { db: 4 }], ['cheer', { wait: .6 }]], 'enter_sable.whip.3': [['air', { db: 3 }]], 'enter_sable.stomp': [['tread', { db: 7 }], ['stomp', { db: -4 }]],
  'enter_mako.chain': [['chain'], ['hiss', { db: -4 }]], 'enter_mako.stomp': [['heavy', { db: 4 }], ['stomp', { db: -3 }], ['puddle', { wait: .03 }]], 'enter_mako.whip': [['sweep', { db: 2 }]], 'enter_mako.bell': [['steel', { db: 12 }], ['chest', { db: 8 }], ['bell', { db: 5 }], ['boom', { db: -2 }]], 'enter_mako.boom': [['effort', { kind: 'shout' }], ['boom', { db: 2 }], ['hiss', { wait: .02, db: 6, x: -9 }], ['hiss', { wait: .09, db: 6, x: 9 }], ['cheer', { wait: .25 }]],
  // and the last pose. She throws the blade into the roof and walks, it falls into her hand. He slams his fist into his palm and behind him the forging hammer falls
  'win_sable.whip.1': [['whip'], ['twirl', { wait: .05, db: 1 }], ['walk', { wait: .64, steps: 4, every: .355 }]], 'win_sable.whip.2': [['twirl', { db: 5 }]], 'win_sable.grab': [['grab', { db: 3 }], ['cheer', { wait: .4 }]], 'win_mako.whip.1': [['sweep']], 'win_mako.press': [['chest', { db: 3 }], ['press'], ['hiss', { wait: .25 }]], 'win_mako.whip.2': [['sweep', { db: 1 }], ['effort', { kind: 'shout', wait: .12 }]],
}
// the supers by their own clock, in steps of 1/60 s. Words with a dot are only needed while no picture sends them, the others are the air between the blows
export const PLANS = {
  lastlight: [[2, 'lastlight.in'], ...[26, 38, 50, 60, 69, 77].map((f) => [f - 3, 'line']), [84, 'snap', { db: -7 }], ...[90, 95, 100, 104].map((f) => [f - 3, 'line']), [106, 'lastlight.quiet'], [141, 'draw'], [148, 'lastlight.draw'], [152, 'lastlight.cut'], [184, 'slide'], [200, 'lastlight.sheath'], [205, 'lastlight.open']],
  steelmill: [[5, 'steelmill.chain'], [26, 'steelmill.whip'], [34, 'steelmill.wrap'], [44, 'steelmill.yank'], [63, 'whip', { db: -2 }], [72, 'steelmill.ram'], [102, 'whip', { db: -2 }], [110, 'steelmill.upper'], [129, 'steelmill.choke'], [150, 'steelmill.ribs'], [170, 'steelmill.lift'], [186, 'steelmill.leap'], [196, 'steelmill.slam']],
  throwSable: [[2, 'throw.grab'], [8, 'whip', { db: -4 }], [32, 'whip', { db: -2 }]], throwMako: [[2, 'throw.grab'], [44, 'whip', { db: -2 }], [52, 'throw.break']],
}
// The recorded bodies (docs/MOCAP.md) play the same scenes in other steps, and mean other moments with some words: here "press" is the body on the block and "boom" the ram.
// plans of the supers in steps, of the finishers in seconds since they began. first: when the first blow of a finisher comes
export const RECORDED = {
  cues: {
    'enter_sable.whip': [['huge', { db: -3 }]], 'enter_sable.stomp': [['alight'], ['boom', { db: -13 }], ['cheer', { wait: .8 }]], 'enter_mako.hook': [['hiss', { db: -2 }], ['chain']], 'enter_mako.stomp': [['chest'], ['chest', { wait: .28 }], ['effort', { kind: 'shout', wait: .1 }], ['cheer', { wait: .3 }]], 'win_mako.stomp': [['stomp', { db: -5 }], ['chain', { wait: .05 }]],
    'lastlight.in': [['whip', { db: -3 }]], 'lastlight.quiet': [['freeze', { rate: 1.7, db: -3 }], ['heart']], 'lastlight.cut': [['cut'], ['gore', { wait: .06, cry: 'pain_heavy', crowd: 'gasp' }], ['silence', { time: .55 }]],
    'steelmill.chain': [['chain']], 'steelmill.upper': [['boom', { db: -8 }]], 'throw.break': [['snap', { db: -5, crowd: 'ooh' }], ['floor', { db: -2 }]],
    'cuts.drops': [['draw', { wait: .1 }]], 'cuts.freeze': [['freeze', { rate: 1.3 }], ['heart', { wait: .3 }]], 'cuts.line': [['whip', { db: 1 }], ['line', { wait: .05, db: 2 }]], 'cuts.line.6': [['whip', { db: 1 }], ['line', { wait: .05, db: 2 }], ['alight', { wait: .43 }]], 'cuts.sheathe': [['sheathe'], ['silence', { time: .4 }]],
    'cuts.open': [['release'], ['open', { db: 2, cry: 'ko', crowd: 'gasp' }], ['boom', { db: -7 }]], 'cuts.gore': [['gore', { wait: .3 }], ['gore', { wait: 1.95 }], ['fall', { wait: 2.1 }], ['gore', { wait: 2.5, db: -4 }], ['cheer', { wait: 3.8 }]],
    'gears.whip': [['blow', { kind: 'crush', cry: 'pain_heavy', crowd: 'gasp' }], ['whip', { db: -2 }], ['swell', { time: 1.8, wait: .05 }]], 'gears.gears': [['gears'], ['floor']], 'gears.jam': [['jam'], ['sparks', { wait: .4 }], ['sparks', { wait: 1.4, db: -3 }]], 'gears.gore': [['gore'], ['gore', { wait: .45 }], ['whip', { wait: .86 }], ['fall', { wait: 1.5 }], ['spill', { wait: 1.55 }], ['cheer', { wait: 1.85 }]],
    'furnace.hook': [['grab', { db: 3, cry: 'pain_light', after: .01 }], ['swell', { time: 1.05, wait: .24 }], ['gasp', { wait: .7 }]], 'furnace.blaze': [['blaze', { low: 0, quiet: 0, after: .05, db: 1 }], ['sparks', { wait: .3 }], ['sparks', { wait: 1.2 }]], 'furnace.silence': [['silence', { time: 1.25 }], ['hiss', { wait: .1, db: -9 }]], 'furnace.bell': [['bell'], ['ticks', { wait: .3 }], ['effort', { kind: 'shout', wait: 1.4 }]], 'furnace.burst': [['burst', { db: 2 }], ['boom', { db: -3 }], ['cheer', { wait: 1.8 }]], 'gears.grind': [['grind'], ['boom', { db: -5 }]],
    'breaker.snap.1': [['blow', { kind: 'heavy' }], ['snap'], ['huge', { wait: 2.57 }]], 'breaker.snap.2': [['blow', { kind: 'crush', level: 'high' }], ['snap'], ['grab', { wait: 1.9, db: 3 }], ['effort', { kind: 'shout', wait: 2.55 }]], 'breaker.whip': [['whip'], ['swell', { time: .9 }]], 'breaker.press': [['floor', { cry: 'pain_heavy' }], ['boom', { db: -6 }]],
    'breaker.latch': [['latch', { db: 4 }], ['swell', { time: .92, wait: .04 }]], 'breaker.boom': [['press', { db: 2 }], ['boom', { db: -3 }], ['hiss', { wait: .3 }]], 'breaker.gore': [['gore', { wait: .1, crowd: '' }], ['spill', { wait: .7 }]],
  },
  plans: {
    lastlight: [[2, 'lastlight.in'], [10, 'sweep'], [37, 'air'], [52, 'air'], [83, 'sweep'], [117, 'huge'], [156, 'lastlight.quiet'], [198, 'draw'], [225, 'air'], [230, 'lastlight.cut'], [262, 'fall']],
    steelmill: [[2, 'steelmill.chain'], [4, 'sweep'], [35, 'sweep'], [69, 'huge'], [84, 'steelmill.upper'], [105, 'grab', { db: 2 }], [117, 'sweep'], [132, 'grab'], [133, 'swell', { time: .87 }], [190, 'steelmill.slam']],
    throwSable: [[2, 'throw.grab'], [34, 'effort'], [53, 'sweep'], [62, 'throw.break']], throwMako: [[2, 'throw.grab'], [36, 'effort'], [62, 'sweep'], [70, 'throw.break']],
    gears: [[.12, 'slide'], [.74, 'scuff'], [1.05, 'huge']], furnace: [[.72, 'effort']], breaker: [[.1, 'effort'], [1.05, 'huge']],
  },
  first: { gears: 1.35, breaker: 1.35 },
}
// who is heard at a sound of a finisher: the cry of the loser (odds, dB, dull behind steel), and the crowd
const PEOPLE = {
  hook: { cry: 'pain_heavy' }, snap: { cry: 'pain_heavy', crowd: 'gasp', odds: .8 }, jam: { cry: 'pain_heavy', after: .3 }, grind: { cry: 'ko', crowd: 'gasp' }, fists: { cry: 'pain_heavy', low: 560, quiet: -4, odds: .75, after: .12 }, blaze: { cry: 'ko', low: 700, quiet: -4, after: .3 },
  open: { crowd: 'gasp' }, press: { crowd: 'roar' }, burst: { crowd: 'roar' }, gore: { crowd: 'ooh', odds: .6 },
}

// an entrance is known by its first word
const ENTERS = { swell: 'enter_sable', whip: 'enter_sable', chain: 'enter_mako', hook: 'enter_mako' }

export const NAMES = ['whip', 'swell', 'boom', 'freeze', 'release', 'silence', 'heart', 'drops', 'line', 'cut', 'open', 'gore', 'sheathe', 'hook', 'drag', 'door', 'blaze', 'fists', 'crane', 'bell', 'burst', 'gears', 'jam', 'grind', 'sparks', 'rise', 'latch', 'press', 'snap', 'stomp', 'chain', 'draw', 'slide', 'grab', 'wrap', 'leap', 'air', 'sweep', 'huge', 'blow', 'floor', 'fall', 'alight', 'scuff', 'twirl', 'hiss', 'chest', 'ticks', 'spill', 'effort', 'cheer', 'gasp', 'finger']
// which of the names a word means. 'cuts.walk' is the word walk in the scene cuts
export const sense = (word) => { const text = String(word).toLowerCase().split('.').pop(); return NAMES.includes(text) ? text : WORDS.find(([k]) => k.test(text))?.[1] }

export function createScene(M, fight, voice, crowd) {
  let plan = null, next = 0, id = null, beat = null, wheels = null, cued = false, told = false, rules = false, own = false, taken = false, side = 1, stopped = false, began = 0, loser = -1, match = null, clock = null, count = {}, queue = [], pose = '', last = ['', -1]
  const AROUND = ['music', 'crowd', 'place', 'body', 'cue'], back = (t, db, hold, home) => { for (const g of AROUND) M.duck(g, db, t, hold, home) }
  const calm = (t, fall = .25) => { M.stop(beat, t, fall); beat = null }
  const wake = (t, home = .5) => { if (!stopped) return; stopped = false; for (const g of AROUND) M.free(g, t, home) }
  const recorded = () => !!match?.scenes && match.scenes !== CINEMA
  // what waits is played by update(), so nothing is left of a scene that somebody skips
  const later = (at, name, e) => { queue.push({ at, name, e }); queue.sort((a, b) => a.at - b.at) }
  // the most exact entry that fits: this time in this scene, this word in this scene, the word itself
  function entry(word) {
    const at = id || pose, key = word.includes('.') || !at ? word : `${at}.${word}`, n = count[key] = (count[key] || 0) + 1
    for (const table of taken ? [RECORDED.cues, CUES] : [CUES]) for (const k of [`${key}.${n}`, key, word]) if (table[k]) return table[k]
    return [[sense(word)]]
  }
  function cue(word, e, t) {
    if (word === last[0] && Math.abs(t - last[1]) < .02) return; last = [word, t, e]          // twice in one picture is one sound
    if (!id && !pose) { pose = ENTERS[word] || ''; taken = recorded() }
    if (!id && !taken && pose.startsWith('win_') && !Object.keys(count).length) voice.posed(t)
    if (own && !cued) { cued = true; M.duck('cue', -9, t, 30, .8) }      // from here on the picture has the say, not the music
    for (const [name, more] of entry(word)) if (name) { const all = { ...more, ...e, db: (more?.db || 0) + (e.db || 0), x: more?.x ?? e.x }; if (more?.wait > .02) later(t + more.wait, name, all); else sound(name, all, t) }
  }
  function sound(name, e, t) {
    const pan = fight.pan(e.x ?? fight.centre), o = { at: t, group: 'scene', db: e.db || 0, rate: .97 + M.r() * .06, pan }; if (e.last) o.last = e.last; if (e.from) o.from = e.from
    SOUNDS[name](o, e, t, name); if (loser < 0) return; const p = rules ? e : { ...PEOPLE[name], ...e }, dead = rules && match?.f?.[loser]?.hp <= 0      // in a super the blows make their own cries
    if (p.cry) voice.cry(loser, dead ? 'ko' : p.cry, t, { rank: dead ? 6 : 5, odds: p.odds ?? 1, wait: p.after ?? .06, db: p.quiet || 0, low: p.low || 0 }); if (p.crowd) crowd.say(p.crowd, t, { odds: p.odds ?? 1, wait: .3, rest: 1.5 })
  }
  const hard = (db, hold, home, up = 0) => (o, e, t, name) => { calm(t); wake(t); back(t, db, hold, home); for (const h of M.live) if (h.group === 'scene' && !h.loop && h.name !== 'release' && h.at < t && h.end > t + .2) M.stop(h, t, .3); M.play(name, { ...o, db: o.db + up, pan: o.pan * .4 }) }
  const SOUNDS = {
    whip(o) { side = -side; M.play('whip', { ...o, pan: -.75 * side, to: .75 * side }) },
    swell(o, e) { const s = e.time || 1.4, k = s < 1.25 ? 0 : s < 1.65 ? 1 : 2; M.play('swell', { ...o, db: o.db - 4, take: k, rate: (M.length('swell', k) || s) / s, pan: 0 }) },
    boom: hard(-14, .4, .7), open: hard(-18, .6, 1), press: hard(-22, .7, 1.2), burst: hard(-16, .5, .9), door: hard(-12, .35, .7), snap: hard(-17, .35, .7, 1.5), grind: hard(-14, 2, .8, 3.5),
    freeze(o, e, t) { stopped = true; back(t + .15, -34, e.time || 9, .8); M.play('freeze', { ...o, pan: 0, rate: e.rate || 1 }); M.play('ring', { ...o, at: t + .7 / (e.rate || 1), db: -4, pan: 0, rate: 1 }) },
    release(o, e, t) { calm(t); wake(t + .16); M.play('release', { ...o, pan: 0 }) },
    silence(o, e, t) { back(t, -34, e.time || .8, .5); for (const h of M.live) if (h.group === 'scene' && h !== beat && h.at < t && h.end > t + .2) M.stop(h, t, .22); wheels = null },
    heart(o, e, t) { if (!beat) beat = M.play('heart', { ...o, loop: true, rise: .02, pan: 0, rate: e.rate || 1 }) },
    gears(o) { if (!wheels) wheels = M.play('gears', { ...o, loop: true, rise: .25 }) },
    jam(o, e, t) { if (wheels) { wheels.src.playbackRate.setTargetAtTime(.45, t, .5); M.stop(wheels, t + .3, 1.6); wheels = null } back(t, -8, 2, .8); M.play('jam', { ...o, pan: o.pan * .5 }) },
    chain(o) { M.play('chain', { ...o, group: 'body' }); M.play('chain_air', { ...o, db: o.db - 3 }) },
    cut(o, e, t) { calm(t, .08); M.play('cut', { ...o, pan: 0 }) },
    leap(o) { M.play('jump_mako', { ...o, db: o.db + 4 }); M.play('whoosh_huge', { ...o, at: o.at + .05, db: o.db - 2, rate: o.rate * 1.1 }) },
    // the air of a limb: a jab, a full swing, the whole body
    air(o) { M.play('whoosh_light', o) }, sweep(o) { M.play('whoosh_heavy', o) }, huge(o) { M.play('whoosh_huge', o) },
    // a blow as in the fight, but it stays bright while the picture slows down
    blow(o, e, t) { const k = e.kind || 'heavy', [db, hold] = { light: [-4, .1], heavy: [-11, .25], crush: [-17, .35] }[k]; calm(t); wake(t); back(t, db, hold, .6); M.play(`blow_${k}`, { ...o, pan: o.pan * .5 }); M.play(e.level === 'high' || fight.cast[loser] === 'mako' ? 'skin' : 'cloth', { ...o, db: o.db - 5 }); M.play('leather', { ...o, db: o.db - 9, rate: .85 }) },
    // a body onto steel, a body that drops, light feet
    floor(o) { M.play('slam', { ...o, pan: o.pan * .6 }); later(o.at + .34, 'debris', { db: -2 }); later(o.at + .75, 'debris', { db: -8 }) }, fall(o) { M.play('fall', { ...o, db: o.db - 2 }) }, alight(o) { M.play('land_light', o); M.play('scuff', { ...o, at: o.at + .06, db: o.db - 5 }) },
    // while the rain hangs her steps are all there is, and the drops she touches
    tour(o, e) { for (let i = 0; i < e.steps; i++) later(o.at + .02 + i * e.every, 'tread', { x: e.x, db: i % 2 ? -1 : -2 }) }, tread(o) { M.play('step_sable', o); M.play('drops', { ...o, at: o.at + .05 + M.r() * .2, db: o.db + 1, pan: (M.r() - .5) * 1.2 }) },
    strokes(o, e) { for (const s of e.at) { later(o.at + s - .06, 'air', { x: e.x, db: 1 }); later(o.at + s, 'line', { x: e.x, db: 10 }) } },
    twirl(o) { M.play('throw_blade', { ...o, db: o.db - 2 }); M.play('blade_air', { ...o, at: o.at + .06, db: o.db - 6 }) }, hiss(o) { M.play('steam', { ...o, db: o.db - 2, rise: .03, last: 1.7, fall: .9 }) },
    chest(o) { M.play('blow_light', { ...o, rate: .7, db: o.db - 3 }); M.play('skin', { ...o, rate: .78, db: o.db - 4 }) }, spill(o) { M.play('gore', { ...o, rate: 1.2, db: o.db - 8 }); M.play('splash', { ...o, at: o.at + .05, db: o.db - 5 }) },
    // heavy boots on their way to the fire, every step as long as the one before
    march(o, e) { for (let i = 0; i < e.steps; i++) later(o.at + .02 + i * e.every, 'heavy', { x: e.x, db: i % 2 ? 1 : 0 }) }, heavy(o) { M.play(`step_${fight.cast[1 - loser] || 'mako'}`, { ...o, db: o.db + 2 }) }, puddle(o) { M.play('splash', o) },
    walk(o, e) { for (let i = 0; i < e.steps; i++) later(o.at + i * e.every, 'boots', { x: e.x, db: o.db + 4 - i % 2 }) }, boots(o) { M.play(`step_${pose.split('_')[1] || 'sable'}`, o) }, steel(o) { M.play('steel', o) },
    // the wheels strain, a tooth goes through, a boot falls out of the dark and rolls over, one finger against the casting
    strain(o) { M.play('grind', { ...o, last: 1.15, fall: .5, low: 1800 }) }, bite(o) { M.play('snap', { ...o, db: o.db + 1.5, pan: o.pan * .4 }); M.play('boom', { ...o, rate: 1.5, db: o.db - 5, pan: 0 }) },
    boot(o) { M.play('step_mako', { ...o, db: o.db + 5 }); M.play('scuff', { ...o, at: o.at + .13, db: o.db - 3 }); M.play('step_mako', { ...o, at: o.at + .3, db: o.db - 5, rate: 1.12 }) }, flick(o) { M.play('latch', { ...o, rate: 2, db: o.db - 3 }); M.play('bell', { ...o, rate: 1.5, db: o.db - 9 }) },
    // the casting cracks, faster and faster
    ticks(o, e) { for (const [i, s] of [0, .36, .62, .82, .96, 1.07, 1.15].entries()) later(o.at + s * (e.time || 1.15) / 1.15, 'tick', { db: o.db - 10 + i }) }, tick(o) { M.play('latch', { ...o, rate: 1.45 + M.r() * .4, pan: (M.r() - .5) * .8 }) },
    // the one who acts gives voice, and the men on the walkways
    effort(o, e, t) { const who = id ? 1 - loser : fight.cast.indexOf(pose.split('_')[1]); if (who >= 0) voice.cry(who, e.kind || 'effort_heavy', t, { rank: 4 }) }, cheer(o, e, t) { crowd.say('cheer', t, { wait: .05, rest: 2 }) }, gasp(o, e, t) { crowd.say('gasp', t, { wait: .05, rest: 2 }) },
  }
  for (const n of ['drops', 'line', 'gore', 'sheathe', 'hook', 'drag', 'blaze', 'fists', 'crane', 'bell', 'sparks', 'rise', 'latch', 'finger', 'stomp', 'draw', 'slide', 'grab', 'wrap', 'scuff', 'debris']) SOUNDS[n] = (o) => M.play(n, o)
  const over = (t) => { calm(t); wake(t); if (cued) M.free('cue', t, .4); cued = false; if (wheels) { M.stop(wheels, t, .4); wheels = null } plan = id = null; told = rules = own = false; count = {}; queue = []; next = 0; pose = '' }
  return {
    cue, names: NAMES,
    // a super or a finisher runs: the machines of the stage belong to it now. A throw leaves them alone
    get on() { return !!id && !id.startsWith('throw') }, get runs() { return !!id || !!pose },
    // seconds from the start of a finisher to its first blow, for the music
    get first() { return (taken && RECORDED.first[id]) || 1.6 },
    // true: this blow belongs to the scene and has its own sound
    hear(name, e, t) {
      if (name === 'cue') { if (rules && plan && !told) { plan = plan.slice(next).filter(([, w]) => !w.includes('.')); next = 0 } told = true; cue(String(e.name).toLowerCase(), e, t) }
      else if (name === 'cinema') { over(t); id = e.id; rules = true; taken = !!e.len && !!CINEMA[id] && e.len !== CINEMA[id].len; plan = (taken ? RECORDED.plans : PLANS)[id] || null; began = t; clock = e.clock; loser = 1 - e.side; M.duck('cue', -9, t, Math.max(.3, (e.len || 80) / 60 - .5), .6) }
      else if (name === 'finisher') { const early = last; over(t); id = e.id; own = true; taken = e.recorded ?? recorded(); plan = taken ? RECORDED.plans[id] || null : null; began = t; loser = 1 - e.side; if (t - early[1] < .02) { last = ['', -1]; cue(early[0], early[2], t) } }      // a word in the same picture as the start belongs to the scene
      else if (name === 'cinemaEnd' || name === 'win' || name === 'round') { over(t); loser = -1; if (name === 'win' && fight.cast[e.side] !== 'ranger') { pose = `win_${fight.cast[e.side]}`; taken = recorded() } }
      else if (name === 'hit' && e.scene && e.last && id === 'lastlight') return true
      return false
    },
    // a super follows the clock of the rules, so slow motion moves its sounds too. Without a match the event may bring one: seconds in, steps out. A finisher has a clock of its own
    update(m, t) {
      match = m; while (queue.length && queue[0].at <= t + .02) { const { at, name, e } = queue.shift(); sound(name, e, Math.max(at, t)) }
      const now = own ? t - began : m ? (m.cinema?.id === id ? m.cinema.t : -1) : clock ? clock(t - began) : (t - began) * 60; while (plan && next < plan.length && now >= plan[next][0]) { const [, name, e] = plan[next++]; cue(name, e || {}, t) }
    },
  }
}
