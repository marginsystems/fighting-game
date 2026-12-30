// Measures the light on both fighters in the running picture. In dev/cinema.html?still: await import('/dev/light_check.js'), then await lamps.shoot('middle', 'all').
// Places: left, middle, right (the fight camera), or 'lastlight@248' for a frame of a scene. Switches: all, live (only the four real lamps), baked (only the baked light), none, or 'no-key', 'no-pour', 'no-door', 'no-moon'.
const { key, pour, door, moon } = world.stage.lights, live = { key, pour, door, moon }, own = {}, light = world.stage.light, mix = light.mix.bind(light); let dark = new Set(), baked = true
for (const n in live) { own[n] = live[n].intensity; Object.defineProperty(live[n], 'intensity', { configurable: true, get: () => (dark.has(n) ? 0 : own[n]), set: (v) => { own[n] = v } }) }          // no lamp is taken out of the scene: that would build every shader anew
let fill = [1, 1]; light.mix = (c, h) => mix(baked ? c * fill[0] : 0, baked ? h * fill[1] : 0)
const { U } = await import('/src/stage/shade.js'), was = { night: U.uNight.value.clone(), fog: U.uFog.value.clone(), cool: U.uFogCool.value.clone(), hot: U.uFogHot.value.clone(), lamp: U.uLampCol.value.clone() }; let rim = 1, moonK = 1
for (const [n, k] of [['pour', () => rim], ['door', () => rim], ['moon', () => moonK]]) Object.defineProperty(live[n], 'intensity', { configurable: true, get: () => (dark.has(n) ? 0 : own[n] * k()), set: (v) => { own[n] = v } })
const SPOTS = { left: [-3.6, -2.5], middle: [-.55, .55], right: [2.5, 3.6] }, HOW = { all: [[], true], live: [[], false], baked: [['key', 'pour', 'door', 'moon'], true], none: [['key', 'pour', 'door', 'moon'], false] }
const view = document.getElementById('view'), flat = document.createElement('canvas'), pen = flat.getContext('2d', { willReadFrequently: true }), lum = (d, i) => { const f = (v) => ((v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * f(d[i]) + .7152 * f(d[i + 1]) + .0722 * f(d[i + 2]) }
const patch = (x, y, r) => { const s = Math.max(2, Math.round(r)), d = pen.getImageData(Math.round(x - s), Math.round(y - s), s * 2, s * 2).data, all = []; let r_ = 0, b_ = 0; for (let i = 0; i < d.length; i += 4) { all.push(lum(d, i)); r_ += d[i]; b_ += d[i + 2] } all.sort((a, b) => a - b); const q = (k) => all[Math.min(all.length - 1, Math.floor(all.length * k))]; return { mean: all.reduce((a, b) => a + b, 0) / all.length, low: q(.1), mid: q(.5), high: q(.9), warm: r_ / Math.max(1, b_) } }, r3 = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v * 1e3) / 1e3]))
window.lamps = {
  // tries other numbers: fill [cold, hot] on the fighters, night (the baked light of the hall: cold rgb, warm), fog, rim, moon. Without anything: as it is
  tune({ fill: f = [1, 1], night, fog, rim: r = 1, moon: m = 1 } = {}) { fill = f; rim = r; moonK = m; U.uNight.value.copy(was.night); if (night) U.uNight.value.set(...night); U.uFog.value.copy(was.fog); if (fog) U.uFog.value.set(...fog); return this },
  baked: () => ({ field: light.baked, parts: light.parts.length, volumes: light.volumes.map((v) => v.counts) }),
  async shoot(place = 'middle', how = 'all') {
    const [off, on] = HOW[how] || [[how.replace('no-', '')], true]; dark = new Set(off); baked = on
    if (place.includes('@')) { const [id, t] = place.split('@'); at(id, +t, 0); film(2) }
    else { game.cinema.stop(0); game.begin({ who: ['sable', 'mako'], rules: { rounds: 1e9 } }); const m = game.match, x = SPOTS[place]; m.start(1); m.fight(); m.f.forEach((f, i) => { f.x = f.prevX = x[i]; f.face = i ? -1 : 1 }); world.reset(m); film(40); film(2) }
    // light, dark and colour of both faces, bodies and of what stands right behind them, in linear light of the finished picture
    flat.width = view.width; flat.height = view.height; pen.drawImage(view, 0, 0); const px = (p) => { const [x, y] = world.director.toScreen(...p); return [x * view.width, y * view.height] }, out = {}
    world.cast.forEach((h, i) => { const hd = h.body.where('head'), ch = h.body.where('chest'), a = px(hd), b = px([hd[0], hd[1] + .1, hd[2]]), u = Math.abs(a[1] - b[1]), side = i ? 1 : -1; const face = patch(a[0], a[1] - u * .3, u * .7), behind = patch(a[0] + side * u * 3.4, a[1], u * .8), chest = patch(...px(ch), u * .9); out[h.who] = { face: r3(face), chest: r3(chest), behind: r3(behind), stands_out: Math.round((face.mid + .02) / (behind.mid + .02) * 100) / 100 } })
    const d = pen.getImageData(0, 0, flat.width, flat.height).data; let burnt = 0, black = 0, n = 0, sum = 0; for (let i = 0; i < d.length; i += 16) { const l = lum(d, i); n++; sum += l; if (Math.min(d[i], d[i + 1], d[i + 2]) > 250) burnt++; if (l < .002) black++ } out.picture = r3({ mean: sum / n, burnt: burnt / n, black: black / n }); return out
  },
}
