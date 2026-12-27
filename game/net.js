/* 로그인 없이 함께 하기: 공개 중계 서버에서 만나고, 게임 정보는 기기끼리 바로 주고받음 */
(()=>{
const BROKERS=window.__BROKERS||["wss://broker.emqx.io:8084/mqtt","wss://broker.hivemq.com:8884/mqtt"];
const ICE=[{urls:"stun:stun.l.google.com:19302"},{urls:"stun:stun.cloudflare.com:3478"}];
const roomName=(decodeURIComponent(location.hash.slice(1)).toLowerCase().replace(/[^a-z0-9가-힣]/g,"").slice(0,20))||"main";
const enc=[...new TextEncoder().encode(roomName)].map(b=>b.toString(16).padStart(2,"0")).join("");
const BASE="chunjaesome-hide-v1/"+enc+"/",ID=[...crypto.getRandomValues(new Uint8Array(8))].map(b=>(b%36).toString(36)).join("")+Date.now().toString(36).slice(-4);
const LOCK="chunjaesome-hide-v1/_lock",CHAT="chunjaesome-hide-v1/_chat";
const OKID=/^[a-z0-9]{8,16}$/,P=new Map(),subs=[],conns=[];let mine={},seq=0,snap=[],up=false,lastHello=0,mq=[];
window.__skew=0;fetch(location.pathname,{method:"HEAD",cache:"no-store"}).then(r=>{const d=Date.parse(r.headers.get("date"));if(d&&Math.abs(d-Date.now())>3000)window.__skew=d-Date.now()}).catch(()=>{});
const self={peer:ID,sameTab:true,isMe:true,kind:"viewer",presence:mine,updatedAt:0};
const rebuild=()=>{snap=[self,...[...P.values()].filter(p=>p.presence).map(p=>p.pub)];subs.forEach(f=>f({peers:snap}))};
const pub=(t,o)=>{const s=JSON.stringify(o);for(const c of mq)if(c.connected)c.publish(BASE+t,s,{qos:0})};
const online=()=>mq.some(c=>c.connected);
function state(id,m){let p=P.get(id);if(!p||typeof m.s!=="object"||!m.s||!(m.n>p.n))return;p.n=m.n;p.seen=Date.now();const nw=!p.presence;p.presence=m.s;p.pub={peer:id,sameTab:false,isMe:false,kind:"viewer",presence:m.s,updatedAt:Date.now()};if(nw)rebuild();else{const i=snap.findIndex(q=>q.peer===id);if(i>=0)snap=snap.slice(),snap[i]=p.pub}}
function meet(id){let p=P.get(id);if(!p){if(P.size>=40)return null;P.set(id,p={n:-1,seen:Date.now(),born:Date.now(),tries:0});hello()}return p}
function drop(id){const p=P.get(id);if(!p)return;P.delete(id);try{p.pc&&p.pc.close()}catch(e){}rebuild()}
const open=p=>p.dc&&p.dc.readyState==="open";
const gathered=pc=>new Promise(r=>{if(pc.iceGatheringState==="complete")return r();const t=setTimeout(r,1500);pc.addEventListener("icegatheringstatechange",()=>{if(pc.iceGatheringState==="complete"){clearTimeout(t);r()}})});
function wire(id,p,dc){p.dc=dc;dc.onmessage=e=>{if(typeof e.data!=="string"||e.data.length>9000)return;try{const m=JSON.parse(e.data);if(m.k&&window.__lk)__lk.got(m.k);if(m.bye)drop(id);else state(id,m)}catch(x){}};dc.onopen=()=>{try{dc.send(JSON.stringify({n:++seq,s:mine}))}catch(e){}}}
function newPc(p){try{p.pc&&p.pc.close()}catch(e){}p.dc=null;const pc=p.pc=new RTCPeerConnection({iceServers:ICE});p.at=Date.now();return pc}
async function offer(id,p){p.tries++;try{const pc=newPc(p);wire(id,p,pc.createDataChannel("g"));await pc.setLocalDescription(await pc.createOffer());await gathered(pc);if(p.pc===pc)pub("to/"+id,{f:ID,o:pc.localDescription.sdp})}catch(e){}}
async function signal(m){const id=m.f,p=meet(id);if(!p)return;try{if(typeof m.o==="string"){if(p.of===m.o)return;p.of=m.o;const pc=newPc(p);pc.ondatachannel=e=>wire(id,p,e.channel);await pc.setRemoteDescription({type:"offer",sdp:m.o});await pc.setLocalDescription(await pc.createAnswer());await gathered(pc);if(p.pc===pc)pub("to/"+id,{f:ID,a:pc.localDescription.sdp})}else if(typeof m.a==="string"&&p.pc&&p.pc.signalingState==="have-local-offer")await p.pc.setRemoteDescription({type:"answer",sdp:m.a})}catch(e){}}
function hello(){const n=Date.now();if(n-lastHello<250)return;lastHello=n;pub("all",{f:ID,n:++seq,s:mine,k:window.__lk&&__lk.cur||undefined,q:window.__lk&&__lk.chat||undefined})}
function got(topic,buf){if(buf.length>20000)return;if(topic===LOCK||topic===CHAT){try{window.__lk&&__lk.got(JSON.parse(buf.toString()))}catch(e){}return}let m;try{m=JSON.parse(buf.toString())}catch(e){return}if(m&&window.__lk){m.k&&__lk.got(m.k);m.q&&__lk.got(m.q)}if(!m||!OKID.test(m.f)||m.f===ID)return;if(topic===BASE+"all"){if(m.bye)return drop(m.f);if(meet(m.f))state(m.f,m)}else signal(m)}
for(const u of BROKERS){try{const c=mqtt.connect(u,{clientId:"cj"+ID+Math.random().toString(36).slice(2,6),connectTimeout:8000,reconnectPeriod:4000,keepalive:30,clean:true,will:{topic:BASE+"all",payload:JSON.stringify({f:ID,bye:1}),qos:0,retain:false}});c.on("connect",()=>{c.subscribe([LOCK,CHAT,BASE+"all",BASE+"to/"+ID],()=>{setTimeout(()=>{for(const k of window.__lk?[__lk.cur,__lk.chat]:[])if(k)c.publish(k.c?CHAT:LOCK,JSON.stringify(k),{retain:true})},4000);lastHello=0;hello();setTimeout(hello,700)});flip()});c.on("close",()=>flip());c.on("error",()=>{});c.on("message",got);mq.push(c)}catch(e){}}
function flip(){const u=online();if(u!==up){up=u;conns.forEach(f=>f(u))}}
setInterval(()=>{const n=Date.now();let slow=false;for(const[id,p]of P){if(n-p.seen>14000){drop(id);continue}if(open(p))continue;slow=true;if(ID>id&&p.tries<4&&(!p.at||n-p.at>9000))offer(id,p)}
 /* 바로 연결이 안 된 친구가 있으면 중계 서버로 대신 보냄 */
 const wait=slow?(P.size>6?800:400):document.hidden?5000:3500;if(n-lastHello>=wait)hello()},200);
addEventListener("pagehide",()=>{pub("all",{f:ID,bye:1});for(const p of P.values())if(open(p))try{p.dc.send('{"bye":1}')}catch(e){}});
addEventListener("pageshow",e=>{if(e.persisted)location.reload()});
const room={peers:()=>snap,onConnection(f){conns.push(f);setTimeout(()=>f(up),0);return()=>{}},onPeers(f){subs.push(f);setTimeout(()=>f({peers:snap}),0);return()=>{}},
 presence(o){mine=o;self.presence=o;let s;for(const p of P.values())if(open(p)&&p.dc.bufferedAmount<60000){s=s||JSON.stringify({n:++seq,s:mine});try{p.dc.send(s)}catch(e){}}return Promise.resolve()}};
snap=[self];
window.__sendLock=k=>{const s=JSON.stringify(k);for(const c of mq)c.publish(k.c?CHAT:LOCK,s,{retain:true,qos:1});for(const p of P.values())if(open(p))try{p.dc.send(JSON.stringify({k,n:-1,s:null}))}catch(e){}lastHello=0;hello()};
window.__net={ID,P,open,roomName,online,mq};
window.claude={use:n=>Promise.resolve(n==="room"?room:null)};
})();
