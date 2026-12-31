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

// asks for the programs of these materials and gives the page back until they are there. A picture that needs a program at once waits for it, .2 to .4 s on Windows
export function* built(renderer, mesh, scene, cam, materials) {
  const own = mesh.material, all = materials.map((m) => { mesh.material = m; renderer.compile(scene, cam); return renderer.properties.get(m).currentProgram }); mesh.material = own
  while (all.some((p) => p?.isReady && !p.isReady())) yield
  for (const p of all) p?.getUniforms?.()
}
