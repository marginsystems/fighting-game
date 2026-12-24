// The camera that looks for the best place to see a blow from: everybody is in the picture, and nobody stands in front of it.
import test from 'node:test'
import assert from 'node:assert/strict'
import { bestView, fit, gap, open, wayTo } from '../src/cinema/best_view.js'
import { cross, dot, sub, unit } from '../src/math.js'

const FOV = 36, ASPECT = 16 / 9, tv = Math.tan(FOV / 2 * Math.PI / 180), th = tv * ASPECT
// where a point is in the picture, -1..1 from edge to edge
const seen = (eye, at, p) => { const back = unit(sub(eye, at)), right = unit(cross([0, 1, 0], back)), up = cross(back, right), v = sub(p, eye), z = -dot(v, back); return [dot(v, right) / z / th, dot(v, up) / z / tv, z] }
// a simple body: x where it stands, look: the way it faces, lean: how far the head is thrown back
const body = (x, look, lean = 0) => { const top = [x - look * lean, 1.6 - lean * .3, 0], chest = [x - look * lean * .5, 1.3, 0], hips = [x, .95, 0], feet = [[x - .2, .05, .1], [x + .25, .05, -.1]]; return { head: top, face: [look, 0, 0], hips, chest, feet, parts: [[hips, chest, .16], [chest, top, .08], [hips, feet[0], .09], [hips, feet[1], .09]] } }

test('the distance between two lines', () => {
  assert.ok(Math.abs(gap([0, 0, 0], [1, 0, 0], [.5, 1, -1], [.5, 1, 1]) - 1) < 1e-9); assert.ok(Math.abs(gap([0, 0, 0], [1, 0, 0], [3, 0, 0], [4, 0, 0]) - 2) < 1e-9)
})
test('the lens stands so that every point is in the picture', () => {
  const points = [[-1.4, 1.8, .2, .15], [1.9, .1, -.3, .1], [.2, 1.1, .9, .1], [0, 2.4, 0, .1]]
  for (const az of [-60, -20, 0, 35, 70]) for (const el of [-12, 0, 20]) { const way = wayTo(az, el, 1), f = fit(way, points, tv, th), eye = f.at.map((c, i) => c + way[i] * f.far); for (const p of points) { const [x, y, z] = seen(eye, f.at, p); assert.ok(z > 0 && Math.abs(x) < .9 && Math.abs(y) < .9, `${az} ${el}: ${x} ${y}`) } assert.ok(f.far < 9) }
})
test('a body between the lens and the blow hides it', () => { const b = body(0, 1); assert.equal(open([-3, 1.2, 0], [1, 1.2, 0], [b]), 0); assert.equal(open([1, 1.2, 3], [1, 1.2, 0], [b]), 1) })
test('it finds a place where the blow, both heads and the face of the struck one can be seen', () => {
  for (const dir of [1, -1]) for (const y of [.3, 1.1, 1.6]) for (const x0 of [0, 3.9 * dir]) {
    const moments = [-20, -14, -9, -5, -2, 0, 3, 6, 9].map((t) => ({ t, a: body(x0 - dir * .55, dir), b: body(x0 + dir * (.45 + Math.max(0, t) * .04), -dir, Math.max(0, t) * .05) })), hit = [x0 + dir * .35, y, 0], cut = { fov: FOV, az: [14, 28, 42, 56, 68], el: [-13, -5, 4, 14], want: [46, -9], whole: y < .75 }
    const v = bestView({ moments, hit, dir, cut, aspect: ASPECT, edge: 4.55 }), last = moments.at(-1)
    for (const u of [.6, .8, 1]) { const eye = v.eye(u), at = v.at(u); assert.ok(eye.every(Number.isFinite) && eye[1] > .1); for (const p of [hit, last.a.head, last.b.head]) { const [px, py] = seen(eye, at, p); assert.ok(Math.abs(px) < 1 && Math.abs(py) < 1, `outside at ${u}: ${px} ${py}, dir ${dir}, y ${y}, x ${x0}`) } assert.ok(open(eye, hit, [last.a, last.b], .5) > 0, 'something stands in front of the blow') }
    const w = bestView({ moments, hit, dir, cut: { ...cut, az: [-66, -38, -10, 28], want: [-36, 2] }, aspect: ASPECT, edge: 4.55, not: v.way }); assert.ok(dot(w.way, v.way) < .97, 'the second shot looks from somewhere else')
  }
})
test('the view of the fall is judged at the moment the body meets the floor, however late that is', () => {
  const fall = (at) => [-19, -15, -11, -7, -3, 1, 5, 9, 13].map((t) => ({ t: t + at, a: body(-1.4, 1), b: body(.4 + Math.max(0, t + 19) * .03, -1, Math.min(1.2, (t + 19) * .05)) })), cut = { fall: true, fov: 30, az: [-70, -46, -22, 10, 38], el: [1, 4, 8], want: [-46, 2] }, look = (at, mark) => bestView({ moments: fall(at), hit: [1, .3, 0], dir: 1, cut: { ...cut, mark }, aspect: ASPECT, edge: 4.55 })
  const now = look(0, 0), late = look(70, 70), lost = look(70); assert.deepEqual([late.az, late.el, late.score], [now.az, now.el, now.score]); assert.notEqual(lost.score, now.score)
})
