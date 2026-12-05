const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {Chess}=require('chess.js');
const threeURL=pathToFileURL(path.resolve('node_modules/three/build/three.module.js')).href;
const gsapURL=pathToFileURL(path.resolve('node_modules/gsap/index.js')).href;
const moduleReady=import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync('public/chess3d.js','utf8').replace('/vendor/three.js',threeURL).replace('/vendor/gsap/index.js',gsapURL)).toString('base64'));
async function scene(){
 const THREE=await import(threeURL),{ChessScene}=await moduleReady;
 const view=Object.create(ChessScene.prototype);
 view.materials={w:new THREE.MeshPhysicalMaterial(),b:new THREE.MeshPhysicalMaterial(),gold:new THREE.MeshStandardMaterial(),eye:new THREE.MeshStandardMaterial(),felt:new THREE.MeshStandardMaterial()};
 view.pieces=new Map();view.available=true;view.reduced=false;view.invalidate=()=>{};view.highlight=()=>{};view.setBoard=game=>view.finalFen=game.fen();
 return{view,THREE};
}
test('Alle sechs 3D-Figurtypen haben solide endliche Geometrie und passende Groessen',async()=>{
 const {view,THREE}=await scene();
 for(const color of ['w','b'])for(const type of 'pnbrqk'){
  const piece=view.createPiece(type,color),bounds=new THREE.Box3().setFromObject(piece),size=bounds.getSize(new THREE.Vector3());
  assert.ok(size.x>.4&&size.x<1);assert.ok(size.y>1&&size.y<2);assert.ok(size.z>.4&&size.z<1);
  piece.traverse(object=>{if(object.geometry){assert.equal(object.castShadow,true);assert.ok(Array.from(object.geometry.attributes.position.array).every(Number.isFinite))}});
 }
});
test('Springer hebt physikalisch an, setzt auf und beendet die Animationssperre',async()=>{
 const {view}=await scene();const game=new Chess(),piece=view.createPiece('n','w');piece.position.set(2.5,.38,3.5);view.pieces.set('g1',piece);const move=game.move('Nf3');
 const done=view.animateMove(move,game);view.timeline.pause();view.timeline.time(.30);assert.ok(piece.position.y>.6);assert.equal(view.busy,true);view.timeline.progress(1);await done;assert.equal(view.busy,false);assert.equal(view.finalFen,game.fen());
});
test('Rochade bewegt den Turm mit und en passant entfernt den richtigen Bauern',async()=>{
 const {view}=await scene();const game=new Chess('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
 const king=view.createPiece('k','w'),rook=view.createPiece('r','w');king.position.set(.5,.38,3.5);rook.position.set(3.5,.38,3.5);view.pieces.set('e1',king);view.pieces.set('h1',rook);
 const move=game.move('O-O'),done=view.animateMove(move,game);view.timeline.pause();view.timeline.progress(.8);assert.ok(rook.position.x<3.5);view.timeline.progress(1);await done;
 const ep=new Chess('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1');view.pieces.clear();const pawn=view.createPiece('p','w'),victim=view.createPiece('p','b');pawn.position.set(.5,.38,-.5);victim.position.set(-.5,.38,-.5);view.pieces.set('e5',pawn);view.pieces.set('d5',victim);
 const capture=ep.move('exd6'),captured=view.animateMove(capture,ep);view.timeline.pause();view.timeline.time(.25);assert.ok(Math.abs(victim.rotation.x)+Math.abs(victim.rotation.z)>.1);view.timeline.progress(1);await captured;
});
test('Reduzierte Bewegung aktualisiert die Stellung unmittelbar',async()=>{
 const {view}=await scene();view.reduced=true;const game=new Chess(),move=game.move('e4');await view.animateMove(move,game);assert.equal(view.finalFen,game.fen());assert.equal(view.busy,undefined);
});
test('Brett passt gross und vollstaendig in breite und schmale Ansichten',async()=>{
 const {view,THREE}=await scene();view.camera=new THREE.OrthographicCamera(-7,7,6,-6,.1,100);view.renderer={setSize(){}};
 for(const [width,height] of [[1200,690],[740,520],[355,420]]){
  view.host={clientWidth:width,clientHeight:height};view.resize();
  let extent=0;for(const x of [-4.7,4.7])for(const y of [-.2,2.1])for(const z of [-4.7,4.7]){const p=new THREE.Vector3(x,y,z).project(view.camera);assert.ok(Math.abs(p.x)<1&&Math.abs(p.y)<1);extent=Math.max(extent,Math.abs(p.x),Math.abs(p.y))}
  assert.ok(extent>.9);
 }
});
