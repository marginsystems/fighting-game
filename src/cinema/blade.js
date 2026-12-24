// her throwing blade: a dark forged body, two bright ground edges, a grip wound with cord, a ring at the end
import * as THREE from 'three'

const smooth = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u) }, SHOULDER = .56
let LOOK = null

// three pictures for all blades: colour, how rough, and the fine lines of the grinding stone. Along: from the grip to the tip. Up: from the ridge to the edge
function look() {
  if (LOOK) return LOOK; let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, W = 1024, H = 128, hue = new Uint8Array(W * H * 4), rough = new Uint8Array(W * H * 4), lean = new Uint8Array(W * H * 4), high = new Float32Array(W * H)
  const stone = Float32Array.from({ length: W + H }, rnd), satin = Float32Array.from({ length: H }, rnd), grid = Float32Array.from({ length: 65 * 9 }, rnd)
  const cloud = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j), g = (a, b) => grid[(b % 9) * 65 + a % 65]; return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v }
  const nicks = Array.from({ length: 26 }, () => [rnd() * W, rnd() * H, 20 + rnd() * 90, (rnd() - .5) * .5, .4 + rnd() * .6])
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const v = y / (H - 1), ground = smooth(SHOULDER - .015, SHOULDER + .015, v), line = stone[Math.floor(x + y * .22)], fog = cloud(x / 16, y / 32) * .6 + cloud(x / 5, y / 14) * .4, dirt = Math.exp(-(((v - SHOULDER) / .035) ** 2)) + .6 * smooth(.10, 0, x / W), edge = smooth(.93, 1, v); let cut = 0
    for (const [a, b, long, tilt, deep] of nicks) { const d = x - a; if (d > 0 && d < long && Math.abs(y - b - d * tilt) < .9) cut = Math.max(cut, deep) }
    const i = (y * W + x) * 4, body = 62 + 40 * fog + 10 * satin[y], bright = 176 + 26 * line + 30 * edge, c = (body * (1 - ground) + bright * ground) * (1 - .55 * dirt) + 60 * cut * (1 - ground)
    hue[i] = Math.min(255, c * 1.0); hue[i + 1] = Math.min(255, c * .985); hue[i + 2] = Math.min(255, c * (.955 + .03 * ground)); hue[i + 3] = 255
    rough[i] = 255; rough[i + 1] = 255 * Math.min(1, (.40 + .24 * fog + .06 * satin[y]) * (1 - ground) + (.19 + .13 * line) * ground + .3 * dirt - .08 * edge); rough[i + 2] = 255 * (1 - .5 * dirt); rough[i + 3] = 255
    high[y * W + x] = line * .55 * ground + satin[y] * .25 * (1 - ground) + fog * .8 * (1 - ground) - cut * .9
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, a = high[y * W + (x + 1) % W] - high[y * W + (x + W - 1) % W], b = high[Math.min(H - 1, y + 1) * W + x] - high[Math.max(0, y - 1) * W + x], l = Math.hypot(a * .3, b * .3, 1); lean[i] = 127.5 - a * .3 / l * 127.5; lean[i + 1] = 127.5 - b * .3 / l * 127.5; lean[i + 2] = 127.5 + 127.5 / l; lean[i + 3] = 255 }
  const made = (d, space) => { const t = new THREE.DataTexture(d, W, H); if (space) t.colorSpace = space; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t }, r = made(rough)
  return LOOK = { map: made(hue, THREE.SRGBColorSpace), roughnessMap: r, metalnessMap: r, normalMap: made(lean) }
}

// the leaf: ridge, shoulder and edge, on both faces and both sides
function leaf(long, wide) {
  const N = 20, w = wide / 2, t = .0034, P = [], U = [], R = [], half = (u) => w * (u < .1 ? .62 + .38 * Math.sin(u * 5 * Math.PI) : u < .5 ? 1 - .15 * (u - .1) : .94 * (1 - ((u - .5) / .5) ** 1.9)), thick = (u) => t * (1 - .8 * smooth(.72, 1, u))
  const at = (u, k, e, f) => [[long * u, 0, thick(u) * f], [long * u, half(u) * SHOULDER * e, thick(u) * .74 * f], [long * u, half(u) * e, 0]][k]
  for (let i = 0; i < N; i++) for (const e of [1, -1]) for (const f of [1, -1]) for (const k of [0, 1]) {
    const u0 = i / N, u1 = (i + 1) / N, v = [0, SHOULDER, 1], c = [[u0, k], [u1, k], [u1, k + 1], [u0, k + 1]]
    for (const j of e * f > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { const [u, m] = c[j], a = at(u, k, e, f), b = at(u, k + 1, e, f), y = Math.abs(a[2] - b[2]) || 1e-6, z = Math.abs(b[1] - a[1]) + 1e-5, l = Math.hypot(y, z); P.push(...at(u, m, e, f)); U.push(u, v[m]); R.push(0, e * y / l, f * z / l) }
  }
  const g = new THREE.BufferGeometry(); for (const [n, a, s] of [['position', P, 3], ['uv', U, 2], ['normal', R, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); return g
}

// cord wound tightly round the grip
function cord(long, r, pitch = .0052, thick = .0013) {
  const g = new THREE.CylinderGeometry(1, 1, long, 14, Math.round(long / pitch) * 6, true).rotateZ(Math.PI / 2), p = g.attributes.position
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), a = Math.atan2(p.getZ(i), p.getY(i)), s = 2 * ((x + long) / pitch + a / (2 * Math.PI) - Math.floor((x + long) / pitch + a / (2 * Math.PI))) - 1, q = r + thick * Math.sqrt(1 - s * s * .97); p.setXYZ(i, x, q * Math.cos(a), q * Math.sin(a)) } g.computeVertexNormals(); return g
}

// it lies along +x of the hand, out of the thumb side of the fist
export function blade(long = .235, wide = .034) {
  const o = new THREE.Group(), edge = new THREE.MeshStandardMaterial({ metalness: 1, roughness: 1, ...look() }), iron = new THREE.MeshStandardMaterial({ color: 0x3c3d3f, metalness: 1, roughness: .46 }), wound = new THREE.MeshStandardMaterial({ color: 0x1d1a18, metalness: 0, roughness: .82 })
  const round = (r0, r1, h, x) => new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, 18).rotateZ(Math.PI / 2).translate(x, 0, 0), iron)
  for (const x of [new THREE.Mesh(leaf(long, wide), edge), round(.0118, .0104, .011, -.0035), new THREE.Mesh(cord(.094, .0092).translate(-.056, 0, 0), wound), round(.0098, .0112, .007, -.1055), new THREE.Mesh(new THREE.TorusGeometry(.0135, .0032, 10, 28).translate(-.1235, 0, 0), iron)]) { x.castShadow = true; o.add(x) } o.visible = false; return o
}
