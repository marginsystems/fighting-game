// Shader details from The Lost Storm's src/render/mage-appearance.ts
// (f78a9a59c). The Ember preset uses its original maps, without a palette
// override. The foundry supplies the actual lights, probes and reflections.
const map = '#include <map_fragment>'
const normal = '#include <normal_fragment_maps>'
const sum = '#include <aomap_fragment>'
const luma = 'vec3(.2126,.7152,.0722)'

function ceiling(knee, room) {
  return `{
    float received = dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, ${luma})
                   / max(.0001,dot(diffuseColor.rgb,${luma}));
    float held = received <= ${knee} ? 1. : (${knee} + ${room} * (1. - exp((${knee} - received)/${room}))) / received;
    reflectedLight.directDiffuse *= held;
    reflectedLight.indirectDiffuse *= held;
  }`
}

// Blend the back of each strip into its neighbours at the crown. The
// two morphs move the tips independently of these root coordinates.
function hair(shader) {
  const varying = 'varying vec3 vHairRest;\nvarying vec3 vCrownNormal;\n'
  shader.vertexShader = varying + shader.vertexShader.replace('#include <begin_vertex>', `
    #include <begin_vertex>
    vHairRest = position;
    vec3 crownNormal = vec3(position.x * 10.5, .22 + 8. * max(0., position.y - 1.405), -1.);
    vec3 scalp = (position - vec3(0., 1.416, -.025)) * vec3(13.5, 10., 9.5);
    crownNormal = mix(crownNormal, scalp, smoothstep(-.090, -.022, position.z));
    #ifdef USE_SKINNING
      crownNormal = mat3(skinMatrix) * crownNormal;
    #endif
    vCrownNormal = normalMatrix * crownNormal;`)
  shader.fragmentShader = varying + shader.fragmentShader.replace(map,`
    ${map}
    float mageJoin = 0.;
    #ifdef USE_MAP
    {
      float front = smoothstep(-.089, -.025, vHairRest.z);
      float fringe = smoothstep(.025, .070, vHairRest.z);
      float rearRoot = smoothstep(1.285,1.37,vHairRest.y);
      float sideRoot = smoothstep(1.322,1.399,vHairRest.y - fringe * .022);
      float top = 1. - smoothstep(1.442 + front * .039, 1.515, vHairRest.y);
      mageJoin = mix(rearRoot, sideRoot, front) * top;
      float sweep = vHairRest.x * 14. + .06 * sin(32. * vHairRest.y + 12. * vHairRest.x);
      float temple = atan(abs(vHairRest.x) + .0001, vHairRest.z + .025);
      float arc = sign(vHairRest.x) * (4. - temple * 1.27324);
      sweep = mix(sweep, arc + fringe * (vHairRest.y - 1.43) * 4., front);
      vec2 flow = vec2(.395 + .03 * abs(fract(sweep + .26) * 2. - 1.), .21 + (1.42 - vHairRest.y) * .74);
      vec3 strand = texture2D(map, flow).rgb;
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * strand, mageJoin);
      vec3 tone = mix(sampledDiffuseColor.rgb, strand, mageJoin);
      diffuseColor.rgb *= mix(.55,1.15,smoothstep(.05,.42,dot(tone,${luma})));
    }
    #endif`).replace(normal,`
    ${normal}
    normal = normalize(mix(normal,normalize(vCrownNormal),mageJoin));`).replace(sum,`
    ${sum}
    {
      float tint = max(.0001,dot(diffuseColor.rgb,${luma}));
      float struck = dot(reflectedLight.directDiffuse,${luma})/tint;
      float around = max(.0001,dot(reflectedLight.indirectDiffuse,${luma})/tint);
      reflectedLight.indirectDiffuse *= mix(clamp(.15/around,1.,4.),1.,smoothstep(0.,.16,struck));
    }
    ${ceiling(.17,.33)}
    {
      vec3 V = normalize(vViewPosition);
      vec3 T = vec3(0.,1.,0.) - normal * normal.y;
      T *= inversesqrt(max(.0001,dot(T,T)));
      float incidence = dot(T,normalize(V + normalize(vec3(.20,.88,.43))));
      float s1 = clamp(1. - incidence * incidence, 0., 1.);
      float shifted = clamp(incidence + .16,-1.,1.);
      float s2 = clamp(1. - shifted * shifted, 0., 1.);
      float edge = 1. - clamp(dot(normal,V),0.,1.);
      float halo = pow(s1,21.) * .32 + pow(s2,5.) * .15 + edge*edge*edge*.27;
      float lit = dot(reflectedLight.directDiffuse+reflectedLight.indirectDiffuse,vec3(.299,.587,.114));
      float bias = smoothstep(.04,.36,dot(diffuseColor.rgb,${luma}));
      vec3 sheen = mix(diffuseColor.rgb,vec3(1.,.96,.92),.2);
      reflectedLight.directSpecular += sheen * halo * lit * mix(.55,1.15,bias)
        * (gl_FrontFacing ? 1. : mix(.2,1.,mageJoin)) * 1.2;
    }`)
}

// Apply the same light ceiling to head, neck and bare panels. The gentle
// fill on the front of the face is anchored in model space.
function face(shader, portrait) {
  if (portrait) {
    const varying = 'varying float vMageFront;\n'
    shader.vertexShader = varying + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vMageFront = position.z;')
    shader.fragmentShader = varying + shader.fragmentShader
  }
  const lift = portrait ? `{
    float received = dot(reflectedLight.directDiffuse+reflectedLight.indirectDiffuse,${luma})
                   / max(.0001,dot(diffuseColor.rgb,${luma}));
    float gain = max(mix(1.85,1.,smoothstep(0.,.62,received)),min(.2/max(.0001,received),7.));
    vec3 warmth = mix(vec3(1.1,.97,.92),vec3(1.),smoothstep(0.,.34,received));
    vec3 light = mix(vec3(1.),gain*warmth,smoothstep(-.02,.02,vMageFront));
    reflectedLight.directDiffuse *= light;
    reflectedLight.indirectDiffuse *= light;
  }` : ''
  shader.fragmentShader = shader.fragmentShader.replace(sum,`${sum}\n${lift}\n${ceiling(.45,.5)}`)
}

export function mageLight(mat) {
  if (mat.name === 'hair' && mat.map) {
    mat.onBeforeCompile = hair
    mat.customProgramCacheKey = () => 'mage-crown'
  } else if (mat.name === 'skin') {
    const portrait = !!mat.map && !mat.userData.wardrobeSkin
    mat.onBeforeCompile = shader => face(shader,portrait)
    mat.customProgramCacheKey = () => portrait ? 'mage-portrait' : 'mage-body'
  }
}
