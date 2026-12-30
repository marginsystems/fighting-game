// The computer opponent. It plays like a person: it sees things late, follows a plan, makes mistakes and remembers what you like to do.
// It knows only what a player can see. An action of the other fighter reaches it after a reaction time, the buttons never do.
// The same seed gives the same choices.
import { IN, EDGE, NEAR, RISE } from '../sim/match.js'
import { keysOf, frameData } from '../sim/frames.js'
import { chance } from '../math.js'

/* delay: steps until it understands what it sees   pause: steps between two plans   guard, tech, air, punish: how often it blocks, escapes a throw,
   answers a jump, uses a mistake   drop: how often a combo falls apart   confirm: how often it goes on only when the blow landed   fire: use of meter   learn: how fast it adapts   calm: steps after a grab before it grabs again, being thrown over and over is no fun */
export const LEVELS = [null,
  { delay: 27, pause: [24, 60], guard: .30, tech: .05, air: .08, punish: .10, drop: .45, confirm: 0, fire: .1, learn: .15, calm: 600, route: 1 },
  { delay: 22, pause: [14, 40], guard: .50, tech: .15, air: .22, punish: .35, drop: .26, confirm: .35, fire: .3, learn: .35, calm: 480, route: 2 },
  { delay: 19, pause: [14, 36], guard: .80, tech: .22, air: .30, punish: .50, drop: .24, confirm: .40, fire: .3, learn: .9, calm: 360, route: 2 },          // the one that defends: it blocks more often than level 4, which attacks, but it waits, lets go and seldom hits back hard
  { delay: 15, pause: [6, 20], guard: .75, tech: .42, air: .56, punish: .78, drop: .08, confirm: .85, fire: .8, learn: .93, calm: 210, route: 4 },
  { delay: 13, pause: [2, 10], guard: .90, tech: .60, air: .80, punish: .97, drop: .015, confirm: 1, fire: 1, learn: 1, calm: 165, route: 5 },
]

// Somebody who does the same thing again and again: [so many times in a row until it catches on, how often it then does the right thing about it, so many blows of any kind without a pause until it knows
// that they only press]. The weak ones need longer and still slip.
// The first opponent is mild: most people press one button in their first minute, and about one in four of them is to win. So he has a bad day in [.., so many of his fights, how often he then does the right thing]
export const CATCH = [null, [5, .7, 7, .25, .1], [5, .65, 8], [4, .75, 8], [4, .95, 9], [4, .98, 9]]
const SLOW = .015, ANYWAY = .1          // so much surer for every step a blow takes to come out, and against somebody who presses anything
const HASTE = 16, REST = 60          // fewer steps than this between two blows are no pause, and after so many without one it expects nothing any more
const LYING = ['held', 'float', 'wall', 'down', 'rise']

// where a blow can start a combo, from easy to hard: [level, bars, route]. ^ jumps after them
export const ROUTES = {
  sable: {
    A: [[1, 0, 'B'], [2, 0, 'B C'], [3, 0, 'B C fS'], [4, 0, 'B dC ^ jA jB jC'], [5, 0, 'B dB dC ^ jA jC jS'], [4, 1, 'B C S+']], B: [[2, 0, 'C'], [3, 0, 'C fS'], [4, 0, 'dC ^ jA jB jC'], [5, 0, 'dB dC ^ jB jC'], [4, 1, 'C S+']],
    C: [[2, 0, 'fS'], [4, 1, 'S+'], [5, 1, 'fS+']], dA: [[1, 0, 'dB'], [3, 0, 'B C fS'], [4, 0, 'B dC ^ jA jB jC'], [5, 0, 'B dB dC ^ jA jB jC']], dB: [[4, 0, 'dC ^ jB jC'], [3, 0, '']], dC: [[2, 0, '^ jA jB'], [3, 0, '^ jA jB jC'], [5, 0, '^ jA jB jC jS'], [5, 1, '^ jA jS+']],
    jA: [[2, 0, 'jB'], [3, 0, 'jB jC']], jB: [[3, 0, 'jC']], jC: [], S: [], fS: [[5, 1, 'S+']], dS: [], jS: [],
  },
  mako: {
    A: [[1, 0, 'B'], [2, 0, 'B C'], [3, 0, 'B fS'], [4, 0, 'B dC ^ jA jS'], [5, 0, 'dA B dC ^ jA jB jS'], [4, 1, 'B C fS+']], B: [[2, 0, 'C'], [3, 0, 'C fS'], [4, 0, 'dC ^ jA jS'], [5, 0, 'dC ^ jB jS'], [4, 1, 'C fS S+']],
    C: [[2, 0, 'fS'], [4, 1, 'fS+']], dA: [[1, 0, 'dB'], [3, 0, 'B fS'], [4, 0, 'B dC ^ jA jS']], dB: [[4, 0, 'dC ^ jS'], [3, 0, 'fS']], dC: [[2, 0, '^ jA jB'], [4, 0, '^ jA jS'], [5, 0, '^ jB jS']],
    jA: [[2, 0, 'jB'], [3, 0, 'jB jS']], jB: [[3, 0, 'jS']], jC: [], S: [[5, 1, 'fS+']], 'S+': [[3, 0, 'dC ^ jA jS'], [2, 0, 'B C']], fS: [], dS: [], jS: [],
  },
}
// the free bodies of both reach less far in the air than the recorded ones: with them these routes end sooner
export const SHORTER = { 'dA B dC ^ jA jB jS': 'dA B dC ^ jA jS', 'dC ^ jB jS': 'dC ^ jA jS', '^ jB jS': '^ jA jS', 'jB jS': 'jS' }
/* what they like to do in the open: [plan, weight, from, to (metres between them), move]. A style shifts the weights */
const PLAY = {
  sable: [['walk', 3.2, 1.7, 9], ['dash', 1.5, 1.9, 4.2], ['shoot', 1.7, 2.3, 9, 'S'], ['jump', 1.1, 1.5, 2.7], ['strike', .7, 1.9, 2.6, 'fS'], ['strike', 2.2, 1.2, 1.98, 'B'], ['strike', .9, 1.5, 2.3, 'C'], ['strike', 1.0, .6, 1.6, 'dB'], ['strike', 1.6, .6, 1.4, 'dA'], ['strike', 1.7, .6, 1.5, 'A'], ['strike', .5, .6, 1.3, 'dC'],
    ['throw', 1.4, .6, 1.5, 'G'], ['back', .9, .6, 1.6], ['hover', 1.2, 1.5, 3.2], ['wait', .8, .6, 2.2]],
  mako: [['walk', 2.8, 2.0, 9], ['dash', 1.3, 2.0, 4.5], ['shoot', 1.0, 2.0, 4.0, 'dS'], ['jump', .7, 1.0, 2.1], ['strike', 1.0, 1.8, 2.7, 'fS'], ['strike', 1.9, 1.5, 2.2, 'S'], ['strike', 1.9, 1.2, 1.95, 'B'], ['strike', .9, 1.0, 2.05, 'C'], ['strike', 1.0, .6, 1.65, 'dB'], ['strike', 1.3, .6, 1.4, 'dA'], ['strike', 1.6, .6, 1.55, 'A'], ['strike', .5, .6, 1.3, 'dC'],
    ['throw', 1.2, .6, 1.6, 'G'], ['throw', .8, .8, 2.0, 'fG'], ['back', .5, .6, 1.5], ['hover', 1.0, 1.6, 3.2], ['wait', .9, .6, 2.2]],
}
// habits of a person. even: a bit of everything
export const STYLES = {
  even: {}, rush: { walk: 1.6, dash: 2.2, jump: 1.5, wait: .3, hover: .4, back: .4, shoot: .5 }, far: { shoot: 2.6, back: 2.2, hover: 1.6, walk: .6, dash: .5, throw: .7 },
  grab: { throw: 2.6, walk: 1.3, dash: 1.5, shoot: .6 }, wall: { wait: 2.6, hover: 1.7, back: 1.5, dash: .4, jump: .4, walk: .8 }, air: { jump: 3, dash: 1.2, wait: .6 },
}

// the same skill is worth more to one of the two: low down Mako's single blows, high up Sable's speed. So each level holds one of them back a little (found with the tournament in test/cup.test.js)
export const LEAN = { sable: [0, 0, 0, .07, .22, .45], mako: [0, .82, .46, 0, 0, 0] }
export const LEAN_FREE = { sable: [0, 0, 0, 0, .02, .27], mako: [0, 1.06, .65, .04, 0, 0] }          // with the numbers of the free bodies (FREE in src/sim/moves.js)
function skill(level, who, lean, style) {
  const z = LEVELS[level], k = lean[who][level]
  const mind = { ...z, pause: z.pause.map((x) => x * (1 + k)), guard: z.guard * (1 - .3 * k), tech: z.tech * (1 - .4 * k), punish: z.punish * (1 - .5 * k), air: z.air * (1 - .4 * k), drop: z.drop + .12 * k }
  // No patience closes faster than The wall but still commits on block.
  if (level === 2 && style === 'rush') {
    mind.pause = mind.pause.map((n) => n * .68)
    mind.drop -= .07
  }
  // From above introduces slower reactions before Double shift's long strings.
  if (level === 4 && style === 'air') {
    mind.route = 3
    mind.delay += 2
    mind.punish *= .8
    mind.drop += .08
    mind.pause = mind.pause.map((n) => n + 6)
    mind.fire = .45
  }
  return mind
}

// The clock matters once a rival knows how to defend. Compare the same fractions
// as the timeout rule. Behind, it presses as the clock runs down; with a lead, it holds back and lets the clock run out.
function urgency(m, me, foe) {
  if (m.training || m.sudden || !(m.time > 0 && m.time < 12 * 60)) return 0
  return Math.sign(foe.hp / foe.max - me.hp / me.max) * (1 - m.time / (12 * 60))
}

const OPEN = { shots: [], phase: 'fight', p: 0, winner: -1 }

// options may also be a plain number: the seed. alert: false never catches on to somebody who hammers, for comparing
export function createAI(options = {}) {
  const { seed = 5, level = 3, style = 'even', alert = true } = typeof options === 'number' ? { seed: options } : options
  const r = chance(seed), own = chance(seed + 77), step = Math.max(1, Math.min(5, Math.round(level))), S = STYLES[style] || STYLES.even; let Z = LEVELS[step]
  const ring = Array.from({ length: 48 }, () => ({ state: 'idle', id: null, f: 0, count: 0, x: 0, y: 0, vx: 0, vy: 0, low: false, lag: 0, meter: 0 }))
  const c = { me: null, foe: null, m: null, last: null, gap: 0, fwd: 0, back: 0, seen: ring[0], danger: null, late: 0, rut: null, any: false }
  const works = {}, habit = { jump: .1, low: .3, throw: .1, block: .3, crouch: .5, shoot: .1, on: .4, press: .3 }, met = {}
  let now = 0, plan = null, name = '', start = null, judged = -1, guards = false, wasCount = -1, wasWay = 0, noise = 0, up = null, think = null, loose = null, reach = null, blocked = -99, again = 0, hurt = -1, cover = 0, braced = -1, wise = false
  const tapped = [0, -99, -99, 0]
  const keys = (id) => keysOf(id, c.me.face), move = (f, id) => f.d.moves[id], data = (f, id) => frameData(f.who, id, c.m), between = (a, b) => Math.floor(a + (b - a + 1) * r())
  // how far a move reaches, counted from middle to middle
  const skin = (f) => (c.m?.meets ? f.d.front + NEAR : f.d.wide * 1.15)          // so far in front of its middle a body can be hit
  const range = (f, o, id) => { const k = f.who + id; if (reach[k]) return reach[k]; const d = move(f, id); let far = d.grab ? d.reach || f.d.throwReach : 0; for (const h of d.hits) { let x = h.box[2] + (d.step || 0); for (const [a, b, v] of d.drive || []) x += Math.max(0, Math.min(b, h.to) - a) * v / 60; far = Math.max(far, x + skin(o)) } if (d.shots.length) far = Math.max(far, d.shots[0].x + d.shots[0].v * d.shots[0].life); return (reach[k] = far) }

  // ---- what it sees
  function look(me, foe, m) {
    now++; Object.assign(c, { me, foe, m }); if (!reach) { reach = {}; Z = skill(step, me.who, m?.meets ? LEAN_FREE : LEAN, style) }
    const before = ring[(now + 47) % 48], frozen = foe.f === before.f && foe.count === before.count, e = ring[now % 48]; e.state = foe.state; e.id = foe.id; e.f = foe.f; e.count = foe.count; e.x = foe.x; e.y = foe.y; e.vx = foe.vx; e.vy = foe.vy; e.low = foe.state === 'crouch' || ((foe.state === 'guard' || foe.state === 'hit') && foe.crouched); e.lag = foe.lag; e.meter = foe.meter
    // nobody is equally quick every time. When the last blow it saw is an old friend it hesitates less, but it never knows more than two steps before its level allows
    const known = met[c.last] || 0; c.late = Z.delay + Math.max(-2, noise - Math.min(4, known * Z.learn)); c.seen = ring[(now - Math.min(now - 1, Math.round(c.late)) + 48) % 48]
    c.gap = Math.abs(foe.x - me.x); c.fwd = foe.x > me.x ? IN.R : IN.L; c.back = foe.x > me.x ? IN.L : IN.R; c.wall = EDGE - me.x * (foe.x > me.x ? -1 : 1); c.foeWall = EDGE - foe.x * (foe.x > me.x ? 1 : -1)
    const s = c.seen, way = me.input & 3; if (way && way !== wasWay) tapped[way] = now; wasWay = way
    if (s.count !== wasCount) {
      wasCount = s.count; noise = Math.floor(own() * 6) - 2; const p = .12 + .1 * Z.learn, note = (k, on) => { habit[k] += ((on ? 1 : 0) - habit[k]) * p }
      if (s.state === 'attack') { c.last = s.id; met[s.id] = Math.min(8, (met[s.id] || 0) + 1); note('low', move(foe, s.id).hits[0]?.level === 'low'); note('throw', !!move(foe, s.id).grab); note('jump', false); note('shoot', !!move(foe, s.id).shots.length) }
      if (s.state === 'jump') { note('jump', true); note('shoot', false) } if (s.state === 'guard') { note('block', true); note('crouch', s.low) } if (s.state === 'hit') note('block', false)
      notice(s)
    } else if ((s.state === 'idle' || s.state === 'crouch' || s.state === 'walk') && ++rut.still > REST) { c.rut = rut.id = null; rut.n = rut.any = 0 }          // they stopped: all is forgotten
    // somebody who never stops pressing: better let them run into the guard
    if (c.gap < 2 && !frozen) habit.press += ((s.state === 'attack' ? 1 : 0) - habit.press) * .012 * Z.learn
    c.wild = Math.max(0, habit.press - .42) * Z.learn; c.danger = threat(s)
  }
  // ---- somebody who does one thing over and over
  // id: the blow they begin with, n: how often in a row   any: blows without a pause, whatever they are   last: the blow just before   still: steps without one, rest: so many as a rule   hot: they put fire in it whenever they can   did: my last answers
  const rut = { id: null, n: 0, any: 0, last: null, still: 0, rest: 4, hot: false, did: [], count: -1, at: -99 }
  function notice(s) {
    if (!alert || s.count <= rut.count) return; rut.count = s.count          // its delay is never quite the same, so it may look at one moment twice
    const { foe } = c, [need, , most] = CATCH[step], d = s.state === 'attack' ? move(foe, s.id) : null, less = (n) => { rut.n = Math.min(rut.n, need) - n; rut.any = Math.min(rut.any, most) - n * 2 }
    // whoever blocks, jumps, goes back or grabs does something else
    if (d ? d.grab || d.air : s.state === 'guard' || s.state === 'backdash') less(1); else if (s.state === 'squat' || s.state === 'jump' || (s.state === 'walk' && s.vx * (c.me.x - s.x) < 0)) less(2)
    else if (d && !d.super && !(rut.last && move(foe, rut.last).next === d.clip)) {          // what comes by itself from the same button belongs to the blow before
      const quick = rut.still < HASTE && now - rut.at < 90; if (quick) rut.any++; else if (rut.still >= HASTE) rut.any = Math.min(rut.any, need) - 1          // a blow after a long fall says nothing
      if (d.hot) rut.hot = true
      if (d.clip !== rut.id) { if (rut.n >= need) rut.n = need - 1; else { rut.id = d.clip; rut.n = 1 } } else if (quick) { rut.n++; rut.rest += (rut.still - rut.rest) * (rut.still < rut.rest ? .7 : .15) }
    }
    rut.last = d ? s.id : null; if (d) { rut.still = 0; rut.at = now }
    if (rut.n < 0) rut.n = 0; if (rut.any < 0) rut.any = 0
    c.any = rut.n < need; c.rut = !c.any ? rut.id + (rut.hot && s.meter >= 1 && move(foe, rut.id + '+') ? '+' : '') : rut.any >= most ? 'A' : null          // any: no telling which button comes next, the quickest one is to be expected
  }
  // does it do the right thing this time? A slow blow is easier to read than a quick one, and a guard helps against anything. Draws nothing as long as nobody repeats themselves
  const wit = () => c.rut && r() < (dull() || CATCH[step][1] + (c.any ? ANYWAY : (first(move(c.foe, c.rut)) - 5) * SLOW))
  const first = (d) => d.hits[0]?.from ?? d.shots[0]?.at ?? 0
  // the first opponent has a bad day now and then. Which it is shows when it catches on for the first time in a fight
  let day = null; const dull = () => { const [, , , often, badly] = CATCH[step]; if (often) day ??= r() < often ? badly : 0; return day }
  // steps until a move can hit. A blade has to fly first
  const out = (d) => (d.hits[0] && (!d.shots[0] || c.gap < d.hits[0].box[2] + .3) ? d.hits[0].from : null) ?? d.at?.[0] ?? (d.shots[0] ? d.shots[0].at + Math.max(0, c.gap - d.shots[0].x - .5) / d.shots[0].v * 60 : 99), ends = (d) => d.hits.at(-1)?.to ?? d.at?.[1] ?? out(d) + 3
  // steps until their next blow is there, by the beat they keep, counted on from what it saw. 0: no telling, better keep the guard up
  function due() {
    const s = c.seen, next = move(c.foe, c.rut), all = next.total + rut.rest, f = s.f + c.late, d = s.state === 'attack' ? move(c.foe, s.id) : null
    if (d ? f <= ends(d) : !(s.state === 'idle' || s.state === 'walk' || s.state === 'crouch')) return d ? Math.max(0, out(d) - f) : 0
    const g = f - (d ? d.total : 0) - (c.any ? 0 : rut.rest); if (g < 0) return out(next) - g; if (c.any) return 0
    return g % all <= ends(next) ? Math.max(0, out(next) - g % all) : all - g % all + out(next)
  }
  const ducks = (id) => { const h = move(c.foe, id).hits; return !c.any && h.length > 0 && h.every((b) => b.level === 'high' && c.me.d.low < b.box[1] + .05) }          // it goes over me when I am down
  // does their string go on after this blow?
  const goes = (id) => { const next = move(c.foe, id).next; return next && !move(c.foe, next).special && habit.on > .2 ? next : null }
  // the guard against this blow. Down low it stays where it is, upright it gives ground
  let squat = false
  const facing = (id) => { const level = (move(c.foe, id).hits[0] || move(c.foe, id).shots[0])?.level; return c.back | (level === 'low' || ducks(id) || (level !== 'over' && squat) ? IN.D : 0) }
  // which of my blows land before theirs does, when that one (id) needs t more steps
  function openings(t, id = c.rut) {
    const { me, foe } = c, theirs = move(foe, id), far = theirs.shots.length || c.any ? 99 : range(foe, me, id), under = ducks(id), soft = (armor, h) => armor && (armor[3] !== 'light' || h?.kind === 'light')
    return Object.keys(me.d.moves).filter((n) => {
      const d = move(me, n), reach = range(me, foe, n), h = d.hits[0], at = out(d) + 2, theirF = out(theirs) - t + at
      if (d.air || d.cost || n === 'fG' || (d.grab && now < again) || reach < c.gap + .05 || over(n, theirs.low) || (!h && !d.grab && c.gap < 1.7)) return false
      if (!d.grab && soft(theirs.armor, h) && theirF >= theirs.armor[0] && theirF <= theirs.armor[1]) return false          // they would shrug it off
      if (at < t || (under && d.low) || (d.invulnerable && d.invulnerable[0] <= t && d.invulnerable[1] >= at - 2)) return true
      if (soft(d.armor, theirs.hits[0]) && !(c.any && d.armor[3] === 'light') && theirs.hits.length === 1 && d.armor[0] < t && d.armor[1] >= t && at < t + 14) return true          // my own armour takes it
      return c.gap - (h ? reach - h.box[2] - skin(foe) : 0) > far + .06          // from where they do not reach
    })
  }
  // hits back, every time with something else
  function* counter(list) {
    const worth = (id) => { const d = move(c.me, id); return (40 + (d.dmg || 0) + [...d.hits, ...d.shots].reduce((sum, h) => sum + h.dmg, 0)) * (works['answer' + id] ?? 1) * (rut.did.includes(id) ? .2 : 1) }
    let k = r() * list.reduce((sum, id) => sum + worth(id), 0); const id = list.find((x) => (k -= worth(x)) <= 0) || list[0]
    rut.did = [id, ...rut.did].slice(0, 2); name = 'answer' + id; yield* id === 'G' ? grab('G') : strike(id)
  }
  // It knows what comes: walks up to where they just do not reach, or right up behind its guard, lets the string run out and hits back. calm: so long it only holds its guard
  function* outwit(calm = 0) {
    const { me, foe } = c, close = r() < .5; let n = calm + between(30, 60), count = -1, last = null, next = null, then = 0, up = 0, there = false
    squat = c.any ? !Object.values(foe.d.moves).some((d) => !d.air && d.hits.some((h) => h.level === 'over')) : r() < .6
    while (c.rut && (n-- > 0 || me.state === 'guard' || now < then || now < up)) {
      calm--
      if (me.state === 'guard') {
        if (me.count !== count) { count = me.count; last = foe.state === 'attack' ? foe.id : null; next = last && goes(last); then = next ? now + out(move(foe, next)) + 8 : 0; if (now - blocked < 30) learnt(true); blocked = now }
        if (me.stun <= 3 && last && !more(foe) && !next) { const list = openings(out(move(foe, c.rut)) - (data(foe, last).block ?? 0)); if (list.length) { yield* counter(list); return } }
        yield facing(last && more(foe) ? last : next || c.rut); continue
      }
      if (now < then && me.free) { const list = openings(Math.max(0, then - now - 6), next); if (list.length && r() < .2) { yield* counter(list); return } yield facing(next); continue }          // the hole in their string
      if (me.state === 'rise' || me.state === 'land') { yield facing(c.rut); continue }
      if (!me.free) return
      // they lie on the floor or get up: be there, with the guard up
      if (LYING.includes(c.seen.state)) { if (c.gap < 1.3 || (c.seen.state === 'rise' && c.seen.f + c.late > RISE - 12)) there = true; yield there ? facing(c.rut) : tidy(c.fwd); continue }
      there = false
      const t = due(), far = move(foe, c.rut).hits.length ? range(foe, me, c.rut) : 1.1, list = calm > 0 ? [] : openings(t); if (list.length) { yield* counter(list); return }
      if (c.danger?.shot && c.danger.t < 12 || (t < 10 && (c.gap < far + .15 || far < 1.2 || (c.any && c.gap < 3)))) up = now + 8
      yield now < up ? facing(c.rut) : tidy(c.gap > far + .3 || (c.gap > far - .2 && (close || c.any)) ? c.fwd : facing(c.rut) & IN.D ? facing(c.rut) : 0)
    }
  }
  // two taps the same way are a dash, and it did not mean one
  const tidy = (k) => ((k & 3) && (k & 3) !== (c.me.input & 3) && now - tapped[k & 3] < 15 ? k & ~3 : k)

  // is something on its way that could hit me? level: how to block it. A blow is known from what was seen c.late steps ago, a blade once it has flown for c.late steps
  function threat(s) {
    const { me, foe, m } = c, d = s.state === 'attack' ? move(foe, s.id) : null, age = s.f + c.late
    for (const h of m.shots) if (h.side !== me.side && h.t > c.late && (h.x - me.x) * h.dir < .2) { const far = Math.abs(h.x - me.x) - (m.meets ? skin(me) : me.d.wide), t = far / h.v * 60; if (t < 34) return { key: 'shot' + h.id, level: h.level || 'mid', shot: h, far, t } }
    if (d && !d.grab) { const last = d.hits.at(-1)?.to ?? 0; if (age < last + 4 && c.gap < range(foe, me, s.id) + .3) return { key: s.count, level: d.hits.find((h) => h.to >= age)?.level || d.hits.at(-1).level, id: s.id, t: (d.hits[0]?.from ?? 0) - age } }
    if ((s.state === 'jump' || (d && d.air)) && foe.y > 0 && c.gap < 2.6 && (s.vx * (me.x - s.x) > 0 || c.gap < 1)) return { key: 'air' + s.count, level: 'over', air: true, t: 9 }
    return null
  }

  // a high blow goes over somebody who is low
  const over = (id, low) => low && c.foe.d.low < (move(c.me, id).hits[0]?.box[1] ?? 0) + .05

  // ---- plans: each step gives the buttons to hold
  function* rest(n, k = 0) { while (n-- > 0) yield k }
  // presses a move until it comes out
  function* press(id) { const { me } = c; for (let i = 0; i < 14; i++) { if (me.id === id) return true; const k = keys(id); yield i % 3 === 0 ? k : k & 15 } return me.id === id }
  // waits for the blow to land: 'hit', 'block' or nothing
  function* lands(id) { const { me } = c, d = me.d.moves[id], end = Math.max(d.hits.at(-1)?.to ?? 0, d.at?.[1] ?? 0) + 1; while (me.id === id && !me.landed && me.f <= end) yield d.air ? c.fwd : 0; return me.id === id || me.landed ? me.landed : false }
  function* strike(id, spacing) {
    if (spacing) yield* walkTo(range(c.me, c.foe, id) - .12, 26)
    if (!(yield* press(id))) return
    const got = yield* lands(id); if (got === 'hit') yield* combo(id); else if (got === 'block') yield* pressure(id)
    while (c.me.state === 'attack' || c.me.state === 'land') yield c.back
  }
  function* walkTo(d, most = 60) { while (most-- > 0 && c.gap > d) { if (c.danger && guards) return; yield c.fwd } }
  // a landed blow goes on with a route it knows
  function* combo(from, floor = c.me.y > 0) {
    const { me, foe } = c, all = (ROUTES[me.who][from] || []).filter(([l, bars]) => l <= Z.route && bars <= me.meter && (!bars || r() < Z.fire * .55)), rich = all.filter((x) => x[1]), list = rich.length ? rich : all, best = list.filter((x) => x[0] >= Z.route - 1), pool = best.length ? best : list
    const line = pool.length ? pool[Math.floor(r() * pool.length)][2] : ''; let route = ((c.m?.meets && SHORTER[line]) || line).split(' ').filter(Boolean)
    const super1 = me.meter >= 3 && !floor && r() < Z.fire && (foe.hp < 330 || r() < .4)
    if (super1) route = route.slice(0, from === 'A' || from === 'dA' ? 1 : 0).concat('T')
    yield* follow(route)
  }
  function* follow(route) {
    const { me } = c
    for (const id of route) {
      if (r() < Z.drop) { yield* rest(between(6, 14)); return }
      if (id === '^') { for (let i = 0; i < 20 && me.state === 'attack'; i++) yield IN.U; if (me.state !== 'squat') return; while (me.state === 'squat') yield 0; continue }
      if (!(yield* press(id))) return
      if ((yield* lands(id)) !== 'hit') return
    }
  }
  // the other one blocked: stop, trick them, or grab
  function* pressure(from) {
    const { me } = c, d = me.d.moves[from], light = from === 'A' || from === 'dA'
    if (d.air) { while (me.y > 0 || me.state === 'land') yield 0; const k = r(); yield* k < .35 ? strike(habit.crouch > .5 ? 'A' : 'dA') : k < .6 ? grab(hands()) : rest(6, c.back); return }
    if (r() > Z.confirm) { const [, , route] = (ROUTES[me.who][from] || [])[0] || [0, 0, '']; for (const id of route.split(' ').filter((x) => x && x !== '^')) { if (!(yield* press(id))) return; if (!(yield* lands(id))) return } return }          // low levels just go on pressing
    const k = r()
    if (light && k < .34) { while (me.state === 'attack') yield 0; yield* grab(hands()); return }
    if (light && k < .62) { const id = r() < .5 || !d.chain.includes('dB') ? 'B' : 'dB'; if ((yield* press(id)) && (yield* lands(id)) === 'hit') yield* combo(id); return }
    if (!d.special && k > .82 && me.who === 'sable') { if (yield* press('S')) while (me.state === 'attack') yield 0; return }
    if (!d.special && k > .9 && me.who === 'mako') { if (yield* press('S')) yield* lands('S'); return }
  }
  const hands = () => (c.me.who === 'mako' && r() < Z.confirm * .55 ? 'fG' : 'G')
  function* grab(id) {
    if (now < again) return yield* strike(r() < .5 ? 'A' : 'dA')
    yield* walkTo(range(c.me, c.foe, id) - .1, 34)
    if (yield* press(id)) {
      // Leave a playable gap even after a long throw scene by a grab specialist.
      again = now + Math.max(150, Z.calm / (S.throw ?? 1))
      while (c.me.state === 'attack') yield 0
    }
  }
  function* dash() { const { me } = c; yield c.fwd; yield 0; yield c.fwd; let n = 0; while (me.state === 'dash' && n++ < me.d.dashF - 5) yield 0; const k = r(); yield* c.gap < 1.5 && k < .35 ? grab(hands()) : c.gap < 1.9 && k < .8 ? strike(k < .55 ? 'A' : habit.crouch < .4 ? 'dA' : 'B') : rest(5, c.back) }
  function* jump(dir = c.fwd) {
    const { me, foe } = c; for (let i = 0; i < 8 && me.y <= 0; i++) yield IN.U | dir; if (me.y <= 0) return
    // it goes by what it saw some steps ago: who ducks at the last moment still gets out of the way of a kick
    const id = me.who === 'mako' ? (r() < .5 && !c.seen.low ? 'jB' : 'jC') : r() < .45 ? 'jB' : r() < .6 ? 'jC' : r() < .5 ? 'jA' : 'jS'
    const h = me.d.moves[id].hits[0], wait = (h.from + 1) / 60, there = () => me.y + me.vy * wait - me.d.gravity * wait * wait / 2 + h.box[1]                // how high the foot will be when the blow comes out
    while (me.y > 0 && !(me.vy < 1.2 && c.gap < 1.45 && there() < (c.seen.low ? foe.d.low : foe.d.tall) - .06)) yield 0
    const swing = me.y > 0 && me.state === 'jump' && dir === c.fwd
    let got
    if (swing) {
      if (!(yield* press(id))) return
      got = yield* lands(id)
      if (got === 'hit' && r() < .6 && ROUTES[me.who][id].length) yield* combo(id)
    }
    while (me.y > 0 || me.state === 'land') yield 0
    if (got === 'hit' && foe.state !== 'float') yield* strike(me.who === 'mako' ? 'A' : 'B')
    else if (got === 'block') yield* pressure('jA')
    else if (!got && style === 'air' && step === 4) yield* rest(12)
    else if (!swing) yield* grab('G')
  }
  // a blade comes flying: jump over it, or run him through it
  function* through() {
    const { me } = c; if (me.who === 'mako' && c.gap > 1.5 && c.gap < 3.3 && r() < .5) { yield* strike('fS'); return }
    // the leap must be high enough when they meet
    for (let i = 0; i < 40 && c.danger?.shot; i++) { const meet = c.danger.far / (c.danger.shot.v + me.d.drift) * 60; if (meet < 12) return yield* shield(); if (meet < 17) return yield* jump(c.fwd); yield c.fwd }
  }
  // walks on, blocks it at the last moment, walks on
  function* shield() { for (let i = 0; i < 60 && (c.danger?.shot || c.me.state === 'guard'); i++) yield !c.danger?.shot || c.danger.t < 11 ? c.back | (c.danger?.level === 'low' ? IN.D : 0) : c.fwd }
  function* shoot(id) { if (r() < .5) yield* rest(between(2, 12), 0); if (yield* press(c.me.meter > 1.8 && r() < Z.fire * .25 && id === 'S' ? 'S+' : id)) { yield* lands(id); while (c.me.state === 'attack') yield c.back } }
  // no plan for a moment. In reach of the other one a person rather blocks
  function* ready(n) {
    const near = c.gap < 2.5, k = near && r() < Z.guard + .08 ? c.back | (r() < .5 + habit.low * .6 - habit.jump * .5 ? IN.D : 0) : near || r() < .6 ? 0 : c.fwd
    while (n-- > 0) { if (c.me.state === 'guard') { yield* guard(); return } const d = c.danger; yield k & c.back && d ? c.back | (d.level === 'low' || (d.level !== 'over' && k & IN.D) ? IN.D : 0) : k }
  }
  // steps in and out of reach, the way people do while they think
  function* hover() { for (let i = between(1, 3); i > 0; i--) { yield* rest(between(7, 16), c.gap > 1.8 ? c.fwd : c.back); yield* rest(between(3, 9), r() < .4 ? c.back | IN.D : c.back) } }
  function* back() { if (r() < .4) { yield c.back; yield 0; yield c.back; while (c.me.state === 'backdash') yield 0 } else yield* rest(between(12, 26), c.back) }
  // blocks and waits for a mistake
  function* wait() { let n = between(14, 40); while (n-- > 0 || c.danger) { if (c.me.state === 'guard') { yield* guard(); return } yield c.back | (lowNow() ? IN.D : 0); if (n < -60) return } }

  const lowNow = () => { const d = c.danger; if (d) return d.level === 'low' || (d.level !== 'over' && r() < .5); return habit.low > .22 || c.gap < 1.4 }
  // holds away from the danger until it is over, then answers
  function* guard() {
    const { me, foe } = c; let calm = 0, low = lowNow(), last = null, sure = false, count = -1
    const right = r() < .55 + Z.guard * .45          // reads high and low correctly
    while (calm < 5) {
      const d = c.danger; if (d) low = right ? (d.level === 'low' ? true : d.level === 'over' ? false : low) : low
      if (me.state === 'guard') {
        calm = 0
        if (me.count !== count) { count = me.count; last = foe.state === 'attack' ? foe.id : null; sure = r() < Z.punish; if (now - blocked < 30) learnt(true); blocked = now }
        if (me.stun <= 3 && last && sure && !more(foe)) { const id = answer(last) || turn(last); if (id) { yield* id === 'G' ? grab('G') : strike(id); return } }
        if (me.stun === 4 && me.meter >= 1 && r() < Z.fire * .035) { yield IN.T; yield* rest(20, 0); return }
      } else calm = d ? 0 : calm + 1
      if (me.state === 'hit' || me.y > 0) return
      yield c.back | (low ? IN.D : 0)
    }
    // the turn may be mine now
    if (c.gap < 1.4 && r() < .5 - c.wild * 1.2) yield* r() < .5 ? strike(r() < .5 ? 'A' : 'dA') : r() < .5 ? grab('G') : back()
  }
  const more = (foe) => foe.def && foe.hitDone < foe.def.hits.length          // the move they are in has another blow
  const learnt = (on) => { habit.on += ((on ? 1 : 0) - habit.on) * (.1 + .15 * Z.learn) }          // do they go on after a blocked blow?
  // the best thing that is fast enough and long enough after a blocked move
  function answer(id) {
    const { me, foe } = c, open = -(data(foe, id).block ?? 0), low = move(foe, id).low || c.seen.low, can = (n) => data(me, n).start < open && range(me, foe, n) > c.gap + .05 && !over(n, low)
    if (me.meter >= 3 && open > 14 && can('T') && r() < Z.fire * .5) return 'T'
    for (const n of me.who === 'mako' ? ['C', 'dC', 'B', 'fS', 'G', 'A', 'dA'] : ['C', 'dC', 'B', 'fS', 'dB', 'A', 'dA']) if (n === 'G' ? open > 8 && c.gap < (c.m?.meets ? range(me, foe, 'G') - .05 : 1.15) : can(n)) return n
    return null
  }
  // nothing is open, but the next word is mine: what comes out before their quickest blow, and reaches
  function turn(id) {
    const { me, foe } = c, plus = -(data(foe, id).block ?? 0), quick = data(foe, 'A').start; if (plus < 1) return null
    if (move(foe, id).chain?.length && r() < habit.on * (.4 + .5 * Z.learn)) return null          // they mostly go on after this one: better keep blocking
    const list = (me.who === 'mako' ? ['B', 'A', 'dA', 'fS', 'dB'] : ['B', 'A', 'dA', 'dB', 'C']).filter((n) => data(me, n).start < plus + quick && range(me, foe, n) > c.gap + .04 && !over(n, move(foe, id).low || c.seen.low))
    if (c.gap < range(me, foe, 'G') - .05 && r() < .2 + habit.block * .4) return 'G'
    return list.length ? list[Math.floor(r() * Math.min(2, list.length))] : null
  }
  // the other one is in the air and comes closer
  function* antiAir() {
    const { me, foe } = c, id = me.who === 'mako' ? (r() < .7 ? 'dC' : 'A') : r() < .55 ? 'dC' : r() < .8 ? 'dS' : 'A', d = data(me, id).start
    for (let i = 0; i < 34 && foe.y > 0; i++) {
      const t = d / 60, x = Math.abs(foe.x + foe.vx * t - me.x), y = foe.y + foe.vy * t - 8.8 * t * t
      if (x < range(me, foe, id) - .1 && y < 1.5 && y > .1 && foe.vy < 2) { yield* strike(id); return }
      yield y < .1 ? c.back : 0
    }
    yield* rest(6, c.back)
  }

  function choose() {
    const { me, foe } = c, s = c.seen
    // they lie on the floor: walk up and be there when they rise
    if (s.state === 'down' || s.state === 'rise') { const k = r(); return k < .22 ? ['wait', wait()] : k < .4 ? ['shoot', shoot(me.who === 'mako' ? 'dS' : 'S')] : ['meaty', meaty()] }
    if ((s.state === 'attack' || s.state === 'land') && foe.y <= 0 && r() < Z.punish) {
      const d = s.id && move(foe, s.id), left = d ? d.total - s.f - c.late : s.lag - s.f - c.late, past = !d || s.f + c.late > (d.hits.at(-1)?.to ?? d.at?.[1] ?? 0)
      if (past && left > 4) for (const id of me.who === 'mako' ? ['C', 'fS', 'B', 'dB', 'A'] : ['C', 'B', 'dB', 'fS', 'A']) if (data(me, id).start < left + 2 && range(me, foe, id) > c.gap + .04 && !over(id, d?.low || s.low)) return ['punish' + id, strike(id)]
    }
    // somebody walks in: put a long blow where they are going to be
    if ((s.state === 'walk' || s.state === 'dash') && s.vx * (me.x - s.x) > 0 && r() < Z.air * .55) {
      const near = (n) => c.gap - Math.abs(s.vx) * data(me, n).start / 60, id = (me.who === 'mako' ? ['B', 'S', 'C'] : ['B', 'C', 'dB']).filter((n) => near(n) < range(me, foe, n) - .06 && c.gap > range(me, foe, n) - .45)[0]
      if (id) return ['stop' + id, strike(id)]
    }
    // A player who repeatedly stands to block invites a sweep. A low guard
    // invites an overhead. Use remembered blocks, never their current buttons.
    const defending = Math.max(0, habit.block - .42) * Z.learn
    const clock = step >= 3 ? urgency(c.m, me, foe) : 0
    const list = [], slower = data(me, 'A').start > data(foe, 'A').start; let sum = 0          // slower: against somebody who never stops pressing only blocking helps
    for (const [plan, w, a, b, id] of PLAY[me.who]) {
      if (c.gap < a || c.gap > b) continue
      let v = w * (S[plan] ?? 1) * (works[plan + (id || '')] ?? 1)
      if (plan === 'throw') v *= now < again ? 0 : (.5 + habit.block * 1.6) * (id === 'fG' ? Z.confirm * 1.4 : 1); if (plan === 'jump') v *= c.wall < .8 ? 1.8 : 1
      if (id === 'dA' || id === 'dB') v *= 1.35 - habit.crouch * .7; if (id === 'C' && me.who === 'mako') v *= .5 + habit.crouch * 1.3
      if (plan === 'back' && c.wall < 1) v *= .1; if (c.gap > 1.8 && (plan === 'shoot' || plan === 'hover' || plan === 'back' || plan === 'wait')) v *= Math.max(.1, 1 - habit.shoot * 1.3 * Z.learn);          // no use staying away from somebody who shoots
      if (plan === 'wait' && c.gap < 2) v *= 1 + c.wild * 14; if (c.gap < 1.9 && (slower ? plan === 'strike' || plan === 'throw' || plan === 'dash' : plan === 'strike' && data(me, id).start > 7)) v *= Math.max(slower ? .08 : .15, 1 - c.wild * (slower ? 2.6 : 2)); if (plan === 'wait' || plan === 'hover') v *= 1.25 - Z.confirm * .4
      if (defending > 0) {
        if (id === 'dA' || id === 'dB') v *= 1 + defending * (1 - habit.crouch) * 6
        if (plan === 'jump' || (id === 'C' && me.who === 'mako')) v *= 1 + defending * habit.crouch * 5
      }
      if (clock) {
        if (plan === 'wait' || plan === 'hover' || plan === 'back') v *= 1 - .94 * clock
        else if (plan === 'dash' || plan === 'walk' || plan === 'jump') v *= 1 + .85 * clock
        else if (plan === 'strike') v *= 1 + .5 * clock
      }
      list.push([sum += v, plan, id])
    }
    const k = r() * sum, [, p, id] = list.find((x) => x[0] >= k) || [0, 'walk']
    return [p + (id || ''), p === 'walk' ? walkIn() : p === 'dash' ? dash() : p === 'shoot' ? shoot(id) : p === 'jump' ? jump() : p === 'strike' ? strike(id, true) : p === 'throw' ? grab(id) : p === 'back' ? back() : p === 'hover' ? hover() : wait()]
  }
  function* walkIn() { yield* walkTo(1.55 + r() * .5, between(16, 60)) }
  function* meaty() { yield* walkTo(1.25, 60); while (c.seen.state === 'down') yield 0; const k = r(); yield* rest(between(RISE - 20, RISE - 10), c.back); yield* k < .3 ? grab(hands()) : k < .55 ? strike('dA') : k < .8 ? strike('B') : wait() }

  // ---- what worked is done more, what was punished is done less
  function judge() { if (!start) return; const { me, foe } = c, won = start.foe - foe.hp - (start.me - me.hp), k = name; works[k] = Math.max(.3, Math.min(2.2, (works[k] ?? 1) * (won > 25 ? 1 + .22 * Z.learn : won < -25 ? 1 - .35 * Z.learn : 1))); for (const q in works) works[q] += (1 - works[q]) * .015; start = null }
  const take = (n, g, knows = false) => { judge(); name = n; plan = g; wise = knows; start = { me: c.me.hp, foe: c.foe.hp } }

  // m: the match. Without it the two fight on with nothing flying between them
  function read(me, foe, m = OPEN) {
    look(me, foe, m)
    if (m.phase === 'daze') { if (m.winner !== me.side) return 0; think ??= between(50, 150); return m.p > think ? (r() < .5 ? IN.X : IN.Y) : 0 }
    if (m.phase !== 'fight') { plan = null; start = null; up = think = null; return 0 }
    // held: tear loose, if it saw it coming
    if (me.state === 'held') { loose ??= r() < Z.tech + habit.throw * .3 ? between(2, 8) : 99; plan = null; return loose-- === 0 ? IN.G : 0 }
    loose = null
    if (me.state === 'hit') {
      // Decide once per impact. Toggling back every frame during hitstop
      // can buffer an accidental backdash on the very first free step.
      plan = null
      if (hurt !== me.count) {
        hurt = me.count
        cover = wit() ? facing(goes(foe.id || c.rut) || c.rut) : r() < Z.guard + .1 ? c.back | (habit.low > .3 || me.crouched ? IN.D : 0) : 0
      }
      return cover
    }
    if (me.state === 'float' || me.state === 'wall' || me.state === 'cinema') { plan = null; return 0 }
    if (me.state === 'down') { up ??= r() < .4 ? IN.U : r() < .3 ? IN.D : 0; plan = null; return up }
    if (me.state === 'rise') { up = null; if (me.f < RISE - 9) return c.back; if (!plan) { if (wit()) take('outwit', outwit(), true); else take('rise', getUp()) } }
    else if (me.free || me.state === 'guard') {
      const d = c.danger
      if (d && d.key !== judged && !(wise && !d.air && !d.shot)) {
        judged = d.key; const p = Math.min(.97, d.air ? Z.guard : Z.guard + (met[d.id] || 0) * .02 + c.wild * .5)
        guards = r() < p || wit()
        if (d.air && !d.shot && r() < Z.air + habit.jump * .4 * Z.learn && me.free) { take('air', antiAir()) }
        else if (d.shot && me.free) { if (c.gap > 1.4 && r() < (.3 + habit.shoot) * Z.air * 1.3) take('through', through()); else if (guards) take('shield', shield()) }
        else if (guards && !(plan && name === 'guard')) take('guard', guard())
      }
      if (me.state === 'guard' && !wise && c.rut && braced !== me.count) { braced = me.count; if (wit()) take('outwit', outwit(), true) }          // once for each block, or everybody would find it sooner or later
      if (me.state === 'guard' && !wise && name !== 'guard' && name !== 'wait' && name !== 'shield') take('guard', guard())
      if (blocked > 0 && now - blocked === 30) learnt(false)
    }
    for (let i = 0; i < 3; i++) {
      if (!plan) { if (wit()) take('outwit', outwit(), true); else { const [n, g] = choose(); take(n, g) } }
      const n = plan.next(); if (!n.done) return n.value | 0
      plan = null; judge()
      const k = between(Z.pause[0], Z.pause[1])
      if (name !== 'pause' && k > 1 && me.free) {
        const chase = step >= 3 ? Math.max(0, urgency(m, me, foe)) : 0
        if (wit()) take('pause', outwit(k >> 1), true); else take('pause', ready(Math.ceil(k * (1 - .8 * chase) * (c.rut ? .6 : 1))))
      }
    }
    return 0
  }
  // getting up: block, strike through, jump away or grab
  function* getUp() { const k = r() + c.wild * 1.6, hot = c.me.meter >= 1 && r() < Z.fire * .5; if (k < .14 + (hot ? .08 : 0)) { yield* press(hot ? 'dS+' : 'dS'); yield* rest(12) } else if (k < .26) yield* jump(r() < .5 ? c.back : c.fwd); else if (k < .36) yield* grab('G'); else if (k < .46) { yield c.back; yield 0; yield c.back } else yield* guard() }

  return { level: step, read, get plan() { return name } }
}
