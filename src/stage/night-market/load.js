import * as THREE from 'three'

const base=import.meta.env?.BASE_URL || './'
const root=base+'night-market/'

export async function loadMarket(renderer,simple) {
  // Last Rites already distributes the spectators in the Foundry. The
  // standalone viewer has its own self-contained copy of those five files.
  const actors=import.meta.env?.kit?root:base+'stage/'
  const portrait=simple&&!import.meta.env?.kit?base+'phone/':actors
  const loader=new THREE.TextureLoader(),textures={}
  async function get(url,json=false) {
    const r=await fetch(url)
    if(!r.ok)throw Error('Night Market file unavailable '+url)
    return json?r.json():r.arrayBuffer()
  }
  async function image(name,url,srgb=false,repeat=false,crowd=false) {
    const t=await loader.loadAsync(url)
    t.flipY=!crowd
    if(srgb)t.colorSpace=THREE.SRGBColorSpace
    if(repeat)t.wrapS=t.wrapT=THREE.RepeatWrapping
    t.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),repeat?16:4)
    textures[name]=t
  }
  const suffix=simple?'-s.webp':'.webp'
  const portraitSuffix=simple&&import.meta.env?.kit?'-s.webp':'.webp'
  const [bake,raw,file,near]=await Promise.all([
    get(root+'bake.json',true),get(root+'field.bin'),get(actors+'crowd.bin'),
    simple?null:get(actors+'crowd_near.bin').catch(()=>null),
    ...['color','normal','mask'].map(k=>image(k,portrait+'crowd_'+k+portraitSuffix,k==='color',false,true)),
    ...['light-sky','light-warm'].map(k=>image(k,root+k+suffix)),
    ...['paving','timber','silk'].flatMap(k=>['','-n','-arm'].map(part=>
      image(k+part,root+k+part+suffix,!part,true))),
    image('sky',root+'sky.webp'),
  ])
  return {textures,bake,raw,file,near}
}

// The same 4K photographed sky and azimuth used to light the lane in Cycles.
// Only the cold environment goes into the permanent specular probe. The
// pendulums have their own moving highlights and a live mirror on the ground.
export function sky(group,renderer,texture,uniforms) {
  const dome=new THREE.Mesh(new THREE.BoxGeometry(10,10,10),new THREE.ShaderMaterial({
    uniforms:{night:{value:texture},blue:uniforms.blue,gain:uniforms.gain},
    side:THREE.BackSide,depthWrite:false,
    vertexShader:`varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;
      }`,
    fragmentShader:`varying vec3 ray;
      uniform sampler2D night;
      uniform float gain,blue;
      void main(){
        vec3 n=normalize(ray);
        vec2 st=vec2(.5+atan(n.z,n.x)/6.2831853,.5+asin(n.y)/3.14159265);
        vec3 rgb=texture2D(night,st).rgb;
        gl_FragColor=vec4(rgb*rgb*2.6*gain*blue,1.);
      }`,
  }))
  dome.frustumCulled=false
  dome.renderOrder=4
  const room=new THREE.Scene()
  let env
  function redraw(){
    const gen=new THREE.PMREMGenerator(renderer),old=env
    const level=uniforms.gain.value,blue=uniforms.blue.value
    uniforms.gain.value=uniforms.blue.value=1
    room.add(dome)
    try {
      env=gen.fromScene(room,0,.1,100)
      if(old&&group.parent?.environment===old.texture)group.parent.environment=env.texture
      old?.dispose()
    } finally {
      uniforms.gain.value=level
      uniforms.blue.value=blue
      group.add(dome)
      gen.dispose()
    }
  }
  redraw()
  renderer.domElement.addEventListener('webglcontextrestored',redraw)
  return {
    get texture(){return env.texture},
    dispose(){
      renderer.domElement.removeEventListener('webglcontextrestored',redraw)
      env.dispose()
    },
  }
}
