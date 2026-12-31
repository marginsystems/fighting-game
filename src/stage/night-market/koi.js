// A festival carp bent from bamboo hoops and stitched panels of dyed silk.
// The long crossbar is its hinge. All trim, cords and ribs share one draw.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const { sin, cos, PI, sqrt }=Math
const tau=PI*2
const ink=[.009,.016,.021], vermilion=[.88,.047,.011], gold=[1,.47,.088]
const rust=[.193,.019,.008], pearl=[.89,.568,.281], indigo=[.018,.077,.096]
const V=(...p)=>new THREE.Vector3(...p)
const crossbar=1.09, yaw=.26

// Coordinates in the lantern's own frame. Keep these aligned with the
// hanging basket in the warm field when rearranging the stalls.
export const basket=[.66,2.44,-3.64]
export const wicks=[-.585,-.124,.316].map(x=>[
  basket[0]+x*cos(yaw),basket[1],basket[2]-x*sin(yaw)
])

export function supports({turn}){
  for(const x of [-2.07,2.29]){
    const px=basket[0]+x*cos(yaw),pz=basket[2]-x*sin(yaw)
    // Foot plates land on the sloping roof at the two ends of the beam.
    const base=x<0?2.28:2.38
    const h=basket[1]+crossbar-base
    turn('wood',[1.65,.5,.36],px,base,pz,[[.043,0],[.04,h+.096],[.004,h+.124]],12)
    for(const y of [.22,h-.081]){
      turn('metal',[1,.89,.56],px,base+y,pz,[[.052,0],[.052,.13]],12)
    }
  }
}

function frame(simple){
  const parts=[]
  function piece(g,dye,kind=0){
    const {position,uv}=g.attributes
    const rgb=new THREE.Float32BufferAttribute(new Float32Array(3*position.count),3)
    const part=new THREE.Float32BufferAttribute(new Float32Array(position.count),1)
    for(let i=0;i<position.count;i++){
      const c=typeof dye==='function'?dye(uv.getX(i),uv.getY(i)):dye
      rgb.setXYZ(i,...c)
      part.setX(i,kind)
    }
    g.setAttribute('color',rgb)
    g.setAttribute('part',part)
    parts.push(g)
  }
  function skin(cols,rows,point,dye,kind){
    const g=new THREE.PlaneGeometry(1,1,cols,rows)
    const {position,uv}=g.attributes
    for(let i=0;i<position.count;i++){
      const p=point(uv.getX(i),uv.getY(i))
      position.setXYZ(i,p.x,p.y,p.z)
    }
    g.computeVertexNormals()
    piece(g,dye,kind)
  }
  function tube(path,r,c,emits=false){
    const line=path.length===2
    const curve=line?new THREE.LineCurve3(...path):new THREE.CatmullRomCurve3(path)
    const segments=line?1:simple?path.length:Math.ceil(1.5*path.length)
    const g=new THREE.TubeGeometry(curve,segments,r,simple?4:6)
    piece(g,c,emits?3:0)
  }
  function bead(p,rx,ry,rz,c,glow=false){
    piece(new THREE.SphereGeometry(1,simple?10:18,simple?7:11)
      .scale(rx,ry,rz).translate(p.x,p.y,p.z),c,glow?3:0)
  }
  // Full shoulder and a narrow tail stock. The jaw ring sits lower than
  // the cheek. Each rib follows the lopsided section of its own hoop.
  function flank(u,v,extra=0){
    const a=tau*v, bulge=sin(PI*Math.pow(u,.67))
    const r=.114-.044*u+.245*bulge+extra+.0035*sin(18*PI*u)**2
    return V(-1.066+1.641*u,-.092+.14*u+.061*sin(tau*u)+r*sin(a),
      -.068*sin(PI*u)+r*.785*cos(a))
  }
  // Continuous dye bleeds let both Blender and the runtime interpolate
  // across the hand-painted borders without exposing the triangle grid.
  const blend=(a,b,k)=>a.map((c,i)=>c+(b[i]-c)*k)
  const smooth=(a,b,v)=>THREE.MathUtils.smoothstep(v,a,b)
  const dye=(u,v)=>{
    const h=sin(v*tau)
    const d=sin(16*u+2.2*h)+.39*cos(24*u-2*h)+.22*sin(34*u+4*h)
    const body=smooth(.30,.34,u)
    let c=blend(vermilion,rust,smooth(.19,1.47,d)*body)
    c=blend(c,pearl,(1-smooth(-.9,-.45,d))*body*.92)
    c=blend(c,pearl,1-smooth(-.75,-.53,h-.066*sin(21*u)))
    c=blend(c,indigo,smooth(.674,.936,h+.095*sin(18*u)))
    const band=Math.max(1-smooth(.027,.049,u),smooth(.916,.952,u),
      1-smooth(.006,.024,Math.abs(u-.294)))
    return blend(c,gold,band)
  }
  skin(simple?54:108,simple?36:80,flank,dye,1)
  function hoop(u,r,c,sweep=0){
    const n=simple?16:32
    tube(Array.from({length:n+1},(_,i)=>flank(u+sweep*cos(tau*i/n)**2,i/n,.003)),r,c,c===gold)
  }
  for(const u of [0,.036,.279,.305,.927,.968,1])hoop(u,u===0?.012:.006,u===.036||u===.305||u===.968?gold:rust)
  hoop(.205,.008,ink,.052)
  hoop(.222,.006,gold,.052)
  bead(V(-1.058,-.092,0),.009,.112,.09,rust)
  // The two lobes are separate fans. A pleat runs from each bamboo ray to
  // its scalloped outer edge. The trailing tips can flex in the wind.
  function fan(at,count,colours){
    skin(simple?8:16,count*(simple?2:5),at,(u,v)=>{
      const stripe=sin(v*PI*count)**2
      const dye=u>.877?colours[2]:colours[u<.23?0:1]
      return dye.map(k=>k*(.62+.38*stripe))
    },2)
    for(let i=0;i<=count;i++){
      if(simple&&i%2&&i!==count)continue
      tube(Array.from({length:6},(_,j)=>at(j/5,i/count)),i===0||i===count?.006:.003,
        i===0||i===count?gold:rust,true)
    }
  }
  for(const side of [-1,1]){
    fan((u,v)=>{
      const notch=.041*sin(6*PI*v)**2
      return V(.545+u*(.419+.29*v+.076*sin(PI*v)-notch),
        .048+side*(.059*v+u*(.044+v*(side>0?.389:.268))-.044*sin(PI*u)),
        -.021+.114*sin(u*PI*1.46)*(.7+v)+.024*u*cos(v*tau*6))
    },6,[gold,vermilion,pearl])
    const eye=flank(.138,side>0?.026:.474)
    for(const [offset,r,d,c,emit] of [[.006,.099,.025,ink,false],[.021,.087,.023,gold,true],
      [.039,.064,.017,indigo,false],[.049,.045,.021,ink,false],[.063,.014,.009,pearl,true]]){
      const glint=r<.02
      bead(eye.clone().add(V(glint?-.033:r<.05?-.011:0,glint?.019:0,side*offset)),r,r,d,c,emit)
    }
    tube([V(-1.065,-.122,.089*side),V(-1.117,-.228,.131*side),V(-1.021,-.36,.173*side),
      V(-.841,-.409,.2*side),V(-.725,-.374,.177*side)],.007,gold,true)
    fan((u,v)=>V(-.623+.146*v+u*(.19+.163*v),
      -.139+.062*v-u*(.239-.142*v)-.066*sin(u*PI),
      side*(.158+u*(.187+.096*v)+.017*u*sin(tau*5*v))-.048),5,[gold,vermilion,gold])
  }
  fan((u,v)=>{
    const p=flank(.327+.527*v,.25,-.019)
    return p.add(V(u*(.194+.073*v),u*(.219-.101*v-.036*sin(7*PI*v)**2),.032*u*cos(tau*7*v)))
  },7,[rust,vermilion,gold])
  for(const u of [.178,.836]){
    const top=flank(u,.25)
    const pivot=V(top.x,crossbar,0)
    for(const v of [.17,.33])tube([pivot,flank(u,v)],.0055,ink)
    bead(pivot,.026,.033,.026,gold)
  }
  tube([V(-2.07,crossbar,0),V(2.29,crossbar,0)],.02,rust)
  const mesh=mergeGeometries(parts)
  mesh.translate(0,-crossbar,0)
  return mesh
}

const vertexShader=/* glsl */`
  attribute float part;
  uniform float clock,flutter;
  varying vec3 tint,n,p;
  varying float kind;
  varying vec2 tile;
  void main(){
    vec3 local=position;
    float tail=smoothstep(.51,1.24,local.x)*(1.-smoothstep(-.36,0.,local.y))*
      (1.-smoothstep(1.36,1.84,local.x));
    local.z+=tail*(.103*sin(clock*2.21-local.x*4.6+local.y*1.6)
      +flutter*.157*sin(clock*7.49-local.x*4.));
    local.y+=tail*flutter*.107*cos(clock*6.3-local.x*6.);
    local.y+=.022*tail*cos(clock*2.78-local.x*5.);
    p=(modelMatrix*vec4(local,1.)).xyz;
    n=normalize(mat3(modelMatrix)*normal);
    kind=part;
    tile=uv;
    tint=color;
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`

const fragmentShader=/* glsl */`
  uniform sampler2D silk, silkNormal, silkARM;
  uniform float lamps,blue,gain;
  varying vec3 tint,n,p;
  varying float kind;
  varying vec2 tile;
  // Arcs of gold leaf printed over the dye, staggered by half a scale.
  float scales(vec2 st) {
    vec2 q=st*vec2(15.,16.);
    q.x-=.5*mod(floor(q.y),2.);
    float y=fract(q.y)-.5;
    float x=fract(q.x+.89*y*y);
    float w=15.*fwidth(st.x)+11.2*fwidth(st.y);
    float leaf=1.-smoothstep(.017,.039+w*.47,abs(x-.58));
    float border=1.-smoothstep(.048,.103+w*.46,abs(x-.595));
    return (1.56*leaf-.67*border)*(1.-smoothstep(.21,.94,w));
  }
  void main(){
    vec2 uv=tile*vec2(1.63,1.84);
    vec3 relief=texture2D(silkNormal,uv).rgb*2.-1.;
    vec2 weave=texture2D(silkARM,uv).rg;
    float cloth=texture2D(silk,uv).r;
    vec3 view=normalize(cameraPosition-p);
    vec3 normal=normalize(n+vec3(relief.xy*.14,0.));
    float wrap=abs(dot(normal,view));
    float key=max(0.,dot(normal,normalize(vec3(-.51,.72,.45))));
    float shine=pow(max(0.,dot(normal,normalize(view+vec3(-.5,.8,.31)))),mix(78.,19.,weave.g));
    vec3 pigment=tint;
    float lumen=0.;
    if(kind>.5){
      float edge=.31+.69*sqrt(wrap);
      if(kind<1.5){
        float ink=scales(tile)*smoothstep(.29,.33,tile.x)*(1.-smoothstep(.9,.95,tile.x));
        pigment=mix(pigment,vec3(.95,.478,.125),max(0.,ink))*(1.+min(0.,ink));
        float crest=tile.y*12.;
        float seam=abs(fract(crest+.5)-.5);
        float thread=1.-smoothstep(.009,.026+fwidth(crest)*.48,seam);
        pigment*=1.-.49*thread;
        float u=tile.x*18.;
        float rib=1.-smoothstep(.012,.043+fwidth(u)*.52,abs(fract(u+.5)-.5));
        float wick=.37+.49*sin(3.141593*tile.x)
          +.27*pow(max(0.,sin(20.*tile.x-1.4)),2.);
        lumen=1.19*edge*wick*(1.-.51*rib);
      }else{
        lumen=kind<2.5?.84*edge:.765;
      }
    }
    vec3 ambient=blue*vec3(.14,.27,.43)*(.34+.81*key);
    vec3 c=pigment*(ambient+lamps*(vec3(.163,.079,.03)+lumen))*(.58+.97*cloth)*weave.r;
    c+=shine*.75*(vec3(.1,.21,.32)*blue+vec3(.51,.26,.1)*lamps);
    float haze=.35*smoothstep(4.,17.,distance(p,cameraPosition));
    gl_FragColor=vec4(gain*mix(c,vec3(.028,.106,.184)*blue,haze),1.);
  }`

export function hangCarp({group,uniforms,textures,simple}){
  const flutter={value:0}
  const material=new THREE.ShaderMaterial({
    name:'Koi silk',vertexColors:true,side:THREE.DoubleSide,vertexShader,fragmentShader,
    uniforms:{...uniforms,flutter,silkNormal:{value:textures['silk-n']},silkARM:{value:textures['silk-arm']}}
  })
  const fish=new THREE.Mesh(frame(simple),material)
  // Raycasting normally sees a mesh's rest vertices. Evaluate just the
  // moving tips on demand so the clickable silhouette follows the shader.
  fish.geometry.computeBoundingSphere()
  fish.geometry.boundingSphere.radius+=.29
  const smooth=THREE.MathUtils.smoothstep
  fish.getVertexPosition=function(index,out){
    out.fromBufferAttribute(this.geometry.attributes.position,index)
    const {x,y}=out
    if(x<=.51||x>=1.84||y>=0)return out
    const t=uniforms.clock.value,wind=flutter.value
    const tail=smooth(x,.51,1.24)*(1-smooth(y,-.36,0))*(1-smooth(x,1.36,1.84))
    out.z+=tail*(.103*sin(t*2.21-x*4.6+y*1.6)+wind*.157*sin(t*7.49-x*4.))
    out.y+=tail*(wind*.107*cos(t*6.3-x*6.)+.022*cos(t*2.78-x*5.))
    return out
  }
  fish.name='Silk carp'
  fish.position.set(basket[0],basket[1]+crossbar,basket[2])
  fish.rotation.order='YXZ'
  fish.rotation.y=yaw
  group.add(fish)
  let angle=0,speed=0
  return {
    mesh:fish,
    shake(x,power){
      const kick=Math.min(2,power/(1+Math.abs(x-basket[0])))
      speed=Math.min(.88,speed+kick*.37)
      flutter.value=Math.min(1,flutter.value+kick*.49)
    },
    update(dt){
      const steps=Math.max(1,Math.ceil(dt/.018)),h=dt/steps
      for(let i=0;i<steps;i++){
        speed-=h*(9.81/crossbar*angle+1.36*speed)
        angle+=h*speed
      }
      flutter.value*=Math.exp(-1.96*dt)
      const t=uniforms.clock.value
      fish.rotation.x=.053*sin(1.36*t)+.022*sin(2.016*t)+angle
      uniforms.koiAt.value.set(-.14,-crossbar,0).applyQuaternion(fish.quaternion).add(fish.position)
    },
    reset(){speed=angle=flutter.value=0}
  }
}
