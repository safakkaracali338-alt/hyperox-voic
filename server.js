 socket.on('dm',d=>{const text=safe(d?.text),to=[...users].find(([id,u])=>u.name===d?.name&&id!==socket.id);if(!to||!text)return;const m={from:me().name,to:to[1].name,text};io.to(to[0]).emit('dm',m);socket.emit('dm',m);});
 socket.on('dice',()=>{const r=me().room;if(r)io.to('voice:'+r).emit('dice',{name:me().name,value:1+Math.floor(Math.random()*6)});});
 socket.on('ttt',i=>{const r=me().room;if(!r)return;let g=games.get(r);if(i==='reset'||!g){g={b:Array(9).fill(''),turn:'X',X:null,O:null,win:''};games.set(r,g);}
  if(Number.isInteger(i)&&i>=0&&i<9&&!g.win&&!g.b[i]){const p=g.turn,o=p==='X'?'O':'X';if(g[p]&&!users.has(g[p]))g[p]=null;if(!g[p]&&g[o]!==socket.id)g[p]=socket.id;if(g[p]===socket.id){g.b[i]=p;g.turn=o;if(['012','345','678','036','147','258','048','246'].some(l=>[...l].every(k=>g.b[k]===p)))g.win=p+' kazandı';else if(g.b.every(Boolean))g.win='Berabere';}}
  io.to('voice:'+r).emit('ttt',g);});
 socket.on('tavla',d=>{const r=me().room;if(!r)return;const key='t:'+r;let g=games.get(key);
  const fresh=()=>{const b=Array(24).fill(0);b[0]=2;b[11]=5;b[16]=3;b[18]=5;b[23]=-2;b[12]=-5;b[7]=-3;b[5]=-5;return{b,bar:[0,0],off:[0,0],turn:0,dice:[],last:'',p:[null,null],win:''}};
  if(!g||d?.a==='reset'){g=fresh();games.set(key,g);}
  const n=g.turn,s=n?-1:1,at=k=>n?23-k:k;
  const legal=(k,v)=>{if(g.bar[n]?k!==-1:(k<0||k>23||g.b[at(k)]*s<=0))return false;const t=k+v;if(t<24)return g.b[at(t)]*s>-2;
   for(let i=0;i<18;i++)if(g.b[at(i)]*s>0)return false;if(t===24)return true;for(let i=18;i<k;i++)if(g.b[at(i)]*s>0)return false;return true};
  const stuck=()=>!g.dice.some(v=>[-1,...Array(24).keys()].some(k=>legal(k,v)));
  const pass=()=>{g.dice=[];g.turn=1-n};
  if(g.p[n]&&!users.has(g.p[n]))g.p[n]=null;
  const mine=()=>{if(!g.p[n]&&g.p[1-n]!==socket.id)g.p[n]=socket.id;return g.p[n]===socket.id};
  if(d?.a==='roll'&&!g.win&&!g.dice.length&&mine()){const x=1+crypto.randomInt(6),y=1+crypto.randomInt(6);g.dice=x===y?[x,x,x,x]:[x,y];g.last=x+' - '+y;if(stuck()){g.last+=' (hamle yok)';pass()}}
  if(d?.a==='move'&&!g.win&&g.p[n]===socket.id&&Number.isInteger(d.from)&&Number.isInteger(d.to)){const k=d.from,need=d.to-k;
   let i=g.dice.findIndex(v=>v===need&&legal(k,v));if(i<0&&d.to===24)i=g.dice.findIndex(v=>v>need&&legal(k,v));
   if(i>=0){const t=k+g.dice[i];g.dice.splice(i,1);if(k<0)g.bar[n]--;else g.b[at(k)]-=s;
    if(t>23)g.off[n]++;else{if(g.b[at(t)]===-s){g.b[at(t)]=0;g.bar[1-n]++}g.b[at(t)]+=s}
    if(g.off[n]===15){g.win=(n?'Siyah':'Beyaz')+' kazandı';g.dice=[]}else if(!g.dice.length||stuck())pass()}}
  io.to('voice:'+r).emit('tavla',g);});
 socket.on('state',data=>{const u=users.get(socket.id);if(!u?.room)return;u.mic=!!data?.mic;u.video=['camera','screen'].includes(data?.video)?data.video:'off';io.to('voice:'+u.room).emit('roster',list(u.room));update();});
 socket.on('signal',data=>{const sender=users.get(socket.id),target=users.get(data?.to);if(!sender?.room||sender.room!==target?.room)return;if(!['offer','answer','candidate'].includes(data.kind))return;io.to(data.to).emit('signal',{from:socket.id,kind:data.kind,payload:data.payload});});
 socket.on('chat',data=>{const room=safe(data?.room);if(!channels.includes(room))return;const text=(typeof data?.text==='string'?data.text:'').trim().slice(0,500);if(!text)return;const msg={name:users.get(socket.id)?.name||'Misafir',room,text,time:Date.now()};const items=history.get(room)||[];items.push(msg);history.set(room,items.slice(-60));io.emit('chat',msg);});
 socket.on('history',room=>{if(channels.includes(room))socket.emit('history',{room,messages:history.get(room)||[]});});
 socket.on('friend-request',targetId=>{if(!users.has(targetId)||targetId===socket.id)return;if(!requests.has(targetId))requests.set(targetId,new Set());requests.get(targetId).add(socket.id);io.to(targetId).emit('friend-request',{id:socket.id,name:users.get(socket.id).name});});
 socket.on('friend-accept',id=>{if(!users.has(id)||!requests.get(socket.id)?.delete(id))return;if(!friends.has(id))friends.set(id,new Set());if(!friends.has(socket.id))friends.set(socket.id,new Set());friends.get(id).add(socket.id);friends.get(socket.id).add(id);sendFriends(id);sendFriends(socket.id);});
 socket.on('disconnect',()=>{leave(socket);users.delete(socket.id);friends.delete(socket.id);requests.delete(socket.id);for(const set of requests.values())set.delete(socket.id);for(const[id,set]of friends)if(set.delete(socket.id))sendFriends(id);io.emit('online',names());update();});
});
server.listen(process.env.PORT||3000,'0.0.0.0',()=>console.log('HYPEROX VOICE: http://
