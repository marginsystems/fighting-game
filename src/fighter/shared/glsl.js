// The drawing programs of a fighter. One way to move a vertex (used by the picture, by shadows and by the damage painter) and one way to light a pixel, with a chapter per material.

// ---- moving a vertex: muscles swell, bones turn (dual quaternions keep the volume of twisted limbs), soft flesh lags behind, blows send waves
export const MOVE = /* glsl */`
uniform highp sampler2D uPose;                       // row 0: turn, row 1: move + hidden, row 2: lag of the flesh, row 3: dust (hurt.js)
uniform float uDqs, uSwell[24], uWork[24];
uniform vec4 uWaveAt[3], uWaveGo[3], uWaveDir[3];    // place + strength; age, speed, length, reach; way of the blow
#ifndef USE_SKINNING
attribute vec4 skinIndex, skinWeight;
#endif
attribute vec4 flesh, muscle;
varying vec4 vFlesh;                                 // roundness, work of the muscles, how much head, hidden
vec3 turn(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void move(inout vec3 p, inout vec3 n) {
  vec3 still = p;
  ivec4 b = ivec4(skinIndex + .5); vec4 w = skinWeight; ivec2 m = ivec2(muscle.xz + .5);
  float work = max(uWork[m.x] * muscle.y, uWork[m.y] * muscle.w); p += n * (uSwell[m.x] * muscle.y + uSwell[m.y] * muscle.w);
  vec4 q0 = texelFetch(uPose, ivec2(b.x, 0), 0), q1 = texelFetch(uPose, ivec2(b.y, 0), 0), q2 = texelFetch(uPose, ivec2(b.z, 0), 0), q3 = texelFetch(uPose, ivec2(b.w, 0), 0);
  vec4 t0 = texelFetch(uPose, ivec2(b.x, 1), 0), t1 = texelFetch(uPose, ivec2(b.y, 1), 0), t2 = texelFetch(uPose, ivec2(b.z, 1), 0), t3 = texelFetch(uPose, ivec2(b.w, 1), 0);
  vec3 plain = (turn(q0, p) + t0.xyz) * w.x + (turn(q1, p) + t1.xyz) * w.y + (turn(q2, p) + t2.xyz) * w.z + (turn(q3, p) + t3.xyz) * w.w;
  vec4 s = vec4(w.x, w.y * (dot(q0, q1) < 0. ? -1. : 1.), w.z * (dot(q0, q2) < 0. ? -1. : 1.), w.w * (dot(q0, q3) < 0. ? -1. : 1.));
  vec4 r = q0 * s.x + q1 * s.y + q2 * s.z + q3 * s.w;
  vec4 d = .5 * (s.x * vec4(q0.w * t0.xyz + cross(t0.xyz, q0.xyz), -dot(t0.xyz, q0.xyz)) + s.y * vec4(q1.w * t1.xyz + cross(t1.xyz, q1.xyz), -dot(t1.xyz, q1.xyz)) + s.z * vec4(q2.w * t2.xyz + cross(t2.xyz, q2.xyz), -dot(t2.xyz, q2.xyz)) + s.w * vec4(q3.w * t3.xyz + cross(t3.xyz, q3.xyz), -dot(t3.xyz, q3.xyz)));
  float l = 1. / max(length(r), 1e-5); r *= l; d *= l;
  vec3 dual = turn(r, p) + 2. * (r.w * d.xyz - d.w * r.xyz + cross(r.xyz, d.xyz));
  p = mix(plain, dual, uDqs); n = turn(r, n);
  p += flesh.y * (texelFetch(uPose, ivec2(b.x, 2), 0).xyz * w.x + texelFetch(uPose, ivec2(b.y, 2), 0).xyz * w.y + texelFetch(uPose, ivec2(b.z, 2), 0).xyz * w.z + texelFetch(uPose, ivec2(b.w, 2), 0).xyz * w.w);
  vec3 bent = vec3(0.);
  for (int i = 0; i < 3; i++) {
    float a = uWaveAt[i].w * flesh.y; if (a < 1e-5) continue;
    vec3 v = still - uWaveAt[i].xyz;                  // measured on the resting body, so that it runs along the skin and never jumps over to an arm
    float far = length(v), t = uWaveGo[i].x, x = (far - t * uWaveGo[i].y) / uWaveGo[i].z, fall = a * exp(-far / uWaveGo[i].w) * exp(-t * 4.2), pack = exp(-x * x * .55), ph = 6.2832 * x;
    float press = a * 1.6 * exp(-far * far / (.006 + t * .02)) * exp(-t * 16.);
    p += n * fall * cos(ph) * pack + turn(r, uWaveDir[i].xyz) * press;
    bent += turn(r, v) / max(far, .01) * fall * pack * (sin(ph) * 6.2832 + cos(ph) * 1.1 * x) / uWaveGo[i].z;
  }
  n = normalize(n + bent - n * dot(n, bent));
  vFlesh = vec4(flesh.x, work, flesh.z, dot(vec4(t0.w, t1.w, t2.w, t3.w), w));
}`

export const VERTEX = /* glsl */`
#define STANDARD
varying vec3 vViewPosition, vRest, vRestN, vWorldAt; varying vec2 vMap;
#ifdef EYES
varying vec3 vBall, vBallV;
#endif
#include <common>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <shadowmap_pars_vertex>
#include <clipping_planes_pars_vertex>
${MOVE}
//VTOP
void main() {
  #include <color_vertex>
  vec3 objectNormal = normal, transformed = position;
  #include <morphnormal_vertex>
  #include <morphtarget_vertex>
  objectNormal = normalize(objectNormal); vRest = position; vRestN = normal; vMap = uv;
  move(transformed, objectNormal);
  //VERTEX
  #ifdef EYES
  { vec4 q = texelFetch(uPose, ivec2(int(skinIndex.x + .5), 0), 0); vBall = normal; vBallV = turn(vec4(-q.xyz, q.w), (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz - transformed); }
  #endif
  #include <defaultnormal_vertex>
  #include <normal_vertex>
  #include <project_vertex>
  #include <clipping_planes_vertex>
  vViewPosition = -mvPosition.xyz;
  vec4 worldPosition = modelMatrix * vec4(transformed, 1.); vWorldAt = worldPosition.xyz;
  #include <shadowmap_vertex>
  #include <fog_vertex>
}`

// ---- the light: every lamp of the stage, crisp own shadows for the key light, the baked light around the chest, up to four flashes
const LAMPS = /* glsl */`
uniform int uKeyDir, uKeySpot; uniform float uSkip[4];
#ifndef LOW
uniform highp sampler2DShadow tOwn; uniform highp sampler2D tOwnFar; uniform mat4 uOwn; uniform vec4 uOwnK;   // size of a texel, metres of depth, how soft per metre, on
#endif
uniform highp sampler3D streetDirection, streetColor; uniform vec3 gridOrigin, gridSpacing, gridCounts; uniform vec4 uField;   // on, share of the plain sky light, share of the mirrored room, gain
uniform vec4 uFlashAt[4]; uniform vec3 uFlashCol[4];
uniform vec4 uRim[2]; uniform vec3 uRimCol[2];
const vec2 DISK[16] = vec2[16](vec2(.0, .177), vec2(-.226, .207), vec2(.034, -.394), vec2(.285, .371), vec2(-.522, -.092), vec2(.494, -.315), vec2(-.166, .615), vec2(-.316, -.608), vec2(.689, .248), vec2(-.711, .294), vec2(.343, -.733), vec2(.253, .809), vec2(-.762, -.443), vec2(.897, -.197), vec2(-.548, .779), vec2(-.127, -.976));
// x: sharp, y: wide (for red light that creeps under the skin), z: metres of flesh between the lamp and here
vec3 ownShadow(vec3 at, vec3 n, float nl) {
  #ifdef LOW
  return vec3(1., 1., 9.);
  #else
  vec4 c = uOwn * vec4(at + n * (.0012 + .004 * (1. - nl)), 1.); vec3 p = c.xyz; bool on = uOwnK.w > .5 && all(greaterThan(p, vec3(0.))) && all(lessThan(p, vec3(1.)));
  vec2 cell = floor(gl_FragCoord.xy * .5), four = floor(gl_FragCoord.xy) - cell * 2., sw = vec2(1.); float a = (fract(52.9829189 * fract(dot(cell, vec2(.06711056, .00583715)))) + four.x * .25 + four.y * .125) * 6.2832, hit = 0., sum = 0., t = uOwnK.x, gap = 0.; mat2 r = mat2(cos(a), sin(a), -sin(a), cos(a));
  if (on) for (int i = 0; i < 16; i += 2) { float d = textureLod(tOwnFar, p.xy + r * DISK[i] * t * 34., 0.).r; if (d < p.z - .0006) { sum += d; hit++; } }
  if (hit > .5) {
    gap = (p.z - sum / hit) * uOwnK.y; float near = clamp(gap * uOwnK.z, 1.1 * t, 34. * t), z = p.z - .0010 / uOwnK.y; sw = vec2(0.);
    for (int i = 0; i < 16; i++) { vec2 o = r * DISK[i]; sw += vec2(textureLod(tOwn, vec3(p.xy + o * near, z), 0.), textureLod(tOwn, vec3(p.xy + o * (near + .0042 * uOwnK.x * 2048. * .55), z), 0.)); }
    sw /= 16.;
  }
  sw -= dFdx(sw) * (four.x - .5); sw -= dFdy(sw) * (four.y - .5);      // four neighbouring pixels share what they saw
  return vec3(clamp(sw, 0., 1.), on ? gap : 9.);
  #endif
}
// the baked light of the hall at this place (probes of the kit: one main way with its brightness, a colour, and the light from everywhere). soft: how far each colour creeps round the edge
vec3 around(vec3 wn, vec3 soft) {
  if (uField.x < .5) return vec3(0.);
  vec3 uvw = clamp(((vWorldAt - gridOrigin) / gridSpacing + .5) / gridCounts, vec3(0.), vec3(1.)); vec4 way = texture(streetDirection, uvw), e = texture(streetColor, uvw); vec3 lean = max((vec3(dot(wn, way.xyz * 2. - 1.)) + soft) / (1. + soft), vec3(0.));
  return PI * uField.w * (e.a + .23 * lean * way.w * 2. * e.rgb / max(dot(e.rgb, vec3(.2126, .7152, .0722)), .015));
}
`
const EACH_LAMP = /* glsl */`
  { IncidentLight directLight; float far; vec3 own;
  #if NUM_DIR_LIGHTS > 0
  DirectionalLight directionalLight;
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  DirectionalLightShadow dls;
  #endif
  #pragma unroll_loop_start
  for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
    directionalLight = directionalLights[ i ]; getDirectionalLightInfo( directionalLight, directLight ); far = 1.; own = vec3(1., 1., 9.);
    #if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
    dls = directionalLightShadows[ i ]; far = receiveShadow ? getShadow( directionalShadowMap[ i ], dls.shadowMapSize, dls.shadowIntensity, dls.shadowBias, dls.shadowRadius, vDirectionalShadowCoord[ i ] - ( uKeyDir == UNROLLED_LOOP_INDEX ? vec4( 0., 0., uSkip[ 0 ], 0. ) : vec4( 0. ) ) ) : 1.;
    #endif
    if ( uKeyDir == UNROLLED_LOOP_INDEX ) { own = ownShadow( vWorldAt, inverseTransformDirection( S.N0, viewMatrix ), saturate( dot( S.N0, directLight.direction ) ) ); dbg = vec3( own.x, far, own.z ); }
    shine( S, directLight.direction, directLight.color, far, own );
  }
  #pragma unroll_loop_end
  #endif
  #if NUM_SPOT_LIGHTS > 0
  SpotLight spotLight;
  #if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
  SpotLightShadow sls;
  #endif
  #pragma unroll_loop_start
  for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
    spotLight = spotLights[ i ]; getSpotLightInfo( spotLight, S.P, directLight ); far = 1.; own = vec3(1., 1., 9.);
    if ( directLight.visible ) {
      #if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
      sls = spotLightShadows[ i ]; far = receiveShadow ? getShadow( spotShadowMap[ i ], sls.shadowMapSize, sls.shadowIntensity, sls.shadowBias, sls.shadowRadius, vSpotLightCoord[ i ] - ( uKeySpot == UNROLLED_LOOP_INDEX ? vec4( 0., 0., uSkip[ 1 ] * vSpotLightCoord[ i ].w, 0. ) : vec4( 0. ) ) ) : 1.;
      #endif
      if ( uKeySpot == UNROLLED_LOOP_INDEX ) own = ownShadow( vWorldAt, inverseTransformDirection( S.N0, viewMatrix ), saturate( dot( S.N0, directLight.direction ) ) );
      shine( S, directLight.direction, directLight.color, far, own );
    }
  }
  #pragma unroll_loop_end
  #endif
  #if NUM_POINT_LIGHTS > 0
  PointLight pointLight;
  #pragma unroll_loop_start
  for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
    pointLight = pointLights[ i ]; getPointLightInfo( pointLight, S.P, directLight ); far = 1.; own = vec3(1., 1., 9.);
    if ( directLight.visible ) shine( S, directLight.direction, directLight.color, far, own );
  }
  #pragma unroll_loop_end
  #endif
  for (int i = 0; i < 4; i++) if (uFlashAt[i].w > 0.) { vec3 v = (viewMatrix * vec4(uFlashAt[i].xyz, 1.)).xyz - S.P; float d2 = dot(v, v), r = uFlashAt[i].w, k = saturate(1. - d2 * d2 / (r * r * r * r)); if (k > 0.) shine(S, v / sqrt(d2), uFlashCol[i] * k * k / (d2 + .02), 1., vec3(1., 1., 9.)); }
  #ifndef LOW
  for (int i = 0; i < 2; i++) if (uRim[i].w > 0.) { vec3 l = normalize(uRim[i].xyz); float edge = pow(1. - saturate(dot(S.N0, S.V)), 1.5); shine(S, l, uRimCol[i] * uRim[i].w * edge * (.25 + .75 * S.ao) * smoothstep(-.6, .5, dot(S.N0, l)), 1., vec3(1., 1., 9.)); }
  #endif
  }`

const TOOLS = /* glsl */`
uniform highp sampler2DArray tDetail;
#define FACE 0.
#define BODY 1.
#define SWEAT 2.
#define GRUNGE 3.
#define STRANDS 4.
struct Surf { vec3 P, V, N0, N, col, f0; float rough, metal, ao, cav, thin, curve, wet, film; vec3 Nw, T; float k1, k2, drop; };          // drop: how sharp the shine of the water on top is
vec3 dbg = vec3(0.), lightD = vec3(0.), lightS = vec3(0.);            // what comes back: through the material, and off its surface
mat3 grad; vec3 gu, gv;                               // on the skin: which way the three axes of the resting body run, and which way the picture runs
vec3 restX, restY;                                   // how the resting body runs from pixel to pixel, taken once outside of every branch
void frames(vec3 N) {
  vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), a = cross(py, N), b = cross(N, px), rx = dFdx(vRest), ry = dFdy(vRest); vec2 ux = dFdx(vMap), uy = dFdy(vMap); float d = dot(px, a); d = abs(d) < 1e-14 ? 1e-14 : d;
  grad = mat3(a * rx.x + b * ry.x, a * rx.y + b * ry.y, a * rx.z + b * ry.z) / d;
  restX = rx; restY = ry; gu = a * ux.x + b * uy.x; gv = a * ux.y + b * uy.y; gu /= max(length(gu), 1e-9); gv /= max(length(gv), 1e-9);
}
vec2 slopeOf(vec2 rg) { vec2 n = rg * 2. - 1.; return n / sqrt(max(.08, 1. - dot(n, n))); }
// a fine tile laid on the resting body from three sides; gives its slope on the skin and its height
float lay(float layer, vec3 at, float size, vec3 w, inout vec3 slope, float amount) {
  float h = 0.; at /= size; vec3 X = restX / size, Y = restY / size;
  if (w.x > .02) { vec3 t = textureGrad(tDetail, vec3(at.z, at.y, layer), X.zy, Y.zy).rgb; vec2 s = slopeOf(t.rg) * w.x * amount; slope += grad[2] * s.x + grad[1] * s.y; h += t.b * w.x; }
  if (w.y > .02) { vec3 t = textureGrad(tDetail, vec3(at.x, at.z, layer), X.xz, Y.xz).rgb; vec2 s = slopeOf(t.rg) * w.y * amount; slope += grad[0] * s.x + grad[2] * s.y; h += t.b * w.y; }
  if (w.z > .02) { vec3 t = textureGrad(tDetail, vec3(at.x, at.y, layer), X.xy, Y.xy).rgb; vec2 s = slopeOf(t.rg) * w.z * amount; slope += grad[0] * s.x + grad[1] * s.y; h += t.b * w.z; }
  return h;
}
vec3 sides(vec3 n) { vec3 w = pow(abs(normalize(n)), vec3(5.)); return w / (w.x + w.y + w.z); }
float ggx(float a, float nh) { float d = nh * nh * (a * a - 1.) + 1.; return a * a / (PI * d * d); }
float vis(float a, float nl, float nv) { float k = a * .5; return .25 / max((nl * (1. - k) + k) * (nv * (1. - k) + k), 1e-3); }
vec3 fres(vec3 f0, float vh) { float f = pow(1. - vh, 5.); return f0 + (1. - f0) * f; }
vec2 envBrdf(float r, float nv) { vec4 q = r * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04); float a = min(q.x * q.x, exp2(-9.28 * nv)) * q.x + q.y; return vec2(-1.04, 1.04) * a + q.zw; }
// a highlight may be bright, but it never burns to a white patch
vec3 soften(vec3 l, float top) { float m = max(l.r, max(l.g, l.b)); return m > .6 ? l * (.6 + top * (1. - exp(-(m - .6) / top))) / m : l; }
float calm(vec3 n, float r) { vec3 x = dFdx(n), y = dFdy(n); return sqrt(clamp(r * r + min(.6 * (dot(x, x) + dot(y, y)), .20), 0., 1.)); }   // no sparkle from detail smaller than a pixel
float hash1(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(hash1(i), hash1(i + vec3(1, 0, 0)), f.x), mix(hash1(i + vec3(0, 1, 0)), hash1(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hash1(i + vec3(0, 0, 1)), hash1(i + vec3(1, 0, 1)), f.x), mix(hash1(i + vec3(0, 1, 1)), hash1(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
`

// ---- how each material answers one lamp
const SHINE = {
  skin: /* glsl */`
uniform sampler2D tScatter;
vec3 passing(float d) { float e = -d * d; return vec3(.233, .455, .649) * exp(e / .0064) + vec3(.100, .336, .344) * exp(e / .0484) + vec3(.118, .198, 0.) * exp(e / .187) + vec3(.113, .007, .007) * exp(e / .567) + vec3(.358, .004, 0.) * exp(e / 1.99) + vec3(.078, 0., 0.) * exp(e / 7.41); }
void shine(Surf S, vec3 L, vec3 C, float far, vec3 own) {
  float n0 = dot(S.N0, L), nl = dot(S.N, L), k = clamp(S.curve * .0078, .02, 1.);
  // red light travels furthest under the skin: it sees a softer surface and a softer shadow
  vec3 n = vec3(mix(n0, nl, .30), mix(n0, nl, .62), mix(n0, nl, .80)) * .5 + .5, d = vec3(texture2D(tScatter, vec2(n.r, k)).r, texture2D(tScatter, vec2(n.g, k)).g, texture2D(tScatter, vec2(n.b, k)).b);
  vec3 lit = vec3(mix(own.x, own.y, .85), mix(own.x, own.y, .32), own.x) * far, micro = mix(vec3(1.), vec3(saturate(nl + 2. * S.ao * S.ao - .5)), vec3(.24, .44, .50));
  lightD += C * d * lit * micro;
  // light that comes out of ears, nostrils and fingers from behind
  float flesh = mix(7., .70, S.thin * S.thin), deep = own.z < 8. ? max(own.z * 130., .35) : flesh; vec3 t = passing(min(deep, flesh)) * saturate(.06 - n0) * smoothstep(0., .004, own.z); lightD += C * t * far * mix(.30, 1., S.thin) * 1.7;
  if (n0 <= -.1) return;
  vec3 H = normalize(L + S.V); float nv = saturate(dot(S.N, S.V)) + .02, nh = saturate(dot(S.N, H)), vh = saturate(dot(S.V, H)), nls = saturate(nl), a1 = S.k1 * S.k1, a2 = S.k2 * S.k2, f = .028 + .972 * pow(1. - vh, 5.), open = own.x * far * smoothstep(0., .12, n0 + .06);
  float oil = (.58 * ggx(a2, nh) * vis(a2, nls, nv) + .42 * ggx(a1, nh) * vis(a1, nls, nv)) * f * S.cav;
  if (S.film > .01) { float w = saturate(dot(S.Nw, L)), h = saturate(dot(S.Nw, H)); oil = oil * (1. - S.film * .35) + S.film * ggx(S.drop, h) * vis(S.drop, w, saturate(dot(S.Nw, S.V)) + .02) * (.022 + .978 * pow(1. - vh, 5.)) * w / max(nls, .05); }
  lightS += C * min(oil * nls, 40.) * open * S.ao;
  lightS += C * vec3(1., .82, .66) * pow(1. - saturate(dot(S.N0, S.V)), 4.) * saturate(n0 * .5 + .5) * open * .020 * S.ao;      // the finest hairs catch light at the edge
}`,
  solid: /* glsl */`
uniform vec3 uFuzz; uniform float uFuzzR;
void shine(Surf S, vec3 L, vec3 C, float far, vec3 own) {
  float nl = dot(S.N, L), n0 = dot(S.N0, L), lit = own.x * far; if (max(nl, n0) <= -.2) return;
  vec3 H = normalize(L + S.V); float nv = saturate(dot(S.N, S.V)) + .02, nh = saturate(dot(S.N, H)), vh = saturate(dot(S.V, H)), a = S.rough * S.rough, nls = saturate(nl) * smoothstep(-.02, .10, n0), micro = saturate(nl + 2. * S.ao * S.ao - .7);
  #ifdef CLOTH
  float wrap = saturate((nl + .18) / 1.18); lightD += C * mix(wrap * wrap * 1.05, nls, .55) * lit * mix(1., micro, .7) * (1. - S.metal);
  float sh = max(1. - nh * nh, .0078), ia = 1. / (uFuzzR * uFuzzR); lightS += C * uFuzz * (2. + ia) * pow(sh, ia * .5) / (2. * PI) * saturate(1. / (4. * (nls + nv - nls * nv))) * nls * lit * S.ao * (1. - S.wet * .8);
  #else
  lightD += C * nls * lit * mix(1., micro, .6) * (1. - S.metal);
  #endif
  lightS += C * min(ggx(a, nh) * vis(a, nls, nv), 60.) * fres(S.f0, vh) * nls * lit * mix(1., S.ao, .7) * S.cav;
  if (S.film > .01) { float w = saturate(dot(S.Nw, L)), h = saturate(dot(S.Nw, H)); lightS += C * S.film * ggx(S.drop, h) * vis(S.drop, w, saturate(dot(S.Nw, S.V)) + .02) * (.022 + .978 * pow(1. - vh, 5.)) * w * lit; }
}`,
  hair: /* glsl */`
uniform vec3 uTip; float strand = .5;
void shine(Surf S, vec3 L, vec3 C, float far, vec3 own) {
  // two highlights that slide along the strand: a white one near the root side, a coloured one near the tip side, and light through the hair from behind
  vec3 H = normalize(L + S.V); float n0 = dot(S.N0, L), lit = mix(own.x, own.y, .5) * far, j = (strand - .5);
  vec3 t1 = normalize(S.T + S.N * (-.12 + j * .30)), t2 = normalize(S.T + S.N * (.20 + j * .45)); float h1 = dot(t1, H), h2 = dot(t2, H), s1 = sqrt(max(0., 1. - h1 * h1)), s2 = sqrt(max(0., 1. - h2 * h2)), front = smoothstep(-.35, .25, n0);
  float tl = dot(S.T, L), dif = sqrt(max(0., 1. - tl * tl)); lightD += C * mix(saturate(n0 * .6 + .4), dif * saturate(n0 * .5 + .5), .6) * lit * .85;
  lightS += C * (pow(s1, S.k1) * .075 + S.col * pow(s2, S.k2) * .55) * front * lit * S.ao * S.cav;
  float back = pow(saturate(dot(S.V, -L)), 9.) * (1. - .7 * own.z * step(own.z, 1.)); lightS += C * sqrt(S.col + .002) * back * .35 * far * S.thin;
}`,
}

// ---- the pixel
const HEAD = /* glsl */`
#define STANDARD
uniform vec3 diffuse; uniform float opacity;
varying vec3 vViewPosition, vRest, vRestN, vWorldAt; varying vec2 vMap; varying vec4 vFlesh;
#include <common>
#include <packing>
#include <color_pars_fragment>
#include <cube_uv_reflection_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <shadowmap_pars_fragment>
#include <clipping_planes_pars_fragment>
uniform sampler2D tMap, tNormal, tOrm, tMask; uniform vec4 uHas; uniform float uMetre, uBump, uTime, uWet, uSweat; uniform vec3 uColour, uPlain; uniform vec2 uTexel;
`
const TAIL = /* glsl */`
  vec3 wn = inverseTransformDirection(S.N, viewMatrix), amb = vec3(0.), sky = vec3(0.);
  amb += ambientLightColor;
  #if NUM_HEMI_LIGHTS > 0
  #pragma unroll_loop_start
  for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
    amb += getHemisphereLightIrradiance( hemisphereLights[ i ], S.N );
  }
  #pragma unroll_loop_end
  #endif
  #ifdef USE_ENVMAP
  vec3 fromEnv = getIBLIrradiance(S.N); amb = amb * uField.y + fromEnv * uField.z;
  #else
  amb *= uField.y;
  #endif
  #ifdef SKIN
  amb += around(wn, vec3(.24, .09, .05));
  #else
  amb += around(wn, vec3(0.));
  #endif
  #ifdef USE_ENVMAP
  sky = getIBLRadiance(S.V, S.N, S.rough); if (uField.x > .5) sky *= clamp(luminance(amb) / max(luminance(fromEnv), 1e-3), .10, 2.5);      // the room in the shine is as bright as the light at this place
  #else
  sky = amb * .30;
  #endif
`

// Chapters that other files add to every program, as text: top (declarations), cut (first, may discard), hurt (changes the surface S before the light), end (changes the finished colour c),
// vtop and vertex the same for moving a vertex (transformed, objectNormal). kind is skin, eyes, teeth, hair, cloth, leather or metal.
export function bind(glsl, chapters, kind) {
  const all = (name) => chapters.map((c) => { const t = c[name]; return typeof t === 'function' ? t(kind) : t || '' }).filter(Boolean).join('\n')
  return glsl.replace('//VTOP', () => all('vtop')).replace('//VERTEX', () => all('vertex')).replace('//TOP', () => all('top')).replace('//CUT', () => all('cut')).replace('//HURT', () => all('hurt')).replace('//END', () => all('end'))
}

export const FRAGMENT = {
  // ------------------------------------------------------------------ skin
  skin: () => /* glsl */`${HEAD}${LAMPS}${TOOLS}${SHINE.skin}
uniform vec4 uSkin; uniform vec3 uTone;               // pores, veins, redness, freckles; a small shift of the colour
// round spots of many sizes, one at most in every little box
float dots(vec3 p, float many, float share, float size) { p *= many; vec3 c = floor(p), f = p - c - .5; float h = hash1(c + 3.7); vec3 o = (vec3(hash1(c), hash1(c + 7.3), hash1(c + 13.1)) - .5) * (1. - 2. * size); return h > share ? 0. : smoothstep(1., .35, length(f - o) / (size * (.45 + .55 * hash1(c + 21.)))) * (.4 + .6 * hash1(c + 31.)); }
//TOP
void main() {
  vec4 diffuseColor = vec4(1.);                        // the clip plane of the floor mirror writes its soft edge into it
  #include <clipping_planes_fragment>
  if (vFlesh.w > .5) discard;
  //CUT
  Surf S; S.P = -vViewPosition; S.V = normalize(vViewPosition); S.N0 = normalize(vNormal); frames(S.N0);
  vec3 col = (uHas.x > .5 ? texture2D(tMap, vMap).rgb * uColour : uPlain) * uTone, orm = uHas.z > .5 ? texture2D(tOrm, vMap).rgb : vec3(1., .5, 0.), mask = uHas.w > .5 ? texture2D(tMask, vMap).rgb : vec3(.12, .5, 0.);
  float work = vFlesh.y, head = smoothstep(.35, .8, vFlesh.z), near = length(vViewPosition), close = smoothstep(5.5, 1.2, near); vec3 slope = vec3(0.), w3 = sides(vRestN);
  if (uHas.y > .5) { vec2 s = slopeOf(texture2D(tNormal, vMap).xy) * uBump * (1. + .75 * work); slope += gu * s.x - gv * s.y; }
  // veins stand out when the muscle works
  if (uHas.w > .5) { vec2 v = vec2(texture2D(tMask, vMap + vec2(uTexel.x, 0.)).b, texture2D(tMask, vMap + vec2(0., uTexel.y)).b) - mask.b; float k = uSkin.y * (.25 + 1.2 * work) / (uMetre * uTexel.x); slope -= (gu * v.x + gv * v.y) * clamp(k, 0., 6.); col = mix(col, col * vec3(.80, .90, 1.02), mask.b * .35 * (.5 + work)); }
  // pores and fine lines
  float cav = 1.;
  if (close > .01) { float a = uSkin.x * close; vec3 f = vec3(0.); float c = 1.; if (head > .02) c = lay(FACE, vRest, .05, w3, f, head); if (head < .98) { float b = lay(BODY, vRest, .08, w3, f, 1. - head); c = mix(b, c, head); } slope += f * a * .6; cav = mix(1., c, a); }
  // blood close under the skin, uneven colour, never one flat tone
  float spot = noise3(vRest * 38.) * .6 + noise3(vRest * 95.) * .4, wide = noise3(vRest * 9.); col *= mix(vec3(1.), mix(vec3(.93, .97, 1.02), vec3(1.08, .985, .95), wide), .8) * mix(.94, 1.05, spot); col = mix(col, col * vec3(1.10, .84, .80), uSkin.z * work * .45);
  col *= mix(vec3(1.), vec3(.86, .80, .76), (1. - cav) * .75);
  if (close > .1) {                                   // sun spots, tiny veins and small moles, only where the camera can see them
    vec3 p = vRest + (noise3(vRest * 160.) - .5) * .003; float spots = max(dots(p, 230., .34, .42), dots(p + .31, 120., .22, .30)) * smoothstep(.38, .75, noise3(vRest * 17. + 4.)), red = smoothstep(.60, .85, noise3(vRest * 150. + 9.)) * smoothstep(.45, .75, noise3(vRest * 17.)), mole = dots(p + .77, 13., .16, .035);
    col *= 1. - close * uSkin.w * (1. - .45 * head) * (vec3(.09, .16, .20) * spots + vec3(.0, .07, .06) * red + vec3(.45, .58, .64) * mole);
  }
  float ao = orm.r; ao *= mix(1., .80, work * (1. - ao)); 
  S.wet = saturate(uWet); S.film = 0.; float sweat = saturate(uSweat * (.35 + 1.1 * mask.g) + uWet);
  vec3 N = normalize(S.N0 + slope); S.Nw = N; S.rough = clamp(mix(orm.g, orm.g * .55 + .08, sweat * .8), .16, .9); S.rough = mix(S.rough, S.rough * 1.12, 1. - cav);
  if (sweat > .02 && near < 9.) {                     // beads and runs on top of a thin film
    vec3 f = vec3(0.); float h = lay(SWEAT, vRest + vec3(0., uTime * .004 * sweat, 0.), .12, w3, f, 1.), on = smoothstep(1. - sweat * .92, 1. - sweat * .92 + .10, h) * smoothstep(0., .1, sweat);
    S.Nw = normalize(mix(N, S.N0, .55 * sweat) + f * 1.1 * on * smoothstep(9., 2., near)); S.film = max(on, smoothstep(.25, 1., sweat) * .55); col *= 1. - .16 * smoothstep(.2, 1., sweat);
  }
  S.N = N; S.ao = ao; S.cav = mix(1., cav, .75); S.thin = mask.r; S.curve = vFlesh.x; S.col = col; S.metal = 0.; S.f0 = vec3(.028); S.T = vec3(0.);
  //HURT
  S.rough = calm(S.N, S.rough); S.drop = calm(S.Nw, .17); S.drop *= S.drop; S.k1 = clamp(S.rough * .62, .12, 1.); S.k2 = clamp(S.rough * 1.18, .2, 1.);
  ${EACH_LAMP}
  ${TAIL}
  float nv = saturate(dot(S.N, S.V)); vec3 dark = max(vec3(S.ao), ((S.ao * (2.0404 * S.col - .3324) + (-4.7951 * S.col + .6417)) * S.ao + (2.7552 * S.col + .6903)) * S.ao); dark = pow(clamp(dark, 0., 1.), vec3(.85, .98, 1.04)); vec2 eb = envBrdf(S.rough, nv);
  float so = saturate(pow(nv + S.ao, exp2(-16. * S.rough - 1.)) - 1. + S.ao); lightD += amb * dark; lightS += sky * (.028 * eb.x + eb.y) * so * S.cav;
  #ifdef USE_ENVMAP
  if (S.film > .01) lightS += getIBLRadiance(S.V, S.Nw, .16) * (.022 + .5 * pow(1. - saturate(dot(S.Nw, S.V)), 5.)) * S.film * so;
  #endif
  vec3 c = S.col * RECIPROCAL_PI * lightD + soften(lightS, 1.1);
  //END
  gl_FragColor = vec4(c, diffuseColor.a);
  #include <fog_fragment>
}`,

  // ------------------------------------------------------------------ cloth, leather, metal, teeth
  solid: () => /* glsl */`${HEAD}${LAMPS}${TOOLS}${SHINE.solid}
uniform vec4 uFine;                                   // layer, size of a tile in metres, depth, how much it colours
//TOP
void main() {
  vec4 diffuseColor = vec4(1.);                        // the clip plane of the floor mirror writes its soft edge into it
  #include <clipping_planes_fragment>
  if (vFlesh.w > .5) discard;
  //CUT
  float side = gl_FrontFacing ? 1. : -1.; Surf S; S.P = -vViewPosition; S.V = normalize(vViewPosition); S.N0 = normalize(vNormal) * side; frames(S.N0);
  vec4 tex = uHas.x > .5 ? texture2D(tMap, vMap) : vec4(uPlain, 1.); if (tex.a < .4) discard; vec3 col = tex.rgb * (uHas.x > .5 ? uColour : vec3(1.)), orm = uHas.z > .5 ? texture2D(tOrm, vMap).rgb : uPlainOrm; vec3 slope = vec3(0.); float near = length(vViewPosition), close = smoothstep(7., 1.5, near), h = .5;
  if (uHas.y > .5) { vec2 s = slopeOf(texture2D(tNormal, vMap).xy) * uBump; slope += gu * s.x - gv * s.y; }
  if (uFine.z > 0.) { vec2 u = vMap * uMetre / uFine.y; vec3 t = texture(tDetail, vec3(u, uFine.x)).rgb; vec2 s = slopeOf(t.rg) * uFine.z * close; slope += gu * s.x + gv * s.y; h = mix(.6, t.b, close); }
  S.wet = saturate(uWet); S.ao = orm.r; S.metal = orm.b; S.rough = orm.g; S.thin = 0.; S.curve = 0.; S.film = 0.; S.k1 = S.k2 = 0.; S.T = vec3(0.);
  col *= mix(1., .55 + .75 * h, uFine.w); S.cav = mix(1., smoothstep(-.1, .7, h), uFine.w * .8);
  #ifdef METAL
  S.rough = clamp(S.rough * mix(1.5, .62, h), .12, 1.); 
  #endif
  #ifdef CLOTH
  col *= mix(1., .42, S.wet * .85); S.rough = mix(S.rough, .32, S.wet * .7); S.film = S.wet * .25;
  #endif
  #ifdef LEATHER
  col *= mix(1., .62, S.wet * .7); S.rough = mix(clamp(S.rough * mix(1.22, .82, h), .2, 1.), .22, S.wet * .7); S.film = S.wet * .4;
  #endif
  #ifdef TEETH
  S.ao *= uMouth; S.film = .6; 
  #endif
  S.N = normalize(S.N0 + slope); S.Nw = normalize(S.N0 + slope * .35); S.col = col; S.f0 = mix(vec3(.04), col, S.metal);
  //HURT
  S.rough = calm(S.N, S.rough); S.drop = calm(S.Nw, .15); S.drop *= S.drop;
  ${EACH_LAMP}
  ${TAIL}
  float nv = saturate(dot(S.N, S.V)); vec2 eb = envBrdf(S.rough, nv); float so = saturate(pow(nv + S.ao, exp2(-16. * S.rough - 1.)) - 1. + S.ao);
  lightD += amb * S.ao * (1. - S.metal); lightS += sky * (S.f0 * eb.x + eb.y) * so * S.cav;
  #ifdef CLOTH
  lightS += amb * uFuzz * .22 * pow(1. - nv, 3.) * S.ao * (1. - S.wet);
  #endif
  vec3 c = S.col * RECIPROCAL_PI * lightD + soften(lightS, mix(1.1, 2.6, S.metal));
  //END
  gl_FragColor = vec4(c, diffuseColor.a);
  #include <fog_fragment>
}`.replace('uniform vec4 uFine;', 'uniform vec4 uFine; uniform vec3 uPlainOrm; uniform float uMouth;'),

  // ------------------------------------------------------------------ hair
  hair: () => /* glsl */`${HEAD}${LAMPS}${TOOLS}${SHINE.hair}
uniform vec3 uHair;                                   // strands across the picture, softness of the edge, 0
//TOP
void main() {
  vec4 diffuseColor = vec4(1.);                        // the clip plane of the floor mirror writes its soft edge into it
  #include <clipping_planes_fragment>
  if (vFlesh.w > .5) discard;
  //CUT
  float side = gl_FrontFacing ? 1. : -1.; Surf S; S.P = -vViewPosition; S.V = normalize(vViewPosition); S.N0 = normalize(vNormal) * side; frames(S.N0);
  vec4 tex = uHas.x > .5 ? texture2D(tMap, vMap) : vec4(uPlain, 1.); vec3 orm = uHas.z > .5 ? texture2D(tOrm, vMap).rgb : vec3(1., .4, 0.), st = texture(tDetail, vec3(vMap * vec2(uHair.x, 1.), STRANDS)).rgb;
  float a = tex.a; a = saturate((a - .5) / max(fwidth(a), .02) + .5); if (a < .02) discard;
  strand = st.r; vec3 col = tex.rgb * uColour * mix(.62, 1.30, st.r); col = mix(col, col * uTip, smoothstep(.55, 1., vMap.y) * .5);
  vec3 slope = gu * slopeOf(st.xy).y * 0.; if (uHas.y > .5) { vec2 s = slopeOf(texture2D(tNormal, vMap).xy) * uBump; slope += gu * s.x - gv * s.y; }
  S.N = normalize(S.N0 + slope); S.Nw = S.N; S.T = normalize(gv - S.N0 * dot(gv, S.N0)); S.col = col * mix(1., .55, saturate(uWet + uSweat * .5)); S.ao = orm.r * mix(.55, 1., st.g); S.cav = mix(.5, 1., st.g); S.thin = 1. - smoothstep(.0, .9, a) * .4; S.metal = 0.; S.rough = orm.g; S.f0 = vec3(.046); S.film = 0.; S.wet = uWet; S.curve = 0.;
  S.k1 = mix(120., 260., saturate(uWet + uSweat * .4)); S.k2 = 34.;
  //HURT
  ${EACH_LAMP}
  ${TAIL}
  lightD += amb * S.ao; lightS += sky * .10 * S.ao * sqrt(max(0., 1. - pow(dot(S.T, reflect(-S.V, S.N)), 2.)));
  vec3 c = S.col * RECIPROCAL_PI * lightD + lightS;
  //END
  gl_FragColor = vec4(c, a * diffuseColor.a);
  #include <fog_fragment>
}`,

  // ------------------------------------------------------------------ eyes: a clear bulge over a deep iris, veined white, wet all over
  eyes: () => /* glsl */`${HEAD}varying vec3 vBall, vBallV;
${LAMPS}${TOOLS}
uniform vec3 uIris, uIris2; uniform float uPupil, uLid;
void shine(Surf S, vec3 L, vec3 C, float far, vec3 own) {
  float n0 = dot(S.N0, L), lit = own.x * far, w = saturate((n0 + .25) / 1.25); lightD += C * mix(vec3(w), vec3(sqrt(w), w, w), .4) * lit * mix(S.k1, 1., .3);
  vec3 H = normalize(L + S.V); float nl = saturate(dot(S.Nw, L)), nh = saturate(dot(S.Nw, H)), vh = saturate(dot(S.V, H)); lightS += C * min(ggx(.0042, nh) * vis(.02, nl, saturate(dot(S.Nw, S.V)) + .02), 260.) * (.025 + .975 * pow(1. - vh, 5.)) * nl * mix(own.y, 1., .15) * far;
}
//TOP
void main() {
  vec4 diffuseColor = vec4(1.);                        // the clip plane of the floor mirror writes its soft edge into it
  #include <clipping_planes_fragment>
  if (vFlesh.w > .5) discard;
  //CUT
  Surf S; S.P = -vViewPosition; S.V = normalize(vViewPosition); S.N0 = normalize(vNormal); frames(S.N0);
  vec3 b = normalize(vBall), v = normalize(vBallV); float r = length(b.yz), limb = .455, inside = 1. - smoothstep(limb - .045, limb + .02, r);
  // the clear bulge bends the look into the eye: the iris lies deeper than the surface
  vec3 cn = normalize(b + vec3(0., b.yz * .55) * (1. - smoothstep(limb - .06, limb + .10, r))), t = refract(-v, cn, 1. / 1.336); vec3 hit = b * vec3(1.04, 1., 1.) + t * max(0., (b.x * 1.04 - .845) / max(-t.x, .2)); vec2 q = mix(b.yz, hit.yz, inside) / limb; float qr = length(q), an = atan(q.y, q.x);
  float ray = noise3(vec3(cos(an) * 9., sin(an) * 9., qr * 1.6)) * .55 + noise3(vec3(cos(an) * 26., sin(an) * 26., qr * 3.)) * .45, ring = smoothstep(.30, .55, qr) * (1. - smoothstep(.5, .75, qr)), p = uPupil;
  vec3 iris = mix(uIris2, uIris, smoothstep(.25, .8, qr + (ray - .5) * .35)) * (.45 + 1.1 * ray); iris = mix(iris, iris * 1.45 + uIris2 * .25, ring * .5); iris *= 1. - .85 * smoothstep(.78, 1.02, qr); iris *= smoothstep(p - .03, p + .06, qr);
  float veins = smoothstep(.62, .80, noise3(vec3(b.yz * 14., 3.) + noise3(b * 22.) * 1.6)) * smoothstep(.5, .95, r), pink = smoothstep(.45, 1., abs(b.z)) * .55 + smoothstep(.5, .95, abs(b.y)) * .35; vec3 white = mix(vec3(.74, .70, .665), vec3(.70, .42, .36), saturate(pink * .55)); white = mix(white, vec3(.52, .12, .09), veins * .45);
  vec3 col = mix(white, iris, inside * (1. - smoothstep(.96, 1.06, qr)));
  // lids shade the ball, most from above
  float lid = smoothstep(.98, .30, b.y + .16) * smoothstep(-1.0, -.35, b.y - .05) * smoothstep(1., .45, abs(b.z)), depth = mix(1., .55 + .6 * saturate(dot(normalize(q + 1e-4), -vec2(.7, .1)) * qr + .5), inside);
  S.N = S.N0; vec3 nw = S.N0; { vec3 d = cn - b; nw = normalize(S.N0 + (grad[0] * d.x + grad[1] * d.y + grad[2] * d.z)); } S.Nw = nw; S.k1 = depth; S.k2 = 0.; S.col = col; S.ao = mix(.18, 1., lid) * (1. - uLid * .5); S.cav = 1.; S.thin = 0.; S.rough = .06; S.metal = 0.; S.f0 = vec3(.025); S.film = 0.; S.wet = 1.; S.curve = 60.; S.T = vec3(0.);
  //HURT
  ${EACH_LAMP}
  ${TAIL}
  lightD = lightD * S.ao + amb * S.ao * depth; vec3 c = S.col * RECIPROCAL_PI * lightD + lightS * smoothstep(.1, .6, S.ao);
  #ifdef USE_ENVMAP
  c += getIBLRadiance(S.V, S.Nw, .05) * (.025 + .6 * pow(1. - saturate(dot(S.Nw, S.V)), 5.)) * S.ao * S.ao;
  #endif
  //END
  gl_FragColor = vec4(c, diffuseColor.a);
  #include <fog_fragment>
}`,
}
