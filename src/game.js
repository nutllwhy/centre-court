import {W,L,BOX,R,STEP,G,clamp,mix,tape,fly,bounce,predict,shot,paceLimit} from './flight.js'
export {W,L,BOX,R,STEP,G,clamp,mix,tape,fly,shot} from './flight.js'
import {planAI,computer,receiveServe} from './rival.js'
import {Contact} from './strings.js'
const norm=Math.hypot,unit=x=>clamp(x,0,1)
const rand=(a,b)=>mix(a,b,Math.random()),noise=()=>Math.random()+Math.random()-1
function actor(side) {
  return {x:0,z:side*12.28,vx:0,vz:0,side:1,action:'idle',elapsed:2,height:1,reach:.8,charge:0}
}
export function move(p,dx,dz,speed,dt,side,lo,hi){
  const fromX=p.x,fromZ=p.z*side
  const d=Math.max(norm(dx,dz),1)
  const ax=speed*dx/d-p.vx,az=speed*dz/d-p.vz
  const amount=Math.min(1,(dx||dz?32:43)*dt/Math.max(.001,norm(ax,az)))
  p.vx+=ax*amount
  p.vz+=az*amount
  p.x=clamp(p.x+p.vx*dt,-7.75,7.75)
  p.z=side*clamp(side*(p.z+dt*p.vz),lo,hi)
  // Slide along the umpire stand. Clamp the face we actually crossed,
  // otherwise a diagonal sprint can teleport the player by over a metre.
  if(p.x<-6.6&&Math.abs(p.z)<1.95){
    if(fromX< -6.6&&fromZ>=1.95){p.z=side*1.95;p.vz=0}
    else {p.x=-6.6;p.vx=0}
  }
  if(Math.abs(p.x)>=7.75&&p.vx*p.x>0)p.vx=0
  if((p.z*side<=lo&&p.vz*side<0)||(p.z*side>=hi&&p.vz*side>0))p.vz=0
}
export class Match {
  constructor(sound,event,models){
    this.contact=new Contact(models)
    this.sound=sound
    this.event=event
    this.keys=new Set()
    this.time=0
    this.nextLevel=0
    this.gamesToWin=3
    this.reset()
  }
  reset(){
    this.keys.clear()
    this.drill=null
    this.rivalState=null;this.lastImpact=null;this.pointAt=-2
    this.points=[0,0]; this.games=[0,0]; this.total=[0,0]
    this.best=0; this.fastest=0
    this.stats=[0,1].map(()=>({ace:0,net:0,speed:0,faults:0}))
    this.faults=0
    this.ready()
  }
  get preMatch(){
    return !this.drill&&this.phase==='ready'&&!this.faults&&this.total[0]+this.total[1]===0
  }
  get matchOver(){return Math.max(...this.games)>=this.gamesToWin}
  setQuick(enabled){
    if(this.preMatch)this.gamesToWin=enabled?1:3
  }
  // Each feed uses the regular serve, bounce and racket. A legal first
  // bounce of the return ends the exercise without awarding match points.
  startDrill(){
    if(!this.preMatch&&!(this.drillDone&&this.phase==='ready'))return
    this.drill={hits:0,feeds:0}
    this.ready()
    this.space()
  }
  get drillDone(){return this.drill?.hits===3}
  get server(){return this.drill?-1:(this.games[0]+this.games[1])%2===0?1:-1}
  get diagonal(){return ((this.drill?.feeds??(this.points[0]+this.points[1]))%2===0)?1:-1}
  get serving(){return this.phase==='ready'||this.phase==='toss'}
  get difficulty(){
    const load=Math.min(1,Math.max(0,this.rally-1)/10)
    return this.level<0?.54*load:this.level>0?.29+.71*load:load
  }
  selectLevel(value){
    this.nextLevel=clamp(value,-1,1)
    if(this.phase==='ready')this.level=this.nextLevel
  }
  display(i){
    const [a,b]=this.points
    if(a>=3&&b>=3)return a===b?'40':this.points[i]>this.points[1-i]?'AD':'40'
    return ['0','15','30','40'][this.points[i]]||'40'
  }
  ready(){
    this.level=this.nextLevel
    this.whiffReason=null;this.decidingShot='';this.serveMistake=''
    this.phase='ready'
    this.me=actor(1);this.ai=actor(-1)
    const s=this.server, diag=this.diagonal
    this.me.x=diag*(s===1?1.16:1.90)
    this.ai.x=-diag*(s===-1?1.16:1.90)
    this.me.z=s===1?12.31:12.14
    this.ai.z=s===-1?-12.31:-11.95
    this.ball={x:0,y:1,z:12,vx:0,vy:0,vz:0,wx:0,wy:0}
    this.tossTime=0; this.rally=0; this.speed=0;this.age=0
    this.held=false;this.buffer=null;this.me.charge=0;this.last=0;this.middleReturns=0
    this.aiAtNet=false;this.netStreak=0;this.recover=0;this.aiPlan=null;this.first=null;this.bounces=0
    this.serveAt=0; this.servePressed=0;this.path=null; this.handSide=0; this.serveInFlight=false; this.note=''; this.winner=0
    this.target={x:0,z:-9.6,default:true};this.lockUntil=-1;this.lastImpact=null
    this.contact.update(this,0);this.poseAt=this.time
    this.event('ready')
  }
  space(){
    if(this.phase==='point'){
      if(this.time-this.pointAt>.34)this.timer=0
      return
    }
    if(this.phase==='ready'){
      if(this.drillDone){this.reset();return}
      this.phase='toss'
      this.tossTime=0;this.tossSide=this.server
      this.tossObj=this.server===1?this.me:this.ai
      this.tossObj.vx=this.tossObj.vz=0
      this.tossFrom={x:this.ball.x,y:this.ball.y,z:this.ball.z}
      this.sound.toss()
      this.event('toss')
    }else if(this.phase==='toss'&&this.server===1&&!this.serveAt) this.serve()
  }
  serve(){
    const s=this.server,p=this.tossObj,delta=Math.abs(this.tossTime-.60)
    const perfect=s===1?delta<=.085:Math.random()<.36
    if(s===1&&delta>.225){
      this.serveMistake=this.tossTime<.375?'early':'late'
      this.event('grade','Miss')
      this.loseServe('发球失误')
      return
    }
    // Grade the button itself. Only the racket acceleration and the ball
    // leaving the strings wait for the swing, never the timing judgement.
    this.servePressed=this.tossTime
    this.serveAt=s===1?Math.max(.538+.38*(this.tossTime-.38),this.tossTime+.079):.60
    this.serveQuality=perfect
    this.serveAim=[this.aimX,this.aimZ]
    if(s===1)this.event('grade',perfect?'Perfect':'Good')
  }
  strikeServe(){
    const s=this.server,p=this.tossObj,perfect=this.serveQuality
    if(this.drill){
      const n=this.drill.hits
      this.phase='play'
      this.launch(-1,'serve',p.x-.40,2.88,p.z+.48,this.diagonal*[1.53,2.06,1.25][n],
        5.72,26+n*1.7,152,0,.115)
      return
    }
    const spread=perfect?.09:.39
    const x=s===1?this.serveAim[0]+noise()*spread:this.diagonal*(Math.random()<.72?rand(.85,2.45):rand(2.45,3.21))
    const z=s===1?this.serveAim[1]+noise()*spread:rand(5.15,6.12)
    const speed=s===1?(perfect?49.6:39.7):(perfect?39:34.5)*(1+(this.level<0?.175:.10)*this.level)
    this.phase='play'
    this.launch(s,'serve',p.x+s*.40,2.88-4.905*(this.tossTime-.60)**2,p.z-s*.48,x,z,speed,perfect?162:208,s*rand(-76,-32),.045)
  }
  aim(u,v){
    this.target.default=false
    this.target.x=clamp(u,-3.93,3.93)
    this.target.z=clamp(v,-11.55,-3.25)
  }
  get aimX(){
    if(this.serving&&this.server===1)
      return -this.diagonal*clamp(this.target.default?2:-this.diagonal*this.target.x,.33,3.78)
    return this.target.x
  }
  get aimZ(){return this.serving&&this.server===1?clamp(this.target.z,-6.10,-3.75):this.target.z}
  get charging(){return this.held&&this.phase==='play'}
  down(){
    if(this.phase!=='play'||this.held||this.buffer)return
    this.held=true;this.start=this.time
    // Allow an early thumb drag to aim without forcing full power long
    // before the arriving ball. The meter and the actual shot share a clock.
    this.chargeDuration=this.touchMove&&this.last===-1?clamp(this.lead-.055,.88,1.68):.88
  }
  // ETA is a cue, not an impact decision. Estimate the time left until
  // the ball reaches a useful contact point about 74 cm ahead of the hips.
  get lead(){
    const p=this.me,b=this.ball
    const v=Math.max(2,b.vz-p.vz),dz=p.z-b.z-.745
    let dt=dz/v
    if(dt>0){
      dt+=.0105*dz*dt
      const first=this.first
      if(first&&!this.bounces&&this.age+dt>first.t){
        dt+=(dt-(first.t-this.age))*.23
        if(this.serveInFlight)dt=Math.max(dt,first.t-this.age+.055)
      }
    }
    return dt
  }
  get canReturn(){
    return this.phase==='play'&&this.last===-1&&(!this.serveInFlight||this.bounces>0)
  }
  get baseCue(){return this.level<0?.346:.295}
  // Allow time for a reaction plus a mouse press/release. The swing still
  // has to reach the ball at its predicted position on the simulated path.
  get releaseCue(){
    if(this.drill)return .41
    if(this.level>0)return this.touchMove?.355:.295
    return this.level<0?.44:.4
  }
  get reachable(){
    // Paint the release window before the instant of physical contact.
    const x=this.me.pose
    if(this.buffer||this.time<this.lockUntil||!x)return false
    return this.phase==='play'&&this.last===-1&&x&&x.tracking<1.57&&
      x.viable&&x.eta<=this.releaseCue&&x.eta>=(this.held&&this.me.charge>.12?.038:.062)
  }
  release(type){
    if(type==='drive'&&!this.held)return
    const power=type==='drive'?unit((this.time-this.start)/(this.chargeDuration||.88)):0
    const wasHeld=this.held
    this.held=false;this.me.charge=0
    if(this.phase!=='play'||this.last!==-1||this.buffer||this.time<this.lockUntil)return
    const eta=this.me.pose?.eta??this.lead
    const lead=clamp(eta,.044,this.releaseCue-.003)
    const ticks=Math.max(5,Math.round(lead/STEP))
    const p=this.me,side=p.pose?.side||this.handSide||(this.ball.x<p.x?-1:1)
    const distance=p.z-this.ball.z
    const tight=distance<1.54
    const hasLoad=wasHeld&&power>.12
    const minTicks=tight&&hasLoad?4:(!hasLoad&&type!=='slice'?8:6)
    this.buffer={time:this.time,eta,type,power,x:this.aimX,z:this.aimZ,
      at:this.time+Math.max(ticks,minTicks)*STEP,side}
    this.lockUntil=this.time+.125
    this.event('swing',type)
  }
  canStrike(s){
    if(!this.canPlay(s))return false
    const p=s>0?this.me:this.ai, b=this.ball,dx=Math.abs(b.x-p.x),z=(p.z-b.z)*s
    if(dx>1.77||z<-.18||z>1.44||b.y<.13||b.y>2.55||s*b.z<=.07)return false
    this.sync()
    if(!p.pose?.committed)return false
    const impact=this.contact.test(s)
    if(!impact)return false
    this.contact.meet(s,b,impact)
    this.lastImpact={...impact,side:s,at:this.time}
    return true
  }
  canPlay(s){return this.phase==='play'&&this.last===-s&&(!this.serveInFlight||this.bounces>0)}
  missReason(){
    const u=this.buffer,p=this.me,b=this.ball
    if(!u)return ''
    if(u.eta>this.releaseCue+.001)return '挥拍过早'
    if(Math.abs(b.x-p.x)>1.61||p.z-b.z>1.51)return '跑位不足'
    if(b.y>2.34)return '来球过高'
    if(u.eta<.018||b.z>p.z-.12)return '挥拍过晚'
    return '未碰到拍面'
  }
  tryHit(){
    const u=this.buffer
    if(!u||this.last!==-1)return
    const b=this.ball,p=this.me
    const left=u.at-this.time
    if(left>.003)return
    if(left<-.058||p.z-b.z<-.28){
      this.whiff(this.missReason())
      return
    }
    if(!this.canStrike(1))return
    const {type,power,x:targetX,z:targetZ}=u
    const slice=type==='slice',volley=!this.bounces
    this.middleReturns=!slice&&Math.abs(targetX)<1.15?this.middleReturns+1:0
    const gap=p.z-b.z
    const hard=unit((power-.68)/.32)
    const stretch=unit((Math.abs(b.x-p.x)-1.08)*1.74)
    const running=unit((norm(p.vx,p.vz)-2.1)/5.3)
    const late=unit((.055-u.eta)/.091)
    const early=unit((u.eta-(this.baseCue-.111))/.145)
    const low=unit((.47-b.y)/.37)
    const timing=unit(1-.63*late-.50*early-.38*unit(Math.abs(gap-.72)-.16))
    const balance=unit(1-.22*running-.34*stretch-.14*low)
    const quality=unit(timing*balance*this.lastImpact.quality)
    this.lastImpact.timing=timing
    this.lastImpact.quality=quality
    this.lastImpact.balance=balance
    this.lastImpact.label=late>.5?'偏晚':early>.58?'偏早':quality>.9?'甜点击球':stretch>.63?'伸拍救球':slice?'切削放短':volley?'截击':'抽击'
    const error=1-quality
    // A late contact leaks to the racket side; an early one pulls across
    // the body. No coin flip can unconditionally force the ball outside.
    const drift=(late*.64-early*.53)*u.side
    const scatter=.12+.73*error+.40*hard*hard+hard*error*.74
    let x=targetX+drift+noise()*scatter+.061*p.vx*(.35+hard*.65)
    let z=targetZ+noise()*(.19+.89*error+hard*.48)
    const under=unit((.44-b.y)/.31)
    if(slice){
      x=targetX*.954+.52*drift+noise()*(.19+.73*error)
      z=clamp(targetZ*.298,-3.46,-2.10)+noise()*(.27+.89*error)-.33*late
    }
    const capped=paceLimit(b,targetX,targetZ,volley?33.2:36.7,volley?96:255,0,.173)
    // Very short low pickups can only clear the net on the high arc.
    // Start near the minimum-energy solution, not below it, where
    // reducing horizontal speed actually raises total launch speed.
    const range=norm(targetX-b.x,targetZ-b.z)
    const best=Math.sqrt(5.7*range)*(1+.011*range)
    const floor=Math.min(volley?18.3:21.8,Math.max(capped*.69,Math.min(.983*capped,best)))
    const pace=slice?clamp(norm(b.z-z,b.x-x)*.93,6.6,17.9):mix(floor,capped,power)*(.88+.12*quality)
    const spin=slice?-141:volley?56+power*40:138+power*117
    // At full stretch or on an overhit, small errors in face angle
    // actually change flight time, net clearance and landing depth.
    const faceBias=slice?-.004*error:hard*hard*(.014+.024*error)+.011*late-.015*early
    const variance=slice?.004+.013*error:.002+.022*error+hard*hard*.014
    const tilt=faceBias+noise()*variance-.014*under*error
    this.launch(1,slice?'slice':volley?'volley':'drive',b.x,b.y,b.z,x,z,pace,spin,
      slice?rand(-64,42):rand(-26,26),slice?.135:-1,tilt)
  }
  whiff(note){
    const p=this.me,u=this.buffer
    if(!u)return
    const a=p.pose
    if(a){
      p.action=a.type;p.elapsed=.04;p.height=a.height;p.depth=a.depth;p.reach=a.reach
      p.strikeX=a.strikeX;p.side=a.side;p.power=u.power
    }
    this.buffer=null
    // A second shot cannot start before the missed swing clears the
    // hitting shoulder. The follow-through must unwind first.
    this.lockUntil=this.time+.368
    this.whiffReason={text:note,until:this.time+.73}
    this.event('miss',note)
  }
  launch(side,type,x,y,z,tx,tz,pace,spin,curve,clearance,tilt=0){
    const p=side===1?this.me:this.ai
    const b=this.ball=shot({x,y,z},tx,tz,pace,spin,curve,clearance)
    if(tilt)b.vy+=tilt*pace
    const user=this.buffer
    const impact=this.lastImpact
    p.timing=type==='serve'?1:impact?.timing??1
    p.quality=type==='serve'?(this.serveQuality?1:.62):impact?.quality??1
    p.action=type;p.elapsed=0
    p.strikeX=(x-p.x)*side
    p.side=type==='serve'?1:(p.pose?.side||this.handSide||(p.strikeX>=-.025?1:-1))
    p.power=user?.power??clamp((pace-20)/16,0,1)
    this.handSide=0
    p.reach=Math.abs(x-p.x);p.height=y;p.depth=(p.z-z)*side
    this.speed=Math.round(norm(b.vx,b.vy,b.vz)*3.6)
    if(side===1)this.fastest=Math.max(this.fastest,this.speed)
    const stat=this.stats[side===1?0:1]
    stat.speed=Math.max(stat.speed,this.speed)
    if(type==='volley')stat.net++
    this.rally++;this.best=Math.max(this.best,this.rally)
    this.last=side;this.bounces=0;this.age=0;this.serveInFlight=type==='serve'
    this.buffer=null
    const predicted=predict(b)
    this.first=predicted.first;this.path=predicted.path
    if(side===1&&!this.drill)this.planAI(predicted)
    this.sound.hit(type,this.speed,x,p.quality,p.power)
    this.event('hit',type)
  }
  // Predict a *place to swing*. The strings still have to intersect the
  // incoming ball. A missed swing travels through the empty contact zone.
  prepare(s){
    if(this.phase!=='play'||this.last!==-s||!this.path)return null
    const a=s===1?this.me:this.ai
    const u=s===1?this.buffer:null,b=this.ball
    let q,eta,px,pz,early=false
    if(s===-1){
      const plan=this.aiPlan
      if(!plan||this.age<plan.delay-.064)return null
      eta=plan.t-this.age
      if(eta>.64||eta<-.09)return null
      q=plan
      const f=unit(eta/.22)
      px=mix(a.x,plan.standX,f);pz=mix(a.z,plan.standZ,f)
    }else{
      if(!u&&b.z>a.z+.12)return null
      const path=this.path,at=this.age
      let value=1e6
      if(u){
        eta=u.at-this.time
        early=u.eta>this.releaseCue+.001
        if(!u.goal){
          const v=(at+eta)*60,from=Math.max(0,Math.floor(v)-1)
          const c=path[from]||path.at(-1)||b,d=path[from+1]||c,f=v-Math.floor(v)
          u.goal={x:mix(c.x,d.x,f),y:mix(c.y,d.y,f),z:mix(c.z,d.z,f),bounced:c.bounced||d.bounced}
        }
        q=u.goal
      }else{
        const from=Math.max(0,Math.floor(at*60)-2)
        for(let j=from;j<path.length&&j<from+46;j++){
          const pt=path[j],t=pt.t-at
          if(this.serveInFlight&&!pt.bounced)continue
          if(pt.z<.07)continue
          const dz=a.z+a.vz*clamp(t,0,.137)-pt.z
          // If a deep ball bounces beside the front foot, take it just
          // before the bounce or on the rise. The bottom of the bounce
          // is below the playable part of the string bed.
          const dip=Math.max(0,.214-pt.y)
          const cost=Math.abs(dz-.745)+dip*8.6+Math.max(0,pt.y-2.3)*1.85+
            Math.max(0,dz-1.235)*1.64+Math.max(0,.18-dz)*1.83
          if(cost<value){q=pt;eta=t;value=cost}
          if(dz<.16)break
        }
        if(!q||eta>.64||value>1.49)return null
        if(eta<.105&&q.y>.435)eta=clamp(this.lead,eta-.041,eta+.041)
      }
      px=a.x+a.vx*clamp(eta,0,.209);pz=a.z+a.vz*clamp(eta,0,.138)
    }
    const x=(q.x-px)*s
    if(!u&&Math.abs(x)>2.57&&eta>.052)return null
    const pref=x<-.11?-1:1
    if(!this.handSide||this.handSide*x<-(eta>.25?.23:eta>.095?.39:.56))this.handSide=pref
    const side=u?.side||this.handSide
    let z=(pz-q.z)*s
    const viable=q.y>=.158&&q.y<2.40&&z>-.045&&z<1.41
    if(s===1&&!u)z=clamp(z,.58,.88)
    else z=clamp(z,.104,early?.91:1.13)
    const volley=!q.bounced&&!this.serveInFlight
    const type=u?.type==='slice'?'slice':volley?'volley':'drive'
    const crossing=s===1?unit((Math.abs(a.vx)-1.8)/4)*unit((1.37-Math.abs(x))/.884)*unit((eta-.062)/.136):0
    return {type,side,crossing,viable,reach:Math.abs(x),strikeX:clamp(x,-1.66,1.66),
      height:clamp(q.y,.19,2.445),depth:z,eta,tracking:Math.abs(x),
      committed:s===-1||!!u,holding:s===1&&this.held,power:s===1?(u?.power??a.charge):.58}
  }
  planAI(prediction){planAI.call(this,prediction)}
  computer(dt){computer.call(this,dt)}
  loseServe(reason){
    if(this.faults===0){
      this.faults=1;this.end(0,reason+' · 二发')
    }else this.end(-this.server,'双误')
  }
  end(side,reason){
    if(this.phase==='point'||this.phase==='finished')return
    if(side===-1&&this.last===-1&&(reason==='二跳未接'||reason==='穿越得分')){
      const why=this.missReason()||(this.whiffReason?.until>this.time?this.whiffReason.text:'')
      if(why)reason+=' · '+why
    }
    this.pointAt=this.time;this.phase='point';this.winner=side;this.note=reason;this.timer=side===0?1.48:2.02
    this.held=false;this.buffer=null;this.me.charge=0
    if(this.drill){
      this.drill.feeds++
      if(side===1){this.drill.hits++;this.sound.cheer(true,.45)}
      this.timer=this.drillDone?.85:1.28
    }else if(side){
      const i=side===1?0:1
      if(this.rally===1&&side===this.last&&this.serveInFlight&&this.bounces>0){
        this.stats[i].ace++
        this.note='ACE · '+(reason.split(' · ')[1]||'发球直接得分')
      }
      if(reason==='双误')this.stats[1-i].faults++
      this.total[i]++
      this.points[i]++;this.faults=0
      this.sound.cheer(side===1,clamp(.61+this.rally*.067+(this.total[0]+this.total[1]>0&&this.points[0]===0&&this.points[1]===0?.31:0),.64,1.51))
      if(this.points[i]>=4&&this.points[i]-this.points[1-i]>=2){
        this.decidingShot=this.note
        this.games[i]++;this.points=[0,0]
        this.note=side===1?'拿下本局':'对手拿下本局'
        this.timer=2.7
      }
    }
    this.event('point')
  }
  sync(){
    if(this.poseAt!==this.time){
      const step=clamp(this.time-this.poseAt,0,STEP)
      this.contact.update(this,step);this.poseAt=this.time
    }
  }
  tick(dt){
    this.simulate(dt)
    this.sync()
  }
  simulate(dt){
    this.time+=dt
    const p=this.me, ai=this.ai, b=this.ball
    p.elapsed+=dt; ai.elapsed+=dt
    if(this.phase==='finished')return
    if(this.phase==='point'){
      p.vx*=.9;p.vz*=.9;ai.vx*=.9;ai.vz*=.9
      fly(b,dt)
      if(b.y<=R){
        b.y=R;b.vy=Math.abs(b.vy)*.47;b.vx*=.93;b.vz*=.93
      }
      if(Math.abs(b.z)>19){b.z=Math.sign(b.z)*19;b.vz*=-.34}
      this.timer-=dt
      if(this.timer<=0){
        if(this.matchOver){
          this.phase='finished'; this.event('finished')
        }else{
          this.ready()
          if(this.drill&&!this.drillDone)this.space()
        }
      }
      return
    }
    if(this.phase==='play'||this.server===-1||this.phase==='ready'){
      const key=k=>this.keys.has(k)?1:0
      const setting=this.phase==='ready'&&this.server===1
      const controls=this.touchMove?.()||[key('KeyD')-key('KeyA'),key('KeyS')-key('KeyW')]
      move(p,controls[0],controls[1],setting?3.3:7.42,dt,1,setting?12.23:.57,setting?13.6:16.2)
      if(setting){
        const sx=p.x
        p.x=this.diagonal*clamp(this.diagonal*p.x,.30,3.83)
        if(p.x!==sx)p.vx=0
        if((p.z<=12.23&&p.vz<0)||(p.z>=13.60&&p.vz>0))p.vz=0
      }
    }
    if(this.phase==='ready')return
    if(this.phase==='toss'){
      this.tossTime+=dt
      const t=this.tossTime,s=this.tossSide,a=this.tossObj,k=clamp(t/.535,0,1)
      if(s===1)receiveServe.call(this,dt)
      b.x=mix(this.tossFrom.x,a.x+s*.40,k)
      b.z=mix(this.tossFrom.z,a.z-s*.48,k)
      b.y=2.88-.5*G*(t-.60)**2+(this.tossFrom.y-1.1142)*Math.max(0,1-t/.23)
      b.vy=(.6-t)*G
      if(!this.serveAt&&(t>.835||(s===-1&&t>=.481)))this.serve()
      if(this.serveAt&&t>=this.serveAt-1e-7)this.strikeServe()
      return
    }
    this.age+=dt
    if(this.charging)p.charge=clamp((this.time-this.start)/this.chargeDuration,0,1)
    const lastZ=b.z, lastY=b.y
    fly(b,dt)
    if(lastZ*b.z<=0&&lastZ!==b.z&&Math.abs(b.x)<6.45){
      const height=mix(lastY,b.y,lastZ/(lastZ-b.z))
      if(height-R<=tape(b.x)){
        this.sound.net()
        b.vz*=-.11;b.vx*=.4;b.vy=Math.min(.65,b.vy*.35);b.z=this.last*.055
        this.event('net')
        if(this.serveInFlight)this.loseServe('发球下网')
        else this.end(-this.last,'下网')
        return
      }
    }
    if(b.y<=R&&b.vy<0){
      const frac=clamp((R-b.y)/(lastY-b.y),0,1)
      const x=b.x-b.vx*dt*frac,z=mix(b.z,lastZ,frac)
      this.sound.bounce(x)
      this.event('bounce',{x,z})
      bounce(b)
      this.bounces++
      if(this.bounces>1){this.end(this.last,'二跳未接');return}
      const margin=R+.025
      const wrongSide=z*this.last>=0
      if(this.serveInFlight&&(Math.abs(z)>BOX+margin||Math.abs(x)>W+margin||wrongSide||x*this.last*this.diagonal>margin)){
        this.loseServe('发球出界')
        return
      }
      if(Math.abs(z)>L+margin||Math.abs(x)>W+margin||wrongSide){
        this.end(-this.last,'出界')
        return
      }
      if(this.drill&&this.last===1){this.end(1,'回球落界内');return}
    }
    if(Math.abs(b.z)>18.55||Math.abs(b.x)>10.5||this.age>3.5){
      if(!this.bounces&&this.serveInFlight)this.loseServe('发球出界')
      else this.end(this.bounces?this.last:-this.last,this.bounces?'穿越得分':'出界')
      return
    }
    if(!this.drill)this.computer(dt)
    this.tryHit()
  }
}
