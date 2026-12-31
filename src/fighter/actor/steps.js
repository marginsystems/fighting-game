// Work on the graphics card that a running game can go on beside: every step leaves the renderer as it found it
import * as THREE from 'three'

// what a step changes is put back before anybody else draws
export function aside(renderer, step) {
  const r = renderer, target = r.getRenderTarget(), auto = r.autoClear, shadows = r.shadowMap.autoUpdate, colour = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha(); r.shadowMap.autoUpdate = false
  try { return step() } finally { r.setRenderTarget(target); r.autoClear = auto; r.shadowMap.autoUpdate = shadows; r.setClearColor(colour, alpha) }
}

// gives the page back for a moment. A message comes back as soon as the page has drawn and heard its keys, a timer only 4 ms later, and a fighter takes two hundred such breaths
const line = [], bell = globalThis.document && globalThis.MessageChannel ? new MessageChannel() : null; if (bell) bell.port1.onmessage = () => line.shift()?.()
export const breath = () => new Promise((go) => { if (bell) { line.push(go); bell.port2.postMessage(0) } else setTimeout(go) })

// runs the steps of a generator with the page going on in between. What a step gives back as a promise is waited for, and handed to the next one. If it fails, the generator hears of it where it waits
export async function through(steps) {
  let s = steps.next(), from = performance.now()
  while (!s.done) {
    let got; if (!s.value?.then && performance.now() - from < 6) { s = steps.next(); continue }          // small steps go together
    try { got = await (s.value?.then ? s.value : breath()) } catch (error) { from = performance.now(); s = steps.throw(error); continue }
    from = performance.now(); s = steps.next(got)
  }
  return s.value
}

// the bytes of a picture on the card, without standing still until the card has caught up, which took up to .8 s
export function* bytes(renderer, target, size, which = 0) {
  const gl = renderer.getContext(), data = new Uint8Array(size * size * 4), read = renderer.readRenderTargetPixelsAsync(target, 0, 0, size, size, data, undefined, which)
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)          // three leaves it bound while it waits, and nobody else could read a picture
  yield read; return data
}

// Whoever asks the card something, such as whether a program is there, stands behind every picture that is on its way to it: a tenth of a second on a slow machine, for each question that is not asked in the same moment as another.
// So while pictures are shown nobody asks again and again: once after a pause, and everything at the same time. Behind the loading picture there is nothing to hold up
// And what the card is given in one piece, the next picture waits for: so somebody who is made ahead comes in small pieces, one after each picture. Whoever is chosen is waited for, and comes as fast as it goes
let shown = false, wanted = 0
export const showing = (on = true) => { shown = on }
export const hurry = (on) => { wanted = Math.max(0, wanted + (on ? 1 : -1)) }
const calm = () => shown && !wanted
export const pause = (short = 16, long = 120) => (calm() ? long : short)
// after the next picture. A page that nobody looks at draws none, there the clock counts
export const next = () => (calm() && globalThis.requestAnimationFrame ? new Promise((go) => { let on = true; const done = () => { if (on) { on = false; clearTimeout(late); go() } }, late = setTimeout(done, 250); requestAnimationFrame(done) }) : undefined)

// a picture goes to the card. A large one is 16 MB, and the page stood still until the card had taken it, behind everything that waited there already: in strips there is always room for one.
// three.js can send a part as well, but it asks the card for five settings before each, and every question waits like that too
const PIECE = 1 << 20; let gone = 0          // dots that go after each picture, 4 MB. Several small ones share a piece
export function* sent(renderer, t) {
  const { image, source } = t, plain = t.isTexture && !(t.isDataTexture || t.isCompressedTexture || t.isCubeTexture || t.isRenderTargetTexture || t.isVideoTexture) && !t.flipY && t.format === THREE.RGBAFormat && t.type === THREE.UnsignedByteType && ['', 'srgb', 'srgb-linear'].includes(t.colorSpace) && image?.width * image?.height > PIECE && source.dataReady && !renderer.properties.get(t).__webglTexture
  if (!plain || !calm()) { renderer.initTexture(t); gone += (image?.width || 0) * (image?.height || 0); if (gone >= PIECE || !calm()) { gone = 0; yield next() } return }
  source.dataReady = false; try { renderer.initTexture(t) } finally { source.dataReady = true }          // only its place
  const gl = renderer.getContext(), { state } = renderer, T = gl.TEXTURE_2D, { width, height } = image, strip = Math.max(1, Math.floor(PIECE / width))
  for (let y = 0; y < height; y += strip) {
    yield next(); const mine = renderer.properties.get(t).__webglTexture; if (!mine) return          // thrown away meanwhile
    state.bindTexture(T, mine); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, t.premultiplyAlpha); gl.pixelStorei(gl.UNPACK_ALIGNMENT, t.unpackAlignment); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, width); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y); try { gl.texSubImage2D(T, 0, 0, y, width, Math.min(strip, height - y), gl.RGBA, gl.UNSIGNED_BYTE, image) } finally { gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0) }
    if (y + strip >= height && t.generateMipmaps) gl.generateMipmap(T); state.unbindTexture()
  }
  yield next()
}

// draws into all of a target, a few rows after each picture. The smaller sizes of its pictures are made once, at the end
export function* rows(renderer, target, draw, parts = 3) {
  const all = calm() ? parts : 1, { height, width, scissor, scissorTest, textures } = target, was = scissor.clone(), small = textures.map((t) => t.generateMipmaps), step = Math.ceil(height / all / 2) * 2
  try {
    for (let y = 0; y < height; y += step) { const last = y + step >= height; textures.forEach((t, i) => { t.generateMipmaps = small[i] && last }); scissor.set(0, y, width, Math.min(step, height - y)); target.scissorTest = true; draw(last); yield next() }
  } finally { scissor.copy(was); target.scissorTest = scissorTest; textures.forEach((t, i) => { t.generateMipmaps = small[i] }) }
}
// the programs' own numbers, all in one go. Only the first question waits. On Windows each of them takes about 12 ms as well, so the page gets a moment in between there
export async function known(programs) { let from = 0; for (const p of programs) { p.getUniforms?.(); p.getAttributes?.(); const now = performance.now(); if (!from) from = now; else if (now - from > 10) { await new Promise((go) => setTimeout(go)); from = 0 } } }

// asks for the programs of these materials and gives the page back until they are there. A picture that needs a program at once waits for it, .2 to .4 s on Windows. sets: [mesh, scene, camera, materials], all of them are built at the same time
export function* built(renderer, ...sets) {
  const all = sets.flatMap(([mesh, scene, cam, materials]) => { const own = mesh.material, of = materials.map((m) => { mesh.material = m; renderer.compile(scene, cam); return renderer.properties.get(m).currentProgram }); mesh.material = own; return of }).filter((p) => p?.isReady), here = (p) => renderer.info?.programs?.includes(p) ?? true          // one that is gone, with its graphics card or by itself, is never ready
  do yield calm() ? new Promise((go) => setTimeout(go, pause())) : undefined; while (all.some((p) => here(p) && !p.isReady()))
  yield known(all.filter(here))
}
