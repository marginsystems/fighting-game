import * as T from 'three'

const {sin,cos,PI}=Math
const turn=2*PI
const squash=v=>Math.sign(v)*Math.abs(v)**.66

// Cross sections through scree, the exposed cliff, undercut ledges and hard cap.
// Each column of vertices follows the same vertical fault through all strata.
function outcrop(rng,low,spires) {
  const positions=[],colours=[],uv=[],triangles=[]
  for(const [x,top,z,width,base,thickness] of spires){
    const n=low?18:z< -90?24:44
    const rings=[[0,2.04],[.24,1.54],[.41,1.27],[.53,1.02],[.55,1.06],[.62,.96],
      [.65,.82],[.71,.75],[.74,.765],[.77,.69],[.91,.645],[.927,.61],[.937,.665],[.982,.639],[1,.58],[1,.018]]
    const ribs=Array.from({length:n},()=>rng()-.5)
    const phase=rng()*turn,tilt=rng()-.5,erosion=.38+.69*rng()
    const key=positions.length/3
    const h=top-base
    for(let j=0;j<rings.length;j++){
      const [t,r]=rings[j]
      const brightness=(.88+.21*rng())*(.54+.46*t)*(j===11?.58:j===6?.75:j===13?1.2:1)
      for(let k=0;k<=n;k++){
        const a=turn*k/n,f=ribs[k%n]
        const strata=.041*cos(3*a+phase)+.064*sin(a*7+phase)+.09*sin(5*a)+f*.18
        const radius=r*(1+strata+.058*cos(a*4+t*7))*T.MathUtils.lerp(1,erosion,T.MathUtils.smoothstep(t,.48,.96))
        const dx=width*(radius*squash(cos(a))+t*.25*tilt)
        const dz=thickness*radius*squash(sin(a))
        const y=h*t+width*(.029*f+.028*sin(a*3+phase)+.024*sin(a*6+t))*(j===15?0:1)
        positions.push(x+dx,base+y,z+dz)
        const value=brightness*(.81+.49*f)*(.76+.18*cos(a*3+phase))
        colours.push(value*1.13,value*(.66+t*.19),value*.66)
        uv.push(phase+k/n*width*.53,y*.099+tilt)
        if(j&&k){
          const i=key+j*(n+1)+k
          triangles.push(i-n-2,i-1,i-n-1,i-n-1,i-1,i)
        }
      }
    }
    const peak=positions.length/3
    positions.push(x+width*.25*tilt,top,z)
    colours.push(1.1,.91,.74)
    uv.push(phase+.25,tilt+h*.099)
    for(let i=peak-n-1;i<peak-1;i++)triangles.push(i,peak,i+1)
  }
  const geom=new T.BufferGeometry()
  geom.setIndex(triangles)
  for(const [key,array,size] of [['position',positions,3],['color',colours,3],['uv',uv,2]])
    geom.setAttribute(key,new T.Float32BufferAttribute(array,size))
  geom.computeVertexNormals()
  return geom
}

export function createCanyon({rock,low,gain={value:1},blue={value:1}}) {
  const group=new T.Group(),layers=[]
  group.name='Painted gorge'
  let seed=75957
  const rng=()=> (seed=seed*16807%2147483647)/2147483647
  // Fill the far side of the canyon with scattered light. Haze increases
  // below the rim, preserving the deep blue sky above the sunlit towers.
  const sandstone=new T.MeshStandardMaterial({...rock,vertexColors:true,name:'Sandstone',
    roughness:.96,normalScale:new T.Vector2(.81,.81),envMapIntensity:.17})
  sandstone.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{mistLight:blue,mistGain:gain})
    s.fragmentShader='uniform float mistLight, mistGain;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
      float d=length(vViewPosition);
      float level=(vec4(-vViewPosition,1.)*viewMatrix).y;
      float depth=1.-exp(-max(d-17.,0.)*.0043-max(-level,0.)*.025);
      vec3 aerosol=mix(vec3(.49,.32,.205),vec3(.48,.58,.78),smoothstep(25.,174.,d));
      outgoingLight=mix(outgoingLight*vec3(.87,.8,.72),aerosol*mistLight,depth)*mistGain;
      #include <opaque_fragment>`)
  }
  // Repeat each belt beyond both edges of the widest supported lens.
  function belt(label,period,ratio,spires) {
    const chunks=[]
    for(let i=0;i<spires.length;i+=9)chunks.push(outcrop(rng,low,spires.slice(i,i+9)))
    const row=new T.Group()
    row.name=label
    for(let i=-1;i<=1;i++)for(const g of chunks){
      const m=new T.Mesh(g,sandstone)
      m.position.x=i*period
      m.name=label
      row.add(m)
    }
    group.add(row)
    layers.push({row,period,ratio})
  }
  for(const [z,step,width,ratio,peak] of [[-208,39,37,.105,32],[-128,32,20,.24,21],[-68,37,12,.52,14]]){
    const spires=[]
    for(let i=-6;i<=6;i++){
      const x=i*step+step*(rng()-.5)*.38, y=peak*(rng()*1.18-.24)
      const w=(rng()*.69+.66)*width,bottom=-69
      spires.push([x,y,z+rng()*11,w,bottom,w*.81])
      if(i%3!==0)spires.push([x+w*.74,y*(.5+rng()*.68)-3,z+w*.26,w*.38,-44,w*.34])
    }
    belt('Escarpment '+-z,step*13,ratio,spires)
  }
  const nearby=[]
  for(let i=-4;i<=4;i++){
    const x=i*47
    if(i===2)continue
    const y=i===1?-11:i%3===0?7:10*rng()-9
    nearby.push([x,y,-36,9,-28,8],[x-5,y-1.8,-31,5,-28,5],
      [x+6,y+1,-35,4,-21,5],[x-9,-4,-28,7,-24,6],[x+14,-7,-29,7,-23,6])
  }
  nearby.push([66,11,-49,9,-34,8],[70,7,-47,5,-29,7],
    [108,9,-50,11,-39,9],[115,13,-52,7,-31,6],
    [65,14,-48,3,-11,4],[118,12,-48,3,-9,4])
  belt('Chimneys',423,.81,nearby)
  const arch=rockWindow(rng,low)
  const near=layers.at(-1)
  for(let i=-1;i<=1;i++){
    const rock=new T.Mesh(arch,sandstone)
    rock.name='Wind arch'
    rock.position.set(i*near.period+87,0,-49)
    near.row.add(rock)
  }
  return {group,update(distance){
    for(const {row,period,ratio} of layers)row.position.x=period*.5-((distance*ratio+period*.5)%period)
  }}
}


// Sculpt both the underside of the arch and its eroded crown. The opening
// frames the next ridge when the observation platform clears the camera.
function rockWindow(rng,low){
  const g=new T.BufferGeometry(),p=[],rgb=[],uv=[],idx=[]
  const n=low?46:99,sides=low?16:30
  for(let i=0;i<=n;i++){
    const t=i/n,u=t*2-1
    const width=3.2+4*u**4+.5*sin(t*13)
    const top=9.6+.49*cos(u*5)+.39*sin(u*18)+.23*cos(38*u)
    const bottom=6.2-6*u*u-15*u**6+.32*sin(9*u)
    const r=(top-bottom)/2
    const jitter=.06*sin(u*28)+.13*(rng()-.5)
    let firstFault
    for(let j=0;j<=sides;j++){
      // Keep the same random sequence for later rings, even at the UV seam.
      const a=j===sides?0:turn*j/sides,sample=rng()
      const fault=j===sides?firstFault:.043*(sample-.5)+.042*sin(8*a)+.016*cos(17*a+u)+jitter
      if(j===0)firstFault=fault
      const height=squash(sin(a))
      p.push(20*u,top-r+height*r*(1+fault),width*squash(cos(a))*(1+fault)+sin(u*3))
      const tint=(.49+.29*height)*(1+1.85*fault)
      rgb.push(tint*1.19,tint*.82,tint*.72)
      uv.push(t*5.8,2*j/sides)
      if(i&&j){
        const k=i*(sides+1)+j
        idx.push(k-sides-2,k-1,k,k-sides-2,k,k-sides-1)
      }
    }
  }
  g.setIndex(idx)
  for(const [name,data,size] of [['position',p,3],['color',rgb,3],['uv',uv,2]])
    g.setAttribute(name,new T.Float32BufferAttribute(data,size))
  g.computeVertexNormals()
  // Separate UV endpoints share one shading normal around the rock.
  const normal=g.getAttribute('normal'),a=new T.Vector3(),b=new T.Vector3()
  for(let first=0;first<normal.count;first+=sides+1){
    const last=first+sides
    a.fromBufferAttribute(normal,first).add(b.fromBufferAttribute(normal,last)).normalize()
    normal.setXYZ(first,a.x,a.y,a.z)
    normal.copyAt(last,normal,first)
  }
  return g
}
