import {makeBalance} from './balance.js'
import {Vector3,Quaternion,Matrix4} from 'three'
import {makeFootwork} from './footwork.js'
const {abs,min,max,sqrt,exp,sin,cos,atan2,acos,hypot,PI}=Math
const V=(x=0,y=0,z=0)=>new Vector3(x,y,z)
const up=V(0,1), X=V(1), Z=V(0,0,1)
const clamp=(x,a=0,b=1)=>max(a,min(b,x))
const mix=(a,b,t)=>a+(b-a)*t
function smooth(a,b,t){const x=clamp((t-a)/(b-a));return x*x*(3-2*x)}
const hump=(a,b,c,d,t)=>smooth(a,b,t)*(1-smooth(c,d,t))
function project(point,normal){return point.addScaledVector(normal,-point.dot(normal))}
function truncated(p,prev,d){
  const dx=p.distanceTo(prev)
  if(dx>d)p.lerp(prev,1-d/dx)
  return p
}
function vec(values){return V(values[0],values[1],values[2])}
// C1 piecewise cubic Hermite interpolation. Extrema have zero slope.
// Times are non-uniform, in seconds relative to racket/ball contact.
function sample(t,frames){
  if(t<=frames[0][0])return vec(frames[0][1])
  if(t>=frames.at(-1)[0])return vec(frames.at(-1)[1])
  let i=0
  while(t>frames[i+1][0])i++
  const [a,A]=frames[i],[b,B]=frames[i+1], dt=b-a
  const [p,P]=frames[i-1]||[a-1,A],[q,Q]=frames[i+2]||[b+1,B]
  const u=clamp((t-a)/dt),v=1-u
  function slope(g,h){return g*h<=0?0:2*g*h/(g+h)}
  function component(j){
    const m=(B[j]-A[j])/dt
    const f=slope((A[j]-P[j])/(a-p),m)
    const e=slope(m,(Q[j]-B[j])/(q-b))
    return mix(A[j],B[j],u*u*(3-2*u))+dt*u*v*(v*f-u*e)
  }
  return V(component(0),component(1),component(2))
}
function joint(a,b,pole,l1,l2){
  const dir=b.clone().sub(a)
  const d=max(.001,dir.length());dir.multiplyScalar(1/d)
  const m=clamp((d*d+l1*l1-l2*l2)/(2*d),.01,l1)
  return project(pole,dir).normalize().multiplyScalar(sqrt(max(0,l1*l1-m*m))).addScaledVector(dir,m).add(a)
}
function bone(mesh,a,b,len){
  const axis=b.clone().sub(a)
  mesh.position.copy(a);mesh.scale.y=axis.length()/len
  mesh.quaternion.setFromUnitVectors(up,axis.normalize())
}
// Model forward is -Z, dominant arm +X. The hand and the strings are
// constructed as a single moving frame. Transporting the preceding normal
// avoids a 180 degree roll when a fast swing points straight at the net.
function orient(axis,face,prev,dt,twist,reset){
  let normal=project(face.clone(),axis)
  if(!reset){
    const old=up.clone().applyQuaternion(prev)
    const transport=Z.clone().applyQuaternion(prev).applyQuaternion(new Quaternion().setFromUnitVectors(old,axis))
    if(normal.lengthSq()<.001)normal=transport
    else{
      normal.normalize()
      if(normal.dot(transport)<0)normal.negate()
      const theta=acos(clamp(normal.dot(transport),-1,1))
      normal=transport.lerp(normal,min(1,twist*dt/max(theta,.001)))
    }
  }else if(normal.lengthSq()<.001)normal=project(X.clone(),axis)
  const right=axis.clone().cross(normal).normalize()
  normal.crossVectors(right,axis).normalize()
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(right,axis,normal))
}
function armMemory(){
  return {grip:V(),dir:V(),pole:V(),elbow:V(),ref:new Quaternion(),first:true}
}
// A two-link arm with a persistent elbow plane. The pole stays on the outside
// of the upper body even during a cross-body follow-through or a full reach.
function placeArm(model,mem,shoulder,wrist,pole,invTorso,chest,reset,dt,limit,hit,overhead){
  const {s,arm,fore,hand}=model
  const first=reset||mem.first
  const U=.321,F=.347
  // Keep the hand in front when it crosses the chest. Above the shoulder the
  // racket is allowed to pass behind the head as part of the service loop.
  let local=wrist.clone().sub(chest).applyQuaternion(invTorso)
  let clear=smooth(.68,.48,local.y)*smooth(-.18,.07,local.y)*smooth(.298,.078,local.x*s)
  if(clear>0&&local.z>-.21){
    local.z=mix(local.z,-.218,clear)
    wrist.copy(local).applyQuaternion(invTorso.clone().invert()).add(chest)
  }
  if(!first)truncated(wrist,mem.grip,limit*dt)
  const axis=wrist.clone().sub(shoulder)
  let d=axis.length()
  if(d<.001)axis.set(.001*s,-.15,0)
  axis.normalize()
  // A softly straightened elbow maintains a nonzero bend at the limit.
  d=clamp(d,.211,U+F-.011)
  wrist.copy(shoulder).addScaledVector(axis,d)
  let bend=project(pole,axis)
  if(bend.lengthSq()<.008)bend=project(V(s,-.35,.22),axis)
  bend.normalize()
  if(!first){
    const prev=mem.pole.clone().applyQuaternion(new Quaternion().setFromUnitVectors(mem.dir,axis))
    const alpha=atan2(axis.dot(prev.clone().cross(bend)),clamp(prev.dot(bend),-1,1))
    const angle=(8.81+hit*3+overhead*2.3)*dt
    bend=prev.applyAxisAngle(axis,clamp(alpha,-angle,angle))
  }
  // Remove the longitudinal component every frame. Even tiny residuals
  // compound when a bent elbow rotates for hundreds of frames at 120 Hz.
  project(bend,axis).normalize()
  const outside=V(.96,-.063,-.36).applyQuaternion(invTorso.clone().invert())
  const sideProj=project(outside,axis)
  if(sideProj.lengthSq()>.014){
    const p=sideProj.normalize()
    const k=bend.dot(p)
    if(k<.14){
      const dir=Math.sign(axis.dot(bend.clone().cross(p)))||1
      bend.applyAxisAngle(axis,dir*min(11.1*dt,max(0,acos(clamp(k,-1,1))-1.39)))
    }
  }
  // Keep the elbow on the outside of the rib cage while changing
  // sides. Rotate within the arm's bend plane to preserve both lengths.
  const toward=V(1,0,-1).applyQuaternion(invTorso.clone().invert())
  const along=axis.dot(toward)
  const radial=project(toward,axis)
  const center=(d*d+U*U-F*F)/(2*d)
  const r=radial.length()*sqrt(max(0,U*U-center*center))
  if(r>.001&&local.x<.305&&local.y<.65&&local.z<.04){
    radial.normalize()
    const k=clamp((.269-.205-center*along)/r,-1,1)
    const dot=bend.dot(radial)
    if(dot<k){
      const sense=Math.sign(axis.dot(bend.clone().cross(radial)))||1
      bend.applyAxisAngle(axis,sense*min(18*dt,acos(clamp(dot,-1,1))-acos(k)))
    }
  }
  const elbow=joint(shoulder,wrist,bend.clone(),U,F)
  const forearmClear=elbow.clone().sub(chest).applyQuaternion(invTorso)
  const inside=forearmClear.x*.93-forearmClear.z*.56
  if(inside<.211&&forearmClear.y<.58&&forearmClear.y>.01&&forearmClear.z>-.16&&forearmClear.x<.252){
    // Slide around the sleeve when a fast recovery folds the elbow in.
    const guard=V(.93,0,-.56).applyQuaternion(invTorso.clone().invert())
    elbow.addScaledVector(guard,min(.052,(.211-inside)*.91)).sub(shoulder).setLength(U).add(shoulder)
    wrist.sub(elbow).setLength(F).add(elbow)
    axis.copy(wrist).sub(shoulder).normalize()
    project(bend.copy(elbow).sub(shoulder),axis).normalize()
  }
  // Two almost-straight links can change bend very rapidly even when
  // the grip is moving smoothly. Limit the elbow separately, then close
  // the chain again with the original upper and forearm lengths.
  if(!first&&dt>0&&elbow.distanceTo(mem.elbow)>dt*11.7){
    truncated(elbow,mem.elbow,dt*11.7).sub(shoulder).setLength(U).add(shoulder)
    wrist.sub(elbow).setLength(F).add(elbow)
    axis.copy(wrist).sub(shoulder).normalize()
    project(bend.copy(elbow).sub(shoulder),axis).normalize()
  }
  mem.grip.copy(wrist);mem.pole.copy(bend);mem.dir.copy(axis);mem.first=false
  mem.elbow.copy(elbow)
  bone(arm,shoulder,elbow,.308)
  fore.position.copy(elbow);fore.scale.y=F/.304
  hand.position.copy(wrist)
  const axis2=wrist.clone().sub(elbow).normalize()
  fore.quaternion.copy(orient(axis2,V(.09,-.35,1),fore.quaternion,dt,6,first))
  return axis2
}
const TOSS_WRIST=[
 [0,[.458,.985,-.302]],[.085,[.532,.87,-.122]],[.179,[.588,1.053,.202]],
 [.265,[.563,1.413,.344]],[.325,[.464,1.608,.312]],[.387,[.37,1.622,.261]],
 [.443,[.323,1.628,.24]],[.49,[.375,1.819,.159]],[.527,[.454,2.012,.06]],
 [.562,[.428,2.25,-.141]],[.582,[.385,2.361,-.273]],[.60,[.332,2.421,-.396]],
 [.627,[.234,2.339,-.60]],[.678,[.038,1.953,-.802]],[.727,[-.19,1.48,-.76]],
 [.822,[-.403,.963,-.578]],[.929,[-.393,.912,-.482]],[1.042,[-.147,.944,-.543]],
 [1.24,[.169,1.044,-.556]]
]
const TOSS_AXIS=[
 [0,[.865,.49,-.15]],[.10,[.831,.02,.53]],[.196,[.60,.55,.64]],
 [.331,[-.021,.978,.218]],[.389,[-.523,.45,.704]],[.455,[-.612,-.616,.526]],
 [.495,[-.281,-.802,.538]],[.527,[.204,-.533,.813]],[.55,[.377,.016,.927]],
 [.579,[.314,.815,.495]],[.6,[.144,.975,-.178]],[.626,[-.096,.387,-.907]],
 [.668,[-.457,-.552,-.706]],[.743,[-.657,-.697,-.266]],[.856,[-.75,-.649,.116]],
 [.97,[-.885,-.36,.196]],[1.063,[-.87,.38,-.321]],[1.22,[-.244,.81,-.526]]
]
const TOSS_LEFT=[
 [0,[-.285,1.041,-.482]],[.125,[-.186,1.615,-.45]],[.227,[-.123,1.958,-.35]],
 [.312,[-.129,1.933,-.328]],[.393,[-.146,1.81,-.386]],[.469,[-.159,1.692,-.523]],
 [.54,[-.195,1.58,-.571]],[.607,[-.166,1.494,-.568]],[.706,[-.338,1.274,-.405]],
 [.837,[-.533,1.062,-.054]],[.98,[-.536,1.071,-.078]],[1.22,[-.147,1.162,-.64]]
]
// Contact handle is chosen on the wrist's feasible sphere. Project the
// preferred racket direction onto the cone that the arm can actually reach.
function contact(goal,shoulder,side,slice,volley){
  const line=goal.clone().sub(shoulder),d=max(.001,line.length());line.normalize()
  let axis=V(side,clamp((goal.y-1.105)*(volley?1.18:.94)+(slice?.075:0),-1.6,1.9),.028).normalize()
  // A low ball behind the leading hip is lifted with a dropped racket
  // head. An outstretched horizontal forehand would fold the arm through
  // the body here, particularly after a change of direction.
  const crowded=smooth(.51,-.22,goal.x*side)*smooth(.78,.02,-goal.z)
  if(crowded>0){
    const pick=V(side*clamp(.155+.94*goal.x*side,-.42,.63),clamp((goal.y-1.19)*2.57,-1,1),.643).normalize()
    axis.lerp(pick,crowded).normalize()
  }
  const c=clamp((d*d+.47*.47-.637*.637)/(2*.47*d),-1,1)
  if(axis.dot(line)<c){
    const tan=project(axis,line).normalize()
    axis=line.multiplyScalar(c).addScaledVector(tan,sqrt(max(0,1-c*c))).normalize()
  }
  return {grip:goal.clone().addScaledVector(axis,-.47),axis}
}
function strokePose(type,side,t,goal,shoulder,power){
  const fh=side===1, slice=type==='slice',volley=type==='volley'
  const contactFrame=contact(goal,shoulder,side,slice,volley)
  const A=contactFrame.axis,H=contactFrame.grip
  const low=smooth(1,.26,goal.y), high=smooth(1.32,2.28,goal.y)
  const over=smooth(1.72,2.33,goal.y)
  const pace=volley?1.09:mix(.875,1.157,power)
  const u=t<0?t:t*pace
  const hx=H.x,hy=H.y,hz=H.z
  const lift=slice?.315:volley?.112:-.095
  const raise=.38*high-.12*low
  const offset=fh?.15:-.41
  const crowded=fh?smooth(.75,.17,goal.x):0
  const out=side*(.057+.034*power)+crowded*.218
  const curl=volley?.115:slice?.39:.50
  // The grip leads the strings on the way in, then slows as the head
  // overtakes it. A block volley has no looping backswing.
  const handle=sample(u,[
    [-.335,volley?[side*.412,1.244+raise,-.446]:fh?[.569,1.264+raise+.38*lift,.155]:[-.488,1.318+raise+.39*lift,-.545]],
    [-.229,volley?[side*.434,1.224+raise,-.371]:fh?[.657,1.107+raise+lift,.254]:[-.57,1.132+raise+lift,-.456]],
    [-.144,[mix(side*(volley?.408:.56),hx,.38),mix(1.045+raise,hy,.56)+lift*(1-high),mix(volley?-.418:offset,hz,.265)]],
    [-.084,[hx+out*1.18,hy+lift*(1-high),hz+(volley?.18:fh?.504:.355)]],
    [-.036,[hx+out*.565,hy+(slice?.119:volley?.012:-.056)*(1-over),hz+(volley?.091:fh?.254:.158)]],
    [0,H.toArray()],
    [.041,[hx-out*.68,hy+(slice?-.092:volley?-.025:.098)-.119*over,hz-(volley?.092:.145)]],
    [.106,[mix(hx,side*.088,volley?.224:.62),mix(hy,(slice?.89:volley?1.21:1.37),.61),mix(hz,-.78,.65)]],
    [.188,volley?[fh?.24:.017,1.185+.45*raise,-.676]:slice?[fh?-.08:.116,.889,-.676]:[fh?-.234:.282,1.487,-.566]],
    [.282,volley?[fh?.187:.058,1.156,-.645]:slice?[fh?-.218:.34,.994,-.601]:[fh?-.388:.49,1.559,-.37]],
    [.351,volley?[fh?.18:.091,1.13,-.601]:slice?[fh?-.236:.403,1.045,-.526]:[fh?-.394:.547,1.507,-.256]],
    [.499,[fh?-.19:.418,1.208,-.464]],[.63,[.157,1.067,-.56]]
  ])
  // Longer take-back stores more rotation. Both the wrist and tip are
  // constrained to converge at contact regardless of swing strength.
  if(!volley&&!slice){
    const coil=(power-.46)*(1-smooth(-.208,-.031,u))
    handle.z+=coil*(fh?.292:.174); handle.y+=.208*coil;handle.x+=side*.089*coil
    const carry=power*hump(.006,.142,.341,.515,u)
    handle.y+=.119*carry;handle.x-=.057*side*carry
  }
  const shaft=sample(u,[
    [-.335,[side*.34,.866,volley?-.321:fh?.329:-.068]],
    [-.233,[side*(fh?.703:.603),slice?.862:volley?.924:.57,volley?.015:fh?.601:.185]],
    [-.148,[side*.672,(slice?.641:volley?.69:.035)+.49*high,volley?.09:fh?.741:.443]],
    [-.086,[mix(side*.68,A.x,.24),mix(slice?.39:volley?.65:-.435,A.y,.55),mix(volley?.187:.721,A.z,.26)]],
    [-.041,[A.x*.76+side*.169,A.y*.92+(slice?.168:volley?.102:-.117),A.z*.69+(volley?.122:.426)]],
    [0,A.toArray()],
    [.044,[A.x*.693+side*.066,A.y*.763+(slice?-.135:volley?.066:.175),A.z*.686-(volley?.22:curl+.076)]],
    [.094,[side*(volley?.57:.09),volley?.656:slice?-.303:.486,-.87]],
    [.183,volley?[side*.539,.701,-.536]:slice?[-side*.601,-.321,-.751]:[-side*.711,.658,-.245]],
    [.276,volley?[side*.381,.75,-.546]:slice?[-side*.88,.047,-.485]:[-side*.688,.495,.485]],
    [.364,volley?[side*.27,.79,-.498]:slice?[-side*.934,.261,-.216]:[-side*.717,.319,.606]],
    [.477,[-side*.706,.643,.11]],[.625,[-.221,.819,-.532]]
  ]).normalize()
  // On a knee-height pickup there is no room for a full loop: shorten
  // the backswing and lead the grip in front of the outside knee before
  // letting the racket head drop. Preserve the measured contact pose.
  if(u<0&&goal.y<1.03){
    const close=fh?smooth(.76,.05,goal.x):smooth(1.37,.88,abs(goal.x))
    const bend=smooth(1.03,.67,goal.y)*close
    const scoop=bend*(fh?hump(-.246,-.14,-.061,-.004,u):hump(-.20,-.129,-.071,-.016,u))
    handle.z-=scoop*(fh?.29:.164)
    handle.x+=fh?scoop*.05:0
    shaft.z-=scoop*(fh?.343:.318)
    shaft.y+=scoop*(fh?.18:.09)
    shaft.normalize()
  }
  // Balance arm points down the incoming line, then folds loosely across the
  // chest on a forehand. On one-handed backhands it opens behind the player.
  const left=sample(u,fh?[
    [-.362,[.011,1.255,-.659]],[-.237,[.205,1.296,-.594]],
    [-.129,[.046,1.241-.149*low,-.68]],[0,[-.355,1.19-.2*low,-.468]],
    [.13,[-.477,1.161,-.223]],[.27,[-.438,1.221,-.208]],[.438,[-.406,1.14,-.354]],[.61,[-.134,1.167,-.611]]
  ]:[
    [-.35,[-.461,1.246,-.29]],[-.212,[-.579,1.147,-.237]],
    [-.102,[-.475,1.089-.116*low,.165]],[-.014,[-.18,1.003-.127*low,.667]],
    [.043,[-.173,1.056-.112*low,.731]],
    [.166,[-.588,1.267,.443]],[.277,[-.668,1.299,.171]],[.471,[-.483,1.19,-.201]],[.63,[-.148,1.176,-.612]]
  ])
  return {handle,shaft,left,face:V(.09*side,slice?-.476:.107,1)}
}
export function makeMotion({sides,shirt,waist,head,racket,isPlayer}){
  const legs=makeFootwork({sides,waist,bone,joint})
  const arms=sides.map(armMemory)
  const freeArm=makeBalance(sides[0],bone,orient)
  const hip=V()
  let running=0,stride=0,sideward=0,forward=0
  let gazePitch=0,gazeYaw=0,settle=0,lastTime=-1,lastPhase='',missStart=0
  let prevAxis=up.clone(),currentYaw=0,currentPitch=0,currentRoll=0
  let pivot=0,prevContact=null,show=0,side=1,release=1,stepLean=0,bendSpeed=0,driveLoad=0,wind=0
  return function update(a,seconds=0,time=0){
    const {phase='play',action='idle',vx=0,vz=0,elapsed=10,tossTime=0}=a
    const reset=!!a.reset||lastTime<0||time<lastTime-.04||(lastTime===0&&time>.20)
    const dt=clamp(seconds,0,.067)
    const ease=r=>reset?1:1-exp(-r*dt)
    lastTime=time
    const speed=hypot(vx,vz)
    running=mix(running,clamp(speed/4.32),ease(19))
    const run=running
    sideward=mix(sideward,vx/max(.9,speed),ease(24));forward=mix(forward,vz/max(.9,speed),ease(24))
    stride=(stride+dt*2*PI*(1.47+.155*speed))%(2*PI)
    const breathing=sin(time*3.44+(isPlayer?0:1.8))
    const hop=(.5-.5*cos(2*stride))*run
    const fx=sideward*run,fz=forward*run
    const ready=phase==='ready',toss=phase==='toss',serving=action==='serve'&&elapsed<.728
    const finish=phase==='point'||phase==='finished'
    if(reset){pivot=0;prevContact=null;show=0;missStart=-50;release=1;stepLean=0;bendSpeed=0;driveLoad=0;wind=0}
    if(lastPhase==='toss'&&finish)missStart=time
    lastPhase=phase
    settle=mix(settle,finish?1:0,ease(6.5))
    // A failed toss uncoils back to neutral, without a phantom overhead swing.
    const abort=finish&&time-missStart<.57
    const srv=ready||toss||serving||abort
    const delayT=t=>t<.394?t:.394+.144*(1-exp(-(t-.394)*9.85))
    let serveT=0
    if(abort||toss){
      if(a.serveAt){
        const press=a.servePressed
        serveT=mix(delayT(press),.60,clamp((tossTime-press)/max(.016,a.serveAt-press)))
      }else serveT=a.serveAt===undefined?min(.6,tossTime):delayT(tossTime)
    }
    if(serving)serveT=.6+elapsed
    const srvWeight=abort?1-smooth(.005,.55,time-missStart):srv?1-smooth(1.01,1.272,serveT):0
    const plant=srvWeight*(1-smooth(.34,.657,serveT))
    const tossUp=srvWeight*hump(.06,.241,.424,.646,serveT)
    const reachUp=srvWeight*hump(.406,.602,.604,.817,serveT)
    const launch=reachUp
    const dip=srvWeight*hump(.115,.333,.355,.51,serveT)
    const landing=srvWeight*hump(.63,.827,.887,1.162,serveT)
    const serveHeight=a.action==='serve'?a.height:a.serveAt?2.88-4.905*(a.serveAt-.6)**2:2.88
    const shorten=clamp(2.88-serveHeight,0,.47)*(toss&&a.serveAt?smooth(0,.79,(tossTime-a.servePressed)/max(.016,a.serveAt-a.servePressed)):1)
    // The direction is owned by the stroke. Neither a new charge nor the
    // outbound ball can change hands in the middle of a follow-through.
    const played=!srv&&['drive','volley','slice'].includes(action)&&elapsed<.665&&!(a.prep&&a.prep.eta<.26&&elapsed>.37)
    const proposed=!srv&&!played&&!finish?a.prep:null
    // Commit the racket only when the button is released. Reading the
    // incoming line turns the shoulders, but the grip stays cocked.
    const patient=proposed?.committed===false
    const loaded=!!(!played&&!srv&&!finish&&(a.holding||proposed?.holding||a.charge>0)&&(!proposed||patient))
    wind=mix(wind,loaded?1:0,ease(22))
    driveLoad=mix(driveLoad,loaded?a.charge:(proposed||played)?(proposed?.power??a.power??.45):0,ease(19))
    const lean=clamp((bendSpeed-vx)*.14,-1,1)
    stepLean=mix(stepLean,lean,ease(21))
    bendSpeed=mix(bendSpeed,vx,ease(10))
    pivot=max(0,pivot-dt/.083)
    if(proposed||played){
      const next=played?a:proposed
      const ct=played?elapsed:-next.eta
      const lock=played||ct>-.053
      const raw=next.strikeX??next.side*next.reach
      const aim=patient?next.side*max(.45,raw*next.side):raw
      const fresh=!prevContact||show<.025||prevContact.finished&&!played
      if(fresh)prevContact={x:aim,z:next.depth??.725,y:next.height,type:next.type||action,side:next.side,t:ct}
      const st=prevContact
      const f=fresh||lock?1:ease(22)
      st.x=mix(st.x,aim,f);st.y=mix(st.y,next.height,f)
      st.z=mix(st.z,next.depth??.725,f)
      st.type=played?action:next.type
      if(!fresh&&next.side!==st.side&&!played&&ct<-.037)pivot=1
      st.side=next.side||1
      st.power=next.power??a.charge??.4
      st.finished=played
      const uncommitted=!played&&next.committed===false
      // A unit turn on the split step, a progressively deeper backswing
      // on hold, then a continuous forward swing through the scheduled ball.
      const waiting=mix(-.277,-.19,wind)-.01*wind*driveLoad
      st.t=uncommitted?min(waiting,ct):ct
      const pull=smooth(.624,.264,next.eta??0)
      const approach=next.tracking==null?1:1-.82*smooth(1.59,2.52,next.tracking)
      const inactive=uncommitted?mix(.30,.934,wind)*(1-smooth(-.017,.09,ct)):1
      const target=played?1:pull*approach*(1-.79*(next.crossing||0))*inactive
      const rise=uncommitted?8.5:16.6
      show=played?1:show+clamp(target-show,-dt*8,dt*rise)
      release=1
    }else{
      release=max(0,release-4.1*dt)
      if(prevContact&&prevContact.finished)prevContact.t+=dt
      show=min(show,smooth(0,1,release))
      if(show<.0001)prevContact=null
    }
    const st=prevContact
    const type=st?.type||'drive',t=st?.t??-1
    const weight=st?show*(1-smooth(type==='volley'?.262:.348,.637,t)):0
    const fh=(st?.side||1)===1
    if(st)side=st.side
    const lowFactor=st?smooth(1,.22,st.y):0
    const highFactor=st?smooth(1.35,2.36,st.y):0
    const wide=st?smooth(.977,1.64,abs(st.x)):0
    const jam=st?smooth(.83,-.046,st.x*side):0
    const low=lowFactor*weight*hump(-.372,-.037,.024,.273,t)
    const high=highFactor*weight*hump(-.311,-.026,.02,.234,t)
    const load=weight*(1-smooth(-.179,.012,t))
    const hit=weight*hump(-.292,-.012,.019,.297,t)
    const follow=weight*smooth(0,.207,t)
    const deep=st?clamp(st.z-.703,-.735,.72):0
    const turn=type==='volley'?.52:type==='slice'?.82:1
    const drive=(type==='drive'?1:type==='slice'?.49:.26)
    const effort=(driveLoad-.38)*drive
    const coil=(fh?-.994:1.237)+side*(-.314*effort)
    const endTurn=(fh?.87:type==="volley"?.88:-.467)+side*.27*effort
    const contactYaw=(fh?-.207:1.125)-side*.368*wide-side*.59*max(0,-deep)
    let yaw=weight*mix(mix(coil*turn,contactYaw,smooth(-.223,.039,t)),mix(contactYaw,endTurn*turn,smooth(0,.238,t)),smooth(-.018,.083,t))
    yaw+=(-.592*fx-.088)*(1-weight)*(1-srvWeight)
    yaw+=srvWeight*(-.62-.29*smooth(.03,.316,serveT)+.863*smooth(.346,.603,serveT)+.739*smooth(.567,.85,serveT))
    const pitch=-.197-.073*run-.123*load-.218*low+.128*high-.272*deep*hit-.115*wide*hit+.11*plant+.23*tossUp+.181*launch-.287*landing+.08*settle
    const roll=-.052*fx-side*(.27*wide+.127*low-.107*high)*hit-.157*tossUp+.323*reachUp+.033*landing
    let offset=st?(fh?-.012:-.137)+side*(.43*wide-.438*jam)+clamp((st.x-side*.88)*.26,-.19,.19):0
    const shift=hit+.185*load*(1-hit)
    // Knees load first. The pelvis leads the chest until the hand crosses
    // the front hip. Take an extra recovery step after an outside lunge.
    const uncoil=weight*hump(-.198,-.046,.026,.184,t)
    const through=weight*hump(.012,.185,.318,.54,t)
    const braking=.073*stepLean*(1-srvWeight)
    const stomp=weight*drive*driveLoad*hump(-.35,-.185,-.128,.002,t)
    const forwardDrive=through*drive*(.36+.64*driveLoad)
    const regain=through*wide
    // Keep pushing off the ground until a service swing is committed.
    const leaving=(toss||abort)&&a.serveAt!==undefined
      ? (a.serveAt?smooth(0,.665,(tossTime-a.servePressed)/max(.016,a.serveAt-a.servePressed)):0) : 1
    const jump=launch*(.137+.863*leaving)*(.282-.63*shorten)+.068*high
    const hipTarget=V(
      .056*fx+offset*shift+.135*launch+.028*landing+side*.054*load-.072*side*follow
        +braking*(1-hit)+side*(.051*stomp-.088*forwardDrive+.153*regain),
      .861+.047*plant-.133*dip+.094*launch+jump-.068*landing-.077*load-.176*low+.079*high-.108*wide*hit
        +.036*hop+.008*breathing+.042*settle+.04*follow-.061*stomp+.049*forwardDrive
        -.061*abs(stepLean)*(1-hit)-.052*regain,
      -.034*run-.283*launch-.226*landing-.083*follow+(.045*load-.069*hit)-.571*deep*hit+.048*stomp-.105*forwardDrive
    )
    if(!reset)truncated(hipTarget,hip,dt*(4.45+launch*1.78))
    hip.copy(hipTarget)
    const limited=(v,to,r)=>reset?to:v+clamp(to-v,-r*dt,r*dt)
    currentYaw=limited(currentYaw,yaw,11.2)
    currentPitch=limited(currentPitch,pitch,6.7)
    currentRoll=limited(currentRoll,roll,6.4)
    yaw=currentYaw
    shirt.position.copy(hip)
    const win=a.result>0&&finish?smooth(.4,.78,a.afterPoint||0):0
    shirt.rotation.set(currentPitch+.064*win,yaw,currentRoll-.042*stepLean*(1-hit),'YXZ')
    waist.position.copy(hip)
    waist.rotation.set(-.064+.048*launch,.515*yaw+.072*side*follow+side*uncoil*(.16+effort*.186),.39*currentRoll,'YXZ')
    const torsoPoint=(x,y,z)=>V(x,y,z).applyQuaternion(shirt.quaternion).add(hip)
    head.position.copy(torsoPoint(0,.616,-.019)).add(V(0,.099,-.024))
    const aimYaw=clamp(-atan2(a.gazeX||0,a.gazeD||9),-.58,.58)
    const look=clamp(atan2((a.ballHeight??1.2)-1.48,a.gazeD||9),-.31,.266)
    gazePitch=mix(gazePitch,look*(1-srvWeight)-.059+.724*tossUp+.418*launch-.169*low+.117*high,ease(15))
    gazeYaw=mix(gazeYaw,aimYaw*(1-srvWeight)+.201*yaw-.17*side*hit,ease(14))
    head.rotation.set(gazePitch,gazeYaw,.331*currentRoll,'YXZ')
    const step=legs({vx,vz,dt,hip,yaw,plant,load,hit,side,rootX:a.rootX,rootZ:a.rootZ,power:driveLoad,timing:a.timing??1,jump:jump*(.10+.90*leaving),serve:launch,follow,low,reach:abs(st?.x||.75),run,cycle:stride,reset})
    const right=torsoPoint(.207,.486,.002),left=torsoPoint(-.207,.486,.002)
    const inv=shirt.quaternion.clone().invert()
    const swingRun=cos(stride)*run
    const hand=V(.179+.23*run-.074*fx,1.031+.013*breathing+.06*run+.032*hop,-.537+.143*swingRun+.124*run)
    const shaft=V(-.225+.81*run,.852,-.467+.157*run).normalize()
    const balance=V(-.084-.272*run+.103*fx,1.168+.014*breathing+.042*run-.07*swingRun,-.659-.147*swingRun+.34*run)
    const face=V(.663,.07,1)
    // Set the grip before the line of the incoming shot has resolved.
    if(wind>.001){
      hand.lerp(V(.346+.096*run,1.15+.042*hop,-.438+.083*run),wind)
      shaft.lerp(V(.215,.904,-.32),wind).normalize()
      balance.lerp(V(.062-.209*run,1.266,-.624+.168*run),wind)
    }
    if(settle>0){
      const chill=settle*.94
      hand.lerp(V(.409,.853,-.206),chill);shaft.lerp(V(.682,-.58,-.438),chill).normalize()
      balance.lerp(V(-.32,.873,-.165),chill)
    }
    if(srvWeight>.001){
      const w=sample(serveT,TOSS_WRIST),d=sample(serveT,TOSS_AXIS).normalize(), l=sample(serveT,TOSS_LEFT)
      w.y-=shorten*hump(.477,.6,.604,.796,serveT)
      w.y+=.012*breathing*(1-smooth(0,.14,serveT))
      l.y+=.014*breathing*(1-smooth(0,.14,serveT))
      hand.lerp(w,srvWeight);shaft.lerp(d,srvWeight).normalize();balance.lerp(l,srvWeight)
      face.lerp(V(.08,.038,1),srvWeight)
    }
    if(weight>0){
      const key=strokePose(type,side,t,V(clamp(st.x,-1.77,1.77),clamp(st.y,.201,2.59),-clamp(st.z,-.69,1.4)),right,st.power)
      hand.lerp(key.handle,weight);shaft.lerp(key.shaft,weight).normalize()
      balance.lerp(key.left,weight);face.lerp(key.face,weight)
      // Bring the racket via the front hip on a late change of side.
      // A direct line from a backhand to a forehand runs through the ribs.
      const change=smooth(0,.7,pivot)*smooth(-.011,-.055,t)
      if(change>0){
        hand.lerp(V(.196,1.15,-.685),change)
        shaft.lerp(V(.05,.802,-.518),change).normalize()
      }
      if(fh&&t>.149&&t<.51){
        // Let the butt cap travel below the cheek, even if the player
        // is already accelerating back to centre during the follow-through.
        const butt=hand.clone().addScaledVector(shaft,-.118)
        const pass=hump(.15,.259,.40,.505,t)*smooth(.274,.106,butt.distanceTo(head.position))
        hand.y-=pass*.102;hand.z-=pass*.032
      }
      if(!fh&&st.x>-.07&&st.y<.94){
        // A ball crossing the body after preparation passes over the
        // other knee. Take the grip forward rather than reaching behind it.
        const inside=smooth(-.07,.23,st.x)*smooth(.94,.68,st.y)
        const clear=inside*hump(-.185,-.098,-.054,-.006,t)
        const behind=inside*smooth(.48,.12,st.z)*hump(-.175,-.019,.049,.149,t)
        hand.z-=.166*clear+.213*behind
        shaft.z-=.225*clear+.342*behind
        shaft.normalize()
      }
      if(!fh&&t<0){
        const drop=smooth(.22,.59,currentYaw)*smooth(-.55,-.16,hand.z)*(1-weight)
        hand.z-=.37*drop
      }
    }
    if(win>0){
      const lift=win*hump(.34,.71,1.14,1.61,a.afterPoint)
      hand.lerp(V(.504,1.597,-.279),lift)
      shaft.lerp(V(.21,.961,-.082),lift).normalize()
    }
    const poleR=V(.79,-.945,.18).applyQuaternion(shirt.quaternion)
    if(!fh){
      // A one-handed backhand is led by the right shoulder and the outside
      // of the elbow. Its pole must follow that shoulder as it crosses.
      poleR.lerp(V(.56,-.93,-.93),weight*(1-smooth(.032,.235,t)))
    }
    poleR.lerp(V(1,.03,.22),srvWeight*hump(.112,.344,.644,.816,serveT))
    const foreDir=placeArm(sides[1],arms[1],right,hand,poleR,inv,hip,reset,dt,12.7+2.86*launch,hit,launch)
    freeArm({shoulder:left,shirt,handGoal:balance,dt,reset,fx,fz,run,step:swingRun,
      hit,follow,load,low,weight,side,counter:fh?0:weight*hump(-.235,-.051,.048,.247,t),settle,serveWeight:srvWeight,tossUp,launch,landing,plant})
    // Leave room between the leading edge of the frame and the face
    // during the unit turn, especially on a running backhand.
    if(!srv&&weight>0&&t<-.088){
      const h=head.position
      const c=hand.clone().addScaledVector(shaft,.463)
      const r=hypot(c.x-h.x,c.y-h.y)
      const guard=smooth(.43,.15,r)*smooth(-.085,-.25,t)
      if(guard>0&&c.z>h.z-.295){
        shaft.z-=clamp((c.z-h.z+.295)/.463)*guard
        shaft.normalize()
      }
    }
    // Relax the grip as a serve is abandoned or a late pickup is
    // recovered. Do not let the handle fold backwards onto the forearm.
    const flex=foreDir.angleTo(shaft)
    if(flex>1.91){
      const cap=1.91+.216*(1-exp(-(flex-1.91)/.216))
      const hinge=shaft.clone().cross(foreDir)
      if(hinge.lengthSq()>1e-8)shaft.applyAxisAngle(hinge.normalize(),flex-cap)
    }
    // The frame can travel well behind the hand on a change of side.
    // When the backswing would cut through the body, lead it around the
    // front, palm down, before bringing it up on the new side.
    if(!srv){
      const safety=hand.clone().sub(hip).applyQuaternion(inv)
      const off=safety.x
      const localAxis=shaft.clone().applyQuaternion(inv)
      const around=smooth(.575,.14,off)*smooth(.8,.43,safety.y)*smooth(-.55,-.13,safety.z)
      if(around>0&&localAxis.z>-.14&&localAxis.x<.42){
        localAxis.z=mix(localAxis.z,-.57,around*smooth(.42,-.11,localAxis.x))
        shaft.copy(localAxis).normalize().applyQuaternion(shirt.quaternion)
      }
      const faceDist=head.position.clone().sub(hand)
      const u=clamp(faceDist.dot(shaft),.16,.62)
      const lineDist=faceDist.addScaledVector(shaft,-u)
      const mask=smooth(.298,.158,lineDist.length())
      if(mask>0){
        const dir=hand.z+u*shaft.z>head.position.z+.02?1:-1
        shaft.z+=mask*.45*dir
        shaft.normalize()
      }
    }
    if(!reset){
      const angle=prevAxis.angleTo(shaft)
      const shaftRate=(serveT>.412&&serveT<.66)?45.2:28.2
      if(angle>dt*shaftRate){
        const step=dt*shaftRate
        const tangent=project(shaft.clone(),prevAxis).normalize()
        const flexBase=prevAxis.dot(foreDir)
        const outward=project(foreDir.clone(),prevAxis)
        const available=outward.length()*sin(step)
        const req=clamp((-.516-flexBase*cos(step))/max(.00001,available),-1,1)
        if(!srv&&req>-.999&&available>.00001){
          outward.normalize()
          if(tangent.dot(outward)<req){
            const across=prevAxis.clone().cross(outward)
            const bias=V(0,-.39,-1)
            if(across.dot(tangent)+.47*across.dot(bias)<0)across.negate()
            tangent.copy(outward).multiplyScalar(req).addScaledVector(across,sqrt(1-req*req)).normalize()
          }
        }
        shaft.copy(prevAxis).multiplyScalar(cos(step)).addScaledVector(tangent,sin(step)).normalize()
      }
    }
    if(!srv){
      const over=shaft.angleTo(foreDir)-2.244
      if(over>0)shaft.applyAxisAngle(shaft.clone().cross(foreDir).normalize(),over)
      // Suppress ground penetration on knee-height pickups.
      const band=shaft.y*.47-Math.hypot(.139*Math.sqrt(max(0,1-shaft.y*shaft.y)),shaft.y*.178)
      const gap=hand.y+band
      if(gap<.025&&shaft.y<0){
        const y=clamp(shaft.y+(.025-gap)/.48,-.999,.5)
        const k=sqrt(1-y*y)/max(.001,hypot(shaft.x,shaft.z))
        shaft.set(shaft.x*k,y,shaft.z*k).normalize()
      }
    }
    prevAxis.copy(shaft)
    racket.position.copy(hand)
    racket.quaternion.copy(orient(shaft,face,racket.quaternion,dt,17.3,reset))
    sides[1].hand.quaternion.copy(racket.quaternion)
    return step
  }
}
