import * as THREE from '/vendor/three.js';
import { gsap } from '/vendor/gsap/index.js';

const TOP=.38;
const pos=square=>({x:square.charCodeAt(0)-97-3.5,z:3.5-(Number(square[1])-1)});
const profiles={
 p:[[0,0],[.29,0],[.32,.035],[.32,.09],[.29,.14],[.25,.17],[.26,.21],[.20,.26],[.14,.33],[.11,.53],[.16,.60],[.19,.64],[.18,.69],[0,.70]],
 r:[[0,0],[.33,0],[.36,.05],[.35,.13],[.30,.20],[.29,.24],[.24,.29],[.21,.42],[.22,.81],[.28,.88],[.30,.95],[.30,1.10],[0,1.10]],
 n:[[0,0],[.33,0],[.35,.06],[.34,.14],[.29,.20],[.28,.24],[.23,.29],[.21,.38],[.22,.45],[0,.46]],
 b:[[0,0],[.33,0],[.35,.06],[.34,.14],[.29,.20],[.28,.25],[.22,.30],[.14,.58],[.12,.86],[.23,.93],[.23,.99],[.15,1.05],[0,1.05]],
 q:[[0,0],[.35,0],[.37,.06],[.36,.14],[.31,.21],[.30,.26],[.23,.32],[.14,.69],[.13,.97],[.25,1.04],[.25,1.10],[.18,1.15],[.29,1.37],[.28,1.41],[0,1.41]],
 k:[[0,0],[.35,0],[.37,.06],[.36,.14],[.31,.21],[.30,.26],[.24,.32],[.15,.74],[.15,1.10],[.26,1.16],[.27,1.23],[.20,1.29],[.20,1.35],[0,1.35]]
};
function mesh(geometry,material,parent,x=0,y=0,z=0){const object=new THREE.Mesh(geometry,material);object.position.set(x,y,z);object.castShadow=true;object.receiveShadow=true;parent.add(object);return object}
function ball(radius,material,parent,x,y,z=0){return mesh(new THREE.SphereGeometry(radius,28,20),material,parent,x,y,z)}
function woodTexture(){
 const c=document.createElement('canvas');c.width=512;c.height=512;const g=c.getContext('2d');
 g.fillStyle='#563824';g.fillRect(0,0,512,512);
 for(let i=0;i<850;i++){
  const y=i*512/850;g.strokeStyle=i%3?'#a16c3730':'#1f130c60';g.lineWidth=i%8===0?1.8:.65;g.beginPath();
  for(let x=0;x<=512;x+=8){const yy=y+Math.sin(x*.014+i*.043)*3+Math.sin(x*.049+i*.011)*.9;if(x===0)g.moveTo(x,yy);else g.lineTo(x,yy)}g.stroke();
 }
 const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;return texture;
}
function stoneTexture(dark){
 const c=document.createElement('canvas');c.width=256;c.height=256;const g=c.getContext('2d');g.fillStyle=dark?'#3c413c':'#d8ceb6';g.fillRect(0,0,256,256);
 for(let j=0;j<20;j++){g.strokeStyle=dark?'#b8c5b40d':'#7b79651c';g.lineWidth=j%4===0?1.3:.5;g.beginPath();for(let x=0;x<=256;x+=6){const y=30+j*19+x*.23+Math.sin(x*.025+j)*15+Math.sin(x*.07+j*4)*4;if(x===0)g.moveTo(x,y);else g.lineTo(x,y)}g.stroke();}
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;
}

export class ChessScene {
 constructor(onSquare){
  this.available=false;this.onSquare=onSquare;this.pieces=new Map();this.tiles=new Map();this.hitTargets=[];this.pendingRender=0;this.busy=false;this.reversed=false;
  this.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  try{
   this.renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'});
   this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;
   this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.2;
   this.renderer.domElement.setAttribute('aria-label','Dreidimensionales Schachbrett: Figur und Zielfeld anklicken');
   this.renderer.domElement.addEventListener('webglcontextlost',event=>{event.preventDefault();this.available=false;this.host?.dispatchEvent(new CustomEvent('chess-renderer-lost',{bubbles:true}));});
   this.scene=new THREE.Scene();this.camera=new THREE.OrthographicCamera(-7,7,6,-6,.1,100);this.scene.add(new THREE.HemisphereLight('#f0eadb','#303d4b',2));
   const key=new THREE.DirectionalLight('#fff0d3',4.2);key.position.set(-5,12,5);key.castShadow=true;key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-7,right:7,top:7,bottom:-7,near:1,far:28});key.shadow.bias=-.00015;key.shadow.normalBias=.025;this.scene.add(key);
   const rim=new THREE.DirectionalLight('#94c5e1',2.8);rim.position.set(6,7,-6);this.scene.add(rim);
   this.makeEnvironment();
   this.materials={
    w:new THREE.MeshPhysicalMaterial({color:'#e4ddc9',roughness:.23,metalness:.06,clearcoat:.6,clearcoatRoughness:.2}),
    b:new THREE.MeshPhysicalMaterial({color:'#202827',roughness:.22,metalness:.16,clearcoat:.7,clearcoatRoughness:.18}),
    gold:new THREE.MeshStandardMaterial({color:'#b99a61',metalness:.78,roughness:.31}),
    felt:new THREE.MeshStandardMaterial({color:'#1e3630',roughness:1}),
    eye:new THREE.MeshStandardMaterial({color:'#0d1113',roughness:.35})
   };
   this.boardRoot=new THREE.Group();this.scene.add(this.boardRoot);this.makeBoard();
   this.raycaster=new THREE.Raycaster();this.pointer=new THREE.Vector2();
   this.renderer.domElement.addEventListener('pointerup',e=>{if(this.busy||e.button!==0)return;const square=this.pick(e);if(square)this.onSquare(square)});
   this.renderer.domElement.addEventListener('pointermove',e=>{if(!this.busy)this.hover(this.pick(e))});
   this.renderer.domElement.addEventListener('pointerleave',()=>this.hover(null));
   this.resizeObserver=new ResizeObserver(()=>this.resize());this.available=true;
  }catch(error){this.renderer?.dispose();console.warn('3D-Schach nicht verfügbar, verwende 2D-Brett.',error)}
 }
 makeEnvironment(){
  const room=new THREE.Scene();room.background=new THREE.Color('#a9a69f');
  const roomMaterial=new THREE.MeshBasicMaterial({color:'#a7aaa6',side:THREE.BackSide});mesh(new THREE.BoxGeometry(28,20,28),roomMaterial,room,0,4,0);
  for(const [x,y,z,sx,sy,sz] of [[-8,8,2,1,7,9],[6,9,-3,1,6,7],[0,12,0,8,.1,6]])mesh(new THREE.BoxGeometry(sx,sy,sz),new THREE.MeshBasicMaterial({color:'#fff8e9'}),room,x,y,z);
  const pmrem=new THREE.PMREMGenerator(this.renderer);this.environment=pmrem.fromScene(room,.05);this.scene.environment=this.environment.texture;pmrem.dispose();room.traverse(o=>{o.geometry?.dispose();if(o.material)o.material.dispose()});
 }
 makeBoard(){
  const wood=new THREE.MeshStandardMaterial({map:woodTexture(),roughness:.34,metalness:.04});
  const sides=new THREE.MeshStandardMaterial({color:'#251c16',roughness:.3,metalness:.08});
  mesh(new THREE.BoxGeometry(9.18,.40,9.18),sides,this.boardRoot,0,.03,0);
  mesh(new THREE.BoxGeometry(9.08,.12,9.08),wood,this.boardRoot,0,.27,0);
  for(const z of [-4.47,4.47])mesh(new THREE.BoxGeometry(8.95,.016,.018),this.materials.gold,this.boardRoot,0,.338,z);
  for(const x of [-4.47,4.47])mesh(new THREE.BoxGeometry(.018,.016,8.95),this.materials.gold,this.boardRoot,x,.338,0);
  const light=new THREE.MeshStandardMaterial({map:stoneTexture(false),roughness:.32,metalness:.03});
  const dark=new THREE.MeshStandardMaterial({map:stoneTexture(true),roughness:.3,metalness:.08});
  for(let rank=1;rank<=8;rank++)for(let file=0;file<8;file++){
   const square=String.fromCharCode(97+file)+rank,p=pos(square),mat=((file+rank)%2?dark:light).clone();
   const tile=mesh(new THREE.BoxGeometry(.996,.055,.996),mat,this.boardRoot,p.x,TOP-.0275,p.z);tile.userData.square=square;this.tiles.set(square,tile);this.hitTargets.push(tile);
  }
  for(let i=0;i<8;i++){
   this.label(String.fromCharCode(97+i),i-3.5,4.23,0);this.label(String.fromCharCode(104-i),3.5-i,-4.23,Math.PI);
   this.label(String(8-i),-4.23,i-3.5,Math.PI/2);this.label(String(i+1),4.23,3.5-i,-Math.PI/2);
  }
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(200,200),new THREE.MeshStandardMaterial({color:'#111a20',roughness:.86}));ground.rotation.x=-Math.PI/2;ground.position.y=-.23;ground.receiveShadow=true;this.scene.add(ground);
  this.selection=mesh(new THREE.RingGeometry(.39,.455,64),new THREE.MeshBasicMaterial({color:'#d9b96d',side:THREE.DoubleSide,transparent:true,opacity:.9}),this.boardRoot);this.selection.rotation.x=-Math.PI/2;this.selection.position.y=TOP+.004;this.selection.visible=false;this.selection.castShadow=false;
  this.legalMarkers=new THREE.Group();this.boardRoot.add(this.legalMarkers);
 }
 label(text,x,z,rotation){
  const c=document.createElement('canvas');c.width=128;c.height=128;const g=c.getContext('2d');g.fillStyle='#d5bc8b';g.font='600 72px Georgia';g.textAlign='center';g.textBaseline='middle';g.fillText(text,64,67);
  const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;const material=new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false});const object=mesh(new THREE.PlaneGeometry(.21,.21),material,this.boardRoot,x,.342,z);object.rotation.set(-Math.PI/2,0,rotation);object.castShadow=false;
 }
 createPiece(type,color){
  const group=new THREE.Group(),material=this.materials[color],trim=this.materials.gold;
  mesh(new THREE.LatheGeometry(profiles[type].map(([r,y])=>new THREE.Vector2(r,y)),56),material,group);
  mesh(new THREE.CylinderGeometry(.28,.28,.018,48),this.materials.felt,group,0,.008);
  const ring=mesh(new THREE.TorusGeometry(type==='p'?.277:.307,.012,8,56),trim,group,0,.164);ring.rotation.x=Math.PI/2;
  if(type==='p')ball(.205,material,group,0,.82);
  if(type==='r'){
   mesh(new THREE.CylinderGeometry(.245,.27,.12,48),material,group,0,1.10);
   for(let i=0;i<6;i++){const angle=i*Math.PI/3;const tooth=mesh(new THREE.BoxGeometry(.16,.18,.14),material,group,Math.cos(angle)*.23,1.24,Math.sin(angle)*.23);tooth.rotation.y=-angle;}
  }
  if(type==='b'){
   const head=ball(.235,material,group,0,1.19);head.scale.set(.81,1.38,.81);
   const slit=mesh(new THREE.BoxGeometry(.032,.27,.30),this.materials.eye,group,.065,1.33);slit.rotation.z=-.42;ball(.052,trim,group,0,1.51);
  }
  if(type==='q'){
   for(let i=0;i<8;i++){const angle=i*Math.PI/4;const spike=mesh(new THREE.ConeGeometry(.055,.21,16),material,group,Math.cos(angle)*.25,1.48,Math.sin(angle)*.25);ball(.046,trim,group,spike.position.x,1.59,spike.position.z)}ball(.09,material,group,0,1.50);
  }
  if(type==='k'){
   mesh(new THREE.CylinderGeometry(.11,.15,.15,32),material,group,0,1.39);
   mesh(new THREE.BoxGeometry(.095,.38,.095),material,group,0,1.65);
   mesh(new THREE.BoxGeometry(.30,.095,.095),material,group,0,1.68);
   mesh(new THREE.BoxGeometry(.034,.12,.099),trim,group,0,1.66);
  }
  if(type==='n'){
   const horse=new THREE.Shape();horse.moveTo(-.21,.39);horse.bezierCurveTo(-.29,.72,-.16,1.03,-.12,1.19);horse.lineTo(-.14,1.44);horse.lineTo(.01,1.34);horse.lineTo(.13,1.39);horse.lineTo(.19,1.24);horse.lineTo(.41,1.09);horse.lineTo(.40,.94);horse.lineTo(.24,.91);horse.lineTo(.14,1.0);horse.lineTo(.03,.85);horse.lineTo(.19,.62);horse.lineTo(.20,.39);horse.closePath();
   const geometry=new THREE.ExtrudeGeometry(horse,{depth:.23,bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:.034,bevelThickness:.025,curveSegments:18});geometry.translate(0,0,-.115);const head=mesh(geometry,material,group);head.rotation.y=color==='w'?-Math.PI/2:Math.PI/2;
   for(const side of [-1,1]){const eye=ball(.032,this.materials.eye,head,.12,1.20,side*.139);eye.scale.z=.4;}
   for(let i=0;i<6;i++){const mane=mesh(new THREE.BoxGeometry(.07,.12,.28),material,head,-.18+i*.012,.70+i*.09);mane.rotation.z=-.15;}
  }
  group.userData.type=type;group.userData.color=color;return group;
 }
 attach(host){
  if(!this.available)return false;
  this.host=host;host.appendChild(this.renderer.domElement);this.resizeObserver.disconnect();this.resizeObserver.observe(host);this.resize();return true;
 }
 setBoard(game){
  if(!this.available||this.fen===game.fen())return;this.fen=game.fen();
  for(const piece of this.pieces.values()){this.boardRoot.remove(piece);piece.traverse(o=>o.geometry?.dispose())}this.pieces.clear();
  for(let rank=1;rank<=8;rank++)for(const file of 'abcdefgh'){
   const square=file+rank,piece=game.get(square);if(!piece)continue;
   const model=this.createPiece(piece.type,piece.color),p=pos(square);model.position.set(p.x,TOP,p.z);model.userData.square=square;this.boardRoot.add(model);this.pieces.set(square,model);
  }
  this.invalidate();
 }
 highlight(selected,legal){
  if(!this.available)return;this.selected=selected;this.legal=legal;
  for(const [square,tile] of this.tiles){tile.material.emissive.set(square===selected?'#9b6829':legal.includes(square)?'#2a5648':'#000000');tile.material.emissiveIntensity=square===selected?.35:.18;}
  this.selection.visible=!!selected;if(selected){const p=pos(selected);this.selection.position.set(p.x,TOP+.005,p.z)}
  while(this.legalMarkers.children.length){const marker=this.legalMarkers.children[0];this.legalMarkers.remove(marker);marker.geometry.dispose();marker.material.dispose()}
  for(const square of legal){const p=pos(square),occupied=this.pieces.has(square);const marker=mesh(occupied?new THREE.RingGeometry(.40,.44,48):new THREE.CircleGeometry(.105,32),new THREE.MeshBasicMaterial({color:'#c6a45e',transparent:true,opacity:.83,side:THREE.DoubleSide}),this.legalMarkers,p.x,TOP+.008,p.z);marker.rotation.x=-Math.PI/2;marker.castShadow=false;}
  this.invalidate();
 }
 pick(event){
  const rect=this.renderer.domElement.getBoundingClientRect();this.pointer.set((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1);this.raycaster.setFromCamera(this.pointer,this.camera);
  const hits=this.raycaster.intersectObjects([...this.hitTargets,...this.pieces.values()],true);
  for(const hit of hits){let object=hit.object;while(object&&!object.userData.square)object=object.parent;if(object?.userData.square)return object.userData.square}return null;
 }
 hover(square){
  if(this.hoverSquare===square)return;this.hoverSquare=square;this.renderer.domElement.style.cursor=square?'pointer':'default';
  for(const [key,tile] of this.tiles)if(key!==this.selected&&!this.legal?.includes(key)){tile.material.emissive.set(key===square?'#9b9973':'#000000');tile.material.emissiveIntensity=.1}
  this.invalidate();
 }
 resize(){
  if(!this.host||!this.available)return;const width=this.host.clientWidth,height=this.host.clientHeight;if(!width||!height)return;
  this.renderer.setSize(width,height);const direction=this.reversed?-1:1;this.camera.position.set(4.8*direction,11.8,11.5*direction);this.camera.lookAt(0,.35,0);this.camera.updateMatrixWorld();
  const inverse=this.camera.matrixWorldInverse;let maxX=0,maxY=0;
  for(const x of [-4.7,4.7])for(const y of [-.2,2.1])for(const z of [-4.7,4.7]){const corner=new THREE.Vector3(x,y,z).applyMatrix4(inverse);maxX=Math.max(maxX,Math.abs(corner.x));maxY=Math.max(maxY,Math.abs(corner.y))}
  const half=Math.max(maxY,maxX/(width/height))*1.055;this.camera.left=-half*width/height;this.camera.right=-this.camera.left;this.camera.top=half;this.camera.bottom=-half;this.camera.updateProjectionMatrix();this.invalidate();
 }
 rotate(){if(this.busy)return;this.reversed=!this.reversed;this.resize()}
 invalidate(){if(this.pendingRender||!this.available)return;this.pendingRender=requestAnimationFrame(()=>{this.pendingRender=0;if(this.host?.isConnected)this.renderer.render(this.scene,this.camera)})}
 animateMove(move,game){
  if(!this.available||this.reduced){this.setBoard(game);return Promise.resolve()}
  const piece=this.pieces.get(move.from);if(!piece){this.setBoard(game);return Promise.resolve()}
  this.busy=true;this.highlight(null,[]);
  const destination=pos(move.to),source=pos(move.from),dx=destination.x-source.x,dz=destination.z-source.z,length=Math.hypot(dx,dz);
  const captureSquare=move.flags.includes('e')?move.to[0]+move.from[1]:move.to;
  const victim=move.captured?this.pieces.get(captureSquare):null;
  return new Promise(resolve=>{
   const finish=()=>{this.busy=false;this.timeline=null;this.setBoard(game);resolve()};
   const timeline=gsap.timeline({onUpdate:()=>this.invalidate(),onComplete:finish});this.timeline=timeline;
   if(victim){
    const direction=Math.atan2(dx,dz);const fall={angle:0};
    timeline.to(fall,{angle:Math.PI*.49,duration:.32,ease:'power2.in',onUpdate:()=>{victim.rotation.x=Math.cos(direction)*fall.angle;victim.rotation.z=-Math.sin(direction)*fall.angle;victim.position.y=TOP+Math.sin(fall.angle)*.12}},0);
    timeline.to(victim.position,{x:victim.position.x+(dx/length)*.28,z:victim.position.z+(dz/length)*.28,duration:.32,ease:'power2.out'},0);
    timeline.to(victim.scale,{x:.001,y:.001,z:.001,duration:.14,ease:'power1.in'},.32);
   }
   const start=victim?.18:0,duration=Math.min(.92,.44+length*.07),travel={t:0};
   timeline.to(travel,{t:1,duration,ease:'power2.inOut',onUpdate:()=>{
    const t=travel.t;piece.position.x=source.x+dx*t;piece.position.z=source.z+dz*t;
    // A knight is lifted to clear occupied squares; other pieces skim the felt base.
    piece.position.y=TOP+Math.sin(Math.PI*t)*(move.piece==='n'?.72:.075);
    const acceleration=Math.sin(2*Math.PI*t)*.045;piece.rotation.x=-dz/length*acceleration;piece.rotation.z=dx/length*acceleration;
   }},start);
   const settle={t:0};timeline.to(settle,{t:1,duration:.24,ease:'none',onUpdate:()=>{
    const decay=Math.exp(-6*settle.t),wave=Math.sin(settle.t*Math.PI*3)*decay;
    piece.position.y=TOP+Math.abs(wave)*(move.piece==='n'?.075:.026);piece.rotation.x=dz/length*wave*.025;piece.rotation.z=-dx/length*wave*.025;
   }},start+duration);
   if(move.flags.includes('k')||move.flags.includes('q')){
    const rank=move.from[1],kingSide=move.flags.includes('k'),rook=this.pieces.get((kingSide?'h':'a')+rank),target=pos((kingSide?'f':'d')+rank);
    if(rook)timeline.to(rook.position,{x:target.x,z:target.z,duration:.6,ease:'power2.inOut'},start+.1);
   }
  });
 }
}
