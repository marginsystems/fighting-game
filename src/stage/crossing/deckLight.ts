import type { MeshStandardMaterial, Texture } from 'three'

export function deckLight(
  deck: MeshStandardMaterial,
  textures: Record<string, Texture>,
  uniforms: Record<string, { value: unknown }>,
): void {
  deck.envMapIntensity = 0.25
  deck.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms, {
      skyMap: { value: textures['light-sky'] },
      sunMap: { value: textures['light-warm'] },
    })
    s.vertexShader =
      'varying vec3 board;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nboard=position;')
    s.fragmentShader =
      `
      varying vec3 board;
      uniform sampler2D skyMap,sunMap;
      uniform float blue,sunlight;
      uniform vec3 tracks[2];
      uniform vec4 uFlashAt[4];
      uniform vec3 uFlashCol[4];
      ` +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec2 st=vec2(board.x/16.,-board.z/4.)+.5;
      vec3 sky=texture2D(skyMap,st).rgb;
      vec3 bounce=texture2D(sunMap,st).rgb;
      outgoingLight*=vec3(.72,.62,.54);
      outgoingLight+=diffuseColor.rgb*3.5*(sky*sky*blue+bounce*bounce*sunlight);
      for(int i=0;i<4;i++){
        vec3 ray=uFlashAt[i].xyz-board;
        float r=uFlashAt[i].w;
        float d=dot(ray,ray)+.09;
        outgoingLight+=diffuseColor.rgb*uFlashCol[i]*max(0.,ray.y)*max(0.,1.-d/max(.001,r*r))/(3.14159*d*sqrt(d));
      }
      for(int i=0;i<2;i++){
        vec2 delta=(board.xz-tracks[i].xz)*vec2(1.8,3.9);
        outgoingLight*=1.-.42*exp(-dot(delta,delta)-3.*max(0.,tracks[i].y));
      }
      #include <opaque_fragment>`,
      )
  }
}
