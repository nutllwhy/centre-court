// The match and the renderer share poses. For numerical tests the rig is
// identical but can run on transform nodes alone, without a canvas or a GPU.
import {Object3D,Vector3,Quaternion} from 'three'
import {makeMotion} from './motion.js'
const node=()=>new Object3D()
function bare(isPlayer){
  const sides=[-1,1].map(s=>({s,thigh:node(),shin:node(),shoe:node(),hand:node(),fore:node(),arm:node()}))
  const racket=node(),root=node()
  const update=makeMotion({isPlayer,sides,racket,shirt:node(),waist:node(),head:node()})
  return {root,racket,update,leftHand:sides[0].hand.position}
}
const unit=x=>Math.min(1,Math.max(0,x))
// Keep a pose on each side of a possible impact. Only the short reach
// window needs these snapshots, and no meshes or buffers are duplicated.
function track(m){
  return [m.root,...new Set([...m.root.children,m.racket].filter(Boolean))].map(o=>({
    o, pos:new Vector3(),rot:new Quaternion(),sz:new Vector3(),
    end:new Vector3(),endRot:new Quaternion(),endSz:new Vector3()
  }))
}
function interpolate(r,f){
  for(const a of r.rig){
    const o=a.o
    a.end.copy(o.position);a.endRot.copy(o.quaternion);a.endSz.copy(o.scale)
    o.position.lerpVectors(a.pos,a.end,f)
    o.quaternion.copy(a.rot).slerp(a.endRot,f)
    o.scale.lerpVectors(a.sz,a.endSz,f)
  }
  r.blended=true
}
// Interpolate the ball and grip in world space and rotate them into
// the string bed's actual local frame at this fraction of the step.
function relative(r,side,f){
  const base=r.rig[0],bat=r.handle
  const out=r.local.lerpVectors(r.origin,r.to,f)
  out.sub(r.tmp.lerpVectors(base.pos,base.o.position,f))
  out.x*=side;out.z*=side
  out.sub(r.tmp.lerpVectors(bat.pos,bat.o.position,f))
    .applyQuaternion(r.q.copy(bat.rot).slerp(bat.o.quaternion,f).invert())
  out.y-=.47
  return out
}
export class Contact {
  constructor(players){
    this.models=players||[bare(true),bare(false)]
    this.frames=this.models.map(m=>({
      bat:m.racket||m.root.getObjectByName('Racket'),q:new Quaternion(),
      rig:track(m),origin:new Vector3(),to:new Vector3(),cached:false,
      tmp:new Vector3(),local:new Vector3(),residual:0,blended:false,
      now:new Vector3(),prev:new Vector3(),valid:false,hit:null}))
    for(const r of this.frames)r.handle=r.rig.find(a=>a.o===r.bat)
  }
  update(g,dt){
    for(const r of this.frames)if(r.blended){
      for(const a of r.rig){
        a.o.position.copy(a.end);a.o.quaternion.copy(a.endRot);a.o.scale.copy(a.endSz)
      }
      r.blended=false
    }
    const reset=g.me!==this.actor
    this.actor=g.me
    for(let i=0;i<2;i++){
      const s=i?-1:1,p=i?g.ai:g.me,model=this.models[i],r=this.frames[i],b=g.ball
      r.cached=!reset&&g.phase==='play'&&g.last===-s&&s*(p.z-b.z)<1.9&&s*(p.z-b.z)>-.42
      r.residual=reset||g.last!==s?0:Math.max(0,r.residual-.122)
      if(r.cached||r.residual>0)for(const a of r.rig){
        a.pos.copy(a.o.position);a.rot.copy(a.o.quaternion);a.sz.copy(a.o.scale)
      }
      if(!reset)r.origin.copy(r.to)
      model.root.position.set(p.x,0,p.z)
      const prep=g.prepare(s)
      p.pose=prep
      const phase=g.serving&&s!==g.server?'play':g.phase
      const step=model.update({...p,phase,prep,reset,vx:p.vx*s,vz:p.vz*s,
        rootX:p.x*s,rootZ:p.z*s,tossTime:g.tossTime,serveAt:g.serveAt,servePressed:g.servePressed,
        holding:s===1&&g.held,ballHeight:b.y,gazeX:(b.x-p.x)*s,gazeD:Math.max(1.65,(p.z-b.z)*s),
        result:g.winner*s,afterPoint:g.time-g.pointAt},dt,g.time)
      if(step>0&&g.phase==='play')g.sound.step?.(p.x,step*(i?.38:1))
      if(g.phase==='ready'&&g.server===s){
        b.x=p.x+s*model.leftHand.x;b.y=model.leftHand.y;b.z=p.z+s*(model.leftHand.z-.055)
      }
      r.to.set(b.x,b.y,b.z)
      if(!reset)r.prev.copy(r.now)
      // Model +Y runs along the shaft. Z is normal to the strings.
      r.now.set((b.x-p.x)*s,b.y,(b.z-p.z)*s).sub(r.bat.position)
        .applyQuaternion(r.q.copy(r.bat.quaternion).invert())
      r.now.y-=.47
      if(reset||!r.valid)r.prev.copy(r.now)
      r.valid=true
      r.hit=null
      // Recover the remaining fraction over the first few follow-through
      // frames. The wrist does not have to cover two full steps at once.
      if(r.residual>0)interpolate(r,1-r.residual)
    }
  }
  // A frame hit is often between two 120 Hz simulation steps. Launch at
  // that point on the flight and show the complete rig interpolated to the
  // same instant. Restore the solver's state before the next integration.
  meet(side,b,impact){
    const r=this.frames[side===1?0:1],f=impact.f
    if(!r.cached||f>.99995)return
    interpolate(r,f)
    r.residual=1-f
    r.to.lerpVectors(r.origin,r.to,f)
    b.x=r.to.x;b.y=r.to.y;b.z=r.to.z
    const p=r.rig[0].o.position
    r.now.set((b.x-p.x)*side,b.y,(b.z-p.z)*side).sub(r.bat.position)
      .applyQuaternion(r.q.copy(r.bat.quaternion).invert())
    r.now.y-=.47
    impact.separation=r.now.length()
  }
  // Sweep in bat coordinates. The 139 x 178 mm radii are taken from the
  // racket mesh. A fast return can cross both faces within one tick.
  test(side){
    const r=this.frames[side===1?0:1],p=r.prev,n=r.now
    const h=.0335+.011
    if(Math.min(p.z,n.z)>h||Math.max(p.z,n.z)<-h)return null
    let f=Math.abs(n.z-p.z)>.00001?unit(-p.z/(n.z-p.z)):1
    if(r.cached&&f>0&&f<.99995){
      // The strings rotate during this step; refine the linear estimate.
      for(let k=0;k<2;k++){
        const z=relative(r,side,f).z
        if(Math.abs(z)<.0001)break
        f=unit(f-z/(n.z-p.z))
      }
    }
    const {x,y,z}=r.cached?relative(r,side,f):r.local.lerpVectors(p,n,f)
    const rho=Math.hypot(x/.139,y/.178)
    const lateral=rho>1?(1-1/rho)*Math.hypot(x,y):0
    if(Math.hypot(lateral,z)>h)return null
    // A glancing frame hit has less energy and directional precision.
    const off=unit(rho)
    return r.hit={x,y,z,f,radial:rho,error:Math.hypot(x,y,z),quality:1-.66*off*off}
  }
}
