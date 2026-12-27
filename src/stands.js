import * as T from 'three';

// All graphics are painted on the client, including the tiny spectators.
function paint(w,h,fn) {
  const c=document.createElement('canvas'); c.width=w;c.height=h;
  fn(c.getContext('2d'));
  const m=new T.CanvasTexture(c); m.colorSpace=T.SRGBColorSpace;m.anisotropy=4;
  return m
}
// The 128px cells hold a torso, legs, head, sleeves and hands separately.
// A card for each part lets shoulders, elbows and hands move independently
// while the entire gallery shares one material and one draw call.
function spectatorAtlas(compact) {
  let seed=115899
  const r=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const choose=xs=>xs[Math.floor(r()*xs.length)]
  const complexion=['#b17d58','#d6a476','#e9bc94','#ecc19d','#d39a73','#e7b58a','#ebc5a4','#ac7354','#915c42','#79503b','#d5a179','#6b422e']
  const hairTones=['#26211b','#161917','#473526','#e9cb92','#b6ab9a','#70523b','#26231e','#392018','#58391f','#83502d','#f8ead7','#a3653d']
  const shirts=['#eae5dc','#ecebe6','#fbf6e8','#e4ddd1','#d7c3a0','#f2e7d9','#ebece7','#e2eaee','#ddd5bd',
    '#adc5d0','#839ba5','#bea9bd','#799896','#a39b8d','#a6b3c7','#e3afac','#66827d','#687582','#d5b299','#474164',
    '#e7e8dc','#374c66','#414459','#43517f','#25434b','#383641','#464a4a','#40645d','#596c77','#293c47','#827f62',
    '#cb9382','#b3afad','#daca9f','#b68664','#985056','#a0b1cc','#c7ceda','#e5cce4','#f3dcbe','#487b94','#cec191']
  const pants=['#b3a98a','#413d34','#262d3c','#2a363a','#3b373e','#646059','#e3dcc8','#343f54']
  const size=compact?1536:2048
  return paint(size,size,c=>{
    c.scale(size/2048,size/2048)
    c.lineCap='round';c.lineJoin='round'
    function oval(x,y,w,h,k,a=0){
      c.beginPath();c.ellipse(x,y,w,h,a,0,Math.PI*2);c.fillStyle=k;c.fill()
    }
    function shape(k,w,...points){
      c.beginPath()
      for(let i=0;i<points.length;i+=2)c.lineTo(points[i],points[i+1])
      if(w){c.lineWidth=w;c.strokeStyle=k;c.stroke()}
      else {c.closePath();c.fillStyle=k;c.fill()}
    }
    const path=(...a)=>shape(...a),poly=(k,...a)=>shape(k,0,...a)
    function shade(x0,x1,col) {
      const v=parseInt(col.slice(1),16)
      const C=k=>'rgb('+[(v>>16)*k,((v>>8)&255)*k,(v&255)*k].map(n=>Math.min(255,Math.round(n))).join(',')+')'
      const g=c.createLinearGradient(x0,0,x1,1)
      g.addColorStop(0,C(.5));g.addColorStop(.24,C(.83));g.addColorStop(.73,C(1.05));g.addColorStop(1,C(.69))
      return g
    }
    for(let n=0;n<256;n++){
      c.save()
      c.translate(n%16*128,Math.floor(n/16)*128)
      const skin=choose(complexion),hair=choose(hairTones),cloth=choose(shirts),legs=choose(pants)
      const clothes=shade(11,67,cloth),hat=choose(['#ecdaba','#f1eee4','#cbac82','#e7dabe','#f4ebe1','#314452'])
      const span=21+r()*6,style=r(),long=r()<.34,cap=r(),turn=Math.floor(n/64)/3
      // Jacket, polo, print, crew neck or summer dress.
      if(long)oval(38,21,18,17,hair)
      path(skin,14,38,5,38,17)
      oval(38,11,8,6,'#4625204c')
      poly(clothes,38-span,19,25,12,51,12,38+span,19,60,44,64,65,13,65,16,44)
      oval(38,13,9,5,skin)
      oval(38,63,25,4,'#21173526')
      poly('#1c202521',15,27,25,59,16,56)
      poly('#1c202528',62,31,49,56,61,46)
      if(style<.22){
        poly('#f2e7d9',26,12,38,48,50,12,38,18)
        poly('#12182a55',20,18,36,50,26,13)
        poly('#0c0f242e',55,18,40,50,50,13)
        if(style<.15)poly(choose(['#553941','#382e52','#374538']),34,18,38,45,42,18)
        path('#eee5c5',1.8,47,33,54,32)
      }else if(style<.47){
        poly('#ffffff89',24,11,38,18,29,24)
        poly('#ffffff89',51,11,38,18,47,24)
        path('#091f233e',1.4,38,19,38,32)
      }else if(style<.62){
        for(let j=23;j<59;j+=6)path('#263c5059',1.8,17,j,58,j+1.6)
      }else if(style<.78){
        for(let j=0;j<42;j++)oval(18+r()*41,21+r()*38,1.3,.95,j%2?'#fdedd796':'#151e3635',r()*3)
      }else if(style<.87){
        path('#7f435c',2.3,24,14,39,47,51,14)
        c.fillStyle='#d9e3eb';c.fillRect(33,45,11,14)
      }
      // The lower piece expands at the knee when standing up.
      for(const s of [-1,1]){
        const x=38+s*(12+r()*6)
        path(shade(x-12,x+12,legs),19,38+s*10,83,x,85,x-4*r(),116)
        oval(x,85,8,4,'#ffffff28')
      }
      // One head, including profiles of varying angles for the side stands.
      c.save();c.translate(102,31)
      const f=turn*6
      if(long)oval(-3,7,15,19,hair,.14)
      oval(0,-1,14.2,17,hair)
      oval(f*.51,2,12-turn*1.2,15,shade(-10,14,skin))
      oval(-11+f*.68,2,2.7,3.5,skin)
      if(turn<.55)oval(11,2,2.5,3.5,skin)
      oval(-2,-10,13.6,6.7,hair,-.18)
      if(turn>.42){
        oval(-10,-4,6,12,hair,.25)
        oval(9+turn*4,4,2,2.3,skin)
      }
      if(r()<.23){
        for(let j=0;j<12;j++)oval(-11+r()*21,-9-r()*7,4,4.4,hair)
      }
      if(!long&&r()<.21)poly(hair,-9+f,6,-4+f,12,9+f*.31,11,8+f*.35,15,f,18,-8+f,14)
      if (r()<.31) {
        path('#2a2624',2,-11+f*.55,-1,11+f*.4,-1)
        oval(-5+f,0,5,3.5,'#202528');oval(5+f*.89,0,5-2*turn,3.5,'#202322')
        path('#e6dcc668',1.1,-7+f,-2,-4+f,-2)
      } else {
        path('#402f28',1.8,-7+f,-1,-4+f,-1);path('#402f28',1.8,4+f,-1,7+f*.78,-1)
      }
      path('#673f3898',1.5,-3+f,9,3+f,9)
      if(cap<.3){
        oval(0,-11,14,10,shade(-14,14,hat))
        oval(cap<.17?0:f,-6,cap<.17?22:15,cap<.17?5:3.5,hat,-.025)
        if(cap<.17)path('#453c35',3,-13,-9,13,-9)
        oval(1,-3,11,6,'#33291f2e')
      }
      c.restore()
      // Sleeve, forearm and hand, including cuffs and watches.
      const jacket=style<.22||style>.91, arm=jacket?cloth:skin
      const sleeve=shade(80,101,cloth),cuff=shade(107,123,arm)
      path(shade(81,100,arm),12,90,80,90,100)
      path(sleeve,18.5,90,76,90,jacket?96:87)
      path(cuff,13,115,74,115,90);path(cuff,11,115,90,115,101)
      if(jacket)path('#f1ebe4',4,111,99,119,99)
      else if(r()<.23)path('#363333',3,110,97,120,97)
      oval(90,119,6.5,6.4,shade(83,98,skin),-.2)
      oval(95,120,2.7,3.6,skin)
      c.restore()
    }
  })
}

// Pack the long sides in two-metre sections, from the far baseline towards
// the camera. At render time one contiguous range still costs one draw call.
// A replay can look the other way, so check the actual camera each frame.
function bankOrder(positions,stride,vertices,banks){
  const buckets=[],p=new T.Vector3()
  for(let i=0,offset=0;offset<positions.length;i++,offset+=stride){
    let z=positions[offset+2]
    const bank=banks?banks[i*vertices]:Math.abs(z)>19.795?Math.sign(z):0
    for(let j=1;j<vertices;j++)z=Math.min(z,positions[offset+j*3+2])
    const key=Math.floor((32+z)/2)*6+(Math.sign(positions[offset])+1)*2+Math.abs(bank)
    const section=buckets[key]??={items:[],box:new T.Box3(),bank}
    section.items.push(i)
    for(let j=0;j<vertices;j++)section.box.expandByPoint(p.fromArray(positions,offset+j*3))
  }
  const order=[],bands=[]
  for(const section of buckets){
    if(!section)continue
    order.push(...section.items)
    // Include the spectators' leaning heads and fully raised hands.
    if(vertices===1){
      section.box.expandByScalar(.86)
      section.box.max.y+=1.7
    }
    bands.push({box:section.box,bank:section.bank,end:order.length})
  }
  const frustum=new T.Frustum(),matrix=new T.Matrix4()
  function drawVisible(renderer,scene,camera,geometry){
    matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(this.matrixWorld)
    frustum.setFromProjectionMatrix(matrix)
    let end=0
    for(let i=bands.length-1;i>=0;i--){
      const {box,bank}=bands[i]
      if(bank*camera.matrixWorld.elements[14]>18.65)continue
      if(frustum.intersectsBox(box)){end=bands[i].end;break}
    }
    if(geometry.isInstancedBufferGeometry)geometry.instanceCount=end
    else geometry.setDrawRange(0,end*6)
  }
  return {order,drawVisible}
}

function gallery(group,compact){
  const corners=[],uv=[],indexes=[],people=[],traits=[],swatches=[],tints=[]
  function part(id,l,t,r,b){
    const a=corners.length/3
    corners.push(-.5,0,id,.5,0,id,.5,1,id,-.5,1,id)
    uv.push(l/128,1-b/128,r/128,1-b/128,r/128,1-t/128,l/128,1-t/128)
    indexes.push(a,a+1,a+3,a+1,a+2,a+3)
  }
  part(0,1,72,76,127)
  part(1,1,1,76,70)
  part(2,78,1,127,60)
  for(const s of [1,-1]){
    part(s*3,79,65,102,109);part(s*4,104,65,126,109);part(s*5,79,110,102,127)
  }
  let seed=348341,idx=0
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const avoid=new Map()
  function place(x,y,z,height,angle,brightness,box){
    // Choose profiles by viewing angle, without placing twins close together.
    const side=T.MathUtils.clamp((Math.abs(x)-6)*.15,0,1)
    const profile=Math.floor(T.MathUtils.clamp(.5+side*2.2+1.35*(rand()-.5),0,3))
    let id
    for(let i=0;i<8;i++){
      id=profile*64+Math.floor(rand()*64)
      const a=avoid.get(id)
      if(!a||(x-a.x)**2+(z-a.z)**2>8)break
    }
    avoid.set(id,{x,z})
    const h=height/1.3*(rand()<.05 ? .91:1)
    people.push(x,y,z,h)
    traits.push(rand(),rand(),rand(),rand())
    const maxRise=box ? .23 : Math.min(.48,Math.max(0,6.03-y-1.2*h))
    swatches.push(id%16,15-Math.floor(id/16),angle,maxRise)
    const cool=x<0, light=brightness*(.88+.111*rand())
    tints.push(light*(cool ? .94:1),light*(cool ? .95:.92),light*(cool ? 1:.81))
    idx++
  }
  const clock={value:0}, eye={value:new T.Vector4(0,1,3,0)}, cheer={value:new T.Vector4(0,0,0,0)}, end={value:new T.Vector4()}
  const uniforms={stadiumTime:clock,watch:eye,applause:cheer,pointOrigin:end}
  function submit(){
    const geo=new T.InstancedBufferGeometry()
    const {order,drawVisible}=bankOrder(people,4,1)
    geo.setIndex(indexes)
    geo.setAttribute('position',new T.Float32BufferAttribute(corners,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    for(const [key,data,n] of [['seat',people,4],['trait',traits,4],['portrait',swatches,4],['color',tints,3]]){
      const sorted=new Float32Array(data.length)
      for(let i=0;i<order.length;i++)for(let j=0;j<n;j++)sorted[i*n+j]=data[order[i]*n+j]
      geo.setAttribute(key,new T.InstancedBufferAttribute(sorted,n))
    }
    geo.instanceCount=idx
    const material=new T.MeshBasicMaterial({vertexColors:true,map:spectatorAtlas(compact),side:T.DoubleSide,alphaTest:.34,alphaToCoverage:true})
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,uniforms)
      shader.vertexShader=`
        uniform float stadiumTime;
        uniform vec4 watch, applause, pointOrigin;
        attribute vec4 seat,trait,portrait;
      `+shader.vertexShader
        .replace('#include <uv_vertex>',`
          #include <uv_vertex>
          if(abs(seat.z)>19.795 && seat.z*cameraPosition.z>0. && abs(cameraPosition.z)>18.65){
            gl_Position=vec4(2.,2.,2.,1.);
            return;
          }
          vec2 towardsCam=normalize(cameraPosition.xz-seat.xz);
          if(position.z==2.0 && dot(seat.xz,vec2(towardsCam.y,-towardsCam.x))>0.)vMapUv.x=205./128.-vMapUv.x;
          vMapUv=(portrait.xy+vMapUv)/16.;
        `)
        .replace('#include <begin_vertex>',`
        float t=stadiumTime, seed=trait.x*6.283185, part=abs(position.z);
        float side=sign(position.z), a=portrait.z;
        vec2 across=mat2(cos(a),sin(a),-sin(a),cos(a))*vec2(towardsCam.y,-towardsCam.x);
        vec2 forward=vec2(-across.y,across.x);
        vec2 ray=watch.xz-seat.xz;
        float track=clamp(dot(normalize(ray),across),-.9,.9)*watch.w;
        float focus=.54+trait.z*.46;
        float lift=clamp((watch.y-1.)/max(2.,length(ray)),-.16,.25)*watch.w;
        float breath=sin(t*(1.65+trait.z*1.1)+seed);
        float shift=sin(t*(.58+trait.w*.37)+seed*1.71);
        float glance=sin(t*(1.7+trait.y)+seed)*smoothstep(.31,.9,shift)*(1.-watch.w*.87);
        float tilt=.032*shift+.13*(trait.x-.5)+.084*track*focus;
        // Each section wakes up in its own time. A point near that end of
        // the court is noticed first. High-energy points draw more people up.
        float wave=0.,rise=0.,clap=0.,pump=0.;
        vec2 arms=vec2(0.);
        if(applause.y>.01){
          float local=fract(trait.y+pointOrigin.w*.618);
          float section=sin(floor((seat.x+17.)/5.)*3.9+floor(seat.z/6.)*7.5+pointOrigin.w);
          float delay=.043+distance(seat.xz,pointOrigin.xy)*.006+trait.w*.14+.053*section;
          float age=applause.x-delay;
          float favour=clamp(seat.x*.012*pointOrigin.z,-.13,.13);
          float energy=clamp(applause.y+.065*section+favour,.02,1.);
          float join=1.-smoothstep(.23+.67*energy,.32+.71*energy,local);
          float fade=1.-smoothstep(.71+.18*energy+.14*trait.y,1.29+.26*energy+.092*trait.y,age);
          wave=smoothstep(0.,.17+trait.z*.15,age)*join*fade*applause.z;
          float peak=smoothstep(.41,.99,energy);
          float stand=1.-smoothstep(.22*peak,.38*peak+.001,local);
          rise=stand*peak*portrait.w*smoothstep(0.,.32+trait.y*.14,age)*fade*applause.z;
          float beat=age*(18.+trait.y*9.)+seed;
          clap=.5+.5*sin(beat);
          pump=.5+.5*cos(beat*.46);
          arms=vec2(step(local,.095*peak),step(local,.15*peak));
          if(trait.w>.5)arms=arms.yx;
        }
        float dy=rise/seat.w+.006*breath+wave*(.02+.018*pump);
        float offset=.044*shift+.098*(trait.y-.5)+track*.061*focus;
        vec2 hip=vec2(offset*.27,.414+dy);
        vec2 shoulder=hip+vec2(offset*.73,.432+.004*breath+wave*.018);
        vec2 head=shoulder+vec2(.016*glance+.023*track+tilt*.18,.194+.012*breath+lift*.119);
        float u=position.x, v=position.y;
        vec2 p;
        float depth=0.,ao=1.;
        if(part<.5){
          p=mix(vec2(0.,-.01),hip+vec2(0.,.046),v)+vec2(u*.632,0.);
          ao=mix(.27,.54,v);
        }else if(part<1.5){
          p=mix(hip-vec2(0.,.065),shoulder+vec2(0.,.088),v)+vec2(u*(.616+.077*trait.w),-u*tilt*.19);
          ao=mix(.52,.986,v);depth=.018;
        }else if(part<2.5){
          float nod=tilt+.075*glance+wave*.054*sin(t*9.+seed);
          vec2 h=vec2(u*(.407+.024*trait.z),(v-.5)*.483);
          p=head+h+vec2(h.y,-h.x)*nod;
          depth=.045;
        }else{
          float relaxed=.5+.5*sin(seed*2.5);
          vec2 upper=shoulder+vec2(side*.168,-.014-tilt*side*.046);
          vec2 elbow=upper+vec2(side*(.046+.023*breath),-.24);
          vec2 hand=hip+vec2(side*(.041+.108*trait.w),.091+.10*relaxed);
          if(trait.z<.16 && side>0.){
            hand=head+vec2(.077,-.066);
            elbow=upper+vec2(.117,-.131);
          }else if(trait.z>.8){
            hand=shoulder+vec2(-.102*side,-.14+.032*side);
          }
          float high=(side>0.?arms.x:arms.y)*smoothstep(.015,.225,portrait.w);
          vec2 outer=shoulder+vec2(side*(.244+.04*clap),-.218+.062*trait.w);
          vec2 palm=shoulder+vec2(side*(.034+.132*clap),-.087+.099*trait.z+.026*clap);
          outer=mix(outer,shoulder+vec2(side*.339,.172+.052*pump),high);
          palm=mix(palm,shoulder+vec2(side*(.348+.095*shift),.432+.092*pump),high);
          elbow=mix(elbow,outer,wave);hand=mix(hand,palm,wave);
          if(part<4.5){
            vec2 start=part<3.5?upper:elbow;
            vec2 finish=part<3.5?elbow:hand;
            vec2 axis=finish-start;
            vec2 unitDir=axis/max(length(axis),.001);
            float thick=part<3.5?.152:.136;
            p=mix(start,finish,1.-v)+unitDir*(.5-v)*.129+vec2(unitDir.y,-unitDir.x)*u*thick;
          }else{
            p=hand+vec2(u*.155,(v-.5)*.118);
          }
          depth=part<3.5?.028:part<4.5?.068:.089;
          ao=.78+wave*.16;
        }
        vec2 xz=seat.xz+across*p.x*seat.w+forward*depth;
        vec3 transformed=vec3(xz.x,seat.y+p.y*seat.w,xz.y);
        vColor*=ao;
        `)
    }
    material.customProgramCacheKey=()=>'tennis-spectators'
    const spectators=new T.Mesh(geo,material)
    spectators.name='Gallery';spectators.frustumCulled=false
    spectators.onBeforeRender=drawVisible
    group.add(spectators)
  }
  let previous='',start=-100,peak=0,cycle=0,resume=-1
  function animate(time,dt,b,excitement,phase,winner){
    // Replays borrow the match clock. Preserve the section wave on return.
    if(time<clock.value-.04&&phase==='play')resume=clock.value
    clock.value=time
    const tracking=phase==='play'||phase==='toss'
    const w=eye.value,f=1-Math.exp(-Math.min(.08,dt)*6.2)
    if(b&&tracking){w.x+=(b.x-w.x)*f;w.z+=(b.z-w.z)*f;w.y+=(b.y-w.y)*f}
    w.w+=((tracking?1:0)-w.w)*f
    if(phase==='point'&&previous!=='point'&&winner&&time>resume+.12){
      peak=0;start=time
      end.value.set(b?.x??0,b?.z??0,winner,++cycle)
    }
    if(phase==='point'&&winner)peak=Math.max(peak,excitement)
    const age=time-start,fade=1-T.MathUtils.smoothstep(age,1.04+.22*peak,1.7+.27*peak)
    cheer.value.set(age,age>=0&&age<2?peak:0,fade,excitement)
    previous=phase
  }
  return {place,submit,animate}
}

function clothSigns() {
  return paint(1536,512,c=>{
    const cream='#f6e7bc';
    c.fillStyle=cream;c.strokeStyle=cream;
    function oval(x,y,rx,ry,width){
      c.lineWidth=width;c.beginPath();c.ellipse(x,y,rx,ry,0,0,2*Math.PI);c.stroke()
    }
    c.save();c.translate(768,164);oval(0,0,144,4+140,4);oval(0,0,131,131,2);
    for(const angle of [-.72,.72]){
      c.save();c.rotate(angle);oval(0,-56,35,48,8);c.lineWidth=1.3;
      for(let i=-3;i<=3;i++){
        c.beginPath();c.moveTo(i*8,-56-Math.sqrt(35*35-64*i*i)*1.36);c.lineTo(i*8,-56+Math.sqrt(35*35-64*i*i)*1.36);c.stroke();
        c.beginPath();c.moveTo(-Math.sqrt(48*48-144*i*i)/1.36,-56+i*12);c.lineTo(Math.sqrt(48*48-144*i*i)/1.36,-56+i*12);c.stroke()
      }
      c.lineWidth=7;c.beginPath();c.moveTo(0,-8);c.lineTo(0,96);c.stroke();
      c.fillRect(-7,57,14,42);c.fillRect(-10,94,20,7);c.restore()
    }
    c.beginPath();c.arc(0,-77,12,0,Math.PI*2);c.fill();c.restore();
    c.font='500 113px Georgia, Times New Roman, serif';c.textBaseline='middle';c.textAlign='center';
    const title='CENTRE COURT', spacing=27;
    let x=768-(c.measureText(title).width+spacing*(title.length-1))/2;
    for(const char of title){
      const w=c.measureText(char).width;c.fillText(char,x+w/2,411);x+=w+spacing
    }
    c.fillRect(3,410,100,3);c.fillRect(1433,410,100,3);
  })
}

export function makeStands(scene,compact=false) {
  let seed=720459;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const pick=arr=>arr[Math.floor(rand()*arr.length)];
  const group=new T.Group();group.name='Grandstands';scene.add(group);
  const cache=new Map();
  function rgb(c){
    if(Array.isArray(c))return c;
    if(!cache.has(c))cache.set(c,new T.Color(c).toArray());return cache.get(c)
  }
  let bank=0
  // The baseline camera can sit inside the box seats. Only cull the bank
  // behind the current camera, so reverse-angle replays see a complete bowl.
  function cutaway(shader) {
    shader.vertexShader='attribute float bank;\n'+shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      if(cameraPosition.z*bank>18.65){
        gl_Position=vec4(2.,2.,2.,1.);
        return;
      }
    `)
  }
  function batch(map=null,unlit=false,transparent=false,add=false){
    const pos=[],color=[],uv=[],banks=[],glow=[];
    function quad(a,b,c,d,k,uv0=[0,0,1,1],sh=1,lo=sh) {
      const [r,g,bl]=rgb(k);
      for(const p of [a,b,c,d]){const w=(p===a||p===b)?lo:sh;pos.push(...p);banks.push(bank);color.push(r*w,g*w,bl*w)}
      if(add){
        const cx=(a[0]+b[0])*.5,cz=(a[2]+b[2])*.5,w=Math.hypot(a[0]-cx,a[2]-cz)
        for(let i=0;i<4;i++)glow.push(cx,cz,w)
      }
      if(map) {
        const [u,v,U,V]=uv0;
        uv.push(u,v,U,v,U,V,u,V)
      }
    }
    function submit(cull=false){
      const g=new T.BufferGeometry()
      const banksByDepth=cull?bankOrder(pos,12,4,banks):null
      const elements=[]
      for(let i=0;i<pos.length/12;i++){
        const j=(banksByDepth?banksByDepth.order[i]:i)*4
        elements.push(j,j+1,j+3,j+1,j+2,j+3)
      }
      g.setIndex(elements)
      g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('bank',new T.Int8BufferAttribute(banks,1));
      g.setAttribute('color',new T.Float32BufferAttribute(color,3));
      if(map)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      if(!unlit)g.computeVertexNormals();
      const M=unlit?T.MeshBasicMaterial:T.MeshLambertMaterial;
      const m=new M({vertexColors:true,side:T.DoubleSide,map,transparent,depthWrite:!transparent,alphaTest:map&&!transparent ? .43:0});
      m.onBeforeCompile=cutaway;
      if(add){
        m.forceSinglePass=true;m.blending=T.AdditiveBlending
        g.setAttribute('haloFrame',new T.Float32BufferAttribute(glow,3))
        m.onBeforeCompile=shader=>{
          cutaway(shader)
          shader.vertexShader='attribute vec3 haloFrame;\n'+shader.vertexShader.replace('#include <begin_vertex>', `
            #include <begin_vertex>
            vec2 dir=normalize(cameraPosition.xz-haloFrame.xy);
            transformed.xz=haloFrame.xy+vec2(dir.y,-dir.x)*haloFrame.z*(uv.x*2.-1.);
          `)
        }
      }
      const mesh=new T.Mesh(g,m)
      if(cull)mesh.onBeforeRender=banksByDepth.drawVisible
      group.add(mesh)
      return mesh
    }
    return {quad,submit}
  }
  const arch=batch(), humans=gallery(group,compact), labels=batch(clothSigns(),true,true), lit=batch(null,true), wind=batch();
  const halos=batch(paint(256,256,c=>{
    let g=c.createRadialGradient(128,128,0,128,128,128);
    for(const [r,a] of [[0,.88],[.055,.74],[.13,.55],[.29,.24],[.52,.093],[.83,.025],[1,0]])g.addColorStop(r,'rgba(255,227,180,'+a+')');
    c.fillStyle=g;c.fillRect(0,0,256,256)
  }),true,true,true);
  const q=arch.quad;
  const forest=0x174333, dark=0x0b3027, shadow=0x08251f, pine=0x245340, trim=0xe2dfc5, steel=0xa4b197, brass=0xb4a26c;
  const flat=s=>(u,y,d)=>s===0?[u,y,-19.8-d]:s===2?[-u,y,19.8+d]:[s*(10.7+d),y,s*u];
  const bend=(s,end)=>(a,y,d)=>[s*(10.7+d*Math.sin(a)),y,end*(19.8+d*Math.cos(a))];
  const face=(p,u,v,d,y,Y,k)=>q(p(u,y,d),p(v,y,d),p(v,Y,d),p(u,Y,d),k);
  const slab=(p,u,v,d,D,y,k)=>q(p(u,y,d),p(v,y,d),p(v,y,D),p(u,y,D),k);
  function block(p,u,v,d,D,y,Y,k,top=k) {
    face(p,u,v,d,y,Y,k);face(p,v,u,D,y,Y,k);slab(p,u,v,d,D,Y,top);
    for(const a of [u,v])q(p(a,y,d),p(a,y,D),p(a,Y,D),p(a,Y,d),k);
    slab(p,u,v,D,d,y,k)
  }
  function rod(a,b,r,k,n=4) {
    const A=new T.Vector3(...a),B=new T.Vector3(...b),v=B.clone().sub(A).normalize();
    const t=new T.Vector3(0,1,0);if(Math.abs(v.y)>.9)t.set(1,0,0);
    const i=t.cross(v).normalize(),j=v.clone().cross(i);
    let previous;
    for(let l=0;l<=n;l++){
      const angle=(l+.5)*Math.PI*2/n;
      const delta=i.clone().multiplyScalar(r*Math.cos(angle)).addScaledVector(j,r*Math.sin(angle));
      const next=[A.clone().add(delta).toArray(),B.clone().add(delta).toArray()];
      if(previous)q(previous[0],previous[1],next[1],next[0],k);previous=next
    }
  }
  function sign(p,x,y,d,w,crestOnly=false) {
    const h=w*(crestOnly?1:1/3);
    labels.quad(p(x-w/2,y-h/2,d),p(x+w/2,y-h/2,d),p(x+w/2,y+h/2,d),p(x-w/2,y+h/2,d),0xece7d3,crestOnly?[.394,.364,.606,1]:[0,0,1,1])
  }
  function shrubs(p,u,v,y,d) {
    block(p,u,v,d,d+.38,y-.17,y,forest);
    face(p,u,v,d-.004,y-.051,y-.031,brass);
    const green=[0x183e21,0x30551d,0x3d6323,0x477038,0x658137,0x739447];
    for(let x=u+.04;x<v;x+=.06) {
      const h=rand()*.11, trail=rand()<.17?rand()*.45:.09;
      const white=rand()<.29;
      for(let j=0;j<4;j++){
        const e=x+rand()*.09-.05,t=d-rand()*.1,H=y+h+rand()*.13-.04,L=y-rand()*trail;
        q(p(e-.064,L,t),p(e+.035,L-.06,t),p(e+.072,H-.05,t+.06),p(e-.014,H,t+.04),pick(green));
        const z=t-.035;
        if(rand()<.72){
          let k=white?pick([0xf5edda,0xd8daca,0xfcfbee]):pick([0x826abe,0x604092,0x694495,0xab84c9,0x8962c5]);
          const Y=H-.16*rand(),r=.019+.032*rand();
          q(p(e-r,Y,z),p(e,Y-r,z),p(e+r,Y+.006,z),p(e-.004,Y+r,z),k)
        }
      }
    }
  }
  function flood(p,u,y,d,width=1) {
    const w=width/2;
    block(p,u-w-.055,u+w+.055,d,d+.16,y-.152,y+.158,shadow);
    for(let i=0;i<4;i++){
      const t=u-w+i*width*.25, v=t+width*.25;
      lit.quad(p(t+.015,y-.091,d-.02),p(v-.015,y-.091,d-.02),p(v-.015,y+.09,d-.02),p(t+.015,y+.09,d-.02),0xfff9e3)
    }
    const [x,_,z]=p(u,y,d-.063),dx=1.8*width,h=1.37*width;
    halos.quad([x-dx,y-h,z],[x+dx,y-h,z],[x+dx,y+h,z],[x-dx,y+h,z],0xffffff)
  }
  function flag(p,u,y,d,idx){
    rod(p(u,y,d),p(u,y+1.72,d),.024,steel);
    const k=[0xf3ead7,0x563d80,0x1d7357,0x563d80][idx%4];
    let last;
    for(let i=0;i<=12;i++){
      const w=i/12,du=w*1.07,dy=-w*.12+Math.sin(w*8+idx*.8)*.04,dd=Math.sin(w*7)*.095;
      const P=[p(u+du,y+1.05+dy,d+dd),p(u+du,y+1.67+dy,d+dd)];
      if(last)wind.quad(last[0],P[0],P[1],last[1],k);last=P
    }
  }
  // A continuous, radiused bowl. Each section follows the same stepped profile.
  const step=.78,rise=.328,base=1.98;
  function section(p,u,v,side) {
    for(let i=0;i<10;i++){
      const d=.18+i*step,y=base+i*rise;
      face(p,u,v,d,y-rise,y,i%2?dark:shadow);slab(p,u,v,d,d+step,y,pine)
    }
    face(p,u,v,7.98,base+rise*9-.01,6.21,dark);
    face(p,u,v,7.598,6.2,6.92,pine);
    face(p,u,v,7.59,6.86,6.96,steel);
    face(p,u,v,7.57,6.23,6.29,brass);
    slab(p,u,v,7.6,9.35,6.96,forest);
    slab(p,u,v,7.6,9.35,6.2,shadow);
    face(p,u,v,9.29,6.9,9.27,0x183735);
    face(p,u,v,9.26,7.68,7.74,0x465448);
    face(p,u,v,9.24,8.8,8.84,steel);
    face(p,u,v,8.03,9.12,9.49,pine);
    face(p,u,v,7.99,9.1,9.19,trim);
    face(p,u,v,7.97,9.45,9.55,trim);
    slab(p,u,v,7.99,9.8,9.12,shadow);
    slab(p,u,v,8,9.8,9.54,pine);
    if(side){
      q(p(u,9.55,9.55),p(v,9.55,9.55),p(v,10.48,3.2),p(u,10.48,3.2),0x858a75);
      face(p,u,v,3.16,10.29,10.55,0xe9e3c9);
      face(p,u,v,3.13,10.25,10.31,dark);
      face(p,u,v,3.1,9.64,9.71,trim);
      for(let j=0;j<9;j++) {
        const a=u+(v-u)*j/9,b=u+(v-u)*(j+1)/9;
        rod(p(a,j%2?9.67:10.33,3.17),p(b,j%2?10.33:9.67,3.17),.031,trim)
      }
      rod(p(u,9.64,3.18),p(u,9.17,8.4),.054,steel);
      rod(p(u,10.42,3.18),p(u,9.61,9.51),.068,steel);
      for(let j=0;j<7;j++) {
        const a=j*.76;
        rod(p(u,j%2?10.42-a*.13:9.64-a*.09,3.18+a),p(u,j%2?9.64-(a+.76)*.09:10.42-(a+.76)*.13,3.94+a),.038,steel)
      }
      flood(p,(u+v)/2,9.55,3,.99)
    }
  }
  function suite(p,u,v) {
    const unit=(v-u)/4.3;
    block(p,u-.06*unit,u+.06*unit,7.81,8.05,6.93,9.15,steel);
    for(let i=0;i<5;i++){
      const a=u+(v-u)*i/5,b=u+(v-u)*(i+1)/5;
      face(p,a,b-.06*unit,9.21,7.03,8.73,pick([0x3a504a,0x2d4444,0x223732,0x35433d,0x284046]));
      face(p,a,b-.06*unit,9.20,8.09,8.17,0x20342e);
      if(rand()<.37)lit.quad(p(a+.09*unit,8.54,9.17),p(b-.12*unit,8.54,9.17),p(b-.12*unit,8.61,9.17),p(a+.09*unit,8.61,9.17),0xd4ae7b)
    }
    for(let j=0;j<3;j++)rod(p(u,7.04+j*.21,7.71),p(v,7.04+j*.21,7.71),.024,steel)
  }
  function seat(p,u,y,d,scale=1,box=false){
    const empty=rand()<(box ? .29:.088);
    const seatColor=pick([forest,forest,dark,pine,0x1f5346]);
    const P=(x,h,t)=>p(u+x*scale,y+h,d+t);
    if(empty){
      q(P(-.24,.14,.2),P(.24,.14,.2),P(.23,.84,.27),P(-.23,.84,.27),seatColor);
      q(P(-.23,.84,.27),P(.23,.84,.27),P(.19,.893,.27),P(-.19,.893,.27),pine);
      q(P(-.22,.39,-.14),P(.22,.39,-.14),P(.22,.39,.18),P(-.22,.39,.18),pine);
      return
    }
    const size=.913+rand()*.14;
    const [x,_,z]=p(u,y,d);
    const a=(rand()-.5)*.26;
    const H=Math.min(1.30*size,box?1.4:6.21-y);
    const sh=((box ? .45:.79)+rand()*.18)*Math.max(.56,1.18-d*.095);
    humans.place(x,y,z,H,a,sh,box)
  }
  function aisle(p,u){
    for(let i=0;i<20;i++){
      const a=.18+i*step/2,y=base+i*rise/2+.022;
      face(p,u-.57,u+.57,a,y-rise/2,y,0x687566);
      slab(p,u-.57,u+.57,a,a+step/2,y,0xa2a189);
      face(p,u-.57,u+.57,a-.003,y-.043,y,0xd3cbb4)
    }
    for(const s of [-1,1]){
      const a=u+s*.524;
      const pt=(t,h)=>p(a,base+t*rise+h,.31+t*step);
      rod(pt(0,.89),pt(9.4,.89),.03,trim);
      rod(pt(0,.49),pt(9.4,.49),.02,steel);
      for(let i=0;i<=9;i+=1)rod(pt(i,0),pt(i,.89),.023,steel)
    }
  }
  for(const s of [0,-1,1,2]){
    const p=flat(s),side=Math.abs(s)===1;
    bank=side?0:s===2?1:-1
    const u=side?-19.8:-10.7,v=-u;
    const n=side?9:5,interval=(v-u)/n;
    for(let i=0;i<n;i++) {
      const a=u+i*interval, b=a+interval;
      section(p,a,b,side);
      suite(p,a,b);
      for(let j=0;j<7;j++)seat(p,a+(j+.5)*interval/7,6.97,8.29,1,true);
      if(!side){flag(p,a+interval/2,9.48,8.36,i);flood(p,a+interval/2,9.30,7.76,1.28)}
      if((side?i%2===0:i===2))shrubs(p,a+.12,b-.12,6.94,7.39)
    }
    const aisles=side?[-15.2,-7.4,.3,8.1,15.1].map(x=>s*x):[-6.29,6.29];
    for(const x of aisles)aisle(p,x);
    const count=side?67:36;
    for(let i=0;i<10;i++)for(let j=0;j<count;j++){
      const x=u+(j+.33+.31*(i%2))*(v-u)/count;
      if(aisles.some(a=>Math.abs(a-x)<.785))continue;
      seat(p,x,base+i*rise,.64+i*step)
    }
    // Padded perimeter wall, handrails, seat access and flower boxes.
    block(p,u,v,0,.2,-.06,2.55,dark);
    const panels=side?23:13;
    for(let i=0;i<panels;i++){
      const a=u+i*(v-u)/panels,b=u+(i+1)*(v-u)/panels;
      const k=pick([0x164431,0x174633,0x184732,0x184632]);
      const panel=(h,H,s,t)=>q(p(a+.008,h,-.011),p(b-.008,h,-.011),p(b-.008,H,-.011),p(a+.008,H,-.011),k,undefined,t,s);
      panel(.08,.43,.45,1);panel(.43,2.20,1,1.15);panel(2.20,2.436,1.15,.65);
      face(p,b-.025,b-.009,-.012,.08,2.436,pine)
    }
    block(p,u,v,-.045,.25,2.43,2.54,forest,pine);
    face(p,u,v,-.051,2.51,2.537,brass);
    face(p,u,v,-.023,0,.12,shadow);
    if(!side) {
      sign(p,0,1.3,-.045,bank>0?5.95:4.98);
      if(bank>0){
        for(const b of [-1,1]){
          shrubs(p,b*6.41-1.55,b*6.41+1.55,2.56,-.142)
          sign(p,b*8.84,1.29,-.046,1.04,true)
        }
      }
      shrubs(p,-10.65,-9.22,2.55,-.145);
      shrubs(p,9.22,10.65,2.55,-.145);
      shrubs(p,-3.55,3.55,2.56,-.137);
      for(const a of [5.65,7.2])block(p,a-.025,a+.025,-.04,.08,.05,2.25,dark);
      block(p,5.65,7.2,-.038,.08,2.22,2.28,dark);
      block(p,5.78,5.84,-.068,0,1.01,1.24,brass)
    }else {
      for(const z of [-14.2,-5.8,5.8,14.2]){
        const a=s*z;
        shrubs(p,a-1.84,a+1.84,2.55,-.183);
        sign(p,a+(Math.abs(z)===5.8?s*(z>0?-1.41:1.39):0),1.29,-.041,1.03,true);
      }
      for(const z of [-10,0,10]) {
        const a=s*z;
        block(p,a-.85,a+.85,-.028,.05,.12,2.3,shadow);
        for(const b of [a-.84,a+.014]) {
          face(p,b,b+.825,-.032,.14,2.26,dark);
          face(p,b+.073,b+.75,-.034,.26,2.17,0x143e2e)
        }
        for(const t of [-.081,.081])block(p,a+t-.018,a+t+.018,-.097,-.04,.98,1.25,brass)
      }
      for(const z of [-17.9,-10,0,10,17.9]){
        const a=s*z;
        for(let i=0;i<4;i++){
          const H=2.59+.121*i;
          rod(p(a-1.45,H,.1),p(a+1.45,H,.1),.021,steel)
        }
        for(const x of [a-1.45,a,a+1.45])rod(p(x,2.54,.1),p(x,2.97,.1),.031,steel)
      }
    }
  }
  for(const end of [-1,1])for(const s of [-1,1]){
    bank=end;
    const p=bend(s,end), arc=Math.PI/2;
    for(let i=0;i<14;i++)section(p,arc*i/14,arc*(i+1)/14,false);
    for(let i=0;i<4;i++)suite(p,i*arc/4,(i+1)*arc/4);
    for(let i=0;i<11;i++){
      const d=i===10?8.29:.64+i*step, n=Math.max(1,Math.floor(d*arc/.604));
      for(let j=0;j<n;j++)seat(p,(j+.5)*arc/n,i===10?6.97:base+i*rise,d,1/d,i===10)
    }
  }
  arch.submit(true);labels.submit();lit.submit();halos.submit().renderOrder=2;
  humans.submit()
  const flags=wind.submit(),clock={value:0}
  flags.material.onBeforeCompile=shader=>{
    cutaway(shader)
    shader.uniforms.stadiumTime=clock
    shader.vertexShader='uniform float stadiumTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float f=mod(position.x*(bank>0.?-1.:1.)+8.561,4.28);
      float ripple=sin(f*7.-stadiumTime*3.6+position.x+.29*sin(stadiumTime*1.72));
      float swell=sin(stadiumTime*1.26+position.x*.42);
      transformed.y+=f*(ripple*.046+.028*swell);
      transformed.z+=f*(ripple*.119+.049*swell);
    `)
  }
  flags.material.customProgramCacheKey=()=>'court-flags'
  group.animate=(time,dt,ball,excitement=0,phase='ready',winner=0)=>{
    clock.value=time
    humans.animate(time,dt,ball,excitement,phase,winner)
  }
  return group
}
