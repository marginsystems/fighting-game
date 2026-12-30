import {bridge,momentum} from '../neural/predict.js'
// Durations are 60 Hz gameplay ticks. Pose generation, time and input have
// separate responsibilities. No button event owns the running pose clock.
const ease=t=>t*t*(3-2*t)
function sample(m,f){
 const t=m.sample(Math.max(0,Math.min(f,m.length))),i=Math.floor(t)
 const a=m.frames[i],b=m.frames[i+1]??a
 return {p:a.p.clone().lerp(b.p,t-i),q:a.q.map((x,j)=>x.clone().slerp(b.q[j],t-i))}
}
export function join(m,previous,at,compact){
 // Match the actual outgoing pose. Carry the last bit of the retracting
 // hand's motion into the start of the shorter second punch.
 const newMove=Math.abs(m.hand)>2||Math.abs(previous.hand)>2
 const guarding=previous.defense||m.defense||(newMove&&!(previous.hand===-1&&m.hand===3))
 const fade=guarding?(previous.defense?6.6:5.6):compact?3.8:newMove?3.5:2.2
 const lead=guarding?4.8:compact?1.45:1.7
 if(compact){
   // Skip the part of the next wind-up already covered by the outgoing
   // arm. A late second tap after a deeper recovery needs a longer stroke.
   const recovery=m.length-m.impact
   const remaining=Math.min(1,Math.max(0,(previous.length-at)/(previous.length-previous.impact-5)))
   const skip=4.25*remaining
   const first=m.impact
   const outgoing=m.frames.slice(0,12).map((_,i)=>sample(m,skip+(first-skip)*i/12))
   m.frames.splice(0,12,...outgoing)
   m.impact=5
   m.length=m.impact+recovery
   m.sample=f=>f<m.impact?12*f/m.impact:12+20*(f-m.impact)/recovery
   m.ticks=i=>i<=12?i*m.impact/12:m.impact+(i-12)*recovery/20
 }
 // Quaternion differences in a common hemisphere approximate signed joint
 // velocities over the last tick. Project them on the new wind-up.
 const ref=sample(previous,at)
 const vector=f=>f.q.flatMap((q,i)=>q.toArray().map(c=>q.dot(ref.q[i])<0?-c:c))
 const speed=momentum(vector(sample(previous,at-1)),vector(ref),vector(sample(m,fade)),fade,1)
 for(let i=0;i<12;i++){
   const t=m.ticks(i)
   if(t>=fade)break
   const previousFrame=sample(previous,at+lead*(1-Math.exp(-t/lead)))
   const u=bridge(t/fade,speed)
   const frame=m.frames[i]
   // Plant first, then unwind the shoulder into a counter.
   const plant=guarding?ease(Math.min(1,t/4.2)):u
   frame.p.lerp(previousFrame.p,1-plant)
   frame.q.forEach((q,k)=>{
     const base=/^(pelvis|thigh_|calf_|foot_|ball_)/.test(m.bones[k])
     q.slerp(previousFrame.q[k],1-(base?plant:u))
   })
 }
 return m
}
