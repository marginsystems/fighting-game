// Normalized image-space targets. 2D displacements have no assumed metric depth.
import model from './motion.json' with {type:'json'}
export const clamp=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x))
export const smooth=u=>u*u*(3-2*u)
function predict(params,x){
  for(let i=0;i<params.length;i+=2){
    const w=params[i],z=params[i+1].slice()
    for(let j=0;j<x.length;j++){
      const a=x[j],r=w[j]
      for(let k=0;k<z.length;k++)z[k]+=a*r[k]
    }
    x=i+2===params.length?z:z.map(Math.tanh)
  }
  return x
}
const selectors=new Map(model.actions.map((k,i)=>[k,model.actions.map((_,j)=>+(j===i))]))
export function phase(name,t){
  t=clamp(t)
  const a=t*Math.PI
  return predict(model.phase,[...selectors.get(name),2*t-1,Math.sin(a),Math.cos(a),Math.sin(2*a),Math.cos(2*a)])
}
// Signed velocity along a handover divided by the average velocity required.
// One shared projection keeps joints together in the blend.
export function momentum(previous,current,goal,duration,df){
  if(!previous||df<=0)return 0
  let along=0,norm=0
  for(let i=0;i<current.length;i++){
    const d=goal[i]-current[i]
    along+=(current[i]-previous[i])*d
    norm+=d*d
  }
  return norm<1e-7?0:clamp(along*duration/(df*norm),-1,3)
}
export function bridge(u,speed){
  if(u<=0||u>=1)return clamp(u)
  const r=predict(model.bridge,[2*u-1,(clamp(speed,-1,3)-1)/2])[0]
  return clamp(u+u*(1-u)*r)
}
const endpoints=new Map()
export function transfer(id,t,quick=false){
  if(t<=0||t>=1)return clamp(t)
  if(!endpoints.has(id))endpoints.set(id,[phase(id,0)[0],phase(id,1)[0]])
  const [a,b]=endpoints.get(id)
  const displacement=clamp((phase(id,t)[0]-a)/(b-a))
  // The isolated slow transfers fit their demonstration. Faster shuffles
  // differ, so blend toward a constant transfer rate for short windows.
  const gain=quick?.25:.82
  return gain*displacement+(1-gain)*t
}
