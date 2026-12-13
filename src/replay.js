import {Quaternion,Vector3} from 'three'
import {clamp,mix} from './flight.js'
function ease(a,b,t){const v=clamp((t-a)/(b-a),0,1);return v*v*(3-2*v)}
// Retain a few seconds of the actual skeletal transforms, not a video or a
// re-simulation. The match does not advance, consume random numbers or score.
export function makeReplay(players,cam){
  const nodes=players.flatMap(({root})=>[root,...root.children])
  const N=550, stride=10, size=10+nodes.length*stride
  const pool=Array.from({length:N},()=>new Float32Array(size))
  const backup=new Float32Array(size),nextQ=new Quaternion(),focus=new Vector3()
  const frameBall={x:0,y:0,z:0,vx:0,vy:0,vz:0,wx:0,wy:0}
  let n=0,hit=null,clip=null,cursor=0,index=0,active=false
  function copy(out,b,t,age){
    out[0]=t;out[1]=b.x;out[2]=b.y;out[3]=b.z
    out[4]=b.vx;out[5]=b.vy;out[6]=b.vz;out[7]=b.wx;out[8]=b.wy;out[9]=age
    let k=10
    for(const node of nodes){
      node.position.toArray(out,k);node.quaternion.toArray(out,k+3)
      node.scale.toArray(out,k+7);k+=stride
    }
  }
  function apply(u,v,f){
    let k=10
    for(const o of nodes){
      o.position.set(mix(u[k],v[k],f),mix(u[k+1],v[k+1],f),mix(u[k+2],v[k+2],f))
      o.quaternion.fromArray(u,k+3).slerp(nextQ.fromArray(v,k+3),f)
      o.scale.set(mix(u[k+7],v[k+7],f),mix(u[k+8],v[k+8],f),mix(u[k+9],v[k+9],f))
      k+=stride
    }
    let i=1
    for(const key in frameBall)frameBall[key]=mix(u[i],v[i++],f)
    return mix(u[9],v[9],f)
  }
  function record(g){
    if(g.phase==='toss'&&g.tossTime<.011){n=0;hit=null;clip=null}
    if(!['toss','play','point'].includes(g.phase)||clip)return
    if(g.phase==='point'&&!g.rally)return
    if(g.age===0&&g.phase==='play'&&g.rally>0){
      const s=g.last,p=s===1?g.me:g.ai
      hit={t:g.time,x:p.x,z:p.z,s,side:p.side,serve:p.action==='serve',speed:g.speed,
        kind:p.action,h:g.ball.y,rally:g.rally,offset:g.ball.x-p.x}
    }
    copy(pool[n%N],g.ball,g.time,g.age);n++
    if(g.phase==='point'&&hit&&g.winner!==0&&g.time-g.pointAt>.24){
      const first=Math.max(0,n-N),start=hit.t-(hit.serve?.635:.445)
      let j=first
      while(j<n-1&&pool[j%N][0]<start)j++
      if(n-j>15)clip={...hit,first:j,end:n-1,start:pool[j%N][0],until:pool[(n-1)%N][0],winner:g.winner}
    }
  }
  function bounce(t,{x,z}){
    if(hit&&!hit.mark)hit.mark={t,x,z}
  }
  function start(g){
    if(active||!clip||!['ready','point','finished'].includes(g.phase))return false
    copy(backup,g.ball,g.time,g.age)
    active=true;cursor=clip.start;index=clip.first
    return true
  }
  function stop(){
    if(active)apply(backup,backup,0)
    active=false
  }
  function play(dt){
    const c=clip,relative=cursor-c.t
    if(cursor>c.until+.02)return null
    while(index<c.end-1&&pool[(index+1)%N][0]<cursor)index++
    const a=pool[index%N],b=pool[(index+1)%N]
    const k=clamp((cursor-a[0])/Math.max(.001,b[0]-a[0]),0,1)
    const age=apply(a,b,k),u=frameBall
    // Track the hitting shoulder, then rise behind the flight path. Avoid
    // looking through the near player on a down-the-line winner.
    const s=c.s,arm=c.side*s,pan=ease(-.003,.72,relative),follow=ease(.05,.94,relative)
    const aspect=cam.aspect, near=clamp((1.51-aspect)*.96,0,.76)
    const side=arm*(2.06+.28*Math.sin(cursor-c.start))
    const extra=c.serve?.68:Math.max(0,c.h-1.52)*.61
    const z=mix(c.z+s*(4.85+extra),c.z+s*(7.12+2*near),pan)
    const x=mix(c.x+side,c.x*.35+arm*2.41,pan)
    cam.position.set(x,mix(2.39+.23*extra,5.66+near,pan),s*clamp(s*z,1,19.12))
    const aimH=c.serve?1.44:1.03+Math.max(0,c.h-1.4)*.34
    focus.set(mix(c.x+c.offset*.31,u.x*.69,pan),mix(aimH,1+.2*clamp(u.y,0,3),pan),
      mix(c.z-.31*s,clamp(u.z,-13,13),.17*pan+.81*follow))
    cam.fov=mix(32.1+near*11,40.5+near*8,pan)
    cam.updateProjectionMatrix();cam.lookAt(focus);cam.updateMatrixWorld()
    const speed=.35+.55*ease(.08,.49,relative)
    const percent=clamp((cursor-c.start)/(c.until-c.start),0,1)
    const tick=dt*speed
    cursor+=tick
    return {ball:u,age,percent,time:cursor,dt:tick,speed}
  }
  return {record,bounce,start,stop,play,get active(){return active},get clip(){return clip},
    clear(){stop();clip=null;n=0;hit=null}}
}
