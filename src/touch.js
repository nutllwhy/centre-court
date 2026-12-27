import {clamp} from './flight.js'
const by=id=>document.getElementById(id)
function goal(g){
  let best=Infinity, selected=null
  const p=g.me
  for(const q of g.path){
    if(q.z<.5||q.z>15||q.y<.29||q.y>2.1||q.t<g.age+.07)continue
    if(!q.bounced&&(g.serveInFlight||p.z>8.4))continue
    const z=q.z+.75, x=q.x-(q.x<p.x?-.68:.68)
    const time=q.t-g.age
    const effort=Math.hypot(x-p.x,z-p.z)
    const cost=1.3*Math.abs(z-clamp(p.z,2.4,12.4))+.34*Math.abs(q.y-.93)+.12*effort+
      3.5*Math.max(0,effort+.88-6.9*time)+Math.max(0,.45-time)
    if(cost<best){best=cost;selected={x,z}}
  }
  return selected||{x:p.x,z:p.z}
}
export function controls(game,sound,enabled){
 const pad=by('stick'),hit=by('drive'),cut=by('chop'),msg=by('msg'),name=by('hName')
 let move,stroke,lastPath,spot,manualUntil=0,aimFirst=false
 function clear(){
   stroke=move=null
   game.slicePreview=false
   game.held=false;game.me.charge=0
   pad.style.setProperty('--x','0px');pad.style.setProperty('--y','0px')
   lastPath=null;manualUntil=0;aimFirst=false
 }
 by('assist').onchange=()=>{lastPath=null;manualUntil=0}
 const set=(el,str)=>{if(el.textContent!==str)el.textContent=str}
 const begin=(el,e)=>{
   if(!enabled()||e.button!==0)return false
   e.preventDefault()
   try { el.setPointerCapture?.(e.pointerId) } catch {}
   sound.unlock()
   return true
 }
 function steer(e){
   if(move?.id!==e.pointerId)return
   let x=e.clientX-move.x,y=e.clientY-move.y
   const d=Math.max(1,Math.hypot(x,y)),r=clamp((d-4)/27,0,1)
   move.dx=r*x/d;move.dz=r*y/d
   pad.style.setProperty('--x',move.dx*22+'px')
   pad.style.setProperty('--y',move.dz*22+'px')
   lastPath=null
 }
 pad.onpointerdown=e=>{
   if(move||game.phase==='point'||!begin(pad,e))return
   const box=pad.getBoundingClientRect()
   move={id:e.pointerId,x:box.left+box.width/2,y:box.top+box.height/2}
   steer(e)
 }
 pad.onpointermove=steer
 pad.onlostpointercapture=pad.onpointercancel=pad.onpointerup=e=>{
   if(move?.id!==e.pointerId)return
   move=null
   pad.style.setProperty('--x','0px');pad.style.setProperty('--y','0px')
   manualUntil=game.time+.24
 }
 function aim(e){
   if(stroke?.id!==e.pointerId)return
   const trim=v=>Math.sign(v)*Math.max(0,Math.abs(v)-5)
   const x=trim(e.clientX-stroke.x),y=trim(e.clientY-stroke.y)
   if(stroke.kind==='toss'){
      game.aim(-game.diagonal*2+x*.045,-5.45+y*.046)
      return
   }
   game.aim(clamp(x*.061,-3.65,3.65),stroke.kind==='slice'?-9.2:clamp(-8.65+y*.071,-11.13,-4.2))
 }
 for(const el of [hit,cut]){
   el.onpointerdown=e=>{
     if(stroke||!begin(el,e))return
     if(game.phase==='point'){
       if(el===hit)game.space()
       return
     }
     if(game.serving){
       if(el===cut||game.serveAt)return
       if(game.phase==='ready'&&game.server===1)stroke={kind:'toss',id:e.pointerId,x:e.clientX,y:e.clientY}
       game.space(); return
     }
     if(game.phase!=='play'||game.buffer||game.last!==-1||game.time<game.lockUntil)return
     // The green prompt means “tap now”. A finger can rest on the glass
     // for 100–200 ms after that tap, well past the contact window.
     if(game.reachable){
       game.aim(0,el===cut?-9.2:-8.65)
       if(el===hit)game.down()
       game.release(el===cut?'slice':'drive')
       return
     }
     stroke={kind:el===cut?'slice':'drive',id:e.pointerId,x:e.clientX,y:e.clientY}
     aim(e)
     if(el===hit)game.down()
   }
   el.onpointermove=aim
   el.onpointerup=e=>{
     if(stroke?.id!==e.pointerId)return
     aim(e)
     const type=stroke.kind
     stroke=null
     if(type!=='toss')game.release(type)
     else if(game.phase==='toss'&&game.tossTime>=.375)game.space()
   }
   el.onlostpointercapture=el.onpointercancel=e=>{
     if(stroke?.id===e.pointerId){stroke=null;game.held=false;game.me.charge=0}
   }
   el.oncontextmenu=e=>e.preventDefault()
 }
 function movement(){
   if(move)return [move.dx,move.dz]
   if(!by('assist').checked||game.phase!=='play'||game.time<manualUntil)return null
   const p=game.me
   if(lastPath!==game.path){
     lastPath=game.path
     spot=game.last===1?{x:clamp(game.first?.x*.22||0,-.9,.9),z:p.z<7?3.5:12.2}:goal(game)
   }
   if(!spot||game.buffer||game.age<(game.last===1?.22:.095))return null
   return [(spot.x-p.x)*.88-p.vx*.088,(spot.z-p.z)*.88-p.vz*.088]
 }
 function update(){
    const g=game,ready=g.phase==='ready',toss=g.phase==='toss',serve=g.server===1
    if(g.phase==='point'||g.phase==='finished'){if(move||stroke||lastPath)clear()}
    if(stroke?.kind==='toss'&&!toss)stroke=null
    if(g.last===1)aimFirst=false
    if(!aimFirst&&g.last===-1&&g.phase==='play'&&!stroke){g.aim(0,-8.65);aimFirst=true}
    const active=g.phase==='play'&&g.last===-1&&!g.buffer&&g.time>=g.lockUntil
    const green=toss?serve&&!g.serveAt&&Math.abs(g.tossTime-.6)<=.085:active&&g.reachable
    const slicing=stroke?.kind==='slice'
    const auto=by('assist').checked
    const between=g.phase==='point'&&g.time-g.pointAt>.34&&!g.drill
    g.slicePreview=slicing
    let label='抽击',hint='',status=''
    if(ready&&g.drillDone){
      label='开始比赛';hint='热身完成，已接回 3 球'
    }else if(ready){
      label=serve?(g.faults?'二发':'抛球'):'接发'
      hint=serve?'轻点抛球，球到最高点再点一次':'轻点开始接发，等球落地后回击'
    }else if(toss){
      const holding=stroke?.kind==='toss'&&g.tossTime>.27
      label=serve?(holding?'松手发球':'发球'):'接发'
      hint=!serve?(g.drill?.hits===2?'也可以亮绿时轻点切削':'看脚下的圈，亮绿时轻点抽击'):g.serveAt?'发球中':
        green||g.tossTime>.685?(holding?'现在松手！':'现在点！'):holding?'亮绿时松手':'等指针进入绿色区'
    }else if(g.phase==='point'){
      label=g.drill?(g.drillDone?'完成':'下一球'):!g.winner?'二发':g.matchOver?'看战绩':'下一分'
      hint=g.drill?(g.drillDone?'热身完成':'准备下一球'):!g.winner?'还有一次发球机会':between?'轻点可跳过等待':''
    }else if(active){
      const soon=g.lead<.83
      hint=green?(stroke?'松手击球！':'轻点抽击！'):slicing?'左右滑选角度，亮绿时松手':
        g.held?'左右选方向，上下调深浅':g.drill||!soon?'等脚下亮绿，再轻点抽击':'按住可蓄力，亮绿松手'
      if(g.held&&g.me.charge>.83&&!green)hint='蓄力过猛，容易出界'
      if(!green&&g.lead<.025)hint='下次提前一点'
      if(g.held)status=Math.round(100*g.me.charge)+'%'
      if(g.held&&green)label='松手'
    }else hint=g.buffer?'挥拍中':g.drill?'看回球落点':g.last===-1?'收拍中':
      g.middleReturns===2?'下次提前按住，左右滑选角度':
      g.middleReturns===4?'对手上网时，试试打向边线':'等待对手回球'
    set(name,label);set(msg,hint);set(by('percent2'),status)
    set(by('mode'),move?'手动跑位':auto?'自动跑位':'手动跑位')
    set(by('chopText'),green&&slicing?'松手':'切削')
    hit.classList.toggle('muted',!g.serving&&!active&&!between||slicing||g.serving&&!ready&&!serve)
    cut.hidden=g.serving||g.phase==='point'
    cut.classList.toggle('on',slicing)
    by('touch').classList.toggle('green',!!green)
    by('boost').hidden=!g.held
    if(g.held)by('charge2').style.width=100*g.me.charge+'%'
    hit.classList.toggle('wide',cut.hidden)
    hit.classList.toggle('loading',!green&&!!g.held)
    hit.classList.toggle('primed',toss&&!green&&serve)
 }
 // Resizing the browser toolbar during a drag should not interrupt a shot.
 window.addEventListener('blur',clear)
 window.addEventListener('orientationchange',()=>{if(enabled())clear()})
 return {update,clear,movement}
}
