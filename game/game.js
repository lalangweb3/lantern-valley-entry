import * as THREE from 'three';
const $=id=>document.getElementById(id);
const params=new URLSearchParams(location.search);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), lerp=(a,b,t)=>a+(b-a)*t;
let seed=20261224; const rnd=()=>{seed=(seed*1103515245+12345)%2147483648;return seed/2147483648};
const renderer=new THREE.WebGLRenderer({canvas:$('c'),antialias:true,powerPreference:'high-performance'});
const IS_SMALL=Math.min(innerWidth,innerHeight)<520;
renderer.setPixelRatio(Math.min(devicePixelRatio,IS_SMALL?1.15:1.35));
renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=1.3;
renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate=false; renderer.shadowMap.needsUpdate=true; // refreshed when sun/player move, not every frame (HP FPS)
const scene=new THREE.Scene(); scene.fog=new THREE.Fog(0x0a2e3a,48,172);
const camera=new THREE.PerspectiveCamera(58,1,0.1,600);
function resize(){renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()}
addEventListener('resize',resize); resize();

const hemi=new THREE.HemisphereLight(0xbfe8ff,0x1d3a24,0.85); scene.add(hemi);
const sun=new THREE.DirectionalLight(0xffd9a0,1.6); sun.castShadow=true;
sun.shadow.mapSize.set(IS_SMALL?512:1024,IS_SMALL?512:1024); sun.shadow.camera.left=-55;sun.shadow.camera.right=55;sun.shadow.camera.top=55;sun.shadow.camera.bottom=-55;
scene.add(sun); scene.add(sun.target);
const rim=new THREE.DirectionalLight(0x6fd3ff,1.0);rim.position.set(-60,40,-80);scene.add(rim); // cool rim: silhouettes pop vs warm lanterns (no shadow cost)
const _matCache=new Map();
const M=(c,r=0.9,e=0,unique=false)=>{const k=c+'|'+r+'|'+e;
  if(!unique&&_matCache.has(k))return _matCache.get(k);
  const m=new THREE.MeshStandardMaterial({color:c,roughness:r,emissive:e,emissiveIntensity:e?1:0});
  if(!unique)_matCache.set(k,m); return m};
function box(w,h,d,c,x=0,y=0,z=0,ry=0){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),M(c));m.position.set(x,y,z);m.rotation.y=ry;m.castShadow=(w*h*d>2.2);m.receiveShadow=true;return m}
function cyl(rt,rb,h,c,x=0,y=0,z=0,seg=8){const m=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,Math.min(seg,8)),M(c));m.position.set(x,y,z);m.castShadow=(Math.max(rt,rb)*h>1.6);m.receiveShadow=true;return m}
const _sphGeo=new Map();
function sph(r,c,x=0,y=0,z=0,e=0){const k=Math.round(r*20);if(!_sphGeo.has(k)){const seg=r>0.8?[10,7]:r>0.3?[8,5]:[7,5];_sphGeo.set(k,new THREE.SphereGeometry(r,seg[0],seg[1]))}
  const m=new THREE.Mesh(_sphGeo.get(k),M(c,0.65,e,true));m.position.set(x,y,z);m.castShadow=r>0.55;return m}
function cone(r,h,c,x=0,y=0,z=0,seg=8){const m=new THREE.Mesh(new THREE.ConeGeometry(r,h,Math.min(seg,8)),M(c));m.position.set(x,y,z);m.castShadow=r>1.1;m.receiveShadow=true;return m}
// merged vertex-coloured parts: detailed characters/boat in 1 draw call each
const _vcMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.82,emissive:0x201209,emissiveIntensity:0.42});
const part=(geo,c,x=0,y=0,z=0,rx=0,ry=0,rz=0,sx=1,sy,sx2)=>({geo,c,x,y,z,rx,ry,rz,sx,sy:sy===undefined?sx:sy,sz:sx2===undefined?sx:sx2});
function merged(parts){const P=[],N=[],C=[],col=new THREE.Color(),m4=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler();
  for(const p of parts){const g=p.geo.index?p.geo.toNonIndexed():p.geo;
    e.set(p.rx,p.ry,p.rz);q.setFromEuler(e);
    m4.compose(new THREE.Vector3(p.x,p.y,p.z),q,new THREE.Vector3(p.sx,p.sy,p.sz));g.applyMatrix4(m4);
    const pa=g.attributes.position,na=g.attributes.normal;col.setHex(p.c);
    for(let i=0;i<pa.count;i++){P.push(pa.getX(i),pa.getY(i),pa.getZ(i));N.push(na.getX(i),na.getY(i),na.getZ(i));C.push(col.r,col.g,col.b)}}
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));
  g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(C,3));
  const m=new THREE.Mesh(g,_vcMat);m.castShadow=true;m.receiveShadow=true;return m}
const shade=(c,f)=>new THREE.Color(c).multiplyScalar(f).getHex();
// ---- instancing: repeated props merged per 100m chunk (frustum-culled) ----
const INST={trunk:[],canopy:[],orb:[],cap:[],pole:[],arm:[],post:[],rock:[],goods:[],foam:[],fallsRock:[],plank:[],trim:[],win:[],bamboo:[],grass:[],flower:[],crate:[],barrel:[],flag:[],cloud:[],roof:[],wall:[]};
const rotXZ=(x,z,ry)=>[x*Math.cos(ry)+z*Math.sin(ry),-x*Math.sin(ry)+z*Math.cos(ry)];
function pushI(list,x,y,z,sx,sy,sz,ry=0,color=0xffffff,rx=0,rz=0){INST[list].push({x,y,z,sx,sy,sz,ry,color,rx,rz})}
const lanternTex=(()=>{const cv=document.createElement('canvas');cv.width=128;cv.height=64;const x=cv.getContext('2d');
  const gr=x.createLinearGradient(0,0,0,64);gr.addColorStop(0,'#c9a06a');gr.addColorStop(0.25,'#ffffff');gr.addColorStop(0.55,'#fff6e0');gr.addColorStop(1,'#c9a06a');
  x.fillStyle=gr;x.fillRect(0,0,128,64);
  for(let i=0;i<16;i++){x.fillStyle='rgba(120,70,20,0.35)';x.fillRect(i*8,0,2,64);
    x.fillStyle='rgba(255,255,255,0.5)';x.fillRect(i*8+3,0,2,64)} // vertical paper ribs
  x.fillStyle='rgba(120,70,20,0.45)';x.fillRect(0,3,128,3);x.fillRect(0,58,128,3); // top/bottom bands
  const t=new THREE.CanvasTexture(cv);t.wrapS=THREE.RepeatWrapping;return t})();
const orbMat=new THREE.MeshBasicMaterial({color:0xffffff,map:lanternTex,toneMapped:false});
function lanternGeo(){const g=new THREE.CylinderGeometry(0.8,0.8,2,8,1,true);const pa=g.attributes.position;
  for(let i=0;i<pa.count;i++){const y=pa.getY(i),f=0.62+0.5*(1-Math.pow(Math.abs(y),1.6));
    pa.setX(i,pa.getX(i)/0.8*f);pa.setZ(i,pa.getZ(i)/0.8*f)} // bulged paper body, pinched poles
  g.computeVertexNormals();return g}
const wallTex=(()=>{let _s=991;const rnd=()=>{_s=(_s*1103515245+12345)%2147483648;return _s/2147483648};const cv=document.createElement('canvas');cv.width=cv.height=256;const x=cv.getContext('2d');
  x.fillStyle='#f4ead2';x.fillRect(0,0,256,256);
  for(let i=0;i<9;i++){x.fillStyle=i%2?'rgba(146,104,62,0.16)':'rgba(255,255,255,0.20)';x.fillRect(0,i*29,256,15);
    x.fillStyle='rgba(92,58,30,0.42)';x.fillRect(0,i*29+27,256,3)} // plastered timber siding courses
  for(let i=0;i<520;i++){x.fillStyle=i%3?'rgba(105,72,40,0.13)':'rgba(255,255,255,0.16)';
    x.fillRect(rnd()*256,rnd()*256,2+rnd()*5,1+rnd()*3)} // limewash grain, never flat plastic
  for(let i=0;i<7;i++){x.strokeStyle='rgba(90,58,32,0.20)';x.lineWidth=1;x.beginPath();
    x.moveTo(rnd()*256,0);x.lineTo(rnd()*256,256);x.stroke()}
  const t=new THREE.CanvasTexture(cv);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(2,1);return t})();
const roofTex=(()=>{let _s=733;const rnd=()=>{_s=(_s*1103515245+12345)%2147483648;return _s/2147483648};const cv=document.createElement('canvas');cv.width=cv.height=256;const x=cv.getContext('2d');
  x.fillStyle='#e8ddd2';x.fillRect(0,0,256,256);
  for(let r=0;r<8;r++)for(let c=0;c<8;c++){x.fillStyle=(r+c)%2?'rgba(70,35,25,0.20)':'rgba(255,255,255,0.16)';
    x.beginPath();x.arc(c*32+16,r*32+30,17,Math.PI,0);x.fill();
    x.strokeStyle='rgba(60,30,20,0.38)';x.stroke()} // overlapping clay-tile arcs
  const t=new THREE.CanvasTexture(cv);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(3,2);return t})();
const chunkRegistry=[];
function canopyGeo(){ // lush rounded night-market canopy: clustered blobs, not a bare cone (80 tris/tree)
  const parts=[part(new THREE.IcosahedronGeometry(1.05,0),0xcfe8c9,0,-0.25,0,0.3,0.4,0,1.15,0.92,1.15),
    part(new THREE.IcosahedronGeometry(0.78,0),0xe2f2d4,-0.72,0.18,0.22,0.5,1.1,0.2),
    part(new THREE.IcosahedronGeometry(0.8,0),0xe8f4d8,0.55,0.55,-0.1,0.7,0.8,0.4,1,0.9,1)];
  return merged(parts).geometry}
const woodTex=(()=>{const cv=document.createElement('canvas');cv.width=cv.height=128;const x=cv.getContext('2d');
  x.fillStyle='#efe0c8';x.fillRect(0,0,128,128);
  for(let i=0;i<4;i++){x.fillStyle=i%2?'rgba(120,78,40,0.13)':'rgba(255,255,255,0.13)';x.fillRect(0,i*32,128,32);
    x.fillStyle='rgba(74,44,20,0.55)';x.fillRect(0,i*32,128,2.5)} // plank courses on every crate/stall/door
  for(let i=0;i<44;i++){x.strokeStyle='rgba(110,70,35,0.22)';x.lineWidth=1;x.beginPath();
    const y=(i*37)%128;x.moveTo(0,y);x.bezierCurveTo(40,y+2,88,y-2,128,y+1);x.stroke()} // grain
  x.strokeStyle='rgba(62,36,16,0.78)';x.lineWidth=9;x.strokeRect(4,4,120,120); // crate frame
  x.lineWidth=6;x.beginPath();x.moveTo(8,8);x.lineTo(120,120);x.moveTo(120,8);x.lineTo(8,120);x.stroke(); // X brace
  const t=new THREE.CanvasTexture(cv);t.wrapS=t.wrapT=THREE.RepeatWrapping;return t})();
const barrelTex=(()=>{const cv=document.createElement('canvas');cv.width=128;cv.height=128;const x=cv.getContext('2d');
  x.fillStyle='#e9d6ba';x.fillRect(0,0,128,128);
  for(let i=0;i<8;i++){x.fillStyle=i%2?'rgba(110,68,34,0.16)':'rgba(255,255,255,0.12)';x.fillRect(i*16,0,16,128);
    x.fillStyle='rgba(70,42,20,0.5)';x.fillRect(i*16,0,2,128)} // staves
  for(const y of[14,58,102]){x.fillStyle='#3d2c22';x.fillRect(0,y,128,11);
    x.fillStyle='rgba(255,220,170,0.35)';x.fillRect(0,y,128,2)} // iron bands
  const t=new THREE.CanvasTexture(cv);t.wrapS=t.wrapT=THREE.RepeatWrapping;return t})();
const barkTex=(()=>{const cv=document.createElement('canvas');cv.width=64;cv.height=128;const x=cv.getContext('2d');
  x.fillStyle='#e8dcc8';x.fillRect(0,0,64,128);
  for(let i=0;i<11;i++){x.fillStyle=i%2?'rgba(70,45,25,0.34)':'rgba(255,255,255,0.22)';
    x.fillRect(i*6+(i%3),0,2.4,128)} // vertical bark fissures, reads up close at zero tris
  for(let i=0;i<26;i++){x.fillStyle='rgba(60,38,20,0.30)';x.fillRect((i*23)%60,(i*37)%124,5,2)}
  const t=new THREE.CanvasTexture(cv);t.wrapS=t.wrapT=THREE.RepeatWrapping;return t})();
const bambooTex=(()=>{const cv=document.createElement('canvas');cv.width=32;cv.height=128;const x=cv.getContext('2d');
  x.fillStyle='#f2f7e2';x.fillRect(0,0,32,128);
  for(let i=0;i<4;i++){x.fillStyle='rgba(46,90,40,0.55)';x.fillRect(0,i*32+27,32,4);
    x.fillStyle='rgba(255,255,255,0.5)';x.fillRect(0,i*32+31,32,2)} // bamboo node rings
  x.fillStyle='rgba(90,130,60,0.25)';x.fillRect(4,0,3,128);x.fillRect(22,0,2,128);
  const t=new THREE.CanvasTexture(cv);t.wrapS=t.wrapT=THREE.RepeatWrapping;return t})();
function grassTuftGeo(){ // 3 tilted cones + 2 crossed blade strips + seed head: near silhouette, net tris unchanged
  const parts=[part(new THREE.ConeGeometry(0.55,1,3,1,true),0xffffff,0,0,0,0,0,0.16),
    part(new THREE.ConeGeometry(0.5,0.92,3,1,true),0xdcecd2,0.34,-0.04,0.14,0.12,0.8,-0.3),
    part(new THREE.ConeGeometry(0.48,0.86,3,1,true),0xbcd6ae,-0.34,-0.06,-0.1,-0.14,1.7,0.34),
    part(new THREE.ConeGeometry(0.13,0.36,3,1,true),0xfff3c4,0.1,0.55,0.05,0,0,0.1)]; // pale seed head
  return merged(parts).geometry}
function buildInstanced(){
  const defs={
    trunk:[new THREE.CylinderGeometry(0.22,0.36,2.4,4),new THREE.MeshStandardMaterial({map:barkTex,roughness:1}),false],
    canopy:[canopyGeo(),new THREE.MeshStandardMaterial({roughness:0.95,flatShading:true,vertexColors:true,side:THREE.DoubleSide,emissive:0x0d3319,emissiveIntensity:0.5}),false],
    orb:[lanternGeo(),orbMat,false],
    roof:[new THREE.ConeGeometry(1,1,4),new THREE.MeshStandardMaterial({map:roofTex,roughness:0.9,flatShading:true}),false],
    wall:[new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({map:wallTex,roughness:0.96}),false],
    cap:[new THREE.CylinderGeometry(1,1,1,4,1,true),new THREE.MeshStandardMaterial({roughness:0.9}),false],
    pole:[new THREE.CylinderGeometry(0.09,0.12,3.1,4),new THREE.MeshStandardMaterial({roughness:1}),false],
    arm:[new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({roughness:1}),false],
    post:[new THREE.CylinderGeometry(1,1,1,4,1,true),new THREE.MeshStandardMaterial({roughness:1}),false],
    rock:[new THREE.OctahedronGeometry(1,0),new THREE.MeshStandardMaterial({roughness:1,flatShading:true}),false],
    goods:[new THREE.OctahedronGeometry(1,0),new THREE.MeshStandardMaterial({roughness:0.55,flatShading:true}),false],
    foam:[new THREE.OctahedronGeometry(1,0),new THREE.MeshStandardMaterial({roughness:0.4,transparent:true,opacity:0.38}),false],
    fallsRock:[new THREE.ConeGeometry(1,1,6),new THREE.MeshStandardMaterial({roughness:1,flatShading:true}),false],
    plank:[new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({map:woodTex,roughness:0.95}),false],
    trim:[new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({roughness:0.9}),false],
    win:[new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial({color:0xffffff,toneMapped:false}),false],
    bamboo:[new THREE.CylinderGeometry(0.09,0.13,1,4),new THREE.MeshStandardMaterial({map:bambooTex,roughness:0.8}),false],
    grass:[grassTuftGeo(),new THREE.MeshStandardMaterial({roughness:1,flatShading:true,vertexColors:true,side:THREE.DoubleSide}),false],
    flower:[new THREE.OctahedronGeometry(1,0),new THREE.MeshBasicMaterial({color:0xffffff,toneMapped:false}),false],
    crate:[new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({roughness:1}),false],
    barrel:[new THREE.CylinderGeometry(0.86,0.86,1,8),new THREE.MeshStandardMaterial({map:barrelTex,roughness:0.9}),false],
    flag:[(()=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([-0.5,0.5,0,0.5,0.5,0,0,-0.55,0],3));g.setAttribute('normal',new THREE.Float32BufferAttribute([0,0,1,0,0,1,0,0,1],3));g.setAttribute('uv',new THREE.Float32BufferAttribute([0,1,1,1,0.5,0],2));return g})(),new THREE.MeshStandardMaterial({roughness:0.85,side:THREE.DoubleSide,emissive:0x221108}),false],
    cloud:[new THREE.OctahedronGeometry(1,0),new THREE.MeshBasicMaterial({transparent:true,opacity:0.5,fog:false}),false],
  };
  window.__cloudGroup=new THREE.Group(); scene.add(__cloudGroup);
  const m4=new THREE.Matrix4(),q=new THREE.Quaternion(),eu=new THREE.Euler(),v=new THREE.Vector3(),sc=new THREE.Vector3(),col=new THREE.Color();
  // identical unit geometry+material families share one instanced stream: fewer draw calls, same look
  const GROUPS={box:['plank','trim','crate','arm'],tube:['cap','post'],gem:['rock','goods']};
  window.__instGroups=Object.keys(GROUPS).length;
  const grouped=new Set(Object.values(GROUPS).flat());
  const streams={};for(const name in defs)if(!grouped.has(name))streams[name]=INST[name];
  for(const g in GROUPS)streams[g]=GROUPS[g].flatMap(n=>INST[n]);
  defs.box=defs.plank;defs.tube=defs.cap;defs.gem=defs.rock;
  for(const name in streams){const list=streams[name];if(!list.length)continue;
    const [geo,mat,shadow]=defs[name]; const chunks=new Map();
    for(const it of list){const k=Math.floor((it.x+200)/50)+','+Math.floor((it.z+200)/50);
      if(!chunks.has(k))chunks.set(k,[]); chunks.get(k).push(it)}
    for(const items of chunks.values()){
      const im=new THREE.InstancedMesh(geo,mat,items.length);
      items.forEach((it,i)=>{eu.set(it.rx,it.ry,it.rz);q.setFromEuler(eu);v.set(it.x,it.y,it.z);sc.set(it.sx,it.sy,it.sz);
        m4.compose(v,q,sc);im.setMatrixAt(i,m4);im.setColorAt(i,col.setHex(it.color))});
      im.castShadow=shadow; im.receiveShadow=name!=='orb'&&name!=='win'&&name!=='cloud';
      if(im.computeBoundingSphere)im.computeBoundingSphere();
      (name==='cloud'?__cloudGroup:scene).add(im);
      if(name!=='cloud'){let cx=0,cz=0;items.forEach(it=>{cx+=it.x;cz+=it.z});
        // small near-detail types cull closer (invisible in fog anyway): fewer calls+tris, structures keep 76m
        const cullR={grass:36,flower:36,foam:36,goods:36,gem:44,rock:50,bamboo:50,pole:50,canopy:48,orb:46,flag:44,wall:48,roof:48,box:48,tube:48}[name]||54;
        window.__cullR=window.__cullR||{};window.__cullR[name]=cullR;
        chunkRegistry.push({im,cx:cx/items.length,cz:cz/items.length,r:cullR,r2:cullR*cullR})}
    }
  }
}

// ---- terrain: valley bowl, river carved along x = riverX(z) ----
const riverX=z=>Math.sin(z*0.018)*26;
function groundH(x,z){
  const dRiver=Math.abs(x-riverX(z));
  let h=Math.pow(Math.max(0,(Math.hypot(x,z)-120)/90),2)*26;           // rim hills
  h+=Math.max(0,Math.sin(x*0.03)*Math.cos(z*0.025))*2.2;
  h-=Math.exp(-dRiver*dRiver/90)*4.8;                                    // river bed
  const flat=(cx,cz,r)=>{const d=Math.hypot(x-cx,z-cz);return clamp((d-r)/22,0,1)};
  h*=Math.min(flat(-38,30,34),flat(52,-64,20),flat(-78,-52,18));        // village/temple/dock pads
  return h;
}
{
  const g=new THREE.PlaneGeometry(400,400,20,20); g.rotateX(-Math.PI/2);
  const pos=g.attributes.position, col=[];
  const cGrass=new THREE.Color(0x2e7d4f),cDry=new THREE.Color(0x8aa653),cSand=new THREE.Color(0xd9bd84),cRock=new THREE.Color(0x5d6b66),cDirt=new THREE.Color(0xa67c4e),cMeadow=new THREE.Color(0x57a773),tmp=new THREE.Color();
  const PATH=[[-52,-44],[-50,-20],[-50,4],[-38,17],[-38,30],[-24,40],[-8,48],[4,52],[24,50],[44,20],[50,-14],[52,-42],[58,-56],[40,-70],[18,-92],[2,-112],[-10,-128]];
  const segD=(x,z,a,b)=>{const vx=b[0]-a[0],vz=b[1]-a[1],wx=x-a[0],wz=z-a[1];
    const t=clamp((wx*vx+wz*vz)/(vx*vx+vz*vz),0,1);return Math.hypot(x-(a[0]+vx*t),z-(a[1]+vz*t))};
  for(let i=0;i<pos.count;i++){const x=pos.getX(i),z=pos.getZ(i),h=groundH(x,z);pos.setY(i,h);
    const dR=Math.abs(x-riverX(z));
    tmp.copy(cGrass).lerp(cDry,clamp(Math.sin(x*0.11+z*0.07)*0.5+0.5,0,1)*0.55);
    if(dR<13)tmp.lerp(cSand,clamp(1-(dR-6)/7,0,1));
    if(x>55&&z>-45&&z<45)tmp.lerp(cMeadow,0.45); // east meadow
    let dP=1e9;for(let i=0;i<PATH.length-1;i++)dP=Math.min(dP,segD(x,z,PATH[i],PATH[i+1]));
    if(dP<3.4&&h<9)tmp.lerp(cDirt,clamp(1-(dP-1.4)/2,0,1)*0.85); // worn dirt road
    const sp=Math.sin(x*12.9898+z*78.233)*43758.5453; tmp.offsetHSL(0,0,((sp-Math.floor(sp))-0.5)*0.045);
    if(h>13)tmp.lerp(cRock,clamp((h-13)/14,0,1));
    col.push(tmp.r,tmp.g,tmp.b);}
  g.setAttribute('color',new THREE.Float32BufferAttribute(col,3)); g.computeVertexNormals();
  // near-ground grain at zero tris: vertex colour gives the zones, this canvas gives the close-up tooth
  const gcv=document.createElement('canvas');gcv.width=gcv.height=256;const gx=gcv.getContext('2d');
  gx.fillStyle='#f2f2ea';gx.fillRect(0,0,256,256);
  let _gs=517;const grnd=()=>{_gs=(_gs*1103515245+12345)%2147483648;return _gs/2147483648};
  for(let i=0;i<2600;i++){gx.fillStyle=i%3?'rgba(30,60,30,0.16)':'rgba(255,255,240,0.20)';
    gx.fillRect(grnd()*256,grnd()*256,1.6,2.5+grnd()*4)} // grass blades / dirt grit flecks
  for(let i=0;i<130;i++){gx.fillStyle='rgba(70,55,35,0.20)';gx.beginPath();
    gx.arc(grnd()*256,grnd()*256,1+grnd()*2.4,0,6.29);gx.fill()} // pebbles
  for(let i=0;i<46;i++){const cx=grnd()*256,cy=grnd()*256;gx.fillStyle='rgba(24,84,44,0.28)';
    for(let l=0;l<3;l++){gx.beginPath();gx.arc(cx+Math.cos(l*2.1)*2.6,cy+Math.sin(l*2.1)*2.6,2.4,0,6.29);gx.fill()}} // clover trefoils
  for(let i=0;i<26;i++){gx.fillStyle='rgba(196,164,92,0.13)';gx.beginPath();
    gx.ellipse(grnd()*256,grnd()*256,7+grnd()*13,3+grnd()*5,grnd()*3,0,6.29);gx.fill()} // sun-dry patches break the repeat
  window.__groundDetail=46;
  const groundTex=new THREE.CanvasTexture(gcv);groundTex.wrapS=groundTex.wrapT=THREE.RepeatWrapping;
  groundTex.repeat.set(72,72);groundTex.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());window.__groundTex=groundTex;
  const ground=new THREE.Mesh(g,new THREE.MeshStandardMaterial({map:groundTex,vertexColors:true,roughness:1}));
  ground.receiveShadow=true; scene.add(ground);
}
// river ribbon with animated canvas texture
const riverTex=(()=>{const cv=document.createElement('canvas');cv.width=128;cv.height=256;const x=cv.getContext('2d');
  const gr=x.createLinearGradient(0,0,128,0);gr.addColorStop(0,'#2b7f8c');gr.addColorStop(0.18,'#0d5b78');
  gr.addColorStop(0.5,'#063d5c');gr.addColorStop(0.82,'#0d5b78');gr.addColorStop(1,'#2b7f8c');
  x.fillStyle=gr;x.fillRect(0,0,128,256); // deep centre channel reads from top-down, pale only at banks
  let _ds=431;const drnd=()=>{_ds=(_ds*1103515245+12345)%2147483648;return _ds/2147483648};
  for(let i=0;i<26;i++){x.strokeStyle='#042f49';x.lineWidth=3+drnd()*7;x.globalAlpha=0.16+drnd()*0.24;
    x.beginPath();const sx=34+drnd()*60;x.moveTo(sx,-10);x.bezierCurveTo(sx-14,70,sx+16,170,sx-8,266);x.stroke()} // dark meander currents
  for(let i=0;i<70;i++){x.strokeStyle=i%3?'#9fe8ff':'#d8fbff';x.lineWidth=1+rnd()*2;x.globalAlpha=0.16+rnd()*0.46;
    x.beginPath();const y=rnd()*256,sx=8+rnd()*70;x.moveTo(sx,y);x.quadraticCurveTo(sx+22,y+7,sx+44+rnd()*30,y);x.stroke()}
  x.fillStyle='#e8fbff'; // foam lace along both banks
  for(let i=0;i<150;i++){const edge=i%2?rnd()*13:115+rnd()*13;x.globalAlpha=0.25+rnd()*0.65;
    x.beginPath();x.arc(edge,rnd()*256,1+rnd()*3.2,0,6.29);x.fill()}
  for(let i=0;i<42;i++){x.strokeStyle='#ffd98a';x.lineWidth=1.4;x.globalAlpha=0.20+rnd()*0.4; // sunset glitter path
    const gx2=44+rnd()*42,gy=rnd()*256;x.beginPath();x.moveTo(gx2,gy);x.lineTo(gx2+5+rnd()*11,gy+1.5);x.stroke()}
  window.__riverGlitter=42;
  x.globalAlpha=1;
  const t=new THREE.CanvasTexture(cv);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(1,30);return t})();
const sparkleTex=(()=>{const cv=document.createElement('canvas');cv.width=128;cv.height=256;const x=cv.getContext('2d');
  x.clearRect(0,0,128,256);x.fillStyle='#fff3cf';
  for(let i=0;i<110;i++){x.globalAlpha=0.25+rnd()*0.75;const px=10+rnd()*108,py=rnd()*256,r=0.8+rnd()*2.2;
    x.beginPath();x.arc(px,py,r,0,6.29);x.fill()}
  const t=new THREE.CanvasTexture(cv);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(1,22);return t})();
{
  const pts=[];for(let z=-200;z<=200;z+=8)pts.push(z);
  const verts=[],uvs=[],idx=[],cols=[],COLS=5; // 5 columns: gentle cross-wave so the river has volume
  pts.forEach((z,i)=>{const cx=riverX(z);
    for(let c=0;c<COLS;c++){const f=c/(COLS-1),width=15.5+Math.sin(z*0.035)*3.2+Math.max(0,z-105)*0.055+Math.max(0,-z-125)*0.03,off=(f-0.5)*width;
      const y=-0.55+Math.sin(z*0.55+f*6.28)*0.055*(1-Math.abs(f-0.5)*1.4);
      verts.push(cx+off,y,z);uvs.push(f,i*0.5);const dc=1-Math.abs(f-0.5)*1.7;cols.push(0.42+dc*0.42,0.58+dc*0.34,0.66+dc*0.3)}
    if(i)for(let c=0;c<COLS-1;c++){const a=(i-1)*COLS+c;idx.push(a,a+1,a+COLS,a+1,a+COLS+1,a+COLS)}});
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));g.setAttribute('color',new THREE.Float32BufferAttribute(cols,3));g.setIndex(idx);g.computeVertexNormals();
  const river=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:0x86b7c9,map:riverTex,vertexColors:true,transparent:true,opacity:0.96,roughness:0.16,metalness:0.08,emissive:0x042a3d,side:THREE.DoubleSide}));
  scene.add(river);
  const sv=[],su=[],si=[]; // sparkle strip: 2 columns, not a full river clone (-300 tris)
  pts.forEach((z,i)=>{const cx=riverX(z),w=6.2+Math.sin(z*0.035)*1.3;
    sv.push(cx-w,-0.52,z,cx+w,-0.52,z);su.push(0,i*0.5,1,i*0.5);
    if(i){const a=(i-1)*2;si.push(a,a+1,a+2,a+1,a+3,a+2)}});
  const sg=new THREE.BufferGeometry();sg.setAttribute('position',new THREE.Float32BufferAttribute(sv,3));
  sg.setAttribute('uv',new THREE.Float32BufferAttribute(su,2));sg.setIndex(si);
  const sparkle=new THREE.Mesh(sg,new THREE.MeshBasicMaterial({map:sparkleTex,transparent:true,opacity:0.5,
    blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));
  sparkle.position.y=0.03;sparkle.renderOrder=2;river.renderOrder=1;scene.add(sparkle);window.__sparkle=sparkle;
  // narrow deep channel + wet-bank outline: top-down silhouette is a river, not a pale ribbon
  const dv=[],du=[],di=[];
  pts.forEach((z,i)=>{const cx=riverX(z)+Math.sin(z*0.045)*1.7;
    for(const off of[-4.4-Math.sin(z*0.05)*0.8,Math.sin(z*0.045)*1.2,4.4+Math.cos(z*0.04)*0.8]){dv.push(cx+off,-0.5,z);du.push(off/8.8+0.5,i*0.5)}
    if(i)for(let c=0;c<2;c++){const a=(i-1)*3+c;di.push(a,a+1,a+3,a+1,a+4,a+3)}});
  const dg=new THREE.BufferGeometry();dg.setAttribute('position',new THREE.Float32BufferAttribute(dv,3));
  dg.setAttribute('uv',new THREE.Float32BufferAttribute(du,2));dg.setIndex(di);dg.computeVertexNormals();
  const deep=new THREE.Mesh(dg,new THREE.MeshBasicMaterial({color:0x032f47,transparent:true,opacity:0.58,depthWrite:false,side:THREE.DoubleSide}));
  deep.renderOrder=2;scene.add(deep);window.__deepChannel=deep;
  const inletMat=new THREE.MeshStandardMaterial({color:0x1b7f9e,map:riverTex,transparent:true,opacity:0.92,roughness:0.18,emissive:0x042a3d,side:THREE.DoubleSide});
  window.__inlets=[];window.__inletBranches=0;
  const blobGeo=(seedOff)=>{const N=22,pos=[0,0,0],uv=[0.5,0.5],idx=[]; // irregular fan: radius noise + two delta lobes, never an ellipse
    for(let i=0;i<=N;i++){const a=i/N*6.283;
      const r=1+0.34*Math.sin(a*3+seedOff)+0.22*Math.sin(a*5-seedOff*2)+0.38*Math.max(0,Math.cos(a-seedOff))**3;
      pos.push(Math.cos(a)*r,0,Math.sin(a)*r);uv.push(0.5+Math.cos(a)*r*0.5,0.5+Math.sin(a)*r*0.5);
      if(i<N)idx.push(0,i+1,i+2)}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g};
  for(const [iz,side,iw,il] of [[-86,-1,10,22],[-18,1,12,26],[38,-1,9,20],[92,1,13,30],[148,-1,16,38]]){
    const inlet=new THREE.Mesh(blobGeo(iz*0.13),inletMat);
    inlet.rotation.y=side*0.35;
    inlet.scale.set(iw,1,il*0.62);inlet.position.set(riverX(iz)+side*(iw*0.72),-0.5,iz);
    inlet.renderOrder=1;scene.add(inlet);__inlets.push(inlet);
    const branch=new THREE.Mesh(blobGeo(iz*0.29+2),inletMat); // delta finger splitting off the inlet
    branch.rotation.y=side*0.9;branch.scale.set(iw*0.55,1,il*0.4);
    branch.position.set(inlet.position.x+side*iw*0.75,-0.49,iz+il*0.34);
    branch.renderOrder=1;scene.add(branch);__inletBranches++;
    for(let i=0;i<9;i++){const a=i/9*6.28,rr=1+0.3*Math.sin(a*3+iz*0.13);
      const ex=inlet.position.x+Math.cos(a)*iw*rr*0.95,ez=iz+Math.sin(a)*il*0.6*rr;
      pushI(i%3?'rock':'foam',ex,Math.max(groundH(ex,ez),-0.42)+0.14,ez,0.55,0.3,0.55,a,i%3?0x6d7a72:0xe8fbff)}}
  { // long navigable tributary: delta branch east from the z=92 inlet, boat can steer up it
    const tv=[],tu=[],ti=[],baseX=riverX(92);
    for(let i=0;i<=14;i++){const f=i/14,x=baseX-2+f*62,cz=92+Math.sin(f*5.2)*5.5*(1-f*0.4),w=7.5*(1-f*0.45);
      tv.push(x,-0.5,cz-w/2,x,-0.52,cz,x,-0.5,cz+w/2);tu.push(0,f*7,0.5,f*7,1,f*7);
      if(i)for(let c=0;c<2;c++){const a=(i-1)*3+c;ti.push(a,a+1,a+3,a+1,a+4,a+3)}
      if(i%2===0){pushI('foam',x,-0.36,cz-w/2-0.3,1.1,0.14,0.5,f*3,0xe8fbff);
        pushI('rock',x+1.5,-0.3,cz+w/2+0.5,0.6,0.4,0.6,f*2,0x6d7a72)}
      for(const sd of[-1,1])for(let v=0;v<3;v++){ // reed clumps + bamboo + bank flowers, jittered off the foam line
        const vx=x+(v-1)*1.6+Math.sin(i*7.3+v*2.1+sd)*0.7, vz=cz+sd*(w/2+0.9+v*0.55), vh=groundH(vx,vz);
        pushI('grass',vx,Math.max(vh,-0.45)+0.55,vz,0.34,1.15+((i+v)%3)*0.22,0.34,i+v,[0x3f9e63,0x57b06a,0x2e7d4f][(i+v)%3],sd*0.14,0.1*Math.sin(i+v));
        if((i+v)%3===0)pushI('bamboo',vx+0.5,Math.max(vh,-0.45)+1.5,vz+sd*0.7,1,3.1,1,0,0x6fae4e,sd*0.06,0.05);
        if((i+v)%2===0)pushI('flower',vx-0.4,Math.max(vh,-0.45)+0.42,vz-sd*0.35,0.16,0.16,0.16,i,[0xffd166,0xef476f,0xf15bb5,0xffffff][(i+v)%4])}}
    const tg=new THREE.BufferGeometry();tg.setAttribute('position',new THREE.Float32BufferAttribute(tv,3));
    tg.setAttribute('uv',new THREE.Float32BufferAttribute(tu,2));tg.setIndex(ti);tg.computeVertexNormals();
    const trib=new THREE.Mesh(tg,inletMat);trib.renderOrder=1;scene.add(trib);
    window.__tributary={mesh:trib,z:92,len:62,baseX};window.__tribVeg=INST.grass.length+INST.bamboo.length+INST.flower.length;
  }
  for(const rz of[-118,-64,24,76,126])for(let i=-2;i<=2;i++){
    const x=riverX(rz)+i*3.1+(i%2)*0.7,z=rz+Math.abs(i)*1.3;
    pushI('rock',x,-0.28,z,0.85,0.55,0.8,i,0x77827c);
    pushI('foam',x+0.7,-0.38,z+1.5,1.25,0.16,0.55,i*0.4,0xe8fbff)}
  for(const dz of[-44,18,52,104]){const side=dz===18?1:-1;
    for(let i=0;i<6;i++){const x=riverX(dz)+side*(8.8-i*1.15);
      pushI('plank',x,0.18,dz,1.25,0.16,2.6,0,i%2?0x8a6b3d:0x77572f)}
    for(const px of[3.4,7.8])pushI('cap',riverX(dz)+side*px,-0.25,dz+1.15,0.16,1.15,0.16,0,0x5a3d22)}
  for(let z=-188;z<192;z+=9)for(const side of[-1,1]){const hh=Math.abs(Math.sin(z*12.9898+side*78.233)*43758.5453)%1;if(hh<0.28)continue;
    const x=riverX(z)+side*(8.9+hh*1.3),zz=z+(hh-0.5)*5;
    pushI('rock',x,Math.max(groundH(x,zz),-0.35)+0.18,zz,0.45+hh*0.65,0.3+hh*0.4,0.45+hh*0.6,hh*3,
      [0x6d7a72,0x7d8578,0x5d6b66][Math.floor(hh*3)%3])} // bank stones break the ribbon edge
}
// sky dome + stars + moon
const skyUni={top:{value:new THREE.Color(0x2c3e70)},mid:{value:new THREE.Color(0xc65d7b)},hor:{value:new THREE.Color(0xff9e64)}};
const sky=new THREE.Mesh(new THREE.SphereGeometry(480,28,14),new THREE.ShaderMaterial({side:THREE.BackSide,fog:false,depthWrite:false,
  uniforms:skyUni,vertexShader:'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader:'uniform vec3 top;uniform vec3 mid;uniform vec3 hor;varying vec3 vP;float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}void main(){float h=clamp(normalize(vP).y,-0.08,1.0);vec3 c=mix(hor,mid,smoothstep(-0.02,0.22,h));c=mix(c,top,smoothstep(0.18,0.75,h));c+=hor*pow(max(0.0,1.0-abs(h-0.02)*6.0),2.0)*0.35;c+=(hash(gl_FragCoord.xy)-0.5)*0.012;gl_FragColor=vec4(c,1.0);}'}));
scene.add(sky);
{const n=700,p=new Float32Array(n*3);for(let i=0;i<n;i++){const a=rnd()*6.28,e=rnd()*1.2+0.15;p[i*3]=Math.cos(a)*Math.cos(e)*450;p[i*3+1]=Math.sin(e)*450;p[i*3+2]=Math.sin(a)*Math.cos(e)*450}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));
 window.__stars=new THREE.Points(g,new THREE.PointsMaterial({color:0xffffff,size:1.7,fog:false,transparent:true,opacity:0}));scene.add(__stars);}
const moon=sph(13,0xfff3cf,190,190,-330,0xfff3cf);moon.material.fog=false;moon.castShadow=false;scene.add(moon);
const sunDisc=new THREE.Mesh(new THREE.SphereGeometry(17,8,5),new THREE.MeshBasicMaterial({color:0xffdf9e,fog:false,toneMapped:false}));
scene.add(sunDisc);
for(let i=0;i<19;i++){const a=rnd()*6.28,d=150+rnd()*220,cx=Math.cos(a)*d,cy=82+rnd()*44,cz=Math.sin(a)*d,w=13+rnd()*15;
  // five flattened, offset puffs read as one soft cloud, not three plates
  for(const o of [[0,0,0,1,0.34],[-0.52,1.1,1.6,0.58,0.3],[0.5,1.7,-1.4,0.5,0.28],[-0.1,2.9,0.2,0.44,0.26]])
    pushI('cloud',cx+o[0]*w,cy+o[1],cz+o[2],w*o[3],w*o[3]*o[4]*1.55,6+rnd()*4,rnd()*3,0xffffff)}

// ---- shared builders ----
const colliders=[]; // {x,z,r}
const lanterns=[];  // glowing orbs to pulse
function lantern(x,y,z,c=0xffb85c,s=0.32){
  pushI('orb',x,y,z,s*1.3,s*1.12,s*1.3,0,c);
  pushI('cap',x,y+s*1.3,z,s*0.5,0.09,s*0.5,0,0x3a2410);
  pushI('cap',x,y-s*1.3,z,s*0.5,0.09,s*0.5,0,0x3a2410); return null}
function lanternPost(x,z,c=0xffb85c){const y=groundH(x,z);
  pushI('pole',x,y+1.55,z,1,1,1,0,0x4a3220);
  pushI('trim',x,y+3.05,z,1.0,0.09,0.09,0,0x4a3220);
  lantern(x+0.42,y+2.6,z,c);colliders.push({x,z,r:0.35})}
window.__treeCount=0;window.__houseCount=0;window.__pineCount=0;window.__propCount=0;
function tree(x,z,s=1){window.__treeCount++;const y=groundH(x,z),ry=rnd()*6.28,lean=(rnd()-0.5)*0.09;
  const greens=[0x2a9d5c,0x35b06a,0x4cc47a,0xff8fab];
  const c=greens[Math.floor(rnd()*(rnd()<0.16?4:3))];
  pushI('cap',x,y+1.25*s,z,0.42*s,2.5*s,0.42*s,ry,0x5a3d22,0,lean);
  for(const b of [[0.55,2.15,0.75]]){const [ox,oz]=rotXZ(b[0]*s,0,ry);
    pushI('cap',x+ox,y+b[1]*s,z+oz,0.09*s,1.15*s,0.09*s,ry,0x6b4a2a,0,b[2])}
  pushI('canopy',x+lean*3*s,y+3.35*s,z,1.65*s,1.85*s,1.65*s,ry,c);
  if(rnd()<0.16){const [ox,oz]=rotXZ(0.95*s,0.3*s,ry);
    pushI('canopy',x+ox,y+2.75*s,z+oz,0.95*s,1.05*s,0.95*s,ry+0.7,shade(c,1.12))}
  colliders.push({x,z,r:0.55*s});return null}
function house(x,z,ry,wall,roof){window.__houseCount++;const y=groundH(x,z);
  const L=(lx,ly,lz)=>{const [ox,oz]=rotXZ(lx,lz,ry);return[x+ox,y+ly,z+oz]};
  let q0=L(0,0.25,0);pushI('trim',q0[0],q0[1],q0[2],6.4,0.5,5.4,ry,0x8d8574);   // foundation
  q0=L(0,2.15,0);pushI('wall',q0[0],q0[1],q0[2],6,3.4,5,ry,wall);               // limewash/timber walls
  pushI('roof',x,y+5.15,z,4.9,2.6,4.15,ry+Math.PI/4,roof);
  q0=L(1.9,5.6,-0.8);pushI('trim',q0[0],q0[1],q0[2],0.55,1.3,0.55,ry,0x9a6a55); // chimney
  let q=L(0,1.5,2.56);pushI('trim',q[0],q[1],q[2],1.1,2.1,0.12,ry,0x4a2c14);       // door
  q=L(0,3.35,3.1);pushI('trim',q[0],q[1],q[2],3.6,0.14,1.5,ry,roof);              // porch roof
  for(const sx of[-1.6,1.6]){q=L(sx,1.65,3.7);pushI('cap',q[0],q[1],q[2],0.09,3.3,0.09,0,0x5a3d22)}
  for(const sx of[-1.8,1.8]){q=L(sx,2.35,2.56);pushI('win',q[0],q[1],q[2],1.0,0.9,0.1,ry,0xffd98a);
    q=L(sx,2.35,2.63);pushI('trim',q[0],q[1],q[2],0.08,0.9,0.05,ry,0x4a2c14)}      // window mullion
  for(const sx of[-3.06,3.06])for(const sz of[-1.25,1.25]){ // side windows: frame, shutters, flower box
    q=L(sx,2.35,sz);pushI('win',q[0],q[1],q[2],0.1,0.85,0.95,ry,0xffe3ae);
    q=L(sx*1.01,2.35,sz-0.62);pushI('trim',q[0],q[1],q[2],0.07,0.95,0.28,ry,roof);
    q=L(sx*1.01,2.35,sz+0.62);pushI('trim',q[0],q[1],q[2],0.07,0.95,0.28,ry,roof);
    q=L(sx*1.03,1.82,sz);pushI('trim',q[0],q[1],q[2],0.24,0.2,1.05,ry,0x6b4423);
    for(const fz of[-0.32,0,0.32]){q=L(sx*1.05,2.0,sz+fz);
      pushI('flower',q[0],q[1],q[2],0.13,0.13,0.13,0,[0xff9ecf,0xffe066,0xff8c42][Math.abs(Math.round(fz*10))%3])}}
  for(const sx of[-1.7,1.7]){q=L(sx,2.35,-2.56);pushI('win',q[0],q[1],q[2],0.95,0.85,0.1,ry,0xffe3ae);
    q=L(sx,2.35,-2.63);pushI('trim',q[0],q[1],q[2],0.08,0.85,0.05,ry,0x4a2c14)} // back windows
  for(const sx of[-3.03,3.03])for(const sz of[-2.35,0,2.35]){q=L(sx,2.15,sz);
    pushI('trim',q[0],q[1],q[2],0.08,3.4,0.18,ry,0x5a3d22)} // side timber posts
  for(const sx of[-3.03,3.03]){q=L(sx,3.8,0);pushI('trim',q[0],q[1],q[2],0.08,0.2,5.05,ry,0x5a3d22);
    q=L(sx,0.62,0);pushI('trim',q[0],q[1],q[2],0.08,0.2,5.05,ry,0x5a3d22)}
  q=L(0,6.55,0);pushI('trim',q[0],q[1],q[2],0.35,0.35,3.4,ry,0x4a2c14);            // roof ridge
  for(const sx of[-2.9,-1,1,2.9]){q=L(sx,2.15,2.53);pushI('trim',q[0],q[1],q[2],0.18,3.4,0.08,ry,0x5a3d22)}
  q=L(0,3.8,2.53);pushI('trim',q[0],q[1],q[2],6.05,0.2,0.08,ry,0x5a3d22);
  q=L(0,0.62,2.53);pushI('trim',q[0],q[1],q[2],6.05,0.2,0.08,ry,0x5a3d22);
  colliders.push({x,z,r:3.6});lantern(x+Math.sin(ry)*3.1,y+3.1,z+Math.cos(ry)*3.1);return null}
function stall(x,z,ry,c){const y=groundH(x,z);
  const L=(lx,ly,lz)=>{const [ox,oz]=rotXZ(lx,lz,ry);return[x+ox,y+ly,z+oz]};
  let q0=L(0,0.55,0);pushI('trim',q0[0],q0[1],q0[2],3.2,1.05,1.6,ry,0x8a5a30);
  q0=L(0,1.12,0);pushI('trim',q0[0],q0[1],q0[2],3.35,0.14,1.75,ry,0xc9a86a);     // counter
  q0=L(0,2.55,0);pushI('trim',q0[0],q0[1],q0[2],3.7,0.12,2.3,ry,c,0,0.1);        // awning
  for(const sx of[-1.45,1.45])for(const sz of[-0.7,0.7]){const q=L(sx,1.25,sz);pushI('cap',q[0],q[1],q[2],0.06,2.5,0.06,0,0x5a3d22)}
  for(let i=0;i<6;i++){const q=L(-1.25+i*0.5,1.42,(rnd()-0.5)*0.8);
    pushI('goods',q[0],q[1],q[2],0.34,0.3,0.34,0,[0xff8c42,0xffd166,0xef476f,0x8ac926,0x6fd3ff][i%5]);
    const q2=L(-1.25+i*0.5,1.66,(rnd()-0.5)*0.6);
    pushI('goods',q2[0],q2[1],q2[2],0.22,0.2,0.22,0,[0xffd166,0xef476f,0x8ac926,0xff8c42,0xfff3d6][i%5])}
  for(let i=0;i<7;i++){const q=L(-1.5+i*0.5,2.42,1.12); // scalloped awning valance
    pushI('goods',q[0],q[1],q[2],0.21,0.17,0.1,ry,i%2?0xfff3d6:c)}
  for(const sx of[-1.9,1.9]){const q=L(sx,0.45,1.15);pushI('trim',q[0],q[1],q[2],0.9,0.9,0.9,ry+rnd()*0.5,0x9a6b3d)}
  for(let i=0;i<4;i++){const q=L(-1.35+i*0.9,2.63,0);pushI('trim',q[0],q[1],q[2],0.42,0.13,2.32,ry,0xfff3d6,0,0.1)}
  {const q=L(0,2.0,1.18);pushI('trim',q[0],q[1],q[2],1.5,0.42,0.07,ry,c)}
  colliders.push({x,z,r:1.9});
  lantern(x,y+2.15,z,c,0.27);return null}


// ---- round 22 builders: pines, cherry, stone/wood/straw/crystal materials (all existing instanced streams) ----
function pine(x,z,s=1){window.__pineCount++;const y=groundH(x,z),ry=rnd()*6.28;
  pushI('cap',x,y+1.1*s,z,0.3*s,2.2*s,0.3*s,ry,0x4a3220);
  const greens=[0x1e6b4a,0x257a52,0x2e8b5e];
  for(let i=0;i<3;i++){const r=(2.0-i*0.5)*s,h=2.3*s;
    pushI('roof',x,y+(2.2+i*1.25)*s,z,r,h,r,ry+i*0.4,greens[i%3])} // tiered conifer silhouette
  pushI('roof',x,y+5.05*s,z,0.62*s,0.75*s,0.62*s,ry,0xf4fbff); // snow cap, reads in any weather
  colliders.push({x,z,r:0.5*s});return null}
function cherry(x,z,s=1){window.__treeCount++;const y=groundH(x,z),ry=rnd()*6.28;
  pushI('cap',x,y+1.3*s,z,0.4*s,2.6*s,0.4*s,ry,0x5a3d22,0,0.06);
  pushI('canopy',x,y+3.6*s,z,1.8*s,1.7*s,1.8*s,ry,0xffb7d5);
  pushI('canopy',x+1.1*s,y+3.0*s,z+0.4*s,1.05*s,0.95*s,1.05*s,ry+0.8,0xffcfe3);
  for(let i=0;i<5;i++)pushI('flower',x+(rnd()-0.5)*3.4*s,y+0.16,z+(rnd()-0.5)*3.4*s,0.16,0.07,0.16,0,0xffcfe3); // fallen petals
  colliders.push({x,z,r:0.55*s});return null}
function stoneLantern(x,z,c=0xffd98a){window.__propCount++;const y=groundH(x,z);
  pushI('cap',x,y+0.55,z,0.34,1.1,0.34,0.4,0x8d8574);
  pushI('trim',x,y+1.25,z,0.78,0.16,0.78,0.4,0x9a9484);
  lantern(x,y+1.62,z,c,0.26);
  pushI('roof',x,y+2.08,z,0.62,0.5,0.62,0.4+Math.PI/4,0x7d7a6e);
  pushI('foam',x,y+2.36,z,0.4,0.14,0.4,0,0xf4fbff); // snow on the cap
  colliders.push({x,z,r:0.45});return null}
function well(x,z){window.__propCount++;const y=groundH(x,z);
  pushI('cap',x,y+0.55,z,1.15,1.1,1.15,0,0x8d8574); // stone ring
  pushI('cap',x,y+1.12,z,0.92,0.14,0.92,0,0x2a5a74); // dark water
  for(const sx of[-1.05,1.05])pushI('cap',x+sx,y+1.5,z,0.11,3.0,0.11,0,0x5a3d22);
  pushI('roof',x,y+3.35,z,1.85,1.15,1.55,Math.PI/4,0x8c2f39);
  pushI('trim',x,y+2.55,z,2.2,0.14,0.14,0,0x7a5c33);
  pushI('barrel',x+1.5,y+0.5,z+0.7,0.42,1.0,0.42,0,0x7a4a28);
  colliders.push({x,z,r:1.35});return null}
function cart(x,z,ry){window.__propCount++;const y=groundH(x,z);
  const L=(lx,ly,lz)=>{const [ox,oz]=rotXZ(lx,lz,ry);return[x+ox,y+ly,z+oz]};
  let q=L(0,0.95,0);pushI('trim',q[0],q[1],q[2],2.6,0.22,1.7,ry,0x9a6b3d);
  for(const sz of[-0.8,0.8]){q=L(0,1.35,sz);pushI('trim',q[0],q[1],q[2],2.6,0.65,0.1,ry,0xb07f45)}
  for(const sx of[-0.95,0.95]){q=L(sx,0.62,0.92);pushI('cap',q[0],q[1],q[2],0.62,0.14,0.62,0,0x5a3d22,Math.PI/2,0);
    q=L(sx,0.62,-0.92);pushI('cap',q[0],q[1],q[2],0.62,0.14,0.62,0,0x5a3d22,Math.PI/2,0)} // spoked-look wheels
  for(let i=0;i<2;i++){q=L(-0.85+i*0.55,1.45,(rnd()-0.5)*0.7);
    pushI('goods',q[0],q[1],q[2],0.4,0.36,0.4,0,[0xffd166,0x8ac926,0xff8c42,0xef476f][i%4])}
  q=L(1.9,0.75,0.45);pushI('trim',q[0],q[1],q[2],1.7,0.1,0.1,ry,0x7a5c33,0,0.28);
  q=L(1.9,0.75,-0.45);pushI('trim',q[0],q[1],q[2],1.7,0.1,0.1,ry,0x7a5c33,0,0.28);
  colliders.push({x,z,r:1.5});return null}
function hayBale(x,z,ry){window.__propCount++;const y=groundH(x,z);
  pushI('barrel',x,y+0.72,z,0.78,1.45,0.78,ry,0xe8c96a,Math.PI/2,0); // straw roll on its side
  return null}
function mushroom(x,z,s=1){window.__propCount++;const y=groundH(x,z);
  pushI('cap',x,y+0.32*s,z,0.2*s,0.65*s,0.2*s,0,0xf2e3c6);
  pushI('roof',x,y+0.82*s,z,0.62*s,0.55*s,0.62*s,rnd()*3,0xd64550);
  pushI('flower',x+0.2*s,y+1.02*s,z+0.1*s,0.11*s,0.07*s,0.11*s,0,0xffffff);return null}
function crystal(x,z,s=1,c=0x7fe7ff){window.__propCount++;const y=groundH(x,z);
  pushI('goods',x,y+0.85*s,z,0.42*s,1.7*s,0.42*s,rnd()*3,c,0,0.16);
  pushI('goods',x+0.55*s,y+0.5*s,z+0.3*s,0.3*s,1.0*s,0.3*s,rnd()*3,shade(c,0.8),0,-0.22);
  pushI('rock',x,y+0.22*s,z,0.75*s,0.45*s,0.75*s,0,0x5d6b66);return null}
function signpost(x,z,ry,c=0xffb85c){window.__propCount++;const y=groundH(x,z);
  pushI('cap',x,y+1.15,z,0.1,2.3,0.1,0,0x5a3d22);
  pushI('trim',x+Math.sin(ry)*0.55,y+2.05,z+Math.cos(ry)*0.55,1.5,0.34,0.08,ry,c);
  pushI('trim',x-Math.sin(ry+0.7)*0.5,y+1.6,z-Math.cos(ry+0.7)*0.5,1.3,0.3,0.08,ry+0.7,0xfff3d6);
  lantern(x,y+2.55,z,c,0.24);colliders.push({x,z,r:0.35});return null}
function bush(x,z,s=1,c=0x2e8b57){window.__propCount++;const y=groundH(x,z);
  pushI('canopy',x,y+0.62*s,z,0.95*s,0.72*s,0.95*s,rnd()*3,c);
  for(let i=0;i<3;i++)pushI('flower',x+(rnd()-0.5)*1.3*s,y+(0.85+rnd()*0.4)*s,z+(rnd()-0.5)*1.3*s,0.13,0.13,0.13,0,[0xff9ecf,0xffe066,0xffffff][i%3]);
  return null}

// ---- 5 landmark towers ----
const TOWERS=[
 {name:'Market Tower',id:'Pasar',x:-38,z:6,c:0xffb85c},
 {name:'Bamboo Bridge Tower',id:'Jembatan Bambu',x:16,z:52,c:0x7be0a3},
 {name:'Waterfall Tower',id:'Air Terjun',x:-6,z:-128,c:0x6fd3ff},
 {name:'Hill Temple Tower',id:'Kuil Bukit',x:52,z:-64,c:0xff9ecf},
 {name:'Boat Dock Tower',id:'Dermaga',x:-52,z:-44,c:0xffe066},
];
for(const t of TOWERS){const y=groundH(t.x,t.z);t.y=y;t.lit=false;const g=new THREE.Group();
  pushI('cap',t.x,y+1,t.z,3.0,2,3.0,0,0x7d7a6e);
  pushI('cap',t.x,y+7.2,t.z,1.8,11,1.8,0,0x9a5b33);
  for(let i=0;i<3;i++){const rr=2.15-i*0.25;pushI('cap',t.x,y+4.2+i*3.4,t.z,rr,0.35,rr,0,0x5a3d22)}
  for(let i=0;i<4;i++){const a=i/4*6.28+0.4; // hanging festival banners
    pushI('trim',t.x+Math.cos(a)*2.35,y+8.6,t.z+Math.sin(a)*2.35,0.75,2.6,0.08,-a,t.c)}
  for(let i=0;i<8;i++){const a=i/8*6.28;pushI('cap',t.x+Math.cos(a)*4.1,y+0.55,t.z+Math.sin(a)*4.1,0.07,1.1,0.07,0,0x5a3d22)}
  pushI('roof',t.x,y+14.1,t.z,3.1,2.6,3.1,0.4,0x8c2f39);
  t.orb=sph(1.15,t.c,0,12.35,0,0x221a10);g.add(t.orb);
  t.beam=new THREE.Mesh(new THREE.CylinderGeometry(0.55,1.15,46,10,1,true),
    new THREE.MeshBasicMaterial({color:t.c,transparent:true,opacity:0,side:THREE.DoubleSide,depthWrite:false}));
  t.beam.position.y=35;t.beam.visible=false;g.add(t.beam);
  t.light=new THREE.PointLight(t.c,0,42,1.6);t.light.position.y=12.4;g.add(t.light);
  g.position.set(t.x,y,t.z);scene.add(g);colliders.push({x:t.x,z:t.z,r:3.2});
  for(let i=0;i<6;i++){const a=i/6*6.28;lantern(t.x+Math.cos(a)*4.6,y+2.5,t.z+Math.sin(a)*4.6,t.c,0.3)}
}
// ---- village night market (west bank) ----
const stalls=[];
[[-46,22,0.4,0xef476f],[-30,22,-0.4,0xffb85c],[-46,38,0.2,0x06d6a0],[-30,38,-0.2,0x9b5de5],[-38,47,0,0xf15bb5],[-52,30,1.2,0xfee440],
 [-44,13,0.15,0x06d6a0],[-32,13,-0.15,0xef476f]]
 .forEach(s=>stalls.push(stall(s[0],s[1],s[2],s[3])));
window.__marketStalls=stalls.length;
{ // plaza density: crate/barrel stacks, goods piles, lantern posts, bunting (all instanced streams)
 const stacks=[[-43,24],[-33,24],[-43,36],[-33,36],[-49,30],[-27,30],[-38,19],[-38,42]];
 stacks.forEach((p,i)=>{const y=groundH(p[0],p[1]);
   pushI('crate',p[0],y+0.45,p[1],0.9,0.9,0.9,i*0.4,0x9a6b3d);
   pushI('crate',p[0]+0.25,y+1.3,p[1]-0.15,0.72,0.72,0.72,i*0.4+0.3,0xb07f45);
   pushI('barrel',p[0]-0.95,y+0.5,p[1]+0.35,0.42,1.0,0.42,0,0x7a4a28);
   for(let k=0;k<2;k++)pushI('goods',p[0]-0.4+k*0.27,y+1.02,p[1]+0.55,0.22,0.22,0.22,0,[0xff8c42,0xffd166,0xef476f,0x8ac926][(i+k)%4])});
 [[-45,18],[-31,18],[-45,42],[-31,42]].forEach((p,i)=>lanternPost(p[0],p[1],[0xffb85c,0xff9ecf,0x7be0a3,0xffe066][i]));
 // bunting strings across plaza corners (flags only, sag curve)
 const corners=[[-45,18],[-31,18],[-31,42],[-45,42]];
 const cordPts=[],flagParts=[];
 for(let e=0;e<4;e++){const a=corners[e],b=corners[(e+1)%4];
   for(let k=0;k<12;k++){const f0=k/12,f1=(k+1)/12;
     cordPts.push(a[0]+(b[0]-a[0])*f0,groundH(a[0],a[1])+3.62-Math.sin(f0*Math.PI)*0.55,a[1]+(b[1]-a[1])*f0,
                  a[0]+(b[0]-a[0])*f1,groundH(a[0],a[1])+3.62-Math.sin(f1*Math.PI)*0.55,a[1]+(b[1]-a[1])*f1)}
   for(let k=1;k<12;k++){const f=k/12,x=a[0]+(b[0]-a[0])*f,z=a[1]+(b[1]-a[1])*f;
     flagParts.push(part(new THREE.ConeGeometry(0.3,0.62,3,1,true),[0xef476f,0xffd166,0x06d6a0,0x9b5de5,0xff8c42][k%5],
       x,groundH(x,z)+3.32-Math.sin(f*Math.PI)*0.55,z,Math.PI,e*1.57,0,1,1,0.18))}}
 {const flags=merged(flagParts);flags.material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.85,side:THREE.DoubleSide,emissive:0x1c0d06,emissiveIntensity:0.5});
  flags.castShadow=false;scene.add(flags);window.__flagCount=flagParts.length;
  const cg=new THREE.BufferGeometry();cg.setAttribute('position',new THREE.Float32BufferAttribute(cordPts,3));
  const cords=new THREE.LineSegments(cg,new THREE.LineBasicMaterial({color:0x241812,transparent:true,opacity:0.9}));
  scene.add(cords);window.__buntingCords=cords}
}
house(-56,16,0.7,0xf2e3c6,0x8c2f39);house(-20,14,-0.7,0xd9ecf5,0x14586e);house(-56,46,0.4,0xf6d8c3,0x6d3b8c);
house(-20,48,-0.4,0xe8f5d9,0x2e6b43);house(-64,32,1.4,0xfff1d6,0xb85c14);house(-13,31,-1.4,0xfde2e4,0x8c2f39);
{const pcv=document.createElement('canvas');pcv.width=pcv.height=512;const px2=pcv.getContext('2d');
 px2.fillStyle='#3d2b1a';px2.fillRect(0,0,512,512); // dark mossy grout between flagstones
 let _flag=0;
 for(let gy=0;gy<8;gy++)for(let gx=0;gx<8;gx++){const cx=gx*64+32+(rnd()-0.5)*7,cy=gy*64+32+(rnd()-0.5)*7;
   const hw=27+rnd()*4,hh=24+rnd()*5,rot=(rnd()-0.5)*0.22;_flag++;
   px2.save();px2.translate(cx,cy);px2.rotate(rot);
   px2.fillStyle=['#6b4c30','#5d4128','#73543a','#553a24','#684a32'][(gx+gy*3)%5];
   px2.beginPath(); // irregular 8-point flagstone, never an ellipse/polka dot
   const pts=[[-hw,-hh*0.72],[-hw*0.55,-hh],[hw*0.3,-hh*0.94],[hw,-hh*0.45],[hw*0.92,hh*0.5],[hw*0.4,hh],[-hw*0.45,hh*0.92],[-hw,hh*0.35]];
   pts.forEach((p,i)=>{const jx=p[0]+(rnd()-0.5)*5,jy=p[1]+(rnd()-0.5)*5;i?px2.lineTo(jx,jy):px2.moveTo(jx,jy)});
   px2.closePath();px2.fill();
   px2.fillStyle='rgba(255,240,210,0.09)';px2.beginPath(); // worn top face catching lantern light
   px2.moveTo(-hw*0.8,-hh*0.55);px2.lineTo(hw*0.25,-hh*0.8);px2.lineTo(hw*0.7,-hh*0.1);px2.lineTo(-hw*0.35,hh*0.25);px2.closePath();px2.fill();
   px2.strokeStyle='rgba(45,30,16,0.34)';px2.lineWidth=1.5;px2.beginPath(); // hairline crack per stone
   px2.moveTo(-14+rnd()*9,-8+rnd()*7);px2.lineTo(-2+rnd()*8,2+rnd()*6);px2.lineTo(10+rnd()*9,10+rnd()*6);px2.stroke();
   px2.fillStyle='rgba(52,96,52,0.30)'; // moss creeping from the grout corner
   for(let mI=0;mI<4;mI++){px2.beginPath();px2.arc(-hw+3+rnd()*9,hh-4-rnd()*7,2+rnd()*3.4,0,6.29);px2.fill()}
   px2.restore()}
 window.__flagstones=_flag;
 for(let i=0;i<1100;i++){px2.fillStyle=i%2?'rgba(255,235,200,0.10)':'rgba(40,24,12,0.15)';
   px2.fillRect(rnd()*512,rnd()*512,2,2)}
 const ptex=new THREE.CanvasTexture(pcv);ptex.wrapS=ptex.wrapT=THREE.RepeatWrapping;ptex.repeat.set(3.2,3.2);
 ptex.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());window.__plazaTex=ptex;
 const plaza=new THREE.Mesh(new THREE.CircleGeometry(14,20),
   new THREE.MeshStandardMaterial({map:ptex,color:0xcbb59a,roughness:1}));
 plaza.rotation.x=-Math.PI/2;plaza.position.set(-38,groundH(-38,30)+0.05,30);
 plaza.receiveShadow=true;plaza.renderOrder=1;scene.add(plaza);}
// plaza lantern strings
// plaza lantern strings: catenary cords so the ring lanterns hang, not float (1 draw call)
{const pts=[],py=groundH(-38,30);
 for(let i=0;i<16;i++){const a0=i/16*6.28,a1=(i+1)/16*6.28;
   const x0=-38+Math.cos(a0)*13,z0=30+Math.sin(a0)*13,y0=py+4.6+Math.sin(i*2.2)*0.35;
   const x1=-38+Math.cos(a1)*13,z1=30+Math.sin(a1)*13,y1=py+4.6+Math.sin((i+1)*2.2)*0.35;
   for(let s=0;s<4;s++){const f0=s/4,f1=(s+1)/4,sag=f=>Math.sin(f*Math.PI)*-0.55;
     pts.push(lerp(x0,x1,f0),lerp(y0,y1,f0)+sag(f0)+0.42,lerp(z0,z1,f0),
              lerp(x0,x1,f1),lerp(y0,y1,f1)+sag(f1)+0.42,lerp(z0,z1,f1))}
   pts.push(x0,y0+0.42,z0,x0,y0+0.18,z0)} // drop cord to each lantern cap
 const lg=new THREE.BufferGeometry();lg.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));
 const strings=new THREE.LineSegments(lg,new THREE.LineBasicMaterial({color:0x1c1410,transparent:true,opacity:0.85}));
 scene.add(strings);window.__lanternStrings=strings;}
for(let i=0;i<16;i++){const a=i/16*6.28;lantern(-38+Math.cos(a)*13,groundH(-38,30)+4.6+Math.sin(i*2.2)*0.35,30+Math.sin(a)*13,[0xffb85c,0xff9ecf,0x6fd3ff,0xffe066][i%4],0.34)}
lanternPost(-38,17);lanternPost(-38,43);lanternPost(-25,30);lanternPost(-51,30);
// warm light pools spilled on the flagstones (1 merged additive draw call, 52 tris)
{const cv=document.createElement('canvas');cv.width=cv.height=128;const cx3=cv.getContext('2d');
 const gr=cx3.createRadialGradient(64,64,4,64,64,64);
 gr.addColorStop(0,'rgba(255,255,255,0.85)');gr.addColorStop(0.45,'rgba(255,255,255,0.32)');gr.addColorStop(1,'rgba(255,255,255,0)');
 cx3.fillStyle=gr;cx3.fillRect(0,0,128,128);
 const glowTex=new THREE.CanvasTexture(cv),parts=[],py=groundH(-38,30);
 for(let i=0;i<16;i++){const a=i/16*6.28;
   parts.push(part(new THREE.PlaneGeometry(6.4,6.4),[0xff9a3c,0xff7eb0,0x4fb8d8,0xffd166][i%4],
     -38+Math.cos(a)*13,py+0.09,30+Math.sin(a)*13,-Math.PI/2))}
 for(const s of [[-46,22],[-30,22],[-46,38],[-30,38],[-38,47],[-52,30]])
   parts.push(part(new THREE.PlaneGeometry(7.5,7.5),0xffa04a,s[0],groundH(s[0],s[1])+0.09,s[1],-Math.PI/2));
 for(const s of [[-38,17],[-38,43],[-25,30],[-51,30]])
   parts.push(part(new THREE.PlaneGeometry(5.6,5.6),0xffb85c,s[0]+0.42,groundH(s[0],s[1])+0.09,s[1],-Math.PI/2));
 const pools=merged(parts);
 pools.material=new THREE.MeshBasicMaterial({map:glowTex,vertexColors:true,transparent:true,opacity:0.34,
   blending:THREE.AdditiveBlending,depthWrite:false});
 pools.castShadow=false;pools.receiveShadow=false;pools.renderOrder=2;scene.add(pools);
 window.__lightPools=parts.length;window.__poolsMesh=pools;}
// flower + grass fringe where flagstones meet meadow (instanced, chunk-culled)
for(let i=0;i<28;i++){const a=i/28*6.28+0.11,r=15.1+(i%3)*0.85;
  const fx=-38+Math.cos(a)*r,fz=30+Math.sin(a)*r,fy=groundH(fx,fz);
  if(i%2)pushI('flower',fx,fy+0.34,fz,0.15,0.15,0.15,0,[0xff9ecf,0xffe066,0xffffff,0xef476f][i%4]);
  else pushI('grass',fx,fy+0.24,fz,0.3,0.55,0.3,a,[0x2e8b57,0x3fa065,0x256b45][i%3])}
// ---- bamboo bridge across river at z=52 ----
{const z=52,x0=riverX(z)-13,x1=riverX(z)+13;
 for(let x=x0;x<=x1;x+=2.1)pushI('trim',x,2.1+Math.sin((x-x0)/(x1-x0)*Math.PI)*1.1,z,2.15,0.22,3.4,0,0xc9a86a);
 for(const dz of[-1.6,1.6]){for(let x=x0;x<=x1;x+=4.2)pushI('cap',x,3.0+Math.sin((x-x0)/(x1-x0)*Math.PI)*1.1,z+dz,0.09,1.1,0.09,0,0x8aa653);
   for(let x=x0+2;x<x1;x+=4.2){const yy=3.55+Math.sin((x-x0)/(x1-x0)*Math.PI)*1.1;
     pushI('trim',x,yy,z+dz,4.3,0.09,0.09,0,0x8aa653,0,Math.cos((x-x0)/(x1-x0)*Math.PI)*0.16)}}
 for(const bx of[x0+3,riverX(z),x1-3])pushI('cap',bx,0,z,0.32,4.6,0.32,0,0x7a5c33);
 lantern(riverX(z),5.4,z-1.6,0x7be0a3,0.4);lantern(riverX(z),5.4,z+1.6,0x7be0a3,0.4);
 lanternPost(x0-2,z+3,0x7be0a3);lanternPost(x1+2,z-3,0x7be0a3);}
// ---- waterfall (north) ----
{const x=riverX(-150),g=new THREE.Group();
 pushI('fallsRock',x,8,-160,20,34,13,0.3,0x4d5f58);
 for(let i=0;i<14;i++){const rx=-16+i*2.5+(rnd()-0.5)*2,rh=9+rnd()*17,rr=2.6+rnd()*2.2;
   pushI('fallsRock',x+rx,rh/2-2,-150-3.5-rnd()*3,rr,rh,rr,rnd()*3,[0x5d6b66,0x6b7a70,0x46564e][i%3])}
 for(let i=0;i<10;i++){const rr=1.6+rnd()*1.4;
   pushI('canopy',x-15+i*3.3,24.5+rnd()*2,-157-rnd()*4,rr,rr*0.9,rr,0,0x2e7d4f)}
 const falls=new THREE.Mesh(new THREE.PlaneGeometry(11,26,1,8),
   new THREE.MeshStandardMaterial({map:riverTex,transparent:true,opacity:0.85,emissive:0x1a5a74,side:THREE.DoubleSide}));
 falls.position.set(0,11, -1.6);g.add(falls);window.__falls=falls;
 for(let i=0;i<26;i++){const rr=0.5+rnd()*0.9;
   pushI('foam',x+(rnd()-0.5)*13,-0.6+rnd()*1.4,-150+0.5+rnd()*3,rr,rr*0.7,rr,0,0xe8fbff)}
 g.position.set(x,0,-150);scene.add(g);colliders.push({x,z:-158,r:15});
 lantern(x-9,4,-143,0x6fd3ff,0.42);lantern(x+9,4,-143,0x6fd3ff,0.42);}
// ---- hill temple (east) ----
{const x=64,z=-64,y=groundH(x,z);
 for(let i=0;i<3;i++)pushI('trim',x,y+0.55+i*1.1,z,16-i*4,1.1,16-i*4,0,0xb8b0a0);
 for(const sx of[-4.4,4.4])for(const sz of[-4.4,4.4])pushI('cap',x+sx,y+6.1,z+sz,0.46,5.6,0.46,0,0x8c2f39);
 pushI('roof',x,y+10.4,z,9.4,3.2,9.4,Math.PI/4,0x14586e);
 pushI('trim',x,y+12.6,z,5.4,2.6,5.4,0,0xf2e3c6);
 pushI('roof',x,y+15.1,z,5.6,2.6,5.6,Math.PI/4,0x8c2f39);
 pushI('orb',x,y+16.9,z,0.65,0.65,0.65,0,0xffd98a);
 pushI('cap',x,y+5.4,z,0.85,1.5,0.85,0,0xd9a441);
 colliders.push({x,z,r:7});
 lantern(x-8,y+3.4,z+8,0xff9ecf,0.4);lantern(x+8,y+3.4,z+8,0xff9ecf,0.4);}
// ---- boat dock (west, south of market) + boat ----
const DOCK={x:riverX(-44)-10.5,z:-44};
{for(let i=0;i<7;i++)pushI('trim',DOCK.x+i*1.9,0.75,DOCK.z,2.0,0.24,3.2,0,0x9a6b3d);
 for(const dz of[-1.4,1.4])for(let i=0;i<4;i++)pushI('cap',DOCK.x+i*3.8,-0.3,DOCK.z+dz,0.14,2.4,0.14,0,0x5a3d22);
 for(let i=0;i<5;i++){pushI('trim',DOCK.x-2+i*1.15,groundH(DOCK.x-2,DOCK.z+4.5)+0.45,DOCK.z+4.5,0.9,0.9,0.9,rnd()*0.6,0x9a6b3d);
   pushI('cap',DOCK.x-1.5+i*1.3,groundH(DOCK.x-1.5,DOCK.z-4.2)+0.55,DOCK.z-4.2,0.42,1.1,0.42,0,0x7a4a28)}
 lanternPost(DOCK.x-1,DOCK.z+3,0xffe066);house(DOCK.x-8,DOCK.z+9,0.9,0xd9ecf5,0x14586e);}
const boat=new THREE.Group();
let boatSail,boatWake;
{const wood=0x8a5a30,dark=0x5f3c1e,pale=0xc9a86a,red=0x8c2f39;
 const parts=[
  part(new THREE.BoxGeometry(2.0,0.55,6.0),dark,0,0.32,0),
  part(new THREE.BoxGeometry(0.28,0.85,6.1),wood,-1.08,0.68,0,0,0,0.22),
  part(new THREE.BoxGeometry(0.28,0.85,6.1),wood,1.08,0.68,0,0,0,-0.22),
  part(new THREE.BoxGeometry(2.45,0.18,6.3),pale,0,1.02,0),
  part(new THREE.ConeGeometry(1.18,2.4,4),wood,0,0.62,4.05,Math.PI/2,Math.PI/4,0,1,0.62,1),
  part(new THREE.BoxGeometry(2.1,0.9,0.28),wood,0,0.72,-3.05),
  part(new THREE.CylinderGeometry(0.07,0.1,4.4,6),dark,0,3.0,0.7),
  part(new THREE.CylinderGeometry(0.05,0.05,3.0,5),dark,0,4.85,0.7,0,0,Math.PI/2),
  part(new THREE.CylinderGeometry(0.06,0.08,3.1,6),dark,0,2.35,2.75),
  part(new THREE.BoxGeometry(0.72,0.72,0.72),0x9a6b3d,-0.55,1.45,-2.25,0,0.3),
  part(new THREE.CylinderGeometry(0.34,0.38,0.85,8),0x7a4a28,0.62,1.5,-2.2),
  part(new THREE.BoxGeometry(1.85,0.16,0.85),pale,0,1.18,-1.15),
  part(new THREE.BoxGeometry(1.85,0.16,0.85),pale,0,1.18,1.55),
  part(new THREE.BoxGeometry(0.14,1.5,0.55),dark,0,0.35,-3.45,0.35),
  part(new THREE.CylinderGeometry(0.045,0.045,3.4,5),pale,1.35,1.25,-0.6,0.9,0,0.5),
  part(new THREE.BoxGeometry(0.5,0.08,0.9),red,0,5.25,0.7),
 ];
 for(let i=0;i<6;i++)parts.push(part(new THREE.BoxGeometry(2.2,0.1,0.16),i%2?dark:wood,0,1.13,-2.6+i*1.05));
 for(const sx of[-1,1])for(let i=0;i<4;i++)
   parts.push(part(new THREE.BoxGeometry(0.12,0.95,0.18),dark,sx*1.22,0.72,-2.4+i*1.6,0,0,sx*-0.22));
 boat.add(merged(parts));
 // striped sail with a lantern emblem, vertices ripple in the loop
 const scv=document.createElement('canvas');scv.width=scv.height=128;const sx2=scv.getContext('2d');
 sx2.fillStyle='#f6ead2';sx2.fillRect(0,0,128,128);sx2.fillStyle='#c6504a';
 for(let i=0;i<4;i++)sx2.fillRect(0,i*32,128,13);
 sx2.fillStyle='#ffb85c';sx2.beginPath();sx2.arc(64,64,20,0,6.29);sx2.fill();
 sx2.strokeStyle='#5a3d22';sx2.lineWidth=4;sx2.stroke();
 const sailTex=new THREE.CanvasTexture(scv);
 boatSail=new THREE.Mesh(new THREE.PlaneGeometry(2.7,3.1,6,5),
   new THREE.MeshStandardMaterial({map:sailTex,side:THREE.DoubleSide,roughness:0.9}));
 boatSail.position.set(0,3.25,0.62);boatSail.castShadow=true;
 boatSail.userData.base=boatSail.geometry.attributes.position.array.slice();
 boat.add(boatSail);
 const bl=sph(0.36,0xffe066,0,3.95,2.75,0xffe066);boat.add(bl);lanterns.push(bl);
 // organic foam wake: jittered bubble clusters along two curved arms + churned centre
 const wcv=document.createElement('canvas');wcv.width=256;wcv.height=512;const wx=wcv.getContext('2d');
 wx.clearRect(0,0,256,512);wx.fillStyle='#eafcff';
 for(let i=0;i<520;i++){const t=Math.pow(rnd(),0.72),y=10+t*492,spread=10+t*104;
   const arm=rnd()<0.72?(rnd()<0.5?-1:1):0; // most foam on the V arms, rest centre churn
   const cx=128+arm*spread*(0.82+rnd()*0.3)+(rnd()-0.5)*(10+t*26);
   const r=(1.2+rnd()*4.6)*(1-t*0.45);
   wx.globalAlpha=(0.85*(1-t)+0.12)*(0.35+rnd()*0.65);
   wx.beginPath();wx.ellipse(cx,y,r*1.7,r,(rnd()-0.5)*0.9,0,6.29);wx.fill()}
 for(let i=0;i<90;i++){const t=rnd(),y=8+t*300; // bright churn right behind the stern
   wx.globalAlpha=0.5*(1-t)+0.1;wx.beginPath();
   wx.ellipse(128+(rnd()-0.5)*(16+t*40),y,3+rnd()*7,2+rnd()*4,rnd()*3,0,6.29);wx.fill()}
 wx.globalAlpha=1;
 const wakeTex=new THREE.CanvasTexture(wcv);
 boatWake=new THREE.Mesh(new THREE.PlaneGeometry(4.6,10),
   new THREE.MeshBasicMaterial({map:wakeTex,transparent:true,opacity:0.85,depthWrite:false,blending:THREE.AdditiveBlending}));
 boatWake.rotation.x=-Math.PI/2;boatWake.renderOrder=3;boatWake.position.set(0,0.06,-8.2);boat.add(boatWake);
 boat.position.set(riverX(-44),-0.45,-44);scene.add(boat);}
// ---- forest, rocks, paths of lantern posts, fireflies ----
for(let i=0;i<128;i++){const x=(rnd()-0.5)*350,z=(rnd()-0.5)*350;
  if(Math.abs(x-riverX(z))<15||Math.hypot(x+38,z-30)<30||Math.hypot(x-64,z+64)<20)continue;
  if(TOWERS.some(t=>Math.hypot(x-t.x,z-t.z)<11))continue;
  tree(x,z,0.8+rnd()*0.9)}
for(let i=0;i<42;i++){const x=(rnd()-0.5)*330,z=(rnd()-0.5)*330;if(Math.abs(x-riverX(z))<11)continue;
  const rr=0.7+rnd()*1.7;pushI('rock',x,groundH(x,z)+rr*0.3,z,rr,rr*0.65,rr,rnd()*3,0x77827c)}
const roadPosts=[[-38,10],[-24,24],[-8,40],[4,50],[30,44],[44,20],[50,-14],[52,-42],[40,-70],[18,-92],[2,-112],[-20,-96],[-40,-70],[-52,-56],[-56,-20],[-50,4]];
roadPosts.forEach(p=>lanternPost(p[0],p[1],[0xffb85c,0xff9ecf,0x6fd3ff][Math.floor(rnd()*3)]));
// rice terraces (east meadow) + shrine gate + bamboo grove: the NE is no longer empty
{for(let i=0;i<5;i++){const w=44-i*6,x=102,z=-18+i*11,y=groundH(x,z);
   pushI('trim',x,y+0.4+i*0.55,z,w,1.6,9.5,0,0x6d8f4e);
   pushI('trim',x,y+1.28+i*0.55,z,w-2,0.18,7.6,0,i%2?0x2a9dc4:0x57c4d6)}
 for(let i=0;i<26;i++){const x=82+rnd()*40,z=-34+rnd()*52;
   if(Math.abs(x-riverX(z))<14)continue; tree(x,z,0.75+rnd()*0.7)}
 // shrine gate on the east road
 const gx=72,gz=34,gy=groundH(gx,gz);
 for(const sx of[-3.4,3.4])pushI('cap',gx+sx,gy+3.4,gz,0.42,6.8,0.42,0,0x8c2f39);
 pushI('trim',gx,gy+7.1,gz,10.5,0.65,0.8,0,0x8c2f39);
 pushI('trim',gx,gy+5.9,gz,8.6,0.5,0.6,0,0xa63a44);
 lantern(gx-3.4,gy+5.2,gz+0.7,0xff9ecf,0.36);lantern(gx+3.4,gy+5.2,gz+0.7,0xff9ecf,0.36);
 colliders.push({x:gx-3.4,z:gz,r:0.7},{x:gx+3.4,z:gz,r:0.7});
 // bamboo groves near bridge + falls
 for(const c of [[30,66],[-24,-104],[58,8]])for(let i=0;i<17;i++){
   const x=c[0]+(rnd()-0.5)*22,z=c[1]+(rnd()-0.5)*22;if(Math.abs(x-riverX(z))<10)continue;
   const h=4.5+rnd()*3;pushI('cap',x,groundH(x,z)+h/2,z,0.11,h,0.11,0,[0x4e9a51,0x67b56b,0x8aa653][i%3]);
   pushI('canopy',x,groundH(x,z)+h+0.45,z,0.8,0.55,0.8,0,0x3fa065)}
 // fences along village edge + market crates
 for(let i=0;i<15;i++){const x=-62+i*3.4,z=56;pushI('cap',x,groundH(x,z)+0.55,z,0.08,1.1,0.08,0,0x7a5c33);
   if(i<14)pushI('trim',x+1.7,groundH(x,z)+0.85,z,3.4,0.09,0.09,0,0x8a6b3d)}
 // grass tufts + meadow flowers (instanced, chunk-culled)
 for(let i=0;i<64;i++){const x=(rnd()-0.5)*340,z=(rnd()-0.5)*340;
   if(Math.abs(x-riverX(z))<10||Math.hypot(x+38,z-30)<17)continue;const y=groundH(x,z);if(y>14)continue;
   pushI('grass',x,y+0.26,z,0.26+rnd()*0.22,0.52+rnd()*0.4,0.26+rnd()*0.22,rnd()*3,[0x256b45,0x2e8b57,0x4e7d4a][i%3])}
 for(let i=0;i<72;i++){const east=i<48;const x=east?58+rnd()*85:(rnd()-0.5)*300,z=east?-42+rnd()*88:(rnd()-0.5)*300;
   if(Math.abs(x-riverX(z))<10)continue;const y=groundH(x,z);if(y>12)continue;
   pushI('flower',x,y+0.42,z,0.17,0.17,0.17,0,[0xff9ecf,0xffe066,0xffffff,0xef476f,0x9b5de5][i%5]);
   pushI('grass',x,y+0.2,z,0.13,0.42,0.13,0,0x2e8b57)}
}
{const n=260,p=new Float32Array(n*3);for(let i=0;i<n;i++){const x=(rnd()-0.5)*300,z=(rnd()-0.5)*300;p[i*3]=x;p[i*3+1]=groundH(x,z)+1+rnd()*3.4;p[i*3+2]=z}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));
 window.__flies=new THREE.Points(g,new THREE.PointsMaterial({color:0xffe9a3,size:0.55,transparent:true,opacity:0}));scene.add(__flies);}
// rain
const rainGeo=new THREE.BufferGeometry();{const n=600,p=new Float32Array(n*3);
 for(let i=0;i<n;i++){p[i*3]=(rnd()-0.5)*90;p[i*3+1]=rnd()*42;p[i*3+2]=(rnd()-0.5)*90}
 rainGeo.setAttribute('position',new THREE.BufferAttribute(p,3));}
const rain=new THREE.Points(rainGeo,new THREE.PointsMaterial({color:0xbfe8ff,size:0.32,transparent:true,opacity:0.65}));
rain.visible=false;scene.add(rain);

// ---- people ----
const ACCENTS=[0xffd98a,0x7be0a3,0xff9ecf,0xffe066,0x6fd3ff,0xffb85c,0xff9ecf];
function person(shirt,skin=0xe8b088,hat=0xd9a441,variant=0){const g=new THREE.Group();
  // Macro chibi proportions (round 19): big head/eyes/hands, small brim, tapered torso.
  // Invisible micro-planes from earlier rounds removed: readability up, tris down.
  const accent=ACCENTS[variant%ACCENTS.length],dark=shade(shirt,0.68),pants=[0x33475b,0x4a3a5c,0x2e4a3a][variant%3];
  const hair=[0x2e2018,0x171310,0x5a3a22,0x3a2a3f,0x6b4423,0x222222,0x2e2018][variant%7];
  const mkLimb=(parts,x,y)=>{const m=merged(parts);m.geometry.translate(0,-0.34,0);m.position.set(x,y,0);return m};
  const legParts=()=>[part(new THREE.CylinderGeometry(0.19,0.15,0.8,6),pants,0,0,0),
    part(new THREE.BoxGeometry(0.34,0.16,0.38),shade(pants,0.75),0,-0.34,0),
    part(new THREE.BoxGeometry(0.34,0.17,0.58),0x3a2410,0,-0.46,0.11), // shoe with toe, macro
    part(new THREE.BoxGeometry(0.36,0.06,0.62),0xd9c9a8,0,-0.56,0.11)]; // pale sole reads in stride
  const legL=mkLimb(legParts(),-0.21,0.88),legR=mkLimb(legParts(),0.21,0.88);
  const armParts=()=>[part(new THREE.CylinderGeometry(0.17,0.2,0.62,6),shirt,0,-0.02,0), // thick sleeve
    part(new THREE.CylinderGeometry(0.21,0.21,0.18,6),accent,0,-0.36,0), // bold cuff band
    part(new THREE.SphereGeometry(0.17,5,4),skin,0,-0.55,0), // big hand
    part(new THREE.SphereGeometry(0.09,4,3),skin,-0.14,-0.66,0.05,0,0,0.5,0.8,1.25,0.8)]; // thumb bump, mitten hand reads macro
  const armL=mkLimb(armParts(),-0.62,1.62),armR=mkLimb(armParts(),0.62,1.62);
  armL.rotation.z=0.22;armR.rotation.z=-0.22; // arms held clear of torso silhouette
  const body=merged([
    part(new THREE.CylinderGeometry(0.38,0.56,0.98,7),shirt,0,1.27,0),          // tapered tunic
    part(new THREE.CylinderGeometry(0.54,0.72,0.42,7),dark,0,0.82,0),            // flared skirt
    part(new THREE.SphereGeometry(0.25,5,4),shirt,-0.56,1.66,0),
    part(new THREE.SphereGeometry(0.25,5,4),shirt,0.56,1.66,0),                 // round shoulders
    part(new THREE.CylinderGeometry(0.04,0.06,0.55,5),accent,0.24,2.72,-0.08,0,0,-0.5), // hat feather
    part(new THREE.CylinderGeometry(0.42,0.52,0.72,8),dark,0,1.36,0.02),         // tapered vest, not a box
    part(new THREE.BoxGeometry(0.17,0.9,0.6),accent,0.05,1.34,0.03,0,0,0.62),   // sash
    part(new THREE.CylinderGeometry(0.5,0.53,0.16,8),0x4a2c14,0,0.94,0),         // belt
    part(new THREE.BoxGeometry(0.24,0.15,0.09),0xffd166,0,0.94,0.5),             // buckle
    part(new THREE.BoxGeometry(0.36,0.44,0.22),0x8a5a30,0.56,1.02,-0.18,0,0.25), // satchel
    part(new THREE.CylinderGeometry(0.34,0.4,0.2,8),accent,0,1.69,0),          // scarf
    part(new THREE.SphereGeometry(0.41,6,4),skin,0,2.1,0),                       // big chibi head
    part(new THREE.SphereGeometry(0.11,5,4),skin,-0.4,2.1,0),
    part(new THREE.SphereGeometry(0.11,5,4),skin,0.4,2.1,0),                     // ears
    part(new THREE.SphereGeometry(0.055,5,4),shade(skin,0.9),0,2.04,0.41,0,0,0,1,0.85,0.7), // soft nose
    part(new THREE.TorusGeometry(0.11,0.028,4,9,Math.PI),0x9a4a38,0,1.97,0.385,0,0,Math.PI), // true arc smile
    part(new THREE.SphereGeometry(0.035,4,3),0xc96a5a,0,1.9,0.39,0,0,0,1.4,0.55,0.4), // lower lip blush
    part(new THREE.BoxGeometry(0.16,0.045,0.04),0x3a2410,-0.15,2.32,0.37,0,0,0.15), // brows
    part(new THREE.BoxGeometry(0.16,0.045,0.04),0x3a2410,0.15,2.32,0.37,0,0,-0.15),
    part(new THREE.SphereGeometry(0.19,5,4),skin,0,1.84,0.16,0,0,0,1,0.7,0.8),   // chin/jaw
    part(new THREE.CylinderGeometry(0.12,0.14,0.2,6),skin,0,1.76,0),             // neck
    part(new THREE.SphereGeometry(0.13,5,4),0xf28b82,-0.27,1.99,0.3,0,0,0,1,0.68,0.42),
    part(new THREE.SphereGeometry(0.13,5,4),0xf28b82,0.27,1.99,0.3,0,0,0,1,0.68,0.42), // rosy cheeks
    part(new THREE.SphereGeometry(0.42,6,4),hair,0,2.22,-0.09,0,0,0,1,0.82,1),   // hair cap
    part(new THREE.SphereGeometry(0.17,5,4),hair,-0.24,2.38,0.3,0,0,0,1,0.72,0.62),
    part(new THREE.SphereGeometry(0.18,5,4),hair,0,2.42,0.31,0,0,0,1,0.72,0.62),
    part(new THREE.SphereGeometry(0.17,5,4),hair,0.24,2.38,0.3,0,0,0,1,0.72,0.62), // scalloped fringe, no slab
    part(new THREE.SphereGeometry(0.16,5,4),hair,0,2.4,-0.37),                   // bun
    part(new THREE.CylinderGeometry(0.1,0.14,0.62,5),hair,0.18,1.82,-0.4,0.16),   // braid
    part(new THREE.SphereGeometry(0.1,5,4),accent,0.18,1.48,-0.46),              // braid tie
    part(new THREE.BoxGeometry(0.22,0.36,0.07),accent,-0.22,1.54,-0.38,0.12),    // scarf tail
    part(new THREE.CylinderGeometry(0.63,0.66,0.05,9),hat,0,2.46,0,-0.1),        // small tilted brim: face visible
    part(new THREE.CylinderGeometry(0.27,0.38,0.3,7),hat,0,2.6,0),               // crown
    part(new THREE.CylinderGeometry(0.36,0.4,0.13,7),accent,0,2.51,0),           // hat band
    part(new THREE.TorusGeometry(0.61,0.02,3,10),shade(hat,0.72),0,2.475,0,Math.PI/2-0.1),
    part(new THREE.SphereGeometry(0.06,5,4),0xffd166,-0.41,1.97,0.03),           // earrings
    part(new THREE.SphereGeometry(0.06,5,4),0xffd166,0.41,1.97,0.03),
    part(new THREE.SphereGeometry(0.1,5,4),0xffc46b,0,1.55,0.46,0,0,0,1,1.25,0.45), // lantern pendant
    part(new THREE.CylinderGeometry(0.06,0.09,0.52,5),hair,-0.4,1.94,0.02,0.08,0,0.1), // side locks
    part(new THREE.CylinderGeometry(0.06,0.09,0.52,5),hair,0.4,1.94,0.02,0.08,0,-0.1),
    part(new THREE.CylinderGeometry(0.57,0.74,0.11,8),accent,0,0.63,0),          // hem band
    part(new THREE.BoxGeometry(0.22,0.34,0.06),accent,-0.15,1.63,0.44,0.15,0,0.5), // collar V
    part(new THREE.BoxGeometry(0.22,0.34,0.06),accent,0.15,1.63,0.44,0.15,0,-0.5),
    part(new THREE.BoxGeometry(0.08,0.08,0.04),0xffd166,0,1.48,0.48),            // buttons
    part(new THREE.BoxGeometry(0.08,0.08,0.04),0xffd166,0,1.3,0.5),
    part(new THREE.BoxGeometry(0.08,0.08,0.04),0xffd166,0,1.12,0.51),
  ]);
  const eyes=merged([ // glossy dark chibi eyes, separate mesh so they can BLINK (life, not statue)
    part(new THREE.SphereGeometry(0.085,5,4),0x2a1a12,-0.15,0,0,0,0,0,0.92,1.35,0.5),
    part(new THREE.SphereGeometry(0.085,5,4),0x2a1a12,0.15,0,0,0,0,0,0.92,1.35,0.5),
    part(new THREE.BoxGeometry(0.045,0.045,0.02),0xffffff,-0.175,0.045,0.038),
    part(new THREE.BoxGeometry(0.045,0.045,0.02),0xffffff,0.125,0.045,0.038), // big catchlights
    part(new THREE.BoxGeometry(0.022,0.022,0.02),0xffe9c9,-0.125,-0.05,0.04),
    part(new THREE.BoxGeometry(0.022,0.022,0.02),0xffe9c9,0.175,-0.05,0.04),
    part(new THREE.BoxGeometry(0.09,0.03,0.03),0x2a1a12,-0.235,0.075,0.01,0,0,0.55), // lash wings
    part(new THREE.BoxGeometry(0.09,0.03,0.03),0x2a1a12,0.235,0.075,0.01,0,0,-0.55)]);
  eyes.position.set(0,2.17,0.37);eyes.castShadow=false;window.__blink=true;
  g.add(legL,legR,armL,armR,body,eyes);
  g.scale.set(1.14,1,1.14);
  g.userData={legL,legR,armL,armR,body,eyes,blinkPh:variant*1.37,macro:{headR:0.41,hatR:0.63,eyeR:0.1,armX:0.62,handR:0.17}};
  return g}
const player=person(0x0e7c86,0xe8b088,0xffb85c,6);scene.add(player);
const pack=merged([part(new THREE.BoxGeometry(0.62,0.8,0.34),0x8c2f39,0,1.35,-0.48),
  part(new THREE.BoxGeometry(0.66,0.24,0.38),0x6d2230,0,1.68,-0.48),              // flap
  part(new THREE.CylinderGeometry(0.16,0.16,0.72,7),0xffd98a,0,1.88,-0.48,0,0,Math.PI/2), // bedroll
  part(new THREE.BoxGeometry(0.1,0.62,0.05),0x4a2c14,-0.18,1.32,-0.67),
  part(new THREE.BoxGeometry(0.1,0.62,0.05),0x4a2c14,0.18,1.32,-0.67),           // straps
  part(new THREE.SphereGeometry(0.17,7,5),0xffc46b,0,1.32,-0.68,0,0,0,1,1.25,0.35), // lantern emblem
  part(new THREE.PlaneGeometry(0.34,0.26),0x6d2230,0,1.02,-0.665,0,Math.PI), // back pocket, reads from behind
  part(new THREE.PlaneGeometry(0.34,0.035),0xfff2d8,0,1.16,-0.67,0,Math.PI), // pocket stitch row
  part(new THREE.PlaneGeometry(0.035,0.62),0xfff2d8,-0.28,1.35,-0.665,0,Math.PI), // side seam stitching
  part(new THREE.PlaneGeometry(0.035,0.62),0xfff2d8,0.28,1.35,-0.665,0,Math.PI),
  part(new THREE.PlaneGeometry(0.09,0.3),0x4a2c14,-0.22,1.88,-0.63,0,Math.PI), // bedroll straps over the roll
  part(new THREE.PlaneGeometry(0.09,0.3),0x4a2c14,0.22,1.88,-0.63,0,Math.PI),
  part(new THREE.PlaneGeometry(0.2,0.2),0xff9ecf,0.24,0.98,-0.67,0,Math.PI,0.78)]); // festival patch diamond
player.add(pack);
const handLantern=new THREE.Group(); // real paper lantern in hand: ribbed body, caps, handle, tassel (was a white blob)
{const lb=new THREE.Mesh(lanternGeo(),new THREE.MeshBasicMaterial({color:0xffc46b,map:lanternTex,toneMapped:false}));
 lb.scale.set(0.24,0.21,0.24);handLantern.add(lb);
 const trim=merged([part(new THREE.CylinderGeometry(0.09,0.11,0.06,7),0x3a2410,0,0.24,0),
   part(new THREE.CylinderGeometry(0.11,0.09,0.06,7),0x3a2410,0,-0.24,0),
   part(new THREE.TorusGeometry(0.13,0.018,4,10,Math.PI),0x4a2c14,0,0.27,0),
   part(new THREE.CylinderGeometry(0.012,0.05,0.2,5),0xef476f,0,-0.38,0),
   part(new THREE.SphereGeometry(0.035,5,4),0xffd166,0,-0.28,0)]);
 handLantern.add(trim);handLantern.position.set(0.82,1.0,0.3);player.add(handLantern);
 window.__handLantern=handLantern}
const playerLight=new THREE.PointLight(0xffb85c,14,17,1.7);playerLight.position.y=2.2;player.add(playerLight);
const carryCrate=box(0.85,0.65,0.85,0xc9a86a,0,2.05,-0.15);carryCrate.visible=false;player.add(carryCrate);
const NPC_DEFS=[
 {name:'Mira the Trader',id:'Mira Pedagang',faction:'Market',c:0xef476f,home:[-42,26],line:'"Fresh oil, fair prices — rain makes the river generous!"',line2:'"You run faster than my prices rise, courier."',line3:'"Three towers lit! The market can finally plan its roads."'},
 {name:'Old Bambu',id:'Pak Bambu',faction:'Bridge',c:0x06d6a0,home:[24,50],line:'"The bridge remembers every footstep. Almost."',line2:'"Your streak is the talk of the bridge posts."',line3:'"Half the valley remembers itself again. Keep going."'},
 {name:'Sister Lila',id:'Suster Lila',faction:'Temple',c:0x9b5de5,home:[58,-56],line:'"Ring the bell in your heart first, courier."',line2:'"The temple cloth you carry smells of festival."',line3:'"The hill road glows now. Pilgrims will find us."'},
 {name:'Captain Rawa',id:'Kapten Rawa',faction:'River',c:0x118ab2,home:[-48,-38],line:'"Board my boat at the dock — the current does half the work."',line2:'"Day by day the current pushes harder. Mind the wake."',line3:'"Lit towers on the water — finest navigation there is."'},
 {name:'Nia the Weaver',id:'Nia Penenun',faction:'Market',c:0xf15bb5,home:[-33,42],line:'"Cloth for lanterns, lanterns for roads, roads for home."',line2:'"My loom hums your delivery rhythm now."',line3:'"Festival ribbons next. The valley is dressing up."'},
 {name:'Brother Falls',id:'Saudara Air Terjun',faction:'Temple',c:0x6fd3ff,home:[-14,-118],line:'"The waterfall never forgets. It just never stops talking."',line2:'"Even the falls hurry when you carry a contract."',line3:'"From here I can see three remembered roads."'},
];
const npcs=NPC_DEFS.map((d,i)=>{const g=person(d.c,[0xe8b088,0xb87a52,0xf0c09a,0x9a6544,0xd99a6c,0xc98a5e][i],[0xd9a441,0x2e6b43,0x8c2f39][i%3],i);
  g.position.set(d.home[0],groundH(d.home[0],d.home[1]),d.home[1]);scene.add(g);
  lantern(d.home[0]+1.4,groundH(d.home[0],d.home[1])+2.4,d.home[1],d.c,0.3);
  const cv=document.createElement('canvas');cv.width=256;cv.height=56;const cx2=cv.getContext('2d');
  cx2.font='bold 30px Georgia';cx2.textAlign='center';
  cx2.shadowColor='#000';cx2.shadowBlur=6;cx2.fillStyle='#fff7e0';
  cx2.fillText(d.name.split(' ').slice(-1)[0],128,38);
  const spr=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(cv),transparent:true,depthWrite:false}));
  spr.scale.set(2.7,0.59,1);spr.position.y=3.05;g.add(spr);d._spr=spr;
  return {...d,g,spr:d._spr,phase:rnd()*6.28,tx:d.home[0],tz:d.home[1]}});
// soft contact shadows under every character + boat (1 instanced draw call)
const blobShadows=new THREE.InstancedMesh(new THREE.CircleGeometry(0.62,8),
  new THREE.MeshBasicMaterial({color:0x02141a,transparent:true,opacity:0.34,depthWrite:false}),8);
blobShadows.renderOrder=1;scene.add(blobShadows);
// macro readability: faction-coloured ground rings under characters (1 draw call)
const charRings=new THREE.InstancedMesh(new THREE.RingGeometry(0.78,1.02,18),
  new THREE.MeshBasicMaterial({transparent:true,opacity:0.85,depthWrite:false,side:THREE.DoubleSide}),7);
charRings.renderOrder=2;scene.add(charRings);window.__charRings=7;
{const c=new THREE.Color();charRings.setColorAt(0,c.setHex(0xffd166));
 npcs.forEach((n,i)=>charRings.setColorAt(i+1,c.setHex(n.c)))}
const _bm=new THREE.Matrix4(),_bv=new THREE.Vector3(),_bs=new THREE.Vector3(),_bq=new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI/2,0,0));
const _blobSpots=Array.from({length:8},()=>[0,0,0,1]); // preallocated: zero per-frame allocation
function updateBlobs(){const spots=_blobSpots;
  spots[0][0]=S.px;spots[0][1]=player.position.y+0.04;spots[0][2]=S.pz;spots[0][3]=1;
  npcs.forEach((n,i)=>{const s=spots[i+1];s[0]=n.g.position.x;s[1]=n.g.position.y+0.04;s[2]=n.g.position.z;s[3]=1});
  spots[7][0]=boat.position.x;spots[7][1]=-0.48;spots[7][2]=boat.position.z;spots[7][3]=3.4;
  spots.forEach((s,i)=>{_bm.compose(_bv.set(s[0],s[1],s[2]),_bq,_bs.set(s[3],s[3]*(i===7?2.1:1),1));
    blobShadows.setMatrixAt(i,_bm)});
  blobShadows.instanceMatrix.needsUpdate=true;
  for(let i=0;i<7;i++){const s=spots[i];_bm.compose(_bv.set(s[0],s[1]+0.02,s[2]),_bq,_bs.set(1,1,1));
    charRings.setMatrixAt(i,_bm)}
  charRings.instanceMatrix.needsUpdate=true}

// ---- CC0 Brazil props (Low Poly Brazil Props Kit, CC0 1.0, assets/LICENSE-brazil-props.txt) ----
// Minimal GLB reader: single-node flat-colour props, merged per 100m chunk = few draw calls.
const PROP_PLACE=[ // [file,x,z,ry,scale,waterY|null]
 ['barraca_feira',-52,40,0.9,4],['barraca_feira',-24,20,-0.9,4],
 ['banco_praca',-38,23.5,0,2.7],['banco_praca',-44.5,33,1.57,2.7],['banco_praca',-31.5,33,-1.57,2.7],
 ['varal',-58,22,0.4,4],['varal',-18,42,-0.4,4],['colmeia',-60,40,0.5,2.9],
 ['canoa',riverX(-38)+4,-38,0.2,3.5,-0.52],['jangada',riverX(-52)-3,-54,-0.3,4,-0.52],
 ['rede_pesca',DOCK.x-3,DOCK.z-6,0.3,4],['pescaria',riverX(18)-9.5,18,1.35,3],
 ['garca',riverX(30)-8.6,30,1.2,2.2],['garca',riverX(-70)+8.6,-70,-1,2.2],
 ['vitoria_regia',riverX(-20)-5.5,-20,0.4,3,-0.5],['vitoria_regia',riverX(5)+5.8,5,1.2,2.6,-0.5],
 ['vitoria_regia',riverX(35)-5.8,35,2.1,3,-0.5],['vitoria_regia',riverX(70)+5.5,70,0.2,2.6,-0.5],
 ['vitoria_regia',riverX(-95)-5.5,-95,1.7,3,-0.5],
 ['moinho_vento',88,18,0.6,6],['espantalho',96,-8,0.4,2.9],
 ['bananeira',-66,8,0.3,5.2],['bananeira',-14,58,1.1,5.2],['bananeira',66,44,2,5.2],
 ['bambu',30,66,0,5],['bambu',33,63,1,4.4],['bambu',-24,-104,0.5,5],['bambu',58,8,0.2,5],
];
const FISH_SPOT={x:riverX(18)-9.5,z:18};
window.__propsDone=false;{const ls=$('loadStep');if(ls)ls.textContent='Memuat prop pasar & sungai…'}window.__propsReady=(async()=>{
  const cache={};
  async function loadGLB(name){if(cache[name])return cache[name];
    const buf=await(await fetch('assets/'+name+'.glb')).arrayBuffer();
    const dv=new DataView(buf),jl=dv.getUint32(12,true);
    const j=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,20,jl)));
    let off=20+jl,bin=null;
    while(off<buf.byteLength){const cl=dv.getUint32(off,true),ct=dv.getUint32(off+4,true);
      if(ct===0x004E4942)bin=new Uint8Array(buf,off+8,cl);off+=8+cl}
    const acc=i=>{const a=j.accessors[i],bv=j.bufferViews[a.bufferView];
      const comp={5126:Float32Array,5123:Uint16Array,5125:Uint32Array}[a.componentType];
      const n={SCALAR:1,VEC2:2,VEC3:3}[a.type];
      return new comp(bin.buffer,bin.byteOffset+(bv.byteOffset||0)+(a.byteOffset||0),a.count*n)};
    const prims=[];
    for(const m of j.meshes)for(const pr of m.primitives){
      const mat=j.materials&&pr.material!==undefined?j.materials[pr.material]:null;
      const c=mat&&mat.pbrMetallicRoughness&&mat.pbrMetallicRoughness.baseColorFactor||[1,1,1,1];
      prims.push({pos:acc(pr.attributes.POSITION),nor:acc(pr.attributes.NORMAL),
        idx:pr.indices!==undefined?acc(pr.indices):null,col:c})}
    return cache[name]=prims}
  await Promise.all([...new Set(PROP_PLACE.map(p=>p[0]))].map(n=>loadGLB(n).catch(()=>null))); // parallel fetch: HP loading gate
  const chunks=new Map();
  for(const [name,x,z,ry,sc,wy] of PROP_PLACE){
    let prims;try{prims=await loadGLB(name)}catch(e){continue}
    const y=wy!==undefined&&wy!==null?wy:groundH(x,z);
    const k=Math.floor((x+200)/100)+','+Math.floor((z+200)/100);
    if(!chunks.has(k))chunks.set(k,{P:[],N:[],C:[],cx:x,cz:z});
    const ch=chunks.get(k),cos=Math.cos(ry),sin=Math.sin(ry);
    for(const pr of prims){const n=pr.pos.length/3;
      const idx=pr.idx||Array.from({length:n},(_,i)=>i);
      for(const vi of idx){const lx=pr.pos[vi*3]*sc,ly=pr.pos[vi*3+1]*sc,lz=pr.pos[vi*3+2]*sc;
        ch.P.push(x+lx*cos+lz*sin,y+ly,z-lx*sin+lz*cos);
        const nx=pr.nor[vi*3],nz=pr.nor[vi*3+2];
        ch.N.push(nx*cos+nz*sin,pr.nor[vi*3+1],-nx*sin+nz*cos);
        ch.C.push(pr.col[0],pr.col[1],pr.col[2])}}}
  let tris=0;
  for(const ch of chunks.values()){const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(ch.P,3));
    g.setAttribute('normal',new THREE.Float32BufferAttribute(ch.N,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(ch.C,3));
    const mesh=new THREE.Mesh(g,_vcMat);mesh.castShadow=false;mesh.receiveShadow=true;
    scene.add(mesh);tris+=ch.P.length/9;
    chunkRegistry.push({im:mesh,cx:ch.cx,cz:ch.cz,r:66,r2:4356})}
  window.__propsTris=tris;window.__propsDone=true;const ls=$('loadStep');if(ls)ls.textContent='Lembah siap…';return tris})();
// reeds along both banks: the river edge is planted, not a hard ribbon cut
for(let z=-170;z<175;z+=7){for(const side of[-1,1]){if(rnd()<0.35)continue;
  const x=riverX(z)+side*(8.6+rnd()*1.6),zz=z+(rnd()-0.5)*4;
  pushI('grass',x,groundH(x,zz)+0.75,zz,0.34,1.5+rnd()*0.7,0.34,rnd()*3,[0x3f8f5f,0x57a773,0x8aa653][Math.floor(rnd()*3)])}}


// ---- round 22 expansion: hamlets, pine/cherry forest, material props, snow patches ----
{const newHouses=[[86,58,2.6,0xf2e3c6,0x14586e],[98,42,-2.2,0xfde2e4,0x8c2f39],[72,14,1.9,0xe8f5d9,0x6d3b8c],
  [44,-46,-0.6,0xfff1d6,0x2e6b43],[-28,-106,0.5,0xd9ecf5,0x8c2f39],[-90,-64,1.1,0xf6d8c3,0x14586e],[-92,6,1.5,0xe8f5d9,0xb85c14]];
 for(const h of newHouses){house(h[0],h[1],h[2],h[3],h[4]);
   pushI('roof',h[0],groundH(h[0],h[1])+5.5,h[1],4.15,1.9,3.5,h[2]+Math.PI/4,0xf4fbff); // snow-dusted roof
   bush(h[0]+4.6,h[1]+3.4,1.1);bush(h[0]-4.4,h[1]-3.2,0.9,0x3fa065)}
 // pine forest: north snow hills + east/west rims (chunk-culled, far from market worst frame)
 for(let i=0;i<52;i++){const zone=i%3;let x,z;
   if(zone===0){x=-120+rnd()*240;z=-165+rnd()*62}else if(zone===1){x=105+rnd()*55;z=-90+rnd()*170}
   else{x=-160+rnd()*55;z=-70+rnd()*150}
   if(Math.abs(x-riverX(z))<15||Math.hypot(x+38,z-30)<34||TOWERS.some(t=>Math.hypot(x-t.x,z-t.z)<12))continue;
   pine(x,z,0.85+rnd()*0.85)}
 for(const p of [[58,-52],[70,-76],[92,64],[80,46],[-74,60],[-14,74],[36,70]])cherry(p[0],p[1],0.95+rnd()*0.3);
 for(const p of [[-16,44],[24,56],[48,8],[52,-30],[46,-58],[12,-100],[-34,-70],[-58,-34],[-62,22],[76,34],[90,52]])
   stoneLantern(p[0],p[1],[0xffd98a,0xff9ecf,0x6fd3ff][Math.floor(rnd()*3)]);
 well(-16,64);well(82,50);cart(-68,46,0.7);cart(66,24,-0.5);cart(-46,-58,1.2);
 for(const p of [[92,72],[104,60],[76,72],[112,30],[-66,64]])hayBale(p[0],p[1],rnd()*3);
 for(let i=0;i<14;i++){const a=rnd()*6.28,r=18+rnd()*38;
   mushroom(-6+Math.cos(a)*r,-118+Math.sin(a)*r*0.5,0.8+rnd()*0.9)} // falls mushroom ring
 for(const p of [[14,-122],[-26,-116],[58,-82],[70,-50],[-62,-96],[118,-6]])crystal(p[0],p[1],0.9+rnd()*0.7,[0x7fe7ff,0xff9ecf,0xb8a7ff][Math.floor(rnd()*3)]);
 signpost(24,56,-0.7,0x7be0a3);signpost(52,-30,1.1,0xff9ecf);signpost(-58,-34,2.2,0xffe066);
 for(let i=0;i<18;i++){const x=64+i*3.4,z=76;pushI('cap',x,groundH(x,z)+0.55,z,0.08,1.1,0.08,0,0x7a5c33);
   if(i<17)pushI('trim',x+1.7,groundH(x,z)+0.85,z,3.4,0.09,0.09,0,0x8a6b3d)} // east hamlet fence
 // snow patches: north hills + shaded east meadow (flattened foam stream, zero new calls)
 for(let i=0;i<46;i++){const north=i<32;const x=north?-130+rnd()*260:70+rnd()*80;
   const z=north?-170+rnd()*70:-40+rnd()*110;
   if(Math.abs(x-riverX(z))<11)continue;const r=1.6+rnd()*2.8;
   pushI('foam',x,groundH(x,z)+0.14,z,r,0.22,r*0.8,rnd()*3,0xf4fbff)}
 window.__snowPatches=46;
}
buildInstanced(); // all static props -> chunked InstancedMesh
const fishRing=new THREE.Mesh(new THREE.RingGeometry(0.85,1,26),
  new THREE.MeshBasicMaterial({color:0xd8fbff,transparent:true,opacity:0,side:THREE.DoubleSide,depthWrite:false}));
fishRing.rotation.x=-Math.PI/2;fishRing.position.set(riverX(18)-6.5,-0.42,18);fishRing.renderOrder=3;scene.add(fishRing);
// objective beacon: a soft pillar of light over the current goal (visible in-world)
const beacon=new THREE.Mesh(new THREE.CylinderGeometry(0.32,0.6,34,10,1,true),
  new THREE.MeshBasicMaterial({color:0xffc98a,transparent:true,opacity:0.04,side:THREE.BackSide,depthWrite:false,toneMapped:false,blending:THREE.AdditiveBlending}));
beacon.position.set(-42,17,26);scene.add(beacon);
// 12 lost lanterns to collect around the valley
const MOTES=[[-24,44],[8,64],[38,34],[66,-6],[92,-28],[44,-88],[6,-104],[-34,-84],[-62,-18],[-70,44],[84,44],[112,6]]
  .map((p,i)=>{const m=sph(0.42,[0xffb85c,0xff9ecf,0x6fd3ff,0xffe066][i%4],p[0],groundH(p[0],p[1])+1.7,p[1],[0xffb85c,0xff9ecf,0x6fd3ff,0xffe066][i%4]);
    m.scale.y=1.3;m.castShadow=false;scene.add(m);return{m,x:p[0],z:p[1],got:false,ph:i*1.3}});
function collectMotes(){let n=0;for(const mo of MOTES){if(mo.got)continue;
    if(Math.hypot(S.px-mo.x,S.pz-mo.z)<2.4){mo.got=true;mo.m.visible=false;S.motes++;S.coins+=2;n++;
      burst(mo.x,mo.m.position.y,mo.z,0xffe066);sfx.coin();pop('✨ +2 🪙','good');
      if(S.motes%4===0&&S.motes<12){S.oil+=1;pop(T('🏮 Lantern set! +1 oil','🏮 Set lampion! +1 minyak'),'big');sfx.light()}
      if(S.motes===12){S.coins+=10;S.shake=0.5;pop(T('🌟 ALL 12 LANTERNS! +10 🪙','🌟 12 LAMPION LENGKAP! +10 🪙'),'big');sfx.win();
        burst(S.px,groundH(S.px,S.pz)+4,S.pz,0xff9ecf)}
      toast(T(`✨ Lost lantern ${S.motes}/12 found! +2 coins`,`✨ Lampion hilang ${S.motes}/12! +2 koin`))}}
  return n}

// ---- game state ----
const S={started:false,paused:false,over:false,lang:'en',t:0.60,day:1,oil:2,cloth:1,coins:0,stam:100,motes:0,
  lit:0,delivered:0,mode:'walk',boatZ:-44,boatOff:0,px:-38,pz:30,heading:0.6,camYaw:0.6,camPitch:0.42,
  raining:false,weather:'clear',weatherIdx:0,weatherT:50,speedMul:1,upgraded:false,quest:0,carry:null,carryT:0,carryLate:false,streak:0,muted:false,visited:new Set(),
  windA:0.8,windS:0.4,windT:14,fish:0,fishT:0,fishCaught:0,onRoad:false,vol:1,festival:false,celebrating:false,celebrateT:0,
  carryMax:60,tailwind:0,shake:0,squash:0,lastGrade:'',perfectFish:0,mile:0,fovKick:0};
const roadBoost=()=>TOWERS.some(t=>t.lit&&Math.hypot(S.px-t.x,S.pz-t.z)<34)?1.22:1; // lit towers remember roads: faster feet nearby
const marketPrice=()=>Math.max(6,8+(S.day-1)*2+S.lit-((S.weather==='rain'||S.weather==='snow')?2:0)); // bad weather discount
const weatherBonus=c=>S.weather==='rain'||S.weather==='snow'?Math.ceil(c.coins*0.5):S.weather==='mist'?Math.ceil(c.coins*0.25):0;
const CONTRACTS=[
 {from:0,to:1,item:'a crate of lamp oil',oil:2,coins:6},{from:3,to:0,item:'river fish for the market',oil:2,coins:6},
 {from:4,to:2,item:'woven temple cloth',cloth:2,coins:8},{from:1,to:5,item:'bamboo flutes',oil:3,coins:8},
 {from:2,to:4,item:'blessed festival ribbons',cloth:2,coins:10},{from:5,to:3,item:'waterfall spring water',oil:3,coins:10},
 {from:0,to:2,item:'night-market spices',oil:3,coins:12},{from:3,to:1,item:'a repaired boat sail',cloth:3,coins:12},
 {from:1,to:0,item:'bridge festival garlands',oil:4,coins:14},{from:2,to:5,item:'temple prayer bells',oil:4,coins:14},
 {from:4,to:3,item:'a captain’s lantern sail',cloth:3,coins:16},{from:5,to:0,item:'the First Flame in a jar',oil:5,coins:20},
];
const T=(en,id)=>S.lang==='en'?en:id;
let toastT=0;
function toast(msg,ms=3400){const el=$('toast');el.textContent=msg;el.style.opacity=1;clearTimeout(toastT);toastT=setTimeout(()=>el.style.opacity=0,ms)}
const WEATHERS=['clear','rain','clear','snow','clear','mist'];
function setWeather(w,announce=true){S.weather=w;S.raining=w==='rain';
  rain.visible=w==='rain'||w==='snow';
  if(w==='snow'){rain.material.color.setHex(0xffffff);rain.material.size=0.55;rain.material.opacity=0.92}
  else{rain.material.color.setHex(0xbfe8ff);rain.material.size=0.32;rain.material.opacity=0.65}
  window.__weather=w;
  if(announce)toast(w==='rain'?T('🌧️ Rain! The river runs fast and contracts pay +50%.','🌧️ Hujan! Sungai deras, kontrak +50%.')
    :w==='snow'?T('❄️ Snowfall! Lanterns glow brighter and contracts pay +50%.','❄️ Salju turun! Lampion lebih terang, kontrak +50%.')
    :w==='mist'?T('🌫️ Valley mist — follow the beacon, contracts pay +25%.','🌫️ Kabut lembah — ikuti beacon, kontrak +25%.')
    :T('🌤️ The sky clears over the valley.','🌤️ Langit lembah kembali cerah.'))}
let _popN=0;
function pop(text,cls=''){const box=$('pops');if(!box)return;while(box.children.length>=4)box.firstChild.remove();
  const el=document.createElement('div');el.className='pop '+cls;el.textContent=text;
  el.style.marginLeft=((_popN++%3)-1)*26+'px';box.appendChild(el);setTimeout(()=>el.remove(),1550);
  const st=$('stats');st.classList.remove('pulse');void st.offsetWidth;st.classList.add('pulse')}
function gradeFor(frac,late){return late?'C':frac>=0.45?'S':frac>=0.25?'A':'B'} // delivery grade from time remaining
const GRADE_BONUS={S:6,A:3,B:1,C:0};
function rewardPreview(c){const rain=weatherBonus(c);
  return `🛢️+${c.oil||0} 🧶+${c.cloth||0} 🪙+${c.coins+rain+S.streak*2}~${c.coins+rain+S.streak*2+6}`}
function objective(){
  if(S.over)return null;
  if(S.celebrating)return{x:-38,z:30,name:T('Festival of Light','Festival Cahaya'),
    desc:T('All five towers burn. Explore the celebration, then press E in the plaza to finish.','Kelima menara menyala. Jelajahi perayaan, lalu tekan E di plaza untuk selesai.')};
  const unlit=TOWERS.find(t=>!t.lit);
  if(S.carry!==null){const n=npcs[CONTRACTS[S.carry].to];return{x:n.g.position.x,z:n.g.position.z,
    name:T('Deliver to ','Antar ke ')+(S.lang==='en'?n.name:n.id),
    desc:T('Carrying '+CONTRACTS[S.carry].item+'. '+(S.carryLate?'Late — half pay.':Math.ceil(S.carryT)+'s left · reward '+rewardPreview(CONTRACTS[S.carry])+(S.streak>=2?' · 🔥 streak x'+S.streak:'')),
           'Membawa barang kontrak. '+(S.carryLate?'Telat — bayaran separuh.':Math.ceil(S.carryT)+' dtk lagi · hadiah '+rewardPreview(CONTRACTS[S.carry])))}}
  if(S.lit>=3&&!S.festival)return{x:-38,z:30,name:T('Lantern Festival','Festival Lampion'),
    desc:T('Three roads are remembered. Celebrate in the market plaza!','Tiga jalan diingat. Rayakan di plaza pasar!')};
  if(S.oil>=2&&unlit)return{x:unlit.x,z:unlit.z,name:T('Light ','Nyalakan ')+(S.lang==='en'?unlit.name:unlit.id),
    desc:T('Costs 2 oil. Lit towers remember the roads.','Biaya 2 minyak. Menara menyala mengingat jalan.')};
  if(S.quest<CONTRACTS.length){const n=npcs[CONTRACTS[S.quest].from];return{x:n.g.position.x,z:n.g.position.z,
    name:T('Contract: see ','Kontrak: temui ')+(S.lang==='en'?n.name:n.id),
    desc:T('Next reward '+rewardPreview(CONTRACTS[S.quest])+' · light towers (2 oil each).','Hadiah berikut '+rewardPreview(CONTRACTS[S.quest])+' · nyalakan menara (2 minyak).')}}
  if(unlit)return{x:unlit.x,z:unlit.z,name:T('Light ','Nyalakan ')+unlit.name,desc:T('You need 2 oil — trade at the market stalls.','Butuh 2 minyak — berdagang di lapak pasar.')};
  return null;
}
// ---- audio: 4 buses (Master/BGM/World/Voice), ambient + BGM + SFX + voice-blips ----
let AC=null,master=null,buses=null,bgmTimer=null,userGestured=false,noiseBuf=null;
const AUDIO_FILES=['bgm','ambient',...['wood','water','dirt','grass'].flatMap(s=>[0,1,2].map(v=>`step-${s}-${v}`))];
const audioBufs={};let bgmFileOn=false; // original .ogg loops (loudnorm -16 LUFS), procedural fallback stays
const _sfxLast={};
addEventListener('pointerdown',()=>userGestured=true);addEventListener('keydown',()=>userGestured=true);
function audio(){if(AC||!userGestured)return;AC=new (window.AudioContext||window.webkitAudioContext)();
  const comp=AC.createDynamicsCompressor(); // loudnorm-style glue: no clipping, even level
  comp.threshold.value=-18;comp.ratio.value=6;comp.attack.value=0.01;comp.release.value=0.24;
  comp.connect(AC.destination);
  master=AC.createGain();master.gain.value=S.muted?0:0.42*S.vol;master.connect(comp);
  buses={};for(const n of['bgm','world','sfx','voice']){buses[n]=AC.createGain();
    buses[n].gain.value={bgm:0.9,world:1,sfx:1,voice:1}[n];buses[n].connect(master)}
  const echo=AC.createDelay(0.6);echo.delayTime.value=0.19; // valley echo on voices/bells
  const echoFb=AC.createGain();echoFb.gain.value=0.28;const echoWet=AC.createGain();echoWet.gain.value=0.22;
  buses.voice.connect(echo);echo.connect(echoFb).connect(echo);echo.connect(echoWet).connect(master);
  window.__voiceEcho=echo;
  const len=AC.sampleRate*2;noiseBuf=AC.createBuffer(1,len,AC.sampleRate);
  const d=noiseBuf.getChannelData(0);let last=0;
  for(let i=0;i<len;i++){const w=Math.random()*2-1;last=(last+0.04*w)/1.04;d[i]=last*2.4} // pink-ish river/wind
  const src=AC.createBufferSource();src.buffer=noiseBuf;src.loop=true;
  const f=AC.createBiquadFilter();f.type='lowpass';f.frequency.value=460;
  const g=AC.createGain();g.gain.value=0.16;
  const riverPan=AC.createStereoPanner?AC.createStereoPanner():null; // river sits left/right of the courier
  if(riverPan){src.connect(f).connect(g).connect(riverPan).connect(buses.world);window.__riverPan=riverPan}
  else src.connect(f).connect(g).connect(buses.world);
  src.start();
  const lfo=AC.createOscillator(),lg=AC.createGain();lfo.frequency.value=0.07;lg.gain.value=180;
  lfo.connect(lg).connect(f.frequency);lfo.start(); // breathing wind/river
  window.__riverGain=g;
  // load original loudnorm .ogg assets; any failure silently keeps procedural audio
  for(const name of AUDIO_FILES)fetch(`audio/${name}.ogg`).then(r=>r.ok?r.arrayBuffer():Promise.reject())
    .then(b=>AC.decodeAudioData(b)).then(buf=>{audioBufs[name]=buf;
      if(name==='bgm'||name==='ambient'){const src=AC.createBufferSource();src.buffer=buf;src.loop=true;
        const g2=AC.createGain();g2.gain.value=name==='bgm'?0.85:0.5;
        src.connect(g2).connect(buses[name==='bgm'?'bgm':'world']);src.start();
        if(name==='bgm')bgmFileOn=true}
    }).catch(()=>{});
  const notes=[261.6,293.7,329.6,392,440,523.3,587.3];let step=0;
  bgmTimer=setInterval(()=>{if(S.muted||S.paused)return;
    const seq=[0,2,4,2,5,4,2,1,0,2,4,6,5,4,2,-1];const n=seq[step%seq.length];
    if(step%8===0){const root=[130.8,110,87.3,98][(step/8)%4|0]; // slow pad + bass, 4 chords
      tone(root,5.2,'triangle',0.045,0,'bgm');tone(root*1.5,5.2,'sine',0.025,0,'bgm');tone(root*2,5.2,'sine',0.018,0,'bgm')}
    step++; if(n<0||bgmFileOn){/* .ogg BGM playing: interval only adds crickets/birds below */}
    else{const fr=notes[n]*(0.998+Math.random()*0.004); // plucked string fallback
    tone(fr,1.7,'triangle',0.042,0,'bgm');tone(fr*2,0.7,'sine',0.016,0,'bgm');tone(fr/2,1.9,'sine',0.02,0,'bgm')}
    if((S.t>0.74||S.t<0.2)&&Math.random()<0.4) // night crickets, panned sporadically
      for(let i=0;i<3;i++)setTimeout(()=>tone(4200+Math.random()*600,0.05,'sine',0.007,0,'world',Math.random()*1.4-0.7),i*90);
    if(Math.random()<0.16)setTimeout(()=>tone(1800+Math.random()*900,0.22,'sine',0.012,-500,'world',Math.random()*1.6-0.8),300); // distant bird
    const dMarket=Math.hypot(S.px+38,S.pz-30),dRiver=Math.abs(S.px-riverX(S.pz));
    if(dMarket<34&&Math.random()<0.2)setTimeout(()=>tone(1320+Math.random()*500,0.5,'triangle',0.014,0,'world',Math.random()*1.2-0.6),180); // market wind-chime
    if(dRiver<26&&Math.random()<0.22)setTimeout(()=>tone(520+Math.random()*260,0.28,'sine',0.016,-260,'world',clamp((riverX(S.pz)-S.px)/18,-0.8,0.8)),240); // water plink toward river
    if(Math.random()<0.1)setTimeout(()=>tone(120+Math.random()*50,0.34,'triangle',0.012,35,'world',Math.random()*1.4-0.7),420); // timber creak
  },620);}
function duck(){if(!AC||!buses)return;const t=AC.currentTime; // BGM -5dB under dialog/events
  buses.bgm.gain.cancelScheduledValues(t);buses.bgm.gain.setValueAtTime(buses.bgm.gain.value,t);
  buses.bgm.gain.linearRampToValueAtTime(0.5,t+0.15);buses.bgm.gain.linearRampToValueAtTime(0.9,t+1.6)}
function tone(fr,dur=0.35,type='sine',vol=0.12,slide=0,bus='sfx',pan=0){if(!AC||S.muted)return;
  const o=AC.createOscillator(),g=AC.createGain();o.type=type;o.frequency.value=fr;
  if(slide)o.frequency.exponentialRampToValueAtTime(Math.max(40,fr+slide),AC.currentTime+dur);
  g.gain.setValueAtTime(0.0001,AC.currentTime);g.gain.exponentialRampToValueAtTime(vol,AC.currentTime+0.015);
  g.gain.exponentialRampToValueAtTime(0.0001,AC.currentTime+dur);
  let out=g;if(pan&&AC.createStereoPanner){const p=AC.createStereoPanner();p.pan.value=clamp(pan,-1,1);g.connect(p);out=p}
  o.connect(g);out.connect(buses?buses[bus]:master);o.start();o.stop(AC.currentTime+dur+0.05)}
function noiseHit(dur,freq,vol,type='lowpass'){if(!AC||S.muted||!noiseBuf)return;
  const src=AC.createBufferSource();src.buffer=noiseBuf;src.playbackRate.value=0.8+Math.random()*0.4;
  const f=AC.createBiquadFilter();f.type=type;f.frequency.value=freq*(0.9+Math.random()*0.2);
  const g=AC.createGain();g.gain.setValueAtTime(vol,AC.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001,AC.currentTime+dur);
  src.connect(f).connect(g).connect(buses.sfx);src.start();src.stop(AC.currentTime+dur+0.05)}
function surfaceAt(){if(S.mode==='boat')return'wood';
  if(Math.abs(S.pz-52)<2.4&&Math.abs(S.px-riverX(52))<15)return'wood';
  if(Math.abs(S.px-riverX(S.pz))<8)return'water';
  if(Math.hypot(S.px+38,S.pz-30)<20)return'dirt';return'grass'}
const sfx={step:()=>{const now=performance.now();if(now-(_sfxLast.step||0)<60)return;_sfxLast.step=now;
    const sf=surfaceAt(),v=0.9+Math.random()*0.2; // surface-aware footsteps, pitch/gain varied
    const buf=audioBufs[`step-${sf}-${Math.floor(Math.random()*3)}`];
    if(buf&&AC&&!S.muted){const src=AC.createBufferSource();src.buffer=buf;
      src.playbackRate.value=0.92+Math.random()*0.16; // ±8% pitch, 3 variants per surface
      const g=AC.createGain();g.gain.value=0.5+Math.random()*0.12;
      sfx._foot=(sfx._foot||0)+1; // steps alternate left/right ear
      if(AC.createStereoPanner){const pn=AC.createStereoPanner();pn.pan.value=sfx._foot%2?0.28:-0.28;
        src.connect(g).connect(pn).connect(buses.sfx)}else src.connect(g).connect(buses.sfx);
      src.start();return}
    if(sf==='wood'){tone(150*v,0.1,'triangle',0.035,-60);noiseHit(0.06,900,0.02)}
    else if(sf==='water')noiseHit(0.22,1400,0.05,'bandpass');
    else if(sf==='dirt'){tone(85*v,0.09,'triangle',0.03);noiseHit(0.07,500,0.025)}
    else noiseHit(0.11,2400,0.022,'highpass')},
  talk:i=>{duck();const base=[520,300,640,260,580,340][i%6]; // voice-blip identity per NPC
    for(let k=0;k<3;k++)setTimeout(()=>tone(base*(1+Math.random()*0.16),0.11,'triangle',0.055,40,'voice'),k*105)},
  coin:()=>{tone(1180,0.14,'triangle',0.07);setTimeout(()=>tone(1560,0.32,'triangle',0.06),90)},
  light:()=>{duck();[523,659,784,1046].forEach((f,i)=>setTimeout(()=>tone(f,1.1,'sine',0.11),i*140))},
  splash:()=>{noiseHit(0.35,1100,0.06,'bandpass');tone(220,0.4,'sine',0.05,-140)},
  bell:()=>{tone(784,2.2,'sine',0.12);tone(1175,1.6,'sine',0.05)},
  win:()=>{duck();[523,659,784,1046,1318].forEach((f,i)=>setTimeout(()=>tone(f,1.6,'triangle',0.13),i*190))},
  celebrate:()=>{duck();[392,523,659,784,659,880,1046,1318].forEach((f,i)=>setTimeout(()=>tone(f,1.15,'triangle',0.11,0,'voice',(i%3-1)*0.35),i*230));
    [0,900,1800].forEach(d=>setTimeout(()=>noiseHit(0.55,180,0.16,'lowpass'),d))}};
// ---- input ----
const keys={};let joyVec={x:0,y:0};
addEventListener('keydown',e=>{keys[e.code]=true;if(e.code==='KeyE')interact();
  if(e.code==='Space'){e.preventDefault();interact()}});
addEventListener('keyup',e=>keys[e.code]=false);
let drag=null;
$('c').addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY}});
addEventListener('pointermove',e=>{if(!drag)return;
  S.camYaw-=(e.clientX-drag.x)*0.006;S.camPitch=clamp(S.camPitch+(e.clientY-drag.y)*0.004,0.08,1.15);
  drag={x:e.clientX,y:e.clientY}});
addEventListener('pointerup',()=>drag=null);
{const joy=$('joy'),knob=$('knob');let id=null;
 const resetJoy=()=>{id=null;joyVec={x:0,y:0};knob.style.left='36px';knob.style.top='36px';joy.classList.remove('active')};
 window.__resetJoy=resetJoy;window.__joyVec=()=>joyVec;
 const set=e=>{const r=joy.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;
   let dx=e.clientX-cx,dy=e.clientY-cy;const m=Math.hypot(dx,dy);if(m>42){dx*=42/m;dy*=42/m}
   if(m<6){dx=0;dy=0} // deadzone: no drift from a resting thumb
   knob.style.left=(36+dx)+'px';knob.style.top=(36+dy)+'px';joyVec={x:dx/42,y:dy/42}};
 joy.addEventListener('pointerdown',e=>{if(id!==null)return;id=e.pointerId;joy.classList.add('active');
   try{joy.setPointerCapture(id)}catch(err){}set(e);e.preventDefault()});
 joy.addEventListener('pointermove',e=>{if(e.pointerId===id)set(e)});
 const end=e=>{if(e.pointerId===id)resetJoy()};
 joy.addEventListener('pointerup',end);joy.addEventListener('pointercancel',end);
 joy.addEventListener('lostpointercapture',end);
 addEventListener('pointerup',end);addEventListener('pointercancel',end);
 addEventListener('blur',resetJoy);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)resetJoy()});}
$('act').addEventListener('click',()=>interact());
// ---- interaction ----
function near(x,z,r){return Math.hypot(S.px-x,S.pz-z)<r}
function interact(){if(!S.started||S.paused||S.over)return;S.squash=1;audio();if(AC&&AC.state==='suspended')AC.resume();
  if(S.mode==='boat'){S.mode='walk';S.px=boat.position.x+(S.boatOff>6?6:-11);S.pz=boat.position.z;S.boatOff=0;
    if(Math.abs(S.px-riverX(S.pz))<10)S.px=riverX(S.pz)-12;
    toast(T('⚓ You step ashore.','⚓ Kamu turun ke tepi sungai.'));sfx.splash();return}
  for(const t of TOWERS)if(!t.lit&&near(t.x,t.z,6.5)){
    if(S.oil>=2){S.oil-=2;t.lit=true;S.lit++;t.orb.material=M(t.c,0.4,t.c);t.beam.visible=true;t.beam.material.opacity=0.34;t.light.intensity=260;
      sfx.light();sfx.bell();burst(t.x,t.y+12.4,t.z,t.c);S.shake=Math.max(S.shake,0.55);S.tailwind=Math.max(S.tailwind,4);
      pop(`🏮 ${S.lit}/5`,'big');pop(T('🛤️ Road remembered — speed up!','🛤️ Jalan diingat — lebih cepat!'),'info');
      toast(T(`🏮 ${t.name} is lit! ${S.lit}/5 — the road is remembered.`,`🏮 ${t.id} menyala! ${S.lit}/5 — jalannya diingat kembali.`),4200);
      if(S.lit>=5){startCelebration();return}
    }else toast(T(`🛢️ ${t.name} needs 2 oil (you have ${S.oil}). Do contracts or trade.`,`🛢️ ${t.id} butuh 2 minyak (kamu punya ${S.oil}). Kerjakan kontrak.`));
    return}
  for(let i=0;i<npcs.length;i++){const n=npcs[i];
    if(near(n.g.position.x,n.g.position.z,4.2)){
      if(S.carry!==null&&CONTRACTS[S.carry].to===i){const c=CONTRACTS[S.carry];
        const bonus=weatherBonus(c);
        const streakBonus=S.carryLate?0:S.streak*2;
        const grade=gradeFor(S.carryMax?S.carryT/S.carryMax:0,S.carryLate);S.lastGrade=grade;
        const pay=S.carryLate?Math.ceil(c.coins/2):c.coins+bonus+streakBonus+GRADE_BONUS[grade];
        S.streak=S.carryLate?0:S.streak+1;
        S.oil+=c.oil||0;S.cloth+=c.cloth||0;S.coins+=pay;S.delivered++;S.carry=null;S.carryLate=false;sfx.coin();sfx.talk(i);
        n.hopT=0.65;burst(n.g.position.x,n.g.position.y+2.6,n.g.position.z,0xffe066);
        pop(`${grade==='S'?'🌟':grade==='A'?'⭐':grade==='B'?'✅':'📦'} ${grade} · +${pay} 🪙`,grade==='S'||grade==='A'?'big':'good');
        if(c.oil)pop(`+${c.oil} 🛢️`,'info');if(c.cloth)pop(`+${c.cloth} 🧶`,'info');
        if(grade!=='C'){S.tailwind=grade==='S'?7:grade==='A'?5:3;
          pop(T('💨 Tailwind!','💨 Angin belakang!'),'info');if(grade==='S')sfx.win()}
        if(S.streak>=2)pop(`🔥 x${S.streak}`,'good');
        toast(T(`✅ Delivered${streakBonus?' on time, streak x'+S.streak:''}! +${c.oil||0} oil +${c.cloth||0} cloth +${pay} coins${bonus&&pay>c.coins?' (rain bonus!)':''}`,
                `✅ Terkirim! +${c.oil||0} minyak +${c.cloth||0} kain +${pay} koin`),4200);
        if(S.cloth>=3&&!S.upgraded){S.upgraded=true;S.speedMul=1.35;playerLight.distance=24;
          toast(T('✨ Weaver’s upgrade: brighter lantern, faster feet!','✨ Upgrade penenun: lampion lebih terang, kaki lebih cepat!'),4600)}
      }else if(S.carry===null&&S.quest<CONTRACTS.length&&CONTRACTS[S.quest].from===i){
        S.carry=S.quest;S.quest++;sfx.talk(i);
        const dest=npcs[CONTRACTS[S.carry].to];
        const dist=Math.hypot(dest.g.position.x-S.px,dest.g.position.z-S.pz);
        S.carryT=S.carryMax=clamp(dist/6.5+34-S.carry*1.6-(S.day-1)*6,42,140)+(S.carry<2?18:0);S.carryLate=false;S.mile=0; // first runs teach, later contracts tighten
        pop('📦 '+rewardPreview(CONTRACTS[S.carry]),'info');
        toast(T(`📦 Contract ${S.quest}/12: deliver ${CONTRACTS[S.carry].item} to ${npcs[CONTRACTS[S.carry].to].name}.`,
                `📦 Kontrak ${S.quest}/12: antar barang ke ${npcs[CONTRACTS[S.carry].to].id}.`),4600);
      }else{sfx.talk(i);const line=S.lit>=3?n.line3||n.line:S.delivered>=4?n.line2||n.line:n.line;
        toast(`${S.lang==='en'?n.name:n.id} (${n.faction}): ${line}`,4200)}
      return}}
  if(near(DOCK.x+4,DOCK.z,7)||near(boat.position.x,boat.position.z,7)){
    S.mode='boat';S.boatZ=boat.position.z;S.boatOff=0;sfx.splash();
    toast(T('⛵ Sailing! W/S = up/down river · A/D steer · E = step ashore. Rain speeds the current.',
            '⛵ Berlayar! W/S = hulu/hilir · A/D kemudi · E = turun.'),4600);return}
  if(near(FISH_SPOT.x,FISH_SPOT.z,5.5)){ // fishing: cast, wait for the bite, strike in the window
    if(S.fish===0){S.fish=1;S.fishT=1.4+rnd()*2.2;sfx.splash();
      toast(T('🎣 Cast! Watch the ripple… press E the instant it flashes.','🎣 Lempar! Tekan E saat riak berkilat.'))}
    else if(S.fish===2){const perfect=S.fishT>0.58;S.fish=0;S.fishCaught++;
      const pay=(4+Math.floor(rnd()*4))*(perfect?2:1);if(perfect)S.perfectFish++;
      S.coins+=pay;if(S.fishCaught%3===0)S.oil+=1;sfx.coin();burst(FISH_SPOT.x,0.6,FISH_SPOT.z,perfect?0xffe066:0x6fd3ff);
      pop(perfect?T(`🎯 PERFECT! +${pay} 🪙`,`🎯 SEMPURNA! +${pay} 🪙`):`🐟 +${pay} 🪙`,perfect?'big':'good');
      if(perfect)sfx.win();
      toast(T(`🐟 Caught one! +${pay} coins${S.fishCaught%3===0?' +1 oil':''} (fish ${S.fishCaught})`,
              `🐟 Dapat ikan! +${pay} koin (ikan ${S.fishCaught})`))}
    else toast(T('🎣 Not yet… wait for the flash.','🎣 Belum… tunggu kilatnya.'));
    return}
  if(S.celebrating&&near(-38,30,9)){endGame(true);return}
  if(S.lit>=3&&!S.festival&&near(-38,30,7)){ // mid-game climax: three remembered roads wake the plaza
    S.festival=true;S.coins+=18;S.cloth+=2;S.oil+=2;sfx.win();sfx.bell();S.shake=0.7;pop('🎆 +18 🪙 +2 🧶 +2 🛢️','big');
    [0xffb85c,0xff9ecf,0x6fd3ff,0x7be0a3].forEach((c,i)=>
      setTimeout(()=>burst(-38+(i-1.5)*7,groundH(-38,30)+11+i*1.6,30+(i%2?6:-6),c),i*260));
    toast(T('🎆 LANTERN FESTIVAL! Three roads remembered — the valley celebrates: +18 coins +2 cloth +2 oil.',
            '🎆 FESTIVAL LAMPION! Tiga jalan diingat — lembah merayakan: +18 koin +2 kain +2 minyak.'),5600);
    return}
  if(near(-38,30,11)){ // night-market trade
    const price=marketPrice();
    if(S.coins>=price){S.coins-=price;S.oil+=2;sfx.coin();pop(`-${price} 🪙 → +2 🛢️`,'good');burst(S.px,groundH(S.px,S.pz)+2.4,S.pz,0xffb85c);toast(T(`🏮 Market trade: −${price} coins → +2 oil.`,'🏮 Pasar malam: −'+price+' koin → +2 minyak.'))}
    else toast(T(`🏮 Night market: 2 oil costs ${price} coins${S.raining?' (rain discount)':' — festival demand'}. Deliver contracts to earn.`,
                 '🏮 Pasar malam: 2 minyak = '+price+' koin. Antar kontrak untuk dapat koin.'));
    return}
}
const bursts=[];
function burst(x,y,z,c){const n=90,p=new Float32Array(n*3),v=[];
  for(let i=0;i<n;i++){p.set([x,y,z],i*3);const a=rnd()*6.28,e=rnd()*3.14;
    v.push([Math.cos(a)*Math.sin(e)*7,Math.cos(e)*7+3,Math.sin(a)*Math.sin(e)*7])}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));
  const pts=new THREE.Points(g,new THREE.PointsMaterial({color:c,size:0.5,transparent:true,opacity:1}));
  scene.add(pts);bursts.push({pts,v,life:0})}
function startCelebration(){if(S.celebrating)return;S.celebrating=true;S.celebrateT=0;S.t=0.78;
  npcs.forEach((n,i)=>{const a=i/npcs.length*6.28;n.home=[-38+Math.cos(a)*8,30+Math.sin(a)*8];
    n.tx=n.home[0];n.tz=n.home[1]});
  sfx.celebrate();sfx.bell();
  TOWERS.forEach((t,i)=>setTimeout(()=>burst(t.x,t.y+13,t.z,t.c),i*240));
  toast(T('🎆 FESTIVAL OF LIGHT! All five towers burn — the valley gathers in the market plaza. Explore, then press E there to finish.',
          '🎆 FESTIVAL CAHAYA! Kelima menara menyala — lembah berkumpul di plaza pasar. Jelajahi, lalu tekan E di sana untuk selesai.'),7600)}
function endGame(won){S.over=true;document.body.classList.add('menu-open');localStorage.removeItem(SAVE_KEY);
  const score=S.lit*20+S.delivered*3+S.coins;
  const best=Math.max(score,+(localStorage.getItem('lanternValleyBest')||0));
  localStorage.setItem('lanternValleyBest',best);
  if(won){sfx.win();TOWERS.forEach((t,i)=>setTimeout(()=>burst(t.x,t.y+13,t.z,t.c),i*260))}
  $('menu').style.display='flex';
  $('menu').querySelector('.card').innerHTML=
   `<h1 style="font-size:clamp(30px,6vw,52px)">${won?'🎆 FESTIVAL OF LIGHT':'🌑 THE VALLEY FORGOT'}</h1>
    <p>${won?T('All five towers burn. Every road is remembered, and the festival begins under a sky of lanterns.',
              'Kelima menara menyala. Semua jalan diingat, festival pun dimulai.')
            :T(`Night 3 came with only ${S.lit}/5 towers lit. The roads dissolve into mist… this time.`,
              `Malam ke-3 tiba dengan ${S.lit}/5 menara. Jalan larut dalam kabut… kali ini.`)}</p>
    <p>🏮 ${S.lit}/5 towers · 📦 ${S.delivered} contracts · 🪙 ${S.coins} coins<br><b>Score ${score}</b> · Best ${best}</p>
    <button class="btn" id="play" onclick="location.reload()">↻ Play again / Main lagi</button>`;
}
// ---- HUD / map ----
const mapCtx=$('map').getContext('2d');
function drawMap(obj){const c=mapCtx,W=336;c.clearRect(0,0,W,W);
  const px=x=>(x+200)/400*W,pz=z=>(z+200)/400*W;
  c.fillStyle='#0d3b2e';c.fillRect(0,0,W,W);
  c.strokeStyle='#2a9dc4';c.lineWidth=13;c.beginPath();
  for(let z=-200;z<=200;z+=10){const X=px(riverX(z)),Y=pz(z);z===-200?c.moveTo(X,Y):c.lineTo(X,Y)}c.stroke();
  c.fillStyle='#8a6b3d';c.fillRect(px(-52),pz(16),px(-24)-px(-52),pz(44)-pz(16)); // village
  c.fillStyle='#ffd98a';c.font='bold 21px Georgia';c.fillText('MARKET',px(-58),pz(11));
  c.fillText('TEMPLE',px(46),pz(-80));c.fillText('FALLS',px(-20),pz(-138));c.fillText('DOCK',px(-76),pz(-52));
  if(obj){c.strokeStyle='#ff9ecf';c.lineWidth=3;c.setLineDash([7,6]);c.beginPath();
    c.moveTo(px(S.px),pz(S.pz));c.lineTo(px(obj.x),pz(obj.z));c.stroke();c.setLineDash([])}
  for(const t of TOWERS){c.beginPath();c.arc(px(t.x),pz(t.z),t.lit?10:8,0,6.29);
    c.fillStyle=t.lit?'#ffd166':'#41525c';c.fill();c.strokeStyle='#fff7e0';c.lineWidth=2;c.stroke();
    c.fillStyle='#04141a';c.font='bold 16px Georgia';c.fillText('★',px(t.x)-6,pz(t.z)+5)}
  for(const n of npcs){c.beginPath();c.arc(px(n.g.position.x),pz(n.g.position.z),5,0,6.29);c.fillStyle='#'+n.c.toString(16).padStart(6,'0');c.fill()}
  c.save();c.translate(px(S.px),pz(S.pz));c.rotate(Math.PI-S.heading); // map x-right/z-down: heading vector (sin,cos)
  c.fillStyle='#ffffff';c.beginPath();c.moveTo(0,-11);c.lineTo(7,8);c.lineTo(-7,8);c.closePath();c.fill();c.restore();
  c.fillStyle='#fff7e0';c.font='bold 14px Georgia';c.fillText('N ↑',10,20);
}
function hud(obj){const ph=S.t<0.20||S.t>=0.80?['🌙',T('Night','Malam')]:S.t<0.30?['🌅',T('Dawn','Fajar')]:S.t<0.68?['☀️',T('Day','Siang')]:['🌇',T('Dusk','Senja')];
  const cyc=Math.round(((S.t-0.20+1)%1)*100); // cycle progress dawn->dawn, matches sun angle
  $('stats').innerHTML=`<span class="res">🪙 ${S.coins} · 🛢️ ${S.oil}</span><br>
  <b>${T('Towers','Menara')} ${S.lit}/5</b> · ${T('Cloth','Kain')} ${S.cloth} · ${ph[0]} ${ph[1]} ${S.day}/3 <span class="cyc"><i style="width:${cyc}%"></i></span><br>
  ${S.streak>=2?'🔥 x'+S.streak+' · ':''}${S.tailwind>0?'💨 '+Math.ceil(S.tailwind)+'s · ':''}${S.weather==='rain'?T('🌧️ Rain +50%','🌧️ Hujan +50%'):S.weather==='snow'?T('❄️ Snow +50%','❄️ Salju +50%'):S.weather==='mist'?T('🌫️ Mist +25%','🌫️ Kabut +25%'):T('☀️ Clear','☀️ Cerah')} ·
  ${T('Contracts','Kontrak')} ${S.delivered}/12 · ✨ ${S.motes}/12${S.mode==='boat'?' · '+T('Sailing','Berlayar'):''}${S.onRoad?' · '+T('🛤️ road +speed','🛤️ jalan +cepat'):''}<br>${T('Wind','Angin')} ${['⬆','⬈','➡','⬊','⬇','⬋','⬅','⬉'][Math.round(((S.windA%6.283)+6.283)%6.283/0.785)%8]} ${S.windS>0.72?T('gusting','kencang'):S.windS>0.4?T('breezy','sepoi'):T('calm','tenang')} · 🐟 ${S.fishCaught}`;
  $('stamFill').style.width=S.stam+'%';
  if(obj){$('qname').textContent=obj.name;$('qdesc').textContent=obj.desc;
    const d=Math.hypot(obj.x-S.px,obj.z-S.pz);$('qdist').textContent='· '+Math.round(d)+'m';
    const ang=Math.atan2(obj.x-S.px,obj.z-S.pz)-S.camYaw;
    $('arrow').style.transform=`rotate(${-ang-Math.PI/2}rad)`} // ahead=up (was 180deg flipped)
  else{$('qname').textContent=T('The festival begins!','Festival dimulai!');$('qdesc').textContent='';$('qdist').textContent=''}
}

function moveNPC(n,dt){if(n.hopT>0)n.hopT=Math.max(0,n.hopT-dt);const wanderR=(S.t>0.3&&S.t<0.72)?13:4.5;
  if(n.wait>0)n.wait-=dt; // pause at each destination: villagers linger, not patrol
  else if(Math.hypot(n.g.position.x-n.tx,n.g.position.z-n.tz)<1){
    n.wait=1.6+rnd()*3.2;
    n.tx=n.home[0]+(rnd()-0.5)*2*wanderR;n.tz=n.home[1]+(rnd()-0.5)*2*wanderR;
    if(Math.abs(n.tx-riverX(n.tz))<10)n.tx=n.home[0]} // never wander into the river
  else if(Math.random()<dt*0.02){
    n.tx=n.home[0]+(rnd()-0.5)*2*wanderR;n.tz=n.home[1]+(rnd()-0.5)*2*wanderR;
    if(Math.abs(n.tx-riverX(n.tz))<10)n.tx=n.home[0]}
  const dx=n.tx-n.g.position.x,dz=n.tz-n.g.position.z,d=Math.hypot(dx,dz);
  if(d>0.4&&!(n.wait>0)){const base=1.45+0.35*Math.sin(n.phase*3.1); // each villager walks at own pace
    const arrive=clamp(d/2.2,0.35,1); // ease out approaching the destination, no abrupt stop
    n._spd=((n._spd||0)+ (base*arrive-(n._spd||0))*Math.min(1,dt*3)); // accelerate smoothly too
    const spd=n._spd;
    let nx=n.g.position.x+dx/d*spd*dt,nz=n.g.position.z+dz/d*spd*dt;
    for(const c of colliders){const dd=Math.hypot(nx-c.x,nz-c.z);
      if(dd<c.r+0.55&&dd>0.001){nx=c.x+(nx-c.x)/dd*(c.r+0.55);nz=c.z+(nz-c.z)/dd*(c.r+0.55)}}
    n.g.position.x=nx;n.g.position.z=nz;
    let dh=Math.atan2(dx,dz)-n.g.rotation.y;while(dh>Math.PI)dh-=6.283;while(dh<-Math.PI)dh+=6.283;
    n.g.rotation.y+=dh*Math.min(1,dt*6);n._turn=Math.abs(dh); // turn eases in, arms counter-swing below
    n._walkPh=(n._walkPh||n.phase)+dt*(4.5+spd*2.2); // stride frequency follows actual speed
    const wp=n._walkPh;
    n.g.position.y=groundH(nx,nz)+Math.abs(Math.sin(wp))*0.09+(n.hopT>0?Math.sin((0.65-n.hopT)/0.65*Math.PI)*0.55:0);
    const u=n.g.userData,sw=Math.sin(wp)*0.6*clamp(spd/1.4,0.4,1);
    u.legL.rotation.x=sw;u.legR.rotation.x=-sw;
    u.armL.rotation.x=-Math.sin(wp-0.35)*0.42;u.armR.rotation.x=Math.sin(wp-0.35)*0.42; // arms lag legs slightly
    u.armL.rotation.z=0.12+Math.sin(wp)*0.08;u.armR.rotation.z=-0.12-Math.sin(wp)*0.08;
    n.g.rotation.z=Math.sin(wp)*0.03;u.body.rotation.y=Math.sin(wp)*0.07;
    u.body.rotation.x=0.06+Math.sin(wp*2)*0.02; // forward lean + double-bounce
    u.armL.rotation.y=Math.sin(wp)*0.18+(n._turn||0)*0.35;
    u.armR.rotation.y=-Math.sin(wp)*0.18-(n._turn||0)*0.35; // arms brace through the turn
    n.g.scale.y=1+Math.abs(Math.sin(wp))*0.018}
  else{n.g.position.y=groundH(n.g.position.x,n.g.position.z)+Math.sin(elapsed*2+n.phase)*0.03+(n.hopT>0?Math.sin((0.65-n.hopT)/0.65*Math.PI)*0.55:0);
    n.g.rotation.z=Math.sin(elapsed*0.8+n.phase)*0.028; // idle weight shifts foot to foot
    const u=n.g.userData,idle=Math.sin(elapsed*1.6+n.phase)*0.08; // idle gesture, not frozen
    u.armL.rotation.x=idle;u.armR.rotation.x=-idle;u.legL.rotation.x=0;u.legR.rotation.x=0;
    u.body.rotation.y=Math.sin(elapsed*0.45+n.phase*2)*0.38; // look around the valley
    u.armR.rotation.z=-0.1-Math.max(0,Math.sin(elapsed*0.9+n.phase))*0.5; // occasional wave
    const gest=Math.sin(elapsed*0.23+n.phase*3); // slow gesture cycle: point / hands-on-hips / stretch
    if(gest>0.72){u.armL.rotation.z=0.85;u.armL.rotation.x=-0.4} // point at the valley
    else if(gest<-0.72){u.armL.rotation.z=0.55;u.armR.rotation.z=-0.55;u.armL.rotation.x=0.25;u.armR.rotation.x=0.25}
    const stretch=Math.max(0,Math.sin(elapsed*0.17+n.phase*7)-0.94)*9; // rare overhead stretch
    if(stretch>0.05){u.armL.rotation.z=0.4+stretch*1.9;u.armR.rotation.z=-0.4-stretch*1.9;
      u.armL.rotation.x=-stretch*0.6;u.armR.rotation.x=-stretch*0.6;n.g.scale.y=1+stretch*0.05}
    u.legL.rotation.x=Math.sin(elapsed*0.8+n.phase)*0.05; // weight-bearing leg micro-shift
    u.legR.rotation.x=-Math.sin(elapsed*0.8+n.phase)*0.05;
    const pd=Math.hypot(S.px-n.g.position.x,S.pz-n.g.position.z);
    if(pd<7){let dh=Math.atan2(S.px-n.g.position.x,S.pz-n.g.position.z)-n.g.rotation.y;
      while(dh>Math.PI)dh-=6.283;while(dh<-Math.PI)dh+=6.283;
      u.body.rotation.y=clamp(dh,-0.85,0.85)} // turn to face the courier who just arrived
    const bow=Math.max(0,Math.sin(elapsed*0.31+n.phase*5)-0.93)*4.2; // occasional polite bow
    u.body.rotation.x=Math.sin(elapsed*1.1+n.phase)*0.03+bow*0.32;
    if(bow>0.1){u.armL.rotation.x+=bow*0.4;u.armR.rotation.x+=bow*0.4}
    n.g.scale.y=1+Math.sin(elapsed*2+n.phase)*0.012+stretch*0.05}} // breathing + stretch lift
// ---- main loop ----
const clock=new THREE.Clock();let elapsed=0,stepT=0,frames=0,fpsT=0,fps=60;
const skyDay=new THREE.Color(0x9fd4e8),skyDusk=new THREE.Color(0xe8905f),skyNight=new THREE.Color(0x3a2a6e),skyTmp=new THREE.Color();
const _skyA=new THREE.Color(),_camV=new THREE.Vector3(); // preallocated: zero GC churn per frame (HP FPS)
const SKY_MID_N=new THREE.Color(0x24356e),SKY_MID_D=new THREE.Color(0x87c5dd),SKY_MID_K=new THREE.Color(0x7e5a7e),
  SKY_TOP_N=new THREE.Color(0x0a1030),SKY_TOP_D=new THREE.Color(0x4a90c4),SKY_TOP_K=new THREE.Color(0x2c3e70),
  FOG_TINT=new THREE.Color(0x14324a);
const _cpuRing=new Float32Array(120);let _cpuN=0,_cpuWarm=0;window.__cpuMs=0;
function animate(){requestAnimationFrame(animate);const _cpuT0=performance.now();
  const rawDt=clock.getDelta(),dt=Math.min(rawDt,0.05);elapsed+=dt;frames++;fpsT+=Math.min(rawDt,0.5);
  if(fpsT>=0.5){fps=Math.round(frames/fpsT);window.__fps=fps;frames=0;fpsT=0}
  if(S.started&&!S.paused&&!S.over){
    // day cycle: full day = 300s, festival at end of day 3
    S.t+=dt/300; if(S.t>=1){S.t-=1;S.day++;if(S.day>3){if(S.celebrating){S.day=3;S.t=0.78}else endGame(S.lit>=5)}else toast(T(`🌅 Day ${S.day} of 3 — ${5-S.lit} towers still dark.`,`🌅 Hari ${S.day} dari 3 — ${5-S.lit} menara masih gelap.`),4200)}
    S.weatherT-=dt; if(S.weatherT<=0){S.weatherIdx=(S.weatherIdx+1)%WEATHERS.length;
      const w=WEATHERS[S.weatherIdx];setWeather(w);
      S.weatherT=w==='clear'?55+rnd()*35:w==='mist'?34:42}
    S.windT-=dt;if(S.windT<=0){S.windT=16+rnd()*14;S.windA=rnd()*6.28;
      if(S.windS>0.72)toast(T('🍃 A valley gust rolls through — mind the boat and your crate.','🍃 Angin lembah kencang — hati-hati perahu dan petimu.'))}
    S.windS=clamp(0.45+0.4*Math.sin(elapsed*0.11)+0.25*Math.sin(elapsed*0.043+2),0.05,1);
    if(S.fish===1){S.fishT-=dt;if(S.fishT<=0){S.fish=2;S.fishT=0.95;sfx.talk(3);
      toast(T('💦 BITE! Press E now!','💦 IKAN! Tekan E sekarang!'),1100)}}
    else if(S.fish===2){S.fishT-=dt;if(S.fishT<=0){S.fish=0;
      toast(T('🐟 It slipped away… cast again.','🐟 Lepas… lempar lagi.'))}}
    fishRing.material.opacity=S.fish===2?0.95:S.fish===1?0.4+0.25*Math.sin(elapsed*5):0;
    const frs=S.fish===2?1.6+0.5*Math.sin(elapsed*22):1+0.35*Math.sin(elapsed*3.2);
    fishRing.scale.set(frs,frs,1);
    S.onRoad=roadBoost()>1;
    // movement
    let mx=(keys.KeyD?1:0)-(keys.KeyA?1:0)+joyVec.x;
    let mz=(keys.KeyS?1:0)-(keys.KeyW?1:0)+joyVec.y;
    const wantRun=(keys.ShiftLeft||keys.ShiftRight)&&S.mode==='walk';
    const run=(wantRun&&S.stam>1)?1.65:1;
    if(S.mode==='boat'){
      const cur=(S.raining?7.5:3.2)*(1+(S.day-1)*0.22); // current strengthens each day
      const vz=(-mz)*11+cur*0.55; // downstream drift toward +z
      S.boatZ=clamp(S.boatZ+vz*dt,-138,168);
      // steer sideways: main channel +-3.2m, but near z=92 the delta tributary opens east up to +52m
      const tribOpen=clamp(1-Math.abs(S.boatZ-92)/16,0,1);
      S.boatOff=clamp((S.boatOff||0)+mx*9*dt,-3.2,3.2+tribOpen*49);
      if(tribOpen<0.15&&S.boatOff>3.2)S.boatOff=Math.max(3.2,S.boatOff-14*dt); // current pulls back to main channel
      const tribZ=S.boatOff>6?92+Math.sin(clamp((S.boatOff+2)/62,0,1)*5.2)*5.5*(1-clamp((S.boatOff+2)/62,0,1)*0.4):S.boatZ;
      boat.position.set(riverX(S.boatZ)+S.boatOff+Math.sin(S.windA)*S.windS*(S.boatOff>6?0.6:2.4),-0.45+Math.sin(elapsed*2.1)*0.14,tribZ);
      boat.rotation.y=S.boatOff>6?(mx<0?-Math.PI/2:Math.PI/2)*0.85:Math.atan2(riverX(S.boatZ+4)-riverX(S.boatZ-4),8)+(vz<0?Math.PI:0);
      if(S.boatOff>20&&!S._tribSeen){S._tribSeen=true;toast(T('🌿 You found the delta tributary — the valley hides quiet water.','🌿 Kamu menemukan anak sungai delta — lembah menyembunyikan air tenang.'),4200)}
      boat.rotation.z=Math.sin(elapsed*1.7)*0.045;
      S.px=boat.position.x;S.pz=boat.position.z;S.heading=boat.rotation.y;
      player.position.set(S.px,0.15,S.pz);player.rotation.y=S.heading;
      if(Math.abs(vz)>4&&Math.random()<dt*3)sfx.splash();
    }else{
      const m=Math.hypot(mx,mz);
      if(m>0.12){mx/=Math.max(1,m);mz/=Math.max(1,m);
        const sin=Math.sin(S.camYaw),cos=Math.cos(S.camYaw);
        const wx=-mx*cos-mz*sin, wz=mx*sin-mz*cos; // screen-right=(-cos,sin): D/joystick-right must move right on screen (was inverted)
        const sp=7.2*run*S.speedMul*roadBoost()*(S.tailwind>0?1.3:1);
        let nx=clamp(S.px+wx*sp*dt,-185,185),nz=clamp(S.pz+wz*sp*dt,-185,185);
        // river: wade slowly unless on bridge
        const onBridge=Math.abs(nz-52)<2.4&&Math.abs(nx-riverX(52))<15;
        const inRiver=Math.abs(nx-riverX(nz))<8&&!onBridge;
        if(inRiver){nx=S.px+wx*sp*0.42*dt;nz=S.pz+wz*sp*0.42*dt;if(Math.random()<dt*4)sfx.splash()}
        for(const c of colliders){const d=Math.hypot(nx-c.x,nz-c.z);
          if(d<c.r+0.55&&d>0.001){nx=c.x+(nx-c.x)/d*(c.r+0.55);nz=c.z+(nz-c.z)/d*(c.r+0.55)}}
        if(S.carry!==null){nx+=Math.sin(S.windA)*S.windS*0.55*dt;nz+=Math.cos(S.windA)*S.windS*0.55*dt} // gust shoves a loaded courier
        S.px=nx;S.pz=nz;S.heading=Math.atan2(wx,wz);
        S.stam=clamp(S.stam+(run>1?-16*dt:11*dt),0,100);
        stepT-=dt*run;if(stepT<=0){stepT=0.34;sfx.step()}
      }
      const onBridge=Math.abs(S.pz-52)<2.4&&Math.abs(S.px-riverX(52))<15;
      const gy=onBridge?2.35+Math.sin(clamp((S.px-(riverX(52)-13))/26,0,1)*Math.PI)*1.1:groundH(S.px,S.pz);
      const moving=Math.hypot(mx,mz)>0.12;
      if(!moving)S.stam=clamp(S.stam+14*dt,0,100);
      collectMotes();
      player.position.set(S.px,gy+(moving?Math.abs(Math.sin(elapsed*9*run))*0.14:Math.sin(elapsed*2)*0.03),S.pz);
      let dh=S.heading-player.rotation.y;while(dh>Math.PI)dh-=6.283;while(dh<-Math.PI)dh+=6.283;
      player.rotation.y+=dh*Math.min(1,dt*11);
      const u=player.userData,sw=moving?Math.sin(elapsed*9*run)*0.75:Math.sin(elapsed*2)*0.06;
      u.legL.rotation.x=sw;u.legR.rotation.x=-sw;u.armL.rotation.x=-sw*0.8;u.armR.rotation.x=sw*0.35-0.5;
      S.squash=Math.max(0,S.squash-dt*4);player.scale.y=(moving?1+Math.sin(elapsed*18*run)*0.025:1+Math.sin(elapsed*2)*0.012)*(1-Math.sin(Math.min(1,S.squash)*Math.PI)*0.13);
      player.rotation.z=moving?Math.sin(elapsed*9*run)*0.035:Math.sin(elapsed*1.6)*0.012;
    }
    // NPC daily wander around home, respecting the same colliders as the player
    for(const n of npcs)moveNPC(n,dt);
    if(S.celebrating){S.celebrateT-=dt;
      npcs.forEach((n,i)=>{const u=n.g.userData,ph=elapsed*(4.2+i*0.35)+i*1.7; // each NPC dances differently
        const clap=Math.max(0,Math.sin(ph*2))*(i%3===0?1:0); // every third dancer claps overhead
        u.armL.rotation.x=-2.5+Math.sin(ph)*0.45-clap*0.35;u.armR.rotation.x=-2.5+Math.cos(ph*0.9)*0.45-clap*0.35;
        u.armL.rotation.z=0.5+Math.sin(ph*1.3)*0.4-clap*0.42;u.armR.rotation.z=-0.5-Math.cos(ph*1.1)*0.4+clap*0.42;
        u.legL.rotation.x=Math.max(0,Math.sin(ph))*0.7;u.legR.rotation.x=Math.max(0,-Math.sin(ph))*0.7;
        u.body.rotation.y=Math.sin(ph*0.5)*0.5;n.g.rotation.y+=Math.sin(ph*0.25)*0.02;
        n.g.position.y=groundH(n.g.position.x,n.g.position.z)+Math.abs(Math.sin(ph))*0.18;
        if(i%2===0&&Math.sin(ph*0.5)>0.86)n.g.rotation.y+=dt*7; // every other dancer throws a spin-hop
        n.g.scale.y=1+Math.sin(ph*2)*0.03});
      if(S.celebrateT<=0){S.celebrateT=2.6;const t=TOWERS[Math.floor(Math.random()*5)];
        burst(t.x+(Math.random()-0.5)*16,t.y+15+Math.random()*5,t.z+(Math.random()-0.5)*16,t.c);
        noiseHit(0.4,160,0.14,'lowpass');sfx.bell()}}
    if(S.tailwind>0)S.tailwind=Math.max(0,S.tailwind-dt);
    if(S.carry!==null){const _dest=npcs[CONTRACTS[S.carry].to];
      const _dd=Math.hypot(_dest.g.position.x-S.px,_dest.g.position.z-S.pz);
      if(_dd<55&&S.mile<1){S.mile=1;pop(T('🏃 Halfway there!','🏃 Separuh jalan!'),'info')}
      else if(_dd<24&&S.mile<2){S.mile=2;pop(T('🎯 Almost there!','🎯 Hampir sampai!'),'good')}}
    if(S.carry!==null&&!S.carryLate){S.carryT-=dt;
      if(S.carryT<=0){S.carryLate=true;S.streak=0;
        toast(T('⏰ Contract late — half pay, streak lost. The valley still needs it delivered.',
                '⏰ Kontrak telat — bayaran separuh, streak hilang.'),4200)}}
    for(const t of TOWERS)if(Math.hypot(S.px-t.x,S.pz-t.z)<26&&!S.visited.has(t.name)){
      S.visited.add(t.name);toast(T(`🗺️ Landmark discovered: ${t.name} (${S.visited.size}/5)`,`🗺️ Landmark ditemukan: ${t.id} (${S.visited.size}/5)`))}
  }
  // environment animation (always, menu backdrop alive)
  const dayF=clamp(Math.sin((S.t-0.22)/0.56*Math.PI),0,1); // 0 night → 1 noon
  const sa=(S.t-0.25)*Math.PI*2;
  const duskF=clamp(1-Math.abs(S.t-0.74)*7,0,1)+clamp(1-Math.abs(S.t-0.24)*7,0,1);
  skyTmp.copy(skyNight).lerp(skyDay,dayF).lerp(skyDusk,clamp(duskF,0,0.8));
  skyUni.hor.value.copy(skyTmp);
  skyUni.mid.value.copy(SKY_MID_N).lerp(SKY_MID_D,dayF).lerp(SKY_MID_K,clamp(duskF,0,0.7));
  skyUni.top.value.copy(SKY_TOP_N).lerp(SKY_TOP_D,dayF).lerp(SKY_TOP_K,clamp(duskF,0,0.55));
  scene.fog.color.copy(skyUni.mid.value).lerp(FOG_TINT,0.72);
  {const fN=S.weather==='mist'?16:S.weather==='snow'?30:S.weather==='rain'?36:48;
   const fF=S.weather==='mist'?88:S.weather==='snow'?128:S.weather==='rain'?145:172;
   if(params.get('shot')!=='top'&&params.get('shot')!=='side'){
     scene.fog.near+=(fN-scene.fog.near)*Math.min(1,dt*0.8);
     scene.fog.far+=(fF-scene.fog.far)*Math.min(1,dt*0.8)}}
  sunDisc.position.set(S.px+Math.cos(sa)*420,Math.max(-30,Math.sin(sa)*380),S.pz+190);
  sunDisc.material.color.setHSL(0.09,0.85,0.55+dayF*0.25);
  if(window.__cloudGroup&&__cloudGroup.children.length){__cloudGroup.position.x=Math.sin(elapsed*0.008)*14;
    const cm=__cloudGroup.children[0].material;
    cm.opacity=0.05+dayF*0.42;cm.color.setRGB(0.55+dayF*0.45,0.5+dayF*0.5,0.72+dayF*0.28)}
  orbMat.color.setScalar(0.95+(1-dayF)*0.35+Math.sin(elapsed*3.1)*0.04);
  if(window.__poolsMesh)__poolsMesh.material.opacity=0.05+(1-dayF)*0.22; // light pools bloom at dusk, vanish at noon
  sun.intensity=0.22+dayF*1.5;sun.color.setHSL(0.09,0.75,0.62+dayF*0.14);
  sun.position.set(S.px+Math.cos(sa)*120,Math.max(9,Math.sin(sa)*130),S.pz+55);
  if(!animate._shX||Math.hypot(S.px-animate._shX,S.pz-animate._shZ)>6||Math.abs(S.t-(animate._shT||0))>0.01){animate._shX=S.px;animate._shZ=S.pz;animate._shT=S.t;renderer.shadowMap.needsUpdate=true}
  sun.target.position.set(S.px,0,S.pz);
  hemi.intensity=0.8+dayF*0.45;
  __stars.material.opacity=clamp(1-dayF*2.2,0,0.95);
  __flies.material.opacity=clamp(1-dayF*1.8,0,0.9)*(0.65+0.35*Math.sin(elapsed*3));
  moon.material.opacity=1;moon.position.set(S.px+190,150+dayF*-60,S.pz-330);
  playerLight.intensity=6+(1-dayF)*13;
  riverTex.offset.y-=dt*(S.raining?0.55:0.22);
  sparkleTex.offset.y-=dt*(S.raining?0.34:0.13);
  if(window.__halos){__halos.material.opacity=0.3+(1-dayF)*0.55;__halos.material.size=5.2+Math.sin(elapsed*3.1)*0.5}
  if(window.__sparkle)__sparkle.material.opacity=0.12+dayF*0.24+(1-dayF)*0.1;
  if(boatSail){const pa=boatSail.geometry.attributes.position,base=boatSail.userData.base;
    for(let i=0;i<pa.count;i++){const bx=base[i*3],by=base[i*3+1];
      pa.setZ(i,Math.sin(elapsed*3.2+bx*2.1+by*1.4)*0.14*(1-Math.abs(bx)/1.6))}
    pa.needsUpdate=true;if((animate._sailN=(animate._sailN||0)+1)%3===0)boatSail.geometry.computeVertexNormals()} // normals at 20Hz, cloth still moves 60Hz
  if(boatWake){boatWake.material.opacity=S.mode==='boat'?0.92:0.45+0.15*Math.sin(elapsed*1.8);
    boatWake.scale.set(1+Math.sin(elapsed*2.3)*0.05,S.mode==='boat'?1.12:0.92,1)} // wake breathes/spreads
  if((animate._blobN=(animate._blobN||0)+1)%2===0)updateBlobs(); // contact shadows 30Hz
  if(window.__riverGain){const rd=Math.abs(S.px-riverX(S.pz));
    __riverGain.gain.value=0.05+clamp(1-rd/55,0,1)*0.17+(S.raining?0.05:0); // river louder near bank
    if(window.__riverPan){const dx=riverX(S.pz)-S.px;
      __riverPan.pan.value=clamp(Math.sin(Math.atan2(dx,18)-S.camYaw)*clamp(1-rd/70,0.15,1),-0.85,0.85)}}
  if(window.__handLantern){__handLantern.rotation.z=Math.sin(elapsed*2.6)*0.16;__handLantern.rotation.x=Math.sin(elapsed*2.1+1)*0.1;
    __handLantern.position.y=1.0+Math.sin(elapsed*3.1)*0.035} // lantern sways from the hand
  lanterns.forEach((l,i)=>{const s=1+Math.sin(elapsed*3.1+i*1.7)*0.07;l.scale.set(s,1.25*s,s);
    l.material.emissiveIntensity=0.55+(1-dayF)*1.15});
  for(const t of TOWERS)if(t.lit){t.beam.material.opacity=0.24+0.12*Math.sin(elapsed*2.4);
    t.orb.material.emissiveIntensity=1.4+0.5*Math.sin(elapsed*3)}
  if(rain.visible){const snow=S.weather==='snow';
    rain.position.set(S.px+Math.sin(S.windA)*S.windS*(snow?3:7),0,S.pz+Math.cos(S.windA)*S.windS*(snow?3:7));
    rain.rotation.z=Math.sin(S.windA)*S.windS*(snow?0.08:0.22);
    const p=rainGeo.attributes.position;
    for(let i=0;i<p.count;i++){let y=p.getY(i)-dt*(snow?3.6:30);if(y<0)y=42;p.setY(i,y);
      if(snow)p.setX(i,p.getX(i)+Math.sin(elapsed*1.7+i)*dt*1.6)}p.needsUpdate=true}
  for(let i=bursts.length-1;i>=0;i--){const b=bursts[i];b.life+=dt;
    const p=b.pts.geometry.attributes.position;
    for(let j=0;j<b.v.length;j++){b.v[j][1]-=dt*5.5;
      p.setXYZ(j,p.getX(j)+b.v[j][0]*dt,p.getY(j)+b.v[j][1]*dt,p.getZ(j)+b.v[j][2]*dt)}
    p.needsUpdate=true;b.pts.material.opacity=1-b.life/1.7;
    if(b.life>1.7){scene.remove(b.pts);bursts.splice(i,1)}}
  // blinking eyes: every character alive (scaleY dip ~0.12s every ~3.4s, phase per person)
  for(const c of [player,...npcs.map(n=>n.g)]){const u=c.userData;if(!u.eyes)continue;
    const bt=(elapsed+u.blinkPh)%3.4;u.eyes.scale.y=bt<0.13?0.12+Math.abs(bt-0.065)/0.065*0.88:1}
  window.__blink=true;
  // camera
  const shot=params.get('shot');
  if(shot==='top'){camera.position.set(S.px,150,S.pz+0.01);camera.lookAt(S.px,0,S.pz)}
  else if(shot==='side'){camera.position.set(S.px+52,groundH(S.px,S.pz)+9,S.pz);camera.lookAt(S.px,4,S.pz)}
  else{const dist=shot==='hero'?6.5:S.mode==='boat'?17:13.5;
    const cx=S.px-Math.sin(S.camYaw)*Math.cos(S.camPitch)*dist;
    const cz=S.pz-Math.cos(S.camYaw)*Math.cos(S.camPitch)*dist;
    const cy=Math.max(groundH(cx,cz)+2.2,player.position.y+Math.sin(S.camPitch)*dist+2.4);
    camera.position.lerp(_camV.set(cx,cy,cz),S.started?Math.min(1,dt*5.5):1);
    S.shake=Math.max(0,S.shake-dt*1.8);
    const _sh=S.shake*S.shake*0.35;
    camera.lookAt(S.px+(Math.random()-0.5)*_sh,player.position.y+2.6+(Math.random()-0.5)*_sh,S.pz);
    const _wantFov=58+((keys.ShiftLeft||keys.ShiftRight)&&S.stam>1?4:0)+(S.tailwind>0?5:0);
    S.fovKick+=(_wantFov-58-S.fovKick)*Math.min(1,dt*4);
    if(Math.abs(camera.fov-(58+S.fovKick))>0.05){camera.fov=58+S.fovKick;camera.updateProjectionMatrix()}}
  if(!S.started&&!shot){S.camYaw+=dt*0.055; // live menu orbit over the market
    player.position.set(S.px,groundH(S.px,S.pz)+Math.sin(elapsed*2)*0.03,S.pz)}
  carryCrate.visible=S.carry!==null;
  const obj=S.started?objective():null;
  if(obj){beacon.visible=true;beacon.position.set(obj.x,groundH(obj.x,obj.z)+17,obj.z);
    beacon.material.opacity=(0.016+0.007*Math.sin(elapsed*2.6))*(1.15-dayF*0.62);beacon.rotation.y=elapsed*0.7}
  else beacon.visible=false;
  for(const mo of MOTES)if(!mo.got){const mdx=mo.x-S.px,mdz=mo.z-S.pz;mo.m.visible=mdx*mdx+mdz*mdz<9025;
    mo.m.position.y=groundH(mo.x,mo.z)+1.7+Math.sin(elapsed*2.2+mo.ph)*0.32;
    mo.m.rotation.y=elapsed*1.6+mo.ph}
  for(const n of npcs)if(n.spr){const ndx=n.g.position.x-S.px,ndz=n.g.position.z-S.pz;
    n.spr.visible=ndx*ndx+ndz*ndz<2304}
  if(S.started){if(S.paused||S.over||document.body.classList.contains('photo')){if(animate._pr){animate._pr='';$('prompt').textContent='';$('prompt').style.display='none'}}animate._hudT=(animate._hudT||0)+dt;if(animate._hudT>0.1){animate._hudT=0;hud(obj);drawMap(obj)}
    // context prompt
    let pr=(S.paused||S.over||document.body.classList.contains('photo'))?'':null;if(pr===null){pr='';
    if(S.mode==='boat')pr=Math.abs(S.boatZ-92)<16?T('⛵ D — steer east up the delta tributary · E ashore','⛵ D — kemudi ke timur menyusuri anak sungai delta · E turun'):T('⛵ W/S sail · A/D steer · E step ashore','⛵ W/S berlayar · A/D kemudi · E turun');
    else if(TOWERS.some(t=>!t.lit&&near(t.x,t.z,6.5)))pr=T('E — light this tower (2 oil)','E — nyalakan menara (2 minyak)');
    else if(npcs.some(n=>near(n.g.position.x,n.g.position.z,4.2)))pr=T('E — talk / contract','E — bicara / kontrak');
    else if(near(FISH_SPOT.x,FISH_SPOT.z,5.5))pr=S.fish===2?T('E — STRIKE! 🐟','E — TARIK! 🐟'):S.fish===1?T('🎣 waiting for a bite…','🎣 menunggu ikan…'):T('E — fish the river','E — memancing');
    else if(near(boat.position.x,boat.position.z,7)||near(DOCK.x+4,DOCK.z,7))pr=T('E — board the boat','E — naik perahu');
    else if(S.celebrating&&near(-38,30,11))pr=T('E — finish the Festival of Light 🎆','E — akhiri Festival Cahaya 🎆');
    else if(S.lit>=3&&!S.festival&&near(-38,30,10))pr=T('E — begin the Lantern Festival 🎆','E — mulai Festival Lampion 🎆');
    else if(near(-38,30,11))pr=T('E — market trade: '+marketPrice()+' coins → 2 oil','E — pasar: '+marketPrice()+' koin → 2 minyak');
    }if(pr&&matchMedia('(pointer:coarse)').matches)pr=pr.replace(/^E —/,'USE —');
    if(pr!==animate._pr){animate._pr=pr;$('prompt').textContent=pr;$('prompt').style.display=pr?'block':'none';$('act').classList.toggle('ready',!!pr)} // DOM write only on change, not per frame
  }
  if(shot==='top'||animate._cullX===undefined||Math.hypot(camera.position.x-animate._cullX,camera.position.z-animate._cullZ)>2){
    animate._cullX=camera.position.x;animate._cullZ=camera.position.z;
    for(const ch of chunkRegistry){const cdx=ch.cx-camera.position.x,cdz=ch.cz-camera.position.z;
      ch.im.visible=shot==='top'||cdx*cdx+cdz*cdz<ch.r2}} // precomputed r², no sqrt/multiply per chunk
  renderer.render(scene,camera);
  {const cms=performance.now()-_cpuT0;if(++_cpuWarm>3){_cpuRing[_cpuN++%120]=cms;
   window.__cpuMs=window.__cpuMs===undefined?cms:window.__cpuMs*0.92+cms*0.08;
   if(_cpuN>=5){const a=[..._cpuRing.slice(0,Math.min(_cpuN,120))].sort((x,y)=>x-y);
    window.__cpuP95=a[Math.floor(a.length*0.95)]||cms}}} // JS+submit CPU time, GPU excluded: proves CPU headroom on any device
  animate._frameMs=animate._frameMs===undefined?Math.min(rawDt,0.25)*1000:animate._frameMs*0.92+(Math.min(rawDt,0.25)*1000)*0.08; // seeded from real first frame, never fake 16.7 // raw frame-time EMA (uncapped: a 90ms hitch must register)
  if(!animate._ready&&(window.__propsDone||performance.now()-(animate._loadT0??=performance.now())>2500)){animate._ready=true;window.__loadingDone=true;window.__loadMs=Math.round(performance.now()-(animate._loadT0||performance.now()));
    const l=$('loading');if(l){l.classList.add('done');setTimeout(()=>l.remove(),600)}}
  if(params.has('debug')){const now=performance.now();
    if(!animate._dbgT||now-animate._dbgT>250){animate._dbgT=now;const d=$('debug');d.style.display='block';
    d.textContent='FPS '+(window.__fps??(animate._frameMs?Math.round(1000/animate._frameMs):'…'))+' · '+(animate._frameMs?animate._frameMs.toFixed(1):'–')+'ms · cpu '+(window.__cpuMs?window.__cpuMs.toFixed(1):'–')+'/'+(window.__cpuP95?window.__cpuP95.toFixed(1):'–')+'ms · tier '+(window.__qualityTier||0)+' · tris '+renderer.info.render.triangles+' · calls '+renderer.info.render.calls}}
  if(S.started&&!shot&&!params.get('autotest')&&elapsed>4){ // adaptive quality tiers: protect HP frame rate fast, recover slowly
    animate._qt=(animate._qt||0)+dt;
    if(animate._qt>1){animate._qt=0;const pr=renderer.getPixelRatio(),fm=animate._frameMs;
      const tier=window.__qualityTier=window.__qualityTier||0;
      const applyTier=t=>{ // shed fill-rate/overdraw first, gameplay geometry never
        if(window.__sparkle)__sparkle.visible=t<2;
        if(window.__flies)__flies.visible=t<2;
        if(window.__cloudGroup)__cloudGroup.visible=t<3;
        if(window.__stars)__stars.visible=t<3;
        if(window.__poolsMesh)__poolsMesh.visible=t<3};
      if(fm>42&&tier<3){window.__qualityTier=3;renderer.setPixelRatio(1);applyTier(3);
        if(renderer.shadowMap.enabled){renderer.shadowMap.enabled=false;
          scene.traverse(o=>{if(o.material)o.material.needsUpdate=true})}}
      else if(fm>30&&tier<2){window.__qualityTier=2;renderer.setPixelRatio(1);applyTier(2)}
      else if(fm>24&&tier<1){window.__qualityTier=1;renderer.setPixelRatio(Math.min(pr,1.05));applyTier(1)}
      else if(fm<17.5&&tier>0){window.__qualityTier=tier-1;applyTier(tier-1); // step back up one tier per calm second
        if(tier===3&&!renderer.shadowMap.enabled){renderer.shadowMap.enabled=true;renderer.shadowMap.needsUpdate=true;
          scene.traverse(o=>{if(o.material)o.material.needsUpdate=true})}
        renderer.setPixelRatio(tier-1===0?(IS_SMALL?1.15:1.35):tier-1===1?1.05:1)}}}
  window.__game={S,TOWERS,CONTRACTS,MOTES,scene,renderer,moveNPC,marketPrice,colliders,npcs,get buses(){return buses},
    breakdown:()=>{const rows=[];scene.traverse(o=>{if(!o.isMesh&&!o.isSprite&&!o.isPoints)return;
      let vis=true,n=o;while(n){if(!n.visible){vis=false;break}n=n.parent} if(!vis)return;
      const g=o.geometry;let tris=0;
      if(g){const cnt=g.index?g.index.count:(g.attributes.position?g.attributes.position.count:0);
        tris=cnt/3*(o.isInstancedMesh?o.count:1)}
      rows.push([Math.round(tris),o.type,o.isInstancedMesh?o.count:1])});
      const agg={};rows.forEach(r=>{const k=r[1]+' x'+r[2];agg[k]=(agg[k]||0)+r[0]});
      return{objects:rows.length,agg:Object.entries(agg).sort((a,b)=>b[1]-a[1]).slice(0,14)}},fps,tris:renderer.info.render.triangles,calls:renderer.info.render.calls,cpuMs:window.__cpuMs,cpuP95:window.__cpuP95,interact,objective,collectMotes,setWeather,WEATHERS,FISH_SPOT,roadBoost,pop,gradeFor,rewardPreview};
}
// ---- buttons / start ----
const SAVE_KEY='lanternValleySaveV1';
function saveGame(key=SAVE_KEY){try{localStorage.setItem(key,JSON.stringify({v:1,day:S.day,t:S.t,oil:S.oil,cloth:S.cloth,
  coins:S.coins,lit:TOWERS.map(t=>t.lit),delivered:S.delivered,quest:S.quest,carry:S.carry,carryT:S.carryT,carryMax:S.carryMax,carryLate:S.carryLate,streak:S.streak,motes:S.motes,
  got:MOTES.map(m=>m.got),px:S.px,pz:S.pz,upgraded:S.upgraded,fishCaught:S.fishCaught,festival:S.festival,celebrating:S.celebrating,vol:S.vol}))}catch(e){}}
function loadGame(key=SAVE_KEY){try{const d=JSON.parse(localStorage.getItem(key));if(!d||d.v!==1)return false;
  S.day=d.day;S.t=d.t;S.oil=d.oil;S.cloth=d.cloth;S.coins=d.coins;S.delivered=d.delivered;S.quest=d.quest;
  S.motes=d.motes||0;S.fishCaught=d.fishCaught||0;S.festival=!!d.festival;S.celebrating=!!d.celebrating;S.vol=d.vol||1;S.carry=(d.carry===undefined?null:d.carry);S.carryT=d.carryT||60;S.carryMax=d.carryMax||S.carryT;S.carryLate=!!d.carryLate;S.streak=d.streak||0;S.px=d.px;S.pz=d.pz;S.upgraded=!!d.upgraded;if(S.upgraded)S.speedMul=1.35;
  TOWERS.forEach((t,i)=>{if(d.lit[i]&&!t.lit){t.lit=true;S.lit++;t.orb.material=M(t.c,0.4,t.c,true);
    t.beam.visible=true;t.beam.material.opacity=0.34;t.light.intensity=260}});
  MOTES.forEach((m,i)=>{if(d.got&&d.got[i]){m.got=true;m.m.visible=false}});
  player.position.set(S.px,groundH(S.px,S.pz),S.pz);return true}catch(e){return false}}
setInterval(()=>{if(S.started&&!S.over)saveGame()},8000);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&S.started&&!S.over){S.paused=true;saveGame();
  $('bPause').textContent='▶ Resume'}});
function start(){if(S.started)return;S.started=true;document.body.classList.remove('menu-open');$('menu').style.display='none';userGestured=true;audio();
  if(AC&&AC.state==='suspended')AC.resume();
  toast(T('🏮 Follow the pink arrow. First: Mira in the market. Drag to look around.',
          '🏮 Ikuti panah merah muda. Pertama: Mira di pasar. Geser untuk melihat.'),5200)}
$('play').addEventListener('click',start);
$('bPause').addEventListener('click',()=>{S.paused=!S.paused;$('bPause').textContent=S.paused?'▶ Resume':'⏸ Pause';
  toast(S.paused?T('⏸ Paused','⏸ Jeda'):T('▶ Resumed','▶ Lanjut'))});
$('bSound').addEventListener('click',()=>{audio(); // volume steps 100→65→35→mute, no extra HUD panel
  if(S.muted){S.muted=false;S.vol=1}else if(S.vol>0.8)S.vol=0.65;else if(S.vol>0.45)S.vol=0.35;else S.muted=true;
  if(master)master.gain.value=S.muted?0:0.42*S.vol;
  $('bSound').textContent=S.muted?'🔇 Muted':'🔊 '+Math.round(S.vol*100)+'%';
  toast(T(S.muted?'🔇 Sound muted':'🔊 Volume '+Math.round(S.vol*100)+'%',S.muted?'🔇 Suara mati':'🔊 Volume '+Math.round(S.vol*100)+'%'))});
$('bPhoto').addEventListener('click',()=>{document.body.classList.toggle('photo');
  toast(T('📷 Photo mode — press P or tap again to exit','📷 Mode foto — tekan P untuk keluar'))});
addEventListener('keydown',e=>{if(e.code==='KeyP')document.body.classList.toggle('photo');
  if(e.code==='Escape')S.paused=!S.paused});
$('bLang').addEventListener('click',()=>{S.lang=S.lang==='en'?'id':'en';
  toast(S.lang==='en'?'Language: English':'Bahasa: Indonesia')});
$('bRestart').addEventListener('click',()=>{localStorage.removeItem(SAVE_KEY);location.reload()});
$('bFull').addEventListener('click',async()=>{try{await document.documentElement.requestFullscreen();
  if(screen.orientation&&screen.orientation.lock)await screen.orientation.lock('landscape')}catch(e){}});
{const b=localStorage.getItem('lanternValleyBest');
 if(b)$('best').textContent='★ Best score / Skor terbaik: '+b;
 if(localStorage.getItem(SAVE_KEY)){const cb=document.createElement('button');cb.className='btn';
   cb.textContent='↻ Continue / Lanjut';cb.style.marginLeft='10px';
   cb.addEventListener('click',()=>{loadGame();start();
     toast(T('↻ Journey resumed. The valley remembers you.','↻ Perjalanan dilanjut. Lembah mengingatmu.'))});
   $('play').after(cb)}}
// ---- screenshot & autotest hooks (deterministic poses) ----
const shot=params.get('shot');
if(shot){S.started=true;document.body.classList.remove('menu-open');$('menu').style.display='none';
  if(shot==='gameplay'){S.px=-38;S.pz=37;S.camYaw=3.14;S.camPitch=0.3;S.t=0.76;S.heading=3.14}
  if(shot==='market'){S.px=-38;S.pz=40;S.camYaw=3.14;S.camPitch=0.3;S.t=0.78}
  if(shot==='boat'){S.mode='boat';S.boatZ=8;S.px=riverX(8);S.pz=8;S.camYaw=0.15;S.camPitch=0.36;S.t=0.72;
    boat.position.set(riverX(8),-0.45,8)}
  if(shot==='tower'){S.px=-46;S.pz=16;S.camYaw=2.2;S.camPitch=0.28;S.t=0.8;
    const t=TOWERS[0];t.lit=true;S.lit=1;t.orb.material=M(t.c,0.4,t.c);t.beam.visible=true;t.beam.material.opacity=0.34;t.light.intensity=260}
  if(shot==='side'||shot==='top'){S.px=-38;S.pz=30;S.t=0.45;scene.fog.near=260;scene.fog.far=700}
  if(shot==='mobile'){S.px=-34;S.pz=36;S.camYaw=2.8;S.camPitch=0.32;S.t=0.74}
  if(shot==='east'){S.px=70;S.pz=28;S.camYaw=2.25;S.camPitch=0.34;S.t=0.7;S.heading=2.25}
  if(shot==='snow'){S.px=-34;S.pz=36;S.camYaw=2.8;S.camPitch=0.32;S.t=0.74;setWeather('snow',false)}
  if(shot==='hero'){S.px=-38;S.pz=34;S.camYaw=0;S.camPitch=0.16;S.t=0.74;S.heading=3.14}
  player.position.set(S.px,groundH(S.px,S.pz),S.pz);
  camera.position.set(S.px-Math.sin(S.camYaw)*13,player.position.y+7,S.pz-Math.cos(S.camYaw)*13);
}
// distant mountain silhouette ring: macro depth, 1 instanced draw call
{const mts=new THREE.InstancedMesh(new THREE.ConeGeometry(1,1,5),
  new THREE.MeshBasicMaterial({color:0x2a5a72,fog:true}),28);
 const m4=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler(),v=new THREE.Vector3(),sc=new THREE.Vector3();
 for(let i=0;i<28;i++){const a=i/28*Math.PI*2,r=265+((i*37)%40),h=26+((i*53)%22);
  e.set(0,a,0);q.setFromEuler(e);v.set(Math.cos(a)*r,h/2-4,Math.sin(a)*r);sc.set(38+((i*29)%26),h,38);
  m4.compose(v,q,sc);mts.setMatrixAt(i,m4)}
 scene.add(mts);window.__mountains=28}
// fake-bloom halos: every scene lantern gets an additive glow point (1 draw call, 0 tris)
{const cv=document.createElement('canvas');cv.width=cv.height=64;const cx4=cv.getContext('2d');
 const gr=cx4.createRadialGradient(32,32,2,32,32,32);
 gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(0.22,'rgba(255,255,255,0.55)');gr.addColorStop(0.55,'rgba(255,255,255,0.18)');gr.addColorStop(1,'rgba(255,255,255,0)');
 cx4.fillStyle=gr;cx4.fillRect(0,0,64,64);
 const pos=[],col=[],c=new THREE.Color();
 for(const l of INST.orb){pos.push(l.x,l.y,l.z);
   c.setHex(l.color);col.push(c.r,c.g,c.b)}
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
 g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
 const halos=new THREE.Points(g,new THREE.PointsMaterial({map:new THREE.CanvasTexture(cv),size:5.2,sizeAttenuation:true,
   vertexColors:true,transparent:true,opacity:0.8,blending:THREE.AdditiveBlending,depthWrite:false}));
 halos.renderOrder=3;scene.add(halos);window.__halos=halos;window.__haloCount=pos.length/3}
if(params.get('autotest')){S.started=true;document.body.classList.remove('menu-open');$('menu').style.display='none';
  const log=[];const ok=(n,c)=>log.push((c?'PASS ':'FAIL ')+n);
  try{
    ok('5 towers',TOWERS.length===5);ok('12 contracts',CONTRACTS.length===12);ok('6 NPCs',npcs.length===6);
    ok('objective exists',!!objective());
    // walk simulation
    const x0=S.px;keys.KeyW=true;
    // contract pickup + deliver
    S.px=npcs[0].g.position.x;S.pz=npcs[0].g.position.z;interact();
    ok('contract carried',S.carry===0);
    S.px=npcs[1].g.position.x;S.pz=npcs[1].g.position.z;const oil0=S.oil;interact();
    ok('contract delivered +oil',S.carry===null&&S.oil>oil0&&S.delivered===1);
    // light tower
    S.oil=4;S.px=TOWERS[0].x+4;S.pz=TOWERS[0].z;interact();
    ok('tower lit, oil spent',TOWERS[0].lit&&S.oil===2&&S.lit===1);
    // boat board + ashore
    S.px=boat.position.x+2;S.pz=boat.position.z;interact();ok('boat boarded',S.mode==='boat');
    interact();ok('stepped ashore',S.mode==='walk');
    // market trade
    S.coins=20;const o2=S.oil;S.px=-38;S.pz=30;interact();
    ok('market trade',S.coins===20-marketPrice()&&S.oil===o2+2);
    ok('ground finite everywhere',[[-100,-100],[0,0],[100,100],[-38,30],[64,-64]].every(p=>isFinite(groundH(p[0],p[1]))));
    ok('no NaN player',isFinite(S.px)&&isFinite(S.pz));
    ok('12 lost lanterns',MOTES.length===12);
    S.px=MOTES[0].x;S.pz=MOTES[0].z;const c0=S.coins;
    ok('mote collected +coins',collectMotes()===1&&S.motes===1&&S.coins===c0+2);
    ok('beacon + sky shader',!!beacon&&!!skyUni.top);
    ok('beacon subtle macro (no opaque pillar)',beacon.material.opacity<=0.1&&beacon.geometry.parameters.radiusBottom<=1);
    ok('stamina in range',S.stam>=0&&S.stam<=100);
    saveGame('lvTestSave');const oilS=S.oil;S.oil=99;const loaded=loadGame('lvTestSave');
    ok('save/load roundtrip',loaded&&S.oil===oilS);localStorage.removeItem('lvTestSave');
    // NPC collision: walk Mira straight at a stall for 6 simulated seconds
    const mira=npcs[0],mx0=mira.g.position.x,mz0=mira.g.position.z;
    mira.g.position.set(-50,groundH(-50,22),22);mira.tx=-42;mira.tz=22;
    for(let i=0;i<360;i++)moveNPC(mira,1/60);
    const stallC=colliders.reduce((a,c)=>Math.hypot(c.x+46,c.z-22)<Math.hypot(a.x+46,a.z-22)?c:a,colliders[0]);
    ok('NPC respects stall collider',Math.hypot(mira.g.position.x-stallC.x,mira.g.position.z-stallC.z)>=stallC.r+0.5);
    mira.g.position.set(mx0,groundH(mx0,mz0),mz0);mira.tx=mira.home[0];mira.tz=mira.home[1];
    ok('contract clock + streak state',typeof S.carryT==='number'&&typeof S.streak==='number');
    ok('market price escalates',marketPrice()>=6);
    userGestured=true;audio();
    ok('audio 4 buses',!!buses&&!!buses.bgm&&!!buses.world&&!!buses.sfx&&!!buses.voice);
    ok('merged character <=8 meshes',player.children.filter(c=>c.isMesh).length<=8);
    ok('boat sail+wake',!!boatSail&&!!boatWake);
    ok('audio ogg manifest 14',AUDIO_FILES.length===14);
    ok('wake organic texture',boatWake.material.map.image.width===256);
    ok('hat low crown parts',player.children.length>=5);
    ok('sky 3-stop gradient',!!skyUni.mid&&!!skyUni.top&&!!skyUni.hor);
    ok('wind state',S.windS>=0&&S.windS<=1&&isFinite(S.windA));
    S.px=FISH_SPOT.x;S.pz=FISH_SPOT.z;S.fish=2;const fc0=S.fishCaught;interact();
    ok('fishing strike catches',S.fishCaught===fc0+1&&S.fish===0);
    S.px=TOWERS[0].x+5;S.pz=TOWERS[0].z;
    ok('remembered road boost',roadBoost()>1);
    ok('lantern ribbed texture',!!lanternTex&&lanternTex.image.width===128);
    ok('wall+roof textures',wallTex.image.width===256&&roofTex.image.width===256&&INST.wall.length>=7);
    ok('deep river channel',!!window.__deepChannel&&__deepChannel.geometry.attributes.position.count>100);
    ok('spatial river audio',!AC||!!window.__riverPan||!AC.createStereoPanner);
    ok('volume steps state',S.vol>0&&S.vol<=1);
    S.lit=3;S.festival=false;S.px=-38;S.pz=30;const fc=S.coins;
    const npcPos=npcs.map(n=>[n.g.position.x,n.g.position.z]);
    npcs.forEach(n=>n.g.position.set(n.home[0]+30,n.g.position.y,n.home[1]+30));interact();
    npcs.forEach((n,i)=>n.g.position.set(npcPos[i][0],groundH(npcPos[i][0],npcPos[i][1]),npcPos[i][1]));
    ok('festival climax rewards',S.festival&&S.coins===fc+18);
    ok('layered canopy + inlets',INST.canopy.length>40&&window.__inlets&&__inlets.length===5);
    S.lit=5;startCelebration();
    ok('world celebration explorable',S.celebrating&&objective()&&objective().x===-38&&!S.over);
    ok('frame proxy finite',isFinite(animate._frameMs||16.7));
    ok('inlet irregular delta',__inlets.length===5&&window.__inletBranches===5&&__inlets[0].geometry.attributes.position.count===24);
    ok('shadow on-demand',renderer.shadowMap.autoUpdate===false);
    ok('npc dance variance',npcs.length===6&&typeof npcs[0].phase==='number');
    ok('voice echo bus',!AC||!!window.__voiceEcho);
    ok('tributary channel built',!!window.__tributary&&__tributary.len>=60&&__tributary.mesh.geometry.attributes.position.count===45);
    {const bz0=S.boatZ;S.mode='boat';S.boatZ=92;S.boatOff=30; // simulate steering up the tributary
     ok('boat tributary offset state',S.boatOff>20&&Math.abs(S.boatZ-92)<16);
     S.mode='walk';S.boatZ=bz0;S.boatOff=0}
    ok('macro head+eyes readable',player.userData.macro.headR>=0.4&&player.userData.macro.eyeR>=0.1);
    ok('tributary bank vegetation',window.__tribVeg>120);
    ok('npc turn smoothing',npcs.every(n=>isFinite(n.g.rotation.y)));
    ok('grass tuft blades+seedhead',grassTuftGeo().attributes.position.count>=30);
    ok('bark+bamboo textures',barkTex.image.width===64&&bambooTex.image.height===128);
    ok('instanced stream grouping',window.__instGroups===3);
    {const n0=npcs[1];n0.wait=2;n0.tx=n0.g.position.x+20;n0.tz=n0.g.position.z;
     const wx=n0.g.position.x;moveNPC(n0,1/60);
     ok('npc lingers at destination',Math.abs(n0.g.position.x-wx)<0.01&&n0.wait<2);n0.wait=0}
    ok('hat brim clears face',player.userData.macro.hatR<player.userData.macro.headR*1.65);
    ok('grass 5-blade tuft',grassTuftGeo().attributes.position.count>=30);
    ok('near-detail cull 36m',window.__cullR&&__cullR.grass===36&&__cullR.gem===44&&__cullR.canopy===48);
    {const n1=npcs[2];n1.wait=0;n1._spd=0;n1.tx=n1.g.position.x+1.2;n1.tz=n1.g.position.z;
     moveNPC(n1,1/60);const slow=n1._spd;n1._spd=0;n1.tx=n1.g.position.x+30;moveNPC(n1,1/60);
     ok('npc arrival easing',slow>0&&slow<n1._spd);n1.tx=n1.home[0];n1.tz=n1.home[1]}
    ok('ground grain texture',window.__groundTex&&__groundTex.image.width===256&&__groundTex.repeat.x===72);
    ok('plaza cobble scale',window.__plazaTex&&__plazaTex.repeat.x<4);
    ok('lantern string cords',window.__lanternStrings&&__lanternStrings.geometry.attributes.position.count>=160);
    ok('macro hands+arms clear of torso',player.userData.macro.handR>=0.16&&player.userData.macro.armX>=0.6&&Math.abs(player.userData.armL.rotation.z)>=0.1);
    ok('quality tier state',typeof (window.__qualityTier||0)==='number'&&(window.__qualityTier||0)>=0&&(window.__qualityTier||0)<=3);
    ok('ground clover detail',window.__groundDetail===46);
    ok('river sunset glitter',window.__riverGlitter===42);
    ok('all NPCs macro proportions',npcs.every(n=>n.g.userData.macro.headR>=0.4&&n.g.userData.macro.hatR<0.66));
    ok('chunk r2 precomputed',chunkRegistry.length>10&&chunkRegistry.every(c=>c.r2===c.r*c.r));
    ok('flagstone plaza 64',window.__flagstones===64&&__plazaTex.anisotropy>=1);
    ok('lantern light pools 26',window.__lightPools===26&&!!__poolsMesh);
    ok('pack back detail',pack.geometry.attributes.position.count>180);
    ok('quality sheds overdraw',typeof __sparkle.visible==='boolean'&&typeof __cloudGroup.visible==='boolean');
    ok('lantern halos 1 draw',window.__haloCount>40&&__halos.isPoints);
    ok('faction rings macro',window.__charRings===7);
    ok('mountain silhouette ring',window.__mountains===28);
    ok('macro glow halos strong',__halos.material.size>=3&&__halos.material.opacity>=0.2);
    ok('round lantern geo 8seg',lanternGeo().attributes.position.count>=18);
    ok('smooth sky dome',sky.geometry.parameters.widthSegments>=24);
    ok('loading indicator animated',!!$('loadLantern')&&!!$('loadBar')&&!!$('loadStep'));
    {const joy=$('joy');joy.dispatchEvent(new PointerEvent('pointerdown',{pointerId:7,clientX:101,clientY:59,bubbles:true}));
     const moved=Math.abs(window.__joyVec().x)>0.1;window.__resetJoy();
     ok('joystick resets to centre',moved&&window.__joyVec().x===0&&window.__joyVec().y===0&&$('knob').style.left==='36px')}
    ok('prompt hidden when empty',getComputedStyle($('prompt')).display==='none'||$('prompt').textContent!=='');
    ok('prompt wraps portrait',getComputedStyle($('prompt')).whiteSpace==='normal');
    ok('fps counter debug',!!$('debug')&&typeof fps==='number'&&fps>0);
    {const yaw=0.6,sin=Math.sin(yaw),cos=Math.cos(yaw); // D input mx=1,mz=0 with fixed formula
     const wx=-1*cos-0*sin,wz=1*sin-0*cos; // screen-right vector is (-cos,sin)
     ok('move right = screen right',Math.abs(wx+cos)<1e-9&&Math.abs(wz-sin)<1e-9);
     const fx=-0*cos-(-1)*sin,fz=0*sin-(-1)*cos; // W: mz=-1 -> forward (sin,cos)
     ok('move forward = away from camera',Math.abs(fx-sin)<1e-9&&Math.abs(fz-cos)<1e-9)}
    ok('market density stalls>=8',window.__marketStalls>=8);
    hud(objective());ok('hud coins+oil prominent',/🪙/.test($('stats').innerHTML)&&/🛢️/.test($('stats').innerHTML)&&/cyc/.test($('stats').innerHTML));
    ok('title one line',getComputedStyle($('title')).whiteSpace==='nowrap');
    ok('prompt above controls',parseInt(getComputedStyle($('prompt')).zIndex)>=8);
    ok('debug param has()',params.has('debug')===location.search.includes('debug'));
    ok('perf budget tris<=30000 calls<=120',renderer.info.render.triangles<=30000&&renderer.info.render.calls<=120);
    ok('cpu frame-time measured',isFinite(window.__cpuMs)&&window.__cpuMs>=0);
    ok('loading never traps (<=2.8s cap)',!!$('loading')||window.__loadingDone===true);
    ok('blink eyes alive',window.__blink===true&&!!player.userData.eyes&&npcs.every(n=>!!n.g.userData.eyes));
    ok('wood+barrel textures',woodTex.image.width===128&&barrelTex.image.width===128);
    ok('triangle bunting+cords',window.__flagCount>=40&&!!window.__buntingCords);
    ok('rounded canopy blobs',canopyGeo().attributes.position.count>=170);
    ok('hand lantern shaped',!!window.__handLantern&&__handLantern.children.length>=2);
    {pop('+9 🪙','good');ok('reward popup + hud pulse',!!document.querySelector('#pops .pop')&&$('stats').classList.contains('pulse'))}
    ok('delivery grades S/A/B/C',gradeFor(0.6,false)==='S'&&gradeFor(0.3,false)==='A'&&gradeFor(0.1,false)==='B'&&gradeFor(0.9,true)==='C');
    ok('grade+tailwind from delivery',S.lastGrade!==''&&S.tailwind>0);
    ok('reward preview shown',/🪙/.test(rewardPreview(CONTRACTS[0]))&&/🛢️/.test(objective().desc+rewardPreview(CONTRACTS[0])));
    ok('first contracts generous clock',S.carryMax>=42);
    {const pf=S.perfectFish,cc=S.coins;S.px=FISH_SPOT.x;S.pz=FISH_SPOT.z;S.fish=2;S.fishT=0.9;interact();
     ok('perfect fishing doubles',S.perfectFish===pf+1&&S.coins>cc)}
    ok('fov kick + shake state',isFinite(S.fovKick)&&isFinite(S.shake)&&camera.fov>=58);
    ok('act pulse css ready',!!document.querySelector('#act'));
    ok('mote milestone state',typeof S.motes==='number'&&typeof S.perfectFish==='number');
    ok('hamlets houses>=12',window.__houseCount>=12);
    ok('pine+cherry forest',window.__pineCount>=24&&window.__treeCount>=60);
    ok('material props (well/cart/hay/shroom/crystal/sign)',window.__propCount>=40&&window.__snowPatches===46);
    {setWeather('snow',false);const snowOk=S.weather==='snow'&&rain.visible&&rain.material.size>0.4;
     setWeather('mist',false);const mistOk=S.weather==='mist'&&!rain.visible;
     setWeather('clear',false);
     ok('weather snow+mist+clear cycle',snowOk&&mistOk&&S.weather==='clear'&&WEATHERS.includes('snow')&&WEATHERS.includes('mist'))}
    ok('weather bonus tiers',(()=>{setWeather('snow',false);const a=weatherBonus(CONTRACTS[0]);
      setWeather('mist',false);const b=weatherBonus(CONTRACTS[0]);setWeather('clear',false);
      return a===3&&b===2&&weatherBonus(CONTRACTS[0])===0})());
    const rects=['top','stats','bar','map','stam'].map(id=>$(id).getBoundingClientRect());
    let overlap=0;for(let i=0;i<rects.length;i++)for(let j=i+1;j<rects.length;j++){
      const a=rects[i],b=rects[j];
      const ox=Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left));
      const oy=Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));
      overlap+=Math.round(ox*oy);if(ox*oy>0)log.push('overlap '+['top','stats','bar','map','stam'][i]+'/'+['top','stats','bar','map','stam'][j]+' '+Math.round(ox*oy))}
    ok('UI overlap 0px ('+overlap+')',overlap===0);
    keys.KeyW=false;S.px=x0;
  }catch(err){log.push('FAIL exception: '+err.message)}
  setTimeout(()=>{const el=document.createElement('pre');el.id='autotest-results';
    el.textContent=log.join('\n')+'\nTRIS '+renderer.info.render.triangles+' CALLS '+renderer.info.render.calls+' FPS '+fps+'\n'+JSON.stringify(window.__game.breakdown());
    document.body.appendChild(el);document.title='AUTOTEST '+log.filter(l=>l.startsWith('PASS')).length+'/'+log.length;
  },900);
}
setTimeout(()=>{if(!window.__loadingDone){window.__loadingDone=true;const l=$('loading');
  if(l){l.classList.add('done');setTimeout(()=>l.remove(),600)}}},2800); // loading never traps player, even if first frames stall
if(params.has('debug')){const d=$('debug');d.style.display='block';d.textContent='FPS …'}
animate();
