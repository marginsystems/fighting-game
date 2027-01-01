import type { Builder } from './street.ts'
const { sin, cos, PI } = Math
const tau = 2 * PI
const teak = [1.32, 1.16, 0.95],
  dark = [0.53, 0.59, 0.67],
  cane = [2.2, 2.05, 1.58]
const brass = [1, 0.91, 0.72],
  iron = [0.19, 0.24, 0.26],
  copper = [0.91, 0.61, 0.47]
const cream = [0.88, 0.68, 0.45],
  celadon = [0.28, 0.47, 0.41],
  ink = [0.037, 0.068, 0.069]
const garnet = [0.48, 0.033, 0.024],
  jade = [0.043, 0.214, 0.211],
  turmeric = [0.68, 0.302, 0.046]
const table = 0.83
const shade = ([r, g, b]: number[], k: number) => [r * k, g * k, b * k]
const counters = [
  { left: -7.35, right: -4.25, dye: jade, drops: 4, hem: 0.33 },
  { left: -4.15, right: -0.85, dye: garnet, drops: 5, hem: 0.52 },
  { left: 2.5, right: 5.25, dye: jade, drops: 4, hem: 0.44 },
  { left: 5.38, right: 7.35, dye: turmeric, drops: 3, hem: 0.36 },
]

function curtain(
  { sheet, simple }: Builder,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  dye: number[],
  phase: number,
  crest: boolean,
) {
  const cols = simple ? 9 : 18
  function fold(u: number, v: number, lift = 0) {
    const down = 1 - v
    const wave = sin(tau * (u * 2.32 + down * 0.091) + phase)
    const sag = 0.035 * sin(PI * u) + 0.016 * wave + 0.023 * (u - 0.5) * sin(phase)
    const depth = (0.023 + 0.015 * down) * wave + 0.056 * down * sin(phase + u * PI)
    return [
      x + (u - 0.5) * w + down * 0.018 * sin(phase),
      y - down * (h + sag),
      z + depth + lift,
      0.91 + 0.09 * wave,
      down * (h > 1 ? 3.3 : 1),
    ]
  }
  sheet('fabric', dye, w, h, cols, simple ? 3 : 6, (u: number, v: number) => fold(u, v))
  for (const [a, b] of [
    [0.058, 0.104],
    [0.14, 0.161],
  ]) {
    sheet('fabric', cream, w, h * (b - a), cols, 1, (u: number, v: number) => fold(u, a + v * (b - a), 0.007))
  }
  if (!crest) return fold
  const r = Math.min(w, h) * 0.29
  const band = (inner: number, outer: number, petals: boolean) => {
    sheet(
      'fabric',
      cream,
      tau * r,
      r * (outer - inner),
      simple ? 18 : 36,
      2,
      (u: number, v: number) => {
        const a = u * tau
        const d = r * (inner + v * (outer - inner) * (petals ? 0.63 + 0.37 * cos(6 * a) : 1))
        return fold(0.5 + (d * sin(a)) / w, 0.56 + (d * cos(a)) / h, simple ? 0.018 : 0.009)
      },
      true,
    )
  }
  band(0.884, 1, false)
  band(0.14, 0.738, true)
  return fold
}

function stand(b: Builder, { left, right, drops, hem, dye }: (typeof counters)[number], index: number) {
  const { simple, box, beam, sheet, turn } = b
  const width = right - left,
    centre = left + width / 2,
    near = -2.73
  for (const side of [-1, 1]) {
    const x = centre + side * (width / 2 - 0.09)
    turn(
      'stone',
      dark,
      x,
      0,
      near,
      [
        [0.132, 0],
        [0.132, 0.14],
        [0.119, 0.19],
        [0.059, 0.218],
      ],
      10,
    )
    turn(
      'wood',
      teak,
      x,
      0.17,
      near,
      [
        [0.066, 0],
        [0.067, 0.63],
        [0.054, 2.34],
        [0.019, 2.39],
      ],
      12,
    )
    for (const y of [0.229, 0.72, 2.26, 2.41]) {
      turn(
        'metal',
        y > 2 ? copper : brass,
        x,
        y,
        near,
        [
          [0.072, 0],
          [0.073, 0.052],
        ],
        12,
      )
    }
    beam('wood', teak, [x, 2.4, near], [x, 2.97, -5.37], 0.078, 0.085)
    beam('wood', cane, [x, 2.04, near], [x - side * 0.37, 2.394, near], 0.058)
    beam('wood', teak, [x, 1.965, near], [x, 2.528, near - 0.68], 0.073)
    box('wood', teak, x, 1.5, -5.31, 0.118, 3, 0.131)
    if (!simple) {
      for (let i = 0; i < 4; i++) {
        const y = 2.31 + i * 0.022
        turn(
          'fabric',
          cream,
          x,
          y,
          near,
          [
            [0.068, 0],
            [0.072, 0.01],
            [0.068, 0.021],
          ],
          10,
        )
      }
    }
  }
  box('wood', teak, centre, 2.402, near, width + 0.054, 0.086, 0.086)
  box('wood', cane, centre, 2.46, -2.641, width + 0.029, 0.046, 0.081)
  box('wood', dark, centre, 2.97, -5.34, width, 0.092, 0.13)
  const front = -2.644
  sheet('fabric', dye, width, 2.94, drops * (simple ? 4 : 9), simple ? 5 : 9, (u: number, v: number) => {
    const dip = 0.112 * sin(u * PI) + 0.036 * sin(PI * drops * 2 * u)
    return [
      left + width * u,
      2.461 + 0.598 * v - (0.183 + dip) * sin(PI * v) + 0.013 * cos(2 * PI * drops * u),
      front - 2.9 * v,
      0.84 + 0.095 * cos(tau * u * drops),
      0.49 * sin(PI * v) * sin(PI * u),
    ]
  })
  const dw = width / drops
  for (let i = 0; i < drops; i++) {
    const p = i * 4.126 + index * 0.714
    const edge = curtain(
      b,
      left + dw * (i + 0.5),
      2.468,
      front + 0.014,
      dw - 0.023,
      hem + 0.033 * cos(p),
      dye,
      p,
      i % 2 === index % 2,
    )
    b.drips.push(edge(0.5, 0).slice(0, 3))
  }
  box('wood', dark, centre, 0.405, -3.134, width - 0.24, 0.694, 0.708)
  const boards = Math.floor(width / 0.189),
    board = (width - 0.27) / boards
  for (let i = 0; i < boards; i++) {
    const tint = shade(teak, 0.68 + 0.153 * cos(i * 4.73))
    box('wood', tint, centre + (i + 0.5 - boards / 2) * board, 0.406, -2.769, board - 0.004, 0.642, 0.044)
  }
  for (const y of [0.124, 0.687]) box('wood', teak, centre, y, -2.738, width - 0.153, 0.113, 0.067)
  for (let i = -1; i <= 1; i++) {
    const x = centre + i * (width / 2 - 0.238)
    box('wood', teak, x, 0.401, -2.704, 0.103, 0.678, 0.087)
    for (const y of [0.145, 0.67]) box('metal', copper, x, y, -2.654, 0.125, 0.081, 0.026)
  }
  box('wood', teak, centre, table - 0.046, -3.077, width - 0.193, 0.092, 0.86)
  box('metal', copper, centre, table - 0.065, -2.645, width - 0.204, 0.024, 0.018)
  box('wood', teak, centre, 1.704, -5.024, width - 0.084, 0.067, 0.426)
  box('wood', dark, centre, 0.467, -5.037, width - 0.116, 0.922, 0.46)
  box('wood', teak, centre, 0.958, -5.028, width - 0.066, 0.06, 0.549)
  for (const side of [-1, 1]) {
    const x = centre + side * (width / 2 - 0.26)
    for (const z of [-2.854, -3.398]) box('wood', teak, x, 0.091, z, 0.12, 0.182, 0.11)
    beam('wood', teak, [x, 1.44, -5.27], [x, 1.688, -4.866], 0.074)
  }
}

function bottle({ simple, turn }: Builder, x: number, y: number, z: number, r: number, h: number, glaze: number[]) {
  const profile = simple
    ? [
        [0.7, 0],
        [0.99, 0.63],
        [0.34, 0.78],
        [0.36, 1],
        [0.04, 1],
      ]
    : [
        [0.68, 0],
        [0.74, 0.046],
        [0.89, 0.187],
        [1, 0.47],
        [0.98, 0.58],
        [0.83, 0.683],
        [0.39, 0.77],
        [0.333, 0.806],
        [0.329, 0.92],
        [0.417, 0.938],
        [0.417, 0.983],
        [0.336, 1],
        [0.246, 0.995],
        [0.236, 0.91],
      ]
  turn(
    'goods',
    glaze,
    x,
    y,
    z,
    profile.map(([a, b]) => [a * r, b * h]),
    12,
  )
  if (simple) return
  turn(
    'metal',
    copper,
    x,
    y,
    z,
    [
      [r * 0.973, h * 0.59],
      [r * 0.935, h * 0.624],
    ],
    12,
  )
  turn(
    'wood',
    cane,
    x,
    y + h * 0.99,
    z,
    [
      [r * 0.253, 0],
      [r * 0.289, 0.03],
      [0.002, 0.033],
    ],
    9,
  )
}

function shelves(b: Builder, { left, right }: (typeof counters)[number], index: number) {
  const glazes = [ink, celadon, [0.22, 0.051, 0.017], [0.43, 0.214, 0.104], [0.556, 0.447, 0.3]]
  for (let row = 0; row < 2; row++) {
    const count = Math.floor((right - left - 0.26) / (row ? 0.342 : 0.475))
    for (let i = 0; i < count; i++) {
      if ((i + row * 2 + index) % 6 === 0) continue
      const p = i + index * 4 + row,
        x = left + 0.13 + ((right - left - 0.26) * (i + 0.5)) / count
      const r = (row ? 0.114 : 0.17) + 0.033 * cos(p * 3.548)
      bottle(
        b,
        x,
        row ? 1.7375 : 0.988,
        -5.014 - 0.02 * sin(p),
        r,
        r * (2.52 + 0.354 * sin(p * 6.74)),
        glazes[p % glazes.length],
      )
    }
  }
}

function stove({ turn, beam, box, simple }: Builder, x: number, z: number, size: number) {
  const lathe = (mat: string, tint: number[], path: number[][]) =>
    turn(
      mat,
      tint,
      x,
      table,
      z,
      path.map(([r, h]) => [r * size, h * size]),
      24,
    )
  lathe('roof', iron, [
    [0.198, 0],
    [0.21, 0.022],
    [0.19, 0.104],
    [0.195, 0.13],
    [0.168, 0.137],
  ])
  lathe(
    'glow',
    [1, 0.317, 0.086],
    [
      [0.17, 0.13],
      [0.184, 0.164],
      [0.204, 0.192],
    ],
  )
  lathe('metal', copper, [
    [0.162, 0.17],
    [0.208, 0.172],
    [0.244, 0.199],
    [0.27, 0.238],
    [0.284, 0.314],
    [0.283, 0.367],
    [0.298, 0.375],
    [0.298, 0.395],
    [0.282, 0.4],
    [0.262, 0.39],
    [0.26, 0.351],
  ])
  lathe(
    'goods',
    [0.217, 0.093, 0.02],
    [
      [0.27, 0.361],
      [0.002, 0.361],
    ],
  )
  lathe('metal', brass, [
    [0.286, 0.353],
    [0.288, 0.363],
  ])
  for (let i = 0; i < 10; i++) {
    const a = (i * tau) / 10
    box(
      'metal',
      iron,
      x + size * sin(a) * 0.205,
      table + size * 0.142,
      z + size * cos(a) * 0.205,
      0.029,
      0.105 * size,
      0.031,
    )
  }
  for (const side of [-1, 1]) {
    const ax = x + side * 0.267 * size,
      bx = x + side * 0.381 * size
    for (const t of [-1, 1]) {
      const end = z + t * size * 0.078
      beam('metal', copper, [ax, table + 0.28 * size, end], [bx, table + 0.345 * size, end], 0.023)
    }
    box('wood', dark, bx, table + 0.345 * size, z, 0.04, 0.04, 0.195 * size)
  }
  if (!simple) {
    beam(
      'wood',
      cane,
      [x - 0.18 * size, table + 0.36 * size, z],
      [x - 0.301 * size, table + 0.562 * size, z - 0.12],
      0.022,
    )
  }
}

function dishes({ simple, turn }: Builder, x: number, z: number, n: number, r: number, tint: number[]) {
  for (let i = 0; i < n; i++) {
    const y = table + i * r * 0.28
    const rings =
      i === n - 1
        ? [
            [0.42, 0],
            [0.435, 0.1],
            [0.655, 0.176],
            [0.9, 0.454],
            [1, 0.743],
            [0.916, 0.74],
            [0.686, 0.286],
            [0.38, 0.154],
            [0.005, 0.15],
          ]
        : [
            [0.45, 0],
            [0.79, 0.312],
            [1, 0.74],
            [0.914, 0.734],
          ]
    turn(
      'goods',
      tint,
      x,
      y,
      z,
      rings.map(([a, b]) => [a * r, b * r]),
      14,
    )
    if (!simple)
      turn(
        'goods',
        ink,
        x,
        y,
        z,
        [
          [0.965 * r, 0.627 * r],
          [0.986 * r, 0.68 * r],
        ],
        14,
      )
  }
}

function steamers({ turn, box, simple }: Builder, x: number, z: number, count: number) {
  for (let i = 0; i < count; i++) {
    const y = table + i * 0.106
    turn(
      'wood',
      shade(cane, 0.847 + 0.13 * sin(i * 5.64)),
      x,
      y,
      z,
      [
        [0.169, 0],
        [0.176, 0.02],
        [0.176, 0.101],
        [0.165, 0.106],
      ],
      16,
    )
    if (!simple) {
      for (const v of [0.02, 0.082])
        turn(
          'wood',
          teak,
          x,
          y + v,
          z,
          [
            [0.178, 0],
            [0.178, 0.008],
          ],
          16,
        )
      box('wood', dark, x + 0.051 * sin(i * 4), y + 0.056, z + 0.171, 0.027, 0.078, 0.017)
    }
  }
  const lid = table + count * 0.106
  turn(
    'wood',
    cane,
    x,
    lid,
    z,
    [
      [0.178, 0],
      [0.182, 0.041],
      [0.17, 0.057],
      [0.007, 0.074],
    ],
    16,
  )
  box('wood', teak, x, lid + 0.088, z, 0.106, 0.037, 0.038)
}

function utensils({ beam, turn, simple }: Builder, x: number, z: number) {
  turn(
    'goods',
    ink,
    x,
    table,
    z,
    [
      [0.058, 0],
      [0.072, 0.181],
      [0.076, 0.202],
      [0.065, 0.204],
      [0.065, 0.182],
    ],
    12,
  )
  turn(
    'metal',
    brass,
    x,
    table,
    z,
    [
      [0.074, 0.17],
      [0.076, 0.185],
    ],
    12,
  )
  const sticks = simple ? 6 : 14
  for (let i = 0; i < sticks; i++) {
    const a = i * 2.37,
      r = 0.047 + 0.059 * sin(i * 4.6)
    beam(
      'wood',
      i % 3 === 0 ? teak : cane,
      [x + 0.38 * r * sin(a), 1, z + 0.38 * r * cos(a)],
      [x + r * sin(a), 1.165 + 0.027 * cos(a), z + r * cos(a)],
      0.011,
    )
  }
}

function produce({ turn, sheet, simple }: Builder, x: number, z: number, fruit: number[], y = table) {
  turn(
    'wood',
    cane,
    x,
    y,
    z,
    [
      [0.19, 0],
      [0.248, 0.09],
      [0.27, 0.162],
      [0.25, 0.165],
      [0.218, 0.128],
      [0.002, 0.12],
    ],
    16,
  )
  for (const h of [0.043, 0.089, 0.132, 0.159]) {
    const r = h < 0.082 ? 0.222 : 0.226 + h * 0.275
    turn(
      'wood',
      teak,
      x,
      y + h,
      z,
      [
        [r, 0],
        [r + 0.002, 0.012],
      ],
      16,
    )
  }
  const fruitAt = (p: number, h: number, radius: number, size: number) => {
    const a = p * tau,
      fx = x + radius * cos(a),
      fz = z + radius * sin(a)
    const color = shade(fruit, 0.94 + 0.139 * cos(52 * p + y))
    turn(
      'goods',
      color,
      fx,
      y + h,
      fz,
      [
        [0.25 * size, -0.89 * size],
        [0.777 * size, -0.611 * size],
        [size, 0],
        [0.801 * size, 0.61 * size],
        [0.367 * size, 0.85 * size],
        [0.006 * size, 0.732 * size],
      ],
      8,
    )
    if (simple || sin(p * 18.56) > 0.15) return
    sheet('goods', [0.085, 0.216, 0.029], 0.059, 0.09, 2, 3, (u: number, v: number) => {
      const bend = sin(v * PI) * size
      return [
        fx + 0.104 * v * cos(a) + (u - 0.5) * 0.02,
        y + h + size * 0.66 + bend * (0.414 + u * 0.714),
        fz + 0.115 * v * sin(a) - 0.07 * u * v,
      ]
    })
  }
  for (let i = 0; i < 9; i++) fruitAt(i / 9, 0.163, 0.183, 0.063)
  for (let i = 0; i < 6; i++) fruitAt(0.044 + i / 6, 0.235, 0.125, 0.065)
  fruitAt(0.184, 0.256, 0.017, 0.071)
  if (!simple) for (let i = 0; i < 3; i++) fruitAt(0.072 + i / 3, 0.332, 0.067, 0.06)
}

function banner(b: Builder, x: number, z: number, top: number, side: number, h: number, dye: number[]) {
  const { box, beam, sheet, simple } = b
  const w = 0.476
  box('wood', teak, x + 0.176 * side, top, z, 1.035, 0.065, 0.063)
  box('metal', brass, x - 0.331 * side, top, z, 0.081, 0.084, 0.088)
  beam('wood', teak, [x + side * 0.619, top, z], [x + side * 0.619, top, -5.72], 0.09)
  for (const s of [-1, 1]) {
    const at = x + s * (0.5 * w - 0.049)
    box('fabric', cream, at, top - 0.044, z, 0.045, 0.16, 0.078)
  }
  const edge = curtain(b, x, top - 0.099, z, w, h, dye, side * 2.61, true)
  for (let i = 0; i < 3; i++) {
    const a = i * 0.365 + 0.135
    sheet('fabric', dye, 0.089, 0.28, 3, simple ? 3 : 8, (u: number, v: number) => {
      const d = 1 - v,
        [ex, ey, ez] = edge(a + (0.089 * (u - 0.5)) / w, 0)
      return [
        ex + 0.038 * d * side,
        ey - d * (0.251 + 0.052 * (i % 2)),
        ez + d * 0.039 * sin(u * 4 + d * 5),
        1,
        3.3 + d * 2.8,
      ]
    })
  }
}

function crate({ box, beam, simple }: Builder, x: number, y: number, z: number, w: number) {
  const d = 0.76 * w,
    h = 0.649 * w
  for (const s of [-1, 1]) {
    for (const t of [-1, 1])
      box('wood', teak, x + s * (w / 2 - 0.054), y + 0.5 * h, z + t * (d / 2 - 0.036), 0.061, h, 0.062)
    for (let i = 0; i < 4; i++) {
      const tint = shade(cane, 0.45 + 0.12 * sin(i * 2.4 + s + x)),
        at = y + (h * (i + 0.5)) / 4
      box('wood', tint, x, at, z + (s * d) / 2, w, h / 4 - 0.014, 0.028)
      box('wood', tint, x + s * (w / 2 - 0.022), at, z, 0.039, h / 4 - 0.014, d - 0.028)
    }
    if (simple) continue
    for (const t of [0.061, h - 0.061])
      box('metal', iron, x + s * (w / 2 - 0.063), y + t, z + d / 2 + 0.019, 0.113, 0.064, 0.013)
  }
  box('wood', dark, x, y + h - 0.024, z, w - 0.069, 0.039, d - 0.051)
  beam(
    'wood',
    teak,
    [x - 0.367 * w, y + 0.055, z + d / 2 + 0.026],
    [x + 0.367 * w, y + h - 0.055, z + d / 2 + 0.026],
    0.064,
    0.026,
  )
  return y + h
}

function cask({ sheet, simple, turn }: Builder, x: number, z: number, r: number, h: number) {
  const n = simple ? 10 : 20
  const widthAt = (t: number) => r * (0.862 + 0.14 * sin(t * PI))
  sheet(
    'wood',
    cane,
    tau * r,
    h,
    n * 2,
    5,
    (u: number, v: number, i: number) => {
      const radius = widthAt(v) - (i % 2 ? 0 : 0.006)
      return [x + radius * sin(tau * u), v * h, z + radius * cos(tau * u), 0.72 + 0.146 * sin(i * 2.173)]
    },
    true,
  )
  turn(
    'wood',
    teak,
    x,
    h - 0.018,
    z,
    [
      [r * 0.862, 0],
      [0.009, 0],
    ],
    20,
  )
  for (const t of [0.045, 0.195, 0.759, 0.928]) {
    const extra = simple ? 0.015 : 0.009
    turn(
      'metal',
      iron,
      x,
      t * h,
      z,
      [
        [widthAt(t) + extra, 0],
        [widthAt(t + 0.04) + extra, h * 0.04],
      ],
      n * 2,
    )
  }
}

function hangingSpices({ beam, sheet, simple }: Builder, x: number, z: number, y: number) {
  const count = simple ? 7 : 16
  beam('fabric', cream, [x, y + 0.02, z], [x, y - 0.52, z], 0.016)
  for (let i = 0; i < count; i++) {
    const a = i * 2.432,
      start = y - 0.164 - (0.296 * i) / count
    const tint = i % 4 ? garnet : turmeric
    sheet(
      'goods',
      tint,
      0.11,
      0.177,
      simple ? 4 : 7,
      4,
      (u: number, v: number) => {
        const t = 1 - v,
          r = 0.005 + 0.023 * sin(PI * Math.sqrt(t))
        const d = 0.137 * t * (1.22 - 0.54 * t)
        return [x + r * sin(u * tau) + d * cos(a), start - t * 0.197, z + r * cos(u * tau) + d * sin(a)]
      },
      true,
    )
  }
}

export function dressStalls(b: Builder): void {
  counters.forEach((spec, i) => {
    stand(b, spec, i)
    shelves(b, spec, i)
  })
  const fruits = [
    [0.722, 0.044, 0.023],
    [0.926, 0.264, 0.026],
    [0.325, 0.477, 0.061],
    [0.757, 0.438, 0.061],
  ]
  fruits.forEach((color, i) => produce(b, -6.839 + 0.627 * i, -2.996 + 0.078 * sin(i * 4), color))
  bottle(b, -4.571, table, -3.19, 0.127, 0.334, ink)

  stove(b, -1.47, -3.02, 1)
  steamers(b, -3.721, -3.116, 4)
  steamers(b, -3.34, -2.938, 2)
  dishes(b, -2.949, -3.055, 4, 0.144, celadon)
  dishes(b, -2.69, -2.815, 2, 0.122, cream)
  bottle(b, -2.481, table, -3.203, 0.111, 0.37, ink)
  bottle(b, -2.213, table, -3.126, 0.096, 0.276, garnet)
  utensils(b, -2.064, -2.864)

  stove(b, 4.82, -3.04, 0.775)
  produce(b, 2.997, -3.078, fruits[1])
  bottle(b, 3.432, table, -3.224, 0.128, 0.325, ink)
  bottle(b, 3.688, table, -3.151, 0.112, 0.419, celadon)
  utensils(b, 3.539, -2.83)
  dishes(b, 4.031, -3.096, 5, 0.131, cream)
  dishes(b, 4.299, -2.835, 3, 0.133, celadon)
  produce(b, 5.839, -2.967, fruits[2])
  produce(b, 6.481, -3.098, fruits[0])
  bottle(b, 6.957, table, -2.914, 0.13, 0.424, cream)

  const stack = crate(b, -0.45, 0, -3.551, 0.686)
  const top = crate(b, -0.414, stack, -3.586, 0.573)
  bottle(b, -0.427, top, -3.591, 0.182, 0.368, celadon)
  crate(b, -0.515, 0, -4.38, 0.663)
  cask(b, 2.103, -3.471, 0.334, 0.823)
  cask(b, 1.987, -4.139, 0.29, 0.663)
  cask(b, -7.819, -3.801, 0.323, 0.916)
  banner(b, -0.638, -5.028, 3.016, -1, 1.41, jade)
  banner(b, 2.214, -5.31, 2.906, 1, 1.124, garnet)
  for (const [x, z, y] of [
    [-4.374, -3.481, 2.543],
    [-4.034, -3.278, 2.501],
    [2.615, -3.586, 2.58],
    [5.14, -3.093, 2.486],
  ]) {
    hangingSpices(b, x, z, y)
  }
}
