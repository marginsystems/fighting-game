// Light, air and colour for everything on the stage: one set of uniforms and one set of shader functions,
// so that steel, people, steam and sparks all sit in the same light and the same haze.
import * as THREE from 'three'
import L from './layout.json'

const v3 = (a) => new THREE.Vector3(...a), col = (a, k = 1) => new THREE.Vector3(a[0] * k, a[1] * k, a[2] * k)
const P = L.pour, D = L.furnace, yaw = D.yaw * Math.PI / 180, G = L.pits, gap = G.up.map((k) => k * (G.mouth[2] + G.mouth[3] - G.mouth[1]))

// share these objects, never copy them: index.js drives the values every picture
export const U = {
  uTime: { value: 0 },
  uCool: { value: 1 },                                             // cold light: moon and lamps. 0 = off
  uHot: { value: 1 },                                              // warm light: pour, furnace, grates. Flickers around 1
  uNight: { value: new THREE.Vector4(.76, .82, .90, 1.14) },      // how much of the baked light the built place keeps: cold red, green, blue, and warm. The people and the fighters keep theirs
  uShaft: { value: .36 },                                          // moonlight in the dust under the broken roof
  uDoor: { value: .35 },                                           // how far the furnace door is open, 0..1
  uSat: { value: 1 },                                              // colour left in the stage
  uGain: { value: 1 },                                             // brightness of the whole stage
  uFog: { value: new THREE.Vector4(.009, .16, 7.5, .5) },           // thickness, how fast it thins with height, where it starts (m from the eye), glow around hot things
  uFogCool: { value: new THREE.Vector3(.088, .094, .101) },
  uFogHot: { value: new THREE.Vector3(.25, .195, .135) },
  uPourAt: { value: new THREE.Vector3((P.lip[0] + P.hit[0]) / 2, P.lip[1] * .55 + P.hit[1] * .45, P.lip[2]) },
  uPourCol: { value: col(P.colour, 30) },                          // light at 1 m, times uHot
  uDoorAt: { value: new THREE.Vector3(D.at[0] - Math.sin(-yaw) * .5, D.at[1], D.at[2] + Math.cos(yaw) * .5) },
  uDoorCol: { value: col(D.colour, 22) },                          // light at 1 m, times uHot * uDoor
  uFireAt: { value: new THREE.Vector3(D.at[0] - Math.sin(-yaw) * -1.45 - .1, D.at[1] - .45, D.at[2] - Math.cos(yaw) * 1.45) },      // the heart of the fire inside the furnace (furnace.js) ..
  uFireCol: { value: new THREE.Vector3() },                        // .. and what it throws on the bricks and out of the door when it roars, at 1 m, times uHot. Its calm light is baked
  uFireOut: { value: new THREE.Vector4(Math.sin(yaw), Math.cos(yaw), 1.45, 0) },        // the way out of the furnace (x, z), metres to its mouth
  uLampAt: { value: L.lamps.map((l) => v3(l.at)) },                // the hanging lamps, they swing
  uLampCol: { value: col(L.lampColour, 5) },
  uFloodAt: { value: v3(L.flood.at) },                             // the work light behind the great wheel (flood.js) ..
  uFloodCol: { value: col(L.flood.colour, 140) },                   // .. its light at 1 m, times uCool
  uFloodSize: { value: L.flood.size },
  uBlockAt: { value: new THREE.Vector3(0, -50, 0) },               // the hot block under the hammer (hammer.js) ..
  uBlockCol: { value: new THREE.Vector3() },                       // .. and what it throws at the falling die, at 1 m, times uHot
  tWheel: { value: null },                                         // red: what comes through the wheel, green: the lamp alone
  uWheel: { value: new THREE.Vector4(0, 0, 0, 1) },                // the axis of the wheel, one over the half width of that picture
  uWheelTurn: { value: new THREE.Vector2(1, 0) },
  uSkyDir: { value: v3([-.46, .70, -.55]).normalize() },           // from the ground to the broken roof, cold
  uSkyCol: { value: new THREE.Vector3(.26, .29, .33) },
  uAmbUp: { value: new THREE.Vector3(.085, .090, .098) },          // soft light on faces that look up ..
  uAmbDown: { value: new THREE.Vector3(.060, .044, .030) },        // .. and down
  uPitAt: { value: [...G.x.map((x, i) => new THREE.Vector4(x, L.low + G.mouth[1] + gap[i] / 2, G.z, 1)), new THREE.Vector4(...G.rack, 0)].slice(1) },          // the heating furnaces behind the fight (tools/stage/pits.py), the first one is shut: the middle of each opening, 1: it only shines out to the fight. Last the rack of hot bars, 0: it shines all round
  uPitCol: { value: [...gap.map((h) => col(G.colour, 24 * h)), col(G.colour, 4)].slice(1) },          // .. their light at 1 m, times uHot. It is not in the baked light ..
  uPitHalf: { value: [...gap.map((h) => new THREE.Vector2(G.mouth[0] / 2, h / 2)), new THREE.Vector2(1.03, .07)].slice(1) },          // .. and half their size, for what the wet floor mirrors
  uFlashAt: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, -50, 0, 1)) },   // sparks of the hit effects: place, reach
  uFlashCol: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) },              // colour times power at 1 m
}

// air(colour, place): haze and glow between the eye and the place, then the mood of the stage. Every stage shader ends with it.
// airAdd(colour, place): the same for light that is added on top (sparks, shafts, halos).
export const AIR = /* glsl */`
uniform float uTime, uCool, uHot, uDoor, uSat, uGain; uniform vec4 uNight;
uniform vec4 uFog; uniform vec3 uFogCool, uFogHot, uPourAt, uPourCol, uDoorAt, uDoorCol;
// the baked light of the built place at night: less of the cold, more of the warm, but what lies right beside the pour does not burn out
vec3 nightCool(vec3 c) { return c * uCool * uNight.rgb; }
vec3 nightHot(vec3 h) { return h * uHot * uNight.a / (1. + .30 * uNight.a * h.r); }
vec3 mood(vec3 c) { return mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, uSat) * uGain; }
float haze(vec3 p) { float l = max(distance(p, cameraPosition) - uFog.z, 0.), h = max(.5 * (p.y + cameraPosition.y), 0.); return exp(-uFog.x * l * (.55 + .9 * exp(-uFog.y * 6. * h * .5))); }
float glowRay(vec3 at, vec3 d, float l) { vec3 q = at - cameraPosition; float t = dot(q, d), h = sqrt(max(dot(q, q) - t * t, .06)); return (atan((l - t) / h) + atan(t / h)) / h; }
vec3 airLight(vec3 p, float t) {
  vec3 d = p - cameraPosition; float l = length(d); d /= l;
  return uFogCool * uCool * (1. - t) + uFogHot * uHot * uFog.w * (.115 * glowRay(uPourAt, d, l) + .07 * uDoor * glowRay(uDoorAt, d, l));
}
vec3 air(vec3 c, vec3 p) { float t = haze(p); return mood(c * t + airLight(p, t)); }
vec3 airAdd(vec3 c, vec3 p) { return mood(c * haze(p)); }
`

// the work light behind the wheel. through(place): how much of it arrives there, the spokes take the rest
export const FLOOD = /* glsl */`
uniform sampler2D tWheel; uniform vec3 uFloodAt, uFloodCol; uniform float uFloodSize; uniform vec4 uWheel; uniform vec2 uWheelTurn;
vec2 turned(vec2 q) { return vec2(q.x * uWheelTurn.x + q.y * uWheelTurn.y, q.y * uWheelTurn.x - q.x * uWheelTurn.y); }
vec2 onWheel(vec2 q) { return turned(q - uWheel.xy) * uWheel.w * .5 + .5; }
float through(vec3 p) { vec3 d = p - uFloodAt; if (d.z < .1) return 0.; float a = uWheel.z - uFloodAt.z, s = max(d.z - a, 0.); vec4 t = textureLod(tWheel, onWheel(uFloodAt.xy + d.xy * a / d.z), log2(max((.02 + uFloodSize * s / d.z) * uWheel.w * 256., 1.))); return s > .24 ? t.r : t.g; }
`

// light for things that move (machines, people): analytic lamps, no light map.
// lit(place, normal, to the eye, colour, roughness, metal, occlusion) gives the reflected light before air()
export const LIT = /* glsl */`
uniform vec3 uLampAt[4], uLampCol, uSkyDir, uSkyCol, uAmbUp, uAmbDown; uniform vec4 uFlashAt[4], uPitAt[4]; uniform vec3 uFlashCol[4], uPitCol[4]; uniform vec2 uPitHalf[4];
float spec(vec3 n, vec3 v, vec3 l, float a) { vec3 h = normalize(v + l); float nh = max(dot(n, h), 0.), nv = max(dot(n, v), .02), nl = max(dot(n, l), 0.), a2 = a * a, q = nh * nh * (a2 - 1.) + 1., k = a * .5; return a2 / (3.14159 * q * q) * .25 / ((nv * (1. - k) + k) * (nl * (1. - k) + k)); }
void lamp(vec3 at, vec3 c, float size, vec3 p, vec3 n, vec3 v, float a, inout vec3 dif, inout vec3 spe) {
  vec3 l = at - p; float d2 = dot(l, l) + size; l *= inversesqrt(d2); float nl = max(dot(n, l), 0.); if (nl <= 0.) return; vec3 e = c * (nl / d2); dif += e; spe += e * min(spec(n, v, l, a), 40.);
}
vec3 flashes(vec3 p, vec3 n, vec3 v, float a, inout vec3 spe) {
  vec3 dif = vec3(0.); for (int i = 0; i < 4; i++) { float r = uFlashAt[i].w, d = distance(uFlashAt[i].xyz, p); if (d < r) { float w = 1. - d / r; lamp(uFlashAt[i].xyz, uFlashCol[i] * w * w, .04, p, n, v, a, dif, spe); } } return dif;
}
// what comes out of the furnaces under the gallery. The deck over them, its front edge at z 12.4, keeps it low: a ray gets out only where it passes that edge below 1.9 m, so the wall and the people above get none.
// mirrored: what a surface sees of the openings themselves along r, as soft as it is rough
void pits(vec3 p, vec3 n, vec3 v, vec3 r, float rough, float size, inout vec3 dif, inout vec3 mirrored) {
  vec3 none = vec3(0.); float blur = rough * rough;
  for (int i = 0; i < 4; i++) {
    vec3 l = uPitAt[i].xyz - p; float out_ = l.z / length(l), free = smoothstep(2.15, 1.75, p.y + l.y * clamp((12.4 - p.z) / max(l.z, .01), 0., 1.));
    lamp(uPitAt[i].xyz, uPitCol[i] * uHot * free * mix(1., max(out_, 0.), uPitAt[i].w), size, p, n, v, 1., dif, none);
    float t = l.z / max(r.z, .01); if (t <= 0. || r.z < .01) continue; vec2 s = uPitHalf[i], w = vec2(.20, .40) + t * blur * vec2(1., 2.), d = abs(r.xy * t - l.xy), k = smoothstep(s + w, max(s - w, -w), d) * min(vec2(1.), s / w);          // drawn out towards the eye, as on every wet floor
    mirrored += uPitCol[i] / (4. * s.x * s.y) * uHot * free * k.x * k.y * .17;
  }
}
vec3 lit(vec3 p, vec3 n, vec3 v, vec3 albedo, float rough, float metal, float ao) {
  float a = max(rough * rough, .02); vec3 dif = mix(uAmbDown * uHot, uAmbUp * uCool, n.y * .5 + .5) * 3.14159 * ao, spe = vec3(0.);
  lamp(uPourAt, uPourCol * uHot, .3, p, n, v, a, dif, spe); lamp(uDoorAt, uDoorCol * uHot * uDoor, .5, p, n, v, a, dif, spe);
  for (int i = 0; i < 4; i++) { vec3 l = uLampAt[i] - p; float cone = smoothstep(.35, .75, l.y / length(l)); lamp(uLampAt[i], uLampCol * uCool * cone, .02, p, n, v, a, dif, spe); }
  float nl = max(dot(n, uSkyDir), 0.); dif += uSkyCol * uCool * nl * 3.14159; spe += uSkyCol * uCool * nl * 3.14159 * min(spec(n, v, uSkyDir, a), 30.);
  dif += flashes(p, n, v, a, spe);
  vec3 f0 = mix(vec3(.04), albedo, metal), f = f0 + (1. - f0) * pow(1. - clamp(dot(n, v), 0., 1.), 5.) * (1. - rough) * .6;
  return (albedo * (1. - metal) * dif / 3.14159 + f * spe) * mix(1., ao, .6);
}
`
