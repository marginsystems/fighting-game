import { clamp, type Vec3 } from '../math.ts'
import type { LOGO } from './logo.ts'
import type { Springs } from './spring.ts'
import { DISPLAY } from './fonts.ts'
import { springs, loop, picture } from './spring.ts'

const QUAD = `#version 300 es
precision highp float; uniform vec2 uRes, uMid, uHalf; uniform float uScale; out vec2 vP;
void main() { vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; vP = c * uHalf; vec2 p = (uMid + vP * uScale) / uRes * 2. - 1.; gl_Position = vec4(p, 0., 1.); }`

const STEEL = `#version 300 es
precision highp float; in vec2 vP; out vec4 o;
uniform sampler2D tText, tDist; uniform vec2 uSize; uniform float uPx, uHeat, uPour, uSweep, uFade, uTime, uSeed, uDark, uCrust, uKeep, uBend; uniform vec4 uCut, uFoot; uniform vec3 uHot;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float far(vec2 p) { vec2 u = p / uSize + .5; return texture(tDist, vec2(u.x, 1. - u.y)).r; }
vec3 glow(float t) { return vec3(smoothstep(.17, .82, t) * 1.05, smoothstep(.34, 1.26, t) * .97, pow(smoothstep(.60, 1.44, t), 1.15) * .92); }
float room(vec2 lean) { float y = lean.y - lean.x * .42; return .20 + .84 * smoothstep(-.16, .46, y) + .16 * smoothstep(-.45, -.95, y); }
void main() {
  vec2 p = vP; float s = 1e4, open = 1.;
  if (uCut.y > .001 || uCut.z > .001 || uCut.w > .001) {
    vec2 t = vec2(cos(uCut.x), sin(uCut.x)), n = vec2(-t.y, t.x); s = dot(p, n); float side = s < 0. ? -1. : 1.;
    p -= t * side * uCut.y + n * side * uCut.z; open = smoothstep(-.6, .6, dot(p, n) * side);
  }
  vec2 u = p / uSize + .5; float in_ = step(0., u.x) * step(u.x, 1.) * step(0., u.y) * step(u.y, 1.);
  float a = texture(tText, vec2(u.x, 1. - u.y)).r * in_, d = far(p), grain = noise(p * vec2(.035, .05) * (190. / uPx) + uSeed), fine = noise(p * vec2(.13, .16) * (190. / uPx) + uSeed * 3.);
  float run = p.x + p.y * .22 + (grain - .5) * uPx * .5 + (fine - .5) * uPx * .12, end = mix(-uSize.x * .56, uSize.x * .62, uPour), shut = smoothstep(end, end - uPx * .10, run), rim = exp(-abs(end - run) / (uPx * .30));
  if (uPour > .999) { shut = 1.; rim = 0.; }
  a *= shut * open; float off = max(-d, 0.), edge = smoothstep(uPx * .52, uPx * .30, off) * in_ * open, hot = clamp(uHeat, 0., 1.2) * shut + rim * .55;
  float shade = uDark * (.62 * exp(-off / (uPx * .06)) + .34 * exp(-off / (uPx * .20))) * edge * max(shut, .0);
  vec3 halo = vec3(1., .52, .20) * uHot * (exp(-off / (uPx * .10)) * .10 + exp(-off / (uPx * .26)) * .05) * pow(hot, 2.2) * edge * mix(1., .5, uCrust);
  if (a <= 0.) { o = vec4(halo, shade) * uFade; return; }
  float soft = min(uHeat, 1.) * smoothstep(1.35, .7, uHeat), k = 190. / uPx, T = uHeat * (1. + .10 * p.y / uPx) + ((grain - .5) * .34 + (fine - .5) * .12) * soft + rim * 1.1;
  if (uCrust > .001) {
    vec2 q = p * k + 26. * vec2(noise(p * .021 * k + 9.) - .5, noise(p * .024 * k - 7.) - .5) + 9. * vec2(noise(p * .09 * k) - .5, noise(p * .10 * k + 3.) - .5);
    float r1 = 1. - abs(2. * noise(q * .026 + uSeed) - 1.), r2 = 1. - abs(2. * noise(q * .061 - uSeed) - 1.), crack = max(pow(r1, 11.), pow(r2, 13.) * .7), plate = .30 + .34 * grain * grain - .10 * fine;
    T = mix(T, uHeat * (plate + 1.05 * crack) * (1. + .10 * sin(uTime * 4.2 + p.x * .008)), uCrust);
  }
  if (uKeep > .001) { float low = clamp((uFoot.z - p.y) / (uFoot.z - uFoot.w) + (grain - .5) * .22, 0., 1.); T = max(T, uKeep * 1.18 * pow(low, 1.5) * smoothstep(uFoot.y * 1.18, uFoot.y * 1.04, abs(p.x - uFoot.x))); }
  T *= step(.004, uHeat + rim + uKeep);
  float e = max(uPx * .020, 2.2), wide = uPx * .026, bev = 1. - smoothstep(wide - 1.2, wide + 1.2, d); vec2 g = vec2(far(p + vec2(e, 0.)) - far(p - vec2(e, 0.)), far(p + vec2(0., e)) - far(p - vec2(0., e))) / (2. * e);
  float v = p.y / uPx, brush = noise(vec2(p.x * .010 * k, p.y * .34 * k) + uSeed) * .5 + noise(vec2(p.x * .035 * k, p.y * .9 * k) - uSeed) * .5;
  vec2 lean = vec2(p.x / uSize.x * .20, .26 + uBend * v + (brush - .5) * .045) - g * bev * .95; float edgeLight = exp(-pow((d - wide) / max(1.1, uPx * .004), 2.)) * max(0., g.x * .55 - g.y);
  if (uFoot.y > .0) { float x = p.x - uFoot.x, blade = smoothstep(.30, .24, (p.y - uFoot.z) / uPx) * smoothstep(uFoot.y * 1.06, uFoot.y * 1.01, abs(x)); lean = mix(lean, vec2(clamp(x / 1.2, -1., 1.) * .42, .22 + (brush - .5) * .06), blade * (1. - bev)); edgeLight += exp(-x * x / 2.2) * blade * .55; }
  vec3 c = vec3(1., .997, .990) * (room(lean) * (.97 + .05 * fine) + edgeLight * .30) * mix(1., .30, uCrust);
  float shine = exp(-pow((p.x + p.y * .5 - uSweep) / (uPx * .26), 2.)); c += vec3(1., .97, .90) * shine * (.30 + .55 * bev);
  c = c * (1. - smoothstep(.14, .52, T)) + glow(T) * mix(vec3(1.), uHot, .6);
  float line = exp(-abs(s) / (uPx * .020)) * uCut.w * a;
  o = vec4(c * a + halo * (1. - a) + vec3(1., .82, .52) * line, max(a, shade * (1. - a))) * uFade;
}`

const SPARK = `#version 300 es
precision highp float; uniform vec2 uRes, uMid, uBox; uniform float uT, uPx, uPower, uSeed, uDir; out vec2 vQ; out float vK;
float h(float n) { return fract(sin((float(gl_InstanceID) + uSeed) * 12.9898 + n * 78.233) * 43758.5453); }
void main() {
  float a = h(1.), life = mix(.30, 1.25, h(3.) * h(8.)), t = uT - h(2.) * .06, k = t / life; vQ = vec2(0.); vK = k;
  if (t < 0. || k > 1.) { gl_Position = vec4(2., 2., 0., 1.); return; }
  vec2 from = vec2((a * 2. - 1.) * uBox.x, (h(4.) * 2. - 1.) * uBox.y * .7), way = normalize(vec2((a * 2. - 1.) * 1.2 + (h(5.) - .5) * 1.8 + uDir * 1.2, (h(6.) - .34) * 1.7));
  float v0 = uPx * mix(1.4, 9.5, pow(h(7.), 2.4)) * uPower, g = uPx * 6.5, q = exp(-3.0 * t); vec2 at = from + way * v0 * (1. - q) / 3.0 - vec2(0., g * t * t * .5), vel = way * v0 * q - vec2(0., g * t);
  float sp = length(vel), w = max(uPx * .0085 * mix(.7, 1.7, h(9.)), .8); vec2 d = vel / max(sp, 1e-3), n = vec2(-d.y, d.x), c = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; vQ = c;
  vec2 p = uMid + at + d * c.x * (sp * .014 + w) + n * c.y * w * 1.8; gl_Position = vec4(p / uRes * 2. - 1., 0., 1.);
}`
const EMBER = `#version 300 es
precision highp float; in vec2 vQ; in float vK; out vec4 o; uniform float uFade;
void main() { float l = 1. - smoothstep(.25, 1., abs(vQ.x)), w = exp(-vQ.y * vQ.y * 5.); float heat = 1. - vK; vec3 c = mix(vec3(.95, .16, .02), vec3(1., .86, .58), smoothstep(.25, .95, heat)) * (.35 + 1.1 * heat); o = vec4(c * l * w * smoothstep(1., .7, vK) * uFade, 0.); }`

function distances(alpha: ImageDataArray, w: number, h: number, soft: number) {
  const big = 1e20,
    out = new Float32Array(w * h),
    n = Math.max(w, h),
    f = new Float64Array(n),
    v = new Int32Array(n),
    z = new Float64Array(n + 1),
    a = new Float64Array(w * h),
    b = new Float64Array(w * h)
  for (let i = 0; i < w * h; i++) {
    const c = alpha[i * 4 + 3] / 255
    a[i] = c >= 1 ? 0 : c <= 0 ? big : Math.max(0, 0.5 - c) ** 2
    b[i] = c >= 1 ? big : c <= 0 ? 0 : Math.max(0, c - 0.5) ** 2
  }
  const line = (g: Float64Array, at: number, step: number, len: number) => {
    for (let q = 0; q < len; q++) f[q] = g[at + q * step]
    let k = 0
    v[0] = 0
    z[0] = -big
    z[1] = big
    for (let q = 1; q < len; q++) {
      let s: number
      do {
        const r = v[k]
        s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2
      } while (s <= z[k] && --k > -1)
      k++
      v[k] = q
      z[k] = s
      z[k + 1] = big
    }
    k = 0
    for (let q = 0; q < len; q++) {
      while (z[k + 1] < q) k++
      const r = v[k]
      g[at + q * step] = f[r] + (q - r) * (q - r)
    }
  }
  for (const g of [a, b]) {
    for (let x = 0; x < w; x++) line(g, x, w, h)
    for (let y = 0; y < h; y++) line(g, y * w, 1, w)
  }
  for (let i = 0; i < w * h; i++) out[i] = Math.sqrt(b[i]) - Math.sqrt(a[i])
  const even = new Float32Array(w * h),
    mix = (g: Float32Array, r: Float32Array, step: number, len: number, from: number) => {
      for (let i = 0; i < len; i++) {
        const k = from + i * step,
          l = i ? k - step : k,
          m = i < len - 1 ? k + step : k
        r[k] = (g[l] + 2 * g[k] + g[m]) / 4
      }
    }
  for (let n = 0; n < soft; n++) {
    for (let y = 0; y < h; y++) mix(out, even, 1, w, y * w)
    for (let x = 0; x < w; x++) mix(even, out, w, h, x)
  }
  return out
}

type Pair = [number, number]
export type Text = string | string[]
export type WordStyle = Partial<Omit<typeof LOGO, 'text'>> & {
  gap?: number
  weight?: number
  wide?: number
  lead?: number
  x?: number
  y?: number
  dark?: number
  cut?: number
}
export interface WordSpec extends WordStyle {
  text: Text
  px: number
}
type DrawState = Partial<typeof rest> & { hot?: Vec3; cut?: number; seed?: number; t?: number; dark?: number }
interface Origin {
  x?: number
  y?: number
  box?: Pair
}
interface Sparks extends Origin {
  t: number
  n?: number
  power?: number
  seed?: number
  fade?: number
  dir?: number
}

function createForge(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'high-performance',
  })
  if (!gl) return null
  const make = (vs: string, fs: string) => {
    const p = gl.createProgram()
    if (!p) throw new Error('Unable to allocate title shader program')
    for (const [t, s] of [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fs],
    ] as const) {
      const h = gl.createShader(t)
      if (!h) throw new Error('Unable to allocate title shader')
      gl.shaderSource(h, s)
      gl.compileShader(h)
      if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) console.error(gl.getShaderInfoLog(h))
      gl.attachShader(p, h)
      gl.deleteShader(h)
    }
    gl.linkProgram(p)
    const u: Record<string, WebGLUniformLocation | null> = {}
    for (let i = 0, n = Number(gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS)); i < n; i++) {
      const uniform = gl.getActiveUniform(p, i)
      if (uniform) u[uniform.name] = gl.getUniformLocation(p, uniform.name)
    }
    return { p, u }
  }
  let steel: ReturnType<typeof make>,
    spark: ReturnType<typeof make>,
    W = 1,
    H = 1,
    ratio = 1,
    lost = false
  const setup = () => {
    steel = make(QUAD, STEEL)
    spark = make(SPARK, EMBER)
    gl.bindVertexArray(gl.createVertexArray())
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  }
  setup()
  const pen = document.createElement('canvas'),
    ink = pen.getContext('2d', { willReadFrequently: true }),
    small = document.createElement('canvas'),
    dot = small.getContext('2d', { willReadFrequently: true })
  if (!ink || !dot) return null
  const again = new Set<() => void>()
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    lost = true
  })
  canvas.addEventListener('webglcontextrestored', () => {
    setup()
    lost = false
    for (const f of again) f()
  })
  const texture = () => {
    const t = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, t)
    for (const [k, v] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ])
      gl.texParameteri(gl.TEXTURE_2D, k, v)
    return t
  }
  const done = (
    text: Text,
    made: WordSpec,
    w: number,
    h: number,
    px: number,
    inner: Pair,
    foot?: ReturnType<typeof LOGO.foot>,
  ) => {
    const q = Math.max(1, Math.min(2, px / 90)),
      sw = Math.ceil(w / q),
      sh = Math.ceil(h / q)
    small.width = sw
    small.height = sh
    dot.imageSmoothingQuality = 'high'
    dot.drawImage(pen, 0, 0, sw, sh)
    const far = distances(
      dot.getImageData(0, 0, sw, sh).data,
      sw,
      sh,
      Math.round(Math.max(2, Math.min(9, px / q / 16))),
    )
    for (let i = 0; i < far.length; i++) far[i] *= q
    const t = texture()
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, pen)
    const d = texture()
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, sw, sh, 0, gl.RED, gl.FLOAT, far)
    return {
      text,
      made,
      t,
      d,
      w,
      h,
      px,
      inner,
      foot,
      free() {
        gl.deleteTexture(t)
        gl.deleteTexture(d)
      },
    }
  }
  return {
    gl,
    get ratio() {
      return ratio
    },
    get lost() {
      return lost
    },
    back(f: () => void) {
      again.add(f)
    },
    size(w: number, h: number, r: number) {
      ratio = r
      W = Math.max(1, Math.round(w * r))
      H = Math.max(1, Math.round(h * r))
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W
        canvas.height = H
      }
    },
    cast(text: Text, made: WordSpec) {
      let { px, weight = 850, gap = 0, wide = 1e9, lead = 0.11 } = made
      px *= ratio
      const lines = Array.isArray(text) ? text : [text],
        font = (n: number) => {
          ink.font = `${weight} ${n.toFixed(1)}px ${DISPLAY}, sans-serif`
          if ('letterSpacing' in ink) ink.letterSpacing = `${(gap * n).toFixed(2)}px`
        },
        measure = (t: string, n: number) => {
          font(n)
          return ink.measureText(t).width - gap * n
        }
      if (made.plan && made.draw) {
        const p = made.plan(),
          s = Math.min(px, (wide * ratio) / p.w),
          pad = Math.ceil(s * 0.54),
          w = Math.ceil(p.w * s) + pad * 2,
          h = Math.ceil(p.h * s) + pad * 2
        pen.width = w
        pen.height = h
        ink.fillStyle = '#fff'
        ink.textBaseline = 'alphabetic'
        made.draw(ink, s, pad, pad)
        return done(text, made, w, h, s, [(p.w * s) / 2, (p.h * s) / 2], made.foot?.(s))
      }
      const full = Math.min(wide * ratio, Math.max(...lines.map((t) => measure(t, px)))),
        size = lines.map((t) => {
          const m = measure(t, px)
          return lines.length > 1 || m > full ? (px * full) / m : px
        }),
        caps = size.map((n: number) => n * 0.8),
        air = lead * px,
        tall = caps.reduce((x, y) => x + y, 0) + air * (lines.length - 1)
      px = size.reduce((x, y) => x + y, 0) / size.length
      const pad = Math.ceil(px * 0.5),
        w = Math.ceil(full) + pad * 2,
        h = Math.ceil(tall) + pad * 2
      pen.width = w
      pen.height = h
      ink.fillStyle = '#fff'
      ink.textBaseline = 'alphabetic'
      let y = pad
      lines.forEach((t, i) => {
        font(size[i])
        y += caps[i]
        ink.fillText(t, pad + (full - measure(t, size[i])) / 2, y)
        y += air
      })
      return done(text, made, w, h, px, [full / 2, tall / 2])
    },
    clear() {
      gl.viewport(0, 0, W, H)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
    },
    word(w: ReturnType<typeof done>, s: DrawState) {
      if (lost) return
      const { p, u } = steel
      gl.useProgram(p)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, w.t)
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, w.d)
      gl.uniform1i(u.tText, 0)
      gl.uniform1i(u.tDist, 1)
      const more = (s.slide || 0) * ratio + 4
      gl.uniform2f(u.uRes, W, H)
      gl.uniform2f(
        u.uMid,
        Math.round(W / 2 + (s.x || 0) * ratio) + (w.w & 1) / 2,
        Math.round(H / 2 + (s.y || 0) * ratio) + (w.h & 1) / 2,
      )
      gl.uniform2f(u.uHalf, w.w / 2 + more, w.h / 2 + more)
      gl.uniform1f(u.uScale, s.scale ?? 1)
      gl.uniform2f(u.uSize, w.w, w.h)
      gl.uniform1f(u.uPx, w.px)
      gl.uniform1f(u.uHeat, Math.max(0, s.heat || 0))
      gl.uniform1f(u.uPour, s.pour ?? 1)
      gl.uniform1f(u.uSweep, ((s.sweep ?? -9) * w.w) / 2)
      gl.uniform1f(u.uFade, clamp(s.fade ?? 1))
      gl.uniform1f(u.uTime, s.t || 0)
      gl.uniform1f(u.uSeed, s.seed || 0)
      gl.uniform1f(u.uDark, s.dark ?? 1)
      gl.uniform1f(u.uCrust, clamp(s.crust || 0))
      gl.uniform4f(
        u.uCut,
        s.cut || 0,
        Math.max(0, s.slide || 0) * ratio,
        Math.max(0, s.open || 0) * ratio,
        Math.max(0, s.light || 0),
      )
      gl.uniform3f(u.uHot, ...(s.hot || [1, 1, 1]))
      gl.uniform1f(u.uKeep, w.foot ? Math.max(0, s.keep || 0) : 0)
      gl.uniform4f(u.uFoot, ...(w.foot || [0, 0, 0, 0]))
      gl.uniform1f(u.uBend, (0.3 * w.px) / Math.max(w.px, w.inner[1] * 1.6))
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    },
    sparks(
      w: ReturnType<typeof done>,
      { t, n = 90, power = 1, seed = 0, x = 0, y = 0, fade = 1, dir = 0, box = w.inner }: Sparks,
    ) {
      if (lost || t > 1.4) return
      const { p, u } = spark
      gl.useProgram(p)
      gl.uniform2f(u.uRes, W, H)
      gl.uniform2f(u.uMid, W / 2 + x * ratio, H / 2 + y * ratio)
      gl.uniform2f(u.uBox, ...box)
      gl.uniform1f(u.uT, t)
      gl.uniform1f(u.uPx, w.px)
      gl.uniform1f(u.uPower, power)
      gl.uniform1f(u.uSeed, seed)
      gl.uniform1f(u.uDir, dir)
      gl.uniform1f(u.uFade, fade)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n)
    },
  }
}

const rest = {
  heat: 0,
  pour: 1,
  sweep: -1.6,
  fade: 1,
  scale: 1,
  slide: 0,
  open: 0,
  light: 0,
  crust: 0,
  keep: 0,
  x: 0,
  y: 0,
}
type Word = ReturnType<NonNullable<ReturnType<typeof createForge>>['cast']>
export type Start = Partial<typeof rest>

interface Burst extends Required<Pick<Sparks, 'n' | 'power' | 'dir' | 'x' | 'y' | 'seed'>> {
  at: number
  box?: Pair
}
export interface Slot {
  o: WordSpec
  word: Word
  v: Springs
  t: number
  x: number
  y: number
  cut: number
  dark: number
  seed: number
  bursts: Burst[]
  done: boolean
  each?: (slot: Slot, dt: number) => void
  spark(n: number, power?: number, dir?: number, origin?: Origin): void
  recast(more?: Partial<WordSpec>): void
  free: () => void
}
export interface Foundry {
  forge: NonNullable<ReturnType<typeof createForge>>
  readonly slots: Slot[]
  size(w: number, h: number): void
  put(options: WordSpec, start?: Start): Slot
  keep(list: WordSpec[], bite?: number, step?: () => Promise<unknown>): Promise<void>
}

export function createFoundry(canvas: HTMLCanvasElement): Foundry | null {
  const forge = createForge(canvas)
  const kept = new Map<string, Word>()
  let slots: Slot[] = [],
    stop: (() => boolean) | null = null,
    seed = 3,
    bursts = 0,
    keeping = 0
  canvas.style.visibility = 'hidden'
  if (!forge) return null
  const name = (o: WordSpec) =>
    [
      Array.isArray(o.text) ? o.text.join('/') : o.text,
      Math.round(o.px),
      Math.round(Math.min(o.wide ?? 1e5, 1e5)),
      o.weight,
      o.gap,
      o.lead,
      forge.ratio.toFixed(3),
    ].join('|')
  const cast = (o: WordSpec) => kept.get(name(o)) || forge.cast(o.text, o),
    drop = (w: Word) => {
      if (![...kept.values()].includes(w)) w.free()
    }
  const draw = (dt: number) => {
    forge.clear()
    const gone = slots.filter((s) => s.done)
    if (gone.length) {
      slots = slots.filter((s) => !s.done)
      for (const s of gone) {
        drop(s.word)
        s.v.stop()
      }
    }
    for (const s of slots) {
      s.t += dt
      const v = s.v.now(),
        x = s.x + v.x,
        y = s.y + v.y
      s.each?.(s, dt)
      forge.word(s.word, { ...v, x, y, cut: s.cut, dark: s.dark, seed: s.seed, t: s.t })
      s.bursts = s.bursts.filter((b) => s.t - b.at < 1.4)
      for (const b of s.bursts)
        forge.sparks(s.word, {
          t: s.t - b.at,
          n: b.n,
          power: b.power,
          dir: b.dir,
          box: b.box,
          seed: s.seed + b.seed,
          x: x + b.x,
          y: y + b.y,
        })
    }
    if (!slots.length) {
      canvas.style.visibility = 'hidden'
      stop = null
      return false
    }
  }
  forge.back(() => {
    const old = [...kept.values()]
    kept.clear()
    for (const w of old) kept.set(name(w.made), forge.cast(w.text, w.made))
    for (const s of slots) s.word = cast(s.o)
  })
  return {
    forge,
    get slots() {
      return slots
    },
    size(w: number, h: number) {
      forge.size(w, h, Math.min(devicePixelRatio || 1, 2, Math.sqrt(5.5e6 / (w * h))))
    },
    put({ x = 0, y = 0, cut = -0.17, dark = 1, ...o }: WordSpec, start: Start = {}): Slot {
      const s: Slot = {
        o,
        word: cast(o),
        v: springs({ ...rest, ...start }, () => {}),
        t: 0,
        x,
        y,
        cut,
        dark,
        seed: (seed = (seed * 7 + 5) % 97),
        bursts: [],
        done: false,
        spark(n, power = 1, dir = 0, { x = 0, y = 0, box } = {}) {
          s.bursts.push({ at: s.t, n, power, dir, x, y, box, seed: (bursts = (bursts + 13) % 997) })
        },
        recast(more = {}) {
          const old = s.word
          s.o = o = { ...o, ...more }
          s.word = cast(o)
          if (old !== s.word) drop(old)
        },
        free() {
          s.done = true
        },
      }
      slots.push(s)
      canvas.style.visibility = 'visible'
      stop ||= loop(draw)
      return s
    },
    async keep(list: WordSpec[], bite = 0, step: () => Promise<unknown> = picture) {
      const todo = new Map(list.map((o) => [name(o), o])),
        mine = ++keeping
      let since = performance.now()
      for (const [k, o] of todo) {
        if (kept.has(k)) continue
        const w = forge.cast(o.text, o)
        kept.set(k, w)
        if (!slots.length) {
          forge.word(w, { heat: 1, crust: 0.5, fade: 0 })
          forge.sparks(w, { t: 0.1, n: 4, fade: 0 })
        }
        if (performance.now() - since < bite) continue
        await step()
        if (mine !== keeping) return
        since = performance.now()
      }
      for (const [k, w] of [...kept])
        if (!todo.has(k)) {
          kept.delete(k)
          if (!slots.some((s) => s.word === w)) w.free()
        }
    },
  }
}
