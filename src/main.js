import {session} from './session.js'
import {courtHints,pointNotice} from './hints.js'
import {bindInput} from './input.js'
import {controls} from './touch.js'
import {makeReplay} from './replay.js'
import * as T from 'three'
import {Match,STEP,clamp,mix} from './game.js'
import {makeCourt,softSpot} from './court.js'
import {makeStands} from './stands.js'
import {createPlayer} from './players.js'
import {makeSound} from './audio.js'
const $=id=>document.getElementById(id), view=$('view')
function init(){
const sound=makeSound()
let lost=false,quietAt=0,resuming=0,redraw=false
let muted=false,modal=false,stage='',lastFrame=0,acc=0,bannerEnd=-1,shake=0
const renderer=new T.WebGLRenderer({canvas:view,antialias:true,alpha:false,powerPreference:'high-performance'})
const compact=renderer.capabilities.maxTextureSize<4096||
  (navigator.deviceMemory>0&&navigator.deviceMemory<=4)
renderer.setClearColor(0xffdfb2)
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
const scene=new T.Scene(),cam=new T.PerspectiveCamera(43.5,1,.1,153)
scene.fog=new T.FogExp2(0xffd4ad,.0068)
scene.add(new T.HemisphereLight(0xfff5ff,0xb5c3bd,1.40))
const sun=new T.DirectionalLight(0xffcf92,2.86)
sun.position.set(-28,20,-12);sun.castShadow=true
Object.assign(sun.shadow.camera,{left:-18,right:18,top:16,bottom:-16,near:2,far:67})
sun.shadow.camera.updateProjectionMatrix()
const shadowSize=compact?1024:2048
sun.shadow.mapSize.set(shadowSize,shadowSize);sun.shadow.normalBias=.021;sun.shadow.bias=-.0001
scene.add(sun)
const front=new T.DirectionalLight(0xddebff,.58);front.position.set(2,4,8);scene.add(front)
const court=makeCourt(scene,compact)
const stands=makeStands(scene,compact)
const hints=courtHints(cam)
const players=[createPlayer(true),createPlayer(false)]
for(let i=0;i<2;i++){
 const model=players[i]
 model.root.rotation.y=i*Math.PI
 scene.add(model.root)
 model.shadow=softSpot(0x132510,.68,1.46,.74);scene.add(model.shadow)
}
let w,h,fov,ratio,baseZ=22.36,baseY=5.53,camZ=baseZ,camX=0,camY=baseY,tilt=13.76
let zoom=0,frameAvg=.016,slowFor=0,fastFor=0,pixelBudget=1,renderAge=0
function sizePixels(){
  const limit=compact?1280000:2630000
  ratio=Math.min(devicePixelRatio,compact?1.4:1.75,Math.max(.65,Math.sqrt(limit/(w*h))))*pixelBudget
  renderer.setPixelRatio(ratio);renderer.setSize(w,h,false)
}
function resize(){
  const turning=w&&((w>h)!==(innerWidth>innerHeight))
  w=Math.max(1,innerWidth);h=Math.max(1,innerHeight)
  if(turning&&lastFrame)interrupt()
  cam.aspect=w/h
  const narrow=clamp((1.42-cam.aspect)/.81,0,1)
  fov=42+5.3*narrow
  cam.fov=fov
  baseZ=22.36+4.46*narrow
  baseY=5.53+2.17*narrow
  if(!lastFrame||turning){camZ=baseZ;camY=baseY}
  redraw=true
  cam.updateProjectionMatrix()
  sizePixels()
}
resize()
window.addEventListener('resize',resize)
// Ignore startup, screenshots and isolated frame hitches. Recover detail
// slowly and only resize between points when scaling up.
function performanceBudget(dt){
  if(!dt)return
  renderAge+=dt
  if(renderAge<1.3)return
  frameAvg+=.043*(dt-frameAvg)
  slowFor=frameAvg>.023?slowFor+dt:Math.max(0,slowFor-dt)
  fastFor=frameAvg<.0179?fastFor+dt:0
  if(slowFor>1.85&&pixelBudget>.755){
    pixelBudget=Math.max(.75,pixelBudget-.13);slowFor=0;fastFor=0;sizePixels()
  }else if(fastFor>16&&pixelBudget<1&&game.phase==='ready'){
    pixelBudget=Math.min(1,pixelBudget+.08);fastFor=0;sizePixels()
  }
}
const v=new T.Vector3()
const smooth=(a,b,x)=>{const k=clamp((x-a)/(b-a),0,1);return k*k*(3-2*k)}
function camera(g,dt){
  const p=g.me, approach=clamp((12.1-p.z)/10.4,0,1),back=clamp(p.z-12.31+clamp(p.vz*.152,0,1.11),0,4.21)
  const k=lastFrame===0?1:1-Math.exp(-dt*6.75)
  const rush=g.phase==='play'&&g.last===-1&&p.pose
  const focus=rush?smooth(.64,.18,p.pose.eta)*.93:g.phase==='toss'&&g.server===1?.7:0
  const kick=p.elapsed<.36&&g.phase!=='ready'?Math.exp(-p.elapsed*8)*p.power:0
  const easeOut=.7*smooth(4.05,6.9,Math.abs(p.x))
  zoom=mix(zoom,focus,1-Math.exp(-dt*6.3))
  camZ=mix(camZ,baseZ-approach*5.32+back*.97+.52*easeOut-.165*zoom,k)
  camY=mix(camY,baseY+approach*1.12+back*.007+.18*easeOut,k)
  const bias=clamp(g.ball.x*.045,-.17,.17)*(g.phase==='play'?1:0)
  // Shade the camera toward the active sideline before the player's
  // outside shoulder or racket runs off the edge of a narrow display.
  const flank=smooth(2.9,7.1,Math.abs(p.x))*(1-smooth(.99,1.72,cam.aspect))
  const tall=1-smooth(.51,.99,cam.aspect)
  camX=mix(camX,p.x*(.594+flank*(.176+.193*tall))+.128*tall*p.vx-.69*g.diagonal*(g.serving&&g.server===1?1:0)+bias,k)
  const narrow=clamp((1.42-cam.aspect)/.81,0,1)
  const frameFov=fov+easeOut*1.45+flank*(1.76+tall*10.5)-.66*zoom+.94*kick
  if(Math.abs(cam.fov-frameFov)>.002){cam.fov=frameFov;cam.updateProjectionMatrix()}
  shake*=Math.exp(-dt*20)
  cam.position.set(camX+shake*.28*Math.cos(g.time*51),camY+Math.sin(g.time*78)*shake,camZ)
  tilt=13.76+approach*4.22+narrow*2.19+back*.103+.28*zoom
  cam.rotation.order='YXZ'
  cam.rotation.set(-tilt*Math.PI/180,Math.atan2(camX*(.77-.23*tall*flank),camZ+5),0)
  cam.updateMatrixWorld()
}

function mesh(geo,color){
  const m=new T.Mesh(geo,new T.MeshBasicMaterial({color}))
  scene.add(m)
  return m
}
const ball=mesh(new T.SphereGeometry(1,18,12),0xebff24)
const seam=[]
for(let i=0;i<64;i++){
  const t=i/64*2*Math.PI, a=.73*Math.sin(2*t)
  seam.push(new T.Vector3(Math.cos(t)*Math.cos(a),Math.sin(a),Math.sin(t)*Math.cos(a)))
}
ball.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(seam,true),64,.045,5,true),new T.MeshBasicMaterial({color:0xffffdb})))
const darkRim=new T.Mesh(new T.SphereGeometry(1.075,16,10),new T.MeshBasicMaterial({side:T.BackSide,color:0x4c6014}))
ball.add(darkRim)
const bShadow=softSpot(0x141d0d,.95,.48,.36)
scene.add(bShadow)
const trail=[]
for(let i=0;i<11;i++){
  const m=mesh(new T.SphereGeometry(1,6,5),0xefff66)
  m.material.transparent=true;m.material.opacity=.42*(1-i/11);m.material.depthWrite=false;m.visible=false
  trail.push(m)
}
function ring(r,tint,opacity,inner=.92){
  const g=new T.RingGeometry(r*inner,r,72)
  const m=mesh(g,tint)
  m.material.opacity=opacity;m.material.transparent=true;m.material.depthWrite=false;m.rotation.x=-Math.PI/2
  return m
}
function marker(color,rad,filled){
  const m=new T.Group();scene.add(m)
  m.add(ring(rad*1.10,0x14250c,.70,.695),ring(rad,color,1,.807),ring(rad*.84,color,filled?.16 :.09,0))
  if(filled){
    m.add(ring(.128,0x294119,.94,0),ring(.093,color,1,0))
    for(let i=0;i<4;i++){
      const bar=mesh(new T.BoxGeometry(.069,.016,.226),color)
      const a=i*Math.PI/2
      bar.position.set(Math.sin(a)*rad,0,Math.cos(a)*rad);bar.rotation.y=a
      m.add(bar)
    }
  }
  m.children.forEach((a,i)=>a.renderOrder=3+i)
  return m
}
const aim=marker(0xe4ff4b,.52,true),landing=marker(0xffffff,.425,false)
const impact=ring(.38,0xffffe2,.8,.94),feet=ring(.87,0xe0ff5c,.88,.942)
let impactTime=-1,showContact=false,cheer=0,pointHeat=0,feedbackAt=-2,flash=0,shownBest=0,auto=false,playedThisPoint=false
let pendingFilm=false
const replay=makeReplay(players,cam)
const stamp=ring(.368,0xf6ffb3,.94,.83)
stamp.visible=false
const replayPose={phase:'play',time:0,age:0,ball:null}
const overlay=document.querySelector('.overlay')
const spot=new T.Vector3(),footScreen=new T.Vector3()
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
const peak=ring(.146,0xffffdf,.72,.89)
const readyPing=ring(.91,0xdfff5c,.85,.964)
// An outline only on pixels where the near player's kit hides the ball.
// The depth buffer masks this entirely in the normal line of sight.
const trace=[ring(1.52,0x173a1e,.86,.76),ring(1.39,0xf2ff62,.96,.862)]
for(const [i,r] of trace.entries()){
  r.material.depthFunc=T.GreaterDepth
  r.renderOrder=9+i
}
let peakAt=-1
function drawActors(g,frameDt,film=false){
  const dt=frameDt
  for(const model of players){
    model.shadow.position.set(model.root.position.x+.04,.011,model.root.position.z)
  }
  const b=g.ball

  ball.visible=b.y>0&&Math.abs(b.z)<19.55&&Math.abs(b.x)<10.62
  ball.position.set(b.x,b.y,b.z)
  const dist=cam.position.distanceTo(ball.position)
  // A distant ball needs a visible silhouette on a short landscape screen.
  const minSize=isTouch?clamp(5.65*Math.tan(cam.fov*Math.PI/360)/h,.00329,.0067):.00329
  const radius=g.phase==='ready'?.052:film?clamp(.0038*dist,.047,.139):clamp(minSize*dist,.058,isTouch?.202:.127)
  ball.scale.setScalar(radius);ball.rotation.x+=b.wx*dt*.17;ball.rotation.y+=b.wy*dt*.2
  bShadow.position.set(b.x,.013,b.z);bShadow.visible=ball.visible;bShadow.material.opacity=clamp(1-b.y*.122,.44,1)
  let i=0
  for(const m of trail){
    const t=(++i)*.0037
    m.visible=ball.visible&&g.phase==='play'&&g.age>t&&b.y-t*b.vy>.04
    if(m.visible){
      m.position.set(b.x-b.vx*t,b.y-b.vy*t-4.9*t*t,b.z-b.vz*t)
      m.scale.setScalar(radius*(.95-.065*i))
    }
  }
  const obstructed=!film&&g.phase==='play'&&b.y>.09&&b.y<2.09&&
    Math.abs(g.me.x-b.x)<1.24&&g.me.z-b.z>.08&&g.me.z-b.z<3.18
  for(const r of trace){
    r.visible=obstructed
    if(obstructed){r.position.copy(ball.position);r.quaternion.copy(cam.quaternion);r.scale.setScalar(radius)}
  }
  stamp.visible=false
  if(film){
    aim.visible=landing.visible=feet.visible=impact.visible=readyPing.visible=false
    const c=replay.clip,mark=c.mark
    const dt=mark?g.time-mark.t:-1
    if(dt>=0&&dt<.67){
      stamp.visible=true
      stamp.position.set(mark.x,.022,mark.z)
      stamp.scale.setScalar(.5+.72*smooth(0,.21,dt))
      stamp.material.opacity=.96*(1-smooth(.32,.67,dt))
      stamp.material.color.set(c.s===c.winner?0xf6ffb3:0xff9c6e)
    }
    return
  }
  aim.visible=(g.phase==='play'||g.serving)&&!(g.serving&&g.server===-1)
  if(g.phase==='play'&&g.last===1&&g.first&&g.age<.77&&g.me.action==='slice'){
    aim.position.set(g.first.x,.026,g.first.z)
  }else if(g.slicePreview){
    aim.position.set(g.aimX*.954,.026,clamp(g.aimZ*.298,-3.46,-2.10))
  }else if(g.buffer?.type==='slice'){
    aim.position.set(g.buffer.x*.954,.026,clamp(g.buffer.z*.298,-3.46,-2.10))
  }else aim.position.set(g.buffer?.x??g.aimX,.026,g.buffer?.z??g.aimZ)
  aim.scale.setScalar((isTouch?(w<h?1.26:1.11):1)+.05*Math.sin(g.time*3.4));aim.scale.z*=1.48
  landing.visible=g.phase==='play'&&g.last===-1&&g.first&&g.bounces===0
  if(landing.visible)landing.position.set(g.first.x,.019,g.first.z)
  const since=g.time-impactTime
  impact.visible=since>=0&&since<.30
  if(impact.visible){impact.scale.setScalar(.41+since*3.5);impact.material.opacity=.81*(1-since/.30)}
  const near=g.canReturn&&Math.abs(b.x-g.me.x)<1.95&&b.z>g.me.z-4.2&&b.z<g.me.z+.68
  feet.visible=near||!!g.buffer||!!g.reachable
  readyPing.visible=!!g.reachable&&!g.buffer
  if(feet.visible){
    feet.position.set(g.me.x,.019,g.me.z)
    readyPing.position.set(g.me.x,.022,g.me.z)
    const t=clamp((g.me.pose?.eta||0)/g.releaseCue,0,1)
    readyPing.scale.setScalar(1.04+.28*t)
    readyPing.material.opacity=.95-.43*t
    feet.material.opacity=(g.reachable||g.buffer) ? .96 : .53;feet.material.color.set(g.reachable||g.buffer?0xe0ff5c:0xffffff)
  }
}
// A single instanced draw for the flecks thrown off the grass at a bounce.
const flecks=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
  side:T.DoubleSide,transparent:true,opacity:.75,depthWrite:false}),22)
const flake=new T.Object3D(),dust=new T.Vector3()
let struck=-1,dirX=0,dirZ=0,force=0
flecks.frustumCulled=false;flecks.visible=false
for(let i=0;i<22;i++)flecks.setColorAt(i,new T.Color([0xe4da97,0x8db248,0xbdad67,0xc5d87f][i%4]))
scene.add(flecks)
function spray(t){
 const age=t-struck
 flecks.visible=age>=0&&age<.31&&!replay.active&&!reduced
 if(!flecks.visible)return
 for(let i=0;i<22;i++){
   const angle=2.39996*i,k=.75+((i*29)%17)*.058
   const x=(Math.cos(angle)*.84*k+dirX*.056)*age
   const z=(Math.sin(angle)*.84*k+dirZ*.056)*age
   const y=.01+age*(force*(.53+k*.6)-5.2*age)
   flake.position.set(dust.x+x,y,dust.z+z)
   const r=y>0?.021*(1-age/.31)*k:0
   flake.scale.set(r*.57,r*1.84,r)
   flake.rotation.set(i+age*8,angle+age*27,-angle+age*14)
   flake.updateMatrix()
   flecks.setMatrixAt(i,flake.matrix)
 }
 flecks.instanceMatrix.needsUpdate=true
}
function effects(g,dt){
 const since=g.time-g.pointAt
 cheer=g.phase==='point'?pointHeat*smooth(0,.22,since)*(1-smooth(.58,2.07,since)):0
 court.animate?.(g.time,dt,g.ball,cheer,g.phase,g.winner)
 stands?.animate?.(g.time,dt,g.ball,cheer,g.phase,g.winner)
 spray(g.time)
 const a=g.time-peakAt
 peak.visible=!reduced&&a>=0&&a<.116&&flash>.15
 if(peak.visible){
   peak.quaternion.copy(cam.quaternion)
   peak.scale.setScalar(.33+a*11*flash)
   peak.material.opacity=.75*(1-a/.116)*flash
 }
}

let game
function points(){
  for(let i=0;i<2;i++){
    $('p'+i).textContent=game.display(i);$('g'+i).textContent=game.games[i]
    $('serve'+i).hidden=game.server!==(i?-1:1)
  }
  $('speed').textContent=game.speed
  $('rally').textContent=game.rally
  court.score(game)
}
function banner(msg,t=1,bad=false){
  $('banner').innerHTML=msg;$('banner').hidden=false;$('banner').classList.toggle('bad',bad)
  bannerEnd=game.time+t
}
let grade=''
function event(name,data){
  if(!game)return
  if(name==='hit'){
    showContact=true
    $('speed').textContent=game.speed;$('rally').textContent=game.rally
    court.speed(game.speed)
    const p=game.last===1?game.me:game.ai
    flash=clamp(.21+(game.speed-72)/125,0,1)*p.quality
    if(game.last===1&&!reduced)shake=.012+flash*.071
    if(game.last===1&&data!=='serve'&&game.lastImpact)showFeedback(game.lastImpact.label,game.lastImpact.quality)
    peakAt=game.time;peak.position.set(game.ball.x,game.ball.y,game.ball.z)
    if(data==='serve'&&game.last===1)banner('<i>'+grade+'</i><span>'+game.speed+' km/h</span>',.94)
  }
  if(name==='ready'){
    overlay.classList.toggle('warming',!!game.drill)
    profile.updateGoal()
    quietAt=game.time
    if(!game.drill&&!game.best&&game.total[0]+game.total[1]===0)profile.reset()
    showContact=false
    camX=game.me.x*.52-.59*game.diagonal*(game.server===1?1:0);camZ=baseZ;camY=baseY
    points();court.speed(0);grade='';bannerEnd=-1;impactTime=-1;feedbackAt=-2
    pendingFilm=false;playedThisPoint=false
    const [a,b]=game.points,adv=a>b?0:1
    const atStake=Math.max(a,b)>=3
    const label=a===b?'平分':game.games[adv]===game.gamesToWin-1?'赛点':game.server===(adv?-1:1)?'局点':'破发点'
    $('situation').textContent=label+(a===b?'':adv===0?' · 玩家':' · AI')
    $('situation').hidden=!atStake
  }
  if(name==='grade')grade=data
  if(name==='miss')banner('<strong>'+data+'</strong>',.62,true)
  if(name==='bounce'){
    if(game.bounces===0)replay.bounce(game.time,data)
    struck=game.time;dust.set(data.x,.02,data.z);dirX=game.ball.vx;dirZ=game.ball.vz
    force=clamp(-game.ball.vy*.17,.52,1.10)
    impactTime=game.time;impact.position.set(data.x,.022,data.z)
  }
  if(name==='point'){
    pointHeat=game.winner?clamp(.47+.07*game.rally+(game.note.includes('本局')?.33:0),.42,1):.111
    points()
    banner(pointNotice(game,isTouch,grade,profile.score()),game.timer-.055,game.winner!==1)
  }
  if(name==='finished')panel('result')
}
game=new Match(sound,event,players)
const profile=session(game)
profile.updateGoal()
let isTouch
const mobile=controls(game,sound,()=>isTouch&&!modal&&!replay.active)
bindInput(useTouch=>{
  if(isTouch===useTouch)return
  mobile.clear()
  game.keys.clear()
  game.slicePreview=false
  isTouch=useTouch
  document.documentElement.classList.toggle('touch',isTouch)
  $('touchCSS').media=isTouch?'all':'not all'
  const host=isTouch?$('guideLine'):$('prompt')
  host.insertBefore($('timing'),isTouch?$('boost'):null)
  view.setAttribute('aria-label',isTouch?'草地网球，轻点抛球':'草地网球，按空格开球')
  game.touchMove=isTouch?mobile.movement:null
  if(isTouch)mobile.update()
  if(lastFrame)hud()
})
$('audioChoice').onclick=audioToggle
if(profile.muted)audioToggle()
function setQuick(enabled){
  if(!game.preMatch)return
  game.setQuick(enabled)
  $('quick').setAttribute('aria-pressed',String(enabled))
  $('format').textContent=enabled?'单局快打':'CENTRE COURT'
}
setQuick(new URLSearchParams(location.search).get('quick')==='1')
$('quick').onclick=()=>setQuick(game.gamesToWin!==1)
$('practice').onclick=()=>{
  if(modal||replay.active||game.phase!=='ready')return
  sound.unlock()
  replay.clear()
  game.startDrill()
}
$('exitDrill').onclick=()=>{
  if(!game.drill)return
  if(game.phase==='ready'&&game.drillDone)game.startDrill()
  else newMatch()
}
for(const el of [$('prompt'),$('next')])el.onclick=()=>{
  if(!modal&&!replay.active){sound.unlock();game.space()}
}
points()
function hud(){
  const g=game,ready=g.phase==='ready',toss=g.phase==='toss'
  hints(g,isTouch,w,h,replay.active)
  if(g.time>=bannerEnd)$('banner').hidden=true
  $('prompt').hidden=isTouch||(!ready&&!(toss&&g.server===1))
  $('timing').hidden=!toss||g.server!==1
  if(!isTouch&&(ready||toss)){
    const status=g.phase+g.server+g.faults
    if(stage!==status){
      stage=status
      $('how').textContent=g.drillDone?'开始比赛':toss?'击球':g.server===-1?'准备接发':g.faults?'二发抛球':'抛球'
      $('detail').textContent=g.drillDone?'热身完成':g.server===1?'最高点再按一次击球':'对手发球，落地后回击'
      $('detail').hidden=toss
    }
  }else stage=''
  if(toss&&g.server===1)$('cursor').style.left=clamp((g.serveAt?g.servePressed:g.tossTime)/.84*100,0,100)+'%'
  const tip=$('power'),windowOpen=!!g.reachable
  const hint=g.phase==='play'&&g.time>=g.lockUntil&&g.last===-1&&!g.buffer&&!g.charging&&g.me.pose&&g.me.pose.tracking<=1.66&&g.me.pose.eta>=.062&&g.me.pose.eta<.49&&g.total[0]+g.total[1]<3
  tip.hidden=isTouch||(g.drill&&!g.charging)||(!g.charging&&!g.buffer&&!hint)
  if(!tip.hidden){
    const p=g.me,visual=footScreen.set(p.x,.01,p.z+.32).project(cam)
    const px=clamp((visual.x+1)*w*.5,81,w-81)
    const py=clamp((1-visual.y)*h*.5+15,h*.48,h-57)
    const edge=(px<215||px>w-224)&&py>h-139
    tip.style.left=Math.round(px+(edge?(px<w/2?115:-115):0))+'px'
    tip.style.top=Math.round(edge?py-42:py)+'px'
    const a=g.buffer?.power??p.charge,width=Math.round(a*100)+'%'
    $('fill').style.width=width
    $('fill').style.background=a>.83?'#ff986d':a>.68?'#ffe078':'var(--lime)'
    const shot=g.buffer?.type==='slice'?'切削':'挥拍'
    tip.classList.toggle('played',!!(hint||g.buffer))
    tip.classList.toggle('go',windowOpen)
    $('action').textContent=g.buffer?shot:hint?windowOpen?'点击击球':'按住蓄力':windowOpen?'松开击球':g.me.pose?.eta<.038?'偏晚':a>.83?'出界风险':g.last===1?'等待回球':'引拍蓄力'
    $('percent').textContent=width
    $('bar').hidden=$('percent').hidden=!!(hint||g.buffer)
  }
  $('watch').hidden=!replay.clip||(!ready&&g.phase!=='point')
  $('readout').hidden=g.phase!=='play'||g.time-feedbackAt>.86
}
function showFeedback(label,quality){
 const bar=$('readout')
 bar.firstElementChild.textContent=quality>.90?'Clean':quality>.64?'Good':'Off'
 bar.lastElementChild.textContent=label
 bar.classList.toggle('warn',quality<.64)
 feedbackAt=game.time
}
function startFilm(byGame=false){
  if(modal||!replay.start(game))return
  mobile.clear();pendingFilm=false;auto=byGame;playedThisPoint=true
  game.keys.clear();game.held=false
  const c=replay.clip
  overlay.classList.add('replaying')
  $('filmTitle').textContent=c.rally+' 拍 · '+(c.winner===1?'玩家得分':'AI 得分')
  const type={drive:'抽击',slice:'切削',serve:'发球',volley:'截击'}[c.kind]
  $('filmLead').textContent=type+'　'+c.speed+' km/h'
  $('filmProgress').lastElementChild.style.left=100*(c.t-c.start)/(c.until-c.start)+'%'
  peak.visible=flecks.visible=false
  acc=0
}
function endFilm(){
  if(!replay.active)return
  replay.stop();overlay.classList.remove('replaying')
  if(auto&&game.phase==='point')game.timer=Math.min(game.timer,.24)
  auto=false;lastFrame=performance.now();acc=0
  cam.fov=fov;cam.updateProjectionMatrix()
  document.activeElement?.blur()
  if(game.phase==='finished')panel('result')
}
function renderFilm(dt){
  const state=replay.play(dt)
  if(!state){endFilm();return false}
  const {time,age,ball:b,percent,speed}=state
  Object.assign(replayPose,{time,age,ball:b})
  $('filmSpeed').textContent=speed.toFixed(2)+'×'
  $('filmProgress').firstElementChild.style.width=(percent*100)+'%'
  drawActors(replayPose,state.dt,true)
  court.animate?.(time,state.dt,b,0,'play',0)
  stands?.animate?.(time,state.dt,b,0,'play',0)
  renderer.render(scene,cam)
  return true
}
$('watch').onclick=()=>startFilm()
$('exitFilm').onclick=endFilm

function displayHelp(open){
  $('heading').textContent=open?'操作说明':'比赛暂停'
  $('swap').textContent=open?'比赛设置':'操作说明'
  $('choices').hidden=open
  $('howTo').hidden=!open
  $('social').hidden=open
  document.querySelector('.scrollable').scrollTop=0
}
$('swap').onclick=()=>displayHelp($('howTo').hidden)

function panel(which){
  mobile.clear()
  if(replay.active)endFilm()
  const show=!!which,done=which==='result'
  game.keys.clear();game.held=false;game.me.charge=0
  modal=show;sound.pause(show)
  overlay.inert=show
  $('modal').hidden=!show
  if(!show){
    resuming=game.phase==='play'?.96:0
    lastFrame=performance.now();acc=0
    document.activeElement?.blur()
    return
  }
  // Pausing an unstruck toss must not cost a fault.
  if(game.phase==='toss'&&!game.serveAt)game.ready()
  resuming=0
  $('resumeHint').hidden=true
  profile.details()
  displayHelp(which==='help')
  $('swap').hidden=done
  if(done)$('heading').textContent=(game.gamesToWin===1?'单局快打 · ':'')+(game.games[0]>game.games[1]?'赢得比赛':'对手获胜')
  $('guide').hidden=done
  $('result').hidden=!done
  $('resume').textContent=done?'再来一场':game.drill?'继续热身':which==='help'?'返回球场':'继续比赛'
  $('close').hidden=done
  $('restart').hidden=done
  $('restart').textContent=game.drill?'退出热身':'重新开赛'
  $('bestPoint').hidden=!done||!replay.clip
  $('levelNote').hidden=game.level===game.nextLevel
  document.querySelector('.scrollable').scrollTop=0
  if(done){
    $('summary').querySelector('strong').textContent=game.games.join(' – ')
    const totals=[['总得分',...game.total]]
    for(const [key,label] of [['ace','ACE 球'],['faults','双误'],['net','截击次数'],['speed','最高球速 · km/h']])
      totals.push([label,game.stats[0][key],game.stats[1][key]])
    $('numbers').innerHTML=totals.map(([label,you,other])=>'<div><b>'+you+'</b><span>'+label+'</span><b>'+other+'</b></div>').join('')
    $('longest').textContent='最长回合　'+game.best+' 拍'
  }
  if(!isTouch)$('resume').focus({preventScroll:true})
}
function newMatch(){replay.clear();shownBest=0;game.reset()}
function resume(){
  if(game.phase==='finished')newMatch()
  if(game.drill&&!game.drillDone&&game.phase==='ready')game.space()
  panel('')
}
function toggle(){if(game.phase==='finished')return;if(modal)resume();else panel('pause')}
function audioToggle(){
  muted=!muted
  profile.setMuted(muted)
  sound.setEnabled(!muted)
  $('soundIcon').setAttribute('href',muted?'#soundOff':'#soundOn')
  $('sound').title=muted?'打开声音 (M)':'关闭声音 (M)'
  $('audioChoice').textContent=muted?'声音 · 关':'声音 · 开'
  $('sound').blur()
}
$('bestPoint').onclick=()=>{
  if(!replay.clip)return
  panel('')
  startFilm()
}
$('resume').onclick=resume
$('close').onclick=resume
$('pause').onclick=toggle
$('help').onclick=()=>panel('help')
$('sound').onclick=audioToggle
$('restart').onclick=()=>{
  if(game.drill){newMatch();panel('');return}
  if($('restart').textContent!=='确认重开'){$('restart').textContent='确认重开';return}
  newMatch();panel('')
}
window.addEventListener('keydown',e=>{
  if($('invite').open){
    if(e.code==='Escape'){e.preventDefault();$('closeInvite').click()}
    return
  }
  if(lost||e.altKey||e.metaKey||e.ctrlKey)return
  const k=e.code
  if(['Space','KeyW','KeyS','KeyA','KeyD','Escape','KeyM','KeyH','KeyR'].includes(k))e.preventDefault()
  if(e.repeat)return
  if(replay.active){
    if(['Space','Escape','KeyR'].includes(k))endFilm()
    return
  }
  if(k==='KeyR'&&game.phase==='finished'){$('bestPoint').click();return}
  if(k==='KeyR'&&!modal){if(game.phase==='point'&&!replay.clip&&game.rally&&game.winner)pendingFilm=true;else startFilm();return}
  if(k==='Escape'){toggle();return}
  if(k==='KeyM'){audioToggle();return}
  if(k==='KeyH'&&game.phase!=='finished'){if(modal)resume();else panel('help');return}
  if(modal){
    if(k==='Space'){
      const active=document.activeElement
      if(active?.closest('#options,#modeChoice,#levels,#swap,#social')||active===$('bestPoint')||active===$('restart'))active.click()
      else resume()
    }
    return
  }
  if(k==='Space'||['KeyW','KeyA','KeyS','KeyD'].includes(k)){
    sound.unlock()
    game.keys.add(k)
    if(k==='Space')game.space()
  }
})
window.addEventListener('keyup',e=>game.keys.delete(e.code))
function interrupt(){
  game.keys.clear()
  if(!modal&&(game.phase==='play'||game.phase==='toss'))panel('pause')
}
window.addEventListener('blur',interrupt)
window.addEventListener('orientationchange',interrupt)
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)interrupt()
  sound.pause(document.hidden||modal||lost)
  lastFrame=performance.now()
})
let restoreTimeout
view.addEventListener('webglcontextlost',e=>{
  e.preventDefault()
  lost=true
  if($('invite').open)$('closeInvite').click()
  interrupt()
  sound.pause(true)
  $('loading').textContent='画面中断，正在恢复球场，比分已保留…'
  $('wait').hidden=false
  $('retry').hidden=true
  clearTimeout(restoreTimeout)
  restoreTimeout=setTimeout(()=>{
    if(!lost)return
    $('loading').textContent='仍在恢复。重新加载会清空本场比分。'
    $('retry').textContent='重新加载并重新开赛'
    $('retry').hidden=false
  },6500)
})
view.addEventListener('webglcontextrestored',()=>{
  clearTimeout(restoreTimeout)
  lost=false;redraw=true;lastFrame=performance.now();acc=0
  $('wait').hidden=$('retry').hidden=true
  if(!document.hidden&&!modal)sound.pause(false)
})
view.addEventListener('pointermove',e=>{
  if(isTouch||modal||replay.active)return
  v.set(e.clientX/w*2-1,1-e.clientY/h*2,.5).unproject(cam).sub(cam.position).normalize()
  const d=v.y<-.001?-cam.position.y/v.y:80
  let x=cam.position.x+d*v.x,z=cam.position.z+d*v.z
  if(z>0){const k=clamp(z/6,0,1);x=mix(x,cam.position.x+(cam.position.z+9)*v.x/-v.z,k);z=mix(-3.25,-9.55,k)}
  game.aim(x,z)
  quietAt=game.time
})
view.addEventListener('contextmenu',e=>e.preventDefault())
view.addEventListener('pointerdown',e=>{
  if(isTouch||modal||replay.active)return
  sound.unlock()
  if(e.button===0){
    game.down()
    if(view.hasPointerCapture?.(e.pointerId)===false&&e.isTrusted)view.setPointerCapture(e.pointerId)
  }
  if(e.button===2)game.release('slice')
})
// Pointer events only emit 'pointerdown' for the first button. Accept a
// right click during a held drive too, then discard the pending left up.
view.addEventListener('mousedown',e=>{
  if(!isTouch&&e.button===2&&game.held&&!modal&&!replay.active)game.release('slice')
})
function releaseDrive(e){
  // On some mobile browsers the user gesture is only active on lift.
  if(isTouch&&!modal&&e.pointerType==='touch')sound.unlock()
  if(!isTouch&&!modal&&!replay.active&&e.button===0&&game.held)game.release('drive')
}
window.addEventListener('pointerup',releaseDrive)
window.addEventListener('mouseup',releaseDrive)
view.addEventListener('pointercancel',()=>{if(!isTouch){game.held=false;game.me.charge=0}})
const frame=now=>{
  const dt=lastFrame?clamp((now-lastFrame)/1000,0,.065):0
  if(lost||document.hidden){lastFrame=now;requestAnimationFrame(frame);return}
  if(redraw&&modal){camera(game,0);renderer.render(scene,cam);redraw=false}
  if(!modal){
    if(replay.active&&renderFilm(dt)){
      lastFrame=now;requestAnimationFrame(frame);return
    }
    const g=game
    // Drop idle redraws only after several seconds with no input.
    const idle=g.phase==='ready'&&!g.keys.size&&g.time-quietAt>5&&
      Math.hypot(g.me.vx,g.me.vz)<.02
    if(idle&&!redraw&&dt<.031){requestAnimationFrame(frame);return}
    if(!idle)performanceBudget(dt)
    redraw=false
    $('resumeHint').hidden=resuming<=0
    if(resuming>0){
      resuming=Math.max(0,resuming-dt)
      $('resumeHint').firstElementChild.style.transform='scaleX('+resuming/.96+')'
    }
    // A single match clock drives flight, animation and the release window,
    // including the final metres of the incoming shot. Never skip impact.
    const slow=g.drill&&g.phase==='play'&&g.last===-1&&g.lead<.55
    if(resuming<=0)acc+=dt*(slow?.64:1)
    while(acc>=STEP&&!showContact){
      g.tick(STEP);acc-=STEP
      if(!g.drill)replay.record(g)
    }
    if(showContact)acc%=STEP
    if(isTouch)mobile.update()
    camera(g,dt);drawActors(g,dt);effects(g,dt);hud()
    showContact=false
    renderer.render(scene,cam)
    if(pendingFilm&&replay.clip)startFilm()
    if(g.phase==='point'&&g.time-g.pointAt>.92&&!playedThisPoint&&replay.clip&&
      g.winner===1&&g.last===1&&g.rally>=Math.max(7,shownBest+2)&&$('autoReplay').checked&&!reduced){
      shownBest=g.rally;startFilm(true)
    }
  }
  lastFrame=now
  requestAnimationFrame(frame)
}
if(location.hash==='#test')window.__court={game,cam,renderer,scene,players,replay,ball,aim,landing,feet,startFilm,endFilm}

frame(performance.now())
$('wait').hidden=true
}
$('retry').onclick=()=>location.reload()
try{init()}catch(err){
  console.error(err)
  $('loading').textContent='球场加载失败。请用系统浏览器打开，并确认已启用 WebGL 2。'
  $('retry').hidden=false
}
