import { FOOTWORK } from './footwork.js'

// Compiled by Ranger's own solver. The simulation launches from between
// the extended open palms, while the feet keep the same ball contacts.
const guard = FOOTWORK.walkF.keys[0][1]
export const BOLT = {
  name: 'Lightning Bolt', clip: 'lightning', total: 44, one: 'S', each: true, keep: [14, 'bSS'], special: true, hits: [],
  shots: [{ at: 17, x: .7, y: 1.25, v: 7.6, r: .205, life: 1.2,
    dmg: 74, stop: 8, stun: 24, guard: 16, push: 3.1, level: 'mid', kind: 'solid', look: 'lightning' }]
}

// Whoever keeps the button down through the cast (`keep`) lets go of a slow ball instead. It rises to the height of a head and floats across, so it is there to be ducked, blocked or struck: nobody can jump it.
// ball: any blow of the other one bursts it, and it goes out when she is struck herself. climb: how high it rises, and how fast (metres per step). sent: what it becomes when she strikes it on herself
// Without a bar it has to grow first: from the step on where the bolt would nearly be gone she holds it between her palms for a moment longer
export const BALL = {
  name: 'Ball Lightning', clip: 'lightning', total: 44, pace: [[14, 17, .35], [18, 44, 1.2]], one: 'bS', each: true, special: true, hits: [],
  shots: [{ at: 17, x: .7, y: 1.25, v: 1.5, r: .21, life: 2.2, ball: true, climb: [1.6, .02], ahead: .62,
    dmg: 56, stop: 7, stun: 24, guard: 16, push: 1.2, level: 'mid', kind: 'solid', look: 'lightning',
    sent: { ball: false, t: 0, v: 7.6, dmg: 78, stop: 8, guard: 16, push: 3.1 } }]
}
// One bar: at once, bigger, it goes on through the first shot it meets, and its current holds whoever it catches for long enough to be struck again
export const FULL_BALL = {
  name: 'Ball Lightning', clip: 'lightning', total: 42, one: 'bS', each: true, special: true, cost: 1, hits: [],
  shots: [{ at: 17, x: .7, y: 1.25, v: 1.5, r: .25, life: 2.8, ball: true, climb: [1.62, .02], ahead: .66, tough: 1,
    dmg: 66, stop: 8, stun: 42, guard: 24, push: .8, level: 'mid', kind: 'solid', look: 'lightning',
    sent: { ball: false, tough: 0, signature: true, t: 0, v: 8.6, dmg: 104, stop: 11, stun: 28, guard: 16, push: 4.2, kind: 'heavy' } }]
}

// Recover 0.68 m, more than one walk step (about 0.545 m), before firing. The charged shot travels faster so
// it catches a moving opponent before the lead hook's stun runs out.
export function stormbreak(bolt) {
  const retreat = .68, x = t => retreat * t * t * (3 - 2 * t)
  const drive = Array.from({ length: 13 }, (_, i) => [i + 1, i + 1, 60 * (x(i / 13) - x((i + 1) / 13))])
  return { ...bolt, keep: null, signature: true, name: 'Stormbreak', drive, retreat,
    shots: bolt.shots.map(s => ({ ...s, signature: true, v: 11, dmg: 110, stop: 11, kind: 'heavy' })) }
}

// The three-bar cast has its own hit and recovery on the stage.
export const TEMPEST = {
  name: 'Tempest', clip: 'lightning', total: 44, super: true, signature: true,
  cost: 3, invulnerable: [0, 15], hits: [],
  shots: [{ ...BOLT.shots[0], signature: true, tough: 1, dmg: 270, v: 10, r: .29, stop: 12,
    kind: 'crush', guard: 22, trip: [4.6, 4.2] }]
}

export const LIGHTNING = { flow: 'none', keys: [
  [0, guard],
  [5, { root: [-.158,-.15,.023], turn: [29,6,2], chest: [9,2,0],
    aL: [.52,-16,17,28], aR: [.48,-21,-11,31], hL: ['claw',34,0,0], hR: ['claw',32,0,0] }],
  [11, { root: [-.186,-.193,.04], turn: [34,3,0], waist: [5,-3,0], chest: [13,-2,0], head: [-7,9,0],
    aL: [.48,-27,30,35], aR: [.55,-13,-2,42], hL: ['claw',20,8,0], hR: ['claw',25,8,0] }, 'io'],
  [14, { root: [-.096,-.162,0], turn: [16,6,1], aL: [.65,-19,23,36], aR: [.71,-10,-11,38] }],
  [17, { root: [-.021,-.128,-.013], turn: [3,9,0], waist: [0,5,0], chest: [-3,2,0], head: [0,6,0],
    aL: [.98,-15,7,30], aR: [.972,-11,-7,32], hL: ['open',38,-32,0], hR: ['open',36,-32,0] }, 'snap'],
  [19, { aL: [.968,-14,8,30], aR: [.965,-10,-6,32] }],
  [23, { root: [-.161,-.171,.011], turn: [7,-2,0], waist: [0,-1,0], chest: [2,-3,0], head: [-2,11,2],
    aL: [.79,0,6,42], aR: [.76,4,-4,40], hL: ['claw',30,-14,0], hR: ['claw',30,-14,0] }],
  [30, { root: [-.161,-.145,.009], turn: [18,3,2], chest: [4,5,0], aL: [.64,-18,3,21], aR: [.52,-4,6,25] }],
  [39, { ...guard, root: [-.102,-.121,-.006] }], [44,guard],
] }
