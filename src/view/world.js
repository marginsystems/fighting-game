// Puts the picture together: stage, both fighters, effects, camera, last step. It only reads the match, it never changes it.
import * as THREE from 'three'
import { createStage } from '../stage/index.js'
import { mountChoice } from '../stage/choice.js'
import { createFx } from '../fx/index.js'
import { Post } from './post.js'
import { Director } from './camera.js'
import { kitOf } from '../fighter/shared/kit.js'
import { load as bones } from '../fighter/shared/xray.js'
import { Lamps } from '../fighter/shared/lamps.js'
import { availableFighters, createFighterOf, fetchFighter } from '../fighter/cast.js'
import { breath, hurry, next, sent, through } from '../fighter/actor/steps.js'
import { cheers } from '../anim/mocap/choose.js'
import { pairLoader } from '../fighter/roster.js'
import { touch } from '../anim/contact.js'
import { Apart, LANE, reached } from '../anim/mocap/apart.js'
import { Aim, blows } from '../anim/mocap/aim.js'
import { EDGE, BARS, away } from '../sim/match.js'
import { Feel } from './feel.js'
import { Skills, leaves } from './skills.js'
import { Moods } from './moods.js'
import { Ahead } from './ahead.js'
import { sparing } from './sparing.js'
import { early, frontsFirst } from './fronts.js'
import { lerp } from '../math.js'
import { eye, pitch } from './gaze.js'
import { forget } from './unseen.js'
import { createGuests } from './guests.js'
import { createEye, settle, walk } from './roam.js'
import { standOn } from '../game/roam.js'

const BUSY = /^(hit|float|down|rise|wall|daze|cinema|held)$/, FREE = /^(cinema|held)$/, LIES = /^(down|rise)$/

// How many finished fighters wait unseen for the next choice. One takes about 130 MB of pictures at full quality and 40 MB in the light one.
// A phone keeps only the one who stood there last, and only while the choice is open (thin). With three made ahead it grew by 430 MB in the seconds after a tap on a name, and Safari closed the page
export const waiting = (quality, memory = globalThis.navigator?.deviceMemory ?? 8) => (quality === 'low' ? { keep: 1, most: 3, ahead: false } : { keep: memory >= 8 ? 6 : 2 })

export const FIRST = ['sable', 'mako']          // who stands there when the game starts

export async function createWorld({ canvas, quality = 'high', pair = FIRST }) {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
  gl.debug.checkShaderErrors = !!(import.meta.env?.DEV ?? true)          // the log of every shader costs the start of the built game about a second and a half on Windows
  gl.toneMapping = THREE.NoToneMapping; gl.outputColorSpace = THREE.LinearSRGBColorSpace; gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap; gl.setPixelRatio(1); frontsFirst(gl)
  // The browser may take the card away and give it back empty. Whatever comes before everybody is there is made up for at the end
  let back = null, missed = false, returns = 0; const given = () => { returns++; if (back) back(); else missed = true }; canvas.addEventListener?.('webglcontextrestored', given)
  // What the bodies need comes beside the files of the stage. Asked for only when the place stood, it was a second and a third trip, and the line had nothing to do in between
  for (const id of pair) fetchFighter(id); kitOf(gl, quality).catch(() => {}); bones().catch(() => {})
  const scene = new THREE.Scene(), post = new Post(gl, { quality }), plain = { ...post.lens, glow: post.u.uGlow.value }; let stage = await createStage({ renderer: gl, quality, reflection: post.reflection }); const fx = createFx({ renderer: gl, quality, paved: stage.paved }), director = new Director(); standOn(stage.place)
  scene.add(stage.group, fx.group); if (stage.env) scene.environment = stage.env
  const load = (id) => createFighterOf(id, { renderer: gl, quality, stage })
  const cast = await Promise.all(pair.map(load)), roster = await availableFighters()
  // solid: both have a body of balls, so blows end on it and nobody stands in the other one. Only the plain free figures have none
  let mocap = cast.every((h) => h.mocap), solid = cast.every((h) => h.balls); const apart = new Apart(), moods = new Moods(cast)
  // Windups track the casting hands up to the simulation's release frame.
  function gather(i, h, f, a) {
    if (f.state !== 'attack') { h.primed = 0; return }
    const t = lerp(f.pf, f.f, a)
    for (const s of f.def.shots) {
      if (t >= s.at) continue
      if (s.look === 'lightning') fx.arc?.(i, h.bone, Math.max(t / s.at, h.primed || 0), f.face, !!s.signature)
      else if (s.look === 'fire') fx.gather?.(i, h.bone, t / s.at, s.r, !!f.def.hot, f.face)
      else if (s.look === 'arrow') { const n = f.def.shots.indexOf(s), was = n ? f.def.shots[n - 1].at + 3 : 0; if (t > was) fx.draw?.(i, h.bone, (t - was) / (s.at - was), f.face) }
      else continue
      break
    }
  }
  const add = (h) => { scene.add(h.body.group); early(h.body.group); post.motion?.add(h.body.group) }
  cast.forEach(add)
  function dressPair() {
    cast.forEach((h, i) => {
      // her rig keeps to the lane the other one leaves free
      const lane = h.mocap ? (cast[0].who === cast[1].who && cast[1 - i].mocap ? (i ? .04 : -.04) : LANE[h.who]) : cast[1 - i].mocap ? -LANE[cast[1 - i].who] : i ? .04 : -.04
      if (h.mocap) h.anim.lane = lane; else h.body.lane?.(lane)
      const mirror = i === 1 && cast[0].body.who === h.body.who
      if (h.body.mirror) return h.body.mirror(mirror)
      for (const mesh of h.body.meshes) {
        if (!/^(cloth|metal|leather)/.test(mesh.name)) continue
        const color = mesh.material.userData.u.uColour.value
        mesh.userData.originalColor ??= color.clone()
        color.copy(mesh.userData.originalColor)
        if (mirror) color.setRGB(.24 * color.r, 1.6 * color.g, 2.4 * color.b)
      }
    })
  }
  dressPair()
  let aim = solid ? new Aim(cast) : null
  const loader = pairLoader(cast, load, (next, retired, made, kept) => {
    world.releaseCast?.()
    for (const h of retired) { post.motion?.drop(h.body.group); h.body.dispose() }
    for (const h of kept) { post.motion?.drop(h.body.group); scene.remove(h.body.group); h.body.reset?.(); h.body.craft?.reset(); h.body.group.visible = true }          // waits unseen, clean, until somebody chooses it again
    made.forEach(add)
    // The cinematic director and event listeners retain this exact array.
    cast.splice(0, 2, ...next)
    world.mocap = mocap = cast.every((h) => h.mocap); solid = cast.every((h) => h.balls)
    dressPair()
    world.aim = aim = solid ? new Aim(cast) : null
    post.motion?.cut(); harden()
  }, dress, undefined, { ...waiting(quality), fetch: fetchFighter, hurry: (on) => { hurry(on); world.awaited = on }, lost: () => gl.getContext().isContextLost() })
  const DEEP = ['inside', 'fire']
  // Newcomers get their shaders while the others go on: one picture with them in it that draws nothing (ahead.js), then the wait. Without it the first picture of a new pair stood still for 25 s on Windows.
  // The look inside and the fire are asked for as well, but nobody waits for them: only a finisher needs them. For somebody who has been chosen they come after the picture he appears in, a bite after each picture while they enter the ring and between the rounds, and never while two fight (room): to lay the bones into a body takes a phone two seconds, half of the wait
  async function dress(bodies, wanted, free = null) {
    const { ahead } = world, pause = async () => { await breath(); await free?.() }, room = new THREE.WebGLRenderTarget(8, 8), late = (on) => { for (const b of bodies) for (const part of DEEP) if (b[part]) b[part].building = on }; let later = false
    // a body that stands in the ring already stays there
    const unseen = (part) => ahead.dry(() => {
      const old = gl.getRenderTarget(), guests = bodies.filter((b) => b.group.parent !== scene); for (const b of guests) { scene.add(b.group); post.motion?.add(b.group) } for (const b of bodies) b[part]?.warm?.(true); for (const b of guests) b.update(0, 0)
      try { post.render(scene, director.cam, { ground: stage.ground, warp: fx.warp, real: 0, target: room }) } finally { for (const b of bodies) b[part]?.warm?.(false); for (const b of guests) { post.motion?.drop(b.group); scene.remove(b.group) } gl.setRenderTarget(old) }
    })
    // go: whether anybody still needs it. While its programs are asked for the look inside must not hide
    const deep = async (go, rest) => { for (const b of bodies) { await rest(); await b.inside?.preload?.(5, rest) } for (const part of DEEP) { await rest(); bodies = bodies.filter((b) => !b.inside?.gone); if (!go()) return; late(false); try { await unseen(part) } finally { late(true) } } }
    const after = async () => { const rest = async () => { while (world.room === 0 && !over) await new Promise((go) => setTimeout(go, 150)); if (world.room === 1) await next() }; world.laying = (world.laying || 0) + 1; try { await new Promise((go) => setTimeout(go, 60)); await deep(() => !over && bodies.length > 0, rest); await ahead.ready(null, null, 200) } catch (e) { console.warn('a finisher without a look inside:', e) } finally { world.laying--; late(false); room.dispose() } }
    try {
      await unseen('wounds'); const first = gl.info.programs.slice(); if (free) for (const b of bodies) { await pause(); await b.inside?.preload?.() }
      // their pictures go to the card one by one, or the first picture with them in it stands still for up to .4 s
      const pictures = new Set(); for (const b of bodies) b.group.traverse((o) => { for (const m of [o.material].flat()) if (m) for (const v of [...Object.values(m), ...Object.values(m.uniforms || {}).map((u) => u?.value)]) if (v?.isTexture && !v.isRenderTargetTexture && v.image) pictures.add(v) })
      for (const t of pictures) { await pause(); if (!wanted()) return; await through(sent(gl, t)) }
      if (free) for (const part of DEEP) { await pause(); if (!wanted()) return; await unseen(part) }
      late(true); await ahead.ready(null, first)
      if (free) setTimeout(() => ahead.ready(null, null, 200).catch(() => {}).finally(() => late(false)), 400); else { later = true; after() }
    } catch (e) { console.warn('a newcomer comes unprepared:', e) } finally { if (!later) room.dispose() }
  }
  // Stone is a program of its own (fighter/shared/craft.js), and only a double of stone shows it. It is asked for as soon as somebody who leaves one stands in the ring, before what only a finisher needs, and nobody waits for it.
  // Built is not enough: a card makes its own code for a program when something is drawn with it for the first time (ahead.js). So each body is drawn in stone once, right before an ordinary picture that covers it (render)
  const wear = []; let over = false; const inRing = (b) => !over && cast.find((h) => h.body === b), double = (b) => skills.statue.find((s) => s?.body === b), inStone = (b) => new Set([...b.craft.of(), ...(double(b)?.shadows() || [])])
  function dressed(b, draw) {
    const s = double(b), seen = s?.group.visible, old = gl.getRenderTarget(); b.craft.wear(true); if (s) { s.throws(true); s.group.visible = true } b.lamps?.ready?.(b)
    try { draw() } finally { b.craft.wear(false); if (s) { s.throws(s.rich); s.group.visible = seen } b.lamps?.ready?.(b); gl.setRenderTarget(old) }
  }
  async function harden() {
    if (over || !cast.some((h) => leaves(h.id))) return; const { ahead } = world, todo = cast.map((h) => h.body).filter((b) => b.craft && !b.craft.ready && !b.craft.building); if (!todo.length) return
    const room = new THREE.WebGLRenderTarget(8, 8), before = new Set(gl.info.programs); let fine = false; const gone = new Set(); for (const b of todo) b.craft.building = true
    try {
      for (const b of todo) {
        // while it is grey it stays grey, a body that is away for a moment would not be drawn, and its double comes with the next picture
        let h; do await breath(); while ((h = inRing(b)) && (b.craft.on || !b.group.visible || (leaves(h.id) && !double(b)))); if (h) await ahead.dry(() => ahead.rush(() => dressed(b, () => post.render(scene, director.cam, { ground: stage.ground, warp: fx.warp, real: 0, target: room })))); else gone.add(b)
      }
      await ahead.ready(null, gl.info.programs.filter((p) => !before.has(p)), 60)
      for (const b of todo) if (!gone.has(b) && inRing(b) && await new Promise((go, stop) => wear.push({ b, go, stop }))) b.craft.ready = true
      fine = true
    } catch (e) { console.warn('stone stays grey:', e) } finally { for (const b of todo) b.craft.building = false; room.dispose() }
    if (fine) harden()          // who went away in the middle and is back, and who came meanwhile
  }
  // The look inside a body and its fire are only built while the game loads on a phone, or when a newcomer comes, and a finisher that showed them for the first time stood still for a second and more. So they are drawn with once in the moments
  // when nobody plays and a finisher is still far: while the names stand there, and between two rounds. One program each time. A computer has done that behind the loading picture
  let lit = null, nook = null
  function kindle() {
    const b = cast.map((h) => h.body).find((b) => !b.kindled && b.inside && !DEEP.some((k) => b[k]?.building)); if (!b || over || cast.some((h) => h.body.fire?.on)) return false; const { ahead } = world, old = gl.getRenderTarget(); if (lit !== b) { lit = b; ahead.met(scene) } nook ||= new THREE.WebGLRenderTarget(8, 8)
    let behind = 0; try { for (const part of DEEP) if (b[part]) { b[part].warm(true); try { if (ahead.some(() => post.render(scene, director.cam, { ground: stage.ground, warp: fx.warp, real: 0, target: nook }), 1)) return true; behind += ahead.behind } finally { b[part].warm(false) } } b.kindled = !behind } catch (e) { b.kindled = true; console.warn('a finisher will stop for a moment:', e) } finally { gl.setRenderTarget(old) }
    return false
  }
  let time = 0, last = 1 / 60, feel = null, spares = false; const skills = new Skills({ scene, fx, cast, quality })
  // The picture that stands there now lies over the next ones and melts away: nobody jumps from one frame to the next when another fighter comes. A second change in the middle of it takes along what is left of the first
  let veil = null, fade = null
  function melt(seconds = .3) {
    const c = gl.domElement; if (!c.parentNode || !c.animate || !(c.width > 0)) return; world.render()
    if (!veil) { veil = document.createElement('canvas'); veil.setAttribute('aria-hidden', 'true'); veil.style.cssText = 'position:absolute;pointer-events:none' }
    const g = veil.getContext('2d'), left = fade && veil.width === c.width && veil.height === c.height ? +getComputedStyle(veil).opacity : 0; if (veil.width !== c.width || veil.height !== c.height) { veil.width = c.width; veil.height = c.height }
    g.globalAlpha = 1 - left; g.drawImage(c, 0, 0); g.globalAlpha = 1; const s = veil.style; s.left = c.offsetLeft + 'px'; s.top = c.offsetTop + 'px'; s.width = c.clientWidth + 'px'; s.height = c.clientHeight + 'px'; if (!fade) c.after(veil); fade?.cancel()
    const mine = fade = veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: seconds * 1000, easing: 'cubic-bezier(.35,0,.25,1)', fill: 'forwards' }); mine.onfinish = () => { if (fade === mine) { fade = null; veil.remove(); veil.width = veil.height = 1 } }
  }

  // ---- another arena while the game goes on. arrive() builds it beside the one that stands there, enter() melts it in, and the old one gives its memory back.
  // Both are never in the picture together: with twice the lamps every shader would have to be another one
  function within(next, look) {
    const env = scene.environment, target = gl.getRenderTarget(); scene.remove(stage.group); scene.add(next.group); scene.environment = next.env || null
    try { return fx.within(next.paved, () => look({ ground: next.ground, warp: fx.warp, real: 0, target: nook ||= new THREE.WebGLRenderTarget(8, 8) })) } finally { scene.remove(next.group); scene.add(stage.group); scene.environment = env; gl.setRenderTarget(target); Lamps.of(gl, quality).age = 999 }          // whoever has looked for lamps in there looks once more
  }
  // wanted(): whether anybody still waits for it. said(share): how far it is. It gives nothing when it was called off, and throws when it did not come, or when the browser took the card away meanwhile (again: it is worth another try)
  const drop = (gone) => { gone.dispose(); forget(gl) }
  async function arrive(id, wanted = () => true, said = () => {}) {
    const born = returns, { ahead } = world, whole = () => returns === born && !gl.getContext().isContextLost(); let made = null, back = null
    if (quality === 'low') { loader.thin(0); guests.drop() }          // on a phone nobody waits unseen while two arenas are there
    try {
      made = await createStage({ renderer: gl, quality, reflection: post.reflection, id }); said(.5)
      // its pictures go to the card one by one, unpacked before, so that the one that is shown goes on
      const pictures = new Set(), look = (v) => { if (v?.isTexture && !v.isRenderTargetTexture && v.image && v.source.dataReady) pictures.add(v) }; made.group.traverse((o) => { for (const m of [o.material, o.customDepthMaterial].flat()) if (m) { Object.values(m).forEach(look); for (const u of Object.values(m.uniforms || {})) [u?.value].flat().forEach(look) } }); let n = 0
      for (const t of pictures) { await breath(); if (!wanted() || !whole()) break; await t.image.decode?.().catch(() => {}); await through(sent(gl, t)); said(.5 + .2 * ++n / pictures.size) }
      if (wanted() && whole()) {
        const before = new Set(gl.info.programs); back = ahead.everywhere(made.group); await ahead.dry(() => within(made, (o) => post.render(scene, director.cam, o))); await ahead.ready((k) => said(.7 + .15 * k), gl.info.programs.filter((p) => !before.has(p)))
        // and each of them draws once, one in a picture: the card makes its own code for it then (ahead.js)
        ahead.met(scene); const all = Math.max(1, gl.info.programs.filter((p) => !before.has(p)).length); for (let n = 0; wanted() && whole() && within(made, (o) => ahead.some(() => post.render(scene, director.cam, o), 1)) && n < 200; n++) { said(.85 + .15 * Math.min(1, n / all)); await next() }
      }
      if (!whole()) throw new Error('the card was away'); if (wanted()) return made
    } catch (e) { if (made) drop(made); if (!whole()) e.again = true; throw e } finally { back?.() }
    drop(made); return null
  }
  // nobody fights now and no scene plays (src/game/arenas.js)
  function enter(next, id) {
    const old = stage; melt(.9); scene.remove(old.group); scene.add(next.group); world.stage = stage = next; scene.environment = next.env || null; mountChoice(id); standOn(next.place)
    post.lens.focus = plain.focus; post.lens.open = plain.open; post.u.uGlow.value = plain.glow; fx.pave(next.paved); fx.clear(true); Lamps.of(gl, quality).age = 999; post.motion?.cut(); next.reset?.(); drop(old)
  }
  // the picture as it is now, small and unseen
  const sketch = () => { const old = gl.getRenderTarget(); try { post.render(scene, director.cam, { ground: stage.ground, warp: fx.warp, real: 0, target: nook ||= new THREE.WebGLRenderTarget(8, 8) }) } finally { gl.setRenderTarget(old) } }
  const shine = () => ({ field: stage.field, flashes: fx.flashes, steel: stage.steel })          // what the place and the blows shine on a body

  // both stand where the rules have them, but never inside each other
  function stand(m, spots, df, scene) {
    const [p, q] = m.f, on = (f) => f.state === 'attack'
    if (scene) { apart.clear(); cast.forEach((h, i) => h.body.put(mocap || !h.mocap ? h.place : spots[i].x)); return }
    cast.forEach((h, i) => { const f = m.f[i], o = m.f[1 - i]; h.balls.past = h.through?.(f, o) ? blows(h, f, 0) : null })
    const lying = m.f.map((f) => LIES.test(f.state)), [a, b] = lying          // even a super can freeze a get-up
    // A strike has finished aiming. Only separate a real overlap, once, while the defender recoils.
    if (m.stop > 0) {
      const x = apart.freeze(spots.map((s) => s.x), cast.map((h) => h.face), cast.map((h) => h.balls), m.f.map(on), lying, EDGE + .1)
      cast.forEach((h, i) => { spots[i].x = x[i]; h.body.put(x[i]) })
      return
    }
    apart.land = m.f.map((f) => (f.y > 0 && f.vy < 0 ? Math.max(1, f.y / -f.vy * 60) : Infinity))
    if (FREE.test(p.state) || FREE.test(q.state) || (a && b) || away(p) || away(q)) apart.fade(df); else apart.solve([spots[0].x, spots[1].x], cast.map((h) => h.face), cast.map((h) => h.balls), a ? [0, 1] : b ? [1, 0] : on(p) === on(q) ? [.5, .5] : on(p) ? [.35, .65] : [.65, .35], df, EDGE + .1)
    if (df > 0) aim.update(m, apart, df); cast.forEach((h, i) => { spots[i].x += apart.off[i] + apart.reach[i] })
    cast.forEach((h, i) => h.body.put(spots[i].x))
  }

  // How many of the others in the hall get a body. A phone has the memory for one more
  const guests = createGuests({ gl, scene, load, dress, light: shine, most: quality === 'low' ? 1 : 4 }), eyes_ = createEye(director.cam); let strolls = false
  const home = () => { if (!strolls) return; strolls = false; cast.forEach((h) => { settle(h); if (h.id === 'ranger') h.roams = null }); dressPair(); director.base = null }
  const world = {
    guests, others: null,
    get hasMage() { return cast.some(h => h.id === 'ranger') },
    get recorded() { return cast.some(h => h.mocap) },
    // can the last blow of a round be shown again? Then every body keeps its pictures (src/cinema/again.js)
    get taped() { return cast.every((h) => h.mocap || h.tape) },
    aim, skills, roster, harden, kindle, preparePair: loader.preparePair, cancelPair: loader.cancel, soon: loader.soon, thin: loader.thin, hold: loader.hold, waiting: loader.waiting, melt, arrive, enter, sketch,
    gl, scene, stage, fx, post, director, cast, apart, mocap, light: quality === 'low', ahead: new Ahead(gl),
    // k: share of the canvas that is really drawn. The canvas itself is only touched when it changes, because that is what stops the picture
    size(w, h, ratio = 1, k = 1) { const c = gl.domElement, W = Math.floor(w * ratio), H = Math.floor(h * ratio); if (gl.getPixelRatio() !== ratio) gl.setPixelRatio(ratio); if (c.width !== W || c.height !== H) gl.setSize(w, h, false); gl.drawn = Math.max(2, Math.round(H * k)); post.size(Math.max(2, Math.round(W * k)), gl.drawn, W, H);          // drawn: dots of height the sparks and lines measure their thickness by
      director.cam.aspect = w / h; director.brow = w > h ? Math.min(.11, Math.max(.06, 43 / h)) : .06 },
    where(side, bone) { return cast[side].body.where(bone) },
    reset(m) { home(); cast.forEach((h, i) => { h.anim.cut(); h.body.reset(); h.seen = false; h.face = m.f[i].face; h.clock = i * 31; h.cycle = 0; h.stateKey = '' }); moods.clear(); skills.clear(); apart.clear(); aim?.clear(); fx.clear(); stage.reset(); director.reset(m.f[0], m.f[1]); feel?.clear(); post.motion?.cut() },
    listen(events) {
      // Anchor sparks to the approaching limb before effects and camera hear the event.
      for (const name of ['hit', 'block', 'parry']) events.on(name, (e) => {
        if (!solid || e.move === 'shot' || e.scene || e.placed || e.by === undefined) return
        const h = cast[e.by], o = cast[e.side], p = aim.at[e.by] || (h.anim.clips[h.clip]?.shock && reached(o.balls.put(o.x, o.face), h.face))
        if (p) { e.x = p[0]; e.y = p[1]; e.z = p[2] + .05 }
      })
      // the camera goes to somebody who has no entrance scene (src/game/flow.js): they do a short move of their own. It begins with a cut, so nothing melts into it
      events.on('entrance', (e) => { const h = cast[e.side]; h.enter = 0; h.anim.cut(); if (!h.mocap) h.body.reset() })
      feel = world.feel = new Feel(world); feel.listen(events); moods.listen(events); skills.listen(events)
    },
    // m: the match, a: how far between two steps (0..1), df: steps since the last picture, dt: slowed seconds, real: true seconds
    // over: what a scene puts in place of the fight, [{ name, t, key, x, y, ... }, ...]. over.fix(cast, spots) may move the solved bodies so that they touch, over.by is the side that strikes in it (a replay names none: in slow motion the smear of a kick would hang there like paint)
    update(m, a, df, dt, real, over = []) {
      time += real; last = real; const still = m.stop > 0 ? 1 : a, eyes = cast.map(eye)
      const spots = cast.map((h, i) => {
        // the last blow once more: kept poses instead of clips. What the body did before waits and goes on
        const o = over[i]; if (o) h.walkX = null
        if (o?.tape) { h.won = 0; h.before ??= h.face; h.face = o.face; h.place = o.x; if (h.tape) h.tape.show(o.tape, o.face); else h.anim.show(o.tape); return { x: o.x, y: 0, vx: 0, vy: 0, face: o.face } } if (h.before) { h.face = h.before; h.before = null }
        const f = m.f[i], way = over[i]?.face ?? f.face, mode = over[i]?.key || 'fight', was = h.seen && mode !== h.mode && mocap ? h.body.group.position.x + h.face * h.anim.hip[0] : null; if (way !== h.face) { if (h.face) h.anim.flip(); h.face = way } h.mode = mode
        const x = lerp(f.prevX, f.x, still), y = lerp(f.prevY, f.y, still)
        h.won = cheers(m, i, world.again, !world.hasMage) && (h.won || f.state === 'idle') ? (f.state === 'walk' ? 999 : h.won || 0) + df * (m.match ? .8 : 1) : 0; h.champion = !!m.match; if (h.enter !== undefined) h.enter = m.phase === 'off' ? h.enter + df : undefined
        const p = { x, y, ...(over[i] || skills.pose(i, f, () => h.choose(h, f, still, df, m.f[1 - i], m.stop > 0 ? real : 0))) }; if (solid && !over[i]) p.y = apart.high(i, p.y); const look = !over[i] && !BUSY.test(f.state) ? pitch(eyes[i], eyes[1 - i]) : 0
        if (was !== null) h.anim.hip[0] = (was - p.x) * way               // a scene counts from another place: the body stays where it is
        h.clip = p.name; h.place = p.x; h.anim.play({ look, ...p, df: p.reactionStep ?? df, dt, x: p.x * h.face }); h.seen = true
        h.body.shape?.(f, h.face, still, dt, df, m.stop > 0 ? real : 0, !!over[i])
        return { x: p.x, y: p.y, vx: f.vx, vy: f.vy, face: f.face }
      })
      over.fix?.(cast, spots)
      if (solid) stand(m, spots, df, !!(over[0] && over[1]))
      else cast.forEach((h, i) => {
        // A recorded body needs a separate root, a procedural rig already
        // has world travel in its pose. Contact solvers require like rigs.
        if (h.mocap) h.body.put(spots[i].x)
        else if (!cast[1 - i].mocap && m.f[i].state === 'attack' && !over[i]) touch(h, cast[1 - i], h.anim.clips[h.clip]?.strikes || [])
      })
      moods.update(m, over, real)
      cast.forEach((h, i) => {
        h.x = spots[i].x; if (!h.body.shape) return h.body.setPose(h.anim.rig, h.face, dt)
        const f = m.f[i], o = cast[1 - i]; if (solid && !over[i]) h.body.land(f, df); h.body.setPose(dt, real)
      })
      const targets = cast.map(eye)
      cast.forEach((h, i) => { h.body.watch?.(targets[1 - i]); h.body.update(dt, real); h.body.charge?.(m.f[i].meter / BARS, real); fx.follow?.(i, h.bone, dt, over[i] ? over.by === i : m.f[i].state === 'attack'); if (!over[i]) gather(i, h, m.f[i], still); else if (h.primed && over[i].name === 'flash') fx.arc?.(i, h.bone, h.primed, h.face, true) })
      fx.bolts?.(m.shots, still); skills.update(m, still, dt, real, over)
      if (!over[0]) world.again?.record(df, m.stop > 0 ? real : 0)
      const view = director.update(real, ...skills.eyes(m, still, spots)); post.behind.x = Math.hypot(director.cam.position.x - (spots[0].x + spots[1].x) / 2, director.cam.position.y - 1, director.cam.position.z); stage.update(dt, real, { camera: director.cam, fighters: spots, flashes: fx.flashes }); fx.update(dt, director.cam, real); for (const h of cast) h.body.light?.(shine()); post.u.uTime.value = time; feel?.update(real, director.cam); return view
    },
    /* The hall while nobody fights: I walk around in it, and so does everybody else. The match m only plays my blows, the one it needs across from me is not there.
       me: my place now (src/game/roam.js) */
    wander(m, me, a, df, dt, real) {
      time += real; last = real; const [h, other] = cast, f = m.f[0]; if (!strolls) { strolls = true; h.roams = null; eyes_.cut(me); director.base = eyes_.look } eyes_.follow(me); other.body.group.visible = false
      walk(h, me, f, { a: m.stop > 0 ? 1 : a, df, dt, real, foe: m.f[1] }); h.body.watch?.(null); h.body.update(dt, real); h.body.charge?.(0, real); fx.follow?.(0, h.bone, dt, f.state === 'attack')
      if (world.others) guests.update(world.others, dt, real)
      director.update(real, m.f[0], m.f[1]); const { position: p } = director.cam; post.behind.x = Math.hypot(p.x - me.x, p.y - me.y - 1, p.z - me.z)
      stage.update(dt, real, { camera: director.cam, fighters: [{ x: me.x, y: me.y < -.02 ? 9 : 0, z: me.z, vx: me.vx / 60, face: 1 }], flashes: fx.flashes, stroll: me }); fx.update(dt, director.cam, real); h.body.light?.(shine()); post.u.uTime.value = time; feel?.update(real, director.cam)
    },
    render(target = null) {
      const draw = (real) => post.render(scene, director.cam, { ground: stage.ground, warp: fx.warp, real, target }), one = wear[0]
      if (one && !inRing(one.b)) wear.shift().go(false); else if (one && !one.b.craft.on && one.b.group.visible) { wear.shift(); try { dressed(one.b, () => world.ahead.only(inStone(one.b), () => draw(0))); one.go(true) } catch (e) { one.stop(e) } }
      draw(last); spares ||= sparing(gl)
    },
    dispose() { over = true; canvas.removeEventListener?.('webglcontextrestored', given); nook?.dispose(); for (const one of wear.splice(0)) one.go(false); veil?.remove(); loader.thin(); guests.drop(); world.releaseCast?.(); skills.dispose(); for (const h of cast) h.body.dispose(); fx.dispose(); stage.dispose(); post.dispose(); gl.dispose() },
  }
  // The hall paints its pictures again by itself (stage/index.js), the bodies are made again from their files. Until then nobody is drawn, for half of a body is a horror. The new ones melt into the picture
  back = () => {
    world.ahead.turns?.forget(); kitOf(gl, quality).then((kit) => { kit.studio = null }).catch(() => {}); guests.drop(); for (const h of cast) { post.motion?.drop(h.body.group); scene.remove(h.body.group) }
    loader.forget((apply) => { melt(.35); if (apply()) cast.forEach((h, i) => Object.assign(h, { seen: false, clock: i * 31, cycle: 0, stateKey: '' })) })
  }
  if (missed) back()
  return world
}
