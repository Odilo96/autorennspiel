const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const dgram = require('node:dgram');
const {WebSocketServer} = require('ws');
const root = __dirname;
const server = http.createServer((req,res)=>{
 const pathname = new URL(req.url,'http://localhost').pathname;
 const vendor={
  '/vendor/chess.js':'chess.js/dist/esm/chess.js',
  '/vendor/three.js':'three/build/three.module.js',
  '/vendor/three.core.js':'three/build/three.core.js',
  '/vendor/gsap/index.js':'gsap/index.js',
  '/vendor/gsap/gsap-core.js':'gsap/gsap-core.js',
  '/vendor/gsap/CSSPlugin.js':'gsap/CSSPlugin.js'
 };
 const dependency=Object.hasOwn(vendor,pathname)?vendor[pathname]:null;
 const file=dependency?path.join(root,'node_modules',dependency):path.join(root,'public',pathname==='/'?'index.html':pathname);
 if(!dependency&&!file.startsWith(path.join(root,'public')+path.sep)){res.writeHead(403);return res.end();}
 fs.readFile(file,(err,data)=>{if(err){res.writeHead(404);return res.end('Not found');}res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript'})[path.extname(file)]||'application/octet-stream');res.end(data);});
});
const wss = new WebSocketServer({server});
const udp = dgram.createSocket('udp4');
udp.on('message', raw=>{try {const v=JSON.parse(raw); if(![v.tl,v.tr,v.bl,v.br].every(x=>Number.isFinite(x)&&x>=0&&x<250))return;const msg=JSON.stringify({type:'board',tl:v.tl,tr:v.tr,bl:v.bl,br:v.br,time:Date.now()});for(const c of wss.clients)if(c.readyState===1)c.send(msg);}catch{}});
udp.on('error',e=>console.error('Board-Eingang:',e.message));
udp.bind(41234,'127.0.0.1');
server.listen(3000,'127.0.0.1',()=>console.log('CROWN CIRCUIT: http://localhost:3000 | Balance Board UDP: 127.0.0.1:41234'));
