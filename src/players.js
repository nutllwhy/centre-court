import { makeMotion } from './motion.js'
import * as THREE from 'three';

const V = (x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const UP=V(0,1), FORWARD=V(0,0,-1), AXIS=V(1), M=Math;
const clamp=(v,l=0,h=1)=>M.max(l,M.min(h,v));
const smooth=(l,h,v)=>{ const t=clamp((v-l)/(h-l)); return t*t*(3-2*t); };
const lerp=(a,b,t)=>a+(b-a)*t;

const fabric=0xf9faff, shade=0xc6d0d3, rib=0xe8eef3, sock=0xfdfdf8,
      green=0x06483f, purple=0x544080, trim=0xa8d24f, black=0x192026;

// All the details of a rigid body segment are batched into one indexed geometry.
function sculpt(parent, material, name, build) {
  const xyz=[], rgb=[], indices=[];
  const color=new THREE.Color();
  function vertex(x,y,z,c,d=1) {
    xyz.push(x,y,z);
    color.set(c);
    rgb.push(color.r*d,color.g*d,color.b*d);
  }
  // Horizontal cross sections [y, lateral radius, depth radius, forward offset, lateral offset].
  function rings(c,sections,n=16,wrinkle=0) {
    let base=xyz.length/3;
    for(let i=0;i<sections.length;i++) {
      const [y,a,b=a,z=0,x=0]=sections[i];
      for(let j=0;j<n;j++){
        const t=2*M.PI*j/n;
        let f=1+wrinkle*M.sin(7*t+2*y)*M.cos(5*t-12*y);
        vertex(x+M.cos(t)*a*f,y,z+M.sin(t)*b*f,c,1+(f-1)*1.6);
        if(i) {
          const p=base+(i-1)*n+j,q=base+(i-1)*n+(j+1)%n;
          indices.push(p,p+n,q,q,p+n,q+n);
        }
      }
    }
    let top=base+n*(sections.length-1);
    for(let i=2;i<n;i++)indices.push(base,base+i-1,base+i,top,top+i,top+i-1);
  }
  function egg(c,x,y,z,a,b,d,n=10,m=7) {
    const r=[];
    for(let i=0;i<=m;i++){
      const t=M.PI*(i/m-.5), k=M.max(.001,M.cos(t));
      r.push([y+b*M.sin(t),a*k,d*k,z,x]);
    }
    rings(c,r,n);
  }
  function rod(c,start,end,r,R=r,n=7) {
    const p=V(...start),q=V(...end),u=q.clone().sub(p).normalize();
    const a=u.clone().cross(M.abs(u.z)<.92?FORWARD:AXIS).normalize();
    const b=u.clone().cross(a), base=xyz.length/3;
    for(let j=0;j<n;j++){
      const t=2*M.PI*j/n;
      const h=a.clone().multiplyScalar(M.cos(t)).addScaledVector(b,M.sin(t));
      vertex(p.x+h.x*r,p.y+h.y*r,p.z+h.z*r,c);
      vertex(q.x+h.x*R,q.y+h.y*R,q.z+h.z*R,c);
      const i=base+j*2, k=base+((j+1)%n)*2;
      indices.push(i,k,i+1,i+1,k,k+1);
    }
    for(let j=2;j<n;j++)indices.push(base,base+2*j,base+2*j-2,base+1,base+2*j-1,base+2*j+1);
  }
  function panel(c,points) {
    const i=xyz.length/3;
    for(const p of points)vertex(...p,c);
    for(let j=2;j<points.length;j++)indices.push(i,i+j-1,i+j);
  }
  build({rings,egg,rod,panel});
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  g.setIndex(indices); g.computeVertexNormals();
  const mesh=new THREE.Mesh(g,material);
  mesh.name=name; mesh.castShadow=true; mesh.receiveShadow=false;
  parent.add(mesh);
  return mesh;
}

function racketMesh({rings,rod,egg}) {
  // Handle at the origin. The sweet spot is 47 cm beyond the hand.
  rings(black,[[-.122,.018],[-.108,.019],[-.1,.016],[.117,.016],[.14,.013]],8);
  for(let i=0;i<13;i++)rings(0x323940,[[-.1+i*.016,.0166],[-.097+i*.016,.0166]],8);
  rings(trim,[[.092,.017],[.106,.017]],8);
  for(const s of [-1,1]) {
    rod(black,[0,.115,0],[s*.072,.315,0],.012,.009);
    rod(trim,[s*.027,.19,0],[s*.058,.28,0],.011);
  }
  const a=.139,b=.178, y=.47;
  function edge(t) { return [M.sin(t)*a,y+M.cos(t)*b,0]; }
  for(let j=0;j<48;j++){
    const d=M.min(j,47-j);
    const c=d<4 || d===14 || d>20 ? black : d===4 || d===16 ? fabric : d<13 ? trim : green;
    rod(c,edge(j*M.PI/24),edge((j+1)*M.PI/24),.0112,.0112,8);
  }
  for(let j=-7;j<=7;j++){
    const x=j*a/8,h=b*M.sqrt(1-(x/a)**2);
    rod(0xdde7bf,[x,y-h,0],[x,y+h,0],.00128,.00128,4);
  }
  for(let j=-9;j<=9;j++){
    const z=j*b/10,h=a*M.sqrt(1-(z/b)**2);
    rod(0xeaeedd,[-h,y+z,0],[h,y+z,0],.00128,.00128,4);
  }
}

export function createPlayer(isPlayer) {
  const root=new THREE.Group();
  root.name=isPlayer?'Player':'Opponent';
  const mat=new THREE.MeshStandardMaterial({roughness:.87,vertexColors:true});
  const part=(name,draw)=>sculpt(root,mat,name,draw);
  const skin=isPlayer?0xc5835b:0xd99a6d, tan=isPlayer?0xb3724d:0xbc7654;
  const hair=isPlayer?0x392320:0x5c3523, locks=isPlayer?0x4f3327:0x6a4934;
  const stripe=isPlayer?green:purple, piping=isPlayer?purple:green;
  const shirt=part('Piqué polo',({rings,egg,rod,panel})=>{
    rings(fabric,[
      [.027,.179,.125],[.044,.182,.128,.002],[.059,.18,.124],[.075,.175,.122,-.004],
      [.09,.176,.119],[.14,.171,.117],[.205,.156,.104],[.26,.16,.105],
      [.35,.189,.118,-.003],[.41,.21,.132,-.005],[.458,.221,.132],
      [.49,.235,.112,.007],[.525,.224,.101,.01],[.55,.173,.09,.011],
      [.572,.103,.071,.007],[.574,.068,.06]
    ],32,.032);
    // Darts, collar, contrast placket and embroidered crest.
    for(let s of [-1,1]){
      rod(rib,[s*.158,.23,0],[s*.211,.418,0],.004);
      rod(stripe,[s*.109,.558,.06],[s*.193,.531,.066],.004);
      panel(rib,[[s*.015,.487,-.132],[s*.113,.534,-.079],[s*.097,.58,-.058],[s*.03,.566,-.085]]);
      rod(stripe,[s*.015,.49,-.132],[s*.108,.534,-.08],.004);
    }
    rings(rib,[[.556,.105,.09],[.583,.106,.088],[.60,.095,.08]],20);
    rings(stripe,[[.568,.107,.091],[.58,.107,.091]],20);
    rings(piping,[[.587,.104,.088],[.591,.102,.087]],20);
    rod(shade,[0,.424,-.141],[0,.53,-.109],.007);
    for(let i=0;i<3;i++)egg(sock,0,.442+i*.025,-.144+i*.005,.005,.005,.004);
    egg(stripe,-.118,.441,-.117,.017,.016,.004);
    rod(trim,[-.126,.434,-.122],[-.11,.449,-.122],.003);
    rod(sock,[-.11,.434,-.122],[-.126,.449,-.122],.003);
    rod(stripe,[-.018,.524,.111],[.018,.524,.111],.004);
    rod(piping,[-.012,.515,.113],[.012,.515,.113],.003);
    rings(skin,[[.558,.075,.073],[.613,.059,.059],[.69,.065,.066,-.013]],14);
  });
  const waist=part('Shorts',({rings})=>{
    rings(fabric,[[-.079,.141,.083,.012],[-.048,.172,.112,.01],[.004,.174,.119,.005],[.059,.16,.11],[.084,.153,.106]],24,.035);
    rings(rib,[[.041,.168,.114],[.075,.159,.113]],20);
  });

  const head=part('Head',({rings,egg,rod})=>{
    rings(skin,[
      [-.122,.04,.041,-.051],[-.11,.057,.063,-.039],[-.075,.076,.083,-.021],
      [-.035,.086,.091,-.012],[.014,.087,.094,-.007],[.05,.084,.093,-.002],
      [.095,.068,.08],[.126,.039,.049],[.133,.004,.009]
    ],18);
    for(const s of [-1,1]) {
      egg(tan,.085*s,-.024,-.001,.016,.03,.018);
      egg(skin,.088*s,-.022,-.002,.014,.027,.018);
      rod(hair,[s*.017,.011,-.101],[s*.055,.017,-.083],.005,.004);
      egg(black,.035*s,-.004,-.096,.009,.005,.004);
      egg(0x6e4133,.038*s,-.004,-.097,.004,.004,.003);
    }
    rod(tan,[0,.003,-.099],[0,-.043,-.111],.005,.011);
    rod(0x834e3c,[-.025,-.068,-.104],[.025,-.068,-.104],.0035);
    rings(hair,[[-.084,.051,.029,.052],[-.058,.078,.046,.047],[-.013,.089,.064,.036],[.026,.094,.093,.008],[.067,.087,.085,.001],[.111,.065,.064],[.136,.025,.03]],20);
    for(let i=0;i<12;i++){
      let u=(i-5.5)*.23;
      egg(i%3===1?locks:hair,.075*M.sin(u),-.045+.025*M.abs(u)+.01*M.sin(3*i),.082*M.cos(u),.02,.042,.021,8,5);
    }
    if(isPlayer) {
      egg(hair,0,.078,.005,.095,.069,.109,17,10);
      for(let i=0;i<19;i++){
        let u=i*2.4,k=.088*M.sqrt(i/19);
        egg(i%5===1?locks:hair,k*M.sin(u),.113-.039*i/19,.009+k*M.cos(u),.026,.029+.009*M.sin(i),.038,9,6);
      }
      rings(fabric,[[.014,.095,.109,.004],[.021,.098,.112,.004],[.052,.096,.11,.004],[.058,.094,.108,.004]],28);
      rings(stripe,[[.022,.0985,.1126,.004],[.027,.0985,.1126,.004]],28);
      egg(sock,-.03,.03,.11,.019,.018,.014);
      rod(fabric,[-.033,.023,.114],[-.075,-.025,.12],.011,.008);
      rod(fabric,[-.026,.021,.114],[-.019,-.034,.14],.012,.007);
    } else {
      egg(rib,0,.027,-.099,.102,.014,.086);
      egg(green,0,.02,-.101,.101,.009,.084);
      rings(sock,[[.014,.1,.112],[.056,.099,.11],[.092,.088,.094],[.123,.061,.066],[.138,.015,.016]],20);
      egg(sock,0,.137,0,.012,.007,.012);
      egg(stripe,0,.066,-.107,.015,.012,.004);
    }
  });

  const sides=[-1,1].map(s=>{
    const thigh=part('Thigh',({rings,egg,rod})=>{
      rings(skin,[[0,.09,.091],[.125,.096,.098],[.30,.074,.083],[.403,.059,.059],[.445,.055,.058]],14);
      egg(skin,0,.441,0,.056,.063,.059);
      rings(fabric,[[-.035,.086,.113],[.018,.094,.122],[.14,.1,.116],[.225,.097,.11],[.255,.1,.11]],18,.04);
      rings(rib,[[.242,.102,.112],[.254,.102,.112]],18);
      rings(stripe,[[.231,.101,.112],[.237,.102,.112]],18);
      for(let d of [-1,1])rod(stripe,[d*.094,.05,0],[d*.101,.227,0],.0045);
    });
    const shin=part('Calf',({rings})=>{
      rings(skin,[[0,.053,.051],[.057,.055,.06],[.139,.064,.076],[.199,.058,.064],[.31,.037,.042],[.446,.031,.035]],14);
      rings(sock,[[.254,.051,.057],[.277,.047,.052],[.35,.04,.043],[.404,.042,.046],[.462,.042,.042]],14);
      rings(stripe,[[.263,.051,.057],[.28,.049,.054]],14);
      rings(piping,[[.287,.047,.053],[.294,.047,.052]],14);
    });
    const shoe=part('Grass court shoes',({rings,egg,rod})=>{
      rings(0x928974,[[-.101,.054,.132,-.066],[-.093,.061,.148,-.065]],18);
      rings(sock,[[-.093,.061,.148,-.065],[-.074,.062,.148,-.065],[-.061,.061,.143,-.065]],18);
      rings(rib,[[-.062,.06,.143,-.065],[-.046,.059,.139,-.062],[-.03,.058,.12,-.05],[.014,.052,.084,-.014],[.026,.051,.07,-.006]],18);
      egg(stripe,0,-.024,.065,.035,.029,.011);
      rod(stripe,[-.043,-.061,.034],[.043,-.061,.034],.009);
      for(let d of [-1,1]){
        rod(stripe,[d*.056,-.047,-.102],[d*.054,-.022,-.013],.009,.004);
        rod(piping,[d*.054,-.057,-.083],[d*.054,-.04,-.016],.004);
      }
      for(let i=0;i<4;i++)
        rod(sock,[-.027,.02-i*.011,-.056-i*.025],[.027,.016-i*.011,-.064-i*.025],.004);
    });
    const arm=part('Sleeve and upper arm',({rings,egg})=>{
      rings(skin,[[.074,.067],[.158,.06],[.187,.057],[.204,.057],[.245,.048],[.272,.041],[.31,.039]],16);
      egg(skin,0,.308,0,.041,.044,.041);
      rings(fabric,[[-.063,.035],[-.048,.064],[0,.083],[.075,.083],[.148,.076],[.169,.078]],16,.033);
      rings(stripe,[[.146,.078],[.158,.08]],16);
      rings(piping,[[.14,.078],[.144,.078]],16);
    });
    const fore=part('Forearm and sweatband',({rings})=>{
      rings(skin,[[-.017,.039],[.033,.046],[.065,.047],[.096,.043],[.168,.036],[.219,.029],[.261,.0275],[.293,.031],[.309,.029]],16);
      rings(s===1?stripe:sock,[[.17,.041],[.181,.043],[.232,.039],[.237,.036]],16);
      rings(s===1?sock:stripe,[[.195,.042],[.207,.042]],16);
    });
    const hand=part('Hand',({rings,egg,rod})=>{
      if(s===1){
        // The racket handle passes through the palm. Four offset curled
        // fingers cross the grip, with the thumb opposing the index.
        egg(skin,.014,-.004,.009,.032,.053,.036,12,8)
        egg(skin,-.009,-.023,.013,.024,.028,.029,10,7)
        for(let i=0;i<4;i++){
          const y=-.034+i*.021, r=.0108+(i===3?.001:.0002)
          rod(skin,[.03,y-.003,.009],[.026,y,-.018],.013,.012,9)
          rod(skin,[.026,y,-.018],[-.002,y+.005,-.026],.012,r,9)
          rod(skin,[-.002,y+.005,-.026],[-.023,y+.012,-.012],r,.009,9)
          egg(skin,.025,y,-.017,.012,.011,.011)
        }
        rod(skin,[-.004,-.026,.029],[-.028,.011,.013],.018,.013,9)
        rod(skin,[-.028,.011,.013],[-.024,.037,-.011],.014,.011,9)
        egg(skin,-.023,.037,-.011,.011,.011,.012)
      }else{
        // Relaxed open hand. +Y points away from the wrist, +Z is palm side.
        rings(skin,[[-.044,.024,.021],[-.019,.035,.021],[.007,.041,.019],[.032,.041,.016],[.044,.034,.014]],14)
        for(let i=0;i<4;i++){
          const x=(i-1.5)*.019, y=[.089,.108,.113,.104][i]
          rod(skin,[x,.032,0],[x*1.12,y-.026,.006],.0113,.0096,8)
          rod(skin,[x*1.12,y-.026,.006],[x*1.13,y,.020],.0096,.008,8)
          egg(skin,x*1.13,y,.020,.008,.009,.008,8,5)
        }
        rod(skin,[.018,-.02,.006],[.046,.008,.015],.018,.014,8)
        rod(skin,[.046,.008,.015],[.061,.043,.026],.014,.01,8)
        egg(skin,.061,.043,.026,.01,.011,.011,8,5)
      }
    });
    return {s,thigh,shin,shoe,arm,fore,hand};
  });
  const racket=part('Racket',racketMesh);
  const leftHand=sides[0].hand.position;
  const update=makeMotion({sides,shirt,waist,head,racket,isPlayer})
  update({phase:'ready',reset:true})
  return {root,update,leftHand,racket}
}
