import type { Uniforms } from '../options.ts'
import type { Group } from 'three'
import * as THREE from 'three'

export const sun = new THREE.Vector3(0.506, 0.478, -0.719).normalize()

export const dapple = `
uniform float uGroveClock;
uniform vec3 uGroveSun;
uniform sampler2D uGroveMask;
vec2 clearing(vec3 p) {
  vec2 q = p.xz - p.y * (uGroveSun.xz / uGroveSun.y);
  float t = uGroveClock;
  return q / 8.7 + vec2(.393,.26) + .013 * sin(q.yx * 1.43 + t * .88) +
         .004 * sin(q * 3.7 - t * 1.43) + .003 * cos(q.yx * 6.4 + t * 2.14);
}
float canopy(vec3 p) {
  return texture2D(uGroveMask, clearing(p)).r;
}
`

export function shade(group: Group, uniforms: Uniforms): void {
  const m = new THREE.MeshBasicMaterial({ depthWrite: false, colorWrite: false, side: THREE.DoubleSide })
  const canopy = new THREE.Mesh(new THREE.PlaneGeometry(38, 40).rotateX(-Math.PI / 2), m)
  canopy.position.copy(sun).multiplyScalar(11)
  canopy.castShadow = true
  canopy.name = 'Crown shadows'
  canopy.customDepthMaterial = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    side: THREE.DoubleSide,
  })
  canopy.customDepthMaterial.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader =
      'varying vec3 crown;\n' +
      s.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\n crown = (modelMatrix * vec4(transformed,1.)).xyz;',
      )
    s.fragmentShader =
      dapple +
      'varying vec3 crown;\n' +
      s.fragmentShader.replace('void main() {', 'void main() { if (canopy(crown) > .48) discard;')
  }
  group.add(canopy)
}

export const air = `
uniform float gain, mist, sunlight;
vec3 atmosphere(vec3 col, vec3 at) {
  vec3 d = at - cameraPosition;
  float far = length(d);
  vec3 ray = d / max(far, .001);
  float forward = pow(max(dot(ray, uGroveSun), 0.), 5.);
  float lane = max(5., cameraPosition.z - .5);
  float depth = max(0., far - lane);
  float density = .009 * depth + .059 * max(depth-9.,0.);
  float fog = (1. - exp(-density)) * mist;
  vec3 sky = mix(vec3(.165,.275,.36), vec3(.76,.72,.59), forward);
  col = mix(col, sky, fog);
  float start = min(far,lane+.9);
  float travel = min(far - start, 11.);
  if (travel > .01) {
    vec3 p = cameraPosition + ray * start;
    float scatter = 0.;
    const int STEPS = SHAFT_STEPS;
    vec2 startUV = clearing(p);
    vec2 duv = (clearing(p+travel*ray)-startUV)/float(STEPS);
    for (int i=0; i<STEPS; i++) {
      vec3 w = p + ray * ((float(i)+.5)*travel/float(STEPS));
      vec2 q = startUV + duv * (float(i)+.5);
      float gap = textureLod(uGroveMask,q,4.3).r;
      float stripe = w.x - w.y * uGroveSun.x / uGroveSun.y;
      float slit = smoothstep(-.45,.9,.53*cos(2.6*stripe+.11)+.34*sin(4.8*stripe)+.17);
      scatter += gap * slit;
    }
    float rays = scatter * (travel / float(STEPS));
    vec3 mid = p + ray * 2.75;
    float x = mid.x - mid.y * uGroveSun.x / uGroveSun.y;
    float slit = .59*exp(-12.*(x+.64)*(x+.64))+.31*exp(-49.*(x+.05)*(x+.05));
    float veil = smoothstep(.8,5.2,travel) * (.35 + .65*textureLod(uGroveMask,clearing(mid),5.).r);
    col += vec3(1.,.765,.412) * (rays*(.012 + .063*forward) + veil*slit*(.041+.147*forward)) * sunlight * mist;
  }
  return col * gain;
}
`
