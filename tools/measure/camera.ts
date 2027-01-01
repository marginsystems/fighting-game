import { createEvents, type HitEvent } from '../../src/events.ts'
interface FrameCount {
  n: number
  cut: number
  much: number
  head: number
  feet: number
  side: number
  worst: number
}
import * as THREE from 'three'
import { Director, HEAD } from '../../src/view/camera.ts'
import { Match } from '../../src/sim/match.ts'
import { DT } from '../../src/sim/limits.ts'
import { away } from '../../src/sim/fighter.ts'
import { SkillCamera } from '../../src/view/skills.ts'
import { createAI } from '../../src/game/ai.ts'

const [rounds = 600, aspect = 16 / 9] = process.argv.slice(2).map(Number),
  v = new THREE.Vector3(),
  eye = new THREE.Vector3(),
  was = new THREE.Vector3(),
  way = new THREE.Vector3(),
  old = new THREE.Vector3()
const TALL: Record<string, number> = { down: 0.5, float: 1.5, crouch: 1.4 },
  KINDS: Record<string, FrameCount> = {},
  N = { pictures: 0, whole: 0, swings: 0, knocks: 0, rolled: 0, side: 0 },
  tall = [],
  speed = [],
  jolt = []
for (let n = 0; n < rounds; n++) {
  const who: [string, string] = n % 2 ? ['mako', 'sable'] : ['sable', 'mako'],
    level = 2 + (n % 3) * 2,
    d = new Director(aspect),
    skills = new SkillCamera(),
    P = createAI({ level, seed: n * 2 + 1 }),
    Q = createAI({ level, seed: n * 7 + 3 })
  let struck: HitEvent | null = null,
    last = 0,
    scene = 0
  const events = createEvents(),
    m = new Match(...who, events)
  events.on('*', (...[e, k]) => {
    if (k === 'hit') {
      const p = { light: 0.3, solid: 0.5, lash: 0.5, heavy: 0.8, crush: 1 }[e.kind]
      if (p > 0.5) d.blow(e.dir || 1, p)
      if (!e.scene && !e.last) d.combo(e.combo || 0, e.dir || 1)
      struck = e
      if (e.counter) d.lean({ x: e.x, y: e.y, power: 1.5, time: 0.42, dir: e.dir })
      else if ((e.kind === 'heavy' || e.kind === 'crush') && !e.dead)
        d.lean({ x: e.x, y: e.y, power: e.kind === 'crush' ? 0.8 : 0.5, time: 0.16, dir: 0 })
    } else if (k === 'slow' && e.why === 'counter' && struck?.counter && !struck.last) {
      if (d.swing(struck)) N.swings++
    } else if (k === 'slam') d.quake(e.power || 0.5)
    else if (k === 'wall') d.quake(1)
    else if (k === 'ko') {
      N.knocks++
      const f = m.f[e.side]
      d.knock({ body: () => [f.x, f.y + (f.state === 'down' ? 0.18 : 0.95)], dir: e.x < 0 ? 1 : -1 })
    }
  })
  m.start(1)
  m.fight()
  d.reset(m.f[0], m.f[1])
  for (let i = 0; i < 60 * 100 && last < 150; i++) {
    m.step(P.read(m.f[0], m.f[1], m), Q.read(m.f[1], m.f[0], m))
    if (m.phase !== 'fight') last++
    d.update(DT, ...skills.eyes(m, 1, m.f))
    scene = m.cinema ? 0 : scene + 1
    if (scene < 30) continue
    const K = (KINDS[d.down ? 'knock-out' : d.arc ? 'counter swing' : d.spot ? 'heavy blow' : 'fight'] ||= {
      n: 0,
      cut: 0,
      much: 0,
      head: 0,
      feet: 0,
      side: 0,
      worst: 0,
    })
    let out = 0,
      where: 'side' | 'head' | 'feet' = 'side'
    K.n++
    N.pictures++
    for (const f of m.f)
      if (!away(f))
        for (const h of [0, TALL[f.state] || HEAD]) {
          v.set(f.x, f.y + h, 0).project(d.cam)
          const x = Math.abs(v.x) - 1,
            y = Math.abs(v.y) - 1
          if (x > out) {
            out = x
            where = 'side'
          }
          if (y > out) {
            out = y
            where = v.y > 0 ? 'head' : 'feet'
          }
        }
    if (out > 0) {
      K.cut++
      K[where]++
      if (out > 0.06) K.much++
      K.worst = Math.max(K.worst, out / 2)
    } else N.whole++
    const f = m.f[0]
    v.set(f.x, f.y, 0).project(d.cam)
    const y = v.y
    v.set(f.x, f.y + HEAD, 0).project(d.cam)
    tall.push((v.y - y) / 2)
    eye.copy(d.cam.position)
    if (scene > 31) {
      way.copy(eye).sub(was).divideScalar(DT)
      speed.push(way.length())
      jolt.push(way.distanceTo(old))
      old.copy(way)
    } else old.set(0, 0, 0)
    was.copy(eye)
    if (Math.abs(d.now.roll || 0) > 4) N.rolled++
    if (eye.z <= 0) N.side++
  }
}
const at = (a: number[], q: number) => {
    a.sort((x, y) => x - y)
    return a[Math.min(a.length - 1, Math.floor(a.length * q))]
  },
  pct = (x: number, of = N.pictures) => ((100 * x) / of).toFixed(2) + ' %'
console.log(`${rounds} rounds at ${aspect.toFixed(2)}, ${N.pictures} pictures
both fighters whole in the picture     ${pct(N.whole)}
height of a fighter in the picture     ${(100 * at(tall, 0.5)).toFixed(0)} % in the middle, ${(100 * at(tall, 0.05)).toFixed(0)} to ${(100 * at(tall, 0.95)).toFixed(0)} % in nine of ten pictures
speed of the camera                    ${at(speed, 0.5).toFixed(2)} m/s in the middle, ${at(speed, 0.95).toFixed(2)} m/s in the fastest twentieth
change of speed between two pictures   ${at(jolt, 0.5).toFixed(3)} m/s in the middle, ${at(jolt, 0.99).toFixed(2)} m/s in the roughest hundredth
pictures tilted by more than 4 degrees ${pct(N.rolled)}, seen from behind ${pct(N.side)}
swings around a counter ${(N.swings / rounds).toFixed(2)} a round, around a knock-out ${(N.knocks / rounds).toFixed(2)}`)
for (const [k, o] of Object.entries(KINDS))
  console.log(
    `${k.padEnd(14)} ${String(o.n).padStart(8)} pictures, somebody cut in ${pct(o.cut, o.n)}, by more than 3 % of the picture in ${pct(o.much, o.n)} (head ${o.head}, feet ${o.feet}, side ${o.side}), worst ${(100 * o.worst).toFixed(0)} %`,
  )
