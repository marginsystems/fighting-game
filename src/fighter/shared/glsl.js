// The drawing programs of a fighter. One way to move a vertex (used by the picture, by shadows and by the damage painter) and one way to light a pixel, with a chapter per material.

// ---- noise with a chance at every corner of a grid, all eight corners in one go: called one by one they made a third of the work for the compiler on Windows
export const NOISE = /* glsl */`
float hash1(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise3(vec3 x) {
  vec3 i = floor(x), f = x - i; f = f * f * (3. - 2. * f); vec2 X = fract(vec2(i.x, i.x + 1.) * .3183099 + .1) * 17., Y = fract(vec2(i.y, i.y + 1.) * .3183099 + .1) * 17., Z = fract(vec2(i.z, i.z + 1.) * .3183099 + .1) * 17.;
  vec4 a = X.xyxy * Y.xxyy, s = X.xyxy + Y.xxyy, m = mix(fract(a * Z.x * (s + Z.x)), fract(a * Z.y * (s + Z.y)), f.z); vec2 n = mix(m.xy, m.zw, f.y); return mix(n.x, n.y, f.x);
}`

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
  #ifndef STILL_FLESH                                 // a cut is measured on the body without its waves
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
  #endif
  vFlesh = vec4(flesh.x, work, flesh.z, dot(vec4(t0.w, t1.w, t2.w, t3.w), w));
}`

export const VERTEX = /* glsl */`
#define STANDARD
varying vec3 vViewPosition, vRest, vRestN, vWorldAt; varying vec2 vMap;
#ifdef EYES
varying vec3 vBall, vBallV, vHead, vHeadV; uniform int uHead;
#endif
#ifdef GROWN
attribute vec4 along, hair; uniform vec2 uPix; varying vec4 vAlong, vHair; varying vec3 vFlow;   // way of the hair + which side of it; half width, hair or undercoat, chance, length
#endif
#include <common>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <shadowmap_pars_vertex>
#include <clipping_planes_pars_vertex>
${MOVE}
#ifdef BALLS
uniform vec4 uBall[2], uLook; uniform float uBulge;   // the eyeballs in the resting head; where their clear front looks and how wide it is (squared); how far it stands out
// lids, lashes and the wet rim lie on the ball and make room for its clear front, however the eyes look and the face moves
void lidded(inout vec3 p) {
  for (int i = 0; i < 2; i++) {
    vec3 d = p - uBall[i].xyz; float l = length(d), on = 1., gap = .00022; if (l > uBall[i].w * 1.35 || l < 1e-4) continue; d /= l;
    #ifdef SKIN
    vec3 o = position - uBall[i].xyz; on = smoothstep(-.10, .25, dot(normal, o) / max(length(o), 1e-4));   // the inner side of a lid stays where it is
    #endif
    #ifdef EYES
    if (uv.x > -.5) continue; gap = mix(.00010, .00002, uv.y);
    #endif
    float x = uBall[i].w + uBulge * max(0., 1. - (2. - 2. * dot(d, uLook.xyz)) / uLook.w) + gap - l; p += d * on * .5 * (x + sqrt(x * x + 3e-8));
  }
}
#endif
//VTOP
void main() {
  #include <color_vertex>
  vec3 objectNormal = normal, transformed = position;
  #include <morphnormal_vertex>
  #include <morphtarget_vertex>
  #ifdef BALLS
  lidded(transformed);
  #endif
  objectNormal = normalize(objectNormal); vRest = position; vRestN = normal; vMap = uv;
  move(transformed, objectNormal);
  //VERTEX
  #ifdef EYES
  { vec4 q = texelFetch(uPose, ivec2(int(skinIndex.x + .5), 0), 0), h = texelFetch(uPose, ivec2(uHead, 0), 0); vBall = normal; vec3 to = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz - transformed; vHead = turn(vec4(-h.xyz, h.w), turn(q, normal)); vHeadV = turn(vec4(-h.xyz, h.w), to); vBallV = turn(vec4(-q.xyz, q.w), to); }
  #endif
  #include <defaultnormal_vertex>
  #include <normal_vertex>
  #include <project_vertex>
  #ifdef GROWN
  // a hair is a ribbon that faces the camera, never thinner than a pixel: what is too much then fades
  { vec3 way = (modelViewMatrix * vec4(turn(texelFetch(uPose, ivec2(int(skinIndex.x + .5), 0), 0), along.xyz), 0.)).xyz, to = normalize(mvPosition.xyz); way /= max(length(way), 1e-5); vec3 out_ = cross(way, to); float l = length(out_), w = hair.x * .0005 * uPix.y * (1. + .9 * smoothstep(.00022, .00080, uPix.x * -mvPosition.z)), least = max(w, .55 * uPix.x * -mvPosition.z);
    mvPosition.xyz += out_ / max(l, 1e-3) * along.w * least; gl_Position = projectionMatrix * mvPosition; vAlong = vec4(way, along.w); vFlow = along.xyz; vHair = vec4(w / max(least, 1e-7), hair.y, hair.z, uv.y); }
  #endif
  #include <clipping_planes_vertex>
  vViewPosition = -mvPosition.xyz;
  vec4 worldPosition = modelMatrix * vec4(transformed, 1.); vWorldAt = worldPosition.xyz;
  #include <shadowmap_vertex>
  #include <fog_vertex>
}`

// ---- the fighters' own shadow pictures (lamps.js), for the fighters and for the floor. i: 0 the key light, 1 the molten steel, 2 the light from behind
export const OWN = /* glsl */`
uniform highp sampler2D tOwnFar; uniform mat4 uOwn[3]; uniform vec4 uOwnK[3], uOwnP[3];
#ifdef BLIND                                                                          // a browser that cannot compare with a depth picture (depth.js)
float lit(vec3 p) { return step(p.z, textureLod(tOwnFar, p.xy, 0.).r); }
#else
uniform highp sampler2DShadow tOwn; float lit(vec3 p) { return textureLod(tOwn, p, 0.); }
#endif
const vec2 DISK[16] = vec2[16](vec2(.0, .177), vec2(-.226, .207), vec2(.034, -.394), vec2(.285, .371), vec2(-.522, -.092), vec2(.494, -.315), vec2(-.166, .615), vec2(-.316, -.608), vec2(.689, .248), vec2(-.711, .294), vec2(.343, -.733), vec2(.253, .809), vec2(-.762, -.443), vec2(.897, -.197), vec2(-.548, .779), vec2(-.127, -.976));
float away(int i, float z) { vec4 P = uOwnP[i]; return P.x > 0. ? P.x * P.y / (P.y - z * (P.y - P.x)) : z * uOwnK[i].y; }                  // metres from the lamp's camera
float slack(int i, float z, float m) { vec4 P = uOwnP[i]; if (P.x <= 0.) return m / uOwnK[i].y; float d = away(i, z); return m * P.x * P.y / ((P.y - P.x) * d * d); }      // m metres in the steps of its depth
vec2 pick(int i, vec2 q) { return vec2((clamp(q.x, .001, .999) + float(i)) / 3., q.y); }
`
// ---- the light: every lamp of the stage, crisp own shadows for the key light and the steel, the baked light field, up to four flashes
const LAMPS = /* glsl */`
uniform int uKeyDir, uKeySpot, uBackDir;
#ifndef LOW
${OWN}
#endif
// the light field of the hall: six sides at every point, cold and hot light one behind the other in depth. A fine volume over the fight, a wide one around it
uniform highp sampler3D tField, tHall; uniform vec3 uFieldAt[2], uFieldStep[2], uFieldN[2]; uniform vec2 uWarm; uniform vec4 uField;   // strength of cold and hot. on, share of the plain sky light, share of the mirrored room, gain
uniform vec4 uFlashAt[4]; uniform vec3 uFlashCol[4];
uniform vec4 uRim[2]; uniform vec3 uRimCol[2]; vec4 fromBack = vec4(0.), fromPour = vec4(0.); vec3 backCol = vec3(0.), pourCol = vec3(0.);          // where the lamp from behind and the molten steel shine from, w: how much of them gets here past the body, and their colours
bool wanted = true;          // no: none of these four pixels can show the shadow of this lamp, so nothing is looked up
// x: sharp, y: wide (for red light that creeps under the skin), z: metres of flesh between the lamp and here
vec3 ownShadow(int i, vec3 at, vec3 n, float nl) {
  #ifdef LOW
  return vec3(1., 1., 9.);
  #else
  vec4 K = uOwnK[i], c = uOwn[i] * vec4(at + n * (.0012 + .004 * (1. - nl)), 1.); vec3 p = c.xyz / c.w; bool on = wanted && K.w > .5 && all(greaterThan(p, vec3(0.))) && all(lessThan(p, vec3(1.))); vec2 shape = vec2(1., uOwnP[i].z);
  vec2 four = mod(floor(gl_FragCoord.xy), 2.), sw = vec2(1.), q = vec2(0.); float a = (four.x * .25 + four.y * .125) * 6.2832 + .4, t = K.x, gap = 0., w = 0.; mat2 r = mat2(cos(a), sin(a), -sin(a), cos(a));
  // four neighbouring pixels look for what stands in the way together, each in directions of its own. Nothing here is random, so there is no grain
  if (on) { float e = slack(i, p.z, .0036); for (int k = 0; k < 16; k += 2) { float d = textureLod(tOwnFar, pick(i, p.xy + r * DISK[k] * shape * t * 34.), 0.).r; if (d < p.z - e) q += vec2(away(i, d), 1.); } }
  q -= dFdx(q) * (four.x - .5); q -= dFdy(q) * (four.y - .5);
  if (on && q.y > .1) {
    gap = max(away(i, p.z) - q.x / q.y, 0.); float near = clamp(gap * K.z, 1.1 * t, 34. * t), z = p.z - slack(i, p.z, .0010), wide = near + .0042 * K.z / .042 * .9; sw = vec2(0.); w = smoothstep(3., 8., near / t);
    for (int k = 0; k < 16; k++) { vec2 o = r * DISK[k] * shape; sw += vec2(lit(vec3(pick(i, p.xy + o * near), z)), lit(vec3(pick(i, p.xy + o * wide), z))); }
    sw /= 16.;
  }
  // in a wide soft edge the four also share what they saw. A hard edge keeps every pixel of its own
  vec2 all_ = sw; all_ -= dFdx(all_) * (four.x - .5); all_ -= dFdy(all_) * (four.y - .5); sw = mix(sw, all_, vec2(w, max(w, .6)));
  return vec3(clamp(sw, 0., 1.), on ? gap : 9.);
  #endif
}
vec3 sides(highp sampler3D t, vec3 cell, vec3 n, vec3 many) {
  vec3 w = n * n, q = (clamp(cell, vec3(0.), many - 1.) + .5) / many, s = (vec3(n.x < 0. ? 1. : 0., n.y < 0. ? 3. : 2., n.z < 0. ? 5. : 4.) + q.z) / 12.;
  return (texture(t, vec3(q.xy, s.x)).rgb * w.x + texture(t, vec3(q.xy, s.y)).rgb * w.y + texture(t, vec3(q.xy, s.z)).rgb * w.z) * uWarm.x + (texture(t, vec3(q.xy, s.x + .5)).rgb * w.x + texture(t, vec3(q.xy, s.y + .5)).rgb * w.y + texture(t, vec3(q.xy, s.z + .5)).rgb * w.z) * uWarm.y;
}
// what arrives here on a surface that looks along n
vec3 arrives(vec3 n) {
  vec3 a = (vWorldAt - uFieldAt[0]) / uFieldStep[0], q = min(a, uFieldN[0] - 1. - a), c = vec3(0.); float k = clamp(min(q.x, min(q.y, q.z)) + 1., 0., 1.);
  if (k > 0.) c = sides(tField, a, n, uFieldN[0]) * k; if (k < 1.) c += sides(tHall, (vWorldAt - uFieldAt[1]) / uFieldStep[1], n, uFieldN[1]) * (1. - k); return c * PI * uField.w;
}
// soft: how far each colour creeps round the edge
vec3 around(vec3 wn, vec3 soft) {
  if (uField.x < .5) return vec3(0.); vec3 c = arrives(wn); if (soft.r > 0.) c = mix(c, .5 * (c + arrives(-wn)), soft); return c;
}
`
// Every lamp goes through one loop, so that the own shadow and the answer of the material stand in the program once. With a copy for each lamp the driver needed half as long again to build it.
// Nothing in the loop may read a picture with a level it finds by itself: neighbouring pixels can see different lamps
const EACH_LAMP = /* glsl */`
  { IncidentLight lamp; vec3 wN = inverseTransformDirection( S.N0, viewMatrix ); vec4 hallDir = vec4( 1. ), hallSpot = vec4( 1. );          // hall: what the big shadow pictures of the stage let through, for the first lamps of a kind
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  DirectionalLightShadow dls;
  #pragma unroll_loop_start
  for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
    dls = directionalLightShadows[ i ]; hallDir[ i ] = receiveShadow ? getShadow( directionalShadowMap[ i ], dls.shadowMapSize, dls.shadowIntensity, dls.shadowBias, dls.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.;
  }
  #pragma unroll_loop_end
  #endif
  #if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
  SpotLightShadow sls;
  #pragma unroll_loop_start
  for ( int i = 0; i < NUM_SPOT_LIGHT_SHADOWS; i ++ ) {
    sls = spotLightShadows[ i ]; hallSpot[ i ] = receiveShadow ? getShadow( spotShadowMap[ i ], sls.shadowMapSize, sls.shadowIntensity, sls.shadowBias, sls.shadowRadius, vSpotLightCoord[ i ] ) : 1.;
  }
  #pragma unroll_loop_end
  #endif
  // the lamps of the stage by kind, then four flashes, then two soft lamps from behind
  const int SPOTS = NUM_DIR_LIGHTS, POINTS = SPOTS + NUM_SPOT_LIGHTS, FLASHES = POINTS + NUM_POINT_LIGHTS, RIMS = FLASHES + 4;
  #ifdef LOW
  const int LAMPS_ = RIMS;
  #else
  const int LAMPS_ = RIMS + 2;
  #endif
  for ( int i = 0; i < LAMPS_; i ++ ) {
    float far = 1.; vec3 own = vec3( 1., 1., 9. ); int who = -1; lamp.visible = true;          // who: which of the own shadows belongs to it
    #if NUM_DIR_LIGHTS > 0
    if ( i < SPOTS ) { getDirectionalLightInfo( directionalLights[ i ], lamp ); if ( i < NUM_DIR_LIGHT_SHADOWS ) far = hallDir[ min( i, 3 ) ]; who = i == uBackDir ? 2 : i == uKeyDir ? 0 : -1; }
    #endif
    #if NUM_SPOT_LIGHTS > 0
    if ( i >= SPOTS && i < POINTS ) { int k = i - SPOTS; getSpotLightInfo( spotLights[ k ], S.P, lamp ); if ( k < NUM_SPOT_LIGHT_SHADOWS ) far = hallSpot[ min( k, 3 ) ]; if ( k == uKeySpot ) who = 1; }
    #endif
    #if NUM_POINT_LIGHTS > 0
    if ( i >= POINTS && i < FLASHES ) getPointLightInfo( pointLights[ i - POINTS ], S.P, lamp );
    #endif
    if ( i >= FLASHES && i < RIMS ) { vec4 F = uFlashAt[ i - FLASHES ]; vec3 v = ( viewMatrix * vec4( F.xyz, 1. ) ).xyz - S.P; float d2 = dot( v, v ), k = saturate( 1. - d2 * d2 / max( F.w * F.w * F.w * F.w, 1e-9 ) ); lamp.visible = F.w > 0. && k > 0.; lamp.direction = v / sqrt( max( d2, 1e-6 ) ); lamp.color = uFlashCol[ i - FLASHES ] * k * k / ( d2 + .02 ); }
    #ifndef LOW
    if ( i >= RIMS ) { vec4 R = uRim[ i - RIMS ]; lamp.visible = R.w > 0.; lamp.direction = normalize( R.xyz + 1e-9 ); lamp.color = uRimCol[ i - RIMS ] * R.w * pow( 1. - saturate( dot( S.N0, S.V ) ), 1.5 ) * ( .25 + .75 * S.ao ) * smoothstep( -.6, .5, dot( S.N0, lamp.direction ) ); }
    #endif
    #ifndef LOW
    // where the hall keeps the lamp away, and on a side that looks away from it, nothing arrives with or without a shadow. The four neighbours decide together, because they share what they see
    { bool some = lamp.visible && far > 0.;
      #ifdef TURNED
      some = some && max( dot( S.N0, lamp.direction ), dot( S.N, lamp.direction ) ) > TURNED;
      #endif
      float use = some ? 1. : 0.; use += abs( dFdx( use ) ); use += abs( dFdy( use ) ); wanted = use > 0.; }
    #endif
    if ( who >= 0 ) own = ownShadow( who, vWorldAt, wN, saturate( dot( S.N0, lamp.direction ) ) );
    if ( lamp.visible ) {
      if ( who == 0 ) dbg = vec3( own.x, far, own.z ); else if ( who == 1 ) { fromPour = vec4( lamp.direction, own.x * far ); pourCol = lamp.color; } else if ( who == 2 ) { fromBack = vec4( lamp.direction, own.x * far ); backCol = lamp.color; }
      shine( S, lamp.direction, lamp.color, far, own );
    }
  } }`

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
vec3 sides(vec3 n) { vec3 w = pow(abs(normalize(n + 1e-5)), vec3(5.)); return w / (w.x + w.y + w.z); }
float ggx(float a, float nh) { a = max(a, 2e-3); float d = nh * nh * (a * a - 1.) + 1.; return a * a / (PI * d * d); }
float vis(float a, float nl, float nv) { float k = a * .5; return .25 / max((nl * (1. - k) + k) * (nv * (1. - k) + k), 1e-3); }
vec3 fres(vec3 f0, float vh) { float f = pow(1. - vh, 5.); return f0 + (1. - f0) * f; }
vec2 envBrdf(float r, float nv) { vec4 q = r * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04); float a = min(q.x * q.x, exp2(-9.28 * nv)) * q.x + q.y; return vec2(-1.04, 1.04) * a + q.zw; }
// a highlight may be bright, but it never burns to a white patch
// one broken number would become a black box in the glow: it ends here (max gives its first value back when the second is no number)
vec3 safe(vec3 c) { return min(max(vec3(0.), c), vec3(60.)); }
vec3 soften(vec3 l, float top) { float m = max(l.r, max(l.g, l.b)); return m > .6 ? l * (.6 + top * (1. - exp(-(m - .6) / top))) / m : l; }
float calm(vec3 n, float r) { vec3 x = dFdx(n), y = dFdy(n); return sqrt(clamp(r * r + min(.6 * (dot(x, x) + dot(y, y)), .20), 0., 1.)); }   // no sparkle from detail smaller than a pixel
${NOISE}`

// ---- how each material answers one lamp
const SHINE = {
  skin: /* glsl */`
uniform sampler2D tScatter;
vec3 passing(float d) { float e = -d * d; return vec3(.233, .455, .649) * exp(e / .0064) + vec3(.100, .336, .344) * exp(e / .0484) + vec3(.118, .198, 0.) * exp(e / .187) + vec3(.113, .007, .007) * exp(e / .567) + vec3(.358, .004, 0.) * exp(e / 1.99) + vec3(.078, 0., 0.) * exp(e / 7.41); }
void shine(Surf S, vec3 L, vec3 C, float far, vec3 own) {
  float n0 = dot(S.N0, L), nl = dot(S.N, L), k = clamp(S.curve * .0078, .02, 1.);
  // red light travels furthest under the skin: it sees a softer surface and a softer shadow
  vec3 n = vec3(mix(n0, nl, .30), mix(n0, nl, .62), mix(n0, nl, .80)) * .5 + .5, d = vec3(textureLod(tScatter, vec2(n.r, k), 0.).r, textureLod(tScatter, vec2(n.g, k), 0.).g, textureLod(tScatter, vec2(n.b, k), 0.).b);
  vec3 lit = vec3(mix(own.x, own.y, .85), mix(own.x, own.y, .32), own.x) * far, micro = mix(vec3(1.), vec3(saturate(nl + 2. * S.ao * S.ao - .5)), vec3(.24, .44, .50));
  lightD += C * d * lit * micro;
  // light that comes out of ears, nostrils and fingers from behind
  float flesh = mix(7., .70, S.thin * S.thin), deep = own.z < 8. ? max(own.z * 130., .35) : flesh; vec3 t = passing(min(deep, flesh)) * saturate(.06 - n0) * smoothstep(0., .004, own.z); lightD += C * t * far * mix(.30, 1., S.thin) * 1.7;
  if (n0 <= -.1) return;
  vec3 H = normalize(L + S.V + 1e-5); float nv = saturate(dot(S.N, S.V)) + .02, nh = saturate(dot(S.N, H)), vh = saturate(dot(S.V, H)), nls = saturate(nl), a1 = S.k1 * S.k1, a2 = S.k2 * S.k2, f = .028 + .972 * pow(1. - vh, 5.), open = own.x * far * smoothstep(0., .12, n0 + .06);
  float oil = (.58 * ggx(a2, nh) * vis(a2, nls, nv) + .42 * ggx(a1, nh) * vis(a1, nls, nv)) * f * S.cav;
  if (S.film > .01) { float w = saturate(dot(S.Nw, L)), h = saturate(dot(S.Nw, H)); oil = oil * (1. - S.film * .35) + S.film * ggx(S.drop, h) * vis(S.drop, w, saturate(dot(S.Nw, S.V)) + .02) * (.022 + .978 * pow(1. - vh, 5.)) * w / max(nls, .05); }
  lightS += C * min(oil * nls, 40.) * open * S.ao;
  lightS += C * vec3(1., .82, .66) * pow(1. - saturate(dot(S.N0, S.V)), 4.) * saturate(n0 * .5 + .5) * open * .020 * S.ao;      // the finest hairs catch light at the edge
}`,
  solid: /* glsl */`
#define TURNED -.2          // from here on shine() gives nothing
uniform vec3 uFuzz; uniform float uFuzzR;
void shine(Surf S, vec3 L, vec3 C, float far, vec3 own) {
  #ifdef TEETH
  own.x = mix(own.x, 1., .5 * S.thin);
  #endif
  float nl = dot(S.N, L), n0 = dot(S.N0, L), lit = own.x * far; if (max(nl, n0) <= TURNED) return;
  vec3 H = normalize(L + S.V + 1e-5); float nv = saturate(dot(S.N, S.V)) + .02, nh = saturate(dot(S.N, H)), vh = saturate(dot(S.V, H)), a = S.rough * S.rough, nls = saturate(nl) * smoothstep(-.02, .10, n0), micro = saturate(nl + 2. * S.ao * S.ao - .7);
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
#define TURNED -.40         // where all three ways end, see lightD and front
uniform vec3 uTip; float strand = .5, loose = 1., melt = 0.;      // chance of this hair, 1 = a single hair, less = many that lie close; melt: hairs are thinner than a pixel, so their glints melt into one soft band and nothing sparkles
float lobe(float b, float x) { return exp(-.5 * x * x / (b * b)) / (2.5066 * b); }
void shine(Surf S, vec3 L, vec3 C, float far, vec3 own) {
  // three ways of light: off the surface of a hair (white, shifted to the root), once around inside it (coloured, shifted to the tip), and straight through from behind
  float sl = clamp(dot(S.T, L), -1., 1.), sv = clamp(dot(S.T, S.V), -1., 1.), n0 = dot(S.N0, L), vl = clamp(dot(S.V, L), -1., 1.), cl = sqrt(max(0., 1. - sl * sl)), cv = sqrt(max(0., 1. - sv * sv));
  float ct = max(.3, cos(.5 * (asin(sv) - asin(sl)))), cp = clamp((vl - sl * sv) / max(cl * cv, 1e-3), -1., 1.), ch = sqrt(max(0., .5 + .5 * cp)), x = sl + sv + (strand - .5) * .16 * (1. - melt), b = sqrt(S.k1 * S.k1 + melt * .075), lit = mix(own.x, own.y, .5) * far, front = smoothstep(-.40, .30, n0);
  vec3 k = clamp(S.col, vec3(2e-3), vec3(.95)); float f = .046 + .954 * pow(1. - sqrt(max(0., .5 + .5 * vl)), 5.);
  lightD += C * saturate((n0 + .40) / 1.40) * mix(.5, 1., cl) * lit;
  vec3 off = vec3(min(.25 * lobe(b, x + .07) * ch * f, .12)), round_ = pow(k, vec3(.8 / ct)) * lobe(b * 1.9, x - .13) * exp(min(17. * cp - 16.78, .3)) * .16, into = pow(k, vec3(.55 / ct)) * lobe(b * 1.1, x - .035) * exp(-3.65 * cp - 3.98) * .55;
  vec3 pale = mix(C, vec3(luminance(C)), .5); lightS += ((pale * off + C * round_) * S.cav * min(1., mix(.22, .80, melt) + 1.56 * loose) + C * into * loose) * front * lit * S.ao;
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
  { vec3 f = around(wn, vec3(.17, .09, .06)); amb += mix(vec3(luminance(f)), f, .58); }      // eyes get used to the warm light of a fire, a lens does not: skin in it would look like orange peel
  #else
  amb += around(wn, vec3(0.));
  #endif
  #ifdef USE_ENVMAP
  sky = getIBLRadiance(S.V, S.N, S.rough); if (uField.x > .5) { vec3 back = reflect(-S.V, S.N); sky *= clamp(luminance(arrives(inverseTransformDirection(back, viewMatrix))) / max(luminance(getIBLIrradiance(back)), 1e-3), .06, 3.); }      // the room in the shine is as bright as the light that comes from there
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
uniform vec4 uSock[2];                                // where the eyes lie in the resting face, and how far around them the eye light reaches
// round spots of many sizes, one at most in every little box
float dots(vec3 p, float many, float share, float size) { p *= many; vec3 c = floor(p), f = p - c - .5; float h = hash1(c + 3.7); vec3 o = (vec3(hash1(c), hash1(c + 7.3), hash1(c + 13.1)) - .5) * (1. - 2. * size); return h > share ? 0. : smoothstep(1., .35, length(f - o) / (size * (.45 + .55 * hash1(c + 21.)))) * (.4 + .6 * hash1(c + 31.)); }
//TOP
void main() {
  vec4 diffuseColor = vec4(1.);                        // the clip plane of the floor mirror writes its soft edge into it
  #include <clipping_planes_fragment>
  if (vFlesh.w > .5) discard;
  //CUT
  Surf S; S.P = -vViewPosition; S.V = normalize(vViewPosition); S.N0 = normalize(vNormal + 1e-6); frames(S.N0);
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
  #ifdef LOW
  float ao = orm.r;
  #else
  float ao = mix(1., orm.r, .62);                      // the picture darkens creases once more by itself
  #endif
  ao *= mix(1., .80, work * (1. - ao));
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
  float nv = saturate(dot(S.N, S.V)); vec3 dark = max(vec3(S.ao), ((S.ao * (2.0404 * S.col - .3324) + (-4.7951 * S.col + .6417)) * S.ao + (2.7552 * S.col + .6903)) * S.ao); dark = pow(clamp(dark, 0., 1.), vec3(.92, .98, 1.)); vec2 eb = envBrdf(S.rough, nv);
  float so = saturate(pow(nv + S.ao, exp2(-16. * S.rough - 1.)) - 1. + S.ao); lightD += amb * dark; lightS += sky * (.028 * eb.x + eb.y) * so * S.cav;
  #ifndef LOW
  if (head > .5) { vec3 d0 = vRest - uSock[0].xyz, d1 = vRest - uSock[1].xyz; float sock = max(exp(-dot(d0, d0) * uSock[0].w), exp(-dot(d1, d1) * uSock[1].w)); lightD += mix(amb, vec3(luminance(amb)), .4) * sock * (.35 + .65 * nv) * 1.1; }   // the small soft lamp beside the camera that every film close-up has, so that eyes never drown in their sockets
  #endif
  #ifdef USE_ENVMAP
  if (S.film > .01) lightS += getIBLRadiance(S.V, S.Nw, .16) * (.022 + .5 * pow(1. - saturate(dot(S.Nw, S.V)), 5.)) * S.film * so;
  #endif
  vec3 c = S.col * RECIPROCAL_PI * lightD + soften(lightS, 1.1);
  //END
  c = safe(c); gl_FragColor = vec4(c, diffuseColor.a);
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
  float side = gl_FrontFacing ? 1. : -1.; Surf S; S.P = -vViewPosition; S.V = normalize(vViewPosition); S.N0 = normalize(vNormal + 1e-6) * side; frames(S.N0);
  vec4 tex = uHas.x > .5 ? texture2D(tMap, vMap) : vec4(uPlain, 1.); if (tex.a < .4) discard; vec3 col = tex.rgb * (uHas.x > .5 ? uColour : vec3(1.)), orm = uHas.z > .5 ? texture2D(tOrm, vMap).rgb : uPlainOrm;
  #ifdef CALM      // pale scuffs of a picture that is stretched over the fingers would look like fur: grey is held down, dyed parts keep their colour
  { float top = max(col.r, max(col.g, col.b)), grey = 1. - smoothstep(.25, .55, (top - min(col.r, min(col.g, col.b))) / max(top, 1e-4)); col *= mix(1., CALM * (1. + .35 * top / (top + CALM)) / max(top, CALM), grey * smoothstep(CALM * .6, CALM * 1.4, top)); }
  #endif
  vec3 slope = vec3(0.); float near = length(vViewPosition), close = smoothstep(7., 1.5, near), h = .5;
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
  // ivory, a little see-through at the biting edge and where they turn away, darker toward the back of the mouth, wet but no mirror
  { float back = smoothstep(.004, .034, uTooth.x - vRest.x), away = 1. - saturate(dot(S.N0, S.V)), tip = 1. - smoothstep(0., .0022, abs(vRest.y - uTooth.y)); S.ao *= uMouth * mix(1., .30, back); col *= mix(vec3(1.), vec3(.86, .72, .60), back); col = mix(col, vec3(dot(col, vec3(.3, .6, .1))) * vec3(.74, .77, .80), saturate(tip * .55 + away * away * .35)); S.rough = clamp(orm.g, .30, .6); S.film = .5 * (1. - back); S.thin = uMouth * (1. - .75 * back); }
  #endif
  S.N = normalize(S.N0 + slope); S.Nw = normalize(S.N0 + slope * .35); S.col = col; S.f0 = mix(vec3(.04), col, S.metal);
  //HURT
  S.rough = calm(S.N, S.rough); S.drop = calm(S.Nw, .15); S.drop *= S.drop;
  #ifdef TEETH
  S.drop = max(S.drop, .11);                           // spit is a soft shine, no mirror
  #endif
  ${EACH_LAMP}
  ${TAIL}
  float nv = saturate(dot(S.N, S.V)); vec2 eb = envBrdf(S.rough, nv); float so = saturate(pow(nv + S.ao, exp2(-16. * S.rough - 1.)) - 1. + S.ao);
  lightD += amb * S.ao * (1. - S.metal); lightS += sky * (S.f0 * eb.x + eb.y) * so * S.cav;
  #ifdef TEETH
  lightD += amb * vec3(1., .88, .82) * S.thin * 1.4;    // lips and gums throw light on them
  #ifndef LOW
  { float lift = mix(3.2, 1.25, smoothstep(.55, 1., uMouth)); lightD *= lift / (1. + (lift - 1.) * saturate(luminance(lightD) / 2.2)); }   // the picture's own dark creases would swallow them behind narrow lips; in the full light of a lamp they get nothing on top
  #endif
  #endif
  #ifdef CLOTH
  lightS += amb * uFuzz * .22 * pow(1. - nv, 3.) * S.ao * (1. - S.wet);
  #endif
  vec3 c = S.col * RECIPROCAL_PI * lightD + soften(lightS, mix(1.1, 2.6, S.metal));
  //END
  c = safe(c); gl_FragColor = vec4(c, diffuseColor.a);
  #include <fog_fragment>
}`.replace('uniform vec4 uFine;', 'uniform vec4 uFine; uniform vec3 uPlainOrm; uniform float uMouth; uniform vec2 uTooth;'),

  // ------------------------------------------------------------------ stone, the same for every surface (craft.js). No lamps of the hall and no shadows in it, so it is built quickly
  rock: () => /* glsl */`${HEAD}${TOOLS}${SHINE.solid}
uniform vec4 uFine;
//TOP
void main() {
  vec4 diffuseColor = vec4(1.);                        // the clip plane of the floor mirror writes its soft edge into it
  #include <clipping_planes_fragment>
  if (vFlesh.w > .5) discard;
  //CUT
  float side = gl_FrontFacing ? 1. : -1.; Surf S; S.P = -vViewPosition; S.V = normalize(vViewPosition); S.N0 = normalize(vNormal + 1e-6) * side; frames(S.N0);
  vec4 tex = uHas.x > .5 ? texture2D(tMap, vMap) : vec4(uPlain, 1.); if (tex.a < .4) discard; vec3 col = tex.rgb * (uHas.x > .5 ? uColour : vec3(1.)), slope = vec3(0.); float close = smoothstep(7., 1.5, length(vViewPosition)), h = .5;
  if (uHas.y > .5) { vec2 s = slopeOf(texture2D(tNormal, vMap).xy) * uBump; slope += gu * s.x - gv * s.y; }
  if (uFine.z > 0.) { vec2 u = vMap * uMetre / uFine.y; vec3 t = texture(tDetail, vec3(u, uFine.x)).rgb; vec2 s = slopeOf(t.rg) * uFine.z * close; slope += gu * s.x + gv * s.y; h = mix(.6, t.b, close); }
  S.ao = uHas.z > .5 ? texture2D(tOrm, vMap).r : 1.; S.cav = mix(1., smoothstep(-.1, .7, h), uFine.w * .8); S.metal = S.thin = S.curve = S.film = S.wet = S.k1 = S.k2 = 0.; S.drop = .02; S.T = vec3(0.); S.rough = .9; S.f0 = vec3(.034);
  S.N = normalize(S.N0 + slope); S.Nw = S.N0; S.col = col * mix(1., .55 + .75 * h, uFine.w);
  //HURT
  S.rough = calm(S.N, S.rough); vec3 c = vec3(0.);
  //END
  c = safe(c); gl_FragColor = vec4(c, diffuseColor.a);
  #include <fog_fragment>
}`,

  // ------------------------------------------------------------------ hair: single hairs over an undercoat (GROWN, made by hair.js), or cards and shells with a picture
  hair: () => /* glsl */`${HEAD}${LAMPS}${TOOLS}${SHINE.hair}
uniform vec4 uHair; uniform vec2 uGrey;                // strands across the picture, how rough, share of grey hairs, how wild the shades; brightness of a grey picture, how much a single hair shines
#ifdef GROWN
varying vec4 vAlong, vHair; varying vec3 vFlow; uniform vec2 uPix;
#endif
//TOP
void main() {
  vec4 diffuseColor = vec4(1.);                        // the clip plane of the floor mirror writes its soft edge into it
  #include <clipping_planes_fragment>
  if (vFlesh.w > .5) discard;
  //CUT
  float side = gl_FrontFacing ? 1. : -1., a, t, open, n_ = .5; Surf S; S.P = -vViewPosition; S.V = normalize(vViewPosition); S.ao = 1.; vec3 col = uPlain, slope = vec3(0.);
  #ifdef GROWN
  S.N0 = normalize(vNormal + 1e-6); frames(S.N0); t = vHair.w; strand = vHair.z; melt = smoothstep(.00022, .00080, uPix.x * vViewPosition.z); loose = step(.5, vHair.y); vec3 way = vAlong.xyz / max(length(vAlong.xyz), 1e-4);
  if (loose > .5) { a = vHair.x * smoothstep(1.02, .60, t) * smoothstep(-.03, .10, t); open = smoothstep(-.05, .75, t); S.T = way; S.N = normalize(S.N0 + cross(way, S.V) * vAlong.w * .35); }
  else {                                               // the undercoat: hairs too many and too short to draw one by one
    // short strokes along the way the hair lies, in small fields of a few millimetres; they melt into one tone when they get smaller than a pixel
    vec3 f = vFlow / max(length(vFlow), 1e-4), g1 = vRest * 210. + noise3(vRest * 300.), c1 = floor(g1), d1 = g1 - c1 - .5, q = (d1 - f * dot(d1, f) * .86) * 15. + hash1(c1) * 31.; float px = length(fwidth(vRest)) * 3000., far_ = saturate(px * .55 - .15), n = mix(noise3(q), .5, far_), m = mix(noise3(vRest * 130.), .5, .3);
    strand = n; n_ = n; a = saturate(vMap.x * (.80 + .32 * n + .12 * m)); a *= smoothstep(0., .25, vMap.x); open = .30 + .25 * n; S.T = way; S.N = S.N0;
  }
  if (a < .006) discard;
  float grey = mix(step(1. - uHair.z, fract(strand * 13.73)), uHair.z, melt) * loose; col = mix(col * mix(vec3(1.), loose > .5 ? mix(vec3(.45, .43, .42), vec3(1.9, 1.75, 1.6), mix(fract(strand * 7.31), .42, melt * .8)) : vec3(.52 + .30 * n_), uHair.w), vec3(.17, .165, .155), grey); col *= mix(vec3(.75), uTip, t);
  S.cav = mix(.35, 1., open) * uGrey.y; S.ao = mix(.38, 1., open); S.rough = .4;
  #else
  S.N0 = normalize(vNormal + 1e-6) * side; frames(S.N0); vec2 at = vec2(vMap.x * uHair.x, clamp(vMap.y, .01, .99)); vec4 tex = uHas.x > .5 ? texture2D(tMap, vMap) : vec4(1.); vec3 orm = uHas.z > .5 ? texture2D(tOrm, vMap).rgb : vec3(1., .4, 0.), st = texture(tDetail, vec3(at, STRANDS)).rgb;
  a = tex.a; a = saturate((a - .5) / max(fwidth(a), .02) + .5); if (a < .02) discard; t = vMap.y; strand = st.r; open = mix(.35, 1., st.g);
  col = (uHas.x < .5 ? uPlain : uGrey.x > 0. ? uPlain * clamp(luminance(tex.rgb) / uGrey.x, .3, 1.8) : tex.rgb * uColour) * mix(1., mix(.62, 1.35, st.r), uHair.w); col = mix(col, col * uTip, smoothstep(.55, 1., t) * .5);
  if (uHas.y > .5) { vec2 s = slopeOf(texture2D(tNormal, vMap).xy) * uBump; slope = gu * s.x - gv * s.y; }
  S.N = normalize(S.N0 + slope); S.T = gv - S.N * dot(gv, S.N); S.T /= max(length(S.T), 1e-4); loose = 1. - smoothstep(0., .9, a) * .5; S.ao = orm.r * open; S.cav = open; S.rough = orm.g;
  #endif
  float wet = saturate(uWet + uSweat * .5); S.Nw = S.N; S.col = col * mix(1., .55, wet); S.thin = 0.; S.metal = 0.; S.f0 = vec3(.046); S.film = 0.; S.wet = uWet; S.curve = 0.; S.k1 = mix(uHair.y, uHair.y * .6, wet); S.k2 = 0.;
  //HURT
  ${EACH_LAMP}
  ${TAIL}
  float over = dot(S.T, reflect(-S.V, S.N)); lightD += amb * S.ao; lightS += sky * .045 * S.ao * S.cav * sqrt(max(0., 1. - over * over));
  vec3 c = S.col * RECIPROCAL_PI * lightD * S.ao + lightS;
  //END
  c = safe(c); gl_FragColor = vec4(c, a * diffuseColor.a);
  #include <fog_fragment>
}`,

  // ------------------------------------------------------------------ eyes: a clear bulge over a deep iris, a veined warm grey ball, wet all over, and lids that shade it and hold a line of tears
  eyes: () => /* glsl */`${HEAD}varying vec3 vBall, vBallV, vHead, vHeadV;
${LAMPS}${TOOLS}
uniform vec3 uIris, uIris2, uWhite; uniform float uPupil, uLid; uniform vec4 uLids[24]; uniform vec4 uEye;   // lid edges (angles) from the inner to the outer corner; radius in mm, inner corner, outer corner, blood
vec2 eyeQ = vec2(0.); float eyeIn = 0., tear = 0.;
void shine(Surf S, vec3 L, vec3 C, float far, vec3 own) {
  float n0 = dot(S.N0, L), lit = mix(own.x, own.y, .5) * far, w = saturate((n0 + .3) / 1.3); vec2 l = vec2(dot(L, grad[1]), dot(L, grad[2]));
  vec3 pale = mix(C, vec3(luminance(C)), .10 + .35 * eyeIn);   // the colour of an iris must stay readable in tinted light
  // the ball lets red light creep a little; through the bulge a lamp from one side lights the far side of the iris
  lightD += pale * mix(mix(vec3(w), vec3(sqrt(w), w, w * .97), .35), vec3(saturate(n0 + .30) * (.50 + 1.15 * saturate(.28 - .85 * dot(eyeQ, l)))), eyeIn) * lit;
  vec3 H = L + S.V; H /= max(length(H), 1e-3); float nl = saturate(dot(S.Nw, L)), nv = saturate(dot(S.Nw, S.V)) + .02, nh = saturate(dot(S.Nw, H)), vh = saturate(dot(S.V, H)), a = mix(.030, .15, tear), f = .025 + .975 * pow(1. - vh, 5.), seen = mix(own.y, 1., .12) * far;
  lightS += C * min(ggx(a, nh) * vis(a, nl, nv), 70.) * f * nl * seen * S.cav;
  vec3 back = normalize(S.N0 * 1.5 - S.Nw * .5 + 1e-5); lightS += C * ggx(.075, saturate(dot(back, H))) * .010 * eyeIn * saturate(n0) * seen;   // the lens inside mirrors the lamp again, dim, and it moves against the first image
}
// a soft box of light in the room, seen in the wet of the eye: r = mirrored look, d = where it stands, half its width and height
float softBox(vec3 r, vec3 d, vec2 k, float soft) { d = normalize(d); vec3 x = normalize(cross(vec3(0., 1., 0.), d)), y = cross(d, x); vec2 q = vec2(dot(r, x), dot(r, y)) / k; q *= q; float e = dot(q * sqrt(q), vec2(1.)), w = max(fwidth(e), soft); return step(0., dot(r, d)) * (1. - smoothstep(1. - w, 1. + w, e)); }
//TOP
void main() {
  vec4 diffuseColor = vec4(1.);                        // the clip plane of the floor mirror writes its soft edge into it
  #include <clipping_planes_fragment>
  if (vFlesh.w > .5) discard;
  //CUT
  Surf S; S.P = -vViewPosition; S.V = normalize(vViewPosition); S.N0 = normalize(vNormal + 1e-6); frames(S.N0); bool rim = vMap.x < -.5;
  vec3 b = normalize(vBall), v = normalize(vBallV), h = normalize(vHead); float r = length(b.yz), limb = clamp(6.45 / uEye.x, .36, .50), inside = 1. - smoothstep(limb - .035, limb + .020, r), own_ = vRest.z > 0. ? 1. : -1.;
  // where this point is between the lids, in millimetres
  float turnAt = atan(h.z * own_, max(h.x, 1e-3)), k24 = clamp((turnAt / 1.45 + 1.) * 11.5, 0., 22.999); int i24 = int(k24); vec4 e4 = mix(uLids[i24], uLids[i24 + 1], fract(k24)); vec2 e = own_ > 0. ? e4.xy : e4.zw; float tall = asin(clamp(h.y, -1., 1.)), top = (mix(e.y, e.x + .05, saturate(uLid)) - tall) * uEye.x, low = (tall - e.x) * uEye.x, inner = (turnAt - uEye.y) * uEye.x, outer = (uEye.z - turnAt) * uEye.x;
  // the clear bulge bends the look into the eye: the iris lies deeper than the surface
  vec3 cn = normalize(b + vec3(0., b.yz * .55) * (1. - smoothstep(limb - .06, limb + .10, r))), t = refract(-v, cn, 1. / 1.336); vec3 hit = b * vec3(1.04, 1., 1.) + t * max(0., (b.x * 1.04 - 1.04 * sqrt(1. - limb * limb) + .094) / max(-t.x, .2)); vec2 q = mix(b.yz, hit.yz, inside) / limb; float qr = max(length(q), 1e-4), an = atan(q.y + 1e-6, q.x + 1e-6), p = uPupil;
  // iris: rays from the pupil to the rim, a frayed ring around the pupil, a few dark pits, a dark soft rim
  vec2 go = q / qr; float ray = noise3(vec3(go * 7., qr * 1.4)) * .40 + noise3(vec3(go * 19., qr * 2.4 + 7.)) * .35 + noise3(vec3(go * 46., qr * 3. + 3.)) * .25, frill = p + .17 + (ray - .5) * .30, pit = smoothstep(.70, .86, noise3(vec3(q * 5.5, 5.))), deep = smoothstep(.70, 1.04, qr + (ray - .5) * .10);
  vec3 iris = mix(uIris2, uIris, smoothstep(frill - .10, frill + .14, qr)) * clamp(1.22 + 1.25 * (ray - .48), .60, 1.7); iris *= mix(1.30, 1., smoothstep(p, frill, qr)); iris *= (1. - .35 * pit) * (1. - .84 * deep); iris *= smoothstep(p - .02, p + .055, qr + (ray - .5) * .03); iris = max(mix(vec3(luminance(iris)), iris, .78) * .72, vec3(.0015));
  // the ball: warm grey, pink toward the corners and the lids, fine veins that run to the iris
  float warp = noise3(b * 9. + 3.), line1 = 1. - abs(2. * noise3(vec3(b.yz / max(r, .05) * 5.5 + warp * 1.3, r * 4.5 + own_)) - 1.), line2 = 1. - abs(2. * noise3(vec3(b.yz / max(r, .05) * 11. + warp * 2., r * 9. + 11.)) - 1.), veins = (smoothstep(.90, .995, line1) * .8 + smoothstep(.91, .995, line2) * .5) * smoothstep(limb + .06, .92, r) * uEye.w;
  float pink = saturate(.95 * smoothstep(5.5, 0., inner) + .55 * smoothstep(3.5, 0., outer) + .40 * smoothstep(2., 0., low) + .35 * smoothstep(2.5, 0., top)); vec3 white = mix(uWhite * mix(.92, 1.04, warp), vec3(.50, .235, .195), pink * .62); white = mix(white, vec3(.38, .085, .065), saturate(veins) * .42); float flesh_ = smoothstep(7.5, .3, inner + (warp - .5) * 2.4); white = mix(white, vec3(.47, .285, .245) * (.8 + .4 * warp), flesh_);
  vec3 col = mix(white, iris, inside * (1. - smoothstep(.97, 1.07, qr)));
  // the upper lid and its lashes shade the ball, a dark line where it touches; the lower lid shades little and holds a line of tears
  float shade_ = mix(.20, 1., smoothstep(-.3, 3.8, top)) * mix(.60, 1., smoothstep(-.1, 1.5, low)) * mix(.45, 1., smoothstep(0., 3., inner)) * mix(.55, 1., smoothstep(0., 2.6, outer)); col *= mix(mix(.22, 1., smoothstep(-.1, 1.0, top)), 1., flesh_); shade_ = mix(shade_, max(shade_, .55), flesh_); tear = (1. - smoothstep(.16, .62, low)) * smoothstep(1., 4., inner) * smoothstep(2., 7., outer);
  eyeQ = q; eyeIn = inside; vec3 d = cn - b, up = grad[1] / max(length(grad[1]), 1e-3); S.N0 = normalize(mix(S.N0, grad[0] / max(length(grad[0]), 1e-3), flesh_ * .62) + 1e-5); S.N = S.N0; S.Nw = normalize(S.N0 + grad[0] * d.x + grad[1] * d.y + grad[2] * d.z + up * tear * 1.1); S.k1 = 0.; S.k2 = 0.; S.col = col; S.ao = shade_ * (1. - uLid * .4); S.cav = mix(.05, 1., smoothstep(1., 6.5, outer)) * mix(.20, 1., smoothstep(.4, 3.2, inner)); S.thin = 0.; S.rough = .06; S.metal = 0.; S.f0 = vec3(.025); S.film = 0.; S.wet = 1.; S.curve = 60.; S.T = vec3(0.);
  if (rim) { float lower = step(-1.5, vMap.x); S.Nw = S.N0; S.col = mix(vec3(.34, .155, .120), vec3(.42, .265, .225), vMap.y); S.ao = mix(.14, .62, lower) * mix(1., .70, vMap.y); S.cav = .70 * mix(.05, 1., smoothstep(.8, 5.5, outer)) * mix(.30, 1., smoothstep(0., 3., inner)); eyeIn = 0.; tear = mix(1.6, .10, smoothstep(.35, .90, vMap.y)); }   // the wet rim of the lids
  //HURT
  ${EACH_LAMP}
  ${TAIL}
  float open = smoothstep(.12, .60, S.ao), edge = .025 + .60 * pow(1. - saturate(dot(S.Nw, S.V)), 5.) * (rim ? .10 : (1. - .85 * tear) * mix(.35, 1., eyeIn) * smoothstep(-.5, 3., outer)); lightD = lightD * mix(S.ao, 1., .25) + mix(amb, vec3(luminance(amb)), .5 * inside) * S.ao * mix(1., .75, inside);
  #ifndef LOW
  lightD += vec3(luminance(amb)) * (.25 + .75 * S.ao) * mix(.55, 1.1, inside);        // the eye light, as on the skin around it
  #endif
  #ifdef USE_ENVMAP
  lightS += getIBLRadiance(S.V, S.Nw, mix(.05, .30, tear)) * edge * mix(.55, .35, eyeIn);   // calm on the iris: seen from the side the mirrored hall would cover it, and the eye turns white
  #else
  lightS += sky * edge * (1. + 2. * smoothstep(-.1, .5, reflect(-S.V, S.Nw).y));
  #endif
  // the bright places of the room in front of the face. They stand still in the room, so they slide over the eye when head or camera move, and they are only as bright as the light that reaches the eye
  { vec3 m = reflect(-normalize(vHeadV), normalize(h + cn - b)); float level = rim ? 0. : min(luminance(amb) * .45 + luminance(lightD) * .30, 2.2); lightS += mix(vec3(1.), amb / max(luminance(amb), 1e-3), .4) * level * (softBox(m, vec3(.80, .36, .40), vec2(.105, .130), .62) * 1.7 + softBox(m, vec3(.66, -.02, -.72), vec2(.15, .20), .9) * .22) * mix(.16, 1., eyeIn); }
  vec3 c = S.col * RECIPROCAL_PI * lightD + lightS * open;
  //END
  c = safe(c); gl_FragColor = vec4(c, diffuseColor.a);
  #include <fog_fragment>
}`,
}

// Under which name three.js keeps a program: a number made of its text. Fighters whose skin or cloth is written the same share one, where each had its own before and built it again
export function titled(text) {
  let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677) }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return `${text.length} ${(b >>> 0).toString(36)}${(a >>> 0).toString(36)}`
}
// start: what the material is, text(): both halves of the program, body: only when its key changes are they written anew
export function naming(start, body, text) { let was = null, name = ''; return () => { if (was !== body.key) { was = body.key; name = start + titled(text()) } return name } }
