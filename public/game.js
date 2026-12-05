import { Chess } from '/vendor/chess.js';
import { ChessScene } from './chess3d.js';
let chessScene=null,previewChess=null;
const $=id=>document.getElementById(id),canvas=$('scene'),ctx=canvas.getContext('2d');
let W=0,H=0,dpr=1;function resize(){dpr=Math.min(devicePixelRatio,2);W=innerWidth;H=innerHeight;canvas.width=W*dpr;canvas.height=H*dpr;ctx.setTransform(dpr,0,0,dpr,0,0)}addEventListener('resize',resize);resize();
const keys=new Set();let phase='menu',mode='demo',round=1,player=0,times=[],results=[],winner=0,chess=new Chess(),chessLeft=10,selected=null,legal=[],promotion='q',last=performance.now(),paused=false,gamepad=null;
let race={z:0,x:0,speed:0,time:0,boost:0,hit:0,countdown:3,finished:false},trackSeed=1,objects=[],notice='',noticeUntil=0,ws,board={tl:0,tr:0,bl:0,br:0,at:-Infinity,baseline:0},calibrated=false;
const SPEED_MULTIPLIER=20;
const LENGTH=18000*SPEED_MULTIPLIER,MAXTIME=60,SEG=90,DRAW=190;
const CRUISE_SPEED=360*SPEED_MULTIPLIER,BOOST_SPEED=CRUISE_SPEED*1.5;
const CAR_HALF_WIDTH=.18,CAR_HALF_LENGTH=100,CAR_GROUND_Y=.82;
// Footprints share the dimensions used by the renderer; light/glow never collides.
const FOOTPRINTS={
 nitro:{shape:'box',width:.12,depth:45},
 cone:{shape:'ellipse',width:.14,depth:48},
 oil:{shape:'ellipse',width:.21,depth:75},
 barrier:{shape:'box',width:.294,depth:58}
};
const themes=[
 {name:'NEON DISTRICT',sky:'#070d20',horizon:'#5c345a',ground:'#17242e',road:'#202936',accent:'#ff426e'},
 {name:'MIDNIGHT EXPRESS',sky:'#060c1c',horizon:'#244a66',ground:'#10252d',road:'#202c39',accent:'#68e3ff'},
 {name:'COASTLINE RUN',sky:'#15142b',horizon:'#b86266',ground:'#243b3d',road:'#2b313c',accent:'#ff9363'},
 {name:'INDUSTRIAL HEAT',sky:'#0b111c',horizon:'#7d503e',ground:'#2b2c2e',road:'#2a2e36',accent:'#ffc15e'}
];
let theme=themes[0];
function rand(seed){return()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function makeTrack(seed){
 trackSeed=seed;theme=themes[(round-1)%themes.length];
 const r=rand(seed),lanes=[-.65,0,.65];objects=[];
 const obstacleType=()=>{const roll=r();return roll<.35?'barrier':roll<.72?'cone':'oil'};
 let row=0;
 for(let z=1300*SPEED_MULTIPLIER;z<LENGTH-500*SPEED_MULTIPLIER;z+=390*SPEED_MULTIPLIER,row++){
  const blocked=[Math.floor(r()*3)];
  objects.push({z,x:lanes[blocked[0]],type:obstacleType(),taken:false});
  // Occasional pairs require choosing a gap, while always leaving a full lane free.
  if(r()<.28){
   const other=(blocked[0]+1+Math.floor(r()*2))%3;blocked.push(other);
   objects.push({z,x:lanes[other],type:obstacleType(),taken:false});
  }
  if(row%3===0||r()<.09){
   const open=lanes.filter((_,i)=>!blocked.includes(i));
   objects.push({z:z+140*SPEED_MULTIPLIER,x:open[Math.floor(r()*open.length)],type:'nitro',taken:false});
  }
 }
 objects.sort((a,b)=>a.z-b.z);
}

makeTrack(35);
function curve(z){return Math.sin(z/(2600*6)+trackSeed)*1.05+Math.sin(z/(1100*6)+trackSeed*.2)*.32}
function show(html,cls=''){const p=$('panel');p.className='panel '+cls;p.innerHTML=html;p.hidden=false;}
function msg(s,d=1.5){notice=s;noticeUntil=performance.now()+d*1000}
function menu(){phase='menu';$('raceHud').hidden=true;show(`<span class="tag">STREET RACING × SPEED CHESS</span><h1>FAST LANES.<br><em>SHARP MOVES.</em></h1><p>Erst Vollgas. Dann der beste Zug.<br>Zwei Spieler, Nitro-Speedpakete und zehn Sekunden,<br>um das Rennen auf dem Schachbrett zu entscheiden.</p><div class="actions"><button class="primary" id="start">DUELL STARTEN</button><button class="secondary" id="help">SO SPIELT IHR</button><button class="secondary" id="previewChess">3D-BRETT ANSEHEN</button></div><label class="mode">Steuerung <select id="mode"><option value="demo">Tastatur-Demo</option><option value="hardware">Pro Controller + Balance Board</option></select></label><div class="rule-strip"><div><b>01:00</b>pro Strecke</div><div><b>10 SEK.</b>pro Schachzug</div><div><b>2 SPIELER</b>ein Schachmatt</div></div>`);$('mode').value=mode;$('mode').onchange=e=>{mode=e.target.value;updateStatus()};$('start').onclick=()=>{round=1;player=0;times=[];results=[];chess=new Chess();handoff()};$('help').onclick=help;$('previewChess').onclick=()=>{previewChess=new Chess();phase='chess-preview';drawChess()};}
function help(){show(`<div class="card"><span class="eyebrow">DIE SPIELREGELN</span><h2>Fahren. Denken. Wiederholen.</h2><div class="help"><p><b>1 · Zeitfahren:</b> Beide fahren nacheinander allein. Jede Fahrt bekommt eine neue Strecke mit gleicher Länge. Ziel: unter 1 Minute. Wer das Ziel verfehlt, wird nach zurückgelegter Distanz gewertet.</p><p><b>2 · Rennsieg:</b> Die bessere Zeit gewinnt den nächsten Zug. Bei Gleichstand gibt es ein neues Rennpaar.</p><p><b>3 · Schach:</b> Weiß und Schwarz wechseln regelkonform. Der Rennsieger steuert die aktuell am Zug befindliche Farbe. Wähle Figur und Zielfeld innerhalb von 10 Sekunden. Zeitüberschreitung verliert das gesamte Duell. Wer mattsetzt, gewinnt. Remis beendet das Duell unentschieden.</p><p><b>Pro Controller:</b> Linker Stick lenkt, Nitro aktiviert sich beim Einsammeln automatisch. Das Board steuert ausschließlich den Antrieb durch Vorlehnen. Neutralstellung vor jeder Fahrt kalibrieren.</p><p><b>Demo:</b> W / ↑ Gas · A/D oder ←/→ Lenken · Esc Pause. Jedes Speedpaket gibt sofort 3 Sekunden lang 50 % mehr Tempo mit Auspuffflammen. Ein weiteres Paket startet die 3 Sekunden neu.</p></div><button class="primary" id="back">VERSTANDEN</button></div>`,'center');$('back').onclick=menu;}
function handoff(){if(mode==='hardware')calibrated=false;phase='handoff';$('raceHud').hidden=true;const ready=mode==='demo'||(calibrated&&performance.now()-board.at<1200&&!!getPad());show(`<div class="card"><span class="eyebrow">RENNPAAR ${String(round).padStart(2,'0')} · SOLO-ZEITFAHREN</span><h1>SPIELER <em>${player+1}</em></h1><p>Deine neue Strecke: <b>${themes[(round-1)%themes.length].name}</b>.<br>Vollgas durch die Nacht. Enge Kurven. Kein Platz für Fehler.</p>${player===1?`<p>Spieler 1: ${formatResult(results[0])}</p>`:''}${mode==='hardware'?`<p id="readyStatus">${ready?'Hardware bereit.':'Board-Daten und Pro Controller erforderlich.'}</p><div class="actions"><button class="secondary" id="calibrate">NEUTRALSTELLUNG KALIBRIEREN</button></div>`:''}<div class="actions"><button class="primary" id="go">RENNEN STARTEN</button><button class="secondary" id="back">ZUM MENÜ</button></div><p class="help">${mode==='demo'?'Tastatur-Demo · W / ↑ Gas · A/D Lenken':'Hardwaremodus · Board: Antrieb · Stick: Lenkung · Nitro automatisch'}</p></div>`,'center');$('go').onclick=()=>{if(mode==='hardware'&&(!calibrated||performance.now()-board.at>1200||!getPad())){if($('readyStatus'))$('readyStatus').textContent='Bitte Board verbinden, neutral kalibrieren und eine Controller-Taste drücken.';return}startRace()};$('back').onclick=menu;if($('calibrate'))$('calibrate').onclick=()=>{const total=board.tl+board.tr+board.bl+board.br;if(performance.now()-board.at>1200||total<5){$('readyStatus').textContent='Keine belastbaren Board-Daten vorhanden. Stelle dich auf das verbundene Board.';return}board.baseline=(board.tl+board.tr)/total;calibrated=true;$('readyStatus').textContent='Neutralstellung gespeichert. Zum Beschleunigen nach vorne lehnen.';};}
function startRace(){makeTrack(round*137+player*53);race={z:0,x:0,speed:0,time:0,boost:0,hit:0,countdown:3,finished:false};phase='race';paused=false;$('panel').hidden=true;$('raceHud').hidden=false;$('timer').textContent='00:00.00';$('speed').innerHTML='0<small> KM/H</small>';$('progressFill').style.width='0%';$('item').textContent='PAKET SAMMELN';$('effect').textContent='';$('trackLabel').textContent=`${theme.name} / RENNPAAR ${round}`;$('playerLabel').textContent=`SPIELER ${player+1}`;audioStart();}
function getPad(){return Array.from(navigator.getGamepads?.()||[]).find(x=>x&&x.connected)||null}
function input(){
 gamepad=getPad();let steer=0,gas=0;
 if(mode==='demo'){
  steer=(keys.has('ArrowRight')||keys.has('KeyD')?1:0)-(keys.has('ArrowLeft')||keys.has('KeyA')?1:0);
  gas=keys.has('ArrowUp')||keys.has('KeyW')?1:0;
 }
 if(gamepad){const axis=gamepad.axes[0]||0;if(Math.abs(axis)>.14)steer=axis}
 if(mode==='hardware'){
  const sum=board.tl+board.tr+board.bl+board.br;
  gas=calibrated&&performance.now()-board.at<1200&&sum>5?Math.max(0,Math.min(1,((board.tl+board.tr)/sum-board.baseline)/.16)):0;
 }
 return{steer,gas};
}
addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();keys.add(e.code);if(e.code==='Escape'&&phase==='race')togglePause()});addEventListener('keyup',e=>keys.delete(e.code));addEventListener('blur',()=>{keys.clear();if(phase==='race'&&!paused)togglePause()});document.addEventListener('visibilitychange',()=>{if(document.hidden&&phase==='race'&&!paused)togglePause()});
$('pause').onclick=togglePause;
function togglePause(){paused=!paused;if(paused){show(`<div class="card"><span class="eyebrow">BOXENSTOPP</span><h1>PAUSE.</h1><p>Die Rennzeit steht still.</p><button class="primary" id="resume">WEITERFAHREN</button></div>`,'center');$('resume').onclick=togglePause;}else $('panel').hidden=true;}
function format(t){let m=Math.floor(t/60),s=(t%60).toFixed(2).padStart(5,'0');return `${String(m).padStart(2,'0')}:${s}`}
function formatResult(r){return r.finished?format(r.time):`Zeitlimit · ${Math.floor(r.distance/LENGTH*100)} %`}
function finishRace(finished){results[player]={finished,time:race.time,distance:race.z};phase='result';$('raceHud').hidden=true;if(player===0){player=1;handoff();return}const [a,b]=results;let diff=a.finished!==b.finished?(a.finished?-1:1):a.finished?a.time-b.time:b.distance-a.distance;if(Math.abs(diff)<(a.finished?.01:1)){show(`<div class="card"><span class="eyebrow">FOTOFINISH</span><h1>GLEICHSTAND.</h1><p>Gleiche Leistung. Ihr fahrt beide ein neues Rennpaar, bevor der Schachzug vergeben wird.</p><button class="primary" id="again">NOCH EIN RENNEN</button></div>`,'center');$('again').onclick=nextPair;return}winner=diff<0?0:1;show(`<div class="card"><span class="eyebrow">RENNPAAR ${round} · ERGEBNIS</span><h1>DEIN ZUG,<br><em>SPIELER ${winner+1}.</em></h1><div class="results">${results.map((r,i)=>`<div class="result ${i===winner?'winner':''}">SPIELER ${i+1}<b>${formatResult(r)}</b></div>`).join('')}</div><p>Du spielst jetzt <b>${chess.turn()==='w'?'Weiß':'Schwarz'}</b>. Sobald du das Brett öffnest, laufen die 10 Sekunden.</p><button class="primary" id="openChess">SCHACHBRETT ÖFFNEN</button></div>`,'center');$('openChess').onclick=()=>{phase='chess';chessLeft=10;selected=null;legal=[];drawChess();last=performance.now()};}
function nextPair(){round++;player=0;results=[];handoff()}
const symbols={k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'};
function drawChess(){
 const keyboardActive=document.activeElement?.matches?.('[data-square]');
 const preview=phase==='chess-preview',game=preview?previewChess:chess;
 if(!chessScene)chessScene=new ChessScene(clickSquare);
 const spatial=chessScene.available;
 show(`<div class="chess-visual ${spatial?'has-3d':'fallback-2d'}">
 <div class="chess-scene" id="chessViewport"></div>
 <div class="board ${spatial?'accessible-board':''}" role="group" aria-label="Schachbrett: Felder per Tab oder Pfeiltasten auswählen">${game.board().flat().map((p,i)=>{
 const square='abcdefgh'[i%8]+(8-Math.floor(i/8));return `<button class="square ${(Math.floor(i/8)+i%8)%2?'dark':''} ${p?.color==='w'?'white-piece':''} ${selected===square&&!preview?'selected':''} ${!preview&&legal.includes(square)?'legal':''}" data-square="${square}" aria-label="${square}${p?' '+(p.color==='w'?'Weiß':'Schwarz')+' '+({k:'König',q:'Dame',r:'Turm',b:'Läufer',n:'Springer',p:'Bauer'})[p.type]:''}" ${preview?'disabled':''}>${p?symbols[p.type]:''}</button>`}).join('')}</div>
 <div class="chess-caption"><span>${spatial?'3D · ECHTES LICHT & SCHATTEN':'2D · WEBGL NICHT VERFÜGBAR'}</span><button class="small" id="rotateBoard" ${!spatial?'hidden':''}>BRETT DREHEN</button></div>
 </div><aside class="chess-info">
 <span class="eyebrow">${preview?'DAS SCHACHBRETT':`SPIELER ${winner+1} · ${chess.turn()==='w'?'WEISS':'SCHWARZ'}`}</span>
 <h2>${preview?'DEIN NÄCHSTER<br>GROSSER ZUG.':chess.isCheck()?'SCHACH!':'DEIN ZUG.'}</h2>
 ${preview?'<p class="chess-preview-note">Massives Holz. Polierter Stein. Figuren mit Gewicht.</p>':`<div class="chess-clock" id="chessClock">${chessLeft.toFixed(1)}</div><p>Figur und Zielfeld direkt im 3D-Brett anklicken. Ein gültiger Zug stoppt die Uhr.</p>`}
 ${preview?'<div class="chess-preview-actions"><button class="primary" id="demoMove">BEISPIELZUG ANSEHEN</button><button class="secondary" id="chessBack">ZUM MENÜ</button></div><p id="demoStatus" aria-live="polite">Vorschau ohne Zeitlimit. Dein Duell bleibt unverändert.</p>':`<label class="help">Bauernumwandlung <select id="promotion"><option value="q">Dame</option><option value="r">Turm</option><option value="b">Läufer</option><option value="n">Springer</option></select></label><p id="chessFeedback" aria-live="polite"></p>`}
 <button class="chess-keyboard small" id="keyboardBoard">${spatial?'FELDER PER TASTATUR':'2D-BRETT AKTIV'}</button>
 </aside>`,'chess');
 if(spatial){chessScene.attach($('chessViewport'));chessScene.setBoard(game);chessScene.highlight(preview?null:selected,preview?[]:legal)}
 $('rotateBoard').onclick=()=>chessScene.rotate();
 $('keyboardBoard').onclick=()=>{const board=document.querySelector('.chess-visual .board');board.classList.toggle('accessible-board');board.querySelector('button:not(:disabled)')?.focus()};
 if($('promotion')){$('promotion').value=promotion;$('promotion').onchange=e=>promotion=e.target.value}
 document.querySelectorAll('[data-square]').forEach((button,index,buttons)=>{
  button.onclick=()=>clickSquare(button.dataset.square);
  button.onfocus=()=>{if(spatial&&!preview)chessScene.hover(button.dataset.square)};
  button.onkeydown=e=>{const direction={ArrowLeft:-1,ArrowRight:1,ArrowUp:-8,ArrowDown:8}[e.code];if(direction){e.preventDefault();buttons[(index+direction+64)%64].focus()}};
 });
 if(keyboardActive&&selected)document.querySelector(`[data-square="${selected}"]`)?.focus();
 $('chessViewport').addEventListener('chess-renderer-lost',()=>{if(phase==='chess'||phase==='chess-preview')drawChess()},{once:true});
 if(preview){
  $('chessBack').onclick=menu;
  $('demoMove').onclick=async()=>{
   if(chessScene.busy)return;
   const sequence=['e4','e5','Nf3','Nc6','Bc4','Nf6','d3','Bc5'];
   if(previewChess.history().length>=sequence.length){previewChess.reset();chessScene.setBoard(previewChess)}
   const move=previewChess.move(sequence[previewChess.history().length]);
   $('demoMove').disabled=true;$('chessBack').disabled=true;$('demoStatus').textContent=`${move.san} · Figur in Bewegung …`;
   try{if(spatial)await chessScene.animateMove(move,previewChess)}finally{if(phase==='chess-preview')drawChess()}
  };
 }
}
function finishChessMove(move){
 if(chess.isCheckmate()){end(`SPIELER ${winner+1} GEWINNT.`,`Schachmatt. Dein Rennsieg wurde zum entscheidenden Zug.`);return}
 if(chess.isDraw()||chess.isStalemate()){end('UNENTSCHIEDEN.','Das Schachspiel endet remis.');return}
 phase='move-result';show(`<div class="card"><span class="eyebrow">ZUG GÜLTIG · ${move.san}</span><h1>BACK TO<br><em>THE TRACK.</em></h1><p>Das Brett bleibt stehen. Zwei neue Strecken entscheiden, wer den nächsten Zug mit ${chess.turn()==='w'?'Weiß':'Schwarz'} spielt.</p><button class="primary" id="next">NÄCHSTES RENNPAAR</button></div>`,'center');$('next').onclick=nextPair;
}
function clickSquare(square){
 if(phase!=='chess'||chessLeft<=0)return;
 if(selected&&legal.includes(square)){
  let move;try{move=chess.move({from:selected,to:square,promotion})}catch{}
  if(move){
   selected=null;legal=[];
   if(chessScene?.available){
    phase='chess-animating';$('chessFeedback').textContent=`${move.san} · Zug gesetzt. Die Uhr ist angehalten.`;
    chessScene.animateMove(move,chess).catch(error=>console.warn('Animation übersprungen',error)).then(()=>{if(phase==='chess-animating')finishChessMove(move)});
   }else finishChessMove(move);
   return;
  }
 }
 const piece=chess.get(square);
 if(piece&&piece.color===chess.turn()){selected=square;legal=chess.moves({square,verbose:true}).map(m=>m.to)}else{selected=null;legal=[]}
 drawChess();
}

function end(title,description){phase='end';$('raceHud').hidden=true;show(`<div class="card"><span class="eyebrow">DUELL BEENDET · ${round} RENNPAARE</span><h1>${title}</h1><p>${description}</p><button class="primary" id="restart">NEUES DUELL</button></div>`,'center');$('restart').onclick=menu;}
// Slab broad phase plus continuous rectangle/ellipse contact, including lateral motion.
// This tests the whole path between frames, so even 20x speed cannot skip a package.
function sweepHit(object,from,to){
 const fp=FOOTPRINTS[object.type];if(!fp)return null;
 const dx=to.x-from.x,dz=to.z-from.z;
 let enter=0,exit=1;
 for(const [offset,velocity,radius] of [[from.x-object.x,dx,CAR_HALF_WIDTH+fp.width],[from.z-object.z,dz,CAR_HALF_LENGTH+fp.depth]]){
  if(Math.abs(velocity)<1e-12){if(Math.abs(offset)>radius)return null;continue;}
  const a=(-radius-offset)/velocity,b=(radius-offset)/velocity;
  enter=Math.max(enter,Math.min(a,b));exit=Math.min(exit,Math.max(a,b));
  if(enter>exit)return null;
 }
 if(fp.shape==='box')return enter;
 // Distance from the ellipse centre to the moving car rectangle is piecewise quadratic.
 const breaks=[enter,exit];
 for(const [offset,velocity,extent] of [[from.x-object.x,dx,CAR_HALF_WIDTH],[from.z-object.z,dz,CAR_HALF_LENGTH]]){
  if(Math.abs(velocity)>1e-12)for(const edge of [-extent,extent]){
   const t=(edge-offset)/velocity;if(t>enter&&t<exit)breaks.push(t);
  }
 }
 breaks.sort((a,b)=>a-b);
 const distance=t=>{
  const x=Math.max(0,Math.abs(from.x+dx*t-object.x)-CAR_HALF_WIDTH)/fp.width;
  const z=Math.max(0,Math.abs(from.z+dz*t-object.z)-CAR_HALF_LENGTH)/fp.depth;
  return x*x+z*z;
 };
 if(distance(enter)<=1+1e-10)return enter;
 for(let i=0;i<breaks.length-1;i++){
  const lo=breaks[i],hi=breaks[i+1],mid=(lo+hi)/2;
  let aa=0,bb=0;
  for(const [offset,velocity,extent,radius] of [[from.x-object.x,dx,CAR_HALF_WIDTH,fp.width],[from.z-object.z,dz,CAR_HALF_LENGTH,fp.depth]]){
   const side=Math.sign(offset+velocity*mid);
   if(Math.abs(offset+velocity*mid)<=extent)continue;
   const a=velocity/radius,b=(offset-side*extent)/radius;
   aa+=a*a;bb+=a*b;
  }
  const t=aa>0?Math.max(lo,Math.min(hi,-bb/aa)):lo;
  if(distance(t)<=1+1e-10)return t;
 }
 return distance(exit)<=1+1e-10?exit:null;
}
function focalLength(){return 355-(phase==='race'?Math.min(1.5,race.speed/CRUISE_SPEED):.5)*60}
function carWorldZ(){return race.z+focalLength()/(CAR_GROUND_Y-.39)}
function tick(dt){
 if(phase==='chess'){
  chessLeft=Math.max(0,chessLeft-dt);if($('chessClock'))$('chessClock').textContent=chessLeft.toFixed(1);
  if(chessLeft<=0)end(`SPIELER ${2-winner} GEWINNT.`,`Spieler ${winner+1} hat innerhalb von 10 Sekunden keinen gültigen Zug gesetzt.`);
 }
 if(phase!=='race'||paused)return;
 const control=input();
 if(race.countdown>0){race.countdown-=dt;$('raceMessage').textContent=race.countdown>0?Math.ceil(race.countdown):'GO!';return}
 dt=Math.min(dt,MAXTIME-race.time);
 // Split precisely at the end of a boost, including on slow frames.
 if(race.boost>0&&race.boost<dt-1e-8){const boostedTime=race.boost;tick(boostedTime);if(phase==='race')tick(dt-boostedTime);return}
 const wasBoosted=race.boost>0;let refreshedBoost=false;
 const from={x:race.x,z:carWorldZ()};
 race.time+=dt;
 race.hit=Math.max(0,race.hit-dt);
 const ratio=race.speed/CRUISE_SPEED;
 race.steer=(race.steer||0)+(control.steer-(race.steer||0))*Math.min(1,dt*9);
 const offroad=Math.abs(race.x)+CAR_HALF_WIDTH>1;
 const target=control.gas*(race.boost>0?BOOST_SPEED:CRUISE_SPEED)*(race.hit>0?.4:1)*(offroad?.58:1);
 race.speed+=(target-race.speed)*Math.min(1,dt*(control.gas?2.4:1.15));
 race.x+=race.steer*dt*(1.35+ratio*.7)*Math.min(1,ratio*2);
 race.x-=curve(race.z)*dt*ratio*ratio*.42;
 race.x=Math.max(-1.48,Math.min(1.48,race.x));
 race.z+=race.speed*dt;
 const to={x:race.x,z:carWorldZ()};
 const contacts=objects.filter(o=>!o.taken).map(o=>({o,t:sweepHit(o,from,to)})).filter(c=>c.t!==null).sort((a,b)=>a.t-b.t);
 for(const {o} of contacts){
  o.taken=true;
  if(o.type==='nitro'){
   if(race.boost<=0)race.speed*=1.5;
   race.boost=3;refreshedBoost=true;msg('NITRO · +50 % TEMPO!',1);
  }else{
   race.hit=1.1;race.speed*=.55;msg('TREFFER!',.65);
  }
 }
 if(wasBoosted&&!refreshedBoost){
  race.boost=Math.max(0,race.boost-dt);
  if(race.boost<1e-8){race.boost=0;race.speed/=1.5}
 }
 $('timer').textContent=format(race.time);
 $('speed').innerHTML=`${Math.min(384,Math.max(0,Math.round(race.speed/BOOST_SPEED*384)))}<small> KM/H</small>`;
 $('progressFill').style.width=`${Math.min(100,to.z/LENGTH*100)}%`;
 $('item').textContent=race.boost>0?'SCHUB +50 %':'PAKET SAMMELN';
 $('effect').textContent=race.boost>0?`FLAMMENBOOST ${race.boost.toFixed(1)} s`:'Automatisch · 3 Sekunden Schub';
 $('raceMessage').textContent=performance.now()<noticeUntil?notice:offroad?'ZURÜCK AUF DIE STRASSE':race.time>MAXTIME-10?`${Math.ceil(MAXTIME-race.time)} SEK.`:'';
 $('gear').textContent=race.speed<10?'N':String(Math.min(6,1+Math.floor(race.speed/(75*SPEED_MULTIPLIER))));
 $('rpmFill').style.width=`${Math.min(100,(race.speed%(75*SPEED_MULTIPLIER))/(75*SPEED_MULTIPLIER)*65+30)}%`;
 $('handling').textContent=race.boost>0?'NITRO AKTIV':offroad?'GRIP VERLOREN':Math.abs(curve(race.z))>.85&&ratio>.6?'KURVE · GEGENLENKEN':'20× HYPERSPEED';
 if(to.z>=LENGTH)finishRace(true);else if(race.time>=MAXTIME)finishRace(false);
}
// Chase-camera street renderer. One minute per race, twenty times the previous world speed.
function polygon(points,color){ctx.fillStyle=color;ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill()}
function project(z,x=0){
 const relative=Math.max(1,z-race.z),focal=focalLength();
 const bend=(curve(z)-curve(carWorldZ()))*.42;
 return{x:W/2+(x-race.x*.66+bend)*W*focal/relative,y:H*.39+H*focal/relative,w:W*(focal*1.22)/relative};
}
function shade(hex,n){return '#'+hex.slice(1).match(/../g).map(v=>Math.max(0,Math.min(255,parseInt(v,16)+n)).toString(16).padStart(2,'0')).join('')}
function skyline(now,horizon){
 const gradient=ctx.createLinearGradient(0,0,0,horizon+100);gradient.addColorStop(0,theme.sky);gradient.addColorStop(1,theme.horizon);ctx.fillStyle=gradient;ctx.fillRect(0,0,W,H);
 ctx.fillStyle='#dedddd';ctx.beginPath();ctx.arc(W*.76,H*.19,H*.027,0,7);ctx.fill();
 const r=rand(trackSeed+90);
 for(let layer=0;layer<2;layer++)for(let i=-1;i<30;i++){
  const width=W/21,hh=H*(.07+r()*.2)*(layer?.8:1),xx=i*width+Math.sin(now*.000035)*18;
  const yy=horizon-hh+layer*16;ctx.fillStyle=layer?'#142231':'#1c263b';ctx.fillRect(xx,yy,width*.89,hh+35);
  if(i%5===0){ctx.strokeStyle='#46536e';ctx.beginPath();ctx.moveTo(xx+width*.4,yy);ctx.lineTo(xx+width*.4,yy-25);ctx.stroke();}
  ctx.fillStyle=layer?'#f0a36a48':'#8cb9db40';
  for(let col=0;col<4;col++)for(let row=0;row<Math.min(15,hh/9);row++)if(r()>.3)ctx.fillRect(xx+col*width*.2+5,yy+8+row*10,3,3);
 }
 const haze=ctx.createLinearGradient(0,horizon-60,0,horizon+25);haze.addColorStop(0,'#00000000');haze.addColorStop(1,theme.horizon+'88');ctx.fillStyle=haze;ctx.fillRect(0,horizon-60,W,100);
}
function roadside(base,now){
 for(let i=72;i>=1;i--){
  const worldZ=(Math.floor(base/4)*4+i*4)*SEG,p=project(worldZ);
  if(p.y>H*1.5||p.w>W*1.5)continue;
  for(const side of [-1,1]){
   const x=p.x+side*p.w*1.3,hh=p.w*.82;
   if(i%3===0){
    const width=p.w*(.5+(i%4)*.12),height=p.w*(1.3+(i%5)*.24),left=side<0?x-width:x;
    polygon([[left,p.y],[left+width,p.y],[left+width,p.y-height],[left,p.y-height]],i%2?'#101c2a':'#192637');
    polygon([[side<0?left+width:left,p.y],[side<0?left+width:left,p.y-height],[x+side*width*.2,p.y-height*.9],[x+side*width*.2,p.y]],'#0c1421');
    for(let row=1;row<=6;row++)for(let col=1;col<=3;col++){
     ctx.fillStyle=(row+col+i)%3===0?'#b8e4ed90':'#eaa8bd25';ctx.fillRect(left+width*col/4,p.y-height*row/7,width*.065,height*.035);
    }
    if(i%2===0){ctx.fillStyle=theme.accent;ctx.fillRect(left,p.y-height*.85,width,height*.025);}
   }
   ctx.strokeStyle='#71828b';ctx.lineWidth=Math.max(1,p.w*.009);ctx.beginPath();ctx.moveTo(x,p.y);ctx.lineTo(x,p.y-hh);ctx.lineTo(x-side*hh*.35,p.y-hh);ctx.stroke();
   ctx.fillStyle=i%2?'#81dfff':'#ffe3bd';ctx.shadowColor=ctx.fillStyle;ctx.shadowBlur=Math.min(22,p.w*.18);ctx.fillRect(x-side*hh*.35,p.y-hh,Math.max(2,p.w*.08),Math.max(1,p.w*.017));ctx.shadowBlur=0;
   // Bright road studs and a low concrete retaining wall amplify optical flow.
   const q=project(worldZ+SEG*3),wallx=p.x+side*p.w*1.12,qx=q.x+side*q.w*1.12;
   polygon([[wallx,p.y],[qx,q.y],[qx,q.y-q.w*.055],[wallx,p.y-p.w*.055]],'#44505d');
   ctx.fillStyle=theme.accent;ctx.fillRect(wallx-p.w*.014,p.y-p.w*.06,p.w*.028,p.w*.035);
  }
 }
}
function drawObjects(now){
 for(let index=objects.length-1;index>=0;index--){
  const o=objects[index];if(o.taken||o.z<race.z+55||o.z>race.z+9500)continue;
  const p=project(o.z),x=p.x+o.x*p.w,y=p.y,size=p.w*.14;
  if(y>H+170)continue;
  if(o.type==='nitro'){
   const fp=FOOTPRINTS.nitro,w=p.w*fp.width,h=w*1.6;
   ctx.save();ctx.translate(x,y);
   ctx.fillStyle='#50dfffff';ctx.shadowColor='#36ddff';ctx.shadowBlur=22;
   ctx.beginPath();ctx.ellipse(0,0,w*1.15,w*.18,0,0,7);ctx.fill();ctx.shadowBlur=0;
   // A nitrous canister speed pack, with solid silhouette and no floating-box hit area.
   polygon([[-w,-h*.15],[-w,-h*.85],[-w*.65,-h],[w*.65,-h],[w,-h*.85],[w,-h*.15],[w*.65,0],[-w*.65,0]],'#35b7e5');
   polygon([[0,-h],[w*.65,-h],[w,-h*.85],[w,-h*.15],[w*.65,0],[0,0]],'#126095');
   ctx.fillStyle='#d5eff6';ctx.fillRect(-w*.5,-h*1.1,w,h*.15);
   polygon([[w*.15,-h*.87],[-w*.55,-h*.45],[-w*.02,-h*.45],[-w*.2,-h*.14],[w*.57,-h*.62],[w*.05,-h*.62]],'#d5ff71');
   ctx.fillStyle='#efffff';ctx.font=`800 ${Math.max(8,w*.35)}px sans-serif`;ctx.textAlign='center';ctx.fillText('N₂O',0,-h*.06);
   ctx.restore();
  }else if(o.type==='cone'){
   polygon([[x-size,y],[x,y-size*2.7],[x+size,y]],'#ff7542');polygon([[x-size*.65,y-size*.8],[x+size*.65,y-size*.8],[x+size*.4,y-size*1.6],[x-size*.4,y-size*1.6]],'#f7e6c6');
  }else if(o.type==='barrier'){
   const w=size*2.1,h=size*1.65;polygon([[x-w,y],[x+w,y],[x+w*.85,y-h],[x-w*.85,y-h]],'#e3d5a5');
   for(let j=-2;j<3;j++)polygon([[x+j*size*.8-size*.3,y],[x+j*size*.8+size*.2,y],[x+j*size*.8+size*.55,y-h],[x+j*size*.8+size*.05,y-h]],'#e95c40');
   ctx.fillStyle='#ffc879';ctx.shadowColor='#ff9055';ctx.shadowBlur=15;ctx.fillRect(x-w*.7,y-h-size*.2,size*.25,size*.2);ctx.fillRect(x+w*.6,y-h-size*.2,size*.25,size*.2);ctx.shadowBlur=0;
  }else{
   ctx.fillStyle='#090d19e6';ctx.beginPath();ctx.ellipse(x,y,size*1.5,size*.4,-.15,0,7);ctx.fill();ctx.strokeStyle='#8074ae';ctx.stroke();
  }
 }
}
function drawCar(now,live){
 const steer=live?race.steer||0:-.15,ratio=live?race.speed/CRUISE_SPEED:.4;
 const anchor=project(carWorldZ()),scale=anchor.w*CAR_HALF_WIDTH/113;
 const x=live?anchor.x+race.x*anchor.w:W*.76,y=H*CAR_GROUND_Y-34*scale;
 ctx.save();ctx.translate(x,y+Math.sin(now*.035)*Math.min(1.8,ratio));ctx.scale(scale,scale);ctx.rotate(-steer*.035);
 const glow=ctx.createRadialGradient(0,22,10,0,22,155);glow.addColorStop(0,'#4de5ed55');glow.addColorStop(1,'#4de5ed00');ctx.fillStyle=glow;ctx.fillRect(-180,-40,360,120);
 ctx.fillStyle='#020812aa';ctx.beginPath();ctx.ellipse(0,35,142,24,0,0,7);ctx.fill();
 if(live&&race.boost>0){for(const ex of [-72,72]){
  const length=112+Math.sin(now*.077+ex)*25+Math.cos(now*.12)*12;
  ctx.shadowColor='#ff7a28';ctx.shadowBlur=26;
  polygon([[ex-13,30],[ex-20,61],[ex-9,51],[ex+Math.sin(now*.09)*12,length],[ex+13,72],[ex+19,58],[ex+12,30]],'#ff6c24');
  polygon([[ex-10,30],[ex-12,54],[ex,length*.82],[ex+13,52],[ex+10,30]],'#ffd772');
  polygon([[ex-8,30],[ex,79],[ex+8,30]],'#52dfff');
  polygon([[ex-4,30],[ex,58],[ex+4,30]],'#f0ffff');ctx.shadowBlur=0;
 }}
 for(const tx of [-117,88]){ctx.fillStyle='#080d14';ctx.fillRect(tx,-25,29,69);ctx.fillStyle='#293540';ctx.fillRect(tx+3,28,23,8);}
 // Low wide coupe, rear haunches, roof glass and integrated rear diffuser.
 polygon([[-113,-14],[-100,-61],[-73,-79],[73,-79],[100,-61],[113,-14],[104,34],[-104,34]],'#dce5df');
 polygon([[-100,-60],[-66,-99],[66,-99],[100,-60],[87,-34],[-87,-34]],'#b2c7c7');
 polygon([[-67,-94],[-49,-126],[49,-126],[67,-94],[76,-57],[-76,-57]],'#d9e3dd');
 polygon([[-49,-120],[49,-120],[61,-92],[-61,-92]],'#152b3a');
 polygon([[-61,-90],[61,-90],[74,-58],[-74,-58]],'#213e4d');
 polygon([[-53,-85],[53,-85],[61,-65],[-61,-65]],'#37616e');
 polygon([[-109,-12],[109,-12],[104,25],[-104,25]],'#849c9d');
 polygon([[-100,10],[100,10],[91,35],[-91,35]],'#172631');
 polygon([[-40,14],[40,14],[29,34],[-29,34]],'#080f18');
 for(let i=-4;i<=4;i++){ctx.strokeStyle='#52646a';ctx.beginPath();ctx.moveTo(i*7,16);ctx.lineTo(i*8,31);ctx.stroke();}
 ctx.fillStyle='#182a32';ctx.fillRect(-80,-47,8,22);ctx.fillRect(72,-47,8,22);ctx.fillRect(-130,-52,260,11);ctx.fillStyle='#3d5761';ctx.fillRect(-130,-54,260,4);
 ctx.shadowColor='#ff2e52';ctx.shadowBlur=17;ctx.fillStyle='#ff3b53';ctx.fillRect(-101,-10,76,6);ctx.fillRect(25,-10,76,6);ctx.fillRect(-20,-8,40,3);ctx.shadowBlur=0;
 ctx.fillStyle='#d3e2d9';ctx.fillRect(-22,5,44,12);ctx.fillStyle='#162b37';ctx.font='700 7px sans-serif';ctx.textAlign='center';ctx.fillText('CROWN',0,14);
 ctx.strokeStyle='#52666e';ctx.lineWidth=2;for(const ex of [-72,72]){ctx.fillStyle='#090e17';ctx.fillRect(ex-12,24,24,10);ctx.strokeRect(ex-12,24,24,10);}
 if(live&&Math.abs(race.x)+CAR_HALF_WIDTH>1){ctx.strokeStyle='#ffbd65';ctx.lineWidth=2;for(let i=0;i<8;i++){const side=race.x>0?1:-1;const xx=side*110+(Math.sin(i*12+now*.04)*16);ctx.beginPath();ctx.moveTo(xx,25);ctx.lineTo(xx+side*(20+i*4),50+(now*.2+i*11)%80);ctx.stroke();}}

 ctx.restore();
}
function speedEffects(now,live){
 if(!live||race.speed<90*SPEED_MULTIPLIER||paused)return;
 const amount=Math.max(0,(race.speed-90*SPEED_MULTIPLIER)/(BOOST_SPEED-90*SPEED_MULTIPLIER)),centerX=W*.5,centerY=H*.39;
 ctx.save();ctx.lineWidth=1+amount;for(let i=0;i<36;i++){
  const angle=i*2.39996,travel=((now*.00035* (race.speed/CRUISE_SPEED)+i*.173)%1),radius=.38+travel*.52;
  const dx=Math.cos(angle)*W*.92,dy=Math.sin(angle)*H*.9;
  if(Math.abs(Math.cos(angle))<.55&&Math.sin(angle)>.2)continue;
  ctx.strokeStyle=`rgba(${race.boost>0?'105,232,255':'200,222,239'},${amount*travel*.42})`;
  ctx.beginPath();ctx.moveTo(centerX+dx*radius,centerY+dy*radius);ctx.lineTo(centerX+dx*(radius+.025+amount*.11),centerY+dy*(radius+.025+amount*.11));ctx.stroke();
 }
 const vignette=ctx.createRadialGradient(W/2,H*.5,W*.2,W/2,H*.5,W*.73);vignette.addColorStop(0,'#00121d00');vignette.addColorStop(1,race.boost>0?'#00507b66':'#050a1999');ctx.fillStyle=vignette;ctx.fillRect(0,0,W,H);
 if(race.hit>0){ctx.fillStyle=`rgba(255,55,50,${Math.min(.2,race.hit*.09)})`;ctx.fillRect(0,0,W,H);}
 ctx.restore();
}
function render(now){
 const live=phase==='race'||phase==='result',savedZ=race.z,savedX=race.x;
 if(!live){race.z=now*.055;race.x=-.1;}
 const ratio=live?race.speed/CRUISE_SPEED:.5;
 ctx.save();
 if(live&&!paused){const bump=race.hit>0?4:Math.max(0,ratio-.5)*.75;ctx.translate(Math.sin(now*.037)*bump,Math.cos(now*.053)*bump);}
 const horizon=H*.39;skyline(now,horizon);ctx.fillStyle=theme.ground;ctx.fillRect(0,horizon,W,H-horizon);
 const base=Math.floor(race.z/SEG);
 for(let i=DRAW;i>=1;i--){
  const a=project((base+i)*SEG),b=project((base+i+1)*SEG),alt=(base+i)%6<3;
  if(b.y>H*1.5)continue;
  polygon([[a.x-a.w*1.8,a.y],[a.x+a.w*1.8,a.y],[b.x+b.w*1.8,b.y],[b.x-b.w*1.8,b.y]],alt?theme.ground:shade(theme.ground,-4));
  polygon([[a.x-a.w*1.025,a.y],[a.x+a.w*1.025,a.y],[b.x+b.w*1.025,b.y],[b.x-b.w*1.025,b.y]],'#748c95');
  polygon([[a.x-a.w,a.y],[a.x+a.w,a.y],[b.x+b.w,b.y],[b.x-b.w,b.y]],alt?theme.road:shade(theme.road,3));
  // Long shoulder lines and short lane dashes create a much faster near-field rhythm.
  for(const side of [-.94,.94])polygon([[a.x+a.w*(side-.006),a.y],[a.x+a.w*(side+.006),a.y],[b.x+b.w*(side+.006),b.y],[b.x+b.w*(side-.006),b.y]],'#e2d4ac');
  if((base+i)%5<2)for(const lane of [-.333,.333])polygon([[a.x+a.w*(lane-.008),a.y],[a.x+a.w*(lane+.008),a.y],[b.x+b.w*(lane+.008),b.y],[b.x+b.w*(lane-.008),b.y]],'#b9cad0');
  if((base+i)%12<2){const shine=theme.accent+'15';polygon([[a.x-a.w*.9,a.y],[a.x-a.w*.78,a.y],[b.x-b.w*.78,b.y],[b.x-b.w*.9,b.y]],shine);polygon([[a.x+a.w*.78,a.y],[a.x+a.w*.9,a.y],[b.x+b.w*.9,b.y],[b.x+b.w*.78,b.y]],shine);}
 }
 roadside(base,now);drawObjects(now);
 if(live&&LENGTH-race.z<17000){const p=project(LENGTH),s=p.w;ctx.fillStyle='#152331';ctx.fillRect(p.x-s*1.05,p.y-s*.55,s*.04,s*.55);ctx.fillRect(p.x+s,p.y-s*.55,s*.04,s*.55);for(let r=0;r<3;r++)for(let c=0;c<16;c++){ctx.fillStyle=(r+c)%2?'#132231':'#d5e8e2';ctx.fillRect(p.x-s+c*s/8,p.y-s*.55+r*s/20,s/8+1,s/20+1);}}
 ctx.restore();drawCar(now,live);speedEffects(now,live);
 if(!live){const overlay=ctx.createLinearGradient(0,0,W,0);overlay.addColorStop(0,'#080e1bf5');overlay.addColorStop(.45,'#0b1424bb');overlay.addColorStop(1,'#0b142400');ctx.fillStyle=overlay;ctx.fillRect(0,0,W,H);}
 race.z=savedZ;race.x=savedX;
}
let audio=null,music=false,nextBeat=0,beat=0,musicTimer;
function tone(freq,t,d,vol,type='sine'){const o=audio.createOscillator(),g=audio.createGain();o.type=type;o.frequency.value=freq;g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(g).connect(audio.destination);o.start(t);o.stop(t+d)}
function noise(t,d,vol,high){const buffer=audio.createBuffer(1,audio.sampleRate*d,audio.sampleRate),data=buffer.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;const src=audio.createBufferSource(),filter=audio.createBiquadFilter(),gain=audio.createGain();src.buffer=buffer;filter.type='highpass';filter.frequency.value=high;gain.gain.setValueAtTime(vol,t);gain.gain.exponentialRampToValueAtTime(.001,t+d);src.connect(filter).connect(gain).connect(audio.destination);src.start(t)}
function audioStart(){if(!music)return;if(!audio)audio=new AudioContext();audio.resume();if(musicTimer)return;nextBeat=audio.currentTime+.05;musicTimer=setInterval(()=>{if(!music)return;while(nextBeat<audio.currentTime+.15){const t=nextBeat+(beat%2?.014:0);if(beat%8===0||beat%8===3||beat%8===6){tone(65,t,.2,.17);tone(42,t+.03,.18,.12)}if(beat%8===2||beat%8===6){noise(t,.14,.12,900);tone(180,t,.08,.04,'triangle')}noise(t,.04,.035,7000);if(beat%2===0)tone([65.41,65.41,77.78,58.27][Math.floor(beat/8)%4],t,.29,.07,'triangle');if(beat%8===0)for(const f of [261.63,311.13,392])tone(f*(Math.floor(beat/8)%2?.89:1),t,.7,.018,'triangle');nextBeat+=60/92/2;beat++;}},35)}
$('sound').onclick=()=>{music=!music;$('sound').textContent=music?'BEAT AN':'BEAT AUS';if(music)audioStart();else{clearInterval(musicTimer);musicTimer=null;audio?.suspend()}};
function connectBoard(){ws=new WebSocket(`${location.protocol==='https:'?'wss':'ws'}://${location.host}`);ws.onmessage=e=>{try{const v=JSON.parse(e.data);if(v.type==='board'&&[v.tl,v.tr,v.bl,v.br].every(Number.isFinite)){Object.assign(board,v,{at:performance.now()})}}catch{}};ws.onclose=()=>setTimeout(connectBoard,2000);ws.onerror=()=>ws.close();}
function updateStatus(){$('hardware').textContent=mode==='demo'?'TASTATUR-DEMO':'HARDWAREMODUS';$('boardState').textContent=performance.now()-board.at<1200?`BOARD ${calibrated?'KALIBRIERT':'VERBUNDEN'}`:'BOARD OFFLINE';$('controllerState').textContent=getPad()?'CONTROLLER VERBUNDEN':'CONTROLLER OFFLINE'}setInterval(updateStatus,500);connectBoard();menu();
function frame(now){const elapsed=Math.max(0,(now-last)/1000);last=now;if(phase==='chess')tick(elapsed);else tick(Math.min(elapsed,.05));if(!['chess','chess-preview','chess-animating'].includes(phase))render(now);requestAnimationFrame(frame)}requestAnimationFrame(frame);
