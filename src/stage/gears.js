// The gear train on the left. It turns slowly and heavily all the time; a finisher can race it, or jam it with a body between the teeth.
// The steel meshes at angle 0 and stays in mesh, because every wheel follows gear_a with its exact ratio.
import L from './layout.json'
import D from './gears.json'

const G = L.gears, A = G.list[0], TURN = D.run.turn, RADIUS = A.teeth * A.module / 2       // gear_a: radians a second at speed 1, metres to the middle of the teeth
const ratio = (g) => g.turn * A.turn * A.teeth / g.teeth

export function createGears(nodes, U) {
  // slack: how far each one can rattle between the teeth of its neighbour, in radians
  const parts = G.list.map((g, i) => ({ node: nodes[g.name], k: ratio(g), slack: i ? D.run.rattle * A.teeth / g.teeth : 0, beat: 23 + 8 * i, base: 0 }))
  parts.push({ node: nodes.wheel, k: ratio(G.list.find((g) => g.name === D.wheel.shaft)), slack: D.run.rattle * .7, beat: 13, base: 0 })       // the belt wheel sits on the shaft of gear_c
  const live = parts.filter((p) => p.node); for (const p of live) p.base = p.node.rotation.z
  let angle = 0, speed = 1, want = 1, jam = null, time = 0, shake = 0

  // the load is never even: one heavy place per turn of the big wheel, one per turn of the small ones, a trace of every tooth
  const load = () => 1 + .05 * Math.sin(angle + .6) + .028 * Math.sin(angle * ratio(G.list[1]) + 1.9) + .02 * Math.sin(angle * A.teeth) * Math.min(1, 1 / Math.max(.3, Math.abs(speed)))

  // motor and belt pull with a limit, tons of iron follow: quick to feel, slow to arrive
  function run(h) { const d = want - speed, pull = Math.abs(want) > Math.abs(speed) ? .75 + .5 * Math.abs(speed) : .55 + .3 * Math.abs(speed); speed += Math.sign(d) * Math.min(Math.abs(d) * 2.4, pull) * h; angle += speed * TURN * load() * h; shake *= Math.exp(-5 * h) }

  // stuck: the shafts wind up like a spring, throw the wheels back, ring out, then the motor strains, slips a hair and strains again
  function stuck(h) {
    const j = jam; j.t += h; const w = 2 * Math.PI * 6.2, x = angle - j.at; j.v += (-w * w * x - 2 * .17 * w * j.v) * h; angle += j.v * h
    const calm = 1 - Math.exp(-Math.max(0, j.t - .45) * 1.6); j.pull += h * (.5 + .5 * j.dice) * calm
    if (j.pull > 1) { j.pull = 0; j.dice = (j.dice * 7.31 + .37) % 1; j.at += .0035 * j.way * (.4 + j.dice); j.v += .16 * j.way * j.dice; shake = 1 }
    shake = Math.max(shake * Math.exp(-7 * h), calm * (.10 + .42 * j.pull * j.pull)); speed = j.v / TURN * .2
  }

  const api = {
    at: [...G.nip],
    spin(to = 1) { if (jam) { speed = .12 * Math.sign(to); jam = null; shake = 1 } want = to },
    jam() { if (jam) return; const v = speed * TURN; jam = { t: 0, at: angle, v, way: Math.sign(v) || 1, pull: .2, dice: .43 }; shake = 1; want = 0 },
    get speed() { return speed },                                       // 1 = normal, about 0 while it is stuck
    get jammed() { return !!jam },
    get strain() { return jam ? shake : 0 },                            // 0..1 for sound, dust and the camera
    get feed() { return jam ? 0 : speed * TURN * RADIUS },              // metres a second at the nip, upwards: how fast it pulls something in
  }

  function place() {
    for (const p of live) p.node.rotation.z = p.base + angle * p.k + p.slack * shake * (.6 * Math.sin(time * p.beat * 6.2832) + .4 * Math.sin(time * p.beat * 10.7 + p.k))
  }
  return {
    api,
    update(dt) { let n = Math.min(60, Math.ceil(dt * 240 - 1e-6)); if (n > 0) for (const h = dt / n; n > 0; n--) { time += h; if (jam) stuck(h); else run(h) } place() },
    reset() { jam = null; speed = want = 1; shake = 0; place() },
  }
}
