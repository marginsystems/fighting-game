// Original keys adapted from two Bruce Hardcastle demonstrations. See credits.md
// and measurements.json. Time in Last Rites ticks. Match owns world travel and pauses.
// Planted positions mark the ball of the boot in Ranger's high guard.
const lead = [.247,-.172,-7,0,0,6]
const rear = [-.31,.267,35,0,6,8]
const guard = {
  from:'stance', root:[-.115,-.099,-.008], turn:[21,4,0], waist:[2,3,0], chest:[4,3,0],
  neck:[0,-6,0], head:[5,9,0], aL:[.56,12,14,17], aR:[.42,16,-8,19],
  hL:['fist',74,0,0], hR:['fist',71,0,0], pL:lead, pR:rear
}
export const KICKS = {
  // Front Kick 756770, frames 112–132. The support step closes Ranger's
  // longer stance. The knee rises first, then the boot drives forward.
  frontKick:{keys:[
    [0,guard],
    [3,{root:[-.065,-.13,-.06], turn:[24,4,2], pR:[-.23,.237,36,.05,18,6], aL:[.51,14,10,16]}],
    [6,{root:[-.034,-.089,-.012], turn:[26,-1,4], pR:[-.071,.14,43,0,5,6], pL:[.247,-.172,-7,0,0,6], aR:[.43,18,-8,13]}],
    [7,{root:[-.044,-.072,.028], turn:[27,-4,4], pL:[.27,-.135,-4,.072,8,3], pR:[-.071,.14,44,0,2,6]}],
    [10,{kL:[.749,-60,1,3,1]}],
    [12,{root:[-.028,-.055,.065], turn:[29,-9,5], kL:[.68,-43,3,35,0], waist:[-5,0,0], chest:[-7,2,0], aL:[.5,12,6,12], aR:[.44,19,-8,13]}],
    [15,{root:[.003,-.041,.067], turn:[29,-13,4], kL:[.84,-13,3,28,0], waist:[-5,-2,0], chest:[-7,0,0], head:[3,12,0]}],
    [16,{kL:[.956,-2,3,24,0]}],
    [17,{root:[.026,-.043,.06], turn:[27,-14,4], kL:[.976,1,3,21,0], aL:[.52,9,8,15]},'snap'],
    [19,{root:[.024,-.043,.061], turn:[26,-14,4], kL:[.971,0,3,20,0]}],
    [23,{root:[-.005,-.068,.061], turn:[26,-10,4], kL:[.797,-23,4,30,0], waist:[-4,1,0], chest:[-3,3,0]}],
    [26,{root:[-.039,-.083,.034], turn:[25,-4,3], kL:[.739,-54,1,35,3], head:[4,9,0]}],
    [28,{root:[-.024,-.093,.008], turn:[24,0,3], kL:[.807,-63,1,6,4]}],
    [32,{pL:[.271,-.15,-5,.025,6,4]}],
    [33,{root:[-.016,-.114,-.06], turn:[24,5,2], pL:lead, pR:[-.071,.14,38,0,11,6], aL:[.54,10,13,15]}],
    [37,{root:[-.078,-.109,-.04], turn:[21,5,0], pR:[-.233,.23,34,.047,17,8]}],
    [41,guard],
  ]},
  // Round Kick 756811, frames 154–188. Rear knee swings outside the line,
  // right arm counterbalances and the left foot pivots on the planted ball.
  roundKick:{keys:[
    [0,guard],
    [4,{root:[-.046,-.133,-.041], turn:[27,6,2], pL:[.247,-.172,-16,.043,6,4], aR:[.52,9,-10,20]}],
    [7,{root:[.021,-.119,-.069], turn:[12,2,4], pL:[.28,-.18,-42,0,11,4], pR:[-.31,.267,29,0,31,3], aR:[.72,2,-5,21], aL:[.46,15,18,14]}],
    [8,{root:[.06,-.104,-.081], turn:[-5,-4,5], pR:[-.28,.29,28,.053,18,10], pL:[.28,-.18,-56,0,14,3], waist:[-7,1,2], chest:[7,2,1]}],
    [12,{kR:[.771,-57,119,12,12]}],
    [13,{root:[.094,-.077,-.105], turn:[-24,-8,6], kR:[.753,-50,104,42,11], pL:[.28,-.18,-74,0,18,5], aR:[.84,-13,14,22], aL:[.429,14,27,10], chest:[5,0,2]}],
    [16,{root:[.126,-.063,-.112], turn:[-40,-12,5], kR:[.806,-41,66,49,35], pL:[.28,-.18,-96,0,22,11], aR:[.82,-32,40,14], neck:[3,-2,1], head:[1,14,5]}],
    [19,{root:[.156,-.056,-.11], turn:[-57,-16,3], kR:[.904,-35,32,55,52], pL:[.28,-.18,-110,0,20,16], aR:[.84,-57,71,5], waist:[-7,-3,0], chest:[16,1,-3]}],
    [21,{kR:[.983,-25,8,52,66]}],
    [22,{root:[.182,-.049,-.108], turn:[-65,-17,1], kR:[.991,-24,4,50,68], aR:[.88,-62,100,6], aL:[.47,16,35,14]},'snap'],
    [25,{root:[.183,-.051,-.101], turn:[-67,-20,0], kR:[.988,-23,-2,52,69], pL:[.28,-.18,-114,0,18,16], chest:[13,-2,-4]}],
    [30,{root:[.154,-.064,-.087], turn:[-56,-14,1], kR:[.938,-26,7,50,50], aR:[.76,-46,43,15], waist:[-3,-2,0], chest:[14,2,0]}],
    [34,{root:[.084,-.075,-.069], turn:[-26,-7,1], kR:[.72,-57,29,44,16], pL:[.28,-.18,-88,0,19,6], aR:[.55,-10,15,12], aL:[.49,11,21,11]}],
    [37,{root:[.018,-.082,-.052], turn:[-2,1,2], kR:[.647,-93,5,22,7], pL:[.28,-.18,-58,0,11,5], aR:[.42,16,-7,14]}],
    [39,{root:[-.061,-.102,-.028], turn:[19,6,2], kR:[.674,-105,-19,8,8], head:[4,8,1], pL:[.28,-.18,-32,0,7,6]}],
    [43,{pR:[-.299,.258,30,.046,5,9]}],
    [44,{root:[-.131,-.144,-.003], turn:[26,9,2], pR:rear, pL:[.28,-.18,-19,0,4,4]}],
    [47,{root:[-.125,-.123,-.002], pL:[.26,-.175,-9,.027,7,5]}],
    [51,guard],
  ]}
}

// The default clip compiles kr/kp/ky from zero when a planted leg first
// leaves the floor. Seed those dormant spherical targets on either side of
// the free swing so the IK solver blends between two plausible leg poses.
export function prepareKicks(anim,animIx) {
  for (const [name,side] of [['frontKick','L'],['roundKick','R']]) {
    const clip=anim.clips[name]
    const leg=clip.keys.filter(k=>k.v[animIx['km'+side]]===1)
    const a=leg[0], b=leg.at(-1)
    for (const k of clip.keys) {
      const target=k.f<a.f?a:k.f>b.f?b:null
      if(!target)continue
      for (const c of ['kr','kp','ky']) {
        const id=animIx[c+side]
        k.v[id]=target.v[id]
      }
    }
    clip.slopes()
  }
  return anim
}
