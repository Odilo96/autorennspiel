const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {Chess}=require('chess.js');
function game(){
 const elements=new Map();
 const element=id=>{if(!elements.has(id))elements.set(id,{innerHTML:'',textContent:'',hidden:false,value:'',style:{},getContext:()=>({setTransform(){}})});return elements.get(id)};
 const sandbox={Chess,document:{getElementById:element,querySelectorAll:()=>[],addEventListener(){}},devicePixelRatio:1,innerWidth:1280,innerHeight:900,addEventListener(){},navigator:{getGamepads:()=>[]},performance:{now:()=>10000},requestAnimationFrame(){},setInterval(){},setTimeout(){},WebSocket:class{},location:{protocol:'http:',host:'localhost:3000'},console};
 vm.createContext(sandbox);vm.runInContext(fs.readFileSync('public/game.js','utf8').replace("import { Chess } from '/vendor/chess.js';",''),sandbox);
 return{run:s=>vm.runInContext(s,sandbox),element};
}
test('zwei Solo-Rennen vergeben den naechsten Schachzug an die bessere Zeit',()=>{
 const g=game();g.run("startRace();race.time=51;race.z=LENGTH;finishRace(true)");assert.equal(g.run('phase'),'handoff');assert.equal(g.run('player'),1);
 g.run('startRace();race.time=53;race.z=LENGTH;finishRace(true)');assert.equal(g.run('winner'),0);assert.match(g.element('panel').innerHTML,/SCHACHBRETT ÖFFNEN/);
 g.element('openChess').onclick();g.run("clickSquare('e2');clickSquare('e4')");assert.equal(g.run('chess.turn()'),'b');assert.equal(g.run('phase'),'move-result');g.run('nextPair()');assert.equal(g.run('round'),2);assert.equal(g.run("chess.get('e4').type"),'p');
});
test('ungueltiger Zug verbraucht Zeit; 10-Sekunden-Limit entscheidet das gesamte Duell',()=>{
 const g=game();g.run("phase='chess';winner=1;chessLeft=10;clickSquare('e2');clickSquare('e5')");assert.equal(g.run('chess.history().length'),0);g.run('tick(10.1)');assert.equal(g.run('phase'),'end');assert.match(g.element('panel').innerHTML,/SPIELER 1 GEWINNT/);
});
test('Schachmatt beendet das Duell fuer den ausfuehrenden Spieler',()=>{
 const g=game();g.run("chess.move('f3');chess.move('e5');chess.move('g4');phase='chess';winner=1;clickSquare('d8');clickSquare('h4')");assert.equal(g.run('chess.isCheckmate()'),true);assert.equal(g.run('phase'),'end');assert.match(g.element('panel').innerHTML,/SPIELER 2 GEWINNT/);
});
test('Hardwaremodus: Tastatur gibt weder Gas noch Lenkung; Board lenkt nicht',()=>{
 const g=game();g.run("mode='hardware';keys.add('KeyW');keys.add('KeyD')");assert.equal(g.run('input().gas'),0);assert.equal(g.run('input().steer'),0);
 g.run("calibrated=true;Object.assign(board,{tl:24,tr:24,bl:16,br:16,baseline:.5,at:10000})");assert.ok(g.run('input().gas')>.6);assert.equal(g.run('input().steer'),0);g.run('board.at=0');assert.equal(g.run('input().gas'),0);
});
test('ein Finish schlaegt ein Zeitlimit; Gleichstand startet ein neues Rennpaar',()=>{
 const g=game();g.run("player=0;race.time=60;race.z=LENGTH*.95;finishRace(false);race.time=59;race.z=LENGTH;finishRace(true)");assert.equal(g.run('winner'),1);
 g.run("player=0;race.time=52;race.z=LENGTH;finishRace(true);race.time=52;finishRace(true)");assert.match(g.element('panel').innerHTML,/GLEICHSTAND/);
});
test('Speedpakete geben Nitro; Aktivierung verbraucht eine Ladung und haelt vier Sekunden',()=>{
 const g=game();g.run("startRace();race.countdown=0;objects=[{z:carWorldZ(),x:0,type:'nitro',taken:false}];tick(.016)");
 assert.equal(g.run('race.nitro'),1);assert.equal(g.run('objects[0].taken'),true);
 g.run('tick(.016)');assert.equal(g.run('race.nitro'),1);
 g.run('useItem()');assert.equal(g.run('race.nitro'),0);assert.equal(g.run('race.boost'),4);
 g.run('useItem()');assert.equal(g.run('race.boost'),4);
});
test('Strecke ist ohne Nitro in etwa 50 Sekunden erreichbar, hartes Zeitlimit ist 60 Sekunden',()=>{
 const g=game();g.run("startRace();race.countdown=0;objects=[];keys.add('KeyW');for(let i=0;i<3600&&phase==='race';i++){race.x=0;tick(1/60)}");assert.equal(g.run('phase'),'handoff');assert.equal(g.run('results[0].finished'),true);assert.ok(g.run('results[0].time')<60);assert.ok(g.run('results[0].time')>45);
 const t=game();t.run('startRace();race.countdown=0;objects=[];race.time=59.99;tick(.05)');assert.equal(t.run('phase'),'handoff');assert.equal(t.run('results[0].time'),60);assert.equal(t.run('results[0].finished'),false);
});
test('Neuer Hardware-Spieler muss seine Neutralstellung erneut kalibrieren',()=>{
 const g=game();g.run("mode='hardware';calibrated=true;handoff()");assert.equal(g.run('calibrated'),false);
});
test('Strassenrennen erreicht zwanzigfaches Tempo; Nitro beschleunigt zusaetzlich',()=>{
 const g=game();g.run("startRace();race.countdown=0;objects=[];keys.add('KeyW');for(let i=0;i<180;i++){race.x=0;tick(1/60)}");assert.ok(g.run('race.speed')>7000);assert.ok(g.run('race.z')>17000);
 g.run("race.nitro=1;useItem();for(let i=0;i<120;i++){race.x=0;tick(1/60)}");assert.ok(g.run('race.speed')>10200);
});
test('Kurvenzug nimmt mit dem Tempo zu; Fahrbahnrand kostet Leistung',()=>{
 const g=game();g.run("startRace();race.countdown=0;objects=[];keys.add('KeyW');race.speed=CRUISE_SPEED/3.6;race.x=0;tick(.016);globalThis.lowDrift=Math.abs(race.x);race.z=0;race.speed=CRUISE_SPEED;race.x=0;tick(.016)");assert.ok(g.run('Math.abs(race.x)>lowDrift*5'));
 g.run('race.speed=CRUISE_SPEED;race.x=1.4;tick(.05)');assert.ok(g.run('race.speed<CRUISE_SPEED'));
});

test('Kontinuierliche Hitbox trifft bei sehr grossem Schritt, aber nicht in der Nachbarspur',()=>{
 const g=game();
 assert.notEqual(g.run("sweepHit({type:'nitro',x:0,z:1000},{x:0,z:0},{x:0,z:2000})"),null);
 assert.equal(g.run("sweepHit({type:'nitro',x:.65,z:1000},{x:0,z:0},{x:0,z:2000})"),null);
 assert.notEqual(g.run("sweepHit({type:'barrier',x:0,z:1000},{x:-.8,z:800},{x:.8,z:1200})"),null);
});
test('Exakte Kanten: Nitro, breite Absperrung und runde Oellache haben eigene Trefferflaechen',()=>{
 const g=game();
 assert.equal(g.run("sweepHit({type:'nitro',x:0,z:1000},{x:.301,z:1000},{x:.301,z:1000})"),null);
 assert.notEqual(g.run("sweepHit({type:'nitro',x:0,z:1000},{x:.299,z:1000},{x:.299,z:1000})"),null);
 assert.notEqual(g.run("sweepHit({type:'barrier',x:0,z:1000},{x:.45,z:1000},{x:.45,z:1000})"),null);
 assert.equal(g.run("sweepHit({type:'oil',x:0,z:1000},{x:.38,z:1165},{x:.38,z:1165})"),null);
 assert.notEqual(g.run("sweepHit({type:'oil',x:0,z:1000},{x:.35,z:1100},{x:.35,z:1100})"),null);
});
test('Hitbox liegt am sichtbaren Auto, nicht an der Kamera; Nitro wird beim Vorbeifahren eingesammelt',()=>{
 const g=game();g.run("startRace();race.countdown=0;race.speed=CRUISE_SPEED;keys.add('KeyW');objects=[{type:'nitro',x:0,z:carWorldZ()+140,taken:false}];tick(.05)");assert.equal(g.run('race.nitro'),1);
 const missed=game();missed.run("startRace();race.countdown=0;race.speed=CRUISE_SPEED;keys.add('KeyW');objects=[{type:'cone',x:.65,z:carWorldZ()+140,taken:false}];tick(.05)");assert.equal(missed.run('race.hit'),0);
});
test('Nitrovorrrat ist auf drei begrenzt und aktive Nitrozeit auf acht Sekunden',()=>{
 const g=game();g.run("startRace();race.countdown=0;race.nitro=3;objects=[{type:'nitro',x:0,z:carWorldZ(),taken:false}];tick(.016)");assert.equal(g.run('race.nitro'),3);
 g.run('useItem();useItem();useItem()');assert.equal(g.run('race.nitro'),0);assert.equal(g.run('race.boost'),8);
});
test('Dichtere Hindernisreihen und mehr einzelne Nitro-Pakete lassen immer eine freie Spur',()=>{
 const g=game();
 for(let seed=1;seed<=30;seed++){
  g.run(`makeTrack(${seed})`);
  assert.ok(g.run("objects.filter(o=>o.type!=='nitro').length")>=40);
  assert.ok(g.run("objects.filter(o=>o.type==='nitro').length")>=14);
  assert.equal(g.run("objects.filter(o=>o.type!=='nitro').some(o=>objects.filter(p=>p.z===o.z&&p.type!=='nitro').length>2)"),false);
  assert.equal(g.run("objects.some((o,i)=>i>0&&o.z<objects[i-1].z)"),false);
 }
});
test('Tacho endet bei 384 km/h, waehrend das bisherige Welttempo unveraendert bleibt',()=>{
 const g=game();g.run("startRace();race.countdown=0;objects=[];keys.add('KeyW');race.boost=4;race.speed=BOOST_SPEED;tick(.016)");
 assert.match(g.element('speed').innerHTML,/^384<small>/);assert.equal(g.run('race.speed'),10600);
 g.run('race.boost=0;race.speed=CRUISE_SPEED;tick(.016)');assert.equal(g.run('race.speed'),7200);assert.match(g.element('speed').innerHTML,/^261<small>/);
});
