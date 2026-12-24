// Every move as data: frames at 60 a second, reach in metres, what it does when it lands. The animations hit on the same frames.
// hits: [from, to, [x0, y0, x1, y1], { dmg, stop, stun, guard, push, level, kind, ... }]
//   level: high (duck under it), mid, low (block crouching), over (block standing)   kind: how it sounds and what it does to the body
//   launch: [forward, up] sends them flying   trip: off their feet   slam: into the floor   wall: sticks them to the wall   bounce: up again from the floor
//   j: how much the blow wears a combo out, when it is not the usual amount of its kind
// A name that ends in + is the hot version: it costs one bar (`cost`) and uses the clip of the plain move (`clip`).
//   next: what the same button does when it is pressed again after the blow landed   chain: what other buttons may follow
//   armor: [from, to, blows, 'light']: shrugs blows off, 'light' only small ones   lag: steps on the floor after an air move
//   drive: [[from, to, speed], ...] runs forward   near: a run stops this close in front of the other one
//   pace: [[from, to, speed], ...] plays part of the clip slower or faster, so a move can wind up longer without a new clip
// FIGHTERS are the numbers of the recorded fighters, FREE those of the free bodies, whose limbs end elsewhere. Match takes one of the two (`fighters`).
const H = (from, to, box, o) => ({ from, to, box, level: 'mid', kind: 'solid', push: 1.6, ...o })
// four blows in one run
const RUSH = (reach, end) => [18, 23, 28, 33].map((f, i) => H(f, f + 3, [.05, .75, reach, 1.85], i < 3 ? { dmg: 20, stop: 5, stun: 24, guard: 14, push: 1.1, kind: 'light', j: .4 } : { kind: 'heavy', j: .4, ...end }))

export const FIGHTERS = {
  sable: {
    name: 'SABLE', walk: 2.55, back: 2.05, start: 6, dash: 6.6, dashF: 17, backF: 20, jump: 6.5, drift: 2.7, gravity: 17.5, wide: .24, tall: 1.62, low: 1.08, chin: 1.1, weight: 1, hp: 1000, throwReach: .92, wallJump: true,
    moves: {
      A: { total: 16, chain: ['B', 'C', 'dA', 'dB', 'dC'], next: 'B', step: .25, hits: [H(5, 7, [.1, 1.12, .92, 1.5], { dmg: 34, stop: 5, stun: 16, guard: 11, level: 'high', kind: 'light' })] },
      B: { total: 28, chain: ['C', 'dB', 'dC'], next: 'C', step: .45, hits: [H(8, 11, [.1, .78, 1.14, 1.3], { dmg: 66, stop: 8, stun: 21, guard: 14, push: 2.2 })] },
      C: { total: 41, chain: [], next: 'fS', step: .7, hits: [H(14, 17, [.1, 1.02, 1.24, 1.85], { dmg: 106, stop: 11, stun: 27, guard: 18, push: 3.4, level: 'high', kind: 'heavy', wall: true, spin: true })] },
      dA: { total: 17, low: true, chain: ['dB', 'dC', 'B', 'C'], next: 'dB', hits: [H(5, 7, [.1, 0, 1.0, .42], { dmg: 30, stop: 5, stun: 15, guard: 10, level: 'low', kind: 'light' })] },
      dB: { total: 31, low: true, chain: ['dC'], hits: [H(9, 12, [.05, 0, 1.2, .36], { dmg: 62, stop: 8, stun: 22, guard: 13, level: 'low', trip: [1.2, 2.5] })] },
      dC: { total: 38, low: true, chain: [], leap: true, chase: true, hits: [H(9, 13, [.02, .55, .92, 2.05], { dmg: 84, stop: 11, stun: 30, guard: 16, launch: [1.15, 6.9], kind: 'heavy' })] },
      jA: { total: 30, air: true, chain: ['jB', 'jC'], next: 'jB', hits: [H(5, 11, [-.05, .86, 1.02, 1.2], { dmg: 34, stop: 5, stun: 18, guard: 12, level: 'over', kind: 'light', hop: 2.4 })] },
      jB: { total: 34, air: true, chain: ['jC'], next: 'jC', hits: [H(7, 14, [-.05, .93, .96, 1.22], { dmg: 56, stop: 8, stun: 21, guard: 14, level: 'over', hop: 2.6 })] },
      jC: { total: 40, air: true, chain: [], hits: [H(11, 16, [-.05, .58, .9, 1.3], { dmg: 86, stop: 11, stun: 26, guard: 17, level: 'over', kind: 'heavy', slam: [1.3, -9] })] },
      S: { name: 'SPLINTER', total: 38, special: true, pace: [[20, 38, .75]], shots: [{ at: 14, x: .62, y: 1.22, v: 7.4, r: .2, life: 1.3, dmg: 62, stop: 6, stun: 21, guard: 15, push: 2.2, kind: 'solid', look: 'knife' }] },
      'S+': { clip: 'S', cost: 1, name: 'SPLINTER', total: 38, special: true, shots: [[14, 1.22], [18, .5], [22, 1.05]].map(([at, y], i) => ({ at, x: .62, y, v: 9, r: .2, life: 1.2, dmg: 44, stop: 5, stun: 26, guard: 18, push: 1.6, kind: 'solid', look: 'knife', trip: i === 2 ? [2.4, 3.8] : null })) },
      fS: { name: 'BLACKOUT', total: 47, special: true, drive: [[6, 27, 5.6], [28, 36, 1.4]], hits: [H(10, 12, [-.1, .7, 1.0, 1.45], { dmg: 40, stop: 4, stun: 22, guard: 15, push: 2.6, hold: true }), H(17, 19, [-.1, .7, 1.0, 1.5], { dmg: 40, stop: 4, stun: 22, guard: 15, push: 2.6, hold: true }), H(24, 28, [-.1, .7, 1.1, 1.7], { dmg: 66, stop: 11, stun: 28, guard: 14, push: 3.2, kind: 'heavy', wall: true, trip: [3.4, 4.0] })] },
      'fS+': { clip: 'fS', cost: 1, name: 'BLACKOUT', total: 47, special: true, pace: [[1, 9, 1.6]], drive: [[4, 27, 7.0], [28, 36, 1.4]], hits: [H(10, 12, [-.1, .7, 1.1, 1.45], { dmg: 44, stop: 4, stun: 24, guard: 16, push: 2.8, hold: true, j: .5 }), H(17, 19, [-.1, .7, 1.1, 1.5], { dmg: 44, stop: 4, stun: 24, guard: 16, push: 2.8, hold: true, j: .5 }), H(24, 28, [-.1, .7, 1.2, 1.7], { dmg: 72, stop: 12, stun: 30, guard: 18, push: 3.4, kind: 'heavy', wall: true, launch: [1.7, 6.4] })] },
      dS: { name: 'RISING EDGE', total: 54, special: true, invulnerable: [1, 9], leap: true, rise: [6, 5.6, .8], lag: 16, hits: [H(5, 7, [-.05, .5, .85, 1.7], { dmg: 46, stop: 5, stun: 30, guard: 16, launch: [.9, 6.4], push: 1.2 }), H(11, 13, [-.05, .5, .85, 1.9], { dmg: 38, stop: 5, stun: 30, guard: 14, launch: [.9, 6.0], push: 1 }), H(17, 20, [-.05, .5, .95, 2.0], { dmg: 58, stop: 11, stun: 32, guard: 15, launch: [2.4, 6.6], kind: 'heavy' })] },
      'dS+': { clip: 'dS', cost: 1, name: 'RISING EDGE', total: 54, special: true, invulnerable: [0, 20], leap: true, rise: [6, 5.8, 1.1], lag: 16, hits: [H(5, 7, [-.05, .3, .95, 1.7], { dmg: 52, stop: 6, stun: 30, guard: 16, launch: [1, 6.6], push: 1.2 }), H(11, 13, [-.05, .5, .95, 1.9], { dmg: 44, stop: 6, stun: 30, guard: 14, launch: [1, 6.2], push: 1 }), H(17, 20, [-.05, .5, 1.05, 2.0], { dmg: 74, stop: 12, stun: 32, guard: 15, launch: [2.8, 6.8], kind: 'heavy', wall: true })] },
      jS: { name: 'DEAD DROP', total: 90, air: true, special: true, dive: [9, 5.2, -8.6], lag: 11, hits: [H(9, 90, [-.05, .56, .8, 1.0], { dmg: 74, stop: 10, stun: 24, guard: 16, level: 'over', kind: 'heavy', push: 2.6, slam: [2, -6], hop: 4.6 })] },
      'jS+': { clip: 'jS', cost: 1, name: 'DEAD DROP', total: 90, air: true, special: true, dive: [9, 6.0, -9.6], lag: 9, hits: [H(9, 90, [-.05, .52, .84, 1.05], { dmg: 88, stop: 11, stun: 26, guard: 18, level: 'over', kind: 'heavy', push: 2.4, slam: [1.4, -8.5], bounce: 6.0, hop: 4.6 })] },
      T: { name: 'LAST LIGHT', total: 74, super: true, cost: 3, invulnerable: [0, 14], drive: [[8, 20, 7.5]], hits: [H(12, 20, [-.1, .3, 1.35, 1.8], { dmg: 270, stop: 10, stun: 30, guard: 22, kind: 'heavy', cinema: 'lastlight', push: 5 })] },
      G: { total: 34, grab: true, at: [5, 7], dmg: 130, cinema: 'throwSable' },
    },
  },
  mako: {
    name: 'MAKO', walk: 1.65, back: 1.3, start: 9, dash: 4.9, dashF: 22, backF: 25, jump: 6.1, drift: 2.0, gravity: 18, wide: .40, tall: 1.76, low: 1.34, chin: 1.2, weight: 1.35, hp: 1060, throwReach: 1.2,
    moves: {
      A: { total: 21, chain: ['B', 'C', 'dA', 'dB', 'dC'], next: 'B', step: .2, hits: [H(7, 9, [.1, 1.2, 1.12, 1.62], { dmg: 42, stop: 6, stun: 18, guard: 12, level: 'high' })] },
      B: { total: 33, chain: ['C', 'dC'], next: 'C', step: .5, armor: [6, 14, 1, 'light'], hits: [H(12, 15, [.1, .85, 1.22, 1.5], { dmg: 72, stop: 10, stun: 25, guard: 16, push: 2.6, kind: 'heavy' })] },
      C: { total: 48, chain: [], next: 'fS', step: .55, armor: [6, 19, 1], hits: [H(20, 23, [.0, .15, 1.32, 2.0], { dmg: 118, stop: 12, stun: 30, guard: 21, level: 'over', kind: 'crush', slam: [1.4, -8], push: 3 })] },
      dA: { total: 22, low: true, chain: ['dB', 'dC', 'B'], next: 'dB', hits: [H(7, 9, [.1, 0, 1.14, .5], { dmg: 36, stop: 6, stun: 17, guard: 11, level: 'low', kind: 'light' })] },
      dB: { total: 37, low: true, chain: ['dC'], hits: [H(13, 16, [.05, 0, 1.42, .48], { dmg: 64, stop: 10, stun: 24, guard: 15, level: 'low', trip: [1.6, 3], kind: 'heavy' })] },
      dC: { total: 46, low: true, chain: [], chase: true, hits: [H(14, 18, [.05, .5, 1.1, 2.3], { dmg: 104, stop: 12, stun: 34, guard: 19, launch: [1.0, 7.3], kind: 'heavy' })] },
      jA: { total: 34, air: true, chain: ['jB', 'jC'], next: 'jB', hits: [H(7, 13, [-.1, .8, .66, 1.2], { dmg: 44, stop: 6, stun: 20, guard: 13, level: 'over', hop: 1.8 })] },
      jB: { total: 38, air: true, chain: ['jC'], next: 'jC', hits: [H(10, 16, [-.1, 1.03, 1.04, 1.32], { dmg: 74, stop: 10, stun: 23, guard: 15, level: 'over', kind: 'heavy', hop: 1.6 })] },
      jC: { total: 60, air: true, chain: [], quake: true, lag: 18, hits: [H(13, 60, [-.3, .88, .8, 1.45], { dmg: 104, stop: 12, stun: 28, guard: 19, level: 'over', kind: 'crush', slam: [1.2, -9] })] },
      S: { name: 'RIVET GUN', total: 58, special: true, near: 1.02, drive: [[6, 17, 5.2], [18, 33, 1.6]], hits: RUSH(1.24, { dmg: 40, stop: 10, stun: 24, guard: 21, push: 4, trip: [2.6, 3.4] }) },
      'S+': { clip: 'S', cost: 1, name: 'RIVET GUN', total: 58, special: true, near: 1.02, armor: [4, 17, 1], pace: [[1, 17, 1.35], [36, 58, 1.6]], drive: [[4, 17, 6.8], [18, 33, 1.8]], hits: RUSH(1.3, { dmg: 58, stop: 12, stun: 30, guard: 24, push: .2, trip: [-.5, 6.2] }) },
      fS: { name: 'FREIGHT', total: 50, special: true, armor: [5, 26, 1], drive: [[9, 27, 6.0], [28, 38, 1.2]], hits: [H(12, 27, [-.1, .5, .95, 1.75], { dmg: 106, stop: 12, stun: 30, guard: 20, push: 5.6, kind: 'heavy', wall: true, trip: [5.2, 3.6] })] },
      'fS+': { clip: 'fS', cost: 1, name: 'FREIGHT', total: 50, special: true, armor: [1, 27, 3], drive: [[7, 27, 7.4], [28, 38, 1.2]], hits: [H(12, 27, [-.1, .5, 1.0, 1.8], { dmg: 146, stop: 12, stun: 32, guard: 24, push: 6.2, kind: 'crush', wall: true, trip: [6.4, 4.2] })] },
      dS: { name: 'AFTERSHOCK', total: 52, special: true, quakeAt: 19, hits: [H(19, 21, [-.9, 0, 1.15, .7], { dmg: 58, stop: 11, stun: 30, guard: 17, level: 'low', kind: 'crush', launch: [.7, 5.4] })], shots: [{ at: 20, x: .9, y: .1, v: 5.2, r: .34, life: .62, dmg: 44, stop: 9, stun: 26, guard: 16, push: 2.6, kind: 'crush', look: 'wave', level: 'low', trip: [1.2, 4.4] }] },
      'dS+': { clip: 'dS', cost: 1, name: 'AFTERSHOCK', total: 52, special: true, quakeAt: 19, invulnerable: [0, 12], armor: [13, 21, 2], hits: [H(19, 21, [-1.4, 0, 1.6, 1.0], { dmg: 96, stop: 12, stun: 32, guard: 19, level: 'low', kind: 'crush', launch: [.8, 6.6] })], shots: [{ at: 20, x: .9, y: .1, v: 6.4, r: .36, life: .95, dmg: 60, stop: 9, stun: 28, guard: 18, push: 2.8, kind: 'crush', look: 'wave', level: 'low', trip: [1.0, 5.0] }] },
      jS: { name: 'DEAD WEIGHT', total: 90, air: true, special: true, quake: true, dive: [11, 1.6, -11], lag: 18, hits: [H(11, 90, [-.35, .86, .78, 1.5], { dmg: 112, stop: 12, stun: 30, guard: 20, level: 'over', kind: 'crush', slam: [1.6, -9] })] },
      'jS+': { clip: 'jS', cost: 1, name: 'DEAD WEIGHT', total: 90, air: true, special: true, quake: true, armor: [1, 90, 1], dive: [11, 2.6, -13], lag: 13, hits: [H(11, 90, [-.45, .8, .84, 1.55], { dmg: 132, stop: 12, stun: 32, guard: 22, level: 'over', kind: 'crush', slam: [1.2, -9], bounce: 5.6 })] },
      T: { name: 'STEEL MILL', total: 82, super: true, cost: 3, invulnerable: [0, 16], armor: [1, 26, 9], drive: [[10, 24, 6.2]], hits: [H(13, 24, [-.1, .3, 1.35, 1.9], { dmg: 300, stop: 12, stun: 34, guard: 24, kind: 'crush', cinema: 'steelmill', push: 5 })] },
      G: { total: 42, grab: true, at: [7, 9], dmg: 128, cinema: 'throwMako' },
      fG: { clip: 'G', name: 'HAULER', total: 42, grab: true, at: [7, 9], reach: 1.7, dmg: 166, cinema: 'throwMako', firm: true, pace: [[1, 6, .55], [10, 42, .8]] },
    },
  },
}

// Scenes that take over for a while: how long they last, when each blow lands, and where both end up (in front of the attacker).
// tech: so many steps the grabbed one can still tear loose
export const CINEMA = {
  lastlight: { len: 214, hits: [[26, .05], [38, .05], [50, .05], [60, .05], [69, .05], [77, .05], [84, .05], [90, .05], [95, .05], [100, .05], [104, .05], [152, .45]], end: { gap: 1.9, fall: [3.0, 3.6], y: .5 } },
  steelmill: { len: 236, hits: [[34, .12], [72, .16], [110, .16], [150, .16], [196, .40]], end: { gap: 1.7, fall: [2.2, 4.2], y: .3 } },
  throwSable: { len: 74, hits: [[14, .2], [38, .8]], end: { gap: 1.75, fall: [2.0, 2.6], y: .35 }, tech: 9 },
  throwMako: { len: 86, hits: [[52, 1]], end: { gap: 1.35, fall: [1.4, 3.0], y: .1 }, tech: 9 },
}
// the same scenes played by the recorded fighters. own, gap: where both are at the end, lie: the other one stays on the floor
export const CINEMA_RECORDED = {
  lastlight: { len: 300, hits: [[20, .1], [44, .1], [58, .1], [92, .1], [132, .1], [230, .5]], end: { own: -.73, gap: .38, lie: true } },
  steelmill: { len: 260, hits: [[14, .1], [44, .15], [84, .15], [116, .4], [168, .2]], end: { own: -.27, gap: 2.39, lie: true } },
  throwSable: { len: 92, hits: [[62, 1]], end: { own: .60, gap: -1.38, lie: true }, tech: 9 },
  throwMako: { len: 96, hits: [[70, 1]], end: { own: .03, gap: 1.45, lie: true }, tech: 9 },
}
// keys: what the winner presses: down, fwd (toward the loser), back (away from them), then a button
export const FINISHERS = {
  sable: [{ id: 'cuts', name: 'THOUSAND CUTS', keys: ['down', 'down', 'S'] }, { id: 'gears', name: 'INTO THE GEARS', keys: ['back', 'fwd', 'C'] }],
  mako: [{ id: 'furnace', name: 'FURNACE', keys: ['down', 'down', 'S'] }, { id: 'breaker', name: 'BONEBREAKER', keys: ['back', 'fwd', 'C'] }],
}
// how high over the feet the fist or the foot is when it meets the other body, one number for every blow of a move. Measured on the recorded takes.
// There the sparks fly, and it decides whether the head, the belly or the legs give way
const MEET = {
  sable: { A: [1.32], B: [1.14], C: [1.5], dA: [.46], dB: [.2], dC: [1.36], jA: [.92], jB: [1.0], jC: [.7], fS: [.95, .95, 1.0], dS: [.9, .85, 1.25], jS: [.6] },
  mako: { A: [1.4], B: [1.44], C: [1.46], dA: [.46], dB: [.24], dC: [1.36], jA: [.92], jB: [1.12], jC: [1.0], S: [1.42, 1.46, 1.42, 1.46], fS: [1.12], dS: [.35], jS: [1.0] },
}
// every move has a list of blows, a list of shots, the name of its clip and its own name
for (const f of Object.values(FIGHTERS)) for (const [id, m] of Object.entries(f.moves)) { m.id = id; m.clip ||= id; m.hits ||= []; m.shots ||= []; m.hot = id.endsWith('+'); m.hits.forEach((h, i) => { h.meet = MEET[f.name.toLowerCase()][m.clip]?.[i] }) }

// The free bodies strike with clips made by hand: the same moves, but fists and feet end elsewhere. Only what differs, measured on the picture (test/contact.test.js).
// to: how far each blow reaches, up to a body that already gives way   box: the whole box   at: the frames it hits on   front: how thick the body is, seen from the side
// fit: another distance to meet at, also { mako: .. } for one of them only, 0 when no limb meets the body (a stamp, a scene)
const SEEN = {
  sable: [{ wide: .30, front: .13, throwReach: 1.0, chin: 1.17 }, {
    A: { step: .3 }, B: { to: [1.17] }, C: { step: .85, to: [.97], fit: { sable: .87, mako: 1.07 } }, dA: { step: .1, to: [1.02] }, dB: { step: .35, to: [.92] }, dC: { step: .45, to: [.78] },
    jA: { box: [-.05, .40, 1.0, .85] }, jB: { box: [-.05, .75, .98, 1.2] }, jC: { at: [12, 16], box: [-.05, .3, 1.0, 1.35] },
    fS: { to: [1.04, 1.0, .9] }, 'fS+': { to: [1.04, 1.0, .9] }, dS: { to: [1.02, 1.0, 1.0] }, 'dS+': { to: [1.02, 1.0, 1.0] }, jS: { box: [-.05, .05, .68, .65] }, 'jS+': { box: [-.05, .05, .70, .7] }, T: { to: [.98], fit: 0 },
  }],
  mako: [{ wide: .46, front: .19, throwReach: 1.25, tall: 2.02, low: 1.42, chin: 1.45, hp: 1080 }, {
    A: { to: [1.05] }, B: { to: [1.10] }, C: { to: [1.30] }, dA: { to: [1.21] }, dB: { step: .4, to: [1.04] }, dC: { step: .65, total: 45, pace: [[1, 11, .78]], at: [11, 15], to: [.75] },
    jA: { box: [-.1, .5, .76, 1.2] }, jB: { box: [-.1, .6, 1.04, 1.3] }, jC: { box: [-.45, -.05, .6, .8], fit: 0 }, S: { fit: 0 }, 'S+': { fit: 0 }, 'fS+': { to: [.97] }, dS: { fit: 1.1 }, 'dS+': { fit: 1.1 },
    jS: { box: [-.5, .7, .8, 1.3], fit: 0 }, 'jS+': { box: [-.6, .65, .9, 1.35], fit: 0 }, T: { to: [1.30], fit: 0 },
  }],
}
const bend = (m, { to, box, at, fit, ...rest } = {}) => ({ ...m, ...rest, hits: m.hits.map((h, i) => ({ ...h, ...(at && { from: at[0], to: at[1] }), box: box || (to ? [h.box[0], h.box[1], to[i], h.box[3]] : h.box), meet: undefined, ...(fit !== undefined && { fit }) })) })          // meet is measured on the recorded takes
export const FREE = Object.fromEntries(Object.entries(SEEN).map(([who, [body, moves]]) => [who, { ...FIGHTERS[who], ...body, moves: Object.fromEntries(Object.entries(FIGHTERS[who].moves).map(([id, m]) => [id, bend(m, moves[id])])) }]))
// what Match needs for them: their numbers, and that a blow closes the last gap itself
export const FREE_RULES = { fighters: FREE, meets: true }
