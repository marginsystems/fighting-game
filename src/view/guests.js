// The others in the practice world. Everybody trains in the lane of the fight on their own screen, so the others stand in rows behind it.
// Everybody starts at the same spot, so each row is moved to a side where the picture is free. They jump down from the walkway when they come and back up when they go, so nobody appears or vanishes in the picture.
import { lerp } from '../math.js'
import { away } from '../sim/match.js'
import { ashAt, second } from './skills.js'

export const ROWS = [-2.05, -2.75, -3.35], SIDE = [1.2, 4, -1.7]          // metres behind the fight, in front of the rail, and metres to the side
const CROWD = [-1, 3.6, .8, 5, -2, 2.4], EDGE = 4.6          // where the names of those stand who have no body here, how far to the side anybody can be seen
const SCENE = /^(cinema|held)$/, SPARE = 2          // so many bodies wait unseen for somebody who picks the same fighter

// load(id): a body of its own. dress(bodies, wanted): its shaders, before it is shown. most: so many are drawn, the rest only have a name
export function createGuests({ gl, scene, load, dress, stage, fx, most }) {
  const live = new Map(), spare = [], breath = () => new Promise((go) => setTimeout(go, 12)), place_ = (p, x) => Math.max(-EDGE, Math.min(EDGE, x + p.shift)); let busy = null, broken = 0, age = 0
  const leave = (h) => { scene.remove(h.body.group); if (spare.push(h) > (most > 1 ? SPARE : 0)) spare.shift().body.dispose() }
  function free(g) { live.delete(g.id); if (g.h) leave(g.h); g.h = null }

  // one after the other, so that the training never waits for two of them
  function bring(g) {
    const at = spare.findIndex((h) => h.id === g.kit)
    if (at >= 0) return place(g, spare.splice(at, 1)[0])
    if (busy) return
    const wanted = () => live.get(g.id) === g && !g.h, born = age
    busy = (async () => {
      const h = await load(g.kit); await feed(h.body.group, wanted)
      try { if (wanted()) await dress([h.body], wanted) } catch (e) { console.warn('guest', e) }
      if (wanted()) place(g, h); else if (born === age) leave(h); else h.body.dispose()          // the memory was given back meanwhile
    })().catch((e) => { broken++; g.failed = true; console.warn('guest', e) }).finally(() => { busy = null })
  }
  // the pictures of a body go to the graphics card one by one, so that nobody who arrives stops the training of the others
  async function feed(group, wanted) {
    const all = new Set(), look = (v) => { if (v?.isTexture && !v.isRenderTargetTexture && !v.isDataTexture) all.add(v) }
    group.traverse((o) => { for (const m of [o.material].flat()) if (m) { Object.values(m).forEach(look); for (const u of Object.values(m.uniforms || {})) look(u?.value) } })
    for (const t of all) { if (!wanted()) return; try { gl.initTexture(t) } catch { /* the first picture brings it */ } await breath() }
  }
  function place(g, h) {
    g.h = h; h.id ??= g.kit; h.anim.cut(); h.body.reset(); h.body.craft?.reset(); h.petrify?.(0); h.body.group.visible = true; h.body.mirror?.(false); Object.assign(h, { seen: false, was: null, face: 0, clock: g.row * 47 + 13, cycle: 0, stateKey: '' })
    if (h.mocap) { h.anim.lane = 0; h.body.group.position.z = ROWS[g.row] } else h.body.lane?.(ROWS[g.row])
    g.shadow.drop(); scene.add(h.body.group)
  }

  function draw(g, dt, real, eye) {
    const { h, shadow } = g, { a, df } = shadow; let f = shadow.f; const o = shadow.foe
    if (SCENE.test(f.state)) f = Object.create(f, { state: { value: 'idle' } })          // a scene of theirs plays on their own screen
    if (f.face !== h.face) { if (h.face) h.anim.flip(); h.face = f.face }
    const x = lerp(f.prevX, f.x, a), y = lerp(f.prevY, f.y, a), p = { x: place_(g, x), y, ...second(h.choose(h, f, a, df || real * 60, o, 0), f, h.anim.clips) }
    h.clip = p.name; h.place = p.x; h.anim.play({ look: 0, ...p, df: df || real * 60, dt, x: p.x * h.face }); h.seen = true
    h.body.shape?.(f, h.face, a, dt, df, 0, false); h.body.put(p.x); h.x = p.x
    if (h.body.shape) h.body.setPose(dt, real); else h.body.setPose(h.anim.rig, h.face, dt)
    // who vanishes burns up here as well, and is not drawn on the way behind the other one
    const jump = h.was != null && Math.abs(f.x - h.was) > .5; h.was = f.x; h.body.craft?.ash(ashAt(f, lerp(f.pf, f.f, a)), 1); h.body.group.visible = !away(f) && !(jump && f.def?.gone)
    h.body.watch?.(eye); h.body.update(dt, real); h.body.light?.({ field: stage.field, flashes: fx.flashes })
  }

  return {
    live, get most() { return most }, set most(n) { most = n },
    // list: [{ id, kit, shadow }] in the order they came. The first ones get a body
    update(list, dt, real, eye) {
      const here = new Set(list.map((p) => p.id))
      let room = most
      for (const g of [...live.values()]) {
        if (here.has(g.id) && !g.over) {
          if (room-- > 0) continue
          // fewer bodies than before, because this computer is too slow for them: who came last goes back among the names
          g.over = true; if (g.h) g.shadow = g.shadow.ghost()
        }
        if (!g.h || g.shadow.gone) free(g); else if (!g.leaves) { g.leaves = true; g.shadow.leap() }
      }
      for (const p of list) {
        // after a lost connection the same players come again, each with a new match behind them: the body follows that one from now on
        const g = live.get(p.id)
        if (g && !g.over && g.shadow !== p.shadow) {
          if (g.kit !== p.kit) free(g)
          else { if (g.leaves && g.h) p.shadow.drop(Math.max(g.shadow.f.y, .01)); g.leaves = false; g.shadow = p.shadow; p.shift = g.shift }
        }
        if (live.has(p.id) || live.size >= most || broken > 3) continue
        const used = new Set([...live.values()].map((g) => g.row)), row = [...ROWS.keys()].find((i) => !used.has(i)) ?? live.size % ROWS.length
        p.shift = SIDE[row]; live.set(p.id, { ...p, row, h: null })
      }
      list.forEach((p, i) => { if (!live.has(p.id)) p.shift = CROWD[i % CROWD.length] })
      for (const g of live.values()) if (g.h) { if (g.leaves) g.shadow.step(real); draw(g, dt, real, eye) } else if (!g.failed && !busy) bring(g)
    },
    // over the head of somebody, in the world. Who has no body here is a name among the crowd behind the rail
    head(id, x) { const g = live.get(id), h = g?.h; if (!h) return [x, 1.95, -4.3]; const p = h.body.where('head'); return [p[0], p[1] + .42, ROWS[g.row]] },
    shown: (id) => !!live.get(id)?.h,
    // a fight begins: nobody stands behind it. drop: their memory is given back as well
    clear() { for (const g of [...live.values()]) free(g); broken = 0 },
    drop() { age++; this.clear(); for (const h of spare.splice(0)) h.body.dispose() },
  }
}
