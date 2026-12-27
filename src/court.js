import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {W,L,BOX,tape,clamp,mix} from './game.js'
const V=(...p)=>new T.Vector3(...p),pi=Math.PI
let seed=112530
const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
function paint(w,h,draw){
  const c=document.createElement('canvas');c.width=w;c.height=h
  const ctx=c.getContext('2d');draw(ctx,w,h)
  const m=new T.CanvasTexture(c)
  m.colorSpace=T.SRGBColorSpace;m.anisotropy=8
  return m
}
const smooth=t=>t*t*(3-2*t)
const lattice=Float32Array.from({length:65536},()=>random()*2-1)
function noise(x,z){
  const a=Math.floor(x),b=Math.floor(z),u=smooth(x-a),v=smooth(z-b)
  const i=(a&255)+((b&255)<<8),j=((a+1)&255)+((b&255)<<8)
  return mix(mix(lattice[i],lattice[j],u),mix(lattice[(i+256)&65535],lattice[(j+256)&65535],u),v)
}
// Each noise layer uses the same horizontal lattice coordinates on every
// scanline. Store them once, then interpolate just two rows at a time.
function noiseLayer(w,xScale,zScale){
  const columns=new Uint8Array(w),weights=new Float64Array(w)
  for(let i=0;i<w;i++){
    const x=(i/w-.5)*22*xScale,left=Math.floor(x)
    columns[i]=left;weights[i]=smooth(x-left)
  }
  const strip=new Float64Array(257)
  return (z,out)=>{
    z*=zScale
    const b=Math.floor(z),v=smooth(z-b),base=(b&255)<<8,top=(base+256)&65535
    for(let x=0;x<256;x++)strip[x]=mix(lattice[base+x],lattice[top+x],v)
    strip[256]=strip[0]
    for(let i=0;i<w;i++) {
      const x=columns[i]
      out[i]=mix(strip[x],strip[x+1],weights[i])
    }
  }
}
function turf(c,w,h){
  const data=c.createImageData(w,h),pixels=data.data
  const layers=[[.83,.67],[4.5,6],[25,21],[3.4,.19]].map(([x,z])=>noiseLayer(w,x,z))
  const rows=layers.map(()=>new Float64Array(w))
  const [fields,patches,blades,lights]=rows
  const stripe=Float64Array.from({length:w},(_,i)=>.014*Math.cos(i*.042))
  // Baked multi-scale blade colour, mower direction, compressed clay and foot scuffs
  for(let j=0,n=0;j<h;j++){
    const z=(j/h-.5)*40, az=Math.abs(z),a=az-L-.33
    const band=(Math.floor((z+L)/(2*L/14))&1)
    const cut=band?1.068:.932
    const edge=Math.min(1,(19.9-az)*.44)
    const baseWear=.28*Math.exp(-a*a*.56)
    const serviceWear=az<10?.31*Math.exp(-((az-6.1)**2)/1.55):0
    for(let k=0;k<layers.length;k++)layers[k](z,rows[k])
    for(let i=0;i<w;i++){
      const x=(i/w-.5)*22, ax=Math.abs(x)
      const grain=(random()+random()-1)*35
      const field=fields[i],patch=patches[i],blade=blades[i]
      const center=clamp(1.26-ax*.236,.0,1)
      let wear=0
      if(Math.abs(a)<2.35){
        const d=a+field*.31+.063*patch
        wear=(1.13*center+.22)*Math.exp(-d*d/(.37+center*.19))+baseWear
      }
      if(az<10)wear+=serviceWear*Math.max(0,1.2-ax*.26)
      if(ax<4.9&&az>1.3&&az<12.3)wear+=.095
      wear=clamp((wear*(.90+.25*patch+.18*field+.27*blade+.46*(random()-.5))-.20)*.95,0,1)
      const sunshade=clamp((x+8.05+.22*z+field*.44)*.36,0,1)*clamp((11-x-.116*z)*.75,0,1)
      const streak=clamp(.37*(x-.38*z+9.6)+.085*field,.5,1)
      let light=(.63+.37*streak)*cut*(.72+.28*sunshade)*(.89+.11*edge)
      light*=1-.09*clamp((ax-5.45)*.64,0,1)
      light+=stripe[i]+.017*lights[i]
      const grainy=grain+field*5+patch*5.2+blade*11
      pixels[n++]=(mix(91,207,wear)+grainy)*light
      pixels[n++]=(mix(151,163,wear)+grainy)*light
      pixels[n++]=(mix(73,106,wear)+grainy*.77)*light
      pixels[n++]=255
    }
  }
  c.putImageData(data,0,0)
  const px=w/22,pz=h/40
  c.save();c.scale(w/2048,h/3584)
  for(let i=0;i<126000;i++){
    const x=random()*2048,y=random()*3584
    c.fillStyle=random()<.5?'rgba(37,54,18,.19)':'rgba(255,249,158,.22)'
    c.fillRect(x,y,random()*1.4+.7,1+random()*3.1)
  }
  c.restore()
  c.save();c.translate(w/2,h/2);c.scale(px,pz)
  for(let i=0;i<770;i++){
    c.save()
    c.translate((random()+random()-1)*5.6,(random()<.5?-1:1)*(12.21+(random()+random()-1)*1.56))
    c.rotate(random()*2.5);c.scale(.15+random()*.24,.014+random()*.018)
    c.fillStyle=random()<.5?'rgba(243,216,144,.13)':'rgba(100,68,31,.14)'
    c.beginPath();c.ellipse(0,0,.5,1,0,0,2*pi);c.fill()
    c.restore()
  }
  function chalk(x,z,X,Z,width=.05){
    c.beginPath();c.moveTo(x,z);c.lineTo(X,Z)
    c.strokeStyle='#fffef2';c.lineWidth=width;c.globalAlpha=.96;c.stroke()
    c.lineWidth=width*1.42;c.globalAlpha=.23;c.stroke()
    c.globalAlpha=1
    for(let i=0;i<Math.abs(x-X+z-Z)*200;i++){
      const f=random()
      c.fillStyle='rgba(94,102,48,.28)'
      c.fillRect(mix(x,X,f)+(random()-.5)*width,mix(z,Z,f)+(random()-.5)*width,.006+random()*.014,.012)
    }
  }
  for(const s of [-1,1]){
    chalk(5.485*s,-L,5.485*s,L)
    chalk(W*s,-L,W*s,L)
    chalk(-5.51,L*s,5.51,L*s,.084)
    chalk(-W,s*BOX,W,s*BOX)
    chalk(0,s*L,0,s*(L-.17))
  }
  chalk(0,-BOX,0,BOX)
  c.restore()
}
function sky(scene,compact){
  const tex=paint(compact?1536:2048,compact?420:560,(c,w,h)=>{
    const im=c.createImageData(w,h),d=im.data
    const colors=[[0,[40,74,158]],[.135,[91,117,181]],[.236,[169,148,183]],[.315,[247,149,106]],[.39,[255,212,127]],[1,[223,118,89]]]
    for(let y=0,n=0;y<h;y++){
      let t=y/h,i=1
      while(t>colors[i][0])i++
      const [t0,c0]=colors[i-1],[t1,c1]=colors[i]
      const base=c0.map((v,k)=>mix(v,c1[k],smooth((t-t0)/(t1-t0))))
      for(let x=0;x<w;x++){
        let u=x/w
        const detail=noise(u*29,t*105)*.16+noise(u*67,t*220)*.085+noise(u*180,t*310)*.05
        const cloud=clamp((noise(u*5,t*36+u*2.15)+noise(u*13,t*86+u*3.8)*.42+detail+.04)*1.32,0,1)
        const glow=Math.sqrt(((u-.401)*3.65)**2+(t-.308)**2)
        const light=Math.exp(-glow*6.7),disk=103*Math.exp(-glow*43)+210*clamp((.0148-glow)*1210,0,1)
        const rnd=random()*2
        for(let k=0;k<3;k++){
          const col=base[k]
          d[n++]=mix(col,[255,192,141][k],cloud*.69)+[92,77,33][k]*light+disk+rnd
        }
        d[n++]=255
      }
    }
    c.putImageData(im,0,0)
  })
  // Close off the horizon for down-the-line and reverse-angle replays.
  // Only the original end contains the sun. The others reuse the cloud banks.
  function skyWall(width,rot,x,z,l,r){
    const wall=new T.PlaneGeometry(width,52.5)
    const uv=wall.attributes.uv
    for(let i=0;i<uv.count;i++)uv.setX(i,mix(l,r,uv.getX(i)))
    return wall.rotateY(rot).translate(x,5.15,z)
  }
  const ceiling=new T.PlaneGeometry(192,132).rotateX(pi/2).translate(0,31.4,0)
  const ceilingUV=ceiling.attributes.uv
  for(let i=0;i<ceilingUV.count;i++)ceilingUV.setY(i,.999)
  const shell=mergeGeometries([
    skyWall(192,0,0,-66,0,1),skyWall(132,-pi/2,96,0,1,.51),
    skyWall(192,pi,0,66,.51,1),skyWall(132,pi/2,-96,0,.321,0),ceiling
  ])
  scene.add(new T.Mesh(shell,new T.MeshBasicMaterial({map:tex,fog:false})))
  const glint=paint(256,256,c=>{
    const g=c.createRadialGradient(128,128,0,128,128,128)
    g.addColorStop(0,"#fffbbd9e");g.addColorStop(.14,"#ffc36859");g.addColorStop(.44,"#ff992e2c");g.addColorStop(1,"#ff823000");c.fillStyle=g;c.fillRect(0,0,256,256)
  })
  const glow=new T.Sprite(new T.SpriteMaterial({map:glint,depthTest:false,depthWrite:false,blending:T.AdditiveBlending,transparent:true,fog:false}))
  glow.position.set(-19.01,15.23,-66);glow.scale.set(44,44,1);glow.renderOrder=18;scene.add(glow)
}
let spotTexture
function spotMaterial(color,opacity){
  spotTexture??=paint(96,96,c=>{
    const g=c.createRadialGradient(48,48,0,48,48,48)
    g.addColorStop(0,'#fff');g.addColorStop(.42,'#ffffffa0');g.addColorStop(1,'#ffffff00')
    c.fillStyle=g;c.fillRect(0,0,96,96)
  })
  return new T.MeshBasicMaterial({map:spotTexture,color,transparent:true,opacity,depthWrite:false})
}
export function softSpot(color,opacity,w,h){
  const obj=new T.Mesh(new T.PlaneGeometry(w,h),spotMaterial(color,opacity))
  obj.rotation.x=-pi/2
  return obj
}
export function makeCourt(scene,compact=false){
  sky(scene,compact)
  const floor=new T.Mesh(new T.PlaneGeometry(22,40),new T.MeshLambertMaterial({map:paint(compact?1280:2048,compact?2048:3584,turf)}))
  floor.rotation.x=-pi/2
  floor.receiveShadow=true;scene.add(floor)
  const batch=[],nos=[],up=V(0,1,0)
  const staff=[],staffParts=[],staffBones=[]
  let activeBone=null
  function add(g,color,x,y,z,rot,cast=true){
    if(rot)g.applyQuaternion(rot)
    g.translate(x,y,z)
    // Preserve the shared vertices and normals of the source primitives.
    // This matters most for the skinned officials, also drawn in the shadow pass.
    const count=g.getAttribute('position').count
    const colors=new Float32Array(count*3),col=new T.Color(color)
    for(let i=0;i<count;i++)col.toArray(colors,3*i)
    g.setAttribute('color',new T.BufferAttribute(colors,3))
    g.deleteAttribute('uv')
    if(activeBone){
      const indices=new Uint16Array(count*4),weights=new Float32Array(count*4)
      for(let i=0;i<count;i++){indices[4*i]=activeBone.userData.index;weights[4*i]=1}
      g.setAttribute('skinIndex',new T.BufferAttribute(indices,4))
      g.setAttribute('skinWeight',new T.BufferAttribute(weights,4))
      staffParts.push(g)
    }else (cast?batch:nos).push(g)
  }
  const box=(x,y,z,w,h,d,col,ry=0,cast=true)=>add(new T.BoxGeometry(w,h,d),col,x,y,z,new T.Quaternion().setFromAxisAngle(up,ry),cast)
  const ball=(x,y,z,w,h,d,col,cast=true)=>add(new T.SphereGeometry(1,12,8).scale(w,h,d),col,x,y,z,null,cast)
  function pipe(x,y,z,xx,yy,zz,r,col,r2=r,cast=true,n=10){
    const delta=V(xx-x,yy-y,zz-z)
    add(new T.CylinderGeometry(r2,r,delta.length(),n),col,(x+xx)/2,(y+yy)/2,(z+zz)/2,new T.Quaternion().setFromUnitVectors(up,delta.normalize()),cast)
  }
  function plate(w,h,x,y,z,map,ry=0){
    const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}))
    m.position.set(x,y,z);m.rotation.y=ry;scene.add(m)
    return m
  }
  const forest=0x12392e,green=0x236248,dark=0x121e22, gold=0xcdac65, white=0xfdf9ef, silver=0xcccfc8, blue=0x242947,purple=0x433068
  // Padded net, laced selvedge and double-density mesh at the top
  const mesh=paint(compact?2048:4096,compact?192:384,(c,w,h)=>{
    c.strokeStyle='#142320';c.lineWidth=compact?.675:1.35
    c.beginPath()
    for(let i=0;i<=305;i++){const x=i*w/305;c.moveTo(x,0);c.lineTo(x,h)}
    for(let i=0;i<=22;i++){const y=i*h/22;c.moveTo(0,y);c.lineTo(w,y)}
    c.stroke()
    c.fillStyle='#17252041';c.fillRect(0,0,w,h)
    c.fillStyle='#0a16163c';c.fillRect(0,0,w,compact?43:86)
  })
  mesh.anisotropy=2
  function netPart(top,bottom,mat,shadow=false){
    const g=new T.PlaneGeometry(12.8,1,64,shadow?1:7),pos=g.attributes.position
    for(let i=0;i<pos.count;i++){
      const h=tape(pos.getX(i))
      pos.setY(i,mix(bottom(h),top(h),pos.getY(i)+.5))
    }
    g.computeVertexNormals()
    const m=new T.Mesh(g,mat);m.castShadow=shadow;scene.add(m);return m
  }
  const fabric=netPart(h=>h-.04,h=>.036,new T.MeshBasicMaterial({map:mesh,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true}))
  const ribbon=netPart(h=>h,h=>h-.062,new T.MeshLambertMaterial({color:white,side:T.DoubleSide}),true)
  // The cloth and top band share a damped impulse with a small travel delay.
  // Keep the canvas mesh, pinned ends and bottom cord undisturbed at rest.
  const netPanels=[fabric,ribbon].map(panel=>{
    const pos=panel.geometry.attributes.position
    return {pos,rest:pos.array.slice()}
  })
  let strikeAt=-10,strikeX=0,strikeY=0,push=0,displaced=false
  function ripple(time){
    const age=time-strikeAt,finished=age<0||age>.8
    if(finished&&!displaced)return
    for(const {pos,rest} of netPanels){
      if(finished)pos.array.set(rest)
      else for(let i=0;i<pos.count;i++){
        const x=rest[i*3],y=rest[i*3+1],distance=Math.abs(x-strikeX)
        const t=Math.max(0,age-.042*distance)
        const tension=clamp((6.4-Math.abs(x))*1.6,0,1)*clamp((y-.036)*4,0,1)*(.16+.84*clamp(Math.abs(x)*2.8,0,1))
        const loss=distance*.93+Math.abs(y-strikeY)*1.65+t*7.9
        const shift=Math.sin(33*t)*Math.exp(-loss)*tension
        const tight=T.MathUtils.smoothstep(y,tape(x)-.33,tape(x)-.07)
        pos.setXYZ(i,x,y-.023*tight*shift,push*(.235-.108*tight)*shift)
      }
      pos.needsUpdate=true
    }
    displaced=!finished
  }
  box(0,.039,0,12.8,.021,.012,dark)
  box(0,.46,0,.057,.92,.044,white)
  // Fine patterned shadow under the net
  const sh=new T.PlaneGeometry(12.8,1,64,1)
  const pos=sh.attributes.position
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i), h=pos.getY(i)>0?tape(x):0
    pos.setXYZ(i,x+h*1.4,.005,h*.6)
  }
  scene.add(new T.Mesh(sh,new T.MeshBasicMaterial({color:0x272734,map:mesh,side:T.DoubleSide,transparent:true,opacity:.49,depthWrite:false,forceSinglePass:true})))
  for(const s of [-1,1]){
    const x=6.40*s
    box(x,.54,0,.118,1.08,.118,forest)
    box(x,.062,0,.159,.12,.159,dark)
    box(x,1.089,0,.126,.032,.126,gold)
    ball(x,1.13,0,.055,.048,.055,gold)
    pipe(x+.065*s,.82,0,x+.107*s,.82,0,.05,silver)
    pipe(x+.11*s,.82,0,x+.11*s,.68,0,.012,silver)
    pipe(x+.11*s,.68,0,x+.186*s,.68,0,.018,dark)
    box(s*5.024,.508,0,.027,1.02,.026,white)
    for(let j=0;j<12;j++)box(x-.075*s,.09+.083*j,0,.063,.008,.019,0xc7b59a)
    box(x-.075*s,.525,0,.026,1.01,.017,dark)
  }
  const footShadows=[]
  function shade(x,z,w,d){
    footShadows.push(new T.PlaneGeometry(w,d).rotateX(-pi/2).translate(x,.009,z))
  }
  // All eleven officials share one skeleton and one material. Their feet
  // stay on the ground as they track an exchange or lean towards a player.
  function joint(name,parent,x=0,y=0,z=0){
    const bone=new T.Bone()
    bone.name=name
    bone.position.set(x,y,z)
    if(parent)parent.add(bone)
    bone.userData.index=staffBones.push(bone)-1
    return bone
  }
  function official(x,z,turn=0,sit=0,kid=false){
    const idx=staff.length,chair=!!sit, nearNet=kid&&z>0
    const K=chair?1:kid?.858+idx%4*.014:.97+idx%3*.021
    const cs=Math.cos(turn),sn=Math.sin(turn)
    const root=joint('Official '+idx,null,x,sit,z)
    root.rotation.y=turn;root.scale.setScalar(K)
    const torso=joint('Jacket',root,0,.886,0)
    const face=joint('Head',torso,0,.598,.02)
    const v=(u,h,w)=>[x+K*(u*cs+w*sn),sit+K*h,z+K*(w*cs-u*sn)]
    const skin=[0xc58d67,0x96593b,0xc99372,0xeaad81,0xab734c,0x76422e,0xe6bc9d,0xc4895c,0x764632,0xb9794e,0xe7b488][idx]
    const hair=[0x4b3a31,0x221d1a,0x6b492e,0x6e4a32,0x221e1e,0x29201c,0x72635d,0x44301f,0x3d281d,0x211915,0x835938][idx]
    const jacket=kid?0x27335a:0x282f4e, cuff=0xcfe5d3,pants=kid?0x242945:0xddd4c0
    const bare=kid?skin:jacket,boot=kid?0xf0ede5:0x202228, visor=idx===7?white:blue
    const slim=idx%3===0&&!sit, stance=nearNet?.22:kid?.17:z>0?.221:.181
    const limb=(a,b,r,c,t=r,n=8)=>pipe(...v(...a),...v(...b),r*K,c,t*K,true,n)
    const ellipse=(u,h,w,rx,ry,rz,color,n=7)=>add(new T.SphereGeometry(1,n,5).scale(rx*K,ry*K,rz*K),color,...v(u,h,w),new T.Quaternion().setFromAxisAngle(up,turn))
    const patch=(u,h,w,a,b,c,color,offset=0)=>box(...v(u,h,w),K*a,K*b,K*c,color,turn+offset)
    // Blazers are tapered and flattened front-to-back to form shoulders
    // and a waist. The juniors have short sleeves and green collar piping.
    activeBone=torso
    const rings=[[.143,.848],[.165,.895],[.147,1.05],[.178,1.235],[.205,1.336],[.173,1.39],[.093,1.428],[.06,1.43]]
    const shell=new T.LatheGeometry(rings.map(([r,h])=>new T.Vector2(r*K,h*K)),12)
    shell.scale(slim?.94:1,1,.753)
    add(shell,jacket,...v(0,0,0),new T.Quaternion().setFromAxisAngle(up,turn))
    limb([0,1.373,.021],[0,1.534,.024],.066,skin,.061)
    limb([0,1.398,.013],[0,1.436,.017],.096,kid?0x587868:white,.078,12)
    if(!kid){
      patch(0,1.317,.147,.068,.148,.012,white)
      patch(0,1.305,.159,.028,.145,.014,0x804761)
      for(const s of [-1,1]){
        limb([s*.09,1.391,.107],[s*.009,1.205,.142],.032,0x343d61,.011)
        limb([s*.021,1.371,.155],[s*.068,1.401,.095],.014,0xffffff,.023)
      }
      for(const h of [1.16,1.077,.99])ellipse(.014,h,.124,.01,.012,.01,gold,5)
    }else{
      for(const s of [-1,1])limb([s*.085,1.406,.077],[s*.034,1.355,.15],.021,cuff,.009)
      limb([0,1.392,.01],[0,1.416,.015],.10,0xf0eeee,.098,12)
    }
    ellipse(-.091,1.316,.13,.025,.029,.016,gold)
    ellipse(-.091,1.316,.14,.019,.022,.012,forest)
    activeBone=face
    ellipse(0,1.605,.033,.108,.134,.111,skin,10)
    ellipse(0,1.653,.006,.115,.094,.119,hair,10)
    ellipse(0,1.603,-.033,.103,.098,.085,hair)
    if(kid){
      ellipse(0,1.683,.029,.118,.084,.132,visor,10)
      ellipse(0,1.664,.146,.12,.016,.118,visor,10)
      ellipse(0,1.7,.154,.02,.018,.008,kid&&idx===7?blue:white)
    }else{
      if(idx===4||idx===6)ellipse(0,1.62,-.118,.079,.087,.073,hair,8)
      ellipse(-.038,1.693,.078,.084,.04,.067,hair)
    }
    for(const s of [-1,1]){
      ellipse(.042*s,1.61,.138,.011,.008,.007,dark,5)
      ellipse(.104*s,1.593,.029,.019,.028,.021,skin)
      limb([.025*s,1.631,.144],[.066*s,1.634,.126],.006,hair,.005,5)
    }
    ellipse(0,1.581,.143,.013,.023,.02,skin)
    ellipse(0,1.548,.135,.023,.004,.007,0x673d2f,5)
    const arms=[]
    for(const s of [-1,1]){
      const behind=!chair&&!nearNet&&z<-1
      const shoulder=[s*.179,1.335,0]
      const elbow=[s*.237,chair?1.083:1.064,chair?.098:behind?-.095:.052]
      const wrist=chair?[s*.161,1.133,.408]:behind?[s*.083,.873,-.21]:
                  nearNet?[s*.135,.793,.189]:[s*.18,.795,.108]
      const arm=joint('Arm',torso,shoulder[0],shoulder[1]-.886,shoulder[2])
      const forearm=joint('Forearm',arm,...elbow.map((x,i)=>x-shoulder[i]))
      activeBone=arm
      ellipse(...shoulder,.08,.075,.085,jacket)
      if(kid){
        const mid=[s*.22,1.149,.65*elbow[2]]
        limb(shoulder,mid,.081,jacket,.073)
        limb(mid,[s*.22,1.126,.69*elbow[2]],.074,cuff,.072)
        limb([s*.22,1.136,.68*elbow[2]],elbow,.055,skin,.049)
      }else limb(shoulder,elbow,.08,jacket,.064)
      activeBone=forearm
      ellipse(...elbow,kid?.049:.066,.067,.055,bare)
      limb(elbow,wrist,kid?.053:.066,bare,kid?.034:.049)
      if(!kid){
        const a=elbow.map((x,i)=>mix(x,wrist[i],.9))
        limb(a,wrist,.048,white,.043)
      }
      ellipse(wrist[0],wrist[1]-.021,wrist[2],.04,.062,.041,skin)
      ellipse(wrist[0]+s*.017,wrist[1]-.009,wrist[2]+.029,.022,.04,.022,skin,6)
      arms.push({arm,forearm,s,behind})
      activeBone=root
      const knee=[s*(chair?.14:stance-.004),chair?.855:.46,chair?.396:nearNet?.192:.115]
      const ankle=[s*(chair?.146:stance),chair?.43:.097,chair?.316:.005]
      limb([s*.078,.891,0],knee,.096,pants,.081)
      ellipse(...knee,.081,.074,.081,pants)
      if(kid){
        const sock=[s*stance,.273,nearNet?.1:.064]
        limb(knee,sock,.064,skin,.053)
        limb(sock,ankle,.054,white,.044)
        limb(sock,[s*stance,.25,sock[2]-.008],.055,0x315449,.054)
      }else limb(knee,ankle,.081,pants,.062)
      const [u,h,w]=ankle
      limb([u,h-.029,w-.031],[u+s*.031,h-.041,w+.134],.069,boot,.057)
      ellipse(u+s*.031,h-.047,w+.128,.068,.051,.076,boot,8)
      patch(u+s*.013,h-.077,w+.047,.135,.026,.248,kid?0xe3dfd5:dark,s*.13)
    }
    staff.push({idx,root,torso,face,arms,turn,x,z,sit,kid,nearNet,K,yaw:0,pitch:0,attention:0})
    activeBone=null
    if(!sit)shade(x,z,.92,.64)
  }
  // Elevated umpire's chair with stairs, tray, microphone and sun canopy
  {
    const x=-7.49
    shade(x,0,2.9,2.1)
    for(const s of [-1,1]){
      for(const k of [-1,1]){
        pipe(x+s*.733,.04,k*.485,x+s*.47,1.98,k*.395,.052,white)
        ball(x+s*.733,.08,k*.485,.082,.084,.082,dark)
      }
      pipe(x+s*.49,.025,1.48,x+s*.49,1.98,.42,.047,white)
      pipe(x+s*.49,1.98,.42,x+s*.49,2.23,.46,.043,white)
      pipe(x-.48,1.9,s*.38,x-.48,3.22,s*.38,.039,white)
      pipe(x-.49,2.21,s*.39,x+.319,2.21,s*.39,.04,white)
      pipe(x+.224,1.968,s*.39,x+.423,2.184,s*.39,.033,white)
    }
    for(let i=0;i<7;i++)box(x,.25+i*.27,1.36-i*.143,.986,.045,.146,0xe4dfcc)
    box(x,1.93,0,1.12,.136,.97,white)
    box(x-.13,2.028,0,.62,.114,.79,forest)
    box(x-.397,2.305,0,.093,.504,.76,green)
    box(x+.48,2.198,0,.413,.068,1.035,forest)
    // Score tablet and microphone sit on a tray supported by the armrests.
    box(x+.434,2.244,-.04,.261,.022,.342,dark)
    box(x+.434,2.258,-.04,.233,.009,.311,0x77a99b)
    for(const z of [-.129,.013])box(x+.436,2.264,z,.149,.004,.055,forest)
    for(const z of [.19,.256,.322])box(x+.46,2.244,z,.092,.024,.048,z>.3?gold:white)
    pipe(x+.554,2.23,-.333,x+.23,2.66,-.13,.015,dark)
    ball(x+.23,2.66,-.13,.032,.045,.034,dark)
    box(x,3.19,0,1.65,.098,1.43,forest)
    box(x,3.25,0,1.68,.04,1.47,white)
    box(x-.61,1.06,0,.11,1.655,.75,forest)
    box(x+.54,1.26,0,.085,1.19,.82,green)
    official(x-.12,0,1.41,1.17)
    for(let i=0;i<4;i++){
      box(x-.39+i*.254,1.94,.498,.22,.035,.021,purple)
    }
  }
  for(const s of [-1,1]){
    official(s*4.55,-19.12,s*-.22)
    official(s*9.32,-18.34,s*-.65,0,true)
    official(s*10.12,-6.4,s*-1.43)
    official(s*10.14,6.4,s*-1.4)
    official(s*9.9,1.07,s*-1.46,0,true)
    // changeover benches, folding arms, towels, kit bags and bottles
    const x=8.58,z=s*2.78
    shade(x,z,2.5,4.15)
    for(const k of [-1,1]){
      for(const a of [-1,1])box(x+a*.22,.244,z+k*1.12,.071,.49,.085,white)
      box(x,.64,z+k*1.12,.68,.05,.085,white)
      box(x-.22,.46,z+k*1.12,.066,.369,.07,white)
    }
    for(let j=0;j<5;j++)box(x-.256+j*.127,.46,z,.118,.048,2.72,white)
    for(let j=0;j<3;j++)box(x+.28,.63+j*.124,z,.053,.11,2.72,forest)
    box(x+.27,.79,z-.40,.096,.41,.484,0xf8f5ea)
    box(x+.218,.66,z-.40,.011,.04,.484,purple)
    box(x,.528,z+.52,.42,.095,.66,0xfdf1d8)
    box(x-.43,.173,z+.29,.48,.32,1.34,blue)
    box(x-.43,.347,z+.29,.456,.058,1.31,purple)
    for(const k of [-1,1])pipe(x-.43,.34,z+.30+k*.277,x-.43,.48,z+.30,.016,white)
    box(x,.32,z-s*1.77,.59,.64,.64,green)
    box(x,.635,z-s*1.77,.64,.052,.67,white)
    for(let j=0;j<2;j++){
      const xx=x+j*.18-.08,zz=z-s*1.77+j*.058
      pipe(xx,.66,zz,xx,.897,zz,.052,0xc1dce2)
      pipe(xx,.80,zz,xx,.891,zz,.055,green)
      pipe(xx,.88,zz,xx,.935,zz,.036,white)
    }
  }
  scene.add(new T.Mesh(mergeGeometries(footShadows),spotMaterial(0x14200c,.55)))
  // Back wall score unit, classic gold clock and radar speed
  box(-6.92,1.31,-19.59,4.41,2.04,.19,0x0b211e,0,false)
  const board=paint(880,400,()=>{})
  const radar=paint(768,348,()=>{})
  plate(4.39,2,-6.92,1.31,-19.48,board)
  box(7.38,1.31,-19.59,3.84,1.78,.19,0x0b211e,0,false)
  plate(3.81,1.74,7.38,1.31,-19.48,radar)
  function boardBase(map){
    const c=map.image.getContext('2d'),w=c.canvas.width,h=c.canvas.height
    c.fillStyle='#092820';c.fillRect(0,0,w,h)
    c.strokeStyle='#cfb374';c.lineWidth=6;c.strokeRect(9,9,w-18,h-18)
    c.fillStyle='#f2e4bd';c.textAlign='center'
    map.needsUpdate=true;return c
  }
  function score(g){
    let c=boardBase(board)
    c.font='46px Georgia,serif';c.fillText('C E N T R E   C O U R T',440,77)
    for(let j=0;j<2;j++){
      c.fillStyle='#021914';c.fillRect(32,107+j*132,816,124)
      c.fillStyle='#fffce9';c.textAlign='left';c.font='bold 62px Arial'
      c.fillText(j?'CPU':'YOU',120,193+132*j)
      c.fillStyle='#d5fa67';c.font='bold 78px monospace';c.textAlign='center'
      c.fillText(g.games[j],523,197+132*j);c.fillText(g.display(j),724,197+132*j)
      if(g.server===(j?-1:1)){c.beginPath();c.arc(75,169+132*j,16,0,pi*2);c.fill()}
    }
  }
  function speed(val){
    const c=boardBase(radar)
    c.fillStyle='#dfca90';c.beginPath();c.arc(182,174,136,0,pi*2);c.fill()
    c.fillStyle='#fef7e1';c.beginPath();c.arc(182,174,122,0,pi*2);c.fill()
    c.save();c.translate(182,174);c.fillStyle='#20322e'
    for(let j=0;j<12;j++){c.fillRect(-5,-115,10,23);c.rotate(pi/6)}
    c.rotate(-1.7);c.fillRect(-6,-68,12,84)
    c.rotate(3.51);c.fillRect(-5,-89,10,105);c.restore()
    c.fillStyle='#e8dcac';c.font='37px Georgia';c.fillText('B A L L   S P E E D',528,93)
    c.fillStyle='#d1ff64';c.font='bold 134px monospace';c.fillText(val||'000',535,232)
    c.fillStyle='#fff';c.font='40px Arial';c.fillText('KM / H',535,291)
  }
  speed(0)
  for(const group of [batch,nos]){
    const staticMesh=new T.Mesh(mergeGeometries(group),new T.MeshLambertMaterial({vertexColors:true}))
    staticMesh.castShadow=group===batch; staticMesh.receiveShadow=group===batch
    scene.add(staticMesh)
  }
  const staffMesh=new T.SkinnedMesh(mergeGeometries(staffParts),new T.MeshLambertMaterial({vertexColors:true}))
  staffMesh.name='Court officials'
  staffMesh.castShadow=true;staffMesh.receiveShadow=true;staffMesh.frustumCulled=false
  for(const p of staff)staffMesh.add(p.root)
  staffMesh.updateMatrixWorld(true)
  staffMesh.bind(new T.Skeleton(staffBones))
  scene.add(staffMesh)
  let lastPhase='',pointAt=-10,spotX=0,spotZ=0,previousTime=-1,resume=-1
  function animate(time,dt,ball,excitement=0,phase='ready',winner=0){
    // Rewind the net impulse for the replay without firing a second point.
    if(time<previousTime-.04&&phase==='play')resume=previousTime
    previousTime=time
    if(phase==='point'&&lastPhase!=='point'&&time>resume+.12){
      pointAt=time
      spotX=ball?.x??0;spotZ=ball?.z??0
      if(lastPhase==='play'&&Math.abs(spotZ)<.36&&Math.abs(spotX)<6.45&&ball?.y>=0&&ball.y<tape(spotX)+.08){
        strikeAt=time;strikeX=spotX;strikeY=ball.y;push=-Math.sign(spotZ||1)
      }
    }
    if(push&&(displaced||time>=strikeAt&&time<=strikeAt+.8))ripple(time)
    const elapsed=Math.max(0,time-pointAt)
    const playing=phase==='play'||phase==='toss'
    const glancing=phase==='point'&&winner!==0
    const rate=1-Math.exp(-Math.min(dt,.075)*5.4)
    const dist=time=>T.MathUtils.smoothstep(elapsed,time,time+.27)
    const mark=glancing?dist(.18)*(1-dist(.88)):0
    for(const p of staff){
      const {idx,torso,face,arms,x,z,turn,sit,kid,nearNet,K}=p
      const chair=!!sit
      const sway=Math.sin(time*(1.73+.065*idx)+idx*4.1)
      const focus=1-Math.exp(-Math.min(dt,.075)*(chair?11.2:7.4+idx%3))
      const dx=(ball?.x??0)-x,dz=(ball?.z??0)-z
      const dy=(ball?.y??1)-sit-K*1.59
      const a=Math.atan2(dx,dz)-turn
      const yaw=Math.atan2(Math.sin(a),Math.cos(a))
      const maxYaw=chair?1.23:kid?1.13:.94
      const goal=playing||phase==='point'&&elapsed<.25
      const slope=-Math.atan2(dy,Math.max(1,Math.hypot(dx,dz)))
      const toPlayer=Math.atan2(-x,11.88*winner-z)-turn
      const winnerYaw=Math.atan2(Math.sin(toPlayer),Math.cos(toPlayer))
      const restYaw=glancing?.61*winnerYaw:.057*sway
      p.yaw+=(clamp(goal?yaw:restYaw,-maxYaw,maxYaw)-p.yaw)*focus
      p.pitch+=((goal?clamp(slope,-.45,.42):chair?mark*.5:.061)-p.pitch)*focus
      p.attention+=((playing?1:0)-p.attention)*rate
      const reach=p.attention
      const scoop=kid?mark*Math.max(0,1-Math.hypot(x-spotX,z-spotZ)*.075):0
      const lean=chair?.068+mark*.127:nearNet?.21+.366*reach+scoop*.147:z>0?.014+.375*reach:.018+.089*reach
      const look=chair?.207:.135
      const tilt=.015*Math.sin(time*(.96+.053*idx)+idx*2.7)
      torso.rotation.set(lean+.013*sway,p.yaw*look,tilt,'YXZ')
      face.rotation.set(p.pitch-lean*.90+.01*sway,p.yaw*(1-look),-tilt*.6,'YXZ')
      for(const {arm,forearm,s,behind} of arms){
        const tap=chair&&s===1?mark:0
        arm.rotation.x=-lean*.74-.096*tap-.13*scoop+.023*sway
        arm.rotation.z=s*(.013+.029*reach+.009*sway)
        forearm.rotation.x=(behind?.061:-.044)*reach-.124*scoop+.048*excitement*(kid?1:0)+tap*(.054+.043*Math.cos(14*elapsed))
        forearm.rotation.y=chair?-.15*mark:s*.021*sway
      }
    }
    lastPhase=phase
  }
  return {score,speed,animate}
}
