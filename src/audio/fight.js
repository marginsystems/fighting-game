// Blows and bodies: turns what happens in the match into layered sound. Every call takes the time `t`, so a film renders exactly like a live fight.
import { FIGHTERS } from '../sim/moves.js'
import { activeStage, arenaOnly } from '../stage/choice.js'
import { outdoors } from './place.js'

const F = 1 / 60, PEAK = { whoosh_light: .092, whoosh_heavy: .162, whoosh_huge: .295, blade_air: .088, chain_air: .17 }   // where each swing is loudest
// what a blow meets at each height, and what they strike and step with
const WEAR = {
  ranger: { high: 'skin', mid: 'cloth', low: 'leather', guard: 'leather', foot: 'step_sable', jump: 'jump_sable', land: 'land_light', landDb: -1, tool: 'leather', step: [30, 32], deep: 1.13, stepDb: -1 },
  mako: { high: 'skin', mid: 'skin', low: 'cloth', guard: 'steel', foot: 'step_mako', jump: 'jump_mako', land: 'land_heavy', landDb: -7, tool: 'steel', step: [40, 42], deep: .94, stepDb: 0 },
  sable: { high: 'skin', mid: 'cloth', low: 'leather', guard: 'leather', foot: 'step_sable', jump: 'jump_sable', land: 'land_light', landDb: 0, tool: 'leather', step: [30, 32], deep: 1.05, stepDb: 0 },
}
// The mage shares a rules style with Sable, but has her own sound identity.
export const soundOf = f => (f.kit === 'ranger' || f.presentation === 'ranger' || f.d?.presentation === 'ranger') ? 'ranger' : f.who
const HARD = { light: 0, lash: 1, solid: 1, heavy: 2, crush: 3 }
// how far each group steps back for a blow, and for how long (seconds of hold, seconds to come back)
const DUCK = { light: [-2, .05, .12], lash: [-3, .05, .14], solid: [-6, .1, .22], heavy: [-11, .22, .38], crush: [-17, .34, .6] }

// how wet the floor is under the feet, 0 to 1. The stage lays its pools as [x, z, half its width, half its depth], in metres, and the steel around them is damp
export const water = (stage, x) => Math.max(0, ...(stage?.layout?.pools || []).map(([px, pz, w, d]) => 1.6 - Math.hypot((x - px) / w, Math.max(0, Math.abs(pz) - .16) / d)).map((v) => Math.min(1, v / .6)))

export function createFight(M) {
  const cast = ['mako', 'sable'], swings = [null, null], feet = [0, 1].map(() => ({ x: null, cycle: 0, last: 0, walking: false })), grip = [null, null], threw = ['', ''], flying = new Map(), burning = [[], []]; let centre = 0, health = [1, 1]; let plate; const lay = () => { plate = outdoors(M) || arenaOnly(activeStage()) ? 'debris' : 'steel' }; lay()          // what Bram tears out of the floor
  const pan = (x = 0) => Math.max(-1, Math.min(1, (x - centre) / 3.1)) * .55, near = (a) => 1 + (M.r() - .5) * 2 * a
  const back = (kind, t, but = []) => { const [db, hold, home] = DUCK[kind]; for (const g of ['music', 'place', 'crowd', 'body']) if (!but.includes(g)) M.duck(g, g === 'music' ? db * .55 : db, t, hold, home) }

  // Leave the first transient clear. Sable's blade skips up, Mako's ratchet locks.
  function accent(e, t, by, p) {
    if (e.dead || e.armor || e.scene || e.opener) return
    if (e.punish) {
      M.play('snap', { at: t + .018, db: -5, rate: 1.12, high: 180, pan: p, last: .32, fall: .09 })
      M.play('steel', { at: t + .084, db: -5, rate: .71, pan: p })
    } else if (e.counter) {
      M.play('tech', { at: t, db: e.kind === 'light' ? -6 : -4, rate: .72 * near(.04), pan: p })
    } else {
      const step = { 2: 0, 3: 1, 5: 2, 8: 3 }[e.combo]
      if (step === undefined || !by || (by === 'sable' && e.move === 'shot') || fiery(e) || electric(e)) return
      if (by === 'ranger') {
        M.play('sparks', { at: t + .035, db: -9 + step, rate: 1.12 * 2 ** ([0, 3, 7, 12][step] / 12), high: 1250, pan: p, last: .23, fall: .09 })
        return
      }
      const blade = by === 'sable'
      M.play(blade ? 'blade_stop' : 'latch', {
        at: t + .035, db: (blade ? -4 : -8) + step, pan: p,
        rate: (blade ? .92 : .8) * 2 ** ([0, 3, 7, 12][step] / 12),
        high: 320, last: .28, fall: .08,
      })
    }
  }

  // steps until a move reaches a frame. Hot moves play parts of the clip faster, a super draws breath first
  const until = (m, frame) => { let f = 0, n = 0; if (!m.pace) n = frame; else while (f < frame && n < 200) { let v = 1; if (n) for (const [a, b, k] of m.pace) if (f >= a && f <= b) v = k; f += v; n++ } return n + (m.super ? 33 : 0) }
  const known = (s, who) => { const { moves } = FIGHTERS[s.kit] || FIGHTERS[who] || {}; return moves?.[s.id] || moves?.[s.move + (s.hot ? '+' : '')] || moves?.[s.move] }
  // ---- a ball of fire: gas that is lit and roars. No steel in any of it
  const burns = (move) => move?.shots?.find((s) => /^(fire|arrow)$/.test(s.look)), fiery = (e) => e.move === 'shot' && /^(fire|arrow)$/.test(e.look ?? threw[e.by])
  const electric = (e) => e.move === 'shot' && (e.look ?? threw[e.by]) === 'lightning'
  function crackle(e, t, guarded) {
    const p = pan(e.x), power = e.kind === 'crush' ? 2 : e.kind === 'heavy' ? 1 : 0
    M.play('sparks', { at: t, db: guarded ? -7 : -4, rate: guarded ? 1.9 : 1.48 - power * .15, pan: p, high: 900, last: guarded ? .18 : .36, fall: .12 })
    if (!guarded) M.play('boom', { at: t + .028, db: -13 + power * 3, rate: 1.18 - power * .16, low: 1200, pan: p, last: .48 + power * .1, fall: .25 })
  }
  // it gathers between the hands until it is thrown: far away at first, open at the end. It belongs to the swing, so a blow that stops the throw ends it too
  // begin: seconds until this one is begun, for the second arrow
  function gather(side, now, s, move, shot, begin = 0) {
    const t = now + begin, secs = Math.max(.12, until(move, shot.at) * F - begin), p = pan(s.x), deep = (s.hot ? .64 : .78) * near(.04); s.list.push(M.play('blaze', { at: t, from: .5, db: -9, rate: deep, pan: p, low: 1500, rise: secs * .9, last: (secs + .15) * deep, fall: .12 })); s.list.push(M.play('sparks', { at: t + secs * .15, db: -11, rate: 1.25, pan: p, high: 900, rise: secs * .5, last: (secs + .1) * 1.25, fall: .12 }))
  }
  const wide = (x) => Math.max(-.9, Math.min(.9, pan(x) * 1.5))          // what flies through the hall crosses more of it than a step does
  // the voice of every ball that is in the air right now. It is there as long as the rules know the ball, moves with it, and dies with it
  function fly(m, t) {
    for (const q of flying.values()) q.seen = false
    for (const s of m.shots || []) {
      if (s.look === 'lightning') threw[s.side] = s.look
      let q = flying.get(s.id); if (!q) { q = { seen: true, x: s.x, side: s.side, ball: !!s.ball, fire: s.look === 'fire' || s.look === 'arrow', h: null }; flying.set(s.id, q); if (s.ball) { const p = wide(s.x); q.h = M.play('blaze', { at: t, from: .3, db: -8, rate: .56 * near(.03), pan: p, to: p, low: 1100, rise: .12 }); q.due = t } else if (q.fire) { const p = wide(s.x); q.h = M.play('blaze', { at: t, from: .22, db: s.look === 'arrow' ? -9 : s.hot ? -4 : -7, rate: s.look === 'arrow' ? 1.42 * near(.04) : (s.hot ? .92 : 1.08) * near(.04), pan: p, to: p, high: s.look === 'arrow' ? 300 : 90, rise: .05 }) } }
      q.seen = true; q.x = s.x; q.ball = !!s.ball; q.left = s.life - s.t / 60; if (q.h) M.move(q.h, wide(s.x), t); if (q.due <= t) { q.due = t + 1.3; q.more = M.play('sparks', { at: t, db: -15, rate: .74 * near(.03), pan: wide(s.x), to: wide(s.x), high: 1500, rise: .2 }) } else if (q.more) M.move(q.more, wide(s.x), t)
    }
    for (const [id, q] of flying) if (!q.seen) { if (q.h) M.stop(q.h, t, .16); if (q.more) M.stop(q.more, t, .1); flying.delete(id) }
  }
  const smother = (side, t, fall = .1) => { for (const h of burning[side]) if (h) M.stop(h, t, fall); burning[side] = [] }
  // two of them met there, and not one alone at its end
  const met = (e) => { let sides = 0; for (const q of flying.values()) if (Math.abs(q.x - e.x) < 1) sides |= 1 << q.side; return sides === 3 }
  // the air of every blow of a move, so that each is loudest just before its limb lands
  function air(side, t, from = 0) {
    const s = swings[side], who = cast[side], move = known(s, who); if (!move) return
    move.hits.forEach((h, i) => {
      if (i < from) return
      const big = move.super || h.kind === 'crush' || move.dive || move.quake, name = h.kind === 'lash' ? 'chain_air' : big ? 'whoosh_huge' : HARD[h.kind] >= 2 || move.special ? 'whoosh_heavy' : 'whoosh_light'
      let at = t + (until(move, h.from) - (s.passed || 0)) * F - PEAK[name] - .012, skip = 0; if (at < t) { skip = Math.min(PEAK[name] * .8, t - at); at = t }
      s.list.push(M.play(name, { at, from: skip, db: (i ? -3 : 0) + (move.special ? 1 : 0), rate: WEAR[who].deep * near(.05), pan: pan(s.x), group: 'hits', rise: skip ? .012 : 0 }))
      if (who === 'sable' && (move.special || move.super)) s.list.push(M.play('blade_air', { at: at + .02, db: -3, rate: near(.06), pan: pan(s.x) }))
      // four blows like a riveting hammer: each has a knock of steel in it, whether it meets something or not
      if (who === 'mako' && move.hits.length > 3) { const pin = M.play('steel', { at: Math.max(t, t + (until(move, h.from) - (s.passed || 0)) * F - .006), db: -8 + i * .7, rate: (1.1 + i * .05) * near(.03), pan: pan(s.x) }); if (pin) pin.own = true; s.list.push(pin) }
      else if (who === 'mako' && h.kind !== 'lash' && (big || move.special)) s.list.push(M.play('chain_air', { at, db: -9, rate: near(.06) * .92, pan: pan(s.x) }))
    })
  }
  const quiet = (side, t) => {
    const s = swings[side]; if (!s) return
    // Keep the knock that just landed, cancel the remaining run of steel and air.
    for (const h of s.list) if (h && h.at > t - .5 && !(h.own && h.at <= t)) M.stop(h, t, .02)
    s.list = []
  }

  const on = {
    round(e, t) { for (const q of flying.values()) if (q.h) M.stop(q.h, t, .1); flying.clear(); smother(0, t); smother(1, t); threw.fill(''); feet.forEach((f) => Object.assign(f, { x: null, cycle: 0, last: 0, walking: false })); centre = 0; swings[0] = swings[1] = null },
    swing(e, t) {
      cast[e.side] = soundOf(e) || cast[e.side]; quiet(e.side, t); swings[e.side] = { kit: e.kit, move: e.move, id: e.id, hot: e.hot, x: e.x, list: [] }; air(e.side, t); if (e.hot) M.play('flare', { at: t, rate: WEAR[cast[e.side]].deep * near(.04), pan: pan(e.x) })
      if (HARD[e.level] >= 2 || e.special) M.play('move', { at: t, db: -2, rate: WEAR[cast[e.side]].deep * near(.08), pan: pan(e.x), group: 'body' })
      const m = known(swings[e.side], cast[e.side]), ball = burns(m), bolt = m?.shots?.find(s => s.look === 'lightning')
      if (bolt) {
        const secs = until(m, bolt.at) * F
        swings[e.side].list.push(M.play('sparks', { at: t, db: m.super ? -7 : -10, rate: 1.17, pan: pan(e.x), high: 980, rise: secs * .8, last: (secs + .05) * 1.17, fall: .07 }))
      }
      if (ball) m.shots.forEach((s, i) => { if (!i || s.look === 'arrow') gather(e.side, t, swings[e.side], m, s, i ? until(m, m.shots[i - 1].at + 3) * F : 0) }); if (m?.step && t) M.play(WEAR[cast[e.side]].foot, { at: t + Math.max(0, (m.hits[0]?.from ?? 6) - 4) * F, db: -2, rate: near(.05), pan: pan(e.x), group: 'body' })
    },
    // the button is kept down: what crackled between the hands becomes round and begins to hum
    grow(e, t) { const s = swings[e.side]; if (!s) return; s.id = e.id; s.list.push(M.play('blaze', { at: t, from: .3, db: -9, rate: .62 * near(.03), pan: pan(e.x), low: 1300, rise: .14, last: .4, fall: .12 })) },
    swingPause(e, t) {
      const s = swings[e.side], move = s && known(s, cast[e.side]); if (!move) return
      quiet(e.side, t)
      s.passed = until(move, e.frame)
      air(e.side, t + e.wait * F, e.next)
    },
    hit(e, t) {
      const kind = HARD[e.kind] === undefined ? 'solid' : e.kind, h = HARD[kind], who = cast[e.side], by = cast[e.by], w = WEAR[who], p = pan(e.x), extra = e.counter ? 1.5 : 0
      quiet(e.side, t); const s = swings[e.by], fire = fiery(e), bolt = electric(e)
      if (s) for (const a of s.list) if (a && a.at <= t && !a.own) M.stop(a, t + .01, .05)
      back(e.dead ? 'crush' : kind, t)
      const size = e.dmg ? Math.max(-2.5, Math.min(1.5, (e.dmg - [30, 58, 96, 120][h]) / 40)) : 0
      M.play(`blow_${kind}`, { at: t, db: [-.8, .6, 0, 0][h] + size + extra - (e.armor ? 3 : 0), rate: near(.045) * (who === 'mako' ? .96 : 1.03), pan: p })
      M.play(e.level === 'high' ? w.high : e.level === 'low' ? w.low : w.mid, { at: t, db: [-3, -4, -6, -8][h], rate: near(.07), pan: p })
      if (h >= 2 && by && !fire && !bolt) M.play(WEAR[by].tool, { at: t + .002, db: -10, rate: near(.08) * .9, pan: p })
      if (e.armor) M.play('steel', { at: t, db: -2, rate: .8 * near(.05), pan: p })
      accent(e, t, by, p)
      if (e.dead && !e.scene) M.play('blow_crush', { at: t, db: h === 3 ? -5 : -1.5, rate: .86 * near(.03), pan: p * .5 })
      if (kind === 'lash') M.play('chain', { at: t + .03, db: -5, rate: near(.08), pan: p, group: 'body' })
      if (bolt) crackle(e, t, e.armor)
      else if (fire) { M.play('flare', { at: t, db: e.hot ? 1 : -1, rate: (e.hot ? .74 : .86) * near(.04), pan: p }); M.play('blaze', { at: t + .02, db: e.hot ? -3 : -6, rate: .92 * near(.05), pan: p, last: .95, fall: .5 }) } else if (e.move === 'shot' && by === 'sable') M.play('blade_stop', { at: t, db: -4, rate: near(.05), pan: p })
      if (e.stone) { M.play('wall', { at: t, db: -7, rate: 1.3 * near(.05), pan: p }); M.play('debris', { at: t + .05, db: -2, rate: 1.1 * near(.08), pan: p, group: 'body' }) }
      if (e.dead) quiet(e.by, t)
    },
    block(e, t) {
      const h = HARD[e.kind] ?? 1, w = WEAR[cast[e.side]], p = pan(e.x); back(h >= 2 ? 'solid' : 'light', t)
      const s = swings[e.by]; if (s) for (const a of s.list) if (a && a.at <= t && !a.own) M.stop(a, t + .01, .04)
      if (electric(e)) crackle(e, t, true)
      if (fiery(e)) { M.play('flare', { at: t, db: -4, rate: 1.06 * near(.05), pan: p }); M.play('steam', { at: t + .02, db: 3, rate: 1.35 * near(.06), pan: p, last: .7, fall: .4, high: 500 }); M.play('leather', { at: t, db: -4, rate: .8 * near(.06), pan: p }); M.play('scuff', { at: t + .03, db: -4, rate: near(.1) * w.deep, pan: p, group: 'body' }); return }          // gas breaks on two arms: a push, a hiss, no steel
      M.play(h >= 2 ? 'block_heavy' : 'block_light', { at: t, db: h === 3 ? 1.5 : 0, rate: near(.05) * (cast[e.side] === 'mako' ? .92 : 1.06), pan: p }); M.play(w.guard, { at: t, db: -5, rate: near(.08), pan: p }); if (e.kind === 'lash') M.play('chain', { at: t + .02, db: -5, rate: near(.08), pan: p })
      M.play('scuff', { at: t + .03, db: h >= 2 ? 0 : -5, rate: near(.1) * w.deep, pan: p, group: 'body' })
    },
    parry(e, t) { if (electric(e)) crackle(e, t, true); back('heavy', t, ['body']); M.play(e.tech ? 'tech' : 'parry', { at: t, db: e.tech ? 1 : 0, rate: near(.03), pan: pan(e.x) }); M.play('scuff', { at: t + .06, db: -3, rate: near(.1), pan: pan(e.x), group: 'body' }) },
    dash(e, t) { const w = WEAR[cast[e.side]], p = pan(e.x); M.play('scuff', { at: t, db: 2, rate: w.deep * near(.08), pan: p, group: 'body' }); M.play(w.foot, { at: t + .015, db: 1, rate: near(.05), pan: p, group: 'body' }); M.play('move', { at: t + .02, db: 0, rate: w.deep * near(.08), pan: p, group: 'body' }); M.play('whoosh_light', { at: t + .02, db: -5, rate: .8 * w.deep * near(.06), pan: p, to: p + e.dir * .2 }); M.play(w.foot, { at: t + .23, db: -1, rate: near(.05), pan: p + e.dir * .15, group: 'body' }) },
    jump(e, t) { const w = WEAR[cast[e.side]]; M.play(w.jump, { at: t, db: -8, rate: near(.05), pan: pan(e.x), group: 'body' }); M.play('whoosh_light', { at: t + .03, db: -11, rate: .74 * w.deep, pan: pan(e.x) }); if (e.wall) { M.play(w.foot, { at: t, db: 5, rate: 1.05, pan: pan(e.x) }); M.play('steel', { at: t, db: -9, rate: .7 * near(.05), pan: pan(e.x) }) } },
    land(e, t) {
      const w = WEAR[cast[e.side]], p = pan(e.x)
      if (e.fall) { M.play('fall', { at: t, db: (cast[e.side] === 'mako' ? -3 : -5) + (health[e.side] <= 0 ? 4 : 0), rate: w.deep * near(.05), pan: p, group: 'body' }); return }
      M.play(e.heavy ? 'land_heavy' : w.land, { at: t, db: e.heavy ? -2 : w.landDb, rate: near(.05) * (e.heavy ? w.deep : 1), pan: p, group: 'body' }); if (w.tool === 'steel') M.play('chain', { at: t + .03, db: -10, rate: near(.08), pan: p, group: 'body' })
    },
    slam(e, t) { const p = pan(e.x) * .7, db = Math.min(1, (e.power - 1) * 4); back('crush', t, ['body']); M.play('slam', { at: t, db, rate: near(.04), pan: p }); M.play('debris', { at: t + .32 + M.r() * .2, db: 0, rate: near(.08), pan: p - .2, group: 'body' }); M.play('debris', { at: t + .6 + M.r() * .35, db: -6, rate: near(.08), pan: p + .25, group: 'body' }) },
    wall(e, t) { const p = pan(e.x) * .9; back('crush', t, ['body']); M.play('wall', { at: t, rate: near(.04), pan: p }); M.play('blow_solid', { at: t, db: -4, rate: .85 * near(.04), pan: p }); M.play('debris', { at: t + .3 + M.r() * .2, db: -3, rate: near(.08), pan: p, group: 'body' }) },
    throw(e, t) { const p = pan(e.x); back('solid', t); M.play('leather', { at: t, db: 1, rate: .8 * near(.05), pan: p }); M.play('cloth', { at: t + .03, db: 1, rate: .8 * near(.05), pan: p }); M.play('move', { at: t + .05, db: 4, rate: .8, pan: p, group: 'body' }); M.play('scuff', { at: t + .12, db: 2, rate: .8, pan: p, group: 'body' }) },
    charge(e, t) { const p = pan(e.x), n = Math.max(1, Math.round((e.time || .4) / .17)); for (let i = 0; i < n; i++) M.play('chain_air', { at: t + i * .17, db: -8 + i * 1.5, rate: .86 + i * .05, pan: p }); M.play('chain', { at: t, db: -2, pan: p, group: 'body' }) },
    shot(e, t) {
      const p = pan(e.x), dir = e.dir ?? (e.x < centre ? 1 : -1); threw[e.side] = e.look
      if (e.look === 'lightning') {
        quiet(e.side, t)
        // the ball does not crack like a bolt: it is let go, and hums on its way
        if (e.ball) { const k = e.hot ? .9 : 1.08; M.play('flare', { at: t, db: -2, rate: .78 * k * near(.04), pan: p, to: p + dir * .2, last: .7, fall: .4 }); M.play('boom', { at: t, db: -8, rate: 1.1 * k * near(.04), pan: p, low: 900, last: .5, fall: .3 }); return }
        M.play('sparks', { at:t, db:-4, rate:e.signature ? 1.4 : 1.72, high:1200, pan:p, to:p+dir*.32, last:.28, fall:.13 })
        M.play('flare', { at:t, db:-5, rate:1.45, pan:p, to:p+dir*.5, last:.22, fall:.11 })
        M.play('boom', { at:t+.022, db:e.signature ? -8 : -12, rate:e.signature ? .88 : 1.26, pan:p, low:900, last:.42, fall:.2 })
        return
      }
      if (e.look === 'fire') { const k = e.hot ? .84 : 1; for (const h of swings[e.side]?.list || []) M.stop(h, t, .15); back('solid', t, ['body']); M.play('flare', { at: t, db: e.hot ? 3 : 1, rate: .92 * k * near(.04), pan: p, to: p + dir * .3 }); M.play('whoosh_heavy', { at: t, db: -1, rate: .80 * k * near(.05), pan: p, to: p + dir * .4 }); M.play('boom', { at: t, db: e.hot ? -7 : -11, rate: 1.5 * k * near(.04), pan: p, last: .5, fall: .3 }); return }
      // a string of fire snaps, and the arrow tears the air open
      if (e.look === 'arrow') { M.play('snap', { at: t, db: -4, rate: .82 * near(.04), pan: p, last: .3, fall: .1 }); M.play('flare', { at: t, db: -2, rate: 1.34 * near(.04), pan: p, to: p + dir * .4 }); M.play('whoosh_light', { at: t, db: 1, rate: 1.24 * near(.05), pan: p, to: p + dir * .6 }); return }
      if (e.look === 'wave') { back('heavy', t, ['body']); M.play('quake', { at: t, rate: near(.04), pan: p, to: p + dir * .5 }) } else { M.play('throw_blade', { at: t, db: 2, rate: near(.05), pan: p, to: p + dir * .6 }) }
    },
    // the cranes shake, scale and grit come down through the slow motion
    ko(e, t) { for (const [s, db] of [[.42, -2], [.8, -6], [1.3, -9]]) M.play('debris', { at: t + s + M.r() * .15, db, rate: .9 * near(.1), pan: (M.r() - .5) * 1.1, group: 'body' }) },
    burst(e, t) {
      if (e.look === 'fire' || e.look === 'arrow') {
        const p = pan(e.x); if (met(e)) { back('heavy', t, ['body']); M.play('boom', { at: t, db: -5, rate: 1.25 * near(.04), pan: p, last: .9, fall: .5 }); M.play('flare', { at: t, db: 1, rate: .80 * near(.04), pan: p }); M.play('blaze', { at: t + .02, db: -3, rate: 1.05 * near(.05), pan: p, last: 1.2, fall: .7 }) }
        else M.play('flare', { at: t, db: -8, rate: .70 * near(.05), pan: p, low: 2600 })          // it only goes out
        return
      }
      // the ball: struck, met by a shot, or only gone out at the end of its way
      const soft = e.look === 'lightning' && [...flying.values()].find((q) => q.ball && Math.abs(q.x - e.x) < .4)
      if (soft && soft.left < .1) { M.play('flare', { at: t, db: -11, rate: .7 * near(.05), pan: pan(e.x), low: 2200, last: .5, fall: .4 }); return }
      if (soft || e.ball) { const p = pan(e.x); M.play('sparks', { at: t, db: -1, rate: 1.12 * near(.04), pan: p, high: 700, last: .4, fall: .2 }); M.play('flare', { at: t, db: -1, rate: 1.28 * near(.04), pan: p, last: .5, fall: .3 }); M.play('boom', { at: t, db: -7, rate: 1.4 * near(.04), pan: p, last: .5, fall: .3 }); return }
      if (e.look === 'lightning') { M.play('sparks', { at:t, db:-5, rate:1.4, pan:pan(e.x), last:.22, fall:.12 }); return }
      M.play(e.look === 'wave' ? 'debris' : 'blade_stop', { at: t, db: e.small ? 0 : 3, rate: near(.06), pan: pan(e.x) })
    },
    // ---- the skills. Ash: she goes out like a flame that is pulled off its wick, and is lit again somewhere else
    vanish(e, t) { quiet(e.side, t); const p = pan(e.x); M.play('flare', { at: t, db: e.hot ? 2 : 0, rate: (e.hot ? .92 : 1.12) * near(.04), pan: p }); M.play('whoosh_heavy', { at: t, db: -2, rate: 1.36 * near(.05), pan: p, to: p + e.dir * .4 }); M.play('blaze', { at: t + .02, db: -7, rate: 1.3 * near(.05), pan: p, last: .7, fall: .5 }); M.play('cloth', { at: t, db: 0, rate: .9 * near(.06), pan: p, group: 'body' }) },
    appear(e, t) { const p = pan(e.x), s = swings[e.side]; if (s) { s.x = e.x; const m = known(s, cast[e.side]); if (m) { s.passed = until(m, m.gone[1]); air(e.side, t) } } M.play('flare', { at: t, db: -3, rate: 1.36 * near(.04), pan: p, last: .5, fall: .25 }); M.play('sparks', { at: t, db: -9, rate: 1.2 * near(.05), pan: p, high: 900, last: .3, fall: .15 }); M.play(WEAR[cast[e.side]].foot, { at: t + .01, db: 0, rate: near(.05), pan: p, group: 'body' }) },
    // the crane: links run down to a hand, the catch opens with a knock, something heavy tears the air, and the hall shakes
    mark(e, t) { const p = pan(swings[e.side]?.x ?? e.x); M.play('chain', { at: t, db: 1, rate: .82 * near(.05), pan: p, group: 'body' }); M.play('chain_air', { at: t + .04, db: -5, rate: .78 * near(.05), pan: p }); swings[e.side]?.list.push(M.play('sparks', { at: t + .05, db: -13, rate: 1.05 * near(.05), pan: pan(e.x), high: 1100, rise: .2, last: .6, fall: .2 })) },
    drop(e, t) { const p = pan(swings[e.side]?.x ?? e.x), q = pan(e.x), late = Math.max(0, PEAK.whoosh_huge - e.time); M.play('latch', { at: t, db: 2, rate: .60 * near(.04), pan: p }); M.play('chain', { at: t, db: 0, rate: 1.12 * near(.05), pan: p, group: 'body' }); M.play('whoosh_huge', { at: t, from: late, db: 1, rate: .92 * near(.04), pan: q, rise: .02 }); M.play('blaze', { at: t, from: .3, db: -7, rate: .8 * near(.04), pan: q, rise: e.time * .8, last: e.time + .15, fall: .12 }) },
    haul(e, t) { const p = pan(e.x + e.face), q = pan(e.x + e.face * e.reach), k = e.hot ? .90 : 1; M.play('latch', { at: t, db: 3, rate: .52 * k * near(.04), pan: p }); M.play('wall', { at: t, db: -2, rate: .70 * k * near(.04), pan: p }); M.play('boom', { at: t, db: -9, rate: 1.05 * k * near(.04), pan: p, low: 1200, last: .6, fall: .4 }); M.play('chain', { at: t + .02, db: -1, rate: .74 * k * near(.05), pan: q, to: p, group: 'body' }); M.play('grind', { at: t, db: -2, rate: .80 * k * near(.05), pan: q, to: p, last: .42, fall: .22 }); for (let i = 0; i < 5; i++) M.play(plate, { at: t + .03 + i * i * .014 + i * .03, db: -7 - i, rate: (.62 + i * .07) * k * near(.05), pan: q + (p - q) * i / 5, group: 'body' }); M.play('latch', { at: t + .72, db: -5, rate: .80 * near(.05), pan: q, group: 'body' }); M.play(plate, { at: t + .74, db: -10, rate: .50 * near(.05), pan: q, group: 'body' }) },
    crash(e, t) { const p = pan(e.x), floor = e.on === 'floor'; if (!floor) { M.play('wall', { at: t, db: -3, rate: .84 * near(.04), pan: p }); M.play('debris', { at: t + .06, db: 0, rate: .82 * near(.06), pan: p, group: 'body' }) } M.play(plate, { at: t, db: -1, rate: .42 * near(.03), pan: p }); M.play('boom', { at: t, db: -7, rate: .9 * near(.04), pan: p, low: 1400, last: .8, fall: .5 }); M.play('steam', { at: t + .10, db: 0, rate: .9 * near(.06), pan: p, last: 1.1, fall: .7, high: 400 }); for (let i = 0; i < 3; i++) M.play(plate, { at: t + .28 + i * .13 + M.r() * .06, db: -12 - i * 3, rate: (.9 + M.r() * .5), pan: p + (M.r() - .5) * .3, group: 'body' }) },
    // stone: it grates when it stands up, knocks when it is met, and rains down when it breaks
    statue(e, t) { const p = pan(e.x); M.play('block_heavy', { at: t, db: -3, rate: .62 * near(.04), pan: p }); M.play('debris', { at: t + .02, db: -5, rate: 1.2 * near(.06), pan: p, last: .6, fall: .3, group: 'body' }); M.play('scuff', { at: t, db: 2, rate: .66 * near(.06), pan: p, group: 'body' }) },
    petrify(e, t) { quiet(e.side, t); const p = pan(e.x); back('solid', t, ['body']); M.play('block_heavy', { at: t, db: 1, rate: .54 * near(.03), pan: p }); M.play('latch', { at: t + .03, db: -4, rate: .56 * near(.04), pan: p }); for (let i = 0; i < 3; i++) M.play('scuff', { at: t + .05 + i * .085, db: -1 - i * 2, rate: (.60 - i * .06) * near(.05), pan: p, group: 'body' }) },
    chip(e, t) { const p = pan(e.x); M.play('block_heavy', { at: t, db: 0, rate: .82 * near(.05), pan: p }); M.play('debris', { at: t + .04, db: -6, rate: 1.35 * near(.08), pan: p, last: .7, fall: .4, group: 'body' }) },
    crumble(e, t) { if (e.why === 'old') return; const p = pan(e.x), struck = e.why !== 'time' && e.why !== 'end'; if (struck) { back('solid', t, ['body']); M.play('wall', { at: t, db: -5, rate: 1.22 * near(.04), pan: p }) } M.play('debris', { at: t + .04, db: struck ? 1 : -4, rate: .96 * near(.06), pan: p, group: 'body' }); M.play('debris', { at: t + .26, db: struck ? -4 : -8, rate: 1.16 * near(.08), pan: p + .1, group: 'body' }) },
    // the coals: a heel strikes them out of the steel, they rattle over it, catch with a breath and burn low until they are out
    coals(e, t) {
      const p = pan(e.face > 0 ? e.x0 : e.x1), q = pan((e.x0 + e.x1) / 2), k = e.hot ? .88 : 1; smother(e.side, t); M.play('sparks', { at: t, db: -2, rate: .92 * k * near(.05), pan: p, to: q, last: .4, fall: .2 }); M.play('scuff', { at: t, db: 4, rate: .78 * near(.05), pan: p, group: 'body' }); M.play('flare', { at: t + e.lit * .4, db: e.hot ? 0 : -3, rate: 1.06 * k * near(.04), pan: q })
      for (let i = 0; i < 3; i++) M.play('debris', { at: t + .10 + i * .06, db: -8 - i * 2, rate: (1.35 + i * .16) * near(.06), pan: p + (q - p) * (.6 + i * .5), last: .35, fall: .2, group: 'body' }); for (let at = e.lit * .5; at < e.time - .4; at += 2.2) burning[e.side].push(M.play('blaze', { at: t + at, from: .3, db: e.hot ? -11 : -13, rate: .84 * k * near(.04), pan: q, rise: .3 }))          // one breath of fire is shorter than the hot strip burns
    },
    scorch(e, t) { const p = pan(e.x); M.play('flare', { at: t, db: e.lies ? -4 : 0, rate: 1.24 * near(.05), pan: p, last: .7, fall: .35 }); M.play('sparks', { at: t, db: -4, rate: 1.14 * near(.05), pan: p, last: .45, fall: .2 }); M.play('steam', { at: t + .03, db: -5, rate: 1.36 * near(.06), pan: p, last: .6, fall: .4, high: 700 }) },
    quench(e, t) { smother(e.side, t, e.why === 'time' ? .5 : .14); if (e.why === 'end' || e.why === 'old') return; const p = pan((e.x0 + e.x1) / 2); M.play('steam', { at: t, db: e.why === 'time' ? -12 : -6, rate: 1.1 * near(.06), pan: p, last: .9, fall: .6, high: 500 }); if (e.why === 'used' || e.why === 'body') M.play('debris', { at: t, db: -4, rate: 1.4 * near(.08), pan: p, last: .5, fall: .3, group: 'body' }) },
    ui(e, t) { const n = { move: 'ui_move', pick: 'ui_ok', ok: 'ui_ok', yes: 'ui_ok', back: 'ui_back', no: 'ui_no', start: 'ui_start' }[e.name] || (M.has('ui_' + e.name) ? 'ui_' + e.name : 'ui_move'); M.play(n, { at: t, group: 'ui', rate: near(.03) }) },
  }

  // the feet, from where the bodies really are. The walk clips touch down at the start and in the middle of every cycle
  function steps(m, t, stage) {
    centre += (((m.f[0].x + m.f[1].x) / 2) - centre) * .2; fly(m, t)
    m.f.forEach((f, i) => {
      cast[i] = soundOf(f); const s = feet[i], w = WEAR[cast[i]]; health[i] = f.hp / (f.max || 1)
      if (f.state === 'walk' && s.x !== null) {
        const fwd = f.walkDir > 0, v = (fwd ? f.d.walk : f.d.back) / 60; s.cycle += Math.abs(f.x - s.x) / v; const n = Math.floor(s.cycle / (w.step[fwd ? 0 : 1] / 2))
        if (n !== s.last || !s.walking) {
          s.last = n; const p = pan(f.x), wet = water(stage, f.x); M.play(w.foot, { at: t, db: w.stepDb - (fwd ? 0 : 1.5) - (n % 2 ? 0 : .8), rate: near(.05), pan: p, group: 'body' })
          if (wet) M.play('splash', { at: t, db: wet * 9 - 9, rate: w.deep * near(.08), pan: p, group: 'body' })
          if (M.r() < .3) M.play(f.who === 'mako' ? 'chain' : 'move', { at: t + .05, db: f.who === 'mako' ? -13 : -5, rate: near(.1), pan: p, group: 'body' })
        }
        s.walking = true
      } else { if (s.walking) M.play('scuff', { at: t + .02, db: -4, rate: w.deep * near(.1), pan: pan(f.x), group: 'body' }); s.walking = false }
      if (f.state === 'rise' && s.state !== 'rise') { const p = pan(f.x); M.play('move', { at: t + .05, db: 3, rate: w.deep * .9, pan: p, group: 'body' }); M.play('scuff', { at: t + .12, db: 0, rate: w.deep, pan: p, group: 'body' }); M.play(w.foot, { at: t + .3, db: 0, pan: p, group: 'body' }) }
      s.x = f.x; s.state = f.state
    })
  }
  // lay: another arena has another floor
  return { on, steps, lay, cast, pan, health, at: (side) => pan(feet[side].x ?? (side ? 1 : -1)), get centre() { return centre }, grip }
}
