// The first minutes: one short hint at a time with the keys drawn. It stays until it is done or closed, and each comes only once.
// What is needed right now goes before what is only next in line: who is being hit reads how to block, not how to walk.
import { BARS, IN } from '../sim/match.js'
import { plain } from '../ui/facts.js'

const { L, R, D } = IN
// the odd one of each fighter lies on back and special, and has its name in the table of the moves. Hers is there for who keeps the button down
const kept = (f) => f.d?.moves[f.d.moves.bS?.keep?.[1]], skill = (f) => (kept(f) || f.d?.moves.bS)?.name, named = (f) => (kept(f) ? 'Hold: ' : '') + plain(skill(f))
// k: how a button is called here, f: the fighter of the player, back, fwd: the ways as they lie right now
const LESSONS = [
  { id: 'walk', text: (k) => `[${k('L')}] [${k('R')}] Walk` },
  { id: 'strike', text: (k) => `[${k('A')}] Strike` },
  { id: 'string', text: (k, f) => (f.kit === 'ranger' ? `[${k('A')}] [${k('B')}] [${k('C')}] Jab · cross · hook` : `[${k('A')}] [${k('A')}] [${k('A')}] Keep hitting`) },
  { id: 'special', text: (k) => `[${k('S')}] Special` },
  { id: 'skill', has: skill, text: (k, f, back) => `[${k(back)}] + [${k('S')}] ${named(f)}` },
  { id: 'block', text: (k, f, back) => `[${k(back)}] Hold back to block` },
  { id: 'throw', text: (k, f, back, fwd, alone) => `[${k('G')}] ${alone ? 'Throw, up close' : 'Throw a blocker'}` },
  // these never come by themselves, only at their moment
  { id: 'low', late: true, text: (k, f, back) => `[${k('D')}] + [${k(back)}] Block low blows` },
  { id: 'tech', late: true, text: (k) => `[${k('G')}] Break free when grabbed` },
  { id: 'close', late: true, text: (k, f, back, fwd) => `[${k(fwd)}] Too far, step closer` },
  { id: 'super', late: true, has: (f) => f.d?.moves.T?.name, text: (k, f) => `[${k('T')}] Super: ${plain(f.d.moves.T.name)}` },
]
const lesson = (id) => LESSONS.find((l) => l.id === id)
// with a partner who does not attack by himself: what can be learned there. The combos come after it
const PRACTICE = ['walk', 'strike', 'special', 'skill', 'throw', 'super'].map(lesson)
// the first keys, for the loading picture: the words of the lessons, for somebody who will start on the left. What is understood does not come again
export const opening = ({ label, memory }) => (memory.settings.hints ? ['walk', 'strike', 'block'].filter((id) => !memory.data.taught.includes(id)).map((id) => lesson(id).text(label, null, 'L')) : [])
const WAITS = 6, SOON = 3, ROOM = .45          // seconds a need waits for its turn, seconds in which two blows count as a beating, metres beyond the reach of a blow

// whether the blow of this event has to be blocked low. `def` is the one move this fighter is doing at this moment, and `level` of an event only says where it met the body. A shot flies on after its move, so it says nothing
const goesLow = (f, e) => { const d = e.move === 'shot' ? null : f.def; return !!d && d.hits.some((h) => h.level === 'low') }
// whether this one holds back standing up, whether a blow starts where it cannot reach
const stands = (f) => !!(f.input & (f.face > 0 ? L : R)) && !(f.input & D)
const tooFar = (f, foe) => Math.abs(foe.x - f.x) > f.def.hits[0].box[2] + ROOM

// Two people at one screen learn independently. Nothing here goes into the solo lessons or the next match.
export function createCorners(match, input, show) {
  const seats = [0, 1].map(() => ({ left: new Set(['walk', 'block', 'strike', 'special', 'throw']), shown: 0 }))
  const live = () => match.round === 1 && match.phase === 'fight'
  function draw(side, visible) {
    const seat = seats[side], { left } = seat
    if (!visible || !left.size) {
      if (seat.shown) { seat.shown = 0; show(side, []) }
      return
    }
    const device = input.deviceFor(side), face = match.f[side].face
    if (seat.shown === left.size && seat.device === device && (seat.face === face || !left.has('block'))) return
    seat.shown = left.size; seat.device = device; seat.face = face
    const key = (a) => input.label(side, a, device), rows = []
    if (left.has('walk')) rows.push({ id: 'walk', keys: [key('L'), key('R')] })
    if (left.has('block')) rows.push({ id: 'block', keys: [key(face > 0 ? 'L' : 'R')] })
    if (left.has('strike')) rows.push({ id: 'strike', keys: [key('A')] })
    if (left.has('special')) rows.push({ id: 'special', keys: [key('S')] })
    if (left.has('throw')) rows.push({ id: 'throw', keys: [key('G')] })
    show(side, rows)
  }
  return {
    step() {
      if (!live()) return
      for (let i = 0; i < 2; i++) if (match.f[i].state === 'walk') seats[i].left.delete('walk')
    },
    hear(name, e) {
      if (!live() || !seats[e.side]) return
      const { left } = seats[e.side]
      if (name === 'block' || (name === 'parry' && !e.tech)) left.delete('block')
      if (name === 'throw') left.delete('throw')
      if (name === 'swing') {
        const f = match.f[e.side], move = f.def
        if (move?.super || f.press === 'T') return
        if (e.special) left.delete('special')
        else if (move && !move.grab) left.delete('strike')
      }
    },
    update(on) {
      const visible = on && live() && !match.cinema
      draw(0, visible); draw(1, visible)
    },
  }
}

// say(text): shows a hint, an empty text takes it away
export function createHints({ say, label, memory }) {
  let now = null, on = false, alone = false, walked = 0, wait = 0, shown = '', match = null, time = 0, beaten = -9, stopped = [], wide = 0, blocks = 0, needs = new Map(); const { data, settings } = memory, known = (id) => data.taught.includes(id)
  const learn = (id) => { needs.delete(id); if (known(id)) return; data.taught.push(id); memory.save(); if (now?.id === id) { now = null; wait = .9 } }
  const show = (text) => { if (text !== shown) { shown = text; say(text) } }
  const next = (f) => (alone ? PRACTICE : LESSONS).find((l) => (alone || !l.late) && !known(l.id) && (!l.has || l.has(f))) || null
  const need = (id) => { if ((!alone || id === 'close') && !known(id) && now?.id !== id) needs.set(id, time + WAITS) }
  const calm = () => { now = null; needs.clear(); beaten = -9; stopped = []; wide = 0 }
  return {
    // while a fight against the computer runs, or 'practice'
    get on() { return on }, set on(v) { on = !!v && settings.hints; alone = v === 'practice'; calm(); if (!on) show(''); else wait = 1.2 },
    // whether this fighter still has something to learn in the practice before the combos
    basics: (f) => on && alone && settings.hints && !!next(f),
    get left() { return LESSONS.filter((l) => !known(l.id)).length },
    close() { if (now) learn(now.id) },
    // for what is told somewhere else: whether the player still needs it, and that it is done
    wants: (id) => settings.hints && !known(id), done: learn,
    // from the start again, from the settings or the pause screen
    again() { data.taught.length = 0; memory.save(); calm(); walked = blocks = 0; wait = .5 },
    // what happened. side 0 is the player
    hear(name, e) {
      if (!on || !match) return; const [me, foe] = match.f
      if (name === 'hit' && e.by === 0 && !e.armor) { stopped = []; wide = 0; learn('strike'); if (now?.id === 'close') learn('close'); if (e.combo >= 3) learn('string') }
      if (name === 'hit' && e.side === 0 && e.dmg && !e.armor) {
        if (goesLow(foe, e) && stands(me)) need('low'); if (time - beaten < SOON) need('block'); beaten = time
      }
      if (name === 'block' && e.side === 0) { blocks++; if (goesLow(foe, e)) learn('low'); if (now?.id === 'block' || blocks >= 4) learn('block') }
      if (name === 'block' && e.side === 1) { wide = 0; stopped = stopped.filter((t) => time - t < SOON); if (stopped.push(time) > 1) need('throw') }
      if (name === 'throw') e.side === 0 ? learn('throw') : need('tech')
      if (name === 'parry' && e.tech && e.side === 0) learn('tech')
      if (name === 'super' && e.side === 0) learn('super')
      if (name === 'grow' && e.side === 0) learn('skill')
      if (name === 'swing' && e.side === 0) {
        if (/^bS/.test(me.id)) { if (!me.def?.keep) learn('skill') } else if (e.special) learn('special')
        else if (me.def?.hits.length && foe) { wide = tooFar(me, foe) ? wide + 1 : 0; if (wide > 2) need('close') }
      }
    },
    // away: a menu is open
    update(real, m, away = false) {
      match = m; if (!on) return; const f = m.f[0]; if (away) { show(''); return }
      if (m.phase !== 'fight') { if (now?.late) now = null; show(''); return }          // what waits for its moment waits for the next one after the round
      time += real; if (f.state === 'walk') { walked += real; if (walked > .35) learn('walk') } if (f.meter >= BARS) need('super')
      for (const [id, until] of needs) if (time > until) needs.delete(id)
      const urgent = !(now && now.urgent) && [...needs.keys()].map(lesson).find((l) => !l.has || l.has(f)); if (urgent) { needs.delete(urgent.id); now = { ...urgent, urgent: true }; wait = 0 }
      if (wait > 0) { wait -= real; show(''); return }
      now ||= next(f)
      const [back, fwd] = f.face > 0 ? ['L', 'R'] : ['R', 'L']; show(now ? now.text(label, f, back, fwd, alone) : '')
    },
  }
}

// What would have helped most in a fight that was lost: what to press, and the number it comes from. Counts one fight of the player (side 0) against the computer.
// share: how much of the lost health went that way, or how much it weighs when it cost none
// The tip is for the next try. There the player stands on the left again, so back is always the left key here, whichever way they looked at the end
const TIPS = [
  { id: 'open', n: (c) => c.open.n, share: (c) => c.open.part, text: (k) => `[${k('L')}] Hold back to block`, why: (c) => `You blocked ${c.blocked} of ${c.met} attacks` },
  { id: 'low', n: (c) => c.low.n, share: (c) => c.low.part, text: (k) => `[${k('D')}] + [${k('L')}] Crouch to block low blows`, why: (c) => `${c.low.n} low blows got under your guard` },
  { id: 'grab', n: (c) => c.thrown, share: (c) => c.grab.part, text: (k) => `[${k('G')}] Break free when grabbed`, why: (c) => `${c.foe} threw you ${c.thrown} times` },
  { id: 'shot', n: (c) => c.shot.n, share: (c) => c.shot.part, text: (k) => `[${k('U')}] Jump over shots`, why: (c) => `${c.shot.n} shots hit you` },
  { id: 'busy', n: (c) => c.busy.n, share: (c) => c.busy.part, text: (k) => `[${k('L')}] Block first, then strike`, why: (c) => `${c.busy.n} attacks hit you while you struck` },
  { id: 'air', n: (c) => c.air.n, share: (c) => c.air.part, text: (k) => `[${k('L')}] Jump less, block more`, why: (c) => `${c.air.n} attacks hit you in the air` },
  { id: 'wall', n: (c) => c.walls - 2, share: (c) => .15 + .5 * c.walls / (c.walls + c.landed), text: (k) => `[${k('G')}] Throw a blocker`, why: (c) => `${c.foe} blocked ${c.walls} of your ${c.walls + c.landed} attacks` },
  { id: 'far', n: (c) => c.wide - 3, share: (c) => .15 + .5 * c.wide / c.struck, text: (k) => `[${k('R')}] Step closer, then strike`, why: (c) => `${c.wide} of your ${c.struck} attacks were too far away` },
  { id: 'full', n: (c) => c.full - 3, share: () => .4, text: (k, f) => `[${k('T')}] Super: ${plain(f.d.moves.T.name)}`, why: (c) => `Your meter was full for ${Math.round(c.full)} seconds` },
  { id: 'skill', n: (c) => (c.skills ? 0 : 2), share: () => .2, has: skill, text: (k, f) => `[${k('L')}] + [${k('S')}] ${named(f)}`, why: () => 'You did not use it in this fight' },
]
export function createAdvice({ label }) {
  let c = null, m = null, last = '', cause = null
  return {
    start(match = null) { m = match; cause = null; c = m && { blocked: 0, thrown: 0, walls: 0, landed: 0, wide: 0, struck: 0, full: 0, supers: 0, skills: 0, ...Object.fromEntries(['open', 'low', 'grab', 'shot', 'busy', 'air', 'super'].map((n) => [n, { n: 0, dmg: 0 }])) } },
    hear(name, e) {
      if (!c || m.phase !== 'fight') return; const [me, foe] = m.f
      if (name === 'hit' && e.side === 0 && !e.armor) {
        // only the first blow of a string could have been blocked, the others belong to it
        if (/G$/.test(e.move || '')) cause = 'grab'; else if (e.scene) cause = foe.def?.super || cause === 'super' ? 'super' : 'grab'
        else if (e.opener) cause = 'super'; else if (!(e.combo > 1) || !cause) { cause = e.move === 'shot' ? 'shot' : goesLow(foe, e) && stands(me) ? 'low' : e.counter || e.punish ? 'busy' : e.air ? 'air' : 'open'; c[cause].n++ }
        c[cause].dmg += e.dmg
      }
      if (name === 'hit' && e.side === 1 && !e.scene && !(e.combo > 1)) c.landed++
      if (name === 'block') e.side === 0 ? c.blocked++ : c.walls++
      if (name === 'throw' && e.side === 1) c.thrown++
      if (name === 'super' && e.side === 0) c.supers++; if (name === 'super' && e.side === 1) cause = 'super'
      if (name === 'grow' && e.side === 0) c.skills++
      if (name === 'swing' && e.side === 0) { if (/^bS/.test(me.id) && !me.def?.keep) c.skills++; if (!e.special && !me.def.grab && me.def.hits.length) { c.struck++; if (tooFar(me, foe)) c.wide++ } }
    },
    update(real) { if (c && m.phase === 'fight' && !c.supers && m.f[0].meter >= BARS) c.full += real },
    // foe: the name of the other one. The same advice twice in a row counts for less, somebody who read it already knows it
    tell(foe) {
      if (!c) return null; const f = m.f[0], sum = Object.values(c).reduce((n, x) => n + (x.dmg || 0), 0) || 1, all = { ...c, foe }; all.met = c.blocked; for (const n in c) if (c[n].dmg !== undefined) { all[n] = { ...c[n], part: c[n].dmg / sum }; if (n !== 'super' && n !== 'grab') all.met += c[n].n }
      const best = TIPS.filter((t) => t.n(all) > 1 && (!t.has || t.has(f))).map((t) => [t, t.share(all) * (t.id === last ? .4 : 1)]).sort((a, b) => b[1] - a[1])[0]?.[0]; if (!best) return null
      last = best.id; return { id: best.id, text: best.text(label, f), why: best.why(all) }
    },
  }
}
