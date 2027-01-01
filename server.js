const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const {Server}=require('socket.io');
const channels=['Genel Ses','Oyun Odası','Müzik Odası','Sohbet Odası','Özel Oda'];
const users=new Map(),sessions=new Map(),friends=new Map(),members=new Map();
const files={'/':'index.html','/index.html':'index.html','/style.css':'style.css','/client.js':'client.js'};
function json(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));}
function body(req){return new Promise((resolve,reject)=>{let s='';req.on('data',c=>{s+=c;if(s.length>10000){reject(new Error('Çok büyük'));req.destroy();}});req.on('end',()=>{try{resolve(JSON.parse(s))}catch{reject(new Error('Geçersiz JSON'))}});});}
function auth(req){const token=(req.headers.authorization||'').replace(/^Bearer /,'');return sessions.get(token);}
const server=http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost');
 if(req.method==='POST'&&['/api/register','/api/login'].includes(url.pathname)){
  try{const d=await body(req),name=String(d.name||'').trim(),password=String(d.password||'');
   if(!/^[\p{L}\p{N}_-]{3,24}$/u.test(name)||password.length<8||password.length>128)return json(res,400,{error:'Ad 3-24 karakter, şifre en az 8 karakter olmalı.'});
   const key=name.toLocaleLowerCase('tr');
   if(url.pathname==='/api/register'){
    if(users.has(key))return json(res,409,{error:'Bu kullanıcı adı kullanılıyor.'});
    const salt=crypto.randomBytes(16).toString('hex');const hash=crypto.scryptSync(password,salt,64).toString('hex');users.set(key,{name,salt,hash});
   }else{const u=users.get(key);if(!u)return json(res,401,{error:'Giriş bilgileri yanlış.'});const h=crypto.scryptSync(password,u.salt,64);if(!crypto.timingSafeEqual(h,Buffer.from(u.hash,'hex')))return json(res,401,{error:'Giriş bilgileri yanlış.'});}
   const token=crypto.randomBytes(32).toString('hex');sessions.set(token,key);return json(res,200,{token,name:users.get(key).name});
  }catch(e){return json(res,400,{error:'İstek geçersiz.'});}
 }
 if(url.pathname==='/api/me') {const key=auth(req);return json(res,key?200:401,key?{name:users.get(key).name,friends:[...(friends.get(key)||[])]}:{error:'Giriş yap.'});}
 if(url.pathname==='/api/friend'&&req.method==='POST'){
  const key=auth(req);if(!key)return json(res,401,{error:'Giriş yap.'});
  try{const d=await body(req),other=String(d.name||'').toLocaleLowerCase('tr');if(!users.has(other)||other===key)return json(res,400,{error:'Kullanıcı bulunamadı.'});
   if(!friends.has(key))friends.set(key,new Set());friends.get(key).add(users.get(other).name);return json(res,200,{friends:[...friends.get(key)]});}catch{return json(res,400,{error:'Geçersiz istek.'});}
 }
 if(req.method!=='GET'||!files[url.pathname])return json(res,404,{error:'Bulunamadı'});
 const file=files[url.pathname],mime=file.endsWith('.css')?'text/css':file.endsWith('.js')?'application/javascript':'text/html';
 fs.readFile(path.join(__dirname,file),(e,data)=>{if(e)return json(res,404,{error:'Dosya yok'});res.writeHead(200,{'Content-Type':mime+'; charset=utf-8'});res.end(data);});
});
const io=new Server(server,{maxHttpBufferSize:1000000});
function roster(room){return [...members.values()].filter(m=>m.room===room).map(m=>({id:m.id,name:m.name,mic:m.mic,cam:m.cam,screen:m.screen}));}
function broadcast(room){io.to(room).emit('roster',roster(room));}
io.use((socket,next)=>{const key=sessions.get(socket.handshake.auth?.token);if(!key)return next(new Error('Önce giriş yap.'));socket.data.key=key;socket.data.name=users.get(key).name;next();});
io.on('connection',socket=>{
 socket.on('join',room=>{if(!channels.includes(room))return;const old=members.get(socket.id);if(old){socket.leave(old.room);members.delete(socket.id);socket.to(old.room).emit('peer-left',socket.id);broadcast(old.room);}socket.join(room);members.set(socket.id,{id:socket.id,name:socket.data.name,room,mic:false,cam:false,screen:false});socket.emit('joined',{room,id:socket.id,peers:roster(room).filter(m=>m.id!==socket.id)});broadcast(room);});
 socket.on('leave',()=>{const m=members.get(socket.id);if(!m)return;socket.leave(m.room);members.delete(socket.id);socket.to(m.room).emit('peer-left',socket.id);broadcast(m.room);});
 socket.on('chat',text=>{const m=members.get(socket.id);if(!m||typeof text!=='string')return;const clean=text.trim().slice(0,500);if(clean)io.to(m.room).emit('chat',{name:m.name,text:clean});});
 socket.on('media',flags=>{const m=members.get(socket.id);if(!m)return;for(const k of ['mic','cam','screen'])if(typeof flags?.[k]==='boolean')m[k]=flags[k];broadcast(m.room);});
 socket.on('signal',d=>{const m=members.get(socket.id),other=members.get(d?.to);if(!m||!other||m.room!==other.room||!['offer','answer','candidate'].includes(d?.type))return;io.to(d.to).emit('signal',{from:socket.id,type:d.type,data:d.data});});
 socket.on('disconnect',()=>{const m=members.get(socket.id);if(m){members.delete(socket.id);socket.to(m.room).emit('peer-left',socket.id);broadcast(m.room);}});
});
server.listen(process.env.PORT||3000,'0.0.0.0',()=>console.log('HYPEROX VOICE hazır'));
