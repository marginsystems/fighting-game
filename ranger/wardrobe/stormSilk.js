import {Group, Mesh, MeshStandardMaterial, OctahedronGeometry, TorusGeometry} from 'three'

// Sew the placket and sash onto the bind pose. Their edges must travel
// with the weighted vertices, even during a twist or a high kick.
export function stormSilk(mesh,cloth) {
  const m=mesh.material, part=mesh.userData.garment
  const waist=part==='Mage_Halter' && m.name==='skin'
  const yoke=mesh.name==='body_2'
  const net=m.name==='netted_skin'
  const satin=m.name==='onyx_satin'
  if(m.name==='dawn_inlay')m.color.set('#314999')
  if(m.name==='dawn_crystal') {
    m.color.set('#7cdfff')
    m.emissive.set('#138fc2')
    m.emissiveIntensity=.55
  }
  if(m.name==='outfit') {
    m.color.setRGB(.74,1.05,2.4)
    m.roughness=.74
  }
  if(satin || net || waist) {
    const fabric=net?cloth.hose:cloth.satin
    if(!fabric)return
    if(!net)m.map=fabric.map
    m.normalMap=fabric.normalMap
    m.normalScale.copy(fabric.normalScale)
    m.roughnessMap=fabric.roughnessMap
    m.roughness=net?.91:.76
    if(satin)m.color.set('#302450')
    if(net)m.color.set('#786b9c')
    if(waist)m.color.set('#4851aa')
  }
  if(part==='Mage_Uniform_Bare_Legs')m.color.set('#504770')
  if(!(yoke||waist||satin))return
  const varying='varying vec3 vStormSeam;\n'
  const panel=yoke?`
    float line = vStormSeam.y - 1.234 - min(.007,abs(vStormSeam.x)*.12);
    float aa = max(.0005,fwidth(line));
    float cover = 1.-smoothstep(-aa,aa,line-.006);
    vec3 weave = mix(vec3(.032,.022,.112),vec3(.045,.13,.38),smoothstep(1.055,1.22,vStormSeam.y));
    float braid = 1.-smoothstep(.002,.002+aa,abs(line));
    vec3 uniformColor = mix(weave,vec3(.93,.54,.145),braid);
    diffuseColor.rgb = mix(diffuseColor.rgb,uniformColor*(.72+.35*diffuseColor.r),cover);
  `:waist?`
    float u = abs(vStormSeam.x);
    float seam = u - .035 - abs(vStormSeam.y-.985)*.43;
    float edge = max(.0006,fwidth(seam));
    float kite = abs(vStormSeam.y-.986)+u*1.95;
    float jewel = 1.-smoothstep(.023,.023+edge,kite);
    float border = 1.-smoothstep(.001,.001+edge,abs(seam));
    float sash = smoothstep(-edge,edge,seam);
    diffuseColor.rgb *= mix(vec3(1.22,1.45,1.55),vec3(.32,.21,.33),sash);
    diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.89,.46,.12),max(jewel,border*.88));
    diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.06,.43,.71),1.-smoothstep(.016,.016+edge,kite));
  `:`
    float edge=vStormSeam.y-.8 - abs(vStormSeam.x)*.19;
    float braid = 1.-smoothstep(.0016,.0016+max(.0007,fwidth(edge)),abs(edge));
    diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.7,.31,.085),braid*.86);
  `
  // Keep the skin hook that mageLight installed before this one (mageWardrobe.js finish)
  const lit=m.onBeforeCompile, litKey=m.customProgramCacheKey
  m.onBeforeCompile=shader=>{
    lit(shader)
    shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvStormSeam=position;')
    shader.fragmentShader=varying+shader.fragmentShader.replace('#include <map_fragment>',
      '#include <map_fragment>\n{'+panel+'}')
  }
  m.customProgramCacheKey=()=>(yoke?'dawn-yoke':waist?'dawn-sash':'dawn-braid')+'|'+litKey.call(m)
}

// A small gilt sun and blue crystal echo the ring that forms around
// the casting hand. Attach it to the skull, leaving the hair tips free.
export function dawnPin(head) {
  const brooch=new Group()
  brooch.name='Daystar'
  brooch.position.set(-.09,.113,.017)
  brooch.rotation.set(0,-1.29,-.28)
  head.add(brooch)
  const gold=new MeshStandardMaterial({color:0xffbf55,metalness:.69,roughness:.32,emissive:0x613000})
  const crystal=new MeshStandardMaterial({color:0x7ceaff,metalness:.26,roughness:.18,emissive:0x117da4})
  const gem=new OctahedronGeometry(1)
  function set(geometry,material,x,y,z,w=1,h=1,d=1,angle=0) {
    const obj=new Mesh(geometry,material)
    obj.position.set(x,y,z);obj.scale.set(w,h,d);obj.rotation.z=angle
    brooch.add(obj)
  }
  set(new TorusGeometry(.018,.0026,8,32),gold,0,0,0)
  set(gem,gold,0,0,.002,.009,.032,.004)
  set(gem,gold,0,0,.002,.029,.007,.004)
  set(gem,crystal,0,0,.006,.008,.014,.006)
  set(gem,gold,-.027,-.014,.001,.003,.019,.003,-1.05)
  set(gem,gold,-.027,-.003,.001,.004,.022,.003,-1.55)
}
