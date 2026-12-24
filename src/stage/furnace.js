// The furnace door: a heavy plate that hangs on chains. A winch pulls, the door follows with a jerk, sways and settles;
// the counterweight, the chain wheels and the links move with it, and the light of the fire follows the gap.
import * as THREE from 'three'
import L from './layout.json'
import D from './furnace.json'

const F = L.furnace, LIFT = F.door[1], { fight: FIGHT, seams: SEAMS, speed: SPEED, pull: PULL } = D.motion, PITCH = D.chain.pitch, OVER = D.door.over, SWAY = D.door.sway
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x)

export function createFurnace(nodes, U) {
  const keep = (n) => n && { n, y: n.position.y, q: n.quaternion.clone() }
  const door = keep(nodes.furnace_door), weight = keep(nodes.furnace_weight), shaft = keep(nodes.furnace_shaft)
  const turn = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1)
  // chain links stand in the mesh from the top down, so a shorter chain is just a shorter draw range
  const chain = (n, from, end) => {
    if (!n) return null
    const meshes = [], links = Math.round((from - end) / PITCH); n.traverse?.((o) => { if (o.geometry?.index) meshes.push({ g: o.geometry, one: o.geometry.index.count / links }) })
    return { n, y: n.position.y, meshes, links, from }
  }
  const up = chain(nodes.furnace_chain, D.chain.top, D.chain.doorEnd), down = chain(nodes.furnace_chain_b, D.chain.top, D.chain.weightEnd)
  const run = (c, moved, pin) => {
    if (!c) return
    const p = PITCH * 2, s = ((moved % p) + p) % p, n = clamp(Math.floor((c.from + s - pin) / PITCH + .5), 1, c.links)
    const k = Math.min(Math.floor(s / PITCH), n - 1); c.n.position.y = c.y + s; for (const m of c.meshes) m.g.setDrawRange(Math.round(k * m.one), Math.round((n - k) * m.one))      // the link that already lies over the wheel is left out
  }

  let want, hot, wantHot, pull, speed, limit, force, y, v, tilt, tiltV, stuck, time
  const at = new THREE.Vector3(...F.at)

  function reset() { want = pull = y = FIGHT; hot = wantHot = 0; speed = v = tilt = tiltV = 0; limit = SPEED; force = PULL; stuck = true; time = 0; show() }

  function show() {
    const s = y * LIFT
    if (door) { door.n.position.y = door.y + s; door.n.quaternion.copy(door.q).multiply(turn.setFromAxisAngle(Z, tilt)) }
    if (weight) weight.n.position.y = weight.y - s
    if (shaft) shaft.n.quaternion.copy(shaft.q).multiply(turn.setFromAxisAngle(X, s / D.wheel.pitch))
    run(up, s, D.door.pin + s); run(down, -s, D.weight.pin - s)
    // fire never stands still: a slow breath, and a quick flicker when it roars
    const breath = .55 * Math.sin(time * 2.3) * Math.sin(time * .83 + 1) + .30 * Math.sin(time * 6.1 + 2 * Math.sin(time * 1.7)) + .15 * Math.sin(time * 15.7), roar = hot * (1 + .16 * breath + .10 * Math.sin(time * 23) * Math.sin(time * 7.3))
    if (U?.uDoor) U.uDoor.value = (SEAMS + (1 - SEAMS) * clamp(y, 0, OVER)) * (1 + .05 * breath + .75 * roar)
    if (U?.uFireCol) U.uFireCol.value.set(1, .47, .155).multiplyScalar(17 * roar)
  }

  function step(h) {
    // the winch: runs up, runs, brakes in time
    const breath = want === FIGHT ? .010 * Math.sin(time * .53) + .006 * Math.sin(time * 1.31 + 1) : 0, gap = want + breath - pull
    const wish = Math.sign(gap) * Math.min(limit, Math.sqrt(1.6 * force * Math.abs(gap))); speed += clamp(wish - speed, -force * h, force * h); pull += speed * h
    if (Math.abs(gap) < 1e-4 && Math.abs(speed) < .01) { pull = want + breath; speed = 0 }
    // the door: rust holds it until the chains are tight, then it breaks loose with a jerk
    const d = pull - y
    if (stuck) { if (Math.abs(d) < .016) return settle(h); stuck = false; v += Math.sign(d) * .16; tiltV += .07 * (Math.sin(time * 91) > 0 ? 1 : -1) }
    v += (d * 420 - (v - speed) * 11) * h; y += v * h
    if (y < 0) { y = 0; if (v < -.05) tiltV += v * .12; v *= -.22 } else if (y > OVER) { y = OVER; v *= -.25 }
    if (Math.abs(d) < .004 && Math.abs(v) < .012 && speed === 0) { stuck = true; v = 0 }
    settle(h)
  }
  function settle(h) { tiltV += (-tilt * 260 - tiltV * 6) * h; tilt = clamp(tilt + tiltV * h, -SWAY, SWAY) }

  function update(dt) {
    const d = Math.min(dt || 0, .1), n = Math.ceil(d / .005); time += d; hot += (wantHot - hot) * (1 - Math.exp(-3.5 * d))
    for (let i = 0; i < n; i++) step(d / n)
    show()
  }

  const winch = (open, seconds) => { want = clamp(+open || 0); limit = seconds > 0 ? clamp(1.25 / seconds, .1, 6) : SPEED; force = Math.max(PULL, limit * limit * 4) }

  reset()
  return {
    api: {
      at,
      // 0 closed .. 1 open. seconds: how long the whole way takes (usual 1.4)
      door: winch,
      // 0 as in the fight .. 1 roaring. When the fire calms down after a finisher, the door goes back to where it hangs in the fight
      heat(amount) { wantHot = clamp(+amount || 0); if (!wantHot) winch(FIGHT, 2) },
      get open() { return y }
    },
    // for the flames: how much the fire roars, how far the door is open
    get fire() { return { roar: hot, open: y } },
    update, reset
  }
}
