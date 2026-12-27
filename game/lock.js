/* 천재 잠금: 비밀번호로 푼 열쇠로 서명한 잠금만 모두의 화면에서 통해요. 비밀번호는 이 파일에 없어요 */
(()=>{
const PUB={"kty":"EC","crv":"P-256","x":"qaMHcX63vtX1SBeWK9N7DWYyXFbNua8nFuBrDoeNzgc","y":"2bT2Ma9pzqb9Y0fVfwlDchkCYpPEEvV8OKN8n57ikGk"},BOX={"salt":"ngMXPmHuGz+tuPvq9/KPVw==","iv":"49j3LIl+KH3JGh/N","it":1000000,"d":"QF/oEsd4Lzxp6/JJFEvrwr5763doIZKfg9FlqzA2Dl75U9o0dWX0q5iMN3SLWiXSSNh2Qt3D1p6IQ1xgzrurvZKkMbYWj8havAvKH3ZsXVn3K/df+Gifrl08GQOtN5oCJfuIQmniOv7n5Nd1RyNkJquH24O1QeHbCBnmba87S4Bq+ct3wJnrbV07ptbq5xo+wcvp/9+bnyp4Dw=="},WEEK=7*864e5,E=new TextEncoder(),$=i=>document.getElementById(i),un=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)),b64=b=>btoa(String.fromCharCode(...new Uint8Array(b)));
const pk=crypto.subtle.importKey("jwk",PUB,{name:"ECDSA",namedCurve:"P-256"},false,["verify"]),alg={name:"ECDSA",hash:"SHA-256"},now=()=>Date.now()+(window.__skew||0),txt=k=>E.encode("lock|"+(k.on?1:0)+"|"+k.t);
let sk=null,busy=false,after=null;
const L=window.__lk={on:false,master:false,cur:null,
 async got(k){if(!k||typeof k.t!=="number"||typeof k.s!=="string"||k.s.length>120||L.cur&&k.t<=L.cur.t||k.t>now()+6e5)return;try{if(await crypto.subtle.verify(alg,await pk,un(k.s),txt(k))&&!(L.cur&&k.t<=L.cur.t)){L.cur={on:!!k.on,t:k.t,s:k.s};try{localStorage.setItem("cm_lk",JSON.stringify(L.cur))}catch(e){}draw()}}catch(e){}},
 guard(v){if(L.master||v.replace(/[\s\u200b-\u200f._-]/g,"")!=="천재")return false;ask(()=>$("enter").click());return true}};
function draw(){L.on=!!(L.cur&&L.cur.on&&now()-L.cur.t<WEEK);const inn=$("entry").hidden;$("lockO").hidden=!(L.on&&!L.master&&inn);$("lockN").hidden=!(L.on&&!L.master);$("lockB").hidden=!(L.master&&inn);$("lockB").textContent=L.on?"게임 OFF":"게임 ON";$("lockB").className=L.on?"red":"on";$("lockB").setAttribute("aria-pressed",!L.on)}
function ask(f){after=f;$("pwE").textContent="";$("pw").value="";$("pwD").hidden=false;$("pw").focus()}
async function login(){if(busy)return;busy=true;$("pwE").textContent="확인하는 중";try{const base=await crypto.subtle.importKey("raw",E.encode($("pw").value.trim().toLowerCase()),"PBKDF2",false,["deriveKey"]),key=await crypto.subtle.deriveKey({name:"PBKDF2",hash:"SHA-256",salt:un(BOX.salt),iterations:BOX.it},base,{name:"AES-GCM",length:256},false,["decrypt"]),raw=await crypto.subtle.decrypt({name:"AES-GCM",iv:un(BOX.iv)},key,un(BOX.d));sk=await crypto.subtle.importKey("pkcs8",raw,{name:"ECDSA",namedCurve:"P-256"},false,["sign"]);L.master=true;$("pwD").hidden=true;$("pw").value="";draw();const f=after;after=null;f&&f()}catch(e){$("pwE").textContent="비밀번호가 달라요"}busy=false}
async function toggle(){if(!sk)return;const k={on:!L.on,t:Math.max(now(),(L.cur?L.cur.t:0)+1)};k.s=b64(await crypto.subtle.sign(alg,sk,txt(k)));await L.got(k);window.__sendLock&&__sendLock(L.cur)}
$("pwGo").onclick=login;$("pw").onkeydown=e=>{if(e.key==="Enter")login()};$("pwX").onclick=()=>{$("pwD").hidden=true;after=null};$("lockB").onclick=toggle;$("lockM").onclick=()=>ask(null);
try{const c=JSON.parse(localStorage.getItem("cm_lk"));if(c)L.got(c)}catch(e){}
setInterval(draw,300);
})();
