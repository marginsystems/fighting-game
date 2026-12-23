// Every move as data: frames at 60 a second, reach in metres, what it does when it lands. The animations hit on the same frames.
// hits: [from, to, [x0, y0, x1, y1], { dmg, stop, stun, guard, push, level, kind, ... }]
//   level: high (duck under it), mid, low (block crouching), over (block standing)   kind: how it sounds and what it does to the body
//   launch: [forward, up] sends them flying   trip: off their feet   slam: into the floor   wall: sticks them to the wall
const H = (from, to, box, o) => ({ from, to, box, level: 'mid', kind: 'solid', push: 1.6, ...o })

export const FIGHTERS = {
  sable: {
    name: 'SABLE', walk: 2.55, back: 2.05, dash: 6.2, dashF: 17, backF: 20, jump: 6.5, drift: 2.7, gravity: 17.5, wide: .24, tall: 1.62, low: 1.08, weight: 1, hp: 1000, throwReach: .92,
    moves: {
      A: { total: 16, chain: ['B', 'C', 'dA', 'dB', 'dC'], step: .25, hits: [H(5, 7, [.1, 1.12, .92, 1.5], { dmg: 30, stop: 6, stun: 16, guard: 11, level: 'high', kind: 'light' })] },
      B: { total: 28, chain: ['C', 'dB', 'dC'], step: .45, hits: [H(8, 11, [.1, .78, 1.14, 1.3], { dmg: 58, stop: 9, stun: 20, guard: 14, push: 2.2 })] },
      C: { total: 41, chain: [], step: .7, hits: [H(14, 17, [.1, 1.02, 1.24, 1.85], { dmg: 96, stop: 14, stun: 26, guard: 18, push: 3.8, level: 'high', kind: 'heavy', wall: true, spin: true })] },
      dA: { total: 17, low: true, chain: ['dB', 'dC', 'B', 'C'], hits: [H(5, 7, [.1, 0, 1.0, .42], { dmg: 26, stop: 6, stun: 15, guard: 10, level: 'low', kind: 'light' })] },
      dB: { total: 31, low: true, chain: ['dC'], hits: [H(9, 12, [.05, 0, 1.2, .36], { dmg: 54, stop: 9, stun: 22, guard: 13, level: 'low', trip: [1.2, 2.5] })] },
      dC: { total: 38, low: true, chain: [], leap: true, hits: [H(9, 13, [.02, .55, .92, 2.05], { dmg: 78, stop: 13, stun: 30, guard: 16, launch: [1.15, 6.9], kind: 'heavy' })] },
      jA: { total: 30, air: true, chain: ['jB', 'jC'], hits: [H(5, 11, [-.05, .35, .78, 1.0], { dmg: 34, stop: 6, stun: 18, guard: 12, level: 'over', kind: 'light', hop: 2.4 })] },
      jB: { total: 34, air: true, chain: ['jC'], hits: [H(7, 14, [-.05, .2, .98, .95], { dmg: 56, stop: 9, stun: 21, guard: 14, level: 'over', hop: 2.6 })] },
      jC: { total: 40, air: true, chain: [], hits: [H(11, 16, [-.05, .0, .95, 1.35], { dmg: 86, stop: 14, stun: 26, guard: 17, level: 'over', kind: 'heavy', slam: [1.3, -9] })] },
      S: { name: 'SPLINTER', total: 38, special: true, shot: { at: 14, x: .62, y: 1.22, v: 7.4, r: .2, life: 1.3, dmg: 62, stop: 8, stun: 21, guard: 15, push: 2.2, kind: 'solid', look: 'knife' }, hits: [] },
      fS: { name: 'BLACKOUT', total: 47, special: true, drive: [[6, 27, 5.6], [28, 36, 1.4]], hits: [H(10, 12, [-.1, .7, 1.0, 1.45], { dmg: 34, stop: 6, stun: 22, guard: 15, push: 2.6, hold: true }), H(17, 19, [-.1, .7, 1.0, 1.5], { dmg: 34, stop: 6, stun: 22, guard: 15, push: 2.6, hold: true }), H(24, 28, [-.1, .7, 1.1, 1.7], { dmg: 58, stop: 13, stun: 28, guard: 17, push: 4.4, kind: 'heavy', wall: true, trip: [3.4, 4.0] })] },
      dS: { name: 'RISING EDGE', total: 54, special: true, invulnerable: [1, 9], leap: true, rise: [6, 5.6, .8], hits: [H(5, 7, [-.05, .5, .85, 1.7], { dmg: 40, stop: 7, stun: 30, guard: 16, launch: [.9, 6.4], push: 1.2 }), H(11, 13, [-.05, .5, .85, 1.9], { dmg: 34, stop: 7, stun: 30, guard: 14, launch: [.9, 6.0], push: 1 }), H(17, 20, [-.05, .5, .95, 2.0], { dmg: 52, stop: 13, stun: 32, guard: 15, launch: [2.4, 6.6], kind: 'heavy' })] },
      jS: { name: 'DEAD DROP', total: 90, air: true, special: true, dive: [9, 5.2, -8.6], hits: [H(9, 90, [-.05, -.12, .72, .75], { dmg: 74, stop: 11, stun: 24, guard: 16, level: 'over', kind: 'heavy', push: 2.6, slam: [2, -6], hop: 4.6 })] },
      T: { name: 'LAST LIGHT', total: 74, super: true, invulnerable: [1, 14], drive: [[8, 20, 7.5]], hits: [H(12, 20, [-.1, .3, 1.35, 1.8], { dmg: 250, stop: 10, stun: 30, guard: 22, kind: 'heavy', cinema: 'lastlight', push: 5 })] },
      G: { total: 34, grab: true, at: [5, 7], dmg: 118, cinema: 'throwSable', back: false },
    },
  },
  mako: {
    name: 'MAKO', walk: 1.65, back: 1.3, dash: 4.6, dashF: 22, backF: 25, jump: 6.1, drift: 2.0, gravity: 18, wide: .40, tall: 2.02, low: 1.42, weight: 1.35, hp: 1100, throwReach: 1.2,
    moves: {
      A: { total: 21, chain: ['B', 'C', 'dA', 'dB', 'dC'], step: .2, hits: [H(7, 9, [.1, 1.2, 1.12, 1.62], { dmg: 42, stop: 8, stun: 18, guard: 12, level: 'high' })] },
      B: { total: 33, chain: ['C', 'dC'], step: .5, hits: [H(12, 15, [.1, .85, 1.22, 1.5], { dmg: 78, stop: 12, stun: 24, guard: 16, push: 2.8, kind: 'heavy' })] },
      C: { total: 48, chain: [], step: .55, armor: [6, 19], hits: [H(20, 23, [.0, .15, 1.32, 2.0], { dmg: 132, stop: 18, stun: 30, guard: 21, level: 'over', kind: 'crush', slam: [1.4, -8], push: 3 })] },
      dA: { total: 22, low: true, chain: ['dB', 'dC', 'B'], hits: [H(7, 9, [.1, 0, 1.14, .5], { dmg: 36, stop: 7, stun: 17, guard: 11, level: 'low', kind: 'light' })] },
      dB: { total: 37, low: true, chain: ['dC'], hits: [H(13, 16, [.05, 0, 1.42, .48], { dmg: 72, stop: 11, stun: 24, guard: 15, level: 'low', trip: [1.6, 3], kind: 'heavy' })] },
      dC: { total: 46, low: true, chain: [], hits: [H(14, 18, [.05, .5, 1.1, 2.3], { dmg: 112, stop: 17, stun: 34, guard: 19, launch: [1.0, 7.3], kind: 'heavy' })] },
      jA: { total: 34, air: true, chain: ['jB', 'jC'], hits: [H(7, 13, [-.1, .5, .95, 1.2], { dmg: 44, stop: 8, stun: 20, guard: 13, level: 'over', hop: 1.8 })] },
      jB: { total: 38, air: true, chain: ['jC'], hits: [H(10, 16, [-.1, .3, 1.1, 1.3], { dmg: 74, stop: 11, stun: 23, guard: 15, level: 'over', kind: 'heavy', hop: 1.6 })] },
      jC: { total: 60, air: true, chain: [], quake: true, hits: [H(13, 60, [-.45, -.05, .7, .8], { dmg: 104, stop: 16, stun: 28, guard: 19, level: 'over', kind: 'crush', slam: [1.2, -9] })] },
      S: { name: 'CHAIN LASH', total: 58, special: true, lash: [18, 40], hits: [18, 23, 28, 33].map((f, i) => H(f, f + 3, [.35, .75, 1.95, 1.85], { dmg: i === 3 ? 40 : 24, stop: i === 3 ? 10 : 3, stun: 24, guard: 14, push: i === 3 ? 4 : 1.1, kind: 'lash', trip: i === 3 ? [2.6, 3.4] : null })) },
      fS: { name: 'FREIGHT', total: 50, special: true, armor: [5, 26], drive: [[9, 27, 6.0], [28, 38, 1.2]], hits: [H(12, 27, [-.1, .5, .95, 1.75], { dmg: 116, stop: 17, stun: 30, guard: 20, push: 5.6, kind: 'heavy', wall: true, trip: [5.2, 3.6] })] },
      dS: { name: 'AFTERSHOCK', total: 52, special: true, quakeAt: 19, hits: [H(19, 21, [-.9, 0, 1.15, .7], { dmg: 72, stop: 13, stun: 30, guard: 17, level: 'low', kind: 'crush', launch: [.7, 5.4] })], shot: { at: 20, x: .9, y: .1, v: 5.2, r: .34, life: .62, dmg: 52, stop: 8, stun: 26, guard: 16, push: 2.6, kind: 'crush', look: 'wave', level: 'low', trip: [1.2, 4.4] } },
      jS: { name: 'DEAD WEIGHT', total: 90, air: true, special: true, quake: true, dive: [11, 1.6, -11], hits: [H(11, 90, [-.5, -.1, .8, .9], { dmg: 112, stop: 17, stun: 30, guard: 20, level: 'over', kind: 'crush', slam: [1.6, -9] })] },
      T: { name: 'STEEL MILL', total: 82, super: true, invulnerable: [1, 16], armor: [1, 26], drive: [[10, 24, 6.2]], hits: [H(13, 24, [-.1, .3, 1.35, 1.9], { dmg: 280, stop: 12, stun: 34, guard: 24, kind: 'crush', cinema: 'steelmill', push: 5 })] },
      G: { total: 42, grab: true, at: [7, 9], dmg: 148, cinema: 'throwMako' },
    },
  },
}

// Scenes that take over for a while: how long they last, when each blow lands, and where both end up (in front of the attacker).
export const CINEMA = {
  lastlight: { len: 214, hits: [[26, .05], [38, .05], [50, .05], [60, .05], [69, .05], [77, .05], [84, .05], [90, .05], [95, .05], [100, .05], [104, .05], [152, .45]], end: { gap: 1.9, fall: [3.0, 3.6], y: .5 } },
  steelmill: { len: 236, hits: [[34, .12], [72, .16], [110, .16], [150, .16], [196, .40]], end: { gap: 1.7, fall: [2.2, 4.2], y: .3 } },
  throwSable: { len: 74, hits: [[14, .2], [38, .8]], end: { gap: 1.75, fall: [2.0, 2.6], y: .35 }, tech: 9 },
  throwMako: { len: 86, hits: [[52, 1]], end: { gap: 1.35, fall: [1.4, 3.0], y: .1 }, tech: 9 },
}
export const FINISHERS = { sable: [{ id: 'cuts', name: 'THOUSAND CUTS' }, { id: 'gears', name: 'INTO THE GEARS' }], mako: [{ id: 'furnace', name: 'FURNACE' }, { id: 'breaker', name: 'BONEBREAKER' }] }
// a move without hit boxes (a throw, a shot) still has a list
for (const f of Object.values(FIGHTERS)) for (const m of Object.values(f.moves)) m.hits ||= []
