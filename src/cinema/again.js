// The last blow of a round once more. While the fight runs, the solved poses of the last seconds are kept. After a knock-out they run again in bullet time, seen from three other places:
// one from beside the one who strikes, one from the side of the one who takes it, and one from close to the floor where the body comes down. Which places these are, best_view.js finds out for every blow. A shot that would show nothing well is left out.
// The rules wait meanwhile, and any two buttons skip it, like every scene.
import { clamp, lerp, smooth } from '../math.js'
import { bestView, bodyOf } from './best_view.js'

const KEEP = 240, WAIT = 14, WORD = 1.9, POOR = 4.2            // steps that are kept, steps the beaten one lies on the ground before it starts, seconds the big word needs to come and go (ui/calls.js), a view worth less than this is left out
// from and to: steps before and after the blow. pace: how fast time runs [step, pace]. az, el: directions to try, degrees from the front toward the one who strikes and above, want: the one that suits the shot, cue: its sound (audio)
export const CUTS = [
  { from: -20, to: 9, cue: 'whip', pace: [[-20, .9], [-5, .8], [-1.5, .16], [5, .16], [9, .5]], fov: 36, roll: -3, open: 5, az: [0, 14, 28, 42, 56, 68, 80], el: [-13, -5, 4, 14, 25], want: [46, -9] },
  { from: -4, to: 30, cue: 'boom', pace: [[-4, .4], [-1, .15], [7, .17], [18, .8], [30, 1]], fov: 26, roll: 2, open: 6, az: [-80, -66, -52, -38, -24, -10, 4], el: [-9, 0, 9, 18, 28], want: [-36, 2] },
  // the fall. Its steps count from the moment the body meets the floor
  { fall: true, from: -19, to: 13, cue: 'land', pace: [[-19, .9], [-5, .5], [0, .3], [5, .35], [13, .9]], fov: 30, roll: -2, open: 5, az: [-70, -58, -46, -34, -22, -10, 10, 24, 38], el: [1, 4, 8], want: [-46, 2] },
]
const along = (k, t) => { let i = 0; while (i < k.length - 2 && k[i + 1][0] <= t) i++; const [a, x] = k[i], [b, y] = k[i + 1]; return lerp(x, y, smooth(0, 1, clamp((t - a) / (b - a)))) }

export function createAgain({ world, events, lens, grade, keep, cutBlur, edge }) {
  const { cast, director } = world, ring = []; let head = 0, T = 0, blow = null, wait = 0, since = 0, run = null, of = ''
  // a body that keeps its pictures itself (Dawn Mage, ranger/mageRig.js) says how. The recorded ones are places and turns of all bones
  const slot = (h) => h.tape ? { ...h.tape.slot(), x: 0, y: 0, face: 1, craft: [0, 0], gone: false } : ({ P: new Float32Array(h.anim.P.length * 3), D: new Float32Array(h.anim.P.length * 4), x: 0, y: 0, face: 1, craft: [0, 0], gone: false })
  // the two pictures around a step, and how far between them
  const find = (t) => { let a = null, b = null; for (const r of ring) { if (r.T <= t && (!a || r.T > a.T)) a = r; if (r.T > t && (!b || r.T < b.T)) b = r } a ||= b; b ||= a; return [a, b, a === b ? 0 : (t - a.T) / (b.T - a.T)] }

  events.on('hit', (e) => { if (e.last && !e.scene && world.taped) blow = { T, x: e.x, y: e.y, dir: e.dir || 1, side: e.side, e: { ...e } } })
  const names = (h) => (h.tape || h.anim).index
  const again = {
    get on() { return !!run }, get due() { return !!(wait && blow) }, pace: 1, over: [], now: () => run ? (run.t - run.c.from) / (run.c.to - run.c.from) : 0,          // how far the shot is, 0 to 1
    // after a picture of the fight: what stands there now. df: steps since the last one. While both stand still in a blow, the one who is hit already gives way: a little time passes here too
    record(df, held) {
      const who = cast.map((h) => h.id ?? h.who).join('/'); if (who !== of) { of = who; this.clear() }
      if (!world.taped || run || !cast[0].seen) return; T += held > 0 ? held * 20 : df; const last = ring[(head + KEEP - 1) % KEEP]; if (last && T - last.T < .3) return
      const r = ring[head] ||= { T: 0, two: cast.map(slot) }; head = (head + 1) % KEEP; r.T = T
      cast.forEach((h, i) => { const o = r.two[i]; if (h.tape) h.tape.keep(o); else { const { P, D } = h.anim; for (let b = 0; b < P.length; b++) { o.P.set(P[b], b * 3); o.D.set(D[b], b * 4) } o.x = h.body.group.position.x; o.y = h.body.group.position.y } o.face = h.face; o.gone = !!world.skills?.state(i, o.craft) })
    },
    // a round is over. m: the match, wanted: false when a finisher or nothing follows
    ask(wanted = true) { if (!blow || !world.taped) return; since = 0; if (wanted) wait = WAIT; else blow = null },
    // is it time? The beaten one has come down and lies there, and the word has been read. real: true seconds
    ready(m, dt, real = dt) { if (!wait || !blow || run) return false; since += real; if (m.phase !== 'ending') { wait = 0; blow = null; return false } const f = m.f[blow.side]; if (f.state === 'down') { blow.down ??= T; wait = Math.max(.001, wait - dt * 60) } if (wait > .001 || since < WORD) return false; wait = 0; return ring.length > 30 },
    // all shots are chosen at once. One that would show nothing well is left out, as long as two others are there
    start() {
      const b = blow, plan = []; let not = null
      for (let c of CUTS) {
        let spot = [b.x, b.y, 0]; const moments = []
        if (c.fall) { const at = b.down - b.T; if (!(at > 26 && at < 130)) continue; c = { ...c, mark: at, from: c.from + at, to: c.to + at, pace: c.pace.map(([t, k]) => [t + at, k]) }; spot = bodyOf(names(cast[b.side]), find(b.T + at)[0].two[b.side]).hips }
        for (let k = 0; k < 9; k++) { const t = c.from + (c.to - c.from) * k / 8, r = find(b.T + t)[0], [a, o] = [1 - b.side, b.side].map((i) => ({ ...bodyOf(names(cast[i]), r.two[i]), skirt: cast[i].who === 'sable' || cast[i].id === 'ranger' })); moments.push({ t, a, b: o }) }
        const view = bestView({ moments, hit: spot, dir: b.dir, cut: { ...c, whole: b.y < .75 }, aspect: Math.max(.6, director.cam.aspect), edge, not }); not = view.way; plan.push({ c, spot, view })
      }
      const bar = Math.min(POOR, plan.map((p) => p.view.score).sort((p, q) => q - p)[1]); run = { plan: plan.filter((p) => p.view.score >= bar), cut: -1, t: 0, hit: false }; keep(); events.send('replay', { on: true }); this.next()
    },
    next() {
      const shot = run.plan[++run.cut], b = blow; if (!shot) return this.stop(); const { c, spot, view: best } = shot; again.view = best; run.c = c; run.t = c.from; run.hit = false; run.spot = spot; cutBlur()
      director.film(() => { const u = clamp((run.t - c.from) / (c.to - c.from)), view = { eye: best.eye(u), at: best.at(u), fov: c.fov, roll: c.roll * b.dir, open: c.open, hard: run.fresh }; view.focus = { at: spot }; run.fresh = false; lens(1 / 60, view); return view }, 0); run.fresh = true
    },
    update(dt) {
      run.t += dt * 60; if (run.t >= run.c.to) { this.next(); if (!run) return } const { c } = run; this.pace = along(c.pace, run.t)          // c only now: the shot may have changed, and the blow belongs to the shots before the fall
      if (!run.hit && c.fall && run.t >= c.mark) { run.hit = true; world.fx.dust({ x: run.spot[0], z: run.spot[2], dir: blow.dir, power: 1.1 }); director.quake(.6); events.send('cue', { name: c.cue, x: run.spot[0], again: true }) }
      if (!run.hit && !c.fall && run.t >= 0) { run.hit = true; const { e } = blow; world.fx.hit({ ...e, z: .1, power: 1.1, who: cast[e.side].who, again: true }); director.quake(.45); events.send('cue', { name: c.cue, x: blow.x, again: true }) }
      grade({ sat: .92, con: 1.12, vig: .42 }, 1)
      const [a, b, k] = find(blow.T + run.t); this.over = cast.map((h, i) => { const p = a.two[i], q = b.two[i], w = p.face === q.face ? k : 0; return { tape: [p, q, w], x: lerp(p.x, q.x, w), y: lerp(p.y, q.y, w), face: p.face, craft: p.craft, gone: p.gone || q.gone } })
    },
    stop() { if (!run) return; events.send('replay', { on: false }); run = null; blow = null; this.over = []; this.pace = 1; cutBlur(); director.stop(0); this.fresh = true },
    clear() { ring.length = 0; head = 0; blow = null; wait = 0; if (run) this.stop() },
  }
  return again
}
