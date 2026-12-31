// Light, both ways: finds the lamps of the stage so that smoke, drops and stones are lit like everything else, and keeps the up to four lights the effects cast themselves.
import * as THREE from 'three'

const v = new THREE.Vector3(), w = new THREE.Vector3(), c = new THREE.Color(), CHEST = new THREE.Vector3(0, 1.1, 0)
// where a stage has fewer than three lamps of its own (baked light): key from the front left, warm from the pour behind, cold from the roof
const SPARE = [[[-.42, .72, .56], [3.0, 2.55, 2.1]], [[.45, .30, -.84], [2.6, 1.25, .50]], [[-.50, .62, -.60], [.55, .85, 1.25]]]

export class Lamps {
  constructor(shared) {
    this.u = shared; this.found = []; this.best = [null, null, null]; this.sky = []; this.age = 1e9; this.rooms = []; this.hall = this.field = null; this.up = new THREE.Vector3(); this.down = new THREE.Vector3(); this.open = this.tries = 0          // hall: the numbers of a stage with molten steel (uPourAt, uDoorAt, uHot, uDoor)
    this.wet = false          // it rains here: the stage has a number for it (rain)
    this.look = (o) => { const u = o.material?.uniforms; this.room(u); if (typeof u?.rain?.value === 'number') this.wet = true; if (!this.field && o.material?.userData?.u?.tField?.value?.image) this.field = o.material.userData.u; if (o.isLight && !o.userData.fx) { if (o.isHemisphereLight || o.isAmbientLight) this.sky.push(o); else if (!o.isRectAreaLight && !o.isLightProbe) this.found.push(o) } }
    // what the effects cast. Each source fades by itself, the four strongest are shown
    this.src = Array.from({ length: 12 }, () => ({ at: [0, 1, 0], colour: [1, 1, 1], power: 0, radius: 4, fade: 10, real: true, key: 0, flick: 0 }))
    this.flashes = []; this.group = new THREE.Group(); this.group.name = 'fx lamps'
    this.points = Array.from({ length: 4 }, () => { const p = new THREE.PointLight(0xffffff, 0, 5, 2); p.userData.fx = true; p.castShadow = false; this.group.add(p); return p })
  }
  // a place that has room for four short lights of its own (uFlashAt, uFlashCol). The stage takes the same list in its own update, but that runs before the effects and so shows the lamps of the picture before. Written here as well, the hall is lit in the same picture as the blow
  // The light of the place itself, measured in the bake (stage/light.js): every fighter carries it in the numbers of its materials (userData.u). up: what comes from above, down: what comes back from the floor, both with a share from the sides, in the middle of the ring at knee height. open: 1 under a blue sky
  measure() {
    this.up.set(0, 0, 0); this.down.set(0, 0, 0); this.open = 0; const f = this.field, d = f?.tField.value?.image?.data, o = f?.uFieldAt?.value?.[0], s = f?.uFieldStep?.value?.[0], n = f?.uFieldN?.value?.[0]; if (!d || !o || !s || !n) return
    const place = (p, a, b, m) => Math.max(0, Math.min(m - 1, Math.round((p - a) / b))), many = n.x * n.y * n.z, at = place(0, o.x, s.x, n.x) + place(.4, o.y, s.y, n.y) * n.x + place(0, o.z, s.z, n.z) * n.x * n.y, warm = f.uWarm?.value; if (d.length < many * 48) return
    for (let k = 0; k < 6; k++) for (let j = 0; j < 3; j++) {
      const q = THREE.DataUtils.fromHalfFloat(d[(k * many + at) * 4 + j]) * (warm?.x ?? 1) + THREE.DataUtils.fromHalfFloat(d[((k + 6) * many + at) * 4 + j]) * (warm?.y ?? 1); if (!Number.isFinite(q)) continue
      if (k === 2) this.up.setComponent(j, this.up.getComponent(j) + q * .6); else if (k === 3) this.down.setComponent(j, this.down.getComponent(j) + q * .7); else { this.up.setComponent(j, this.up.getComponent(j) + q * .1); this.down.setComponent(j, this.down.getComponent(j) + q * .075) }
    }
    this.open = THREE.MathUtils.smoothstep(this.up.z, .3, .6) * THREE.MathUtils.smoothstep(this.up.z / Math.max(this.up.x, 1e-3), 1.4, 2.2)
  }
  room(u) { if (u?.uPourAt?.value?.isVector3 && u.uDoorAt?.value?.isVector3 && u.uHot && u.uDoor) this.hall = u; const a = u?.uFlashAt, c = u?.uFlashCol; if (a && c && a !== this.u.uFlashAt && a.value?.length === 4 && a.value[0]?.isVector4 && c.value?.length === 4 && c.value[0]?.isVector3 && !this.rooms.some((q) => q.c === c.value)) this.rooms.push({ a: a.value, c: c.value }) }
  read(scene) {
    this.found.length = 0; this.sky.length = 0; this.rooms.length = 0; this.hall = this.field = null; this.wet = false; scene?.traverseVisible(this.look); this.age = 0
    for (let i = 0; i < 3; i++) { let k = -1, m = .05; for (let j = 0; j < this.found.length; j++) { const p = this.power(this.found[j]); if (p > m) { m = p; k = j } } this.best[i] = k < 0 ? null : this.found.splice(k, 1)[0] }
  }
  // how bright a lamp is at chest height in the middle of the floor. Leaves the way to it in v
  power(l) {
    l.getWorldPosition(v); if (l.isDirectionalLight) { l.target.getWorldPosition(w); v.sub(w).normalize(); return l.visible ? l.intensity : 0 }
    v.sub(CHEST); const d = v.length(); v.divideScalar(d || 1); let p = l.visible ? l.intensity / Math.max(d ** (l.decay ?? 2), .01) : 0
    if (l.distance > 0) p *= Math.max(0, 1 - (d / l.distance) ** 4) ** 2
    if (l.isSpotLight) { l.target.getWorldPosition(w); l.getWorldPosition(c0); w.sub(c0).normalize(); const a = -w.dot(v), out = Math.cos(l.angle), inn = Math.cos(l.angle * (1 - l.penumbra)); p *= THREE.MathUtils.smoothstep(a, out, Math.max(inn, out + 1e-3)) }
    return p
  }
  // source `key` shines from now on. power is in candela, like a three.js point light. fade: how fast it dies, per second. flick: how much it flickers, 0 to 1
  cast(x, y, z, r, g, b, power, radius, fade, { real = true, key = 0, flick = 0 } = {}) {
    if (!Number.isFinite(x + y + z + power)) return          // a lamp without a place would turn everything it is asked about white
    let s = null; if (key) for (const q of this.src) if (q.key === key) s = q
    if (!s) { s = this.src[0]; for (const q of this.src) if (q.power < s.power) s = q }
    s.at[0] = x; s.at[1] = y; s.at[2] = z; s.colour[0] = r; s.colour[1] = g; s.colour[2] = b; s.power = power; s.radius = radius; s.fade = fade; s.real = real; s.key = key; s.flick = flick
  }
  update(scene, dt, real) {
    this.age += real; if (this.age > 2 || !this.field && this.tries++ < 40) this.read(scene); this.measure()          // the first pictures of a fight come before its bodies know the light of the place. Measured again each time: another arena and the dark of a super change it
    const u = this.u
    for (let i = 0; i < 3; i++) {
      const l = this.best[i], d = u.uLampDir.value[i], k = u.uLampCol.value[i]
      if (l) { const p = Math.min(this.power(l), 6); d.copy(v); c.copy(l.color); k.set(c.r, c.g, c.b).multiplyScalar(p) } else { d.fromArray(SPARE[i][0]).normalize(); k.fromArray(SPARE[i][1]) }
    }
    this.time = (this.time ?? 0) + real; const s = u.uSky.value.set(.10, .12, .16), g = u.uGround.value.set(.08, .06, .045), most = Math.max(this.up.x, this.up.y, this.up.z), k = .55 / Math.max(1, most / .9); s.x = Math.max(s.x, this.up.x * k); s.y = Math.max(s.y, this.up.y * k); s.z = Math.max(s.z, this.up.z * k); g.x = Math.max(g.x, Math.min(this.down.x, .4)); g.y = Math.max(g.y, Math.min(this.down.y, .4)); g.z = Math.max(g.z, Math.min(this.down.z, .4)); u.uOpen.value = this.open
    for (const l of this.sky) { c.copy(l.color); s.x += c.r * l.intensity; s.y += c.g * l.intensity; s.z += c.b * l.intensity; if (l.groundColor) c.copy(l.groundColor); g.x += c.r * l.intensity; g.y += c.g * l.intensity; g.z += c.b * l.intensity }
    this.flashes.length = 0
    for (const q of this.src) { if (q.power > 0) { q.power *= Math.exp(-q.fade * (q.real ? real : dt)); if (q.power < .02) { q.power = 0; q.key = 0 } } q.taken = false }
    for (let i = 0; i < 4; i++) {
      let b = null; for (const q of this.src) if (!q.taken && q.power > 0 && (!b || q.power > b.power)) b = q
      const p = this.points[i], at = u.uFlashAt.value[i], k = u.uFlashCol.value[i]
      if (b) { b.taken = true; this.flashes.push(b); p.position.fromArray(b.at); p.color.setRGB(b.colour[0], b.colour[1], b.colour[2]); const f = b.power * (1 + b.flick * (Math.sin(this.time * 83 + b.at[0] * 31) * .55 + Math.sin(this.time * 131 + b.at[1] * 17) * .45)); p.intensity = f; p.distance = b.radius; at.set(b.at[0], b.at[1], b.at[2], b.radius); k.fromArray(b.colour).multiplyScalar(f) } else { p.intensity = 0; k.set(0, 0, 0); at.w = 0 }
      for (const q of this.rooms) { q.a[i].copy(at); q.c[i].copy(k) }
    }
  }
  clear() { for (const q of this.src) { q.power = 0; q.key = 0 } this.age = 1e9; this.tries = 0 }
  dispose() { for (const p of this.points) p.dispose(); this.group.removeFromParent() }
}
const c0 = new THREE.Vector3()
