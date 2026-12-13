// SI units. +z is the near baseline. Players use +1 (near) and -1 (far).
export const W=4.115, L=11.885, BOX=6.40, R=.0335, STEP=1/120, G=9.81
export const clamp=(a,min,max)=>Math.max(min,Math.min(a,max)), mix=(a,b,k)=>a+(b-a)*k
export const tape=x=>.914+.156*Math.pow(Math.min(Math.abs(x)/6.4,1),1.7)
const norm=Math.hypot
export function fly(b,dt) {
  const {vx,vy,vz,wx,wy}=b
  const air=.0192*Math.sqrt(vx*vx+vy*vy+vz*vz)
  // Drag plus a Magnus term proportional to omega cross velocity
  b.vx+=(.00069*wy*vz-air*vx)*dt
  b.vy+=(-G-.00069*wx*vz-air*vy)*dt
  b.vz+=(.00069*(wx*vy-wy*vx)-air*vz)*dt
  b.x+=(vx+b.vx)*dt*.5
  b.y+=(vy+b.vy)*dt*.5
  b.z+=(vz+b.vz)*dt*.5
  b.wx*=1-.17*dt
  b.wy*=1-.21*dt
}
export function bounce(b) {
  const slice=b.wx*b.vz<0
  b.y=R+Math.max(0,R-b.y)*.63
  b.vy*=- (slice?.49:.717)
  b.vx=b.vx*(slice?.60:.79)+b.wy*.0027
  b.vz=b.vz*(slice?.58:.765)+b.wx*.006
  b.wx=b.wx*.58+b.vz*3.1
  b.wy*=.72
}
// Integrate the same flight equations used on the court. For a given
// horizontal speed solve for initial elevation and azimuth, not a spline.
function solve(start,x,z,v,spin,swerve){
  const dx=x-start.x,dz=z-start.z,d=Math.max(.001,norm(dx,dz))
  const dir=Math.sign(dz)||-1,wx=spin*dir,wy=swerve
  let attempt,clear
  let t=Math.expm1(.0192*d)/(.0192*v)
  let vy=(R-start.y)/t+t*(G+.00069*spin*v)*.50, angle=Math.atan2(dx,Math.abs(dz))
  for(let i=0;i<4;i++){
    const test={x:start.x,y:start.y,z:start.z,vx:v*Math.sin(angle),vy,vz:dir*v*Math.cos(angle),wx,wy}
    attempt={...test}
    clear=1e6
    const delta=STEP
    let elapsed=0
    for(let j=0;j<360;j++){
      const lastZ=test.z,lastY=test.y
      fly(test,delta)
      if(lastZ*dir<=0&&test.z*dir>0)clear=mix(lastY,test.y,-lastZ/(test.z-lastZ))-tape(test.x)-R
      if((test.z-z)*dir>=0){
        const part=(test.z-z)/test.vz
        elapsed+=delta-part
        test.x-=test.vx*part
        test.y-=test.vy*part
        break
      }
      elapsed+=delta
    }
    if(Math.abs(test.y-R)<.003&&Math.abs(test.x-x)<.005)break
    angle+=clamp((x-test.x)*Math.abs(dz)/(d*d),-.14,.14)
    vy+=clamp((R-test.y)/elapsed*(1+.009*d),-5,5)
  }
  return {ball:attempt,clear}
}
// Find the highest playable pace for this *particular* target, at fixed
// top spin. Interpolate below that limit so charging never steps down a gear.
export function paceLimit(start,x,z,cap,spin,swerve,margin){
  if(margin<0||solve(start,x,z,cap,spin,swerve).clear>=margin)return cap
  let low=4.8,high=cap
  for(let i=0;i<10;i++){
    const mid=(low+high)/2
    if(solve(start,x,z,mid,spin,swerve).clear<margin)high=mid
    else low=mid
  }
  return low
}
export function shot(start,x,z,pace,spin,swerve,minClear=.16){
  const at=solve(start,x,z,pace,spin,swerve)
  if(at.clear>=minClear||minClear<0)return at.ball
  const v=paceLimit(start,x,z,pace,spin,swerve,minClear)
  return solve(start,x,z,v,spin,swerve).ball
}
export function predict(ball) {
  const b={...ball}, path=[]
  let first=null
  for(let i=1;i<=375;i++){
    fly(b,1/120)
    if(b.y<=R&&b.vy<0){
      if(first)break
      const correction=Math.min(STEP,(b.y-R)/b.vy)
      first={x:b.x-b.vx*correction,z:b.z-b.vz*correction,t:i/120-correction}
      bounce(b)
    }
    if(i%2===0&&Math.abs(b.z)<18) path.push({x:b.x,y:b.y,z:b.z,t:i/120,bounced:first!==null})
  }
  return {first,path}
}
