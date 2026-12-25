// Who stands where, which of the five bodies, and what each of them wears. Only numbers, no picture and no graphics card: the test looks at them too.
import * as THREE from 'three'

// The table the shader reads has one row for each worker: a column for every piece (its colour; a last number below 0 hides it), then
// MORE (open mouth, stripes, height of the ground, light point), GAIN (how much light) and TWO (second colour of the jacket, 1: heat suit)
export const MORE = 16, GAIN = 17, TWO = 18, WIDE = 19
export const chance = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
// a colour as linear numbers, k: how much of its colour is left (washed out work clothes)
const hex = (h, k = 1) => { const c = new THREE.Color(h), l = c.r * .25 + c.g * .65 + c.b * .1; return [l + (c.r - l) * k, l + (c.g - l) * k, l + (c.b - l) * k] }
const SKIN = { big: ['#b98a70', '#a87860', '#74503a'], shirt: ['#a97e62', '#8d6449', '#b98d72'], old: ['#c0937a', '#b58268', '#a9775e'], woman: ['#b88a70', '#a3755a', '#7c5640'], thin: ['#6b4632', '#b98d72', '#7c563e', '#c29478'] }, HAIR = ['#3a2e27', '#4a3a2e', '#5d4a38', '#7d766e', '#97928a']
const JACKET = ['#4d5963', '#3c4655', '#624d3c', '#705844', '#565858', '#6b6f73', '#8b8678', '#76583e', '#42504a', '#7f878c', '#805840', '#45413e'], SHIRT = ['#8c8b86', '#7d6752', '#64727d', '#80695e', '#70755f', '#515864'], SILVER = '#9b9d9e', LEATHER = ['#5b3f2b', '#6a4a31', '#4a3527', '#3b3a38', '#5d5a50'], TROUSERS = ['#3a4049', '#46403a', '#4d4b48', '#343d4a', '#544a3d', '#3a3836', '#5a5246'], HELMET = ['#a8872f', '#b08a2a', '#9a5230', '#a19c90', '#8f8b82', '#43607c', '#7d3528', '#6a6e70', '#aba79c'], GLOVE = ['#8a6b4c', '#9c7e56', '#4a4440', '#74603f', '#a88f64'], SCARF = ['#7d3a2e', '#565c63', '#7a7062', '#4a5a50', '#8f7044'], VEST = ['#bd6a1c', '#b8621a', '#7f8a2c'], WOOL = ['#3e4243', '#4a453c', '#33393f'], GREY = ['#59626a', '#474f52', '#6a6b66', '#3d4753', '#545c52'], warm = (h) => parseInt(h.slice(1, 3), 16) - parseInt(h.slice(5), 16) > 30          // WOOL: dark and thick, for those who stand right at the pour. GREY: instead of a second brown jacket beside a brown one
const faded = (c, k, least) => { const add = Math.max(0, least - k * (.2126 * c[0] + .7152 * c[1] + .0722 * c[2])); return c.map((v) => v * k + add) }                  // old dark cloth is grey with dust and washing, never black
const CLEAR = { helm: 'both', gasp: 'no', ward: 'no', mouth: 'stand', call: 'rail', box: 'fist' }
// the moves that bring a hand to the face or to the helmet: whoever wears a visor or a hood does something else
export const clear = (m, name) => (m.covered && CLEAR[name]) || name

// who stands where. face: square to the barrier in front of them, reach: how far its top bar is, bar: how high above their ground
// gone: a place that stays empty. At a side barrier right behind the line of the fight a fighter who is thrown back would have his head inside the one who leans on it. And on the walkway behind the drop hammer its die hides
// every head: from the fight one saw a man without one. Whoever is gone keeps his number, so nobody else changes
const CLEAR_OF = .5, DIE = [3.5, 5.3]
export function place(layout, types, rand, { low = false, fine = false } = {}) {
  const people = [], shared = rand; let last = -1, first = 0
  for (const row of layout.crowd) {
    const rand = row.dice ? chance(row.dice) : shared          // a row that came later rolls dice of its own, so that everybody else stays as he was
    const kind = row.name.split(' ')[0], n = low ? Math.ceil(row.n * .62) : row.n, wall = kind === 'left' || kind === 'right', rail = !/2$/.test(row.name), face = kind === 'left' ? Math.PI / 2 : kind === 'right' ? -Math.PI / 2 : kind === 'gallery' || kind === 'pits' ? Math.PI : 0, [reach, bar] = row.bar || (wall ? [.68, 1.10] : kind === 'front' ? [.765, 1.43] : kind === 'gallery' ? [.75, 1.05] : [.32, 1.05])
    for (let i = 0; i < n; i++) {
      const u = n > 1 ? i / (n - 1) : .5, p = row.from.map((v, k) => v + (row.to[k] - v) * u), step = Math.hypot(row.to[0] - row.from[0], row.to[2] - row.from[2]) / Math.max(1, n - 1); let type; do type = Math.floor(rand() * types.length); while (type === last || (types[type].name === 'woman' && rand() < .35)); last = type
      const off = (rand() - .5) * step * .42, deep = (rand() - .5) * (rail ? .10 : .26); if (wall) { p[2] += off; p[0] += deep } else { p[0] += off; p[2] += deep }
      people.push({ row: row.name, dice: row.dice || 0, gone: (wall && rail && Math.abs(p[2]) < CLEAR_OF) || (row.name === 'walkway right' && p[0] > DIE[0] && p[0] < DIE[1]), near: fine && wall && rail, side: kind === 'left' ? -1 : kind === 'right' ? 1 : 0, rail, type, x: p[0], y: p[1], z: p[2], yaw: Math.atan2(row.look[0] * .6 + p[0] * .12 - p[0], row.look[2] - p[2]) + (rand() - .5) * .34, face, reach, bar, lean: 0, keen: .62 + rand() * .2, r: rand(), r2: rand(), point: first + Math.round(u * (row.n - 1)), size: (types[type].size || 1) * (.965 + rand() * .07), flip: rand() < .5 ? -1 : 1, pace: .88 + rand() * .26, bent: [(rand() - .3) * .16, (rand() - .5) * .22, (rand() - .5) * .13], look: 0, tilt: 0, push: 0, pushed: 0, skull: [.95 + rand() * .10, .95 + rand() * .09, .96 + rand() * .08] })
    }
    first += row.n
  }
  // two are on their way: on the walkway beside the pour, behind those who stand there, and down behind the pit. They come last and draw from a row of their own, so that everybody else stays as he was
  const own = chance(20261226)
  for (const p of layout.patrol || []) {
    const type = Math.max(0, types.findIndex((t) => t.name === p.body)), dir = own() < .5 ? -1 : 1, yaw = dir * Math.PI / 2
    people.push({ row: p.name, path: [p.from[0], p.to[0]], lit: p.lit, dir, near: false, side: 0, rail: false, type, x: p.from[0] + (p.to[0] - p.from[0]) * p.at, y: p.from[1], z: p.from[2], yaw, face: yaw, reach: 0, bar: 0, lean: 0, keen: .5, r: own(), r2: own(), point: first, size: (types[type].size || 1) * (.98 + own() * .05), flip: own() < .5 ? -1 : 1, pace: .94 + own() * .12, bent: [(own() - .3) * .10, 0, (own() - .5) * .08], look: 0, tilt: 0, push: 0, pushed: 0, skull: [.97 + own() * .06, .97 + own() * .06, .97 + own() * .05] })
    first += p.lit
  }
  return people
}

// who stands in the dark gets a little more of it, who stands under a lamp a little less, so that all of them can be seen; the sides, close to the camera at both ends, as much as the front
export function gain(light, row, side, near) {
  const px = light?.people?.image.data, o = Math.min(row, (light?.rows || 1) - 1) * 48, from = side ? [[side < 0 ? 0 : 1, 1.2], [4, .8], [2, .3]] : [[4, 1.2], [0, .35], [1, .35], [2, .3]]; if (!px) return 1; let sum = 0, all = 0
  for (const [s, w] of from) { all += w; for (const c of [0, 6]) for (const [j, k] of [[0, .25], [1, .65], [2, .1]]) sum += w * k * (px[o + (s + c) * 4 + j] / 255) ** 2.5 * light.reach }
  return clamp(side ? (2.4 / (sum / all + .05)) ** .8 : (1.5 / (sum / all + .05)) ** .6, near ? .42 : .7, 4.5)
}

// what they wear. wears: which pieces each body has
export function dress(people, { types, parts, wears, layout, rand: dice, light }) {
  const PART = Object.fromEntries(parts.map((n, i) => [n, i])), look = new Float32Array(WIDE * people.length * 4); let flares = 0, lights = 0
  const common = chance(20261225), own = {}          // what came later draws from a row of its own, so that places, bodies and moves stay as they were
  let brown = ''          // the row whose last man wears brown: the next one does not
  people.forEach((m, i) => {
    const mine = m.dice ? (own[m.dice] ||= chance(m.dice * 7919)) : null, later = mine || common, rand = mine || (m.path ? later : dice), choose = (a) => a[Math.floor(later() * a.length) % a.length], pick = (a) => a[Math.floor(rand() * a.length) % a.length], k = types[m.type].name, has = wears[m.type], put = (part, c, on = true, v = 1) => look.set([c[0] * v, c[1] * v, c[2] * v, on ? 1 : -1], (i * WIDE + PART[part]) * 4), v = () => .8 + rand() * .4, seen = /front|walk|gallery/.test(m.row)
    m.flare = has.stick && rand() < .36 && flares < 8 && m.r2 > .25 && !m.path; if (m.flare) flares++; const shield = has.mask && !m.flare && rand() < .34 && !m.path; m.light = has.lamp && (m.path ? true : rand() < .5 && lights < 14 && seen); if (m.light) lights++
    const skin = hex(pick(SKIN[k] || SKIN.old)), bright = 1 + rand() * .22; put('head', skin, true, bright); put('skin', skin, true, bright * .9); put('hair', hex(k === 'old' ? pick(HAIR.slice(2)) : pick(HAIR.slice(0, 4))), k !== 'woman' && rand() < .62); if (rand() < .3) put('hand', skin, true, bright * .8); else put('hand', hex(pick(GLOVE), .7), true, v() * .66); let worn = pick(k === 'shirt' ? SHIRT : JACKET); if (warm(worn) && brown === m.row) worn = GREY[i % GREY.length]; brown = warm(worn) ? m.row : ''; const near = Math.hypot(m.x - layout.pour.lip[0], m.z - layout.pour.lip[2]) < 4.5; put('top', faded(hex(near ? WOOL[i % WOOL.length] : worn, .48), v() * .95, .085)); put('legs', faded(hex(pick(TROUSERS), .7), v(), .06)); put('boot', hex('#463b34'), true, v()); put('helmet', hex(pick(HELMET), .66), true, .75 + rand() * .3)
    put('mask', [1, 1, 1], shield); put('stick', hex('#8a2a1c'), m.flare); put('scarf', hex(pick(SCARF), .75), rand() < .42, v()); put('lamp', [1, 1, 1], m.light); put('goggles', [1, 1, 1], !shield && !m.light && rand() < .45); put('vest', hex(pick(VEST), .72), rand() < (k === 'shirt' ? .4 : .16), .75 + rand() * .3)
    // the collar is worn without a scarf. A second colour on the jacket: overalls in the colour of the trousers, a leather apron, darker or lighter shoulders, sleeves or cuffs. Who works right at the pour wears a heat suit
    const at = (n) => (i * WIDE + PART[n]) * 4, on = (n) => look[at(n) + 3] > 0, tone = (n) => [...look.subarray(at(n), at(n) + 3)], top = tone('top'), dyed = later(), dark = later(), shade = .8 + later() * .3
    const two = k === 'shirt' ? tone('legs') : k === 'old' ? hex(choose(LEATHER), .8) : dyed > .6 ? top : faded(top, (dark < .68 ? .42 : 1.75) * shade, .035)
    m.suit = has.hood && !m.flare && (/^pits/.test(m.row) || Math.hypot(m.x - layout.pour.lip[0], m.z - layout.pour.lip[2]) < 5.6); m.covered = m.suit || (has.mask && shield)
    put('collar', later() < .3 ? two : top, has.collar && !(has.scarf && on('scarf')) && !m.suit); put('hood', hex(SILVER), m.suit); look.set([...two, +m.suit], (i * WIDE + TWO) * 4)
    if (m.suit) { for (const n of ['head', 'hair', 'helmet', 'mask', 'scarf', 'lamp', 'goggles', 'vest']) look[at(n) + 3] = -1; put('hand', hex('#5c5a55')) }
    look.set([gain(light, m.point, m.side, near) * (/^pits/.test(m.row) ? .4 : 1), 0, 0, 0], (i * WIDE + GAIN) * 4)
    const old = rand() < .22 ? .55 + rand() * .45 : 0, stripes = later() < .28 ? .6 + later() * .4 : 0; look.set([0, old || stripes, m.y, m.point], (i * WIDE + MORE) * 4)
  })
  return look
}
