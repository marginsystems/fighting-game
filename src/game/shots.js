// The few camera shots of the flow that are not scenes: the two at the start of a match, the one on the winner, the one behind the choice of fighters,
// and the whip pan that hides the change to another match. Places count from the fighter, +x toward the opponent.
const lens = 30, OUT = .15, IN = .42, FAR = 1.2          // the whip: seconds away, seconds back, how far it turns
export const SHOTS = {
  // low and close past the shoulder, then the face
  sable: [[0, { at: [.05, 1.18, 0], yaw: 62, pitch: -7, d: 2.5, fov: lens }], [1.35, { at: [.02, 1.42, 0], yaw: 44, pitch: -3, d: 1.75, fov: lens }, 'io']],
  mako: [[0, { at: [.05, 1.02, 0], yaw: 30, pitch: -9, d: 3.3, fov: lens }], [1.35, { at: [.05, 1.62, 0], yaw: 52, pitch: -5, d: 2.2, fov: lens }, 'io']],
  // she begins upright, so the lens begins higher
  ranger: [[0, { at: [.05, 1.27, 0], yaw: 58, pitch: -6, d: 2.75, fov: lens }], [1.35, { at: [.02, 1.40, 0], yaw: 44, pitch: -3, d: 1.85, fov: lens }, 'io']],
  win: [[0, { at: [.15, 1.12, 0], yaw: 34, pitch: -4, d: 3.5, fov: lens }], [7, { at: [.1, 1.3, 0], yaw: 48, pitch: -5, d: 2.7, fov: lens }, 'out']],
  // both of them between the names, the camera drifts closer
  select: [[0, { at: [0, .98, 0], yaw: -9, pitch: 0, d: 6.1, fov: lens }], [14, { at: [0, 1, 0], yaw: 9, pitch: -1.5, d: 5.6, fov: lens }, 'out']],
}
// a phone held upright: far enough for both of them, and high enough in the picture to stand above the names
export const TALL = {
  win: [[0, { at: [.1, .74, 0], yaw: 30, pitch: 1, d: 6, fov: lens }], [7, { at: [.08, .86, 0], yaw: 42, pitch: 0, d: 5, fov: lens }, 'out']],
  select: [[0, { at: [0, .12, 0], yaw: -7, pitch: 4.8, d: 11.8, fov: lens }], [14, { at: [0, .12, 0], yaw: 7, pitch: 4.4, d: 11.2, fov: lens }, 'out']],
}
// the same place of the lens, looking to the side by an angle
const turned = (p, a) => { const c = Math.cos(a), s = Math.sin(a), x = p.at[0] - p.eye[0], z = p.at[2] - p.eye[2]; return { ...p, focus: null, at: [p.eye[0] + x * c - z * s, p.at[1], p.eye[2] + x * s + z * c] } }

export function createShots(director) {
  let shot = null, swing = null, name = '', tall = false
  const upright = () => (director.cam?.aspect ?? 2) < 1, list = () => (tall && TALL[name]) || SHOTS[name]
  // the way back in: the new picture, still turned away, comes to rest
  const back = (s, look) => (real) => turned(look(real), -FAR * (1 - Math.min(1, (s.t - OUT) / IN)) ** 3)
  return {
    get on() { return !!shot }, get at() { return shot ? shot.t || 0 : 0 }, get name() { return shot ? name : '' },
    // from: where in the shot it starts
    play(what, f, blend = 0, from = 0) { name = what; tall = upright(); shot = director.play(list(), { x: f.x, face: f.face, blend }); if (shot && from) shot.t = from; return list().at(-1)[0] },
    stop(blend = .6) { name = ''; if (swing && !swing.done) swing = null; if (shot) { shot = null; director.stop(blend) } },
    /* the camera swings away, change() puts another match there while everything is a blur, and it swings in from the other side.
       pair(): the two fighters after the change. A second whip before the change only changes what comes */
    whip(change, pair) {
      if (!director.film || !director.now?.eye) { swing = null; return change() }
      if (swing && !swing.done) { swing.change = change; return }
      const from = director.now, s = swing = { t: 0, done: false, change, pair }; shot = director.film(() => turned(from, FAR * Math.min(1, s.t / OUT) ** 2))
    },
    update(real) {
      if (shot) shot.t = (shot.t || 0) + real; if (shot?.keys && name && tall !== upright()) { tall = !tall; shot.keys = list() }          // the phone was turned
      const s = swing; if (!s) return; s.t += real
      if (s.done) { if (s.t >= OUT + IN) { swing = null; if (s.calm) this.stop(0) } return } if (s.t < OUT) return
      s.done = true; s.t = OUT; s.change()
      if (shot) { shot.look = back(s, shot.look); return } const [a, b] = s.pair(); s.calm = true; shot = director.film(back(s, () => (director.base ? director.calm_ : director.frame(director.fight(a, b, 0)))))
    },
  }
}
