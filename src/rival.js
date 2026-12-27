import {clamp,W,L,move,mix} from './game.js'
const {abs,min,max,hypot,sign}=Math
const random=()=>Math.random()
const rand=(a,b)=>mix(a,b,random())
const noise=()=>random()+random()-1
const unit=x=>clamp(x,0,1)

// The opponent learns from completed shots, without reading the mouse,
// the charge or where the opponent is aiming before the ball leaves the strings.
function state(g){
  const s=g.rivalState??={serve:0,angle:0,short:0}
  if(s.actor!==g.ai){
    s.actor=g.ai
    s.fatigue=0
    s.recoverX=0
    s.recoverZ=-11.65
    s.lastTarget=0
    s.lastLane=null;s.repeats=0
    s.pattern=0;s.lastCorner=0;s.switches=0;s.cover=0
  }
  return s
}

// Before the serve a wide starting position opens the angle. Shuffle
// to cover it during the toss. No use of the planned shot or aim point.
export function receiveServe(dt){
  const s=state(this)
  const offset=clamp((abs(this.me.x)-1.16)/2.67,-.32,1)
  // A right-handed serve launches a little to the right of the feet.
  const x=-this.diagonal*(1.823+.785*offset+.094*s.serve+.054*this.diagonal)
  move(this.ai,(x-this.ai.x)*1.88,0,2.43,dt,-1,.65,16)
}

export function planAI({path,first}){
  const ai=this.ai,level=this.difficulty,s=state(this),serve=this.serveInFlight
  const short=!!(!serve&&first&&first.z>-5.35)
  this.aiPlan=null
  if(!first)return
  // Leave a clearly long ball; a close call is harder from the net.
  const margin=rand(.04,this.aiAtNet?.58:.23)
  if(!serve&&(abs(first.x)>W+margin||-first.z>L+margin))return

  // The guess uses only earlier shots and the visible server's stance.
  // Read the current ball after a reaction delay, then correct the first step.
  const hint=clamp((abs(this.me.x)-1.2)/2.6,-.5,1)
  const leanX=serve?-this.diagonal*clamp(.03+.225*s.serve+.052*hint+noise()*.32,-.38,.47):s.angle*.48+.27*s.cover
  const leanZ=serve?0:s.short*.70
  const attack=this.aiAtNet||short
  // A repeated lane or an anticipated change of corner invites an earlier
  // volley. Serves, drop shots and surprise changes reset the pattern.
  const lane=serve||short?null:first.x
  const sameLane=lane!=null&&s.lastLane!=null&&abs(lane-s.lastLane)<1.30
  s.repeats=sameLane?min(s.repeats+1,3):0
  s.lastLane=lane
  const anticipated=lane!=null&&abs(lane)>2.46&&s.cover*lane>0?abs(s.cover)*.70:0
  const pattern=max(s.repeats/3,anticipated)
  const approach=pattern*(.71+.29*unit((112-this.speed)/28))
  const wrongFoot=abs(first.x-ai.x)>2.5 && (first.x-ai.x)*(ai.vx+leanX*5)<-2.3
  const rushed=serve&&random()<.106
  const read=serve?rand(.153,.237)+(rushed?.120:0):
    .233-.073*level+noise()*.058+(wrongFoot?.085:0)+.077*s.fatigue+
    (short&&ai.z<-8?rand(.08,.25)*(1-.71*s.short):0)
  const delay=read-(this.level<0?.065:.037)*this.level
  const stride=serve?rand(5.28,6.12):5.26+1.38*level-1.09*s.fatigue+noise()*.28
  const practice=this.level<0?unit((this.rally-7)/15):0
  const speed=stride*(1+this.level*(this.level<0?.138:.083))*(1-.13*practice)
  // A player who already followed a short ball in can catch a second
  // drop before it lands. From the baseline a much later pickup is safer.
  const stepIn=short&&ai.z>-7.75&&s.short>.24
  const ideal=serve?-11.24:stepIn?-1.18:short?max(-6.15,first.z-1.87):attack?-3.38+1.55*approach:-11.35
  const standOff=.755+noise()*.103
  const errX=noise()*(serve?.31:.31-.14*level+.21*s.fatigue+.262*practice)
  const errZ=noise()*(serve?.22:.17+.09*s.fatigue)
  let best=null,score=Infinity
  for(const pt of path){
    if(pt.z>-.42||pt.z<-15.24||pt.y<.23||pt.y>2.28)continue
    if(serve&&!pt.bounced)continue
    if(!attack&&!pt.bounced&&pt.z>-10.18)continue
    const dx=pt.x-ai.x,dz=pt.z-.68-ai.z
    // A rolling start helps in the current direction. A wrong-footed
    // reversal has to pay the full cost of braking and accelerating.
    const distance=hypot(max(0,abs(dx)-.99),dz)
    const lead=(dx*ai.vx+dz*ai.vz)/max(.01,hypot(dx,dz))
    const available=max(0,pt.t-delay-speed/64)*speed+.095*lead
    const deficit=max(0,distance-available)
    const loss=3.23*deficit+.77*abs(ideal-pt.z)+1.1*abs(pt.y-.985)
      +(pt.bounced&&pt.t-first.t<.073?.86:0)+(!attack&&!pt.bounced?.45:0)
    if(loss<score){score=loss;best=pt}
  }
  if(!best)return
  const flank=sign(ai.x-best.x)||1
  const standX=best.x+flank*standOff+errX, standZ=best.z-.68+errZ
  this.aiPlan={...best,delay,speed,short,wrongFoot,standX,standZ,leanX,leanZ,
    approach,splitX:ai.x+leanX,splitZ:ai.z+leanZ,rushed,stepIn}
  if(serve)s.serve=mix(s.serve,clamp((abs(first.x)-2.01)/1.71,-1,1),.40)
  else{
    s.angle=mix(s.angle,clamp(first.x/3.36,-1,1),.44)
    s.short=mix(s.short,short?1:0,.49)
    // React to a pattern of alternating corners only after it has
    // happened. Hitting behind a cheating opponent remains a good pass.
    const corner=abs(first.x)>2.46?sign(first.x):0
    s.switches=corner*s.lastCorner<0?min(5,s.switches+1):0
    s.lastCorner=corner
    s.cover=-corner*unit((s.switches-1)/3)*(this.level<0?0:this.level>0?1.19:.64)
  }
  this.aiAtNet=!!attack
}

// Work the player out of position before attacking space. A late or
// stretched contact limits pace and increases dispersion continuously.
function reply(g,plan,s,dx,dz){
  const a=g.ai,m=g.me,b=g.ball,k=g.difficulty
  const volley=!g.bounces,serve=g.serveInFlight
  const pressure=unit(max(0,dx-.92)*1.05+max(0,.64-b.y)*.88+abs(dz-.68)*.64+
    (plan.wrongFoot?.18:0)+(plan.rushed?.40:0)+(serve?.13+.19*unit((g.speed-140)/36):0)+.42*s.fatigue+
    .38*(1-(g.lastImpact?.quality??1)))
  const open=-sign(m.x||s.lastTarget||noise())||1
  const atNet=m.z<6.6
  const lob=atNet&&random()<.22+.16*pressure
  const corner=abs(m.x)>1.52
  const wrongFoot=abs(m.vx)>3.35&&random()<.38+.13*k
  const extended=unit((g.rally-15)/13)
  const practice=g.level<0?unit((g.rally-7)/14):0
  // Change depth to break a prolonged baseline exchange. A drop is
  // appropriate only from a balanced position and above knee height.
  const shorten=extended>0&&!atNet&&!volley&&m.z>9.35&&b.y>.57&&
    pressure<.91&&random()<extended*(.19+.055*g.level)
  const wide=rand(1.05,2.23)+k*1.05
  const depth=rand(8.76,11.12)
  let tx,tz,pace,spin,kind=volley?'volley':'drive',punch=false
  if(serve){
    // Block a fast serve back into play. A stretched return tends to sit
    // shorter and opens up the other corner for the next shot.
    tx=clamp(m.x*.79+noise()*1.45,-2.43,2.43)
    tz=depth-pressure*1.96
    pace=rand(20.8,23.4)-3.64*pressure
    spin=rand(118,174)
  }else if(lob){
    tx=open*rand(1.52,2.91)
    tz=rand(9.84,11.05)
    pace=13.6
    spin=142
  }else if(atNet){
    tx=open*rand(2.72,3.75)
    tz=rand(7.56,9.71)
    pace=23+4.5*k
    spin=173
  }else if(volley&&plan.approach>.45&&b.y>1.27&&pressure<.6&&m.z>8.4&&
      random()<.44+.09*g.level){
    // Punch an angled volley off a high ball. The smaller margin near the
    // sideline and the faster swing both increase the risk of an error.
    punch=true
    const angle=abs(m.x)>.94?open:(-sign(b.x)||open)
    tx=angle*rand(3.08,3.69)
    tz=rand(3.96,5.81)
    pace=rand(20.8,23.2)
    spin=69
  }else if(volley){
    const angle=m.z>9.68 && random()<(plan.stepIn?.63:corner?.38:.17+.21*s.fatigue)
    tx=(wrongFoot?-sign(m.vx):open)*rand(2.12,3.49)
    tz=angle?rand(3.72,5.68):rand(7.73,10.2)
    pace=angle?rand(11.2,14.4):17.5+4.18*k
    spin=angle?-68:46
  }else if(shorten){
    kind='slice'
    tx=open*rand(1.62,3.05)
    tz=rand(2.86,4.21)
    pace=clamp((tz-b.z)*1.15,8.6,17.84)
    spin=-138
  }else if(pressure>.56 && (pressure>.93 || random()<.52)){
    // Recover with a high, deep ball. A tired player may overhit it.
    tx=noise()*2.34
    tz=depth-.14
    pace=rand(17.75,20.8)
    spin=184
  }else if(m.z>11.86&&a.z>-8.4&&random()<.23){
    kind='slice'
    tx=open*rand(1.44,2.85)
    tz=rand(2.36,3.68)
    pace=clamp((tz-b.z)*.97,7.9,14.74)
    spin=-129
  }else{
    const change=corner||s.pattern===1||random()<.55+.22*k
    const side=wrongFoot?-sign(m.vx):change?open:-sign(a.x||open)
    tx=side*min(3.61,wide+(corner?.42:0))
    tz=depth
    pace=rand(21.3,23.63)+5.28*k
    spin=rand(136,197)
  }
  if(g.level!==0){
    // Less distance to cover and a longer reaction window in practice.
    // Keep the gravity, bounce and the dimensions of the racket identical.
    if(g.level>0){
      // Prefer a repeatable angle to giving up the point down the line.
      // A stretched return has a wider spread, so aim further inside.
      const safe=3.49-.53*pressure-.2*s.fatigue
      tx=clamp(tx*1.068,-safe,safe)
    }else{
      tx*=punch?.92:.81
      // In practice, give beginners time to find the rhythm before
      // forcing the first sideline chase.
      if(!serve&&!volley&&!atNet&&g.rally<6)tx=mix(tx,clamp(m.x,-1.9,1.9),.64)
    }
    if(!lob&&kind!=='slice')pace*=1+g.level*(g.level<0?.17:.078)
    if(g.level>0)tz=mix(tz,9.7,.11)
    else if(tz>7.9)tz+=.17+.21*s.fatigue+.21*practice
  }
  s.pattern=abs(tx)>2.5?1:0
  s.lastTarget=tx
  // Tired footwork and the quality of the actual impact matter on both
  // targets. Long and wide errors emerge from the same spread as in-balls.
  const scatter=(punch?.43:0)+(serve?.59:.76)-.13*k+(serve?1.05:1.36)*pressure+.72*s.fatigue+.41*practice
  tx+=noise()*scatter*(1-g.level*.235)
  tz+=noise()*scatter*1.32*(1-g.level*.23)
  const tilt=noise()*((punch?.031:.006)+.026*pressure+.013*s.fatigue)*(1-g.level*.30)
  pace*=1-.095*pressure-.033*s.fatigue
  // If the same channel keeps coming back, close on the likely pass.
  // The decision is made *before* the opponent swings. A change down
  // the opposite line can then beat the approach outright.
  const predictable=unit((abs(s.angle)-.54)/.39)
  const close=plan.approach*(.34+.04*g.level)+.05*abs(s.cover)+.062+.122*k+.19*extended+
    .11*practice+.42*predictable+.15*s.fatigue+(abs(tx)>2.83?.086:0)+s.short*.37
  if(g.aiAtNet)g.netStreak++
  g.recover=max(0,g.recover-1)
  if(g.aiAtNet&&(lob||g.netStreak>=3||(pressure>.73&&!plan.short))){
    g.aiAtNet=false;g.netStreak=0;g.recover=2
  }else if(!g.aiAtNet&&g.recover===0&&!serve&&!atNet&&g.rally>=3&&pressure<.69+.14*predictable+.155*extended&&
    random()<close)g.aiAtNet=true
  // Bisect the two likely angles of the next pass. The closer to net
  // the opponent is, the more the receiver must shade the line.
  s.recoverX=clamp(tx*(g.aiAtNet?.45:.16)+.54*s.angle+s.cover,-2.12,2.12)
  s.recoverZ=g.aiAtNet?-3.27+plan.approach*1.4:-11.68+1.18*s.short
  g.launch(-1,kind,b.x,b.y,b.z,tx,tz,pace,spin,rand(-34,34),.151,tilt)
}

export function computer(dt){
  const ai=this.ai,plan=this.aiPlan,b=this.ball,level=this.difficulty
  const s=state(this),chasing=this.last===1
  let x=s.recoverX,z=s.recoverZ,speed=4.23+level*1.33-.51*s.fatigue+this.level*.43
  if(chasing&&plan){
    if(this.age>=plan.delay){
      x=plan.standX;z=plan.standZ;speed=plan.speed
    }else if(this.serveInFlight){
      x=this.age>.05?plan.splitX:ai.x;z=ai.z;speed=1.73
    }else{
      x+=plan.leanX;z+=plan.leanZ
    }
  }else if(!chasing&&ai.elapsed<.20){
    x=ai.x;z=ai.z
  }
  const scale=3.22+.92*level
  move(ai,(x-ai.x)*scale,(z-ai.z)*scale,speed,dt,-1,.65,16)
  s.fatigue=unit(s.fatigue+dt*(hypot(ai.vx,ai.vz)*.0185-.022))
  // Use the same moving strings as the player. If the first frame
  // misses, keep the swing live through the rest of its contact window.
  if(!chasing||!plan||this.age<plan.t-.006||this.age>plan.t+.09)return
  if(!this.canStrike(-1))return
  const dx=abs(b.x-ai.x),dz=b.z-ai.z
  reply(this,plan,s,dx,dz)
}
