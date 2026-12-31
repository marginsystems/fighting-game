// Dyed awnings, food counters and the wares of four market traders.
const { sin, cos, PI } = Math
const tau = 2 * PI
const teak = [1.32, 1.16, .95], dark = [.53, .59, .67], cane = [2.2, 2.05, 1.58]
const brass = [1, .91, .72], iron = [.19, .24, .26], copper = [.91, .61, .47]
const cream = [.88, .68, .45], celadon = [.28, .47, .41], ink = [.037, .068, .069]
const garnet = [.48, .033, .024], jade = [.043, .214, .211], turmeric = [.68, .302, .046]
const table = .83
const shade = ([r, g, b], k) => [r * k, g * k, b * k]
const counters = [
  { left: -7.35, right: -4.25, dye: jade, drops: 4, hem: .33 },
  { left: -4.15, right: -.85, dye: garnet, drops: 5, hem: .52 },
  { left: 2.5, right: 5.25, dye: jade, drops: 4, hem: .44 },
  { left: 5.38, right: 7.35, dye: turmeric, drops: 3, hem: .36 }
]

// Each panel has its own hanging angle and a woven stripe above its hem.
// Embroidered medallions use the same fold function as the hanging cloth.
function curtain({ sheet, simple }, x, y, z, w, h, dye, phase, crest) {
  const cols = simple ? 9 : 18
  function fold(u, v, lift = 0) {
    const down = 1 - v
    const wave = sin(tau * (u * 2.32 + down * .091) + phase)
    const sag = .035 * sin(PI * u) + .016 * wave + .023 * (u - .5) * sin(phase)
    const depth = (.023 + .015 * down) * wave + .056 * down * sin(phase + u * PI)
    return [x + (u - .5) * w + down * .018 * sin(phase), y - down * (h + sag), z + depth + lift, .91 + .09 * wave, down * (h > 1 ? 3.3 : 1)]
  }
  sheet('fabric', dye, w, h, cols, simple ? 3 : 6, (u, v) => fold(u, v))
  for (const [a, b] of [[.058, .104], [.14, .161]]) {
    sheet('fabric', cream, w, h * (b - a), cols, 1, (u, v) => fold(u, a + v * (b - a), .007))
  }
  if (!crest) return fold
  const r = Math.min(w, h) * .29
  const band = (inner, outer, petals) => {
    sheet('fabric', cream, tau * r, r * (outer - inner), simple ? 18 : 36, 2, (u, v) => {
      const a = u * tau
      const d = r * (inner + v * (outer - inner) * (petals ? .63 + .37 * cos(6 * a) : 1))
      return fold(.5 + d * sin(a) / w, .56 + d * cos(a) / h, simple ? .018 : .009)
    }, true)
  }
  band(.884, 1, false)
  band(.14, .738, true)
  return fold
}

function stand(b, { left, right, drops, hem, dye }, index) {
  const { simple, box, beam, sheet, turn } = b
  const width = right - left, centre = left + width / 2, near = -2.73
  for (const side of [-1, 1]) {
    const x = centre + side * (width / 2 - .09)
    turn('stone', dark, x, 0, near, [[.132, 0], [.132, .14], [.119, .19], [.059, .218]], 10)
    turn('wood', teak, x, .17, near, [[.066, 0], [.067, .63], [.054, 2.34], [.019, 2.39]], 12)
    for (const y of [.229, .72, 2.26, 2.41]) {
      turn('metal', y > 2 ? copper : brass, x, y, near, [[.072, 0], [.073, .052]], 12)
    }
    beam('wood', teak, [x, 2.4, near], [x, 2.97, -5.37], .078, .085)
    beam('wood', cane, [x, 2.04, near], [x - side * .37, 2.394, near], .058)
    beam('wood', teak, [x, 1.965, near], [x, 2.528, near - .68], .073)
    box('wood', teak, x, 1.5, -5.31, .118, 3, .131)
    if (!simple) {
      for (let i = 0; i < 4; i++) {
        const y = 2.31 + i * .022
        turn('fabric', cream, x, y, near, [[.068, 0], [.072, .01], [.068, .021]], 10)
      }
    }
  }
  box('wood', teak, centre, 2.402, near, width + .054, .086, .086)
  box('wood', cane, centre, 2.46, -2.641, width + .029, .046, .081)
  box('wood', dark, centre, 2.97, -5.34, width, .092, .13)
  const front = -2.644
  sheet('fabric', dye, width, 2.94, drops * (simple ? 4 : 9), simple ? 5 : 9, (u, v) => {
    const dip = .112 * sin(u * PI) + .036 * sin(PI * drops * 2 * u)
    return [left + width * u, 2.461 + .598 * v - (.183 + dip) * sin(PI * v) + .013 * cos(2 * PI * drops * u),
      front - 2.9 * v, .84 + .095 * cos(tau * u * drops), .49 * sin(PI * v) * sin(PI * u)]
  })
  const dw = width / drops
  for (let i = 0; i < drops; i++) {
    const p = i * 4.126 + index * .714
    const edge = curtain(b, left + dw * (i + .5), 2.468, front + .014, dw - .023, hem + .033 * cos(p), dye, p, i % 2 === index % 2)
    b.drips.push(edge(.5, 0).slice(0, 3))
  }
  // Planks sit back from the stiles. The worn brass edge and end plates
  // pick up the hanging lanterns from oblique angles.
  box('wood', dark, centre, .405, -3.134, width - .24, .694, .708)
  const boards = Math.floor(width / .189), board = (width - .27) / boards
  for (let i = 0; i < boards; i++) {
    const tint = shade(teak, .68 + .153 * cos(i * 4.73))
    box('wood', tint, centre + (i + .5 - boards / 2) * board, .406, -2.769, board - .004, .642, .044)
  }
  for (const y of [.124, .687]) box('wood', teak, centre, y, -2.738, width - .153, .113, .067)
  for (let i = -1; i <= 1; i++) {
    const x = centre + i * (width / 2 - .238)
    box('wood', teak, x, .401, -2.704, .103, .678, .087)
    for (const y of [.145, .67]) box('metal', copper, x, y, -2.654, .125, .081, .026)
  }
  box('wood', teak, centre, table - .046, -3.077, width - .193, .092, .86)
  box('metal', copper, centre, table - .065, -2.645, width - .204, .024, .018)
  box('wood', teak, centre, 1.704, -5.024, width - .084, .067, .426)
  box('wood', dark, centre, .467, -5.037, width - .116, .922, .46)
  box('wood', teak, centre, .958, -5.028, width - .066, .06, .549)
  for (const side of [-1, 1]) {
    const x = centre + side * (width / 2 - .26)
    for (const z of [-2.854, -3.398]) box('wood', teak, x, .091, z, .12, .182, .11)
    beam('wood', teak, [x, 1.44, -5.27], [x, 1.688, -4.866], .074)
  }
}

function bottle({ simple, turn }, x, y, z, r, h, glaze) {
  const profile = simple
    ? [[.7, 0], [.99, .63], [.34, .78], [.36, 1], [.04, 1]]
    : [[.68, 0], [.74, .046], [.89, .187], [1, .47], [.98, .58], [.83, .683],
       [.39, .77], [.333, .806], [.329, .92], [.417, .938], [.417, .983], [.336, 1], [.246, .995], [.236, .91]]
  turn('goods', glaze, x, y, z, profile.map(([a, b]) => [a * r, b * h]), 12)
  if (simple) return
  turn('metal', copper, x, y, z, [[r * .973, h * .59], [r * .935, h * .624]], 12)
  turn('wood', cane, x, y + h * .99, z, [[r * .253, 0], [r * .289, .03], [.002, .033]], 9)
}

function shelves(b, { left, right }, index) {
  const glazes = [ink, celadon, [.22, .051, .017], [.43, .214, .104], [.556, .447, .3]]
  for (let row = 0; row < 2; row++) {
    const count = Math.floor((right - left - .26) / (row ? .342 : .475))
    for (let i = 0; i < count; i++) {
      if ((i + row * 2 + index) % 6 === 0) continue
      const p = i + index * 4 + row, x = left + .13 + (right - left - .26) * (i + .5) / count
      const r = (row ? .114 : .17) + .033 * cos(p * 3.548)
      bottle(b, x, row ? 1.7375 : .988, -5.014 - .02 * sin(p), r, r * (2.52 + .354 * sin(p * 6.74)), glazes[p % glazes.length])
    }
  }
}

function stove({ turn, beam, box, simple }, x, z, size) {
  const lathe = (mat, tint, path) => turn(mat, tint, x, table, z, path.map(([r, h]) => [r * size, h * size]), 24)
  lathe('roof', iron, [[.198, 0], [.21, .022], [.19, .104], [.195, .13], [.168, .137]])
  lathe('glow', [1, .317, .086], [[.17, .13], [.184, .164], [.204, .192]])
  lathe('metal', copper, [[.162, .17], [.208, .172], [.244, .199], [.27, .238], [.284, .314], [.283, .367],
    [.298, .375], [.298, .395], [.282, .4], [.262, .39], [.26, .351]])
  lathe('goods', [.217, .093, .02], [[.27, .361], [.002, .361]])
  lathe('metal', brass, [[.286, .353], [.288, .363]])
  for (let i = 0; i < 10; i++) {
    const a = i * tau / 10
    box('metal', iron, x + size * sin(a) * .205, table + size * .142, z + size * cos(a) * .205, .029, .105 * size, .031)
  }
  for (const side of [-1, 1]) {
    const ax = x + side * .267 * size, bx = x + side * .381 * size
    for (const t of [-1, 1]) {
      const end = z + t * size * .078
      beam('metal', copper, [ax, table + .28 * size, end], [bx, table + .345 * size, end], .023)
    }
    box('wood', dark, bx, table + .345 * size, z, .04, .04, .195 * size)
  }
  if (!simple) {
    beam('wood', cane, [x - .18 * size, table + .36 * size, z], [x - .301 * size, table + .562 * size, z - .12], .022)
  }
}

function dishes({ simple, turn }, x, z, n, r, tint) {
  for (let i = 0; i < n; i++) {
    const y = table + i * r * .28
    const rings = i === n - 1
      ? [[.42, 0], [.435, .1], [.655, .176], [.9, .454], [1, .743], [.916, .74], [.686, .286], [.38, .154], [.005, .15]]
      : [[.45, 0], [.79, .312], [1, .74], [.914, .734]]
    turn('goods', tint, x, y, z, rings.map(([a, b]) => [a * r, b * r]), 14)
    if (!simple) turn('goods', ink, x, y, z, [[.965 * r, .627 * r], [.986 * r, .68 * r]], 14)
  }
}

function steamers({ turn, box, simple }, x, z, count) {
  for (let i = 0; i < count; i++) {
    const y = table + i * .106
    turn('wood', shade(cane, .847 + .13 * sin(i * 5.64)), x, y, z, [[.169, 0], [.176, .02], [.176, .101], [.165, .106]], 16)
    if (!simple) {
      for (const v of [.02, .082]) turn('wood', teak, x, y + v, z, [[.178, 0], [.178, .008]], 16)
      box('wood', dark, x + .051 * sin(i * 4), y + .056, z + .171, .027, .078, .017)
    }
  }
  const lid = table + count * .106
  turn('wood', cane, x, lid, z, [[.178, 0], [.182, .041], [.17, .057], [.007, .074]], 16)
  box('wood', teak, x, lid + .088, z, .106, .037, .038)
}

function utensils({ beam, turn, simple }, x, z) {
  turn('goods', ink, x, table, z, [[.058, 0], [.072, .181], [.076, .202], [.065, .204], [.065, .182]], 12)
  turn('metal', brass, x, table, z, [[.074, .17], [.076, .185]], 12)
  const sticks = simple ? 6 : 14
  for (let i = 0; i < sticks; i++) {
    const a = i * 2.37, r = .047 + .059 * sin(i * 4.6)
    beam('wood', i % 3 === 0 ? teak : cane, [x + .38 * r * sin(a), 1, z + .38 * r * cos(a)],
      [x + r * sin(a), 1.165 + .027 * cos(a), z + r * cos(a)], .011)
  }
}

function produce({ turn, sheet, simple }, x, z, fruit, y = table) {
  turn('wood', cane, x, y, z, [[.19, 0], [.248, .09], [.27, .162], [.25, .165], [.218, .128], [.002, .12]], 16)
  for (const h of [.043, .089, .132, .159]) {
    const r = h < .082 ? .222 : .226 + h * .275
    turn('wood', teak, x, y + h, z, [[r, 0], [r + .002, .012]], 16)
  }
  const fruitAt = (p, h, radius, size) => {
    const a = p * tau, fx = x + radius * cos(a), fz = z + radius * sin(a)
    const color = shade(fruit, .94 + .139 * cos(52 * p + y))
    turn('goods', color, fx, y + h, fz, [
      [.25 * size, -.89 * size], [.777 * size, -.611 * size], [size, 0], [.801 * size, .61 * size], [.367 * size, .85 * size], [.006 * size, .732 * size]
    ], 8)
    if (simple || sin(p * 18.56) > .15) return
    sheet('goods', [.085, .216, .029], .059, .09, 2, 3, (u, v) => {
      const bend = sin(v * PI) * size
      return [fx + .104 * v * cos(a) + (u - .5) * .02, y + h + size * .66 + bend * (.414 + u * .714), fz + .115 * v * sin(a) - .07 * u * v]
    })
  }
  for (let i = 0; i < 9; i++) fruitAt(i / 9, .163, .183, .063)
  for (let i = 0; i < 6; i++) fruitAt(.044 + i / 6, .235, .125, .065)
  fruitAt(.184, .256, .017, .071)
  if (!simple) for (let i = 0; i < 3; i++) fruitAt(.072 + i / 3, .332, .067, .06)
}

// The awning colour changes when the street turns the corner. Each flag
// hangs off a projecting timber arm tied to the first-floor gallery.
function banner(b, x, z, top, side, h, dye) {
  const { box, beam, sheet, simple } = b
  const w = .476
  box('wood', teak, x + .176 * side, top, z, 1.035, .065, .063)
  box('metal', brass, x - .331 * side, top, z, .081, .084, .088)
  beam('wood', teak, [x + side * .619, top, z], [x + side * .619, top, -5.72], .09)
  for (const s of [-1, 1]) {
    const at = x + s * (.5 * w - .049)
    box('fabric', cream, at, top - .044, z, .045, .16, .078)
  }
  const edge = curtain(b, x, top - .099, z, w, h, dye, side * 2.61, true)
  for (let i = 0; i < 3; i++) {
    const a = i * .365 + .135
    sheet('fabric', dye, .089, .28, 3, simple ? 3 : 8, (u, v) => {
      const d = 1 - v, [ex, ey, ez] = edge(a + .089 * (u - .5) / w, 0)
      return [ex + .038 * d * side, ey - d * (.251 + .052 * (i % 2)), ez + d * .039 * sin(u * 4 + d * 5), 1, 3.3 + d * 2.8]
    })
  }
}

function crate({ box, beam, simple }, x, y, z, w) {
  const d = .76 * w, h = .649 * w
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) box('wood', teak, x + s * (w / 2 - .054), y + .5 * h, z + t * (d / 2 - .036), .061, h, .062)
    for (let i = 0; i < 4; i++) {
      const tint = shade(cane, .45 + .12 * sin(i * 2.4 + s + x)), at = y + h * (i + .5) / 4
      box('wood', tint, x, at, z + s * d / 2, w, h / 4 - .014, .028)
      box('wood', tint, x + s * (w / 2 - .022), at, z, .039, h / 4 - .014, d - .028)
    }
    if (simple) continue
    for (const t of [.061, h - .061]) box('metal', iron, x + s * (w / 2 - .063), y + t, z + d / 2 + .019, .113, .064, .013)
  }
  box('wood', dark, x, y + h - .024, z, w - .069, .039, d - .051)
  beam('wood', teak, [x - .367 * w, y + .055, z + d / 2 + .026], [x + .367 * w, y + h - .055, z + d / 2 + .026], .064, .026)
  return y + h
}

function cask({ sheet, simple, turn }, x, z, r, h) {
  const n = simple ? 10 : 20
  const widthAt = t => r * (.862 + .14 * sin(t * PI))
  sheet('wood', cane, tau * r, h, n * 2, 5, (u, v, i) => {
    const radius = widthAt(v) - (i % 2 ? 0 : .006)
    return [x + radius * sin(tau * u), v * h, z + radius * cos(tau * u), .72 + .146 * sin(i * 2.173)]
  }, true)
  turn('wood', teak, x, h - .018, z, [[r * .862, 0], [.009, 0]], 20)
  for (const t of [.045, .195, .759, .928]) {
    const extra = simple ? .015 : .009
    turn('metal', iron, x, t * h, z, [[widthAt(t) + extra, 0], [widthAt(t + .04) + extra, h * .04]], n * 2)
  }
}

function hangingSpices({ beam, sheet, simple }, x, z, y) {
  const count = simple ? 7 : 16
  beam('fabric', cream, [x, y + .02, z], [x, y - .52, z], .016)
  for (let i = 0; i < count; i++) {
    const a = i * 2.432, start = y - .164 - .296 * i / count
    const tint = i % 4 ? garnet : turmeric
    sheet('goods', tint, .11, .177, simple ? 4 : 7, 4, (u, v) => {
      const t = 1 - v, r = .005 + .023 * sin(PI * Math.sqrt(t))
      const d = .137 * t * (1.22 - .54 * t)
      return [x + r * sin(u * tau) + d * cos(a), start - t * .197, z + r * cos(u * tau) + d * sin(a)]
    }, true)
  }
}

export function dressStalls(b) {
  counters.forEach((spec, i) => {
    stand(b, spec, i)
    shelves(b, spec, i)
  })
  const fruits = [[.722, .044, .023], [.926, .264, .026], [.325, .477, .061], [.757, .438, .061]]
  fruits.forEach((color, i) => produce(b, -6.839 + .627 * i, -2.996 + .078 * sin(i * 4), color))
  bottle(b, -4.571, table, -3.19, .127, .334, ink)

  // Keep these rim positions in sync with the wisps of steam in the stage.
  stove(b, -1.47, -3.02, 1)
  steamers(b, -3.721, -3.116, 4)
  steamers(b, -3.34, -2.938, 2)
  dishes(b, -2.949, -3.055, 4, .144, celadon)
  dishes(b, -2.69, -2.815, 2, .122, cream)
  bottle(b, -2.481, table, -3.203, .111, .37, ink)
  bottle(b, -2.213, table, -3.126, .096, .276, garnet)
  utensils(b, -2.064, -2.864)

  stove(b, 4.82, -3.04, .775)
  produce(b, 2.997, -3.078, fruits[1])
  bottle(b, 3.432, table, -3.224, .128, .325, ink)
  bottle(b, 3.688, table, -3.151, .112, .419, celadon)
  utensils(b, 3.539, -2.83)
  dishes(b, 4.031, -3.096, 5, .131, cream)
  dishes(b, 4.299, -2.835, 3, .133, celadon)
  produce(b, 5.839, -2.967, fruits[2])
  produce(b, 6.481, -3.098, fruits[0])
  bottle(b, 6.957, table, -2.914, .13, .424, cream)

  const stack = crate(b, -.45, 0, -3.551, .686)
  const top = crate(b, -.414, stack, -3.586, .573)
  bottle(b, -.427, top, -3.591, .182, .368, celadon)
  crate(b, -.515, 0, -4.38, .663)
  cask(b, 2.103, -3.471, .334, .823)
  cask(b, 1.987, -4.139, .29, .663)
  cask(b, -7.819, -3.801, .323, .916)
  banner(b, -.638, -5.028, 3.016, -1, 1.41, jade)
  banner(b, 2.214, -5.31, 2.906, 1, 1.124, garnet)
  for (const [x, z, y] of [[-4.374, -3.481, 2.543], [-4.034, -3.278, 2.501], [2.615, -3.586, 2.58], [5.14, -3.093, 2.486]]) {
    hangingSpices(b, x, z, y)
  }
}
