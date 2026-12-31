// Hammering one button is no way up the ladder: the rivals catch on after a few repeats and hit back, and whoever plays with more than one button does not notice any of it.
// The seeds are fixed, so the answer is always the same.
import test from 'node:test'
import assert from 'node:assert/strict'
import { Match, IN } from '../src/sim/match.js'
import { createAI, LEVELS } from '../src/game/ai.js'
import { FREE_RULES, STYLE } from '../src/sim/moves.js'
import { against } from '../src/game/ladder.js'
import { MASHERS, bout, masher, mixed, table } from './mashers.js'
import { duel } from './duel.js'

const WHO = ['sable', 'mako'], other = (who) => (who === 'sable' ? 'mako' : 'sable'), HANDS = Object.keys(MASHERS), percent = (x) => Math.round(x * 100) + '%', caught = (ai) => /^(outwit|answer)/.test(ai.plan)
const cells = (hands, rungs, n, more) => WHO.flatMap((who) => hands.flatMap((hand) => rungs.map((rung) => ({ who, hand, rung, n, ...more })))), PEOPLE = ['computer 1', 'computer 2', 'mixed'], NEW = Object.keys(STYLE).filter((who) => !WHO.includes(who)), S = HANDS.filter((hand) => hand.startsWith('special')), T = HANDS.filter((hand) => hand.startsWith('fire'))
// everything is played at the same time, on four threads
const PLAN = { first: cells(HANDS, [0], 50), early: cells(HANDS, [1, 2], 50), late: cells(HANDS, [3, 4, 5, 6, 7], 16), blind: cells(['light', 'strong', 'heavy'], [0, 1, 2], 20, { alert: false }).filter((x) => x.who === 'mako' || x.hand === 'heavy'), kits: NEW.flatMap((who) => [...S, ...T].flatMap((hand) => [0, 1, 2, 3, 5, 7].map((rung) => ({ who, hand, rung, n: 40, foe: against(who, rung, Object.keys(STYLE)) })))), ball: NEW.flatMap((who) => S.flatMap((hand) => Object.keys(STYLE).filter((foe) => foe !== who).map((foe) => ({ who, hand, rung: 2, n: 20, foe })))), slow: ['sable', ...NEW].flatMap((who) => [0, 1, 2, 3, 4, 6].map((rung) => ({ who, hand: 'light, slowly', rung, n: rung ? 30 : 100, foe: against(who, rung, Object.keys(STYLE)) }))), now: cells(PEOPLE, [0, 1, 2], 40), before: cells(PEOPLE, [0, 1, 2], 40, { alert: false }) }
const all = table(Object.values(PLAN).flat(), 4), played = async (part) => { let at = 0; for (const [name, list] of Object.entries(PLAN)) { if (name === part) return (await all).slice(at, at + list.length).map((won, i) => ({ won, ...list[i] })); at += list.length } }
const most = (list, limit) => { for (const { won, who, hand, rung } of list) assert.ok(won <= limit, `${who}, ${hand}: wins ${percent(won)} against rung ${rung + 1}`) }

// the first rival is mild on purpose: most people press one button in their first minute, and somebody who never wins with it goes away. So about one in four gets through, a slow hand more often
test('one button wins the first fight about one time in four', async () => {
  const first = await played('first'), slow = (x) => x.hand.endsWith('slowly'); most(first.filter((x) => !slow(x)), .45); most(first.filter(slow), .58)
  for (const who of WHO) { const mine = first.filter((x) => x.who === who && !slow(x) && !x.hand.startsWith('low')), won = mine.reduce((sum, x) => sum + x.won, 0) / mine.length; assert.ok(won >= .13 && won <= .35, `${who} wins ${percent(won)}`) }
})
test('one button seldom beats the second and the third rival', async () => most(await played('early'), .2))
test('from the fourth rival on hammering is over', async () => {
  const late = await played('late'); most(late, .1)
  for (const who of WHO) for (const hand of HANDS) { const mine = late.filter((x) => x.who === who && x.hand === hand), won = mine.reduce((sum, x) => sum + x.won, 0) / mine.length; assert.ok(won <= .07, `${who}, ${hand}: ${percent(won)}`) }
})
test('nor do the special blows of the other four, whoever stands on the rung', async () => {
  const mine = await played('kits'); most(mine.filter((x) => x.rung === 0), .45); most(mine.filter((x) => x.rung > 0), .1); most(await played('ball'), .1)
})
// a slow hand on the light button: the easy string must not carry it on into the hard blows. Wren's went through five blows and won more than half of the first fights, Sable's through four and still won one in four on the fifth rung
test('nor does the light button pressed slowly, by any of them', async () => {
  const mine = await played('slow'), first = mine.filter((x) => x.rung === 0); most(first, .35); most(mine.filter((x) => x.rung > 0), .1)
})
// not with Sable's light and strong buttons: their strings end in a low kick, that alone is too little for the second rival
test('it is the catching on that does it: without it one button wins the first three fights', async () => { for (const { won, who, hand, rung } of await played('blind')) assert.ok(won >= .7, `${who}, ${hand}: ${percent(won)} against rung ${rung + 1}`) })
test('a beginner, and somebody who mixes blows, blocks and throws, win as often as without it', async () => {
  const [now, before] = [await played('now'), await played('before')]
  for (const [i, { won, who, hand, rung }] of now.entries()) assert.ok(Math.abs(won - before[i].won) <= .07, `${who}, ${hand}: ${percent(won)} against rung ${rung + 1}, ${percent(before[i].won)} without`)
  // and they do beat the early ones
  for (const { won, who, hand, rung } of now) if (hand === 'mixed') assert.ok(won >= [.85, .35, .1][rung], `${who} wins ${percent(won)} against rung ${rung + 1}`)
})
test('two computers fight the same fight with it and without it', () => {
  let changed = 0, n = 0
  for (const rules of [{}, FREE_RULES]) for (let level = 1; level <= 5; level++) for (let seed = 1; seed <= 10; seed++, n++) {
    const run = (alert) => { let sum = 7; duel({ who: WHO[seed % 2], level, seed: seed * 2 + 1, alert }, { who: other(WHO[seed % 2]), level, seed: seed * 7 + 3, alert }, { rules, watch: (m) => { for (const f of m.f) sum = (Math.imul(sum, 31) + Math.round(f.x * 1e4) + f.hp) | 0 } }); return sum }
    if (run(true) !== run(false)) changed++
  }
  assert.ok(changed <= n * .03, `${changed} of ${n} fights went another way`)
})
test('the weak ones catch on later, within some seconds, only the first one misses it on a bad day, and they answer with more than one thing', () => {
  // twelve fights each were too few to tell: over sixty the last one is one second quicker than the first, the fourth two and a half
  const when = [0, 3, 7].map((rung) => {
    let sum = 0, n = 0, missed = 0; for (const who of WHO) {
      const answers = new Set(); for (let seed = 1; seed <= 36; seed++) { let first = 0; bout({ hand: 'light, walking in', who, rung, seed }, (m, ai) => { if (caught(ai)) { first ||= m.tick; if (ai.plan !== 'outwit') answers.add(ai.plan) } }); if (first) { sum += first; n++ } else missed++ }
      assert.ok(answers.size >= 4, `against ${who} rung ${rung + 1} only knows ${[...answers]}`)
    }
    assert.ok(missed <= (rung ? 0 : 18), `rung ${rung + 1} never catches on in ${missed} of 72 fights`); return sum / n / 60
  })
  assert.ok(when[0] > when[1] + 1.5 && when[0] > when[2] + .5 && when[0] < 15, `after ${when.map((s) => s.toFixed(1))} seconds`)
})
test('it lets go as soon as the player does something else', () => {
  for (const who of WHO) for (const rung of [0, 3, 7]) {
    let during = 0, after = 0, n = 0
    for (let seed = 1; seed <= 8; seed++) {
      const hammer = masher(() => IN.A, { walk: true })(seed), plays = mixed(seed), hand = () => (me, foe, m) => (m.tick < 900 ? hammer : plays)(me, foe, m)
      bout({ hand, who, rung, seed }, (m, ai) => { if (m.phase !== 'fight') return; if (m.tick < 900) during += caught(ai); else if (m.tick >= 1080) { n++; after += caught(ai) } })
    }
    assert.ok(during > 0); assert.ok(after < n * .08, `${who}, rung ${rung + 1}: still ${percent(after / n)} of the time`)
  }
})
test('after a pause one more blow is only a blow, and it has to catch on again', () => {
  for (const who of WHO) for (let level = 1; level <= 5; level++) for (let seed = 1; seed <= 6; seed++) {
    const m = new Match(who, other(who), { send() {} }, { training: true }), ai = createAI({ seed, level }), hammer = masher(() => IN.A, { walk: true })(seed); m.start(1); m.fight()
    // hammers until it is caught, does nothing for one and a half seconds on its feet, then presses once
    let was = false, quiet = 0, pressed = 0; for (let i = 0; i < 6000 && pressed < 70; i++) {
      const [me, foe] = m.f, on = caught(ai); let key = 0
      if (!was) { was = on; key = hammer(me, foe, m) } else if (pressed || (quiet > 90 && me.free && !on)) { key = pressed++ < 3 ? IN.A : 0; assert.ok(!on, `${who}, level ${level}, seed ${seed}: one blow is enough`) } else if (me.free) quiet++
      m.step(key, ai.read(foe, me, m))
    }
    assert.ok(pressed, `${who}, level ${level}, seed ${seed}: never got to press`)
  }
})
test('strings that end or break off do not confuse it', () => {
  // whole matches against strings of one, two and three blows with breaks between them
  const LINES = [[IN.A, IN.A], [IN.B, IN.B], [IN.A, IN.S], [IN.A, IN.A, IN.A], [IN.C, IN.A], [IN.D | IN.A, IN.D | IN.B]]
  for (const who of WHO) for (let rung = 0; rung < 8; rung++) for (const [i, line] of LINES.entries()) { let at = 0; const hand = masher(() => (at++ % (line.length + 1) ? line[at % line.length] : 0), { walk: true }); assert.doesNotThrow(() => bout({ hand, who, rung, seed: rung * 7 + i + 1 }), `${who}, rung ${rung + 1}`) }
  // and by force: it blocks a blow and waits for the next one of the string, but something else touches its guard and nothing follows
  let broken = 0; for (const who of WHO) for (let level = 1; level <= 5; level++) for (let seed = 1; seed <= 6; seed++) {
    const m = new Match(who, other(who), { send() {} }, { training: true }), ai = createAI({ seed, level }), hammer = masher(() => IN.B, { walk: true })(seed); m.start(1); m.fight(); let count = -1, since = 0
    for (let i = 0; i < 2400; i++) {
      const [me, foe] = m.f; if (foe.count !== count) { count = foe.count; since = 0 }
      if (foe.state === 'guard' && ai.plan === 'outwit' && me.def?.next && ++since === 3) { foe.count++; foe.stun = 1; m.stop = 0; me.go('idle'); broken++ }
      m.step(hammer(me, foe, m), ai.read(foe, me, m))
    }
  }
  assert.ok(broken > 60, `only ${broken} strings broke off`)
})
test('that somebody stops hammering is seen only after the reaction time', () => {
  // two worlds with the same hammering from afar, in one of them it stops. The blade and the blow into the floor do not move the body, so nothing but the move itself tells. Who lies on the floor and presses gets up elsewhere, and that is seen
  const touched = (f) => ['hit', 'guard', 'float', 'held', 'wall'].includes(f.state); let seen = 0; for (const who of WHO) for (let level = 1; level <= 5; level++) for (let seed = 1; seed <= 24; seed++) {
    const world = () => { const m = new Match(other(who), who, { send() {} }, { training: true }), key = other(who) === 'mako' ? IN.D | IN.S : IN.S; m.start(1); m.fight(); return { m, hand: masher(() => key)(seed), ai: createAI({ seed, level }) } }, a = world(), b = world(), at = 600 + seed * 13
    let apart = -1, same = 0, knew = false
    for (let i = 0; i < at + 160; i++) {
      const [p, q] = [a.m.f[0], b.m.f[0]]; if (apart < 0 && (p.state !== q.state || p.f !== q.f)) apart = i
      const ka = a.ai.read(a.m.f[1], p, a.m), kb = b.ai.read(b.m.f[1], q, b.m), [mine, yours] = [a.m.f[1], b.m.f[1]]
      if (apart >= 0 && ([p, q, mine, yours].some(touched) || p.x !== q.x)) break; if (ka !== kb) { knew = true; break } if (apart >= 0) same++          // a blow that lands is felt at once, and a body that stands elsewhere is seen at once
      a.m.step(a.hand(p, a.m.f[1]), ka); b.m.step(i < at ? b.hand(q, b.m.f[1]) : 0, kb)
    }
    if (knew) seen++; assert.ok(!knew || same >= LEVELS[level].delay - 2, `${who} level ${level} seed ${seed} knew it after ${same} steps`)
  }
  assert.ok(seen > 30, `only ${seen} of 240 end by seeing`)
})
