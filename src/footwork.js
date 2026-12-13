import {Vector3} from 'three'

const {sin,cos,abs,hypot,max,min,sqrt,exp,atan2,PI}=Math
const clamp=(v,a=0,b=1)=>max(a,min(b,v))
const mix=(a,b,t)=>a+(b-a)*t
function smooth(a,b,x){
  const t=clamp((x-a)/(b-a))
  return t*t*(3-2*t)
}

// Horizontal travel relative to the body. While the sole bears weight,
// speed is exactly -v. Outside this interval the shoe rolls off the toe,
// recovers through the centre, then reaches forward for the next plant.
function travel(angle,span,omega){
  const a=abs(angle)
  if(a<=span)return -angle/omega
  const q=(a-span)/(PI-span),sec=(a-span)/omega
  return (angle<0?1:-1)*(span/omega+sec*exp(-sec/.014))*cos(.5*PI*q)
}
export function makeFootwork({sides,waist,bone,joint}){
  const legs=sides.map(({s,thigh,shin,shoe})=>({
    s,thigh,shin,shoe,origin:new Vector3(),ankle:new Vector3(),pole:new Vector3(),
    pitch:0,turn:0,up:0,quick:0,adjust:0,span:0,height:0,lock:true
  }))
  let flowX=0,flowZ=0,pace=0,idle=0,first=true,lastX,lastZ
  let prevVX=0,prevVZ=0,brake=0,stopX=0,stopZ=0
  let serviceClock=3,previousJump=0,cooldown=0
  return function step({
    vx=0,vz=0,dt=0,hip,yaw=0,plant=0,load=0,hit=0,side=1,jump=0,
    serve=0,follow=0,low=0,reach=0,run=0,cycle=0,reset=false,
    power=0,timing=1,rootX,rootZ
  }){
    const init=first||reset
    first=false
    const t=clamp(dt,0,.067)
    if(!init&&t<=0)return 0
    const ease=rate=>init?1:1-exp(-rate*t)
    let dx=Number.isFinite(rootX-lastX)?rootX-lastX:vx*t
    let dz=Number.isFinite(rootZ-lastZ)?rootZ-lastZ:vz*t
    lastX=rootX;lastZ=rootZ
    if(init||hypot(dx,dz)>.85)dx=dz=0
    if(init){
      prevVX=vx;prevVZ=vz;brake=stopX=stopZ=idle=0
      previousJump=jump;serviceClock=3;cooldown=0
      for(const f of legs){f.adjust=f.quick=f.height=f.up=0;f.lock=true}
    }
    // A boundary clamp can stop the root even if the movement key remains down.
    if(!init&&Number.isFinite(rootX)&&Number.isFinite(rootZ)){
      if(abs(dx)<1e-6)vx=0
      if(abs(dz)<1e-6)vz=0
    }
    const speed=hypot(vx,vz),den=max(1.08,speed),prior=hypot(prevVX,prevVZ)
    const loss=((prevVX-vx)*prevVX+(prevVZ-vz)*prevVZ)/max(.001,prior*t)
    const braking=smooth(8,32,loss)*smooth(.6,3.25,prior)
    if(braking>brake*.9&&prior>1.25){stopX=prevVX/prior;stopZ=prevVZ/prior}
    brake=max(brake*exp(-t*9.2),braking)
    prevVX=vx;prevVZ=vz
    flowX=mix(flowX,vx/den,ease(29))
    flowZ=mix(flowZ,vz/den,ease(29))
    pace=mix(pace,clamp(speed/7.25),ease(24))
    idle+=t*6.5
    cooldown-=t
    let sound=0

    const ballSide=side<0?-1:1
    const coiled=clamp(load)*(1-max(plant,serve))
    const press=smooth(.09,.72,hit)
    const drive=clamp((hit*.57+follow)*(1-serve))
    const force=clamp(power)*(.68+.32*clamp(timing))
    const wide=smooth(.89,1.61,reach)
    const lunge=clamp(.87*wide*press+.48*low)
    const strike=clamp(max(coiled,press,follow))
    const leap=clamp(jump/.215)
    const mid=clamp(hip.x*.59,-.55,.55)*strike+.046*leap*serve
    // After a serve the left shoe meets the turf first. The rear leg stays
    // aloft to counterbalance the torso before taking a short recovery step.
    if(serve>.24&&jump>.024&&jump>=previousJump)serviceClock=0
    else serviceClock+=t
    previousJump=jump
    const landing=smooth(0,.115,serviceClock)*(1-smooth(.235,.474,serviceClock))*(1-leap)
    const toeRise=smooth(.11,.72,serve)*(1-leap)*(1-landing)
    const service=clamp(plant+serve+landing)
    const still=1-smooth(.03,1.2,speed)
    const gait=clamp(run)*(1-.82*service)*smooth(.05,.91,speed)
    const quiet=still*(1-max(service,coiled,hit,follow))
    const shuffle=abs(flowX),depth=abs(flowZ)
    const direction=clamp(yaw,-1.27,1.27)
    const spread=mix(.298+.041*coiled+.028*low,.143+.171*shuffle,gait*(1-.35*strike))
    const stance=mix(spread,mix(.218,.149,leap),service)
    const omega=2*PI*(1.47+.155*speed)
    // A lateral shuffle cannot use a full sprint stride without crossing
    // legs. Shorten ground contact as the lateral component increases.
    const span=min(1.65,omega*min(.182/max(.01,abs(vx)),.316/max(.01,abs(vz)),.353/max(.01,speed)))
    for(const leg of legs){
      const {s,thigh,shin,shoe,origin,ankle,pole}=leg
      const outer=s===ballSide,front=s===-1
      origin.set(s*.084,-.006,.004).applyQuaternion(waist.quaternion).add(hip)
      const phase=atan2(s*sin(cycle),s*cos(cycle))
      const travelT=travel(phase,span,omega)
      const q=clamp((abs(phase)-span)/(PI-span))
      const swing=sin(.5*PI*q)
      const landingFoot=phase<0
      const carry=smooth(.07,.90,speed)
      const brace=(.55+.45*s*stopX)*brake
      const swingHeight=(.046+.034*pace+.079*depth*pace)*(1-.28*strike)
      const bounce=max(0,s*sin(idle))**4*quiet
      const stepOut=outer?(.132*lunge+.048*press):-.062*lunge
      // The stroke-side foot takes the load, then the opposite leg
      // receives it as the racket finishes across the body.
      const centre=hip.x*(.52*strike+.14*leap)+.029*flowX*gait
      let x=s*(stance+stepOut)+centre+.068*stopX*brace
      let z=s*(.031+.127*coiled*ballSide+.047*flowX*gait)
        +hip.z*(.52*press+.23*follow+.13*coiled)
        -(outer?.135*lunge:.105*press)-.041*follow+.095*stopZ*brace
      x+=vx*travelT
      z+=vz*travelT
      const serviceZ=front?-.183-.177*leap-.231*landing:.174+.042*leap+.046*landing
      z=mix(z,serviceZ+vz*travelT,service)
      x+=.064*leap+.041*landing

      const pivot=outer?drive*(1-.61*lunge)*(.75+.39*force):.57*lunge+.20*coiled
      let pitch=-.394*pivot
      let turn=-s*(.223+.13*low)-.71*flowX*gait+.158*direction
      turn+=ballSide*((outer?-.31:-.11)*coiled+(outer?.39:.14)*drive)
      turn-=.16*s*brace
      const roll=swing*carry*(.29+.49*depth)*(.47+.53*pace)
      pitch-=smooth(0,.65,swing)*roll*(landingFoot?.42+.58*swing:1)
      pitch+=landingFoot?.18*depth*carry*sin(PI*q):0
      turn=mix(turn,(front?-.137:-.78)+(front?.21:.38)*leap+.19*landing,service)
      pitch=mix(pitch,front?-.31*leap-.206*toeRise:-.067*plant-.56*max(leap,landing)-.32*toeRise,service)
      const kick=front?0:(.079*leap*service+.163*landing)*(1-smooth(.135,.324,serviceClock))
      let up=max(swing*(1.72-.72*swing)*swingHeight*carry,.017*bounce,kick)
      const air=max(0,min(jump,hip.y-(serve>.2?.945:.86)))

      // Previous sole position translated by actual root travel. Turning
      // the ankle over the toe leaves that contact patch in place.
      const oldPitch=leg.pitch,oldTurn=leg.turn
      leg.pitch=mix(oldPitch,pitch,ease(42))
      leg.turn=mix(oldTurn,turn,ease(25+12*gait))
      const toe=leg.pitch<=0?-.198:.066
      const c=cos(leg.pitch),sn=sin(leg.pitch)
      const rollZ=toe*(1-c)+.101*sn
      const newY=.102*c+toe*sn
      const pivotZ=toe*smooth(.039,.066,max(abs(oldPitch),abs(leg.pitch)))
      const previousZ=pivotZ*cos(oldPitch)-.101*sin(oldPitch)
      const nextZ=pivotZ*c-.101*sn
      const anchorX=ankle.x-dx+sin(oldTurn)*previousZ-sin(leg.turn)*nextZ
      const anchorZ=ankle.z-dz+cos(oldTurn)*previousZ-cos(leg.turn)*nextZ
      x+=sin(leg.turn)*rollZ
      z+=cos(leg.turn)*rollZ
      const gap=hypot(anchorX-x,anchorZ-z)
      const range=hypot(anchorX-origin.x,anchorZ-origin.z,origin.y-newY)
      // Small corrective steps while standing, loading the swing or
      // recovering from a lunge. Never drag the planted shoe into stance.
      if(!init&&leg.adjust<=0&&leg.lock&&air<.004&&speed<.31&&serviceClock>.17){
        const partner=legs[front?1:0]
        const urgent=range>.876||gap>.31
        if(service<.682&&gap>.066&&(urgent||gap>(strike>.03?.159:.102))&&(urgent||partner.adjust<=0)){
          leg.span=.097+min(.079,gap*.18)
          leg.adjust=leg.span
          leg.startX=anchorX;leg.startZ=anchorZ
          leg.hop=.037+min(.048,gap*.135)
        }
      }
      if(air>.005||speed>.72)leg.adjust=0
      if(leg.adjust>0){
        leg.adjust=max(0,leg.adjust-t)
        const u=1-leg.adjust/leg.span
        const a=smooth(.082,.917,u)
        x=mix(leg.startX,x,a);z=mix(leg.startZ,z,a)
        up=max(up,leg.hop*sin(PI*u))
      }
      // An abrupt change of direction can exhaust a leg's reach in the
      // middle of its support phase. Unweight it once, instead of pulling
      // a planted leg back and forth as it hits its extension limit.
      if(!init&&speed>.17&&leg.quick<=0&&leg.lock&&air+up<.011&&
         (range>.89||s*(anchorX-mid)<.083||gap>.30)){
        leg.quick=.067
        leg.braceX=ankle.x; leg.braceZ=ankle.z
      }
      if(leg.quick>0){
        leg.quick=max(0,leg.quick-t)
        const u=1-leg.quick/.067,a=smooth(0,1,u)
        up=max(up,.041*sin(u*PI))
        x=mix(leg.braceX,x,a);z=mix(leg.braceZ,z,a)
      }
      const stanceFrame=air+up<.010
      if(!init){
        const planted=leg.lock&&stanceFrame&&range<.892&&gap<.37
        const blend=planted?0:1
        const allowed=t*(4.5+speed*1.19+3.4*leap)
        const f=min(blend,allowed/max(.00001,gap))
        x=mix(anchorX,x,f);z=mix(anchorZ,z,f)
      }
      // Keep the two feet on their own sides of the moving pelvis.
      x=mid+s*max(.084,s*(x-mid))
      const ax=x-origin.x,az=z-origin.z
      // On a compressed service motion the hip can rise before the jumping
      // cue peaks. Release the heel vertically at extension, avoiding a
      // sudden inward pull of both feet under the hips.
      const liftOff=serve>.10?origin.y-sqrt(max(.16,.887*.887-ax*ax-az*az)):0
      const targetY=max(newY+up+air,liftOff)
      const y=init?targetY:max(newY,min(targetY,ankle.y+t*(6.44+leap*.62)))
      const ay=origin.y-y
      const available=sqrt(max(.0036,.892*.892-ay*ay))
      const limit=min(1,available/max(.001,hypot(ax,az)))
      ankle.set(origin.x+ax*limit,y,origin.z+az*limit)
      const kneeYaw=leg.turn*.71-.124*s+.094*direction
      pole.set(-sin(kneeYaw),.01,-cos(kneeYaw))
      const knee=joint(origin,ankle,pole,.452,.45)
      bone(thigh,origin,knee,.445);bone(shin,knee,ankle,.446)
      shoe.position.copy(ankle)
      shoe.rotation.set(leg.pitch,leg.turn,0,'YXZ')
      const clearance=y-newY
      const touching=clearance<.010
      if(!init&&touching&&!leg.lock&&leg.height>.021&&cooldown<=0){
        const velocity=clamp((leg.up-clearance)/max(.001,t)/2.3)
        sound=max(sound,clamp(.088+.39*pace+.153*velocity+.24*brace+.16*press+.093*force*hit+(front?.68:.25)*landing))
      }
      leg.height=touching?0:max(leg.height,clearance)
      leg.lock=touching
      leg.up=clearance
    }
    if(sound>0)cooldown=.135
    return sound
  }
}
