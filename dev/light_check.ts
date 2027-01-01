import { canvasOf, immediate } from './page.ts'
import { U } from '../src/stage/shade.ts'
import type { Vec3 } from '../src/math.ts'
type Tone = [number, number, number, number]
interface Tune {
  fill?: [number, number]
  night?: Tone
  fog?: Tone
  rim?: number
  moon?: number
}
const page: Window & { at?: (id: string, time: number, side: number) => unknown } = window
const { world, game } = window,
  { lights: live, light } = world.stage,
  mix = light.mix.bind(light)
let dark = new Set<string>(),
  baked = true,
  fill = [1, 1],
  rim = 1,
  moonK = 1
for (const n of ['key', 'pour', 'door', 'moon'] as const) {
  const lamp = live[n]
  let own = lamp.intensity
  Object.defineProperty(lamp, 'intensity', {
    configurable: true,
    get: () => (dark.has(n) ? 0 : own * (n === 'moon' ? moonK : n === 'key' ? 1 : rim)),
    set: (v: number) => {
      own = v
    },
  })
}
light.mix = (c, h) => mix(baked ? c * fill[0] : 0, baked ? h * fill[1] : 0)
const was = { night: U.uNight.value.clone(), fog: U.uFog.value.clone() }
const SPOTS: Record<string, [number, number]> = { left: [-3.6, -2.5], middle: [-0.55, 0.55], right: [2.5, 3.6] },
  HOW: Record<string, [string[], boolean]> = {
    all: [[], true],
    live: [[], false],
    baked: [['key', 'pour', 'door', 'moon'], true],
    none: [['key', 'pour', 'door', 'moon'], false],
  }
const view = canvasOf(),
  flat = document.createElement('canvas'),
  pen = flat.getContext('2d', { willReadFrequently: true })
if (!pen) throw new Error('Canvas 2D unavailable')
const pixels = pen,
  lum = (d: Uint8ClampedArray, i: number) => {
    const f = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
    return 0.2126 * f(d[i]) + 0.7152 * f(d[i + 1]) + 0.0722 * f(d[i + 2])
  }
const patch = (x: number, y: number, r: number) => {
    const s = Math.max(2, Math.round(r)),
      d = pixels.getImageData(Math.round(x - s), Math.round(y - s), s * 2, s * 2).data,
      all: number[] = []
    let r_ = 0,
      b_ = 0
    for (let i = 0; i < d.length; i += 4) {
      all.push(lum(d, i))
      r_ += d[i]
      b_ += d[i + 2]
    }
    all.sort((a, b) => a - b)
    const q = (k: number) => all[Math.min(all.length - 1, Math.floor(all.length * k))]
    return {
      mean: all.reduce((a, b) => a + b, 0) / all.length,
      low: q(0.1),
      mid: q(0.5),
      high: q(0.9),
      warm: r_ / Math.max(1, b_),
    }
  },
  r3 = (o: Record<string, number>) =>
    Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v * 1e3) / 1e3]))
const lamps = {
  tune({ fill: f = [1, 1], night, fog, rim: r = 1, moon: m = 1 }: Tune = {}) {
    fill = f
    rim = r
    moonK = m
    U.uNight.value.copy(was.night)
    if (night) U.uNight.value.set(...night)
    U.uFog.value.copy(was.fog)
    if (fog) U.uFog.value.set(...fog)
    return this
  },
  baked: () => ({ field: light.baked, parts: light.parts.length, volumes: light.volumes.map((v) => v.counts) }),
  shoot(place = 'middle', how = 'all') {
    return immediate(() => {
      const [off, on] = HOW[how] || [[how.replace('no-', '')], true]
      dark = new Set(off)
      baked = on
      if (place.includes('@')) {
        const [id, t] = place.split('@')
        if (typeof page.at !== 'function') throw new Error('Open dev/cinema.html?still first')
        page.at(id, +t, 0)
        window.film(2)
      } else {
        game.cinema.stop(0)
        game.begin({ who: ['sable', 'mako'], rules: { rounds: 1e9 } })
        const m = game.match,
          x = SPOTS[place]
        m.start(1)
        m.fight()
        m.f.forEach((f, i) => {
          f.x = f.prevX = x[i]
          f.face = i ? -1 : 1
        })
        world.reset(m)
        window.film(40)
        window.film(2)
      }
      flat.width = view.width
      flat.height = view.height
      pixels.drawImage(view, 0, 0)
      const px = (p: Vec3): [number, number] => {
          const [x, y] = world.director.toScreen(...p)
          return [x * view.width, y * view.height]
        },
        out: Record<string, Record<string, number | Record<string, number>>> = {}
      world.cast.forEach((h, i) => {
        const hd = h.body.where('head'),
          ch = h.body.where('chest')
        if (!hd || !ch) throw new Error('Missing head or chest for ' + h.who)
        const a = px(hd),
          b = px([hd[0], hd[1] + 0.1, hd[2]]),
          u = Math.abs(a[1] - b[1]),
          side = i ? 1 : -1
        const face = patch(a[0], a[1] - u * 0.3, u * 0.7),
          behind = patch(a[0] + side * u * 3.4, a[1], u * 0.8),
          chest = patch(...px(ch), u * 0.9)
        out[h.who] = {
          face: r3(face),
          chest: r3(chest),
          behind: r3(behind),
          stands_out: Math.round(((face.mid + 0.02) / (behind.mid + 0.02)) * 100) / 100,
        }
      })
      const d = pixels.getImageData(0, 0, flat.width, flat.height).data
      let burnt = 0,
        black = 0,
        n = 0,
        sum = 0
      for (let i = 0; i < d.length; i += 16) {
        const l = lum(d, i)
        n++
        sum += l
        if (Math.min(d[i], d[i + 1], d[i + 2]) > 250) burnt++
        if (l < 0.002) black++
      }
      out.picture = r3({ mean: sum / n, burnt: burnt / n, black: black / n })
      return out
    })
  },
}
Object.assign(window, { lamps })
