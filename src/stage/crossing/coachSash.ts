import type { Builder } from './coachBuilder.ts'
import type { CoachWindow } from './coachLayout.ts'
import { brass, bronze, shadow } from './coachLivery.ts'

export function sash(b: Builder, { x, width }: CoachWindow, paint: number, low: boolean): void {
  const { sheet, plate, box } = b
  const columns = low ? 6 : 12
  const point = (u: number) => x + (u - 0.5) * width
  const arch = (u: number) => 2.197 - 0.154 * (2 * u - 1) ** 2
  sheet('pane', 0xb7d4e3, width, 1.115, columns, low ? 8 : 14, (u, v) => {
    const side = (2 * u - 1) ** 8
    const top = v ** 6
    const foot = (1 - v) ** 8
    const reflection = 0.075 + 0.73 * top + 0.49 * foot + 0.29 * side
    const ripple = 0.0013 * Math.sin(11 * u + v * 1.6 + x)
    return [
      point(u),
      1.105 + (arch(u) - 1.105) * v,
      1.361 - 0.015 * top - 0.011 * foot + ripple,
      0.74 + 0.18 * v,
      u,
      v,
      Math.min(1, reflection),
    ]
  })
  sheet('enamel', paint, width, 0.24, columns, 1, (u, v) => [
    point(u),
    arch(u) + (2.273 - arch(u)) * v,
    1.418,
    0.54 + 0.34 * v,
  ])
  sheet('wood', 0x532813, width, 0.1, columns, 1, (u, v) => [point(u), arch(u), 1.326 + v * 0.116, 0.59])
  sheet('brass', brass, width, 0.045, columns, 2, (u, v) => [
    point(u),
    arch(u) + v * 0.045,
    1.442 + 0.012 * Math.sin(v * Math.PI),
  ])
  box('wood', 0x65331c, x, 1.084, 1.36, width + 0.09, 0.062, 0.218)
  box('brass', brass, x, 1.109, 1.467, width + 0.057, 0.017, 0.026)
  box('wood', 0x331b14, x, 1.977, 1.392, width, 0.039, 0.064)
  sheet('brass', brass, width, 0.03, 1, 4, (u, v) => [
    point(u),
    1.965 + v * 0.029,
    1.425 + Math.sin(v * Math.PI) * 0.009,
    0.44 + 0.56 * v,
  ])
  for (const y of [1.118, 1.955]) {
    plate('brass', bronze, x, y, 1.373, width, 0.012)
  }
  for (const dir of [-1, 1]) {
    const edge = x + (dir * width) / 2
    box('wood', 0x61331c, edge + dir * 0.03, 1.568, 1.348, 0.06, 0.944, 0.193)
    box('brass', bronze, edge + dir * 0.019, 1.587, 1.438, 0.038, 1, 0.033)
    sheet('brass', brass, 0.026, 1, 4, 1, (u, v) => [
      edge + dir * 0.019 + (u - 0.5) * 0.026,
      1.087 + v,
      1.456 + 0.006 * Math.sin(Math.PI * u),
      0.99 - 0.37 * v,
    ])
    plate('brass', bronze, edge + dir * 0.022, 1.154, 1.458, 0.067, 0.078)
  }
  const divisions = low ? 4 : 8
  for (let i = 0; i < divisions; i++) {
    const tint = [0x82512d, 0x254748, 0x512b20, 0x995723][(i * 3) % 4]
    const left = i / divisions
    sheet('lens', tint, width / divisions, 0.22, 3, 1, (u, v) => {
      const t = left + u / divisions
      return [point(t), 1.967 + (arch(t) - 1.967) * v, 1.33, 0.71 - 0.48 * v]
    })
    if (i > 0) {
      const top = arch(left)
      plate('brass', bronze, point(left), (top + 1.975) / 2, 1.355, 0.016, top - 1.975)
    }
  }
  if (!low) {
    for (const side of [-1, 1]) {
      sheet('brass', brass, width * 0.175, 0.2, 5, 1, (u, v) => {
        const p = side > 0 ? u : 1 - u
        return [x + side * 0.182 * width * p, 1.979 + Math.sqrt(p) * 0.172 + 0.022 * v, 1.367]
      })
    }
    b.drum('brass', brass, x, 2.013, 1.401, 0.073, 0.044)
    b.drum('enamel', shadow, x, 2.013, 1.426, 0.047, 0.022)
  }
}
