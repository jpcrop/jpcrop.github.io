'use strict';
const getForm=async()=>{const r=await fetch('form.bin?v=6');if(!r.ok)throw 0;return new Uint8Array(await r.arrayBuffer())};
/* 원 명단, 단가, 공급사 정보는 이 파일에 넣지 않는다. 로그인한 뒤 거래명세서 저장소에서 읽는다.
   계약서 내용은 같은 저장소의 config 칸에 bk_ct_ 로 시작하는 따로 된 문서로만 쓴다. bk_ 로 시작하는 문서는 거래명세서 사이트의 백업·되돌리기가 건드리지 않는다. */
const API='https://script.google.com/macros/s/AKfycby2YEFs2tESf3DOzPPQ2CDfHdTVZM4LA65YCOv3oxIv8CDyq1oOaoSbDZ3bqMTr6sm6/exec';
const WRAP='Up8g8UBuQr+FhXTa1tWu4o5RGf/lTvSWyBVkWw8YO0vHIKwNGSDI1t1e0HUGzC23GrrTQ+cxW01uFhJP';
const KEY='edu-contract-1',MAIN='플러스에듀',AG=[3,4,5,6,7];
const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const clean=s=>String(s??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,''),sq=s=>String(s??'').replace(/\s/g,''),won=n=>Number(n).toLocaleString('ko-KR');
const mails=t=>{const L=String(t||'').split(/[,;\s]+/).filter(Boolean);return L.length&&L.every(x=>/^[^@\s<>"]+@[^@\s<>"]+\.[a-z]{2,}$/i.test(x))?L:null};
const pad=n=>String(n).padStart(2,'0'),iso=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`,kd=s=>{const m=/^(\d{4})-(\d\d)-(\d\d)$/.exec(s||'');return m?`${m[1]}년 ${+m[2]}월 ${+m[3]}일`:'          년      월      일'};

/* ---- 저장 ---- */
function defDates(){const n=new Date(),y=n.getMonth()>=8?n.getFullYear()+1:n.getFullYear();return{s:`${y}-03-02`,e:iso(new Date(y+1,2,0)),d:`${y}-03-02`}}
const blank=()=>({docs:{},ov:{},sup:{},log:[],ph:['프로그램 구독 중 미수금 발생 시 프로그램 공급이 중단됩니다.','계약서는 2통을 작성하여 “갑”과 “을”이 각각 1부씩 보관한다.'],conf:defDates()});
let S=blank(),FORM={},CL={},ORD={},MC={},tab='ct',find='',fs='',fst='',sel=new Set(),cur=null,undo=null,T='';
/* ---- 함께 쓰기 ----
   내용을 '문서 → 칸' 으로 펼쳐 두고, 서버에서 받은 것(BASE)과 달라진 칸만 보낸다. 그래서 두 사람이 다른 칸을 고치면 둘 다 남는다 */
const PK='edu-contract-pend',js=x=>JSON.stringify(x),copy=x=>JSON.parse(js(x));
let D={},V={},RAW={},BASE={},lock=Promise.resolve(),ft=0,stale=false,down=false;
const did=k=>{let a=0xdeadbeef,b=0x41c6ce57;for(const c of k){const n=c.codePointAt(0);a=Math.imul(a^n,2654435761);b=Math.imul(b^n,1597334677)}a=Math.imul(a^a>>>16,2246822507)^Math.imul(b^b>>>13,3266489909);b=Math.imul(b^b>>>16,2246822507)^Math.imul(a^a>>>13,3266489909);return'bk_ct_'+(b>>>0).toString(36)+(a>>>0).toString(36)};
const flat=S=>{const F={};for(const id in S.docs)F['d|'+id]=S.docs[id];for(const n in S.ov)F['o|'+n]=S.ov[n];for(const n in S.sup)F['s|'+n]=S.sup[n];F['c|']={...S.conf,ph:S.ph};for(const l of S.log)F['l|'+l.id]=l;return copy(F)};
const unflat=F=>{const S=blank(),T={d:'docs',o:'ov',s:'sup'};F=copy(F);for(const k in F){const t=k[0],n=k.slice(2);if(T[t])S[T[t]][n]=F[k];else if(t==='l')S.log.push(F[k]);else if(t==='c'){const{ph,...c}=F[k];S.conf={...S.conf,...c};if(ph)S.ph=ph}}S.log.sort((a,b)=>b.at-a.at);return S};
const diff=(a,b)=>{const P={};for(const k in a)if(!b[k])P[k]=null;for(const k in b){const x=a[k]||{},y=b[k];if(!a[k])P[k]={};for(const f of new Set([...Object.keys(x),...Object.keys(y)]))if(js(x[f])!==js(y[f]))(P[k]||={})[f]=y[f]??null}return P};
const mix=(o,p)=>{if(!p)return null;const v={...o,...p};for(const f in v)if(v[f]==null)delete v[f];return v};
const apply=(F,P)=>{F=copy(F);for(const k in P){const v=mix(F[k],P[k]);if(v)F[k]=v;else delete F[k]}return F};
const pend=()=>diff(BASE,flat(S)),dirty=()=>Object.keys(pend()).length>0;
const mark=(t,bad)=>{const e=$('#sv');e.textContent=t;e.style.color=bad?'var(--red)':''};
const keep=()=>{const P=pend();try{Object.keys(P).length?localStorage.setItem(PK,js(P)):localStorage.removeItem(PK)}catch{}};
const save=()=>{keep();if(!dirty())return;mark('저장하는 중');clearTimeout(ft);ft=setTimeout(flush,700)};
const turn=f=>{const p=lock.then(f);lock=p.catch(()=>{});return p};
const ask=async x=>{const r=await call({t:T,...x});if(r.error)throw r.error;return r};
/* 서버에서 바뀐 것을 받아 내 것과 합친다. 화면에 보이는 것이 바뀌었으면 true */
function take_(d){const was=js(RAW),P=pend();for(const c in d){D[c]=d[c].data;V[c]=d[c].v}if(d.clients||d.orders||d.config)names();
  if(d.config){RAW={};for(const id in D.config)if(id.startsWith('bk_ct_')&&D.config[id]?.k)RAW[D.config[id].k]=D.config[id].v||{}}
  BASE=apply(flat(blank()),RAW);S=unflat(apply(BASE,P));return was!==js(RAW)||!!(d.clients||d.orders)}
const pull=()=>turn(async()=>{const r=await ask({a:'data',v:V});const ch=take_(r.d);if(!dirty())mark('모두에게 저장됨');if(ch)refresh()});
const flush=()=>turn(async()=>{clearTimeout(ft);if(!dirty())return;
  try{const r=await ask({a:'data',v:V}),ch=take_(r.d),P=pend(),W=Object.keys(P).map(k=>{const v=mix(RAW[k],P[k]);return{k,v,w:{c:'config',id:did(k),d:v&&{k,v}}}});
    let g=[],z=0;const G=[];for(const x of W){const n=js(x.w).length;if(g.length&&z+n>3e5){G.push(g);g=[];z=0}g.push(x);z+=n}if(g.length)G.push(g);
    for(const g of G){const o=await ask({a:'write',w:g.map(x=>x.w)}),now=flat(S);for(const x of g)if(x.v)RAW[x.k]=x.v;else delete RAW[x.k];
      if(V.config===o.v?.config-1)V.config=o.v.config;BASE=apply(flat(blank()),RAW);S=unflat(now)}
    keep();if(dirty()){ft=setTimeout(flush,700)}else mark('모두에게 저장됨');if(ch)refresh()}
  catch(e){console.error(e);if(e==='login'){mark('로그인이 풀려 저장하지 못했습니다. 새로고침하세요',1)}else{mark('저장하지 못했습니다. 다시 시도하는 중',1);ft=setTimeout(flush,6000)}}});
/* 다른 사람이 고친 것을 화면에 넣는다. 글을 쓰는 중이면 다 쓸 때까지 기다린다 */
function refresh(){const a=document.activeElement;if(down||$('#dg').open||a?.matches('#pn textarea,#pn select,#pn input:not([type=checkbox]):not(#q),#dlg input,#dlg textarea,#dlg select')||(a?.id==='q'&&tab!=='ct')){stale=true;if(cur)preview();return}
  stale=false;if(cur){const y=$('#bg').scrollTop;open_(cur);$('#bg').scrollTop=y}else if(tab==='ct'&&$('#ct')){document.querySelectorAll('[data-c]').forEach(i=>i.value=S.conf[i.dataset.c]);$('.ch h3').textContent=S.conf.s.slice(0,4)+'년 계약서';body()}else draw()}
addEventListener('pointerdown',()=>down=true,true);for(const n of['pointerup','pointercancel'])addEventListener(n,()=>setTimeout(()=>down=false,60),true);
setInterval(()=>{if(stale)refresh()},700);
const look=()=>{if(T&&document.visibilityState==='visible')pull().catch(e=>{if(e==='login')mark('로그인이 풀렸습니다. 새로고침하세요',1)})};
setInterval(look,15000);addEventListener('visibilitychange',look);
addEventListener('beforeunload',e=>{if(T&&dirty())e.preventDefault()});
let mt;const say=t=>{const m=$('#msg');m.textContent=t;m.hidden=false;clearTimeout(mt);mt=setTimeout(()=>m.hidden=true,4500)};
const canUndo=(t,before)=>{undo=diff(flat(S),flat(JSON.parse(before)));$('#msg').hidden=true;$('#un span').textContent=t;$('#un').hidden=false};

/* ---- 로그인: 거래명세서 사이트와 같은 비밀번호 ---- */
const ls={get:()=>{try{return localStorage.getItem('t')}catch{return null}},set:v=>{try{v?localStorage.setItem('t',v):localStorage.removeItem('t')}catch{}}};
const call=async x=>{const r=await fetch(API,{method:'POST',body:JSON.stringify(x)});if(!r.ok)throw 0;return r.json()};
const u8=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)),b64=u=>{let s='';for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode(...u.subarray(i,i+8192));return btoa(s)};
const dec=async(k,u)=>new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:u.slice(0,12)},await crypto.subtle.importKey('raw',k,'AES-GCM',false,['decrypt']),u.slice(12)));
async function enter(t,k){
  const g=await dec(await dec(u8(k),u8(WRAP)),await getForm());
  FORM=JSON.parse(await new Response(new Blob([g]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
  T=t;const r=await ask({a:'data',v:{}});S=blank();BASE=flat(S);take_(r.d);
  /* 저장이 끝나기 전에 닫힌 내용과, 예전에 이 컴퓨터에만 있던 내용을 이어서 올린다 */
  try{const P=JSON.parse(localStorage.getItem(PK)||'null');if(P)S=unflat(apply(BASE,P));
    const o=JSON.parse(localStorage.getItem(KEY)||'null');if(o?.docs){o.log=(o.log||[]).map((l,i)=>({...l,id:l.id||l.at.toString(36)+i}));const b=blank(),A=flat({...b,...o,conf:{...b.conf,...o.conf}}),Z=flat(b),N=flat(S),Q={};
      for(const k in A)for(const f in A[k])if(js(A[k][f])!==js(Z[k]?.[f])&&RAW[k]?.[f]===undefined)(Q[k]||={})[f]=A[k][f];
      S=unflat(apply(N,Q));keep();localStorage.setItem(KEY+'-old',js(o));localStorage.removeItem(KEY)}}catch(e){console.error(e)}
  $('#gate').hidden=true;$('#app').hidden=false;mark('모두에게 저장됨');draw();save()}
function names(){
  MC=D.config?.main||{};const tel={};for(const x of D.config?.roster?.list||[])tel[sq(x.name)]=x.tel;
  CL={};for(const c of Object.values(D.clients||{}))if(c.name&&!FORM[c.name])CL[c.name]={name:c.name,title:c.title||c.name,no:c.regNo||'',ceo:c.ceo||'',addr:c.addr||'',tel:c.tel||tel[sq(c.name)]||'',mail:c.email||'',items:c.items||[]};
  /* 주문서에서 원·상품마다 가장 최근 달의 연령을 뽑는다 */
  ORD={};for(const id of Object.keys(D.orders||{}).sort()){let L=[];try{L=JSON.parse(D.orders[id].d||'[]').flatMap(x=>x.lines||[])}catch{}const M={};for(const l of L)for(const[a,q]of l.ages||[]){const m=/^([3-7])세$/.exec(a);if(m&&q>0)(M[sq(l.name)+'|'+l.prod]||=new Set).add(+m[1])}for(const k in M)ORD[k]=[...M[k]].sort()}
  $('#dl').innerHTML=[...new Set(Object.values(CL).flatMap(c=>c.items.map(i=>i.item)))].filter(Boolean).sort().map(x=>`<option value="${esc(x)}">`).join('')}
(function gate(){const f=$('#gate form'),m=$('#gate .e'),b=f.b,tell=(t,e)=>{m.textContent=t;m.style.color=e?'':'var(--ink2)'},form=(t,e)=>{f.hidden=false;b.disabled=false;tell(t||'',e);f.p.focus()};
  const OFF='연결하지 못했습니다. 인터넷을 확인하고 다시 해 주세요.';
  f.onsubmit=async e=>{e.preventDefault();b.disabled=true;tell('확인하는 중');try{const r=await call({a:'login',pw:f.p.value});if(r.t){ls.set(r.t);f.p.value='';tell('원 명단을 가져오는 중');await enter(r.t,r.k);return}form(r.error==='wrong'?'비밀번호가 맞지 않습니다.':r.error==='wait'?'여러 번 틀렸습니다. 10분 뒤에 다시 해 주세요.':'들어가지 못했습니다. 잠시 뒤 다시 해 주세요.',1)}catch(x){console.error(x);form(OFF,1)}};
  (async()=>{const t=ls.get();if(!t)return form();tell('여는 중');try{const r=await call({a:'open',t});if(r.k)await enter(t,r.k);else{ls.set('');form()}}catch(x){console.error(x);form(OFF,1)}})()})();

/* ---- 자동으로 만드는 계약서 ---- */
const cli=n=>({name:n,title:n,no:'',ceo:'',addr:'',tel:'',mail:'',items:[],...CL[n],...S.ov[n]});
const PER=(i,p)=>p>=60000||/강사료|강사비|교육비|교습비|체험비|창의수업/.test(sq(i).replace('교육포함',''))?'':'인당';
function auto(){
  const O={};for(const c of Object.values(CL)){const G={};
    for(const i of c.items){const s=FORM[i.sup]?i.sup:MAIN,L=G[s]||=[],n=(i.item||'').trim();if(!n)continue;
      let a=(i.ages||[]).map(x=>+(/^([3-7])세$/.exec(x)||[])[1]).filter(Boolean);if(!a.length)a=[...`${i.doc||''} ${i.etc||''}`.matchAll(/([3-7])세/g)].map(m=>+m[1]);if(!a.length)a=ORD[sq(c.name)+'|'+i.src]||[];
      const h=L.find(x=>x.n===n&&x.p===(i.price||''));if(h)h.a=[...new Set([...h.a,...a])].sort();else L.push({g:'',n,a:[...a].sort(),u:PER(n,i.price),p:i.price||''})}
    if(!Object.keys(G).length)G[MAIN]=[];
    for(const s in G)O[c.name+'|'+s]={id:c.name+'|'+s,n:c.name,sup:s,pr:G[s]}}
  return O}
/* 화면과 문서가 쓰는 계약서: 자동 내용 위에 직접 고친 것만 덮는다 */
function all(){const A=auto();for(const[id,d]of Object.entries(S.docs)){if(d.del)delete A[id];else if(A[id]||d.add)A[id]={...A[id],...d,id}}
  return Object.values(A).filter(d=>FORM[d.sup]).map(d=>({sp:'',et:'',od:'',s:S.conf.s,e:S.conf.e,d:S.conf.d,...d,c:cli(d.n)})).sort((a,b)=>a.n.localeCompare(b.n,'ko')||Object.keys(FORM).indexOf(a.sup)-Object.keys(FORM).indexOf(b.sup))}
const one=id=>all().find(d=>d.id===id),put=(id,o)=>{S.docs[id]={...S.docs[id],...o};save()};
const sup=n=>({name:n,...FORM[n],...S.sup[n]});
function lack(d){const L=[];if(!d.c.no)L.push('등록번호');if(!d.c.ceo)L.push('대표자');if(!d.c.addr)L.push('주소');if(!d.pr.length)L.push('프로그램');else{if(d.pr.some(p=>p.p===''||p.p==null))L.push('가격');if(d.pr.some(p=>p.u==='인당'&&!p.a.length))L.push('연령')}if(!d.s||!d.e)L.push('기간');return L}
const fname=d=>`${(d.s||S.conf.s).slice(0,4)}_${d.n}_계약서_${d.sup}.docx`.replace(/[\\/:*?"<>|]/g,'');

/* ---- 워드 파일 만들기: 회사별 서식의 {{칸}}을 채운다 ---- */
const X=s=>esc(clean(s)).replace(/\r?\n/g,'</w:t><w:br/><w:t xml:space="preserve">');
async function build(d){
  const s=sup(d.sup),c=d.c,z=await JSZip.loadAsync(u8(s.tpl)),p='word/document.xml';let x=await z.file(p).async('string');
  const tr=[...x.matchAll(/<w:tr>(?:(?!<\/w:tr>)[\s\S])*?\{\{프로그램\}\}[\s\S]*?<\/w:tr>/g)].map(m=>m[0]);
  const over=t=>Math.max(0,String(t||'').split('\n').reduce((n,l)=>n+Math.max(1,Math.ceil(l.length/46)),0)-1),n=Math.max(d.pr.length,s.min-over(d.sp)-over(d.et),1);let R='';
  for(let i=0;i<n;i++){const r=d.pr[i],v=r?{구분:r.g||'',프로그램:r.n,체크:'✓',계:'',가격:r.p===''||r.p==null?'':`${r.u?r.u+' ':''}${typeof r.p==='number'?won(r.p)+'원':r.p}`,...Object.fromEntries(AG.map(a=>['a'+a,r.a.includes(a)?'○':'']))}:{};
    R+=tr[i%tr.length].replace(/\{\{([^}]+)\}\}/g,(_,k)=>X(v[k]??''))}
  x=x.replace(tr.join(''),()=>R);
  const V={갑상호:s.name,갑번호:s.no,갑대표:s.ceo,갑주소:s.addr,갑연락처:s.tel,갑메일:s.mail,갑계좌:s.bank,을상호:c.title,을번호:c.no,을대표:c.ceo,을주소:c.addr,을연락처:c.tel,을메일:c.mail,기간:`${kd(d.s)} ~ ${kd(d.e)}`,작성일:kd(d.d),주문일:d.od||'      ',특약사항:d.sp,기타사항:d.et};
  z.file(p,x.replace(/\{\{([^}]+)\}\}/g,(_,k)=>X(V[k]??'')));
  return z.generateAsync({type:'uint8array',compression:'DEFLATE'})}
let sn=0;const show=async(d,el)=>{const k='dx'+ ++sn;await docx.renderAsync(new Blob([await build(d)]),el,null,{className:k,inWrapper:false,ignoreLastRenderedPageBreak:true,useBase64URL:true});el.querySelectorAll('section.'+k).forEach(x=>x.classList.add('dxp'));
  /* 화면과 인쇄에서도 도장이 "(인)" 글자 위에 겹치게 한다 */
  el.querySelectorAll('td').forEach(td=>{const g=td.querySelector('img'),t=[...td.querySelectorAll('span')].find(x=>x.textContent.trim()==='(인)'&&!x.querySelector('span'));if(!g||!t)return;const box=g.parentElement;t.style.cssText+=';position:relative;display:inline-block';g.style.cssText='position:absolute;left:50%;top:50%;height:29.8pt;width:auto;max-width:none;transform:translate(-50%,-50%)';t.append(g);if(box!==td&&!box.childNodes.length)box.remove()});
  /* 맑은 고딕·바탕이 없는 기기(맥, 휴대폰)에서도 비슷한 글꼴로 보이게 한다 */
  const ff=t=>/바탕/.test(t)?'"바탕",Batang,AppleMyungjo,"Noto Serif CJK KR",serif':'"맑은 고딕","Malgun Gothic","Apple SD Gothic Neo","Pretendard Variable",sans-serif';
  el.querySelectorAll('[style*=font-family]').forEach(x=>x.style.fontFamily=ff(x.style.fontFamily));el.querySelectorAll('style').forEach(x=>x.textContent=x.textContent.replace(/font-family:\s*([^;}]*(?:맑은 고딕|바탕)[^;}]*)/g,(_,f)=>'font-family:'+ff(f)))};
const give=(name,data)=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data]));a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),6e4)};
async function word(L){if(!L.length)return;say('파일을 만드는 중');if(L.length===1){give(fname(L[0]),await build(L[0]));return say('계약서를 받았습니다')}
  const z=new JSZip;for(const d of L)z.file(fname(d),await build(d));give(`계약서_${L.length}장.zip`,await z.generateAsync({type:'uint8array'}));say(`계약서 ${L.length}장을 받았습니다`)}
async function print_(L){if(!L.length)return;say('인쇄할 계약서를 만드는 중');const P=$('#print');P.innerHTML='';for(const d of L){const e=document.createElement('div');await show(d,e);P.append(...e.childNodes)}
  await Promise.all([...P.querySelectorAll('img')].map(i=>i.decode?.().catch(()=>{})));$('#msg').hidden=true;const t=document.title;document.title=L.length>1?`계약서 ${L.length}장`:fname(L[0]).replace('.docx','');addEventListener('afterprint',()=>{document.title=t;P.innerHTML=''},{once:true});window.print()}

/* ---- 메일: 같은 원의 계약서는 한 통에 모아 보낸다 ---- */
const ERR={quota:'오늘 보낼 수 있는 메일 수를 다 썼습니다. 내일 다시 보내세요.',login:'로그인이 풀렸습니다. 새로고침하고 다시 들어오세요.',bad:'메일 주소를 확인하세요.'};
function mailBox(L){
  const G=Object.values(L.reduce((o,d)=>((o[d.n]||={n:d.n,c:d.c,L:[],to:d.c.mail,st:''}).L.push(d),o),{})),g=$('#dg');let run=false,stop=false;
  g.innerHTML=`<h3></h3><p id="mp">체크된 원에만 나갑니다. 같은 원의 계약서는 메일 한 통에 워드 파일로 함께 붙습니다. 보내기를 누르면 바로 나갑니다. 빈칸이 있거나 이미 보낸 원은 체크를 꺼 두었습니다.</p><label class="fl">제목<input class="in" id="ms"></label><label class="fl">내용<textarea class="in" id="mb" rows="5"></textarea></label><div class="sl m" tabindex="0"></div><div class="ba"><button class="btn" id="mx">취소</button><button class="btn pri" id="mg"></button></div>`;
  $('#ms').value=S.conf.subj||'{원명} 프로그램 공급 계약서';$('#mb').value=S.conf.body||'{원명} 담당자님, 안녕하세요.\n{공급사}입니다.\n\n프로그램 공급 계약서를 첨부해 보내드립니다.\n확인하시고 서명 부탁드립니다. 감사합니다.';
  /* 빈칸이 있거나 이미 보낸 원은 꺼 둔 채로 보여 주고, 직접 켜야 나간다 */
  for(const x of G){x.no=[...new Set(x.L.flatMap(lack))];x.was=x.L.every(d=>d.sent);x.on=!x.no.length&&(!x.was||G.length===1)}
  const go=x=>x.on&&mails(x.to)&&x.st!=='보냄',okN=()=>G.filter(go).length,head=()=>{$('#dg h3').textContent=G.length===1?`${G[0].n} 계약서 전송`:`메일 보내기 (${G.length}곳)`;$('#mg').textContent=run?'보내는 중':`${okN()}통 보내기`;$('#mg').disabled=run||!okN()};
  const rows=()=>{$('#dg .sl').innerHTML=G.map((x,i)=>`<div><label class="chk"><input type="checkbox" data-on="${i}"${x.on?' checked':''}${run?' disabled':''}><b>${esc(x.n)}</b></label><input class="in${mails(x.to)?'':' bad'}" data-i="${i}" value="${esc(x.to)}" placeholder="메일 주소" aria-label="${esc(x.n)} 메일 주소"${run?' disabled':''}><span class="f" title="${esc(x.L.map(fname).join(', '))}">${esc(x.L.map(d=>d.sup).join(', '))} 계약서 ${x.L.length}장</span><span class="st">${x.st?`<span class="tag ${/보/.test(x.st)&&x.st!=='안 보냄'?'ok':'bad'}">${x.st}</span>`:!mails(x.to)?'<span class="tag no">주소 없음</span>':x.no.length?`<span class="tag" title="${x.no.join(', ')}">${x.no[0]}${x.no.length>1?' 외 '+(x.no.length-1):''} 확인</span>`:x.was?'<span class="tag no">이미 보냄</span>':''}</span></div>`).join('');head()};rows();
  $('#dg .sl').onchange=e=>{if(e.target.dataset.on){G[e.target.dataset.on].on=e.target.checked;return head()}const x=G[e.target.dataset.i];if(!x)return;x.to=e.target.value.trim();if(mails(x.to)){S.ov[x.n]={...S.ov[x.n],mail:x.to};save()}rows()};
  call({a:'quota',t:T}).then(r=>{if(r.left!=null&&!run)$('#mp').textContent+=` 오늘 ${r.left}명에게 더 보낼 수 있습니다.`}).catch(()=>{});
  $('#mx').onclick=()=>{if(run){stop=true;$('#mx').textContent='멈추는 중'}else{g.close();draw()}};g.oncancel=e=>{if(run)e.preventDefault()};
  $('#mg').onclick=async()=>{if(run)return;run=true;stop=false;$('#mx').textContent='멈추기';let n=0,why='';rows();
    /* 보내기 직전에 최신 내용을 받아, 그 사이 다른 사람이 보낸 원은 건너뛴다 */
    try{await flush();await pull()}catch{run=false;$('#mx').textContent='닫기';$('#mp').textContent='최신 내용을 받지 못해 보내지 않았습니다. 인터넷을 확인하고 다시 눌러 주세요.';$('#mp').className='r';return rows()}
    S.conf.subj=$('#ms').value;S.conf.body=$('#mb').value;save();
    for(const x of G){const N=x.L.map(d=>one(d.id)||d);if(x.on&&N.some((d,i)=>d.sent&&d.sent.at!==x.L[i].sent?.at)){x.on=false;x.st='방금 보내짐'}x.L=N;x.c=N[0].c}
    for(const x of G){const to=mails(x.to);if(stop)break;if(!go(x))continue;x.st='보내는 중';rows();
      const sn=[...new Set(x.L.map(d=>d.sup))].join(', '),f=t=>t.replaceAll('{원명}',x.c.title).replaceAll('{공급사}',sn);let st='보냄',err='';
      try{const att=[];for(const d of x.L)att.push({filename:fname(d),mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',content:b64(await build(d))});
        let r;try{r=await call({a:'mail',t:T,to,name:MC.mailName||'',replyTo:mails(MC.reply)?.[0]||'',subject:f(S.conf.subj),body:f(S.conf.body),attachments:att})}catch{throw{un:1}}
        if(r.error)throw{code:r.error,message:r.detail}}
      catch(e){st=e.un?'확인 필요':'안 보냄';err=e.un?'보내졌는지 모릅니다. 보낸편지함을 확인하세요.':ERR[e.code]||e.message||'보내지 못했습니다.';why=err;if(e.un||e.code==='quota'||e.code==='login')stop=true}
      x.st=st;if(st==='보냄')n++;const at=Date.now();S.log.unshift({id:at.toString(36)+Math.random().toString(36).slice(2,6),at,n:x.n,to:x.to,f:x.L.map(fname),st,err});if(st==='보냄')for(const d of x.L)S.docs[d.id]={...S.docs[d.id],sent:{at,to:x.to}};save();rows()}
    run=false;$('#mx').textContent='닫기';$('#mp').textContent=`${n}통을 보냈습니다.${why?' '+why:''}`;$('#mp').className=why?'r':'';rows()};
  g.showModal()}

/* ---- 엑셀 ---- */
const HD=['원명','공급사','구분','프로그램','3세','4세','5세','6세','7세','단위','가격','시작일','종료일','작성일','주문일','특약사항','기타사항','등록번호','대표자','주소','연락처','메일'];
function sheet(L){const A=[HD];for(const d of L)(d.pr.length?d.pr:[{g:'',n:'',a:[],u:'인당',p:''}]).forEach((p,i)=>A.push([d.n,d.sup,p.g||'',p.n,...AG.map(a=>p.a.includes(a)?'O':''),p.u||'',p.p,...(i?Array(11).fill(''):[d.s,d.e,d.d,d.od,d.sp,d.et,d.c.no,d.c.ceo,d.c.addr,d.c.tel,d.c.mail])]));
  const w=XLSX.utils.aoa_to_sheet(A);w['!cols']=[20,11,9,30,5,5,5,5,5,7,11,12,12,12,8,40,40,14,10,34,15,26].map(wch=>({wch}));w['!autofilter']={ref:`A1:V${A.length}`};
  const h=XLSX.utils.aoa_to_sheet([['쓰는 방법'],['한 줄에 프로그램 하나씩 적습니다. 프로그램이 5개면 같은 원명으로 5줄을 적습니다.'],['원명과 공급사가 같으면 계약서 한 장으로 묶입니다. 원명을 비우면 바로 윗줄과 같은 원으로 봅니다.'],['대상 연령 칸에는 O를 적습니다. 아무 글자나 적어도 됩니다.'],['시작일부터 메일까지는 그 원의 첫 줄에만 적으면 됩니다. 비워 두면 사이트에 있는 내용을 그대로 씁니다.'],['특약사항과 기타사항은 칸 안에서 Alt+Enter로 줄을 바꿀 수 있습니다.'],['공급사: '+Object.keys(FORM).join(', ')]]);h['!cols']=[{wch:100}];
  const b=XLSX.utils.book_new();XLSX.utils.book_append_sheet(b,w,'계약서');XLSX.utils.book_append_sheet(b,h,'쓰는 방법');give(`계약서_입력양식_${iso(new Date)}.xlsx`,XLSX.write(b,{type:'array',bookType:'xlsx'}))}
const xd=v=>{if(typeof v==='number'&&v>3e4&&v<8e4){const d=XLSX.SSF.parse_date_code(v);return`${d.y}-${pad(d.m)}-${pad(d.d)}`}const m=/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/.exec(String(v||''));return m?`${m[1]}-${pad(m[2])}-${pad(m[3])}`:''};
const num=v=>{if(typeof v==='number')return v;const s=String(v??'').trim(),n=s.replace(/[,\s원￦₩]|인당/g,'');return/^\d+$/.test(n)?+n:s};
const who=n=>{const k=sq(n);return Object.keys({...CL,...S.ov}).find(x=>sq(x)===k)||Object.values(CL).find(c=>sq(c.title)===k)?.name||''};
const supOf=n=>Object.keys(FORM).find(s=>sq(s)===sq(n))||'';
function readList(ws){const A=XLSX.utils.sheet_to_json(ws,{header:1,defval:'',raw:true}),h=A.findIndex(r=>r.some(c=>sq(c)==='원명')&&r.some(c=>/^프로그램/.test(sq(c))));if(h<0)return null;
  const H=A[h].map(sq),at=(r,k)=>{const i=H.findIndex(x=>x===k||(k==='프로그램'&&/^프로그램/.test(x)));return i<0?'':r[i]??''},t=(r,k)=>clean(at(r,k)).trim(),O=[];let last='';
  for(const r of A.slice(h+1)){if(!r.some(c=>String(c).trim()))continue;const n=t(r,'원명')||last;if(!n)continue;const prev=O.at(-1),s0=t(r,'공급사')||(t(r,'원명')&&sq(n)!==sq(last)?'':prev?.s0||'');last=n;
    let g=O.find(x=>sq(x.n)===sq(n)&&sq(x.s0)===sq(s0));if(!g)O.push(g={n,s0,pr:[],o:{},c:{}});
    if(t(r,'프로그램'))g.pr.push({g:t(r,'구분'),n:t(r,'프로그램'),a:AG.filter(a=>t(r,a+'세')),u:H.includes('단위')?t(r,'단위'):'인당',p:num(at(r,'가격'))});
    for(const[k,f]of[['시작일','s'],['종료일','e'],['작성일','d']]){const v=xd(at(r,k));if(v)g.o[f]||=v}for(const[k,f]of[['주문일','od'],['특약사항','sp'],['기타사항','et']])if(t(r,k))g.o[f]||=t(r,k);
    for(const[k,f]of[['등록번호','no'],['대표자','ceo'],['주소','addr'],['연락처','tel'],['메일','mail']])if(t(r,k))g.c[f]||=t(r,k)}
  return O}
/* 예전에 원마다 한 장씩 쓰던 계약서 엑셀 */
function readOld(ws){const A=XLSX.utils.sheet_to_json(ws,{header:1,defval:'',raw:true}),h=A.findIndex(r=>r.some(c=>sq(c)==='품목')&&r.some(c=>sq(c)==='5세'));if(h<0)return null;const H=A[h].map(sq),pi=H.indexOf('품목'),wi=H.findIndex(c=>/상품가|교육비|가격/.test(c)),pr=[],sp=[];let i=h+1,on=false;
  for(;i<A.length&&!A[i].some(c=>/^["“]?갑["”]?$/.test(sq(c)));i++){const r=A[i],n=clean(r[pi]).trim();if(/특기사항|비고/.test(n))on=true;if(on){const v=r.slice(pi+1).map(c=>clean(c).trim()).filter(Boolean).join(' ');if(v)sp.push(v)}else if(n)pr.push({g:'',n,a:AG.filter(a=>String(r[H.indexOf(a+'세')]??'').trim()),u:'인당',p:num(wi<0?'':r[wi])})}
  const B=A.slice(i+1),R=k=>{for(const r of B){const j=r.findIndex((c,x)=>x>pi+2&&k.test(sq(c)));if(j>=0){const v=r.slice(j+1).find(c=>String(c).trim());if(v)return clean(v).replace(/\(인\)/,'').replace(/\s+/g,' ').trim()}}return''};
  const n=R(/^원명$/);if(!n)return null;const L=B.map(r=>r.slice(pi+1,pi+5).join(' ')).join(' '),s0=Object.keys(FORM).find(s=>L.includes(FORM[s].no))||'',P=A.flat().map(String).find(c=>/공급기간/.test(c))||'',D=[...P.matchAll(/(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일/g)].map(m=>`${m[1]}-${pad(m[2])}-${pad(m[3])}`),W=xd(A.flat().map(String).find(c=>/작성일자/.test(c)));
  const o={};if(D[0])o.s=D[0];if(D[1])o.e=D[1];if(W)o.d=W;if(sp.length)o.sp=sp.join('\n');const c={};for(const[k,f]of[[/^원NO$/i,'no'],[/^주소$/,'addr'],[/^대표자$/,'ceo'],[/^TEL/i,'tel'],[/^E-?MAIL$/i,'mail']]){const v=R(k);if(v)c[f]=v}return[{n,s0,pr,o,c}]}
const take=f=>turn(()=>take0(f));
async function take0(files){const before=JSON.stringify(S),bad=[],odd=new Set;let n=0,k=0;say('읽는 중');
  for(const f of files){let hit=false;try{const wb=XLSX.read(await f.arrayBuffer());for(const s of wb.SheetNames){const ws=wb.Sheets[s];if(!ws['!ref'])continue;const L=readList(ws)||readOld(ws);if(!L)continue;hit=true;
      for(const g of L){const nm=who(g.n)||g.n.trim(),base=cli(nm),mine=all().filter(d=>d.n===nm);if(g.s0&&!supOf(g.s0))odd.add(g.s0);let s0=supOf(g.s0);const d=s0?mine.find(d=>d.sup===s0):mine.length===1?mine[0]:mine.find(d=>d.sup===MAIN);s0||=d?.sup||MAIN;
        const cc={};for(const f in g.c)if(sq(g.c[f])!==sq(base[f]))cc[f]=g.c[f];if(!CL[nm]&&!S.ov[nm]){k++;S.ov[nm]={}}if(Object.keys(cc).length)S.ov[nm]={...S.ov[nm],...cc};
        const id=d?.id||nm+'|'+s0,was=S.docs[id]?.del?{}:S.docs[id];S.docs[id]={...was,...g.o,...(g.pr.length?{pr:g.pr}:{}),...(d?{}:{add:true,n:nm,sup:s0,pr:g.pr})};n++}}}catch(e){console.error(e)}if(!hit)bad.push(f.name)}
  save();tab='ct';draw();const t=[n&&`계약서 ${n}장을 넣었습니다`,k&&`새 원 ${k}곳`,odd.size&&`모르는 공급사(${[...odd].join(', ')})는 ${MAIN}로 넣음`,bad.length&&`읽지 못한 파일: ${bad.join(', ')}`].filter(Boolean).join('. ');n?canUndo(t,before):say(t||'넣을 내용이 없습니다')}

/* ---- 화면 ---- */
/* 공급사 로고. 계약서 머리의 그림과 같다 */
const LOGO={"플러스에듀": "<rect width='100' height='100' rx='20' fill='#D9583F'/><g transform='translate(17 17) scale(.66)'><rect x='36' y='4' width='28' height='92' rx='6' fill='#fff'/><rect x='4' y='36' width='92' height='28' rx='6' fill='#fff'/><rect x='36' y='36' width='28' height='28' fill='#F2B8A8'/></g>", "크레스트": "<path d='M50 4 90 16V50C90 74 72 90 50 97 28 90 10 74 10 50V16Z' fill='#1B2A4A'/><path d='M50 13 82 22V50C82 69 68 82 50 88 32 82 18 69 18 50V22Z' fill='none' stroke='#C5A15A' stroke-width='3'/><path d='M30 56 50 38 70 56M30 70 50 52 70 70' fill='none' stroke='#C5A15A' stroke-width='5'/>", "씨엘에듀": "<path d='M66 22A32 32 0 1 0 66 78' fill='none' stroke='#5B3A78' stroke-width='9'/><path d='M60 10V78H94' fill='none' stroke='#B79ACB' stroke-width='9'/>", "더나은에듀": "<rect x='6' y='66' width='22' height='28' rx='3' fill='#F6C68B'/><rect x='39' y='42' width='22' height='52' rx='3' fill='#EE9A3A'/><rect x='72' y='10' width='22' height='84' rx='3' fill='#D9730D'/>", "프레듀": "<path d='M8 8H92V92H8Z' fill='#8C2F45'/><path d='M8 8H50A42 42 0 0 1 50 92H8Z' fill='#C9707F'/><circle cx='50' cy='50' r='15' fill='#fff'/>", "맑은소리교육": "<circle cx='50' cy='50' r='9' fill='#1787A6'/><circle cx='50' cy='50' r='24' fill='none' stroke='#4DB1CB' stroke-width='6'/><circle cx='50' cy='50' r='42' fill='none' stroke='#A6DBE8' stroke-width='6'/>", "파인에듀": "<path d='M50 4 72 36H28Z' fill='#2F5D46'/><path d='M50 24 80 62H20Z' fill='#3F7558'/><path d='M50 46 90 86H10Z' fill='#2F5D46'/><rect x='45' y='86' width='10' height='12' fill='#A98B5D'/>", "에듀브릿지": "<rect width='100' height='100' rx='20' fill='#12305C'/><g transform='translate(17 17) scale(.66)'><path d='M4 72H96' stroke='#fff' stroke-width='8'/><path d='M12 72A38 42 0 0 1 88 72' fill='none' stroke='#fff' stroke-width='7'/><path d='M31 72V39M50 72V31M69 72V39' stroke='#8FC0FF' stroke-width='5'/></g>"},logo=n=>LOGO[n]?`<svg class="lg" viewBox="0 0 100 100" aria-hidden="true">${LOGO[n]}</svg>`:'';
const rowsNow=()=>all().filter(d=>(!find||sq(d.n+d.c.title+d.pr.map(p=>p.n).join()).toLowerCase().includes(sq(find).toLowerCase()))&&(!fs||d.sup===fs)&&(!fst||(fst==='need'?lack(d).length:fst==='sent'?d.sent:fst==='nomail'?!mails(d.c.mail):fst==='sp'?d.sp||d.et:!lack(d).length&&!d.sent)));
const opt=(L,v)=>L.map(([a,b])=>`<option value="${esc(a)}"${a===v?' selected':''}>${esc(b)}</option>`).join('');
const when=t=>{const d=new Date(t);return`${d.getMonth()+1}.${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`};
function draw(){document.querySelectorAll('#tabs button').forEach(b=>b.setAttribute('aria-selected',b.dataset.t===tab));({ct:vCt,cl:vCl,sp:vSp,lg:vLg})[tab]()}
function body(){const R=rowsNow(),ids=new Set(R.map(d=>d.id));for(const i of sel)if(!ids.has(i))sel.delete(i);
  $('#ct tbody').innerHTML=R.map(d=>{const l=lack(d);return`<tr data-id="${esc(d.id)}"${sel.has(d.id)?' class="on"':''}><td><input type="checkbox" data-pick aria-label="${esc(d.n)} 선택"${sel.has(d.id)?' checked':''}></td><td><button class="lk" data-open>${esc(d.n)}</button></td><td class="x"><div class="sl0">${logo(d.sup)}<select class="ed" data-f="sup" aria-label="공급사">${opt(Object.keys(FORM).map(x=>[x,x]),d.sup)}</select></div></td><td class="pg" title="${esc(d.pr.map(p=>p.n).join('\n'))}">${d.pr.length?`<b>${d.pr.length}</b>&nbsp; ${esc(d.pr.map(p=>p.n).join(', '))}`:'<span class="tag">프로그램 없음</span>'}</td><td class="x"><textarea class="ed" rows="1" data-f="sp" placeholder="특약사항" aria-label="${esc(d.n)} 특약사항">${esc(d.sp)}</textarea></td><td class="x"><textarea class="ed" rows="1" data-f="et" placeholder="기타사항" aria-label="${esc(d.n)} 기타사항">${esc(d.et)}</textarea></td><td class="x"><input class="ed${d.c.mail&&!mails(d.c.mail)?' bad':''}" data-m value="${esc(d.c.mail)}" placeholder="메일 주소" aria-label="${esc(d.n)} 메일" style="min-width:170px"></td><td>${d.sent?`<span class="tag ok">${when(d.sent.at)} 보냄</span>`:l.length?`<span class="tag" title="${l.join(', ')} 확인">${l[0]}${l.length>1?` 외 ${l.length-1}`:''} 확인</span>`:'<span class="tag no">준비됨</span>'}</td><td><button class="btn s pri" data-send aria-label="${esc(d.n)} ${esc(d.sup)} 계약서 전송">전송</button></td></tr>`}).join('')||`<tr><td class="none" colspan="9">찾는 계약서가 없습니다</td></tr>`;
  $('#al').checked=R.length>0&&R.every(d=>sel.has(d.id));const n=sel.size,A=all();document.querySelectorAll('[data-n]').forEach(b=>{b.disabled=!n;b.textContent=b.dataset.n.replace('#',n?` ${n}장`:'')});
  $('#stt').innerHTML=[['원',new Set(A.map(d=>d.n)).size],['계약서',A.length],['준비됨',A.filter(d=>!lack(d).length).length],['확인할 것',A.filter(d=>lack(d).length).length],['보냄',A.filter(d=>d.sent).length]].map(([a,b],i)=>`<div class="stat${i===2?' hl':''}"><span>${a}</span><b>${b}</b></div>`).join('')}
function vCt(){const c=S.conf;
  $('#pn').innerHTML=`<div class="card"><div class="ch"><div><h3>${c.s.slice(0,4)}년 계약서</h3><p>원 이름을 누르면 내용을 고치면서 계약서를 바로 볼 수 있습니다</p></div><div class="acts"><button class="btn" data-a="new">계약서 추가</button><button class="btn" data-a="xl">엑셀 양식 받기</button></div></div>
  <div class="set"><label>계약 시작<input class="in" type="date" data-c="s" value="${c.s}"></label><label>끝<input class="in" type="date" data-c="e" value="${c.e}"></label><label>작성일<input class="in" type="date" data-c="d" value="${c.d}"></label><span style="color:var(--ink3)">따로 정하지 않은 모든 계약서에 들어갑니다</span></div>
  <div class="stats" id="stt"></div>
  <div class="bar"><input class="in" id="q" type="search" placeholder="원, 프로그램 찾기" value="${esc(find)}" aria-label="찾기"><select class="in" id="fs" aria-label="공급사">${opt([['','모든 공급사'],...Object.keys(FORM).map(x=>[x,x])],fs)}</select><select class="in" id="ft" aria-label="상태">${opt([['','모든 상태'],['ok','준비됨'],['need','확인할 것'],['sp','특약·기타 있음'],['nomail','메일 주소 없음'],['sent','보냄']],fst)}</select><i></i><button class="btn s" data-a="many" data-n="한번에 넣기#"></button><button class="btn s" data-a="word" data-n="워드 받기#"></button><button class="btn s" data-a="print" data-n="인쇄#"></button><button class="btn s pri" data-a="mail" data-n="메일 보내기#"></button></div>
  <div class="tw"><table class="t" id="ct"><thead><tr><th><input type="checkbox" id="al" aria-label="모두 선택"></th><th>원</th><th>공급사</th><th>프로그램</th><th>특약사항</th><th>기타사항</th><th>메일</th><th>상태</th><th>전송</th></tr></thead><tbody></tbody></table></div></div>`;body()}
const CF=[['title','계약서에 넣을 원명'],['no','등록번호'],['ceo','대표자'],['addr','주소'],['tel','연락처'],['mail','메일']];
function vCl(){const N=[...new Set([...Object.keys(CL),...Object.keys(S.ov)])].sort((a,b)=>a.localeCompare(b,'ko')).filter(n=>!find||sq(n).includes(sq(find)));
  $('#pn').innerHTML=`<div class="card"><div class="ch"><div><h3>거래원 ${N.length}곳</h3><p>거래명세서 사이트의 거래원 명단입니다. 여기서 고치면 계약서에만 반영되고 거래명세서 사이트는 바뀌지 않습니다</p></div></div><div class="bar"><input class="in" id="q" type="search" placeholder="원 찾기" value="${esc(find)}" aria-label="찾기"></div><div class="tw"><table class="t"><thead><tr><th>원</th>${CF.map(f=>`<th>${f[1]}</th>`).join('')}</tr></thead><tbody>${N.map(n=>{const c=cli(n);return`<tr data-n0="${esc(n)}"><td><b>${esc(n)}</b></td>${CF.map(([k,l])=>`<td class="x"><input class="ed" data-k="${k}" value="${esc(c[k])}" placeholder="${l}" aria-label="${esc(n)} ${l}" style="min-width:${k==='addr'?270:k==='mail'?190:110}px"></td>`).join('')}</tr>`}).join('')||'<tr><td class="none" colspan="7">찾는 원이 없습니다</td></tr>'}</tbody></table></div></div>`}
function vSp(){$('#pn').innerHTML=`<div class="card"><div class="ch"><div><h3>공급사</h3><p>여기 적은 내용이 그 회사의 모든 계약서에 들어갑니다. 도장과 디자인은 서식에 들어 있습니다</p></div></div><div class="sg">${Object.keys(FORM).map(n=>{const s=sup(n);return`<div data-s="${esc(n)}"><h4>${logo(n)}${esc(n)}</h4>${[['ceo','대표자'],['no','사업자번호'],['addr','주소'],['tel','연락처'],['mail','메일'],['bank','계좌번호']].map(([k,l])=>`<label>${l}<input class="in" data-k="${k}" value="${esc(s[k])}"></label>`).join('')}${s.note?`<p>${esc(s.note)}</p>`:''}</div>`}).join('')}</div></div>`}
function vLg(){$('#pn').innerHTML=`<div class="card"><div class="ch"><div><h3>보낸 내역</h3><p>이 사이트에서 보낸 계약서 메일입니다. 누가 보냈든 모두 나옵니다</p></div></div><div class="tw"><table class="t"><thead><tr><th>보낸 때</th><th>원</th><th>받는 주소</th><th>파일</th><th>결과</th></tr></thead><tbody>${S.log.map(l=>`<tr><td>${when(l.at)}</td><td>${esc(l.n)}</td><td>${esc(l.to)}</td><td>${esc(l.f.join(', '))}</td><td><span class="tag ${l.st==='보냄'?'ok':'bad'}">${l.st}</span> ${esc(l.err)}</td></tr>`).join('')||'<tr><td class="none" colspan="5">아직 보낸 메일이 없습니다</td></tr>'}</tbody></table></div></div>`}

/* ---- 계약서 한 장 고치기 ---- */
let pt;const preview=()=>{clearTimeout(pt);pt=setTimeout(async()=>{const id=cur,d=one(id),b=$('.pv>div');if(!d||!b)return;const e=document.createElement('div');try{await show(d,e);if(cur===id){const y=b.scrollTop;b.replaceChildren(...e.childNodes);b.scrollTop=y}}catch(x){console.error(x);b.textContent='미리보기를 만들지 못했습니다'}},250)};
function prow(p,i){return`<tr data-i="${i}"><td style="width:76px"><input class="in" data-p="g" value="${esc(p.g)}" aria-label="구분"></td><td><input class="in" data-p="n" list="dl" value="${esc(p.n)}" placeholder="프로그램 이름" aria-label="프로그램"></td><td style="width:170px"><div class="ag">${AG.map(a=>`<button type="button" data-g="${a}" aria-pressed="${p.a.includes(a)}" aria-label="${a}세">${a}</button>`).join('')}</div></td><td style="width:78px"><select class="in" data-p="u" aria-label="단위">${opt([['인당','인당'],['월','월'],['회당','회당'],['','없음'],...(p.u&&!['인당','월','회당'].includes(p.u)?[[p.u,p.u]]:[])],p.u||'')}</select></td><td style="width:104px"><input class="in pr" data-p="p" inputmode="numeric" value="${typeof p.p==='number'?won(p.p):esc(p.p)}" placeholder="가격" aria-label="가격"></td><td style="width:32px"><button class="del" data-x aria-label="프로그램 지우기">✕</button></td></tr>`}
const chips=()=>S.ph.map((x,i)=>`<span><button type="button" data-ph="${i}">${esc(x)}</button><button type="button" class="x" data-px="${i}" aria-label="문구 지우기">✕</button></span>`).join('');
function open_(id){cur=id;const d=one(id);if(!d)return close_();const L=rowsNow(),i=L.findIndex(x=>x.id===id);
  $('#dlg').innerHTML=`<div class="dh"><h3>${esc(d.n)} <span class="tag ok">${logo(d.sup)}${esc(d.sup)}</span></h3><button class="btn s" data-e="prev"${i>0?'':' disabled'}>이전</button><button class="btn s" data-e="next"${i>=0&&i<L.length-1?'':' disabled'}>다음</button><button class="btn s red" data-e="del">지우기</button><button class="btn s" data-e="word">워드 받기</button><button class="btn s" data-e="print">인쇄</button><button class="btn s pri" data-e="mail">메일 보내기</button><button class="btn s" data-e="close">닫기</button></div>
  <div class="ed2"><div class="fm"><h4>계약</h4><div class="g3"><label>공급사<select class="in" data-d="sup">${opt(Object.keys(FORM).map(x=>[x,x]),d.sup)}</select></label><label>시작<input class="in" type="date" data-d="s" value="${d.s}"></label><label>끝<input class="in" type="date" data-d="e" value="${d.e}"></label><label>작성일<input class="in" type="date" data-d="d" value="${d.d}"></label><label>매월 주문일<input class="in" data-d="od" value="${esc(d.od)}" placeholder="비우면 빈칸"></label></div>
  <h4>프로그램<i></i><button class="btn s" data-e="addp">프로그램 추가</button></h4><div class="ptw"><table class="pt"><thead><tr><th>구분</th><th>프로그램</th><th>대상 연령</th><th>단위</th><th>가격(원)</th><th></th></tr></thead><tbody>${d.pr.map(prow).join('')}</tbody></table></div>
  <h4>특약사항<i></i><button class="btn s" data-e="keep">자주 쓰는 문구로 저장</button></h4><textarea class="in" data-d="sp" aria-label="특약사항">${esc(d.sp)}</textarea><div class="chips" id="ph">${chips()}</div>
  <h4>기타사항</h4><textarea class="in" data-d="et" aria-label="기타사항">${esc(d.et)}</textarea>
  <h4>공급받는 원</h4><div class="g3">${CF.map(([k,l])=>`<label${k==='addr'?' class="w2"':''}>${l}<input class="in" data-k="${k}" value="${esc(d.c[k])}"></label>`).join('')}</div></div>
  <div class="pv"><div tabindex="0" aria-label="계약서 미리보기"></div></div></div>`;$('#bg').hidden=false;document.body.style.overflow='hidden';preview()}
function close_(){cur=null;$('#bg').hidden=true;document.body.style.overflow='';draw()}
const prs=()=>JSON.parse(JSON.stringify(one(cur).pr)),setP=(P,re)=>{put(cur,{pr:P});if(re)$('.pt tbody').innerHTML=P.map(prow).join('');preview()};
const addT=(a,b)=>a?(a.split('\n').includes(b)?a:a+'\n'+b):b;
$('#dlg').addEventListener('input',e=>{const t=e.target,k=t.dataset;if(k.d&&k.d!=='sup'){put(cur,{[k.d]:t.value});preview()}else if(k.k){const n=one(cur).n;S.ov[n]={...S.ov[n],[k.k]:t.value};save();preview()}else if(k.p){const P=prs(),r=P[t.closest('tr').dataset.i];r[k.p]=k.p==='p'?num(t.value):t.value;setP(P)}});
$('#dlg').addEventListener('change',e=>{const t=e.target;if(t.dataset.d==='sup'){put(cur,{sup:t.value});open_(cur)}else if(t.dataset.p==='n'){const P=prs(),r=P[t.closest('tr').dataset.i];if(r.p===''){const h=Object.values(CL).flatMap(c=>c.items).find(i=>i.item===r.n&&i.price);if(h){r.p=h.price;r.u=PER(r.n,h.price);setP(P,1)}}}else if(t.dataset.p==='p')setP(prs(),1)});
$('#dlg').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const k=b.dataset,d=one(cur);
  if(k.g){const P=prs(),r=P[b.closest('tr').dataset.i],a=+k.g;r.a=r.a.includes(a)?r.a.filter(x=>x!==a):[...r.a,a].sort();b.setAttribute('aria-pressed',r.a.includes(a));return setP(P)}
  if('x'in k){const P=prs();P.splice(b.closest('tr').dataset.i,1);return setP(P,1)}
  if(k.ph){const v=addT(d.sp,S.ph[k.ph]);put(cur,{sp:v});$('[data-d=sp]').value=v;return preview()}
  if(k.px){S.ph.splice(k.px,1);save();$('#ph').innerHTML=chips();return}
  const mv=n=>{const L=rowsNow(),x=L[L.findIndex(x=>x.id===cur)+n];if(x)open_(x.id)};
  ({close:close_,prev:()=>mv(-1),next:()=>mv(1),word:()=>word([d]),print:()=>print_([d]),mail:()=>mailBox([d]),addp:()=>{setP([...prs(),{g:'',n:'',a:[],u:'인당',p:''}],1);$('.pt tr:last-child [data-p=n]').focus()},
    keep:()=>{const v=d.sp.trim();if(!v)return say('특약사항을 먼저 적어 주세요');for(const l of v.split('\n').map(x=>x.trim()).filter(Boolean))if(!S.ph.includes(l))S.ph.push(l);save();$('#ph').innerHTML=chips();say('다음부터 눌러서 넣을 수 있습니다')},
    del:()=>{const was=JSON.stringify(S);S.docs[cur]={del:true};save();close_();canUndo(`${d.n} ${d.sup} 계약서를 지웠습니다`,was)}})[k.e]?.()});
$('#bg').addEventListener('mousedown',e=>{if(e.target.id==='bg')close_()});
addEventListener('keydown',e=>{if(e.key==='Escape'&&cur&&!$('#dg').open)close_()});

/* ---- 표에서 바로 고치기 ---- */
$('#tabs').onclick=e=>{const t=e.target.dataset.t;if(t){tab=t;find='';draw()}};
$('#pn').addEventListener('input',e=>{const t=e.target,k=t.dataset;if(t.id==='q'){find=t.value;if(tab==='ct')body();else{vCl();const q=$('#q');q.focus();q.setSelectionRange(find.length,find.length)}}else if(k.f==='sp'||k.f==='et')put(t.closest('tr').dataset.id,{[k.f]:t.value})});
$('#pn').addEventListener('change',e=>{const t=e.target,k=t.dataset,tr=t.closest('tr');
  if(t.id==='al'){rowsNow().forEach(d=>t.checked?sel.add(d.id):sel.delete(d.id));body()}else if('pick'in k){t.checked?sel.add(tr.dataset.id):sel.delete(tr.dataset.id);body()}
  else if(t.id==='fs'){fs=t.value;body()}else if(t.id==='ft'){fst=t.value;body()}else if(k.f==='sup'){put(tr.dataset.id,{sup:t.value});body()}
  else if('m'in k){const n=one(tr.dataset.id).n;S.ov[n]={...S.ov[n],mail:t.value.trim()};save();body()}else if(k.c){if(!t.value)return vCt();S.conf[k.c]=t.value;save();vCt()}
  else if(k.k&&tr){const n=tr.dataset.n0;S.ov[n]={...S.ov[n],[k.k]:t.value.trim()};save()}else if(k.k){const n=t.closest('[data-s]').dataset.s;S.sup[n]={...S.sup[n],[k.k]:t.value.trim()};save();say(`${n} 계약서에 모두 반영했습니다`)}});
$('#pn').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if('open'in b.dataset)return open_(b.closest('tr').dataset.id);if('send'in b.dataset)return mailBox([one(b.closest('tr').dataset.id)]);const L=all().filter(d=>sel.has(d.id));
  ({xl:()=>sheet(L.length?L:all()),word:()=>word(L),print:()=>print_(L),mail:()=>mailBox(L),many:()=>many(L),new:add})[b.dataset.a]?.()});
function add(){const g=$('#dg');g.innerHTML=`<h3>계약서 추가</h3><p>명단에 없는 원 이름을 적으면 새 원으로 넣습니다.</p><label class="fl">원 이름<input class="in" id="an" list="nl"></label><datalist id="nl">${Object.keys(CL).map(n=>`<option value="${esc(n)}">`).join('')}</datalist><label class="fl">공급사<select class="in" id="as">${opt(Object.keys(FORM).map(x=>[x,x]),MAIN)}</select></label><div class="ba"><button class="btn" id="ax">취소</button><button class="btn pri" id="ao">추가</button></div>`;
  $('#ax').onclick=()=>g.close();$('#ao').onclick=()=>{const v=$('#an').value.trim(),s=$('#as').value;if(!v)return $('#an').focus();const n=who(v)||v,h=all().find(d=>d.n===n&&d.sup===s);g.close();if(h){say('이미 있는 계약서를 열었습니다');return open_(h.id)}if(!CL[n]&&!S.ov[n])S.ov[n]={};let id=n+'|'+s;if(all().some(d=>d.id===id))id+='|'+Date.now().toString(36);S.docs[id]={add:true,n,sup:s,pr:[]};save();draw();open_(id)};g.showModal();$('#an').focus()}
function many(L){const g=$('#dg');g.innerHTML=`<h3>계약서 ${L.length}장에 한번에 넣기</h3><p>적은 칸만 들어갑니다. 비운 칸은 그대로 둡니다.</p><label class="fl">특약사항<textarea class="in" id="b1" rows="3"></textarea></label><label class="fl">기타사항<textarea class="in" id="b2" rows="3"></textarea></label><label class="chk"><input type="checkbox" id="b3"> 원래 있던 내용을 지우고 바꾸기</label><div class="ba"><button class="btn" id="ax">취소</button><button class="btn pri" id="ao">넣기</button></div>`;
  $('#ax').onclick=()=>g.close();$('#ao').onclick=()=>{const a=$('#b1').value.trim(),b=$('#b2').value.trim(),r=$('#b3').checked,was=JSON.stringify(S);if(!a&&!b)return $('#b1').focus();const mix=(o,v)=>r?v:v.split('\n').reduce(addT,o);for(const d of L)S.docs[d.id]={...S.docs[d.id],...(a?{sp:mix(d.sp,a)}:{}),...(b?{et:mix(d.et,b)}:{})};save();g.close();body();canUndo(`계약서 ${L.length}장에 넣었습니다`,was)};g.showModal()}
$('#ub').onclick=()=>{if(undo){S=unflat(apply(flat(S),undo));undo=null;save();draw()}$('#un').hidden=true;say('되돌렸습니다')};$('#uc').onclick=()=>{$('#un').hidden=true;undo=null};
$('#f1').onchange=e=>{const f=[...e.target.files];e.target.value='';if(f.length)take(f)};
const hasF=e=>[...e.dataTransfer?.types||[]].includes('Files');
addEventListener('dragover',e=>{if(hasF(e)){e.preventDefault();document.body.classList.add('fdrop')}});addEventListener('dragleave',e=>{if(!e.relatedTarget)document.body.classList.remove('fdrop')});
addEventListener('drop',e=>{if(!hasF(e))return;e.preventDefault();document.body.classList.remove('fdrop');if(!$('#app').hidden)take([...e.dataTransfer.files])});
