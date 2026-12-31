import { BALL, BOLT, FULL_BALL, stormbreak, TEMPEST } from './lightning.js'
import { moves } from './runtime/moves.mjs'
import { FOOTWORK_SPEED } from './footwork.js'

// The simulation knows the ticks of contact. Animation sampling never decides damage.
const strike = (clip, name, total, from, reach, height, level, kind, dmg, stop, stun, push, step, more={}) => ({
  clip,name,total,step,shots:[],hits:[{from,to:from+2,box:[.09,height-.17,reach,height+.14],
    meet:height,level,kind,dmg,stop,stun,guard:kind==='heavy'?16:11,push}],...more
})
function punch(hand, reach, y, kind, dmg, stop, stun, push, step, chain){
  const {id,name,length,impact}=moves[hand]
  return strike(id,name,length,impact,reach,y,hand===4||hand===-3?'mid':'high',kind,dmg,stop,stun,push,step,{hand,chain})
}
export function createMage(base, recorded){
  const string=['AA','B','C','dA','dB','dC']
  const kit={
    bS:{...BOLT},
    bSS:{...BALL},
    T:{...TEMPEST},
    A:punch(1,.865,1.54,'light',39,6,17,.7,.37,string),
    AA:punch(1,.865,1.54,'light',27,5,16,.5,.22,string.slice(1)),
    B:punch(-1,.865,1.54,'solid',72,8,22,1.5,.745,['C','dC','dB']),
    C:punch(3,.89,1.54,'heavy',111,11,28,3,.945,[]),
    dA:punch(4,.865,1.13,'light',43,6,18,.6,.30,['B','C','dC','dB']),
    dC:punch(-3,.865,1.49,'heavy',88,11,30,2,.48,[]),
    S:strike('frontKick','Lead front kick',34,13,1.064,1.031,'mid','solid',86,8,25,3.9,.23,{special:true}),
    fS:strike('roundKick','Low round kick',44,16,1.211,.607,'low','heavy',114,10,28,3.4,.33,{special:true}),
    dS:{name:'Defensive roll',clip:'roll',hand:5,special:true,evade:true,duck:[[6,23,1.09]],total:34,shots:[],hits:[]}
  }
  Object.assign(kit.AA,{name:'Quick second jab',total:16,again:true})
  Object.assign(kit.AA.hits[0],{from:5,to:7})
  // Keep the first contact sharp. Give a blocked double jab or hook
  // enough recovery to punish, and let opponents recognise repeated jabs.
  kit.A.next='AA'
  kit.AA.pace=[[8,16,.52]]
  kit.C.pace=[[17,29,.68]]
  kit.AA.hits[0].guard=8
  kit.C.hits[0].guard=13
  kit.dA.duck=[[6,15,1.34]]
  kit.dC.chase=true
  kit.dC.invulnerable=[1,5]
  kit.dC.hits[0].launch=[1.3,6.75]
  kit.fS.hits[0].trip=[2.6,3.8]
  // The down-medium is the same low kick, available in a normal string.
  kit.dB={...kit.fS,step:.145,total:37,special:false,hits:[{...kit.fS.hits[0],from:14,to:16,dmg:81}]}
  function armoredKick(move, hit) {
    return {...move, hot:true, cost:1, armor:[3,move.hits[0].from-2,1], hits:[{...move.hits[0],...hit}]}
  }
  kit['S+']=armoredKick(kit.S,{wall:true,push:5,dmg:126})
  kit['fS+']=armoredKick(kit.fS,{trip:[3.6,5],dmg:150})
  kit['bS+']={...FULL_BALL}
  // Down + meter casts an uppercut. Down + special remains the roll.
  // Match.named and keysOf use dS+ for this input on every fighter.
  kit['dS+']={...kit.dC,name:'Rising uppercut',hot:true,special:true,cost:1,
    hits:[{...kit.dC.hits[0],launch:[1.5,7.2],dmg:122}],invulnerable:[1,14]}
  // The game records button IDs for drills, AI, audio and replays.
  // Keep the sampled motion name separate so the two jabs remain distinct.
  for (const [id,d] of Object.entries(kit)) {
    d.id=id
    d.hot=id.endsWith('+')
    d.motion=d.clip
    d.clip=id.replace('+','')
  }
  kit.bSS.clip='bS'          // one cast, whichever of the two comes out of it
  kit.bS.charged=stormbreak(kit.bS)
  // The inherited jumps use the free-body rig and the recorded contact
  // heights. Keep these copies separate from Sable's unchanged tables.
  for(const id of ['jA','jB','jC','jS','jS+']){
    const air=base.moves[id]
    kit[id]={...air,hits:air.hits.map((h,i)=>({...h,meet:recorded.moves[id].hits[i].meet}))}
    if(air.special)kit[id].name='Falling Star'
  }
  return {...base,...FOOTWORK_SPEED,name:'DAWN MAGE',presentation:'ranger',tall:1.78,front:.18,wide:.34,chin:1.41,
    hp:1060,moves:{...base.moves,...kit}}
}
