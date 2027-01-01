import * as T from 'three'
import { sunWay } from './sun.ts'
import { carLength, coachNames, coachWindows, glass, jamb, sill, transom } from './coachLayout.ts'

const sunColour = new T.Vector3(1, 0.74, 0.5)
const sunPower = 6

const grid = { counts: [8, 8, 12], low: [0.75, -1.15], high: [2.2, 1.25] } as const
const CABIN_BYTES = grid.counts[0] * grid.counts[1] * grid.counts[2] * 36
const RANGE = 4

type Level = { value: number }
export interface CabinUniforms {
  [name: string]: T.IUniform
  cabinField: T.IUniform<T.Data3DTexture>
  cabinShade: T.IUniform<T.Texture | null>
  cabinShadeAt: T.IUniform<T.Matrix4>
  cabinShadeTexel: T.IUniform<T.Vector4>
  cabinRows: T.IUniform<T.Vector4[]>
  cabinTail: Level
  cabinTravel: Level
  cabinL: T.IUniform<T.Vector3>
  cabinPhoto: T.IUniform<T.Texture | null>
  cabinMix: T.IUniform<T.Vector3>
  sunlight: Level
  blue: Level
  gain: Level
}

const f = (n: number) => n.toFixed(4)
const [nx, ny, nz] = grid.counts

export const cabinGlsl = (taps: number): string => `#define CABIN_TAPS ${taps}
uniform highp sampler3D cabinField;
uniform highp sampler2D cabinShade;
uniform mat4 cabinShadeAt;
uniform vec4 cabinShadeTexel;
uniform vec4 cabinRows[${coachNames.length}];
uniform float cabinTail, sunlight, blue, gain;
uniform vec3 cabinMix;
uniform vec3 cabinL;
const vec3 cabinKey = vec3(${f(sunColour.x)}, ${f(sunColour.y)}, ${f(sunColour.z)}) * ${f(sunPower)};
vec4 cabinRow(float x) { return cabinRows[int(clamp(floor(x / ${f(carLength)}), 0., ${f(coachNames.length - 1)}))]; }
vec3 cabinBay(float x) {
  vec4 r = cabinRow(x);
  float k = clamp(floor((x - r.x) / r.y), 0., r.z - 1.);
  return vec3(r.x + (k + .5) * r.y, r.y, r.w);
}
float cabinPane(vec2 q, vec4 r, float soft) {
  float k = floor((q.x - r.x) / r.y);
  if (k < 0. || k >= r.z) return 0.;
  float u = q.x - r.x - (k + .5) * r.y;
  float half_ = r.w * .5;
  float v = clamp((q.y - 1.078) / .967, 0., 1.);
  float drape = .13 * (.54 + (v - .3) * (v - .3) * 2.28) * .7;
  float side = half_ - drape - abs(u);
  float w = u / half_;
  float arch = 2.197 - .154 * w * w;
  float edge = min(side, min(q.y - ${f(sill)}, arch - q.y));
  float bar = mix(.55, 1., smoothstep(.0, .03 + soft, abs(q.y - ${f(transom + 0.017)})));
  float upper = mix(1., .9, smoothstep(${f(transom)}, ${f(transom + 0.04)}, q.y));
  return smoothstep(-soft, soft, edge) * bar * upper;
}
float cabinThrough(vec3 p) {
  float d = (${f(glass)} - p.z) / cabinL.z;
  if (d < 0.) return 1.;
  vec2 q = p.xy + cabinL.xy * d;
  return cabinPane(q, cabinRow(p.x), .006 + .022 * d);
}
float cabinDepth(vec2 at) { return dot(textureLod(cabinShade, at, 0.).rgb, vec3(255. / 256., 255. / 65536., 1. / 65536.)); }
float cabinCast(vec3 p, float spread) {
  vec3 c = (cabinShadeAt * vec4(p, 1.)).xyz * .5 + .5;
  vec2 rim = min(c.xy, 1. - c.xy);
  if (min(rim.x, rim.y) <= 0. || c.z > 1.) return 1.;
  vec2 o = cabinShadeTexel.xy * spread;
  float z = c.z - cabinShadeTexel.z;
  float sum = 0.;
  for (int i = 0; i < CABIN_TAPS; i++) {
    float a = float(i) * 2.39996, r = sqrt((float(i) + .5) / float(CABIN_TAPS));
    sum += step(z, cabinDepth(c.xy + vec2(cos(a), sin(a)) * r * o));
  }
  return mix(1., sum / float(CABIN_TAPS), smoothstep(0., .04, min(rim.x, rim.y)));
}
vec3 cabinCell(vec3 p) {
  vec3 bay = cabinBay(p.x);
  vec3 c = vec3((p.x - bay.x) / bay.y + .5, (p.y - ${f(grid.low[0])}) / ${f(grid.high[0] - grid.low[0])}, (p.z - ${f(grid.low[1])}) / ${f(grid.high[1] - grid.low[1])});
  return (clamp(c, 0., 1.) * vec3(${f(nx - 1)}, ${f(ny - 1)}, ${f(nz - 1)}) + .5) / vec3(${f(nx)}, ${f(ny)}, ${f(nz)});
}
vec3 cabinTap(vec3 c, float k) { return textureLod(cabinField, vec3(c.xy, (c.z + k) / 12.), 0.).rgb; }
vec3 cabinSky(vec3 c, vec3 n) {
  vec3 w = n * n;
  return w.x * cabinTap(c, n.x < 0. ? 1. : 0.) + w.y * cabinTap(c, n.y < 0. ? 3. : 2.) + w.z * cabinTap(c, n.z < 0. ? 5. : 4.);
}
vec3 cabinBounce(vec3 c, vec3 n) {
  vec3 w = n * n;
  return w.x * cabinTap(c, n.x < 0. ? 7. : 6.) + w.y * cabinTap(c, n.y < 0. ? 9. : 8.) + w.z * cabinTap(c, n.z < 0. ? 11. : 10.);
}
vec3 cabinFill(vec3 p, vec3 n) {
  vec3 c = cabinCell(p);
  vec3 sky = cabinSky(c, n);
  sky = mix(vec3(dot(sky, vec3(.25, .6, .15))), sky, .5) * vec3(.97, 1., 1.06);
  return sky * cabinMix.x * blue + cabinBounce(c, n) * cabinMix.y * sunlight;
}
float cabinWindow(vec3 p, vec3 r, float soft) {
  if (r.z < .02) return 0.;
  float d = (${f(glass)} - p.z) / r.z;
  return cabinPane(p.xy + r.xy * d, cabinRow(p.x), soft * (.3 + d));
}
`

function decodeCabin(byte: number): number {
  return (byte / 255) ** 2 * RANGE
}

function field(raw: ArrayBuffer) {
  if (raw.byteLength !== CABIN_BYTES) throw Error('Cabin light does not fit')
  const bytes = new Uint8Array(raw)
  const n = nx * ny * nz
  const px = new Uint16Array(n * 12 * 4)
  const table = Uint16Array.from({ length: 256 }, (_, i) => T.DataUtils.toHalfFloat(decodeCabin(i)))
  const one = T.DataUtils.toHalfFloat(1)
  for (let k = 0; k < 12; k++)
    for (let i = 0; i < n; i++) {
      const o = (k * n + i) * 4,
        b = i * 36 + k * 3
      px[o] = table[bytes[b]]
      px[o + 1] = table[bytes[b + 1]]
      px[o + 2] = table[bytes[b + 2]]
      px[o + 3] = one
    }
  const t = new T.Data3DTexture(px, nx, ny, nz * 12)
  t.type = T.HalfFloatType
  t.format = T.RGBAFormat
  t.minFilter = t.magFilter = T.LinearFilter
  t.needsUpdate = true
  return t
}

function cabinRows(): T.Vector4[] {
  return coachNames.map((_, id) => {
    const w = coachWindows(id)
    const span = w[0].width + jamb
    return new T.Vector4(id * carLength + w[0].x - span / 2, span, w.length, w[0].width)
  })
}

export function cabinLight(raw: ArrayBuffer, light: { sunlight: Level; blue: Level; gain: Level }): CabinUniforms {
  return {
    cabinField: { value: field(raw) },
    cabinShade: { value: null },
    cabinShadeAt: { value: new T.Matrix4().makeScale(0, 0, 0).setPosition(0, 0, 9) },
    cabinShadeTexel: { value: new T.Vector4(1 / 1024, 1 / 1024, 0.001, 1) },
    cabinRows: { value: cabinRows() },
    cabinTail: { value: 0 },
    cabinTravel: { value: 0 },
    cabinL: { value: sunWay.clone() },
    cabinPhoto: { value: null },
    cabinMix: { value: new T.Vector3(2.5, 4.5, 1.2) },
    sunlight: light.sunlight,
    blue: light.blue,
    gain: light.gain,
  }
}
