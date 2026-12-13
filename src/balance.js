import {Vector3 as Vec,Quaternion} from 'three'
const V=(...v)=>new Vec(...v)
const clamp=x=>Math.min(1,Math.max(0,x))
const up=V(0,1)
function unitTowards(last,dest,angle,reset){
  dest.normalize()
  if(!reset){
    const rad=last.angleTo(dest)
    if(rad>angle){
      const axis=last.clone().cross(dest).normalize()
      dest.copy(last).applyAxisAngle(axis,angle)
    }
  }
  last.copy(dest)
  return dest
}
// The free arm is naturally carried by the shoulder turn. Its upper arm
// is posed in torso coordinates, so an outside elbow stays on the same
// side of the ribs when the athlete turns or takes a wide split step.
export function makeBalance(arm,bone,orient){
  const upper=V(),lower=V()
  const {hand,fore}=arm
  return function pose({shoulder,shirt,handGoal,dt,reset,fx,fz,run,step,
    hit,follow,load,low,weight,side,counter,settle,serveWeight,tossUp,launch,landing,plant}){
    const torso=shirt.quaternion, inv=torso.clone().invert()
    const idle=V(-.322,-.739,-.579)
    const out=V(-.466,-.848,-.36-.46*step)
    const strolling=idle.lerp(out,run).lerp(V(-.247,-.951,-.15),settle)
    const guide=side===1?
      V(-.245,-.203,-.954).lerp(V(-.673,-.651,-.351),1-load).lerp(V(-.391,-.732,-.545),follow):
      V(-.495,-.641,-.612).lerp(V(-.944,-.335,.113),1-load).lerp(V(-.946,-.052,.303),follow)
    const base=strolling.lerp(guide,weight)
    const service=V(-.55,-.679,-.473)
      .lerp(V(-.438,.789,-.384),tossUp)
      .lerp(V(-.501,-.829,-.201),launch)
      .lerp(V(-.83,-.433,.229),landing)
    const upperDir=unitTowards(upper,base.lerp(service,serveWeight),dt*10.1,reset)
    const elbow=shoulder.clone().addScaledVector(upperDir.clone().applyQuaternion(torso),.321)
    const goal=handGoal.clone().sub(elbow).applyQuaternion(inv)
    const upperLocal=upper.clone().multiplyScalar(.321).add(V(-.207,.486,.002))
    // Use the normal flexion plane when the target is close to the elbow.
    const lowDir=V(.32,.35,-.911)
    const reach=goal.length()
    if(reach<.286)goal.normalize().lerp(lowDir,clamp(1-reach/.286))
    const desired=goal.normalize()
    // On a one-handed backhand the free arm opens behind the body,
    // clearing the silhouette of the ball and balancing shoulder rotation.
    if(counter>0)desired.lerp(V(-.798,-.574,.237),counter*.93).normalize()
    const crossTorso=clamp((.265+upperLocal.x+.347*desired.x)/.153)
    desired.z=Math.min(desired.z,1-crossTorso*1.684)
    if(upperLocal.z>.03&&desired.z<-.01&&upperLocal.x>-.364){
      desired.x=Math.min(desired.x,-.093)
    }
    // Limit the elbow hinge, keeping a soft bend even in extension.
    const q=upper.angleTo(desired)
    if(q>2.36||q<.21){
      const axis=upper.clone().cross(desired)
      if(axis.lengthSq()<.0001)axis.set(1,0,0)
      desired.copy(upper).applyAxisAngle(axis.normalize(),Math.min(2.36,Math.max(.21,q)))
    }
    // Prevent a fast change of direction from folding the forearm inward.
    const limit=Math.max(.06,Math.min(1,(-.226-upperLocal.x+.92*Math.max(0,-upperLocal.z-.096))/.347))
    if(desired.x>limit&&desired.z>-.49){
      desired.x=limit
      desired.z=Math.min(desired.z,-.51)
      desired.normalize()
    }
    const foreDir=unitTowards(lower,desired,dt*(12.8+3.8*serveWeight),reset)
    // Keep the entire forearm and the fingertips outside the shirt.
    // Limit their inward component, retaining momentum along the ribs.
    const edge=upperLocal.z+.444*foreDir.z
    const k=Math.max(.04,Math.min(1,(-.254-upperLocal.x+.88*Math.max(0,-edge-.047))/.444))
    if(foreDir.x>k){
      const f=Math.sqrt((1-k*k)/Math.max(.000001,1-foreDir.x*foreDir.x))
      foreDir.set(k,foreDir.y*f,foreDir.z*f).normalize()
      lower.copy(foreDir)
    }
    const wDir=foreDir.clone().applyQuaternion(torso)
    const wrist=elbow.clone().addScaledVector(wDir,.347)
    bone(arm.arm,shoulder,elbow,.308)
    fore.position.copy(elbow);fore.scale.y=.347/.304
    hand.position.copy(wrist)
    fore.quaternion.copy(orient(wDir,V(.511,.155,.692),fore.quaternion,dt,7,reset))
    const open=wDir.clone().lerp(V(.188,.105,-.798),.134*(1-tossUp)).normalize()
    const facing=V(.37,.84,.1).lerp(V(.566,.214,-.54),tossUp)
    hand.quaternion.copy(orient(open,facing,hand.quaternion,dt,7.4,reset))
  }
}
