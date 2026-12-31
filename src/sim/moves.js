import { createMage } from '../../ranger/rules.js'

// Every move as data: frames at 60 a second, reach in metres, what it does when it lands. The animations hit on the same frames.
// hits: [from, to, [x0, y0, x1, y1], { dmg, stop, stun, guard, push, level, kind, ... }]
//   level: high (duck under it), mid, low (block crouching), over (block standing)   kind: how it sounds and what it does to the body
//   launch: [forward, up] sends them flying   trip: off their feet   slam: into the floor   wall: sticks them to the wall   bounce: up again from the floor
//   haul: the floor under them comes along: they end up so many metres in front of the one who pulls. A guard slides half of the way
//   j: how much the blow wears a combo out, when it is not the usual amount of its kind
// A name that ends in + is the hot version: it costs one bar (`cost`) and uses the clip of the plain move (`clip`).
//   next: what the same button does when it is pressed again after the blow landed   chain: what other buttons may follow
//   armor: [from, to, blows, 'light']: shrugs blows off, 'light' only small ones   lag: steps on the floor after an air move
//   drive: [[from, to, speed], ...] runs forward   near: a run stops this close in front of the other one
//   pace: [[from, to, speed], ...] plays part of the clip slower or faster, so a move can wind up longer without a new clip
//   whole: nothing may follow before the last blow of the move is out
//   loose: [[from, to, height], ...]: not on the feet. The body starts that high, so low blows and floor waves pass under it, no hand gets hold of it, and a blow that lands throws it over
//   duck: [[from, to, height], ...]: the body is no higher than this. What comes in above it passes over
//   gone: [from, to]: burnt to ash and out of the hall between these two steps. Nothing meets them, they meet nothing. At the second one they come out `behind` metres behind the back of the other one, or in front where a wall leaves no room
//   statue: { at, life, stun, tough }: on step `at` they leave themselves standing there in stone, for `life` steps. Who comes or strikes into it is stone for `stun` steps. It stops one shot, and `tough` more
//   drops: [{ mark, at, fall, wide, ... }]: something heavy that hangs from the crane. On step `mark` the place is chosen, where the other one stands right then, on step `at` it is let go, and `fall` steps later it is down. It reaches `wide` metres to each side and breaks on whatever it meets. Who is stopped before `at` lets nothing fall. With `armor` the first blow does not stop them
//   coals: { at, from, to, lit, life, touches, dmg, stun }: on step `at` burning coals lie on the floor between `from` and `to` metres in front of them, unless the blow of the move was blocked. `lit` steps later they have caught, and burn until step `life`. Whoever of the other side has a foot on that floor burns it, whatever they do, and hops out the shorter way: no guard helps against a floor. After so many `touches` the strip is used up. A body that lies on it puts it out
//   again: a second blow of its own on the same button, reached by `next`. It counts in full, the rest of the easy string does not
//   one: only one own shot may fly at a time. While it does, the button gives the move named here. With `each` a ball counts only for a ball and a bolt only for a bolt, so the two may fly together
//   keep: [step, id]: whoever has kept the button down until this step does the move named here from then on. Both share their clip, so nothing shows before that
//   shots may be `tough`: such a shot goes through the first one it meets
// FIGHTERS are the numbers of the recorded fighters, FREE those of the free bodies, whose limbs end elsewhere. Match takes one of the two (`fighters`).
// Every fighter is a kit of numbers. The STYLE is what sounds, scenes, finishers and voices go by: two kits may share one (docs/MOCAP.md: one more fighter)
const H = (from, to, box, o) => ({ from, to, box, level: 'mid', kind: 'solid', push: 1.6, ...o })
// four blows in one run
const RUSH = (reach, end) => [18, 23, 28, 33].map((f, i) => H(f, f + 3, [.05, .75, reach, 1.85], i < 3 ? { dmg: 20, stop: 5, stun: 24, guard: 14, push: 1.1, kind: 'light', j: .4 } : { kind: 'heavy', j: .4, ...end }))

export const FIGHTERS = {
  sable: {
    name: 'SABLE', walk: 2.55, back: 2.05, start: 6, dash: 6.6, dashF: 17, backF: 20, jump: 6.5, drift: 2.7, gravity: 17.5, wide: .24, tall: 1.62, low: 1.08, chin: 1.1, weight: 1, hp: 1000, throwReach: .92, wallJump: true,
    moves: {
      A: { total: 16, chain: ['B', 'C', 'dA', 'dB', 'dC'], next: 'B', step: .25, hits: [H(5, 7, [.1, 1.12, .92, 1.5], { dmg: 34, stop: 5, stun: 16, guard: 11, level: 'high', kind: 'light' })] },
      B: { total: 28, chain: ['C', 'dB', 'dC'], next: 'dB', step: .45, hits: [H(8, 11, [.1, .78, 1.14, 1.3], { dmg: 66, stop: 8, stun: 21, guard: 14, push: 2.2 })] },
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
      // she burns up where she stands, and the next thing they feel is in their back. Until she is gone anything stops her, and who has turned round by then makes her pay for it
      bS: { name: 'VANISH', total: 62, special: true, gone: [12, 30], behind: .98, hits: [H(37, 40, [-.05, .6, 1.12, 1.6], { dmg: 86, stop: 11, stun: 28, guard: 13, push: 2.6, kind: 'heavy' })] },
      'bS+': { clip: 'bS', cost: 1, name: 'VANISH', total: 62, special: true, gone: [12, 30], behind: .98, pace: [[1, 36, 1.5]], hits: [H(37, 40, [-.05, .5, 1.18, 1.7], { dmg: 124, stop: 12, stun: 32, guard: 17, push: 3.2, kind: 'heavy', wall: true, trip: [3.4, 4.2] })] },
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
      // he hauls on the chain of the crane, and a red-hot casting comes down where they stood when he took hold of it. It never looks again: a step or two away and it strikes the bare floor. The hot one lets a second go, on the place they have run to
      bS: { clip: 'C', name: 'DROP FORGE', total: 50, special: true, pace: [[1, 14, .8]], drops: [{ mark: 5, at: 20, fall: 22, wide: .26, dmg: 92, stop: 12, stun: 30, guard: 18, push: 3, level: 'over', kind: 'crush', slam: [1.2, -8] }] },
      'bS+': { clip: 'C', cost: 1, name: 'DROP FORGE', total: 56, special: true, armor: [3, 20, 1], pace: [[24, 40, .8]], drops: [{ mark: 5, at: 20, fall: 22, wide: .26, dmg: 88, stop: 11, stun: 32, guard: 20, push: 2.4, level: 'over', kind: 'crush', slam: [.9, -8], bounce: 5.2 }, { mark: 21, at: 30, fall: 22, wide: .26, dmg: 88, stop: 12, stun: 32, guard: 20, push: 3, level: 'over', kind: 'crush', slam: [1.2, -8] }] },
      jS: { name: 'DEAD WEIGHT', total: 90, air: true, special: true, quake: true, dive: [11, 1.6, -11], lag: 18, hits: [H(11, 90, [-.35, .86, .78, 1.5], { dmg: 112, stop: 12, stun: 30, guard: 20, level: 'over', kind: 'crush', slam: [1.6, -9] })] },
      'jS+': { clip: 'jS', cost: 1, name: 'DEAD WEIGHT', total: 90, air: true, special: true, quake: true, armor: [1, 90, 1], dive: [11, 2.6, -13], lag: 13, hits: [H(11, 90, [-.45, .8, .84, 1.55], { dmg: 132, stop: 12, stun: 32, guard: 22, level: 'over', kind: 'crush', slam: [1.2, -9], bounce: 5.6 })] },
      T: { name: 'STEEL MILL', total: 82, super: true, cost: 3, invulnerable: [0, 16], armor: [1, 26, 9], drive: [[10, 24, 6.2]], hits: [H(13, 24, [-.1, .3, 1.35, 1.9], { dmg: 300, stop: 12, stun: 34, guard: 24, kind: 'crush', cinema: 'steelmill', push: 5 })] },
      G: { total: 42, grab: true, at: [7, 9], dmg: 128, cinema: 'throwMako' },
      fG: { clip: 'G', name: 'HAULER', total: 42, grab: true, at: [7, 9], reach: 1.7, dmg: 166, cinema: 'throwMako', firm: true, pace: [[1, 6, .55], [10, 42, .8]] },
    },
  },
}

export const STYLE = { sable: 'sable', mako: 'mako', vesper: 'sable', flint: 'mako', wren: 'sable', bram: 'mako', ranger: 'sable' }
// a kit that starts from the moves of another one: a copy, so nothing here ever touches those two
const from = (id) => JSON.parse(JSON.stringify(FIGHTERS[id])), SABLE = from('sable'), MAKO = from('mako')
// VESPER keeps you away with fire, jumps over low blows and beats jumps. Up close she is slow, and without a bar nothing gets her out for free. Only what differs from Sable
FIGHTERS.vesper = {
  ...SABLE, name: 'VESPER', walk: 2.4, back: 2.0, dash: 6.2, hp: 960,
  moves: {
    ...SABLE.moves,
    B: { total: 34, chain: ['C', 'dB', 'dC'], next: 'dB', step: .4, whole: true, hits: [H(9, 11, [.1, .7, 1.04, 1.3], { dmg: 32, stop: 5, stun: 20, guard: 15, push: .9, kind: 'light' }), H(17, 19, [.1, .9, 1.06, 1.7], { dmg: 42, stop: 6, stun: 21, guard: 13, push: 2.2, j: .8 })] },
    C: { total: 38, chain: [], next: 'fS', step: .35, hits: [H(13, 16, [.1, 1.08, 1.4, 1.85], { dmg: 104, stop: 11, stun: 28, guard: 17, push: 3.2, level: 'high', kind: 'heavy', wall: true, spin: true })] },
    S: { name: 'FLASHPOINT', total: 48, special: true, one: 'B', shots: [{ at: 18, x: .74, y: 1.10, v: 5.4, r: .24, life: 1.7, dmg: 60, stop: 8, stun: 24, guard: 17, push: 2.8, kind: 'solid', look: 'fire' }] },
    'S+': { clip: 'S', cost: 1, name: 'FLASHPOINT', total: 48, special: true, one: 'B', pace: [[1, 17, 1.35]], shots: [{ at: 18, x: .74, y: 1.10, v: 7.2, r: .34, life: 1.4, dmg: 118, stop: 11, stun: 28, guard: 20, push: 3.4, kind: 'heavy', look: 'fire', tough: 1, trip: [3.0, 4.2] }] },
    fS: { name: 'BACKDRAFT', total: 52, special: true, loose: [[11, 33, .5]], drive: [[2, 11, 3.2], [12, 28, 3.1], [29, 44, 2.0]], hits: [H(19, 21, [-.1, .7, .98, 1.75], { dmg: 46, stop: 6, stun: 26, guard: 17, push: 2.6, hold: true }), H(27, 30, [-.1, .6, 1.06, 1.8], { dmg: 62, stop: 11, stun: 28, guard: 16, push: 3.2, kind: 'heavy', wall: true, trip: [3.2, 4.0] })] },
    'fS+': { clip: 'fS', cost: 1, name: 'BACKDRAFT', total: 52, special: true, loose: [[9, 33, .5]], pace: [[1, 18, 1.4]], drive: [[2, 28, 4.6], [29, 44, 2.0]], hits: [H(19, 21, [-.1, .7, 1.04, 1.75], { dmg: 52, stop: 6, stun: 28, guard: 18, push: 2.8, hold: true, j: .5 }), H(27, 30, [-.1, .6, 1.12, 1.8], { dmg: 86, stop: 12, stun: 30, guard: 18, push: 3.4, kind: 'heavy', wall: true, launch: [1.6, 6.4] })] },
    dS: { name: 'UPDRAFT', total: 50, special: true, invulnerable: [1, 7], hits: [H(7, 9, [-.05, .5, 1.0, 1.6], { dmg: 48, stop: 5, stun: 30, guard: 15, launch: [.7, 6.2], push: 1.2 }), H(11, 14, [-.15, .8, .82, 2.05], { dmg: 66, stop: 11, stun: 32, guard: 15, launch: [1.8, 6.6], kind: 'heavy' })] },
    'dS+': { clip: 'dS', cost: 1, name: 'UPDRAFT', total: 50, special: true, invulnerable: [0, 17], hits: [H(7, 9, [-.05, .3, 1.08, 1.6], { dmg: 60, stop: 6, stun: 30, guard: 16, launch: [.7, 6.4], push: 1.2 }), H(11, 14, [-.15, .6, .92, 2.05], { dmg: 92, stop: 12, stun: 32, guard: 16, launch: [2.6, 6.8], kind: 'heavy', wall: true })] },
    // a bow of fire, drawn low. The arrow flies at the height of the shins: over it, or down behind the guard. As deep as she stands, what comes high passes over her. The hot one sends a second at the height of the head, for those who jumped
    bS: { name: 'GROUNDFIRE', total: 52, special: true, duck: [[8, 34, 1.2]], one: 'B', shots: [{ at: 21, x: .80, y: .30, v: 9.6, r: .10, life: .9, dmg: 54, stop: 7, stun: 24, guard: 15, push: 1.8, kind: 'solid', look: 'arrow', level: 'low', trip: [1.2, 3.2] }] },
    'bS+': { clip: 'bS2', cost: 1, name: 'GROUNDFIRE', total: 58, special: true, duck: [[8, 24, 1.2]], one: 'B', pace: [[1, 20, 1.3]], shots: [{ at: 21, x: .80, y: .30, v: 10.4, r: .10, life: .9, dmg: 62, stop: 7, stun: 26, guard: 16, push: 1.4, kind: 'solid', look: 'arrow', level: 'low', trip: [.9, 4.6] }, { at: 37, x: .80, y: 1.52, v: 10.4, r: .11, life: .9, dmg: 74, stop: 9, stun: 28, guard: 17, push: 2.6, kind: 'heavy', look: 'arrow', trip: [2.8, 4.0] }] },
    jS: { ...SABLE.moves.jS, name: 'DOWNFALL' }, 'jS+': { ...SABLE.moves['jS+'], name: 'DOWNFALL' },
  },
}
// FLINT walks through one blow and gets hold of you. He throws nothing, so he has to go over what flies with Wrecking Ball, which lies in the air as high as a chest, or take it on the armour of Deadbolt. Only what differs from Mako
FIGHTERS.flint = {
  ...MAKO, name: 'FLINT', walk: 1.75, back: 1.35, hp: 1120,
  moves: {
    ...MAKO.moves,
    B: { total: 32, chain: ['C', 'dC'], next: 'dC', step: .35, hits: [H(11, 14, [.1, .6, 1.16, 1.3], { dmg: 72, stop: 9, stun: 29, guard: 15, push: 1.8, kind: 'heavy' })] },
    C: { total: 46, chain: [], next: 'fS', step: .3, armor: [6, 15, 1, 'light'], hits: [H(18, 21, [.1, 1.1, 1.5, 2.0], { dmg: 116, stop: 12, stun: 31, guard: 19, push: 3.2, level: 'high', kind: 'heavy', wall: true, spin: true })] },
    S: { name: 'DEADBOLT', total: 46, special: true, step: .55, armor: [3, 15, 2], hits: [H(15, 19, [.05, .8, .66, 1.75], { dmg: 96, stop: 12, stun: 46, guard: 12, push: 1.0, kind: 'heavy' })] },
    'S+': { clip: 'S', cost: 1, name: 'DEADBOLT', total: 46, special: true, step: .8, pace: [[1, 14, 1.2]], armor: [1, 19, 4], hits: [H(15, 19, [.05, .8, .72, 1.75], { dmg: 128, stop: 12, stun: 34, guard: 44, push: 1.0, kind: 'crush', wall: true, trip: [5.0, 3.6] })] },
    fS: { name: 'WRECKING BALL', total: 74, special: true, loose: [[14, 15, .7], [16, 24, 1.4], [25, 28, .6], [29, 64, 0]], drive: [[9, 25, 4.0]], hits: [H(19, 25, [-.1, .7, 1.1, 1.8], { dmg: 138, stop: 12, stun: 34, guard: 22, push: 6.4, kind: 'crush', wall: true, trip: [6.4, 4.0] })] },
    'fS+': { clip: 'fS', cost: 1, name: 'WRECKING BALL', total: 74, special: true, loose: [[12, 15, .7], [16, 24, 1.4], [25, 28, .6], [29, 64, 0]], pace: [[1, 18, 1.4], [36, 74, 1.3]], drive: [[7, 25, 5.4]], hits: [H(19, 25, [-.1, .6, 1.16, 1.85], { dmg: 176, stop: 12, stun: 36, guard: 26, push: 6.6, kind: 'crush', wall: true, trip: [7.0, 4.4] })] },
    dS: { name: 'TREMOR', total: 50, special: true, quakeAt: 20, hits: [H(20, 22, [-1.5, 0, 1.9, .35], { dmg: 80, stop: 11, stun: 28, guard: 17, level: 'low', kind: 'crush', push: 1.8, trip: [.9, 4.2] })] },
    'dS+': { clip: 'dS', cost: 1, name: 'TREMOR', total: 50, special: true, quakeAt: 20, invulnerable: [0, 12], armor: [13, 22, 2], hits: [H(20, 22, [-1.9, 0, 2.4, .5], { dmg: 112, stop: 12, stun: 32, guard: 19, level: 'low', kind: 'crush', push: 1.8, launch: [.8, 6.2] })] },
    // a hop back, and he still stands there, in stone. Nobody should walk into it, and nobody should hit it
    bS: { name: 'HEADSTONE', total: 44, special: true, drive: [[11, 27, -4.6]], statue: { at: 10, life: 180, stun: 62 } },
    'bS+': { clip: 'bS', cost: 1, name: 'HEADSTONE', total: 44, special: true, invulnerable: [0, 9], pace: [[1, 8, 2]], drive: [[11, 27, -5.4]], statue: { at: 10, life: 240, stun: 82, tough: 1 } },
    jS: { ...MAKO.moves.jS, name: 'ANVIL' }, 'jS+': { ...MAKO.moves['jS+'], name: 'ANVIL' },
    fG: { ...MAKO.moves.fG, reach: 1.8 },
  },
}
// WREN fights capoeira: kicks only, long legs, never still. She ducks under what comes high, wheels over what comes low, and sweeps the floor. No shot, no way out without a bar, little health. Only what differs from Sable
FIGHTERS.wren = {
  ...SABLE, name: 'WREN', walk: 2.7, back: 2.3, dash: 7.0, hp: 920,
  moves: {
    ...SABLE.moves,
    A: { total: 19, chain: ['AA', 'B', 'C', 'dA', 'dB', 'dC'], next: 'AA', step: .15, hits: [H(6, 8, [.1, .7, 1.16, 1.25], { dmg: 36, stop: 5, stun: 17, guard: 11, kind: 'light' })] },
    AA: { total: 25, again: true, chain: ['B', 'C', 'dB', 'dC'], next: 'dB', step: .3, hits: [H(9, 11, [.1, 1.1, 1.2, 1.7], { dmg: 52, stop: 6, stun: 20, guard: 13, level: 'high', kind: 'light' })] },
    B: { total: 31, chain: ['C', 'dB', 'dC'], next: 'C', step: .35, hits: [H(9, 12, [.1, .8, 1.3, 1.5], { dmg: 72, stop: 8, stun: 25, guard: 14, push: 2.9 })] },
    C: { total: 40, chain: [], next: 'S', step: .6, hits: [H(13, 16, [.1, 1.02, 1.26, 1.85], { dmg: 98, stop: 11, stun: 28, guard: 17, push: 3.0, level: 'high', kind: 'heavy', wall: true, spin: true })] },
    fC: { name: 'ARMADA', total: 48, chain: [], drive: [[3, 26, 3.0]], hits: [H(26, 29, [.0, 1.05, 1.02, 1.85], { dmg: 124, stop: 12, stun: 30, guard: 20, push: 3.4, level: 'high', kind: 'heavy', wall: true, spin: true, trip: [3.6, 3.8] })] },
    dA: { total: 24, low: true, chain: ['dB', 'dC', 'B', 'C'], next: 'dB', hits: [H(7, 10, [.1, 0, 1.12, .35], { dmg: 34, stop: 5, stun: 18, guard: 10, level: 'low', kind: 'light' })] },
    dB: { total: 36, low: true, chain: ['dC'], hits: [H(12, 16, [.05, 0, 1.24, .34], { dmg: 68, stop: 8, stun: 22, guard: 13, level: 'low', trip: [1.2, 2.6] })] },
    S: { name: 'COMPASS', total: 50, special: true, duck: [[14, 30, .85]], drive: [[3, 20, 2.4]], hits: [H(20, 23, [.0, .6, 1.2, 1.5], { dmg: 102, stop: 11, stun: 30, guard: 17, push: 3.0, kind: 'heavy', spin: true, wall: true, trip: [2.8, 3.8] })] },
    'S+': { clip: 'S', cost: 1, name: 'COMPASS', total: 50, special: true, duck: [[8, 30, .85]], pace: [[1, 19, 1.35]], drive: [[2, 20, 3.4]], hits: [H(20, 23, [.0, .5, 1.26, 1.6], { dmg: 128, stop: 12, stun: 32, guard: 19, push: 3.2, kind: 'heavy', spin: true, wall: true, launch: [2.0, 6.6] })] },
    fS: { name: 'CARTWHEEL', total: 56, special: true, loose: [[11, 38, .35]], drive: [[2, 36, 2.9], [37, 44, 1.2]], hits: [H(20, 22, [-.1, .6, 1.04, 1.6], { dmg: 50, stop: 6, stun: 26, guard: 17, push: 2.8, level: 'over', hold: true }), H(28, 31, [-.1, .6, 1.08, 1.7], { dmg: 66, stop: 11, stun: 28, guard: 16, push: 3.0, level: 'over', kind: 'heavy', trip: [2.4, 3.4] })] },
    'fS+': { clip: 'fS', cost: 1, name: 'CARTWHEEL', total: 56, special: true, loose: [[8, 38, .35]], pace: [[1, 19, 1.35]], drive: [[2, 36, 4.0], [37, 44, 1.2]], hits: [H(20, 22, [-.1, .6, 1.08, 1.6], { dmg: 58, stop: 6, stun: 28, guard: 18, push: 3.0, level: 'over', hold: true, j: .5 }), H(28, 31, [-.1, .6, 1.12, 1.7], { dmg: 88, stop: 12, stun: 30, guard: 18, push: 3.0, level: 'over', kind: 'heavy', slam: [1.4, -8], bounce: 6.0 })] },
    dS: { name: 'WINDFALL', total: 60, special: true, low: true, drive: [[4, 30, 1.0]], hits: [H(14, 18, [.05, 0, 1.12, .34], { dmg: 42, stop: 6, stun: 34, guard: 19, push: .8, level: 'low', trip: [.5, 3.4] }), H(31, 34, [.0, .7, 1.02, 1.8], { dmg: 72, stop: 11, stun: 30, guard: 16, push: 3.2, kind: 'heavy', wall: true, spin: true, trip: [3.2, 3.6] })] },
    'dS+': { clip: 'dS', cost: 1, name: 'WINDFALL', total: 60, special: true, low: true, invulnerable: [0, 16], pace: [[1, 13, 1.5], [19, 30, 1.2]], drive: [[4, 30, 1.6]], hits: [H(14, 18, [.0, 0, 1.2, .5], { dmg: 52, stop: 8, stun: 34, guard: 19, push: .8, level: 'low', trip: [.5, 3.4] }), H(31, 34, [.0, .6, 1.1, 1.85], { dmg: 96, stop: 12, stun: 32, guard: 18, push: 3.4, kind: 'heavy', wall: true, spin: true, launch: [2.2, 6.6] })] },
    // she strikes her heel over the steel like a match, and burning coals lie between the two
    bS: { clip: 'dB', name: 'HOTFOOT', total: 36, special: true, low: true, pace: [[17, 36, .8]], hits: [H(12, 16, [.05, 0, 1.24, .34], { dmg: 52, stop: 8, stun: 22, guard: 13, level: 'low', trip: [1.2, 2.6] })], coals: { at: 17, from: 1.0, to: 2.1, lit: 12, life: 150, touches: 1, dmg: 38, stun: 20 } },
    'bS+': { clip: 'dB', cost: 1, name: 'HOTFOOT', total: 36, special: true, low: true, invulnerable: [0, 8], pace: [[1, 11, 1.2]], hits: [H(12, 16, [.05, 0, 1.30, .40], { dmg: 72, stop: 10, stun: 24, guard: 15, level: 'low', kind: 'heavy', trip: [1.4, 3.0] })], coals: { at: 17, from: 1.0, to: 2.35, lit: 10, life: 260, touches: 2, dmg: 46, stun: 22 } },
    jS: { ...SABLE.moves.jS, name: 'NOSEDIVE' }, 'jS+': { ...SABLE.moves['jS+'], name: 'NOSEDIVE' },
  },
}
// BRAM is a wrestler: slow, takes a blow to land a bigger one, and what he really wants is to get hold of you. He throws nothing. Only what differs from Mako
FIGHTERS.bram = {
  ...MAKO, name: 'BRAM', walk: 1.6, back: 1.2, dash: 4.6, hp: 1200,
  moves: {
    ...MAKO.moves,
    A: { total: 26, chain: ['AA', 'B', 'C', 'dA', 'dB', 'dC'], next: 'AA', step: .25, hits: [H(9, 11, [.1, 1.2, 1.08, 1.7], { dmg: 46, stop: 6, stun: 19, guard: 12, level: 'high' })] },
    AA: { total: 30, again: true, chain: ['B', 'C', 'dC'], next: 'B', step: .35, hits: [H(10, 13, [.1, .95, 1.0, 1.9], { dmg: 50, stop: 8, stun: 24, guard: 13, push: 1.4 })] },
    B: { total: 35, chain: ['C', 'dC'], next: 'S', step: .45, armor: [5, 14, 1, 'light'], hits: [H(14, 17, [.1, .9, 1.16, 1.6], { dmg: 78, stop: 10, stun: 28, guard: 15, push: 2.2, kind: 'heavy' })] },
    C: { total: 64, chain: [], next: 'S', step: .5, armor: [12, 28, 1], hits: [H(29, 32, [.0, .15, 1.3, 2.05], { dmg: 136, stop: 12, stun: 34, guard: 27, level: 'over', kind: 'crush', slam: [1.0, -8], push: 1.6 })] },
    S: { name: 'BIG BOOT', total: 52, special: true, step: .5, armor: [4, 20, 1], hits: [H(20, 23, [.1, .6, 1.44, 1.55], { dmg: 108, stop: 12, stun: 30, guard: 19, push: 5.0, kind: 'heavy', wall: true, trip: [5.0, 3.4] })] },
    'S+': { clip: 'S', cost: 1, name: 'BIG BOOT', total: 52, special: true, step: .8, pace: [[1, 19, 1.3]], armor: [1, 23, 3], hits: [H(20, 23, [.1, .5, 1.5, 1.65], { dmg: 142, stop: 12, stun: 32, guard: 24, push: 6.0, kind: 'crush', wall: true, trip: [6.4, 4.0] })] },
    fS: { name: 'BEARHUG', total: 62, special: true, grab: true, near: .95, drive: [[10, 31, 3.1]], at: [24, 31], reach: 1.25, dmg: 140, cinema: 'throwMako' },
    'fS+': { clip: 'fS', cost: 1, name: 'BEARHUG', total: 62, special: true, grab: true, near: .95, armor: [1, 31, 2], pace: [[1, 23, 1.35]], drive: [[8, 31, 4.4]], at: [24, 31], reach: 1.35, dmg: 186, cinema: 'throwMako', firm: true },
    dS: { name: 'GROUNDBREAKER', total: 50, special: true, quakeAt: 20, hits: [H(20, 22, [-.6, 0, 1.25, .7], { dmg: 72, stop: 12, stun: 32, guard: 17, level: 'low', kind: 'crush', push: 1.4, launch: [.35, 7.6] })] },
    'dS+': { clip: 'dS', cost: 1, name: 'GROUNDBREAKER', total: 50, special: true, quakeAt: 20, invulnerable: [0, 12], armor: [13, 22, 2], hits: [H(20, 22, [-1.1, 0, 1.8, .9], { dmg: 104, stop: 12, stun: 32, guard: 19, level: 'low', kind: 'crush', push: 1.4, launch: [.2, 8.4] })] },
    // both hands into the steel, and he tears the floor toward himself, with whoever stands on it. He kneels for long: who is in the air when it goes has him
    bS: { clip: 'dS', name: 'DRAGLINE', total: 50, special: true, hits: [H(20, 23, [.3, 0, 2.95, .3], { dmg: 48, stop: 6, stun: 38, guard: 25, push: 0, level: 'low', haul: 1.0 })] },
    'bS+': { clip: 'dS', cost: 1, name: 'DRAGLINE', total: 50, special: true, armor: [2, 19, 1], hits: [H(20, 23, [.3, 0, 3.9, .3], { dmg: 84, stop: 11, stun: 34, guard: 27, push: 0, level: 'low', kind: 'heavy', launch: [0, 6.6], haul: .95 })] },
    jS: { ...MAKO.moves.jS, name: 'LANDSLIDE' }, 'jS+': { ...MAKO.moves['jS+'], name: 'LANDSLIDE' },
    G: { ...MAKO.moves.G, reach: 1.3, dmg: 134 },
  },
}
delete FIGHTERS.bram.moves.fG          // his long grab is Bearhug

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
  steelmill: { len: 232, hits: [[26, .25], [56, .15], [88, .4], [140, .2]], end: { own: -.27, gap: 2.39, lie: true } },
  throwSable: { len: 92, hits: [[67, 1]], end: { own: .60, gap: -1.38, lie: true }, tech: 9 },
  throwMako: { len: 96, hits: [[79, 1]], end: { own: .03, gap: 1.63, lie: true }, tech: 9 },
}
// keys: what the winner presses: down, fwd (toward the loser), back (away from them), then a button
export const FINISHERS = {
  sable: [{ id: 'cuts', name: 'THOUSAND CUTS', keys: ['down', 'down', 'S'] }, { id: 'gears', name: 'INTO THE GEARS', keys: ['back', 'fwd', 'C'] }],
  mako: [{ id: 'furnace', name: 'FURNACE', keys: ['down', 'down', 'S'] }, { id: 'breaker', name: 'BONEBREAKER', keys: ['back', 'fwd', 'C'] }],
}
// how high over the feet the fist or the foot is when it meets the other body, one number for every blow of a move. Measured on the recorded takes.
// There the sparks fly, and it decides whether the head, the belly or the legs give way
const MEET = {
  sable: { A: [1.32], B: [1.14], C: [1.5], dA: [.46], dB: [.2], dC: [1.36], jA: [.92], jB: [1.0], jC: [.7], fS: [.95, .95, 1.0], dS: [.9, .85, 1.25], bS: [1.2], jS: [.6] },
  mako: { A: [1.4], B: [1.44], C: [1.46], dA: [.46], dB: [.24], dC: [1.36], jA: [.92], jB: [1.12], jC: [1.0], S: [1.42, 1.46, 1.42, 1.46], fS: [1.12], dS: [.35], jS: [1.0] },
}
MEET.vesper = { ...MEET.sable, B: [.97, 1.4], C: [1.56], fS: [1.4, 1.4], dS: [1.0, 1.5] }
MEET.wren = { ...MEET.sable, A: [.98], AA: [1.44], B: [1.35], C: [1.52], fC: [1.46], dA: [.12], dB: [.12], S: [1.0], fS: [1.25, 1.25], dS: [.14, 1.4] }
MEET.bram = { ...MEET.mako, A: [1.5], AA: [1.45], B: [1.34], C: [1.46], S: [1.2], dS: [.4] }
MEET.flint = { ...MEET.mako, B: [.94], C: [1.65], S: [1.3], fS: [1.42], dS: [.15] }
// every move has a list of blows, a list of shots, the name of its clip and its own name
for (const f of Object.values(FIGHTERS)) for (const [id, m] of Object.entries(f.moves)) { m.id = id; m.clip ||= id; m.hits ||= []; m.shots ||= []; m.hot = id.endsWith('+'); m.hits.forEach((h, i) => { h.meet = MEET[f.name.toLowerCase()][m.clip]?.[i] }) }

// The free bodies strike with clips made by hand: the same moves, but fists and feet end elsewhere. Only what differs, measured on the picture (test/contact.test.js).
// to: how far each blow reaches, up to a body that already gives way   box: the whole box   at: the frames it hits on   front: how thick the body is, seen from the side
// fit: another distance to meet at, also { mako: .. } for one of them only, 0 when no limb meets the body (a stamp, a scene)
const SEEN = {
  sable: [{ wide: .30, front: .13, throwReach: 1.0, chin: 1.17 }, {
    A: { step: .3 }, B: { to: [1.17] }, C: { step: .85, to: [.97], fit: { sable: .87, mako: 1.07 } }, dA: { step: .1, to: [1.02] }, dB: { step: .35, to: [.92] }, dC: { step: .45, to: [.78] },
    jA: { box: [-.05, .40, 1.0, .85] }, jB: { box: [-.05, .75, .98, 1.2] }, jC: { at: [12, 16], box: [-.05, .3, 1.0, 1.35] },
    fS: { to: [1.04, 1.0, .9] }, 'fS+': { to: [1.04, 1.0, .9] }, dS: { to: [1.02, 1.0, 1.0] }, 'dS+': { to: [1.02, 1.0, 1.0] }, bS: { to: [1.04] }, 'bS+': { to: [1.04] }, jS: { box: [-.05, .05, .68, .65] }, 'jS+': { box: [-.05, .05, .70, .7] }, T: { to: [.98], fit: 0 },
  }],
  mako: [{ wide: .46, front: .19, throwReach: 1.25, tall: 2.02, low: 1.42, chin: 1.45, hp: 1080 }, {
    A: { to: [1.05] }, B: { to: [1.10] }, C: { to: [1.30] }, dA: { to: [1.21] }, dB: { step: .4, to: [1.04] }, dC: { step: .65, total: 45, pace: [[1, 11, .78]], at: [11, 15], to: [.75] },
    jA: { box: [-.1, .5, .76, 1.2] }, jB: { box: [-.1, .6, 1.04, 1.3] }, jC: { box: [-.45, -.05, .6, .8], fit: 0 }, S: { fit: 0 }, 'S+': { fit: 0 }, 'fS+': { to: [.97] }, dS: { fit: 1.1 }, 'dS+': { fit: 1.1 },
    jS: { box: [-.5, .7, .8, 1.3], fit: 0 }, 'jS+': { box: [-.6, .65, .9, 1.35], fit: 0 }, T: { to: [1.30], fit: 0 },
  }],
}
const bend = (m, { to, box, at, fit, ...rest } = {}) => ({ ...m, ...rest, hits: m.hits.map((h, i) => ({ ...h, ...(at && { from: at[0], to: at[1] }), box: box || (to ? [h.box[0], h.box[1], to[i], h.box[3]] : h.box), meet: undefined, ...(fit !== undefined && { fit }) })) })          // meet is measured on the recorded takes
export const FREE = Object.fromEntries(Object.entries(SEEN).map(([who, [body, moves]]) => [who, { ...FIGHTERS[who], ...body, moves: Object.fromEntries(Object.entries(FIGHTERS[who].moves).map(([id, m]) => [id, bend(m, moves[id])])) }]))
// Dawn Mage uses one procedural rig in both casts, with its own contact data.
FIGHTERS.ranger = FREE.ranger = createMage(FREE.sable, FIGHTERS.sable)
export const FREE_RULES = { fighters: FREE, meets: true }
