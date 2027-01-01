import type { Group } from 'three'
import * as THREE from 'three'
import type { Uniforms } from '../options.ts'
const { PI } = Math

const waterLight = `
  uniform float gain, sunlight, flow;
  uniform vec3 sun;
  vec3 litWater(vec3 cold, float white) {
    float ritual = smoothstep(.01,1.04,flow);
    vec3 gold = vec3(1.,.482,.144)*(.79 + 1.29*white) + .19*white*white;
    return gain * mix(cold*(.51+.49*sunlight),gold,ritual*.86);
  }
`

const flight = `
  uniform float time, drop;
  const float gravity = 9.81;
  const float start = .79;
  float travel() { return (sqrt(start*start+2.*gravity*drop)-start)/gravity; }
  float heightAt(float t) { return drop - start*t - .5*gravity*t*t; }
`

export function waterfall(well: Group, uniforms: Uniforms, simple: boolean): THREE.ShaderMaterial {
  const mouths = [
    [-0.193, 0.099, -0.096, -0.314],
    [-0.062, 0.166, -0.11, -0.064],
    [0.132, 0.181, -0.106, 0.357],
    [-0.149, 0.137, -0.039, -0.162],
    [0.073, 0.126, -0.026, 0.098],
    [0.179, 0.106, 0.018, 0.239],
    [-0.023, 0.122, 0.066, -0.011],
  ]
  const xyz: number[] = [],
    lips: number[] = [],
    faces: number[] = []
  const rows = simple ? 26 : 52,
    cols = simple ? 3 : 5
  for (let s = 0; s < mouths.length; s++) {
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++) {
        const a = xyz.length / 3,
          b = a + cols + 1
        xyz.push(i / cols, j / rows, s)
        lips.push(...mouths[s])
        if (i < cols && j < rows) faces.push(a, b, a + 1, a + 1, b, b + 1)
      }
  }
  const g = new THREE.BufferGeometry()
  g.setIndex(faces)
  g.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3))
  g.setAttribute('lip', new THREE.Float32BufferAttribute(lips, 4))
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.8, 0), 2.25)
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    vertexShader:
      flight +
      `
      attribute vec4 lip;
      varying vec4 current;
      varying vec3 place;
      void main() {
        float fraction = position.y, t = fraction*travel(), release = time - t;
        float turn = release*9.37 + position.z*2.41;
        float across = position.x - .5;
        float surge = .069*sin(release*6.87) + .035*cos(release*11.23);
        float wave = sin(turn + .85*sin(turn*1.6)) + .45*sin(2.97*turn + across*3.);
        float width = lip.y * (1.22 + fraction*(.97+.58*wave) + .21*cos(turn));
        vec3 p = vec3(lip.x + across*width + t*(lip.w + surge + .107*wave),
          heightAt(t),lip.z + t*(.209+.104*cos(turn)) + .037*wave);
        place = (modelMatrix*vec4(p,1.)).xyz;
        current = vec4(across,release,fraction,position.z);
        gl_Position = projectionMatrix*viewMatrix*vec4(place,1.);
      }`,
    fragmentShader:
      waterLight +
      `
      varying vec4 current;
      varying vec3 place;
      uniform sampler2D wetCliff;
      float waterHash(vec2 p) {
        vec3 h = fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
        h += dot(h,h.yzx+33.33);
        return fract((h.x+h.y)*h.z);
      }
      float waterNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f*f*(3.-2.*f);
        float a = mix(waterHash(i),waterHash(i+vec2(1.,0.)),f.x);
        float b = mix(waterHash(i+vec2(0.,1.)),waterHash(i+1.),f.x);
        return mix(a,b,f.y);
      }
      void main() {
        float u = current.x, t = current.y, depth = current.z, layer = current.w;
        vec2 p = vec2(2.44*u + 7.73*layer, t*6.83 + layer);
        float detail = 1.-smoothstep(.24,.92,length(fwidth(p)));
        float bend = waterNoise(.49*p) - .5;
        p.x += 1.43*bend + .24*sin(p.y + 3.04*layer);
        float flux = waterNoise(p);
        float grain = waterNoise(p*vec2(2.87,1.94) + flux);
        float lace = mix(.5,waterNoise(p*vec2(5.43,3.58) + grain),detail);
        float foam = .48*flux + .29*grain + .23*lace;
        float ridge = 1.-smoothstep(.01,.21,abs(foam-.52));
        float edge = .48 - abs(u) + .19*(foam-.5);
        float veil = smoothstep(.0,.128,edge) * smoothstep(.18,.57,foam+.17*(1.-depth));
        veil *= mix(.6,1.16,lace);
        vec3 view = cameraPosition - place;
        vec3 v = normalize(view);
        vec3 n = normalize(vec3(1.7*(flux-.5)+.67*bend,1.46*(grain-.5)+.54*(lace-.5),.711));
        vec3 ray = refract(-v,n,.7519);
        float path = clamp((-10.77-place.z)/min(-.07,ray.z),0.,1.32);
        vec3 cliff = texture2D(wetCliff,(place.xy + path*ray.xy)*.52).rgb;
        float fresnel = pow(1.-min(1.,abs(dot(v,n))),2.);
        float glint = pow(clamp(dot(reflect(-v,n),sun),0.,1.),18.);
        float froth = smoothstep(.83,1.,depth);
        float pearl = clamp(.44*foam + .32*ridge + .32*fresnel + .32*froth,.0,1.);
        vec3 col = mix(vec3(.036,.091,.097)+cliff*.32,vec3(.653,.744,.76),pearl);
        col += vec3(1.91,1.59,1.05)*glint*sunlight;
        float alpha = veil*(.12 + .32*pearl + .17*glint)*mix(.27,1.,smoothstep(1.8,5.1,length(view)));
        gl_FragColor = vec4(litWater(col,pearl),alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const water = new THREE.Mesh(g, mat)
  water.name = 'Cascade'
  water.renderOrder = 3
  well.add(water)
  return mat
}

export function foam(well: Group, uniforms: Uniforms, simple: boolean): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 p;
      void main(){
        p = position.xz;
        gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:
      waterLight +
      `
      uniform float time;
      varying vec2 p;
      void main(){
        float d = length(vec2(p.x*.76,p.y-.094));
        float w = length(p-vec2(1.34,.04));
        float a = d*32.-time*6.7 + sin(21.*p.x+time);
        float b = 23.*w - time*5.2 + .9*cos(17.*p.y);
        float ripple = .48*sin(a) + .28*sin(b) + .22*cos(a-4.*p.x);
        float fleck = sin(p.x*39.+time*2.)*cos(p.y*46.+ripple*2.);
        float white = 1. - smoothstep(.016,.571,min(d, w+.158)+.131*ripple+.097*fleck);
        vec3 col = mix(vec3(.037,.11,.096),vec3(.756,.887,.863), white*.86+.09*ripple);
        gl_FragColor = vec4(litWater(col,white),.79+.2*white);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const g = new THREE.CircleGeometry(1, simple ? 24 : 40)
    .rotateX(-PI / 2)
    .scale(1.497, 1, 0.643)
    .translate(0.53, 0.014, 0)
  const pool = new THREE.Mesh(g, mat)
  pool.name = 'Spring foam'
  pool.renderOrder = 2
  well.add(pool)
  return mat
}

export function spindrift(well: Group, uniforms: Uniforms, simple: boolean): THREE.ShaderMaterial {
  const count = simple ? 192 : 563,
    seeds = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) seeds.set([i / count, (i * 0.618034) % 1, (i * 0.754878) % 1], i * 3)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(seeds, 3))
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0.51, 1.8, 0), 2.65)
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    defines: { PIXEL_SCALE: simple ? '260.' : '510.' },
    vertexShader:
      flight +
      `
      varying vec4 density;
      float sprayHash(float i) {
        i = fract(i*.1031);
        i *= i+33.33;
        return fract(i*(i+i));
      }
      void main() {
        float kind = position.x, id = position.y*781.543 + position.z*557.39;
        float seed = sprayHash(id), r = sprayHash(id+35.117);
        float az = seed*6.2831853, phase = sprayHash(id+73.21);
        float radius = sprayHash(id+105.798);
        float life = .21 + r*.495;
        bool haze = kind < .087;
        bool falling = kind > .754;
        if (haze) life = 1.36+r;
        if (falling) life = travel();
        float age = fract(time/life + phase), t = age*life;
        vec2 dir = vec2(cos(az),sin(az));
        vec3 p;
        float opacity = .29 + .22*radius;
        float size = .009 + .016*radius;
        float tilt = .37*dir.x;
        if (falling) {
          float side = .94*(seed-.5);
          p = vec3((r-.5)*.366 + t*side,heightAt(t),.028+t*(.29*dir.y+.123));
          size = .009 + .013*radius;
          tilt = side/(.92+gravity*t);
          opacity = (.18 + .19*radius)*smoothstep(.04,.33,age);
        } else if (haze) {
          p = vec3(dir.x*(.29+.46*t)+.13*t,.08+t*(.33+.17*seed),.07+dir.y*.278);
          opacity = .103;
          size = .197+.229*t;
          tilt = 0.;
        } else {
          vec2 spread = dir*(.021 + t*(.39+.71*phase));
          p = vec3(.36*sin(phase*35.)+spread.x,.025+4.905*t*(life-t),.141+spread.y);
          if (kind>.626) {
            p.x += 1.291;
            p.y *= .56;
          }
        }
        vec4 eye = modelViewMatrix * vec4(p,1.);
        float near = smoothstep(.8,4.,-eye.z);
        float fade = smoothstep(.0,.14,age)*(1.-smoothstep(.68,1.,age));
        density = vec4(opacity*fade*(.48+.52*near), haze ? .0 : 1., tilt, falling ? 1. : 0.);
        gl_PointSize = clamp(size*projectionMatrix[1][1]*PIXEL_SCALE/max(.1,-eye.z),1.,haze ? 64. : 5.);
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader:
      waterLight +
      `
      varying vec4 density;
      uniform float mist;
      void main() {
        vec2 q = gl_PointCoord - .5;
        q.x = (q.x-q.y*density.z)*(1.+.29*density.y+1.07*density.w);
        float surf = 1.-smoothstep(.0,.5,length(q));
        float alpha = density.x*surf*mix(surf*mist,1.,density.y);
        vec3 col = vec3(.44,.599,.62) + .105*density.y*surf;
        gl_FragColor = vec4(litWater(col,.57),alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const spray = new THREE.Points(g, mat)
  spray.name = 'Shower'
  spray.renderOrder = 4
  well.add(spray)
  return mat
}
