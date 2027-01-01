import * as THREE from 'three'
import type { Builder, Finish } from './coachBuilder.ts'
import { brass, bronze, red, shadow, iron, black, cream } from './coachLivery.ts'

const { PI, sin, cos } = Math
export function canopy({ sheet, box, drum }: Builder, low: boolean): void {
  const sections = low ? 10 : 20
  const shell = (x: number, w: number, rise: number, colour: number) => {
    sheet('metal', colour, w, 3.3, 1, sections, (u, v) => [
      x + w * u,
      2.64 + (0.431 + rise) * sin(v * PI),
      (1.513 + rise) * cos(v * PI),
      0.62 + 0.38 * sin(v * PI),
    ])
  }
  shell(0.115, 17.69, 0, cream)
  for (const dir of [-1, 1]) {
    const end = dir > 0 ? 17.805 : 0.115
    sheet('metal', cream, 3.026, 0.431, sections, 1, (u, v) => [
      end,
      2.64 + v * 0.431 * sin(u * PI),
      dir * 1.513 * cos(u * PI),
    ])
    box('metal', shadow, 8.96, 2.626, dir * 1.477, 17.69, 0.082, 0.104)
  }
  box('metal', shadow, 8.96, 2.642, 0, 17.688, 0.016, 3)
  for (let i = 0; i < 12; i++) shell(0.13 + i * 1.598, 0.054, 0.018, 0x908679)
  for (let i = 0; i < 5; i++) {
    const x = 2.28 + 3.018 * i
    box('metal', iron, x, 3.085, 0, 1.086, 0.116, 0.74)
    box('metal', cream, x, 3.159, 0, 1.177, 0.046, 0.802)
    if (!low) {
      for (let j = 0; j < 8; j++) box('metal', 0x978b79, x - 0.481 + 0.136 * j, 3.08, 0.368, 0.029, 0.12, 0.027)
    }
  }
  drum('metal', iron, 16.5, 3.09, 0, 0.114, 0.223, 'y')
  drum('metal', 0xbda881, 16.5, 3.21, 0, 0.189, 0.05, 'y')
}

export function chassis({ box, drum }: Builder, low: boolean): void {
  box('metal', black, 8.96, 0.013, 0, 17.721, 0.267, 2.641)
  box('metal', iron, 8.96, 0.12, 0, 17.721, 0.135, 2.856)
  box('metal', iron, 17.945, -0.205, 0, 0.648, 0.237, 0.393)
  box('metal', black, 17.965, 1.318, 0, 0.49, 2.363, 1.649)
  for (let i = 0; i < 4; i++) box('metal', iron, 17.797 + 0.106 * i, 1.327, 0, 0.066, 2.421, 1.806)
  box('metal', iron, 7.123, -0.414, 0.482, 3.88, 0.584, 1.385)
  drum('metal', iron, 11.114, -0.428, 0.788, 0.287, 3.346, 'x')
  for (let j = 0; j < 3; j++) {
    box('metal', black, 5.812 + j * 1.292, -0.414, 1.188, 1.16, 0.484, 0.051)
    drum('metal', black, 9.696 + 1.404 * j, -0.428, 0.788, 0.319, 0.104, 'x', 10)
  }
  for (const truck of [2.714, 15.165]) {
    box('metal', black, truck, -0.416, 0, 3.35, 0.517, 1.305)
    box('metal', iron, truck, -0.484, 1.019, 3.273, 0.236, 0.185)
    box('metal', iron, truck, -0.723, 1.026, 1.947, 0.122, 0.21)
    for (const dir of [-1, 1]) {
      const x = truck + dir * 1.087
      for (const z of [-0.749, 0.749]) {
        drum('metal', iron, x, -0.666, z, 0.434, 0.144, 'z', low ? 12 : 20)
        if (!low && z > 0) drum('metal', black, x, -0.666, 0.836, 0.359, 0.127)
      }
      box('metal', iron, x, -0.596, 1.065, 0.432, 0.432, 0.266)
      drum('metal', bronze, x, -0.666, 1.19, 0.103, 0.121, 'z', 8)
      if (!low) {
        for (let j = 0; j < 4; j++)
          box('metal', iron, truck + dir * 0.426, -0.277 - j * 0.057, 1.024, 0.22, 0.037, 0.211)
      }
    }
  }
}

export function veranda({ sheet, box, drum }: Builder, low: boolean): void {
  box('wood', 0x955228, 1.037, 0.232, 0, 1.847, 0.09, 2.82)
  box('enamel', red, 1.037, 0.226, 1.413, 1.847, 0.085, 0.03)
  box('wood', 0x955228, 1.884, 1.39, 0, 0.126, 2.241, 1.101)
  sheet('velvet', 0xf4ba77, 0.839, 1.054, 1, 1, (u, v) => [1.818, 1.205 + v * 1.054, (u - 0.5) * 0.839])
  for (const z of [-0.486, 0, 0.486]) box('brass', brass, 1.812, 1.729, z, 0.039, 1.146, 0.03)
  for (const y of [0.381, 1.179, 1.825, 2.265]) box('brass', brass, 1.811, y, 0, 0.04, 0.046, 1.039)
  for (const y of [0.425, 1.197]) {
    box('brass', brass, 0.223, y, 0, 0.061, 0.061, 2.809)
    for (const s of [-1, 1]) box('brass', brass, 1.074, y, s * 1.36, 1.738, 0.061, 0.061)
  }
  for (let j = 0; j < 13; j++) box('brass', bronze, 0.223, 0.801, -1.236 + 0.206 * j, 0.029, 0.774, 0.029)
  for (const dir of [-1, 1]) {
    const z = dir * 1.36
    for (let j = 1; j <= 7; j++) {
      const x = 0.223 + 0.211 * j
      box('brass', bronze, x, 0.801, z, 0.03, 0.774, 0.03)
      if (!low) box('brass', brass, x, 0.824, z, 0.054, 0.132, 0.054)
    }
    for (const x of [0.223, 1.846]) {
      drum('brass', bronze, x, 1.406, z, 0.046, 2.391, 'y', 8)
      for (const y of [0.371, 1.174, 2.526]) drum('brass', brass, x, y, z, 0.069, 0.124, 'y', 8)
    }
    const x = 0.228,
      y = 1.519
    drum('metal', black, x, y, z, 0.146, 0.326, 'y')
    drum('brass', brass, x, y + 0.153, z, 0.175, 0.042, 'y')
    drum('brass', bronze, x, y - 0.157, z, 0.175, 0.041, 'y')
    drum('brass', brass, x - 0.137, y, z, 0.127, 0.114, 'x')
    drum('lens', new THREE.Color(4.2, 0.044, 0.005), x - 0.204, y, z, 0.09, 0.037, 'x')
    drum('brass', brass, x, y, z + dir * 0.136, 0.112, 0.083)
    drum('lens', new THREE.Color(2.81, 0.031, 0.004), x, y, z + dir * 0.182, 0.084, 0.026)
  }
  function badge(x: number, z: number, rear: boolean) {
    const axis = rear ? 'x' : 'z'
    const face = (mat: Finish, colour: number, radius: number, offset: number) => {
      drum(mat, colour, x - (rear ? offset : 0), 0.811, z + (rear ? 0 : offset), radius, 0.049, axis, low ? 12 : 24)
    }
    for (const s of [-1, 1])
      for (let j = 0; j < 3; j++) {
        const d = s * (0.464 - j * 0.044),
          size = 0.541 - j * 0.088
        box(
          'brass',
          brass,
          x + (rear ? 0 : d),
          0.948 - j * 0.104,
          z + (rear ? d : 0),
          rear ? 0.037 : size,
          0.067,
          rear ? size : 0.037,
        )
      }
    face('brass', brass, 0.375, 0.026)
    face('enamel', red, 0.331, 0.061)
    for (let i = 0; i < 12; i++) {
      sheet('brass', brass, 0.074, 0.18, 1, 1, (u, v) => {
        const a = (PI * (i + (0.5 - u) * 0.662 * (1 - v))) / 6
        const span = cos(a) * (0.113 + v * 0.18)
        return [x + (rear ? -0.09 : span), 0.811 + sin(a) * (0.113 + v * 0.18), z + (rear ? span : 0.09)]
      })
    }
    face('brass', brass, 0.127, 0.099)
  }
  badge(0.164, 0, true)
  badge(1.062, 1.399, false)
}
