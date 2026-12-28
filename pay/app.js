'use strict';
/* 급여 자료는 이 파일에 넣지 않는다. 모두 쓰는 사람의 브라우저(localStorage)에만 있다. */
const API='https://script.google.com/macros/s/AKfycby2YEFs2tESf3DOzPPQ2CDfHdTVZM4LA65YCOv3oxIv8CDyq1oOaoSbDZ3bqMTr6sm6/exec';
const KEY='edu-pay-1',CO='플러스에듀',TAX=.033,SAN=.0035,GR=['강사','직원','영어','원어민'];
const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const won=n=>Math.round(+(+n||0).toFixed(4)).toLocaleString('ko-KR'),isMail=s=>/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(s||'');
const blank=()=>({teachers:{},months:{},conf:{name:'플러스에듀',reply:'',auto:false}});
let sel=new Set(),S=blank(),tab='pay',ym='',find='',tfind='',open_='',busy=false,undo=null;
const load=()=>{try{const v=JSON.parse(localStorage.getItem(KEY));if(v?.months)S={...blank(),...v,conf:{...blank().conf,...v.conf}}}catch{}};
const save=note=>{const j=JSON.stringify(S);try{localStorage.setItem(KEY,j)}catch{say('저장하지 못했습니다. 브라우저의 시크릿 창이 아닌지 확인하세요.')}const now=JSON.parse(j);if(note)log([note]);else log(diff(PREV,now));PREV=now};

/* ---- 작업 기록: 저장할 때마다 바뀐 곳을 찾아 남긴다 ---- */
const LK='edu-pay-log';let PREV=blank();
const logs=()=>{try{const v=JSON.parse(localStorage.getItem(LK));return Array.isArray(v)?v:[]}catch{return[]}};
function log(E){if(!E.length)return;const L=logs(),at=Date.now();
  for(const e of E){const o=e.id&&L.slice(-30).reverse().find(x=>x.id===e.id&&at-x.at<6e5);
    /* 한 칸을 이어서 고치면 한 줄로 모은다 */
    if(o){o.to=e.to;o.at=at;L.splice(L.indexOf(o),1);if(o.from!==o.to)L.push(o)}else L.push({at,...e})}
  try{localStorage.setItem(LK,JSON.stringify(L.slice(-1000)))}catch{}
  if(tab==='adm'&&inn)draw()}
const dot=d=>d?d.split('-').map(Number).join('.'):'';
const LB={n:'성명',rc:'시간당',rj:'잼플/영어',hj:'잼플 시간',other:'기타수수료',qc:'창의 횟수',base:'기본급',tax:'세금',memo:'비고',email:'메일 주소',phone:'전화번호',acct:'계좌번호',dept:'부서',pos:'직위',g:'구분'};
function diff(a,b){
  const E=[],str=v=>v==null?'':String(v),TA=a.teachers,TB=b.teachers,gone=Object.keys(TA).filter(n=>!TB[n]),came=Object.keys(TB).filter(n=>!TA[n]),ren=gone.length===1&&came.length===1&&tab==='tch';
  if(ren)E.push({k:'수정',w:came[0],x:'선생님 성명',from:gone[0],to:came[0]});else if(tab==='tch'){came.forEach(n=>E.push({k:'수정',w:n,x:'선생님 명단에 추가'}));gone.forEach(n=>E.push({k:'수정',w:n,x:'선생님 명단에서 지움'}))}
  for(const n in TB)if(TA[n])for(const f of['g','email','phone','acct','dept','pos'])if(str(TA[n][f])!==str(TB[n][f])&&!(f==='g'&&tab!=='tch'))E.push({k:'수정',w:n,x:LB[f],from:str(TA[n][f]),to:str(TB[n][f]),id:`t|${n}|${f}`});
  for(const m of new Set([...Object.keys(a.months),...Object.keys(b.months)])){const da=a.months[m]?.done,db=b.months[m]?.done;if(da!==db)E.push({k:'수정',m,x:db?`정산 완료 (입금일 ${dot(db)})`:'정산 완료 취소'});const A=a.months[m]?.rows||[],B=b.months[m]?.rows||[];let P;
    if(A.length===B.length)P=B.map((r,i)=>[A[i],r]);else{P=B.map(r=>[A.find(q=>q.n===r.n),r]);for(const q of A)if(!B.some(r=>r.n===q.n))E.push({k:'수정',m,w:q.n,x:'줄 지움'})}
    P.forEach(([p,r])=>{const w=r.n||'이름 없음';if(!p)return E.push({k:'수정',m,w,x:r.direct?'명세서 직접 쓰기 시작':'줄 추가'});
      if(p.n!==r.n){if(!ren)E.push({k:'수정',m,w,x:'성명',from:p.n,to:r.n});return}
      if(r.sent&&JSON.stringify(p.sent)!==JSON.stringify(r.sent))E.push({k:'메일',m,w,x:r.sent.st==='?'?`${r.sent.to} 보냈는지 확인 필요`:`${r.sent.to} 보냄 (${won(r.sent.total)}원)`});
      if(r.st&&JSON.stringify(p.st)!==JSON.stringify(r.st))E.push({k:'메일',m,w,x:r.st.st==='?'?`정산서 ${r.st.to} 보냈는지 확인 필요`:`정산서 ${r.st.to} 보냄 (${won(r.st.total)}원)`});
      if(r.tx&&JSON.stringify(p.tx)!==JSON.stringify(r.tx))E.push({k:'문자',m,w,x:r.tx.st==='?'?`${r.tx.to} 보냈는지 확인 필요`:`입금 문자 ${r.tx.to} 보냄`});
      const l=q=>q.lines?q.lines.map(z=>`${z.t} ${z.a}`.trim()).join(', '):'',L=l(p)!==l(r);if(L)E.push({k:'수정',m,w,x:'명세서 내역',from:l(p),to:l(r),id:`${m}|${w}|lines`});
      for(const f of['rc','rj','hj','other','qc','base','tax','memo'])if(str(p[f])!==str(r[f])&&!(L&&r.direct&&f!=='tax'&&f!=='memo'))E.push({k:'수정',m,w,x:LB[f],from:str(p[f]),to:str(r[f]),id:`${m}|${w}|${f}`})})}
  if(JSON.stringify(a.conf)!==JSON.stringify(b.conf))E.push({k:'수정',x:'메일 보내기 설정 바꿈'});return E}

/* ---- 들어오기 비밀번호: 이 브라우저에만 저장된다 ---- */
const AK='edu-pay-auth',DEF={s:'edu-pay',h:'52b19714a9e4e2e4c25b8de570c4ed5d10742b59dcbc7ba3633e774d8476ef90'};let inn=false;
const auth=()=>{try{const v=JSON.parse(localStorage.getItem(AK));return v?.h?v:DEF}catch{return DEF}};
const hash=async(p,s)=>{const e=new TextEncoder(),k=await crypto.subtle.importKey('raw',e.encode(p),'PBKDF2',false,['deriveBits']);return[...new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:e.encode(s),iterations:150000},k,256))].map(b=>b.toString(16).padStart(2,'0')).join('')};
const pass=async p=>{const a=auth();return await hash(p,a.s)===a.h};
function enter(){inn=true;try{sessionStorage.setItem('payIn',auth().h)}catch{}$('#gate').hidden=true;$('#app').hidden=false;draw()}
function lock(){inn=false;try{sessionStorage.removeItem('payIn')}catch{}location.reload()}
let mt;const say=t=>{const m=$('#msg');m.textContent=t;m.hidden=false;clearTimeout(mt);mt=setTimeout(()=>m.hidden=true,4500)};
const canUndo=t=>{$('#msg').hidden=true;$('#un span').textContent=t;$('#un').hidden=false};

/* ---- 계산 ---- */
/* 칸에는 숫자나 "22500*12+30000*10" 같은 식을 적을 수 있다 */
function calc(x){
  if(typeof x==='number')return x;const s=String(x??'').replace(/[,\s원=]/g,'').replace(/[×xX]/g,'*');if(!s)return 0;
  if(!/^[\d.+\-*/()%]+$/.test(s))return NaN;let i=0;
  const f=()=>{if(s[i]==='-'){i++;return -f()}if(s[i]==='+'){i++;return f()}let v;if(s[i]==='('){i++;v=e();if(s[i++]!==')')return NaN}else{const m=/^\d*\.?\d+|^\d+\.?/.exec(s.slice(i));if(!m)return NaN;i+=m[0].length;v=+m[0]}if(s[i]==='%'){i++;v/=100}return v};
  const t=()=>{let v=f();while(s[i]==='*'||s[i]==='/'){const o=s[i++],w=f();v=o==='*'?v*w:v/w}return v};
  const e=()=>{let v=t();while(s[i]==='+'||s[i]==='-'){const o=s[i++],w=t();v=o==='+'?v+w:v-w}return v};
  const v=e();return i===s.length&&isFinite(v)?v:NaN}
const N=x=>calc(x)||0;
const pay=r=>N(r.base)+N(r.rj)*N(r.hj)+N(r.rc)*N(r.qc)+N(r.other);
const fixed=r=>r.tax!==''&&r.tax!=null,taxOf=r=>fixed(r)?N(r.tax):pay(r)*TAX,sanOf=r=>pay(r)*SAN,net=r=>pay(r)-taxOf(r)-sanOf(r);
const fmt=x=>{if(x===''||x==null)return'';return typeof x==='number'||/^\d+(\.\d+)?$/.test(x)?(+x).toLocaleString('ko-KR',{maximumFractionDigits:4}):x};
const clean=v=>{const s=v.trim();if(!s)return'';const p=s.replace(/,/g,'');return/^\d+(\.\d+)?$/.test(p)?+p:s};
/* 명세서에 들어갈 줄: 직접 적은 것이 없으면 수당명세서 숫자로 만든다 */
function auto(r){
  const L=[],w=GR.indexOf(r.g)>1?'수업':'창의';
  if(N(r.base))L.push({t:'기본급',a:r.base});
  if(N(r.rj)*N(r.hj))L.push({t:`잼플 ${fmt(r.hj)}시간`,a:`${r.rj}*${r.hj}`});
  if(N(r.rc)*N(r.qc))L.push({t:`${w} ${fmt(r.qc)}회`,a:`${r.rc}*${r.qc}`});
  if(N(r.other)){const s=String(r.other).replace(/[\s,=]/g,'');
    if(/^[\d.*+]+$/.test(s))for(const p of s.split('+').filter(Boolean)){const m=/^([\d.]+)\*([\d.]+)$/.exec(p);L.push(m?{t:`기타 ${fmt(+m[1])} × ${m[2]}`,a:p}:{t:'기타수수료',a:+p||p})}
    else L.push({t:'기타수수료',a:r.other})}
  return L}
const lines=r=>r.lines||auto(r),lsum=r=>lines(r).reduce((t,l)=>t+N(l.a),0),match=r=>Math.abs(lsum(r)-pay(r))<1;
/* 직접 쓴 명세서(direct)는 내역 합계가 그대로 수당이 된다 */
const sync=r=>{if(!r.direct)return;r.base=r.rj=r.hj=r.rc=r.qc='';const A=(r.lines||[]).map(l=>String(l.a).replace(/[\s,=원]/g,'')).filter(Boolean);r.other=A.length<2?(A.length?clean(A[0]):''):A.every(a=>/^[\d.*+]+$/.test(a))?A.join('+'):lsum(r)};
const rows=(k=ym)=>S.months[k]?.rows||[],payable=k=>rows(k).filter(r=>r.n&&(pay(r)>0||r.direct)),mail=n=>(S.teachers[n]?.email||'').trim();
const mName=k=>`${+k.slice(5)}월`,yName=k=>`${k.slice(0,4)}년 ${mName(k)}`;
const teacher=n=>S.teachers[n]||(S.teachers[n]={g:'강사',dept:'교육부',pos:'교사',phone:'',acct:'',email:''});
const same=(r,s)=>s&&Math.abs(s.total-net(r))<1;

/* ---- 엑셀 읽기 ---- */
const T=c=>c==null?'':String(c.v??'').trim();
function readList(ws,k){
  const R=XLSX.utils.decode_range(ws['!ref']),at=(r,c)=>ws[XLSX.utils.encode_cell({r,c})];let hr=-1,H={};
  for(let r=0;r<Math.min(12,R.e.r+1);r++){const h={};for(let c=0;c<=R.e.c;c++){const t=T(at(r,c)).replace(/\s/g,'');if(t)h[c]=t}const v=Object.values(h);if(v.includes('성명')&&v.includes('수당')){hr=r;H=h;break}}
  if(hr<0)return null;
  const col=f=>{const e=Object.entries(H).find(([,t])=>f(t));return e?+e[0]:-1},C={n:col(t=>t==='성명'),tel:col(t=>t.startsWith('전화')),ac:col(t=>t.startsWith('계좌')),f:col(t=>t==='시간당'),g:col(t=>t==='잼플/영어'),i:col(t=>t==='잼플시간'),j:col(t=>t.startsWith('기타')),k:col(t=>t==='창의횟수'),m:col(t=>t==='수당'),san:col(t=>t.startsWith('산재')),net:col(t=>t==='급여액'),bi:col(t=>t==='비고'),em:col(t=>/메일/.test(t))};
  C.tax=C.net-1;const L=c=>XLSX.utils.encode_col(c),out=[];let g='강사',warn=[];
  for(let r=hr+1;r<=R.e.r;r++){
    const a=T(at(r,0));if(/영어|원어민/.test(a))g=a;const n=T(at(r,C.n)).replace(/\s+/g,' '),M=at(r,C.m);
    if(!n){if(M?.f&&/^SUM\(/i.test(M.f)&&g==='강사'&&out.length)g='직원';continue}
    if(/^\(.*\)$/.test(n)||/합계/.test(n)||/^SUM\(/i.test(M?.f||''))continue;
    /* 수당 칸 없이 기타수수료만 적은 줄도 있다 */
    const only=!(typeof M?.v==='number'),J=at(r,C.j);if(only&&!(typeof J?.v==='number'&&J.v>0&&at(r,C.net)?.v>0))continue;
    const v=c=>{const x=at(r,c);return typeof x?.v==='number'?x.v:''},ex=c=>{const x=at(r,c);if(typeof x?.v!=='number')return'';const f=(x.f||'').replace(/\s/g,'');return f&&/^[\d.+*\-/()]+$/.test(f)&&f.includes('*')?f:x.v};
    const o={n,g,base:'',rj:v(C.g),hj:v(C.i),rc:v(C.f),qc:v(C.k),other:ex(C.j),tax:'',memo:''};
    /* 수당 식이 줄마다 달라서 식에 실제로 쓰인 칸만 남긴다 */
    if(only){o.hj=o.qc=''}else if(M.f){const terms=M.f.replace(/[\s$=]/g,'').split('+'),ref=c=>L(c)+(r+1),has=(x,y)=>terms.some(t=>{const p=t.split('*');return p.length===2&&p.includes(ref(x))&&p.includes(ref(y))});
      if(!has(C.g,C.i))o.hj='';if(has(C.g,C.k)){o.rc=o.rj;o.rj='';o.hj=''}else if(!has(C.f,C.k))o.qc='';
      if(!terms.includes(ref(C.j)))o.other='';const lit=terms.filter(t=>/^\d+(\.\d+)?$/.test(t)).reduce((s,t)=>s+ +t,0);if(lit)o.base=lit}
    else{o.hj=o.qc=o.other='';o.base=M.v}
    const d=only?0:M.v-pay(o);if(Math.abs(d)>=1){o.base=N(o.base)+d;warn.push(n)}
    const tx=at(r,C.tax),tv=typeof tx?.v==='number'?tx.v:0;if(Math.abs(tv-pay(o)*TAX)>=1)o.tax=Math.round(tv*100)/100;
    const notes=[C.bi,C.bi+1,C.bi+2].map(c=>T(at(r,c)));for(const c of[C.f,C.i,C.j,C.k]){const cm=at(r,c)?.c;if(cm)for(const x of cm)notes.push((x.t||'').trim())}
    const tel=T(at(r,C.tel));if(tel&&!/^[\d\-\s]+$/.test(tel))notes.unshift(tel);
    /* 주민번호 칸은 읽지 않고, 다른 칸에 섞여 있어도 지운다 */
    o.memo=notes.filter(Boolean).join(' / ').replace(/\s*\n\s*/g,' ').replace(/\d{6}[- ]?[1-8]\d{6}/g,'').slice(0,200);
    let nn=n,i=2;while(out.some(x=>x.r.n===nn))nn=`${n} (${i++})`;o.n=nn;
    out.push({r:o,tel:/^[\d\-\s]{9,}$/.test(tel)?tel:'',ac:T(at(r,C.ac)),em:C.em>=0?T(at(r,C.em)):'',nos:!v(C.san)&&pay(o)>0,file:net(o)+(v(C.san)?0:sanOf(o))-(at(r,C.net)?.v??net(o))});
  }
  return{k,out,warn}}
function readStm(ws){
  const f=(re)=>{for(const a in ws)if(a[0]!=='!'&&re.test(T(ws[a]).replace(/\s/g,'')))return XLSX.utils.decode_cell(a)};
  const h=f(/수수료명세서$/),n=f(/^성명$/),s=f(/^회사지급$/),e=f(/^공제금액$/);if(!h||!n||!s||!e)return null;
  const at=(r,c)=>ws[XLSX.utils.encode_cell({r,c})],L=[];
  for(let r=s.r+1;r<e.r;r++){const t=T(at(r,s.c)).replace(/\s+/g,' '),x=at(r,s.c+1),num=typeof x?.v==='number',fx=(x?.f||'').replace(/\s/g,'');if(t||num)L.push({t,a:num?(/^[\d.+*\-/()]+$/.test(fx)?fx:x.v):''})}
  const get=l=>{const c=f(l);return c?T(at(c.r,c.c+1)):''};
  return{n:get(/^성명$/),dept:get(/^부서$/),pos:get(/^직위$/),lines:L}}
function readRoster(ws){
  const A=XLSX.utils.sheet_to_json(ws,{header:1,defval:'',raw:false});let i=A.findIndex(r=>r.some(c=>/^(성명|이름|선생님)$/.test(String(c).replace(/\s/g,'')))&&r.some(c=>/메일|e-?mail/i.test(c)));if(i<0)return null;
  const h=A[i].map(c=>String(c).replace(/\s/g,'')),n=h.findIndex(c=>/^(성명|이름|선생님)$/.test(c)),m=h.findIndex(c=>/메일|e-?mail/i.test(c)),p=h.findIndex(c=>/전화|연락|휴대/.test(c));
  return A.slice(i+1).map(r=>({n:String(r[n]).trim(),em:String(r[m]).trim(),tel:p>=0?String(r[p]).trim():''})).filter(r=>r.n)}
async function take(files){
  if(busy||!inn)return;busy=true;say('읽는 중');const before=JSON.stringify(S),got=new Set(),bad=[],warn=new Set();let sm=0,rs=0,diff=[],nos=0;
  try{for(const f of files){let hit=0;try{
    const wb=XLSX.read(await f.arrayBuffer(),{cellComments:true,cellFormula:true}),yr=(/20\d\d/.exec(f.name)||[ym.slice(0,4)])[0];
    for(const sn of wb.SheetNames){const ws=wb.Sheets[sn];if(!ws?.['!ref'])continue;
      const mm=/(\d{1,2})\s*월/.exec(sn)||/(\d{1,2})\s*월/.exec(T(ws.B1)+T(ws.B5)+T(ws.A1)),k=mm&&+mm[1]>=1&&+mm[1]<=12?`${yr}-${mm[1].padStart(2,'0')}`:ym;
      const l=readList(ws,k);
      if(l){hit++;if(!l.out.length)continue;const last=k;if(!got.size||k>[...got].sort().at(-1))nos=0;else if(k<[...got].sort().at(-1))l.out.forEach(x=>x.nos=false);const old=Object.fromEntries(rows(k).map(r=>[r.n,r]));
        S.months[k]={rows:l.out.map(({r,tel,ac,em,nos:z,file})=>{if(z&&k===last)nos++;const t=teacher(r.n);t.g=r.g;if(tel)t.phone=tel;if(ac)t.acct=ac;if(isMail(em))t.email=em;if(Math.abs(file)>=1)diff.push(`${mName(k)} ${r.n}`);const o=old[r.n];if(o?.lines)r.lines=o.lines;for(const f of['sent','st','tx'])if(o?.[f])r[f]=o[f];return r}).concat(rows(k).filter(o=>o.direct&&!l.out.some(x=>x.r.n===o.n)))};
        l.warn.forEach(n=>warn.add(`${mName(k)} ${n}`));got.add(k);continue}
      const s=readStm(ws);
      if(s){hit++;if(!s.n)continue;const v=s.lines.reduce((t,x)=>t+N(x.a),0);if(!v)continue;const t=teacher(s.n);if(s.dept)t.dept=s.dept;if(s.pos)t.pos=s.pos;
        const M=S.months[k]||(S.months[k]={rows:[]});let r=M.rows.find(r=>r.n===s.n);if(!r)M.rows.push(r={n:s.n,g:t.g,base:'',rj:'',hj:'',rc:'',qc:'',other:v,tax:'',memo:'',direct:true});r.lines=s.lines;sync(r);sm++;got.add(k);continue}
      const q=readRoster(ws);if(q){hit++;for(const x of q){const t=teacher(x.n);if(isMail(x.em)){t.email=x.em;rs++}if(x.tel)t.phone=x.tel}}
    }}catch(e){console.error(e)}if(!hit)bad.push(f.name)}
  }finally{busy=false}
  if(!got.size&&!rs){log([{k:'업로드',x:files.map(f=>f.name).join(', '),to:'읽지 못함'}]);say(bad.length?`수당명세서 양식을 찾지 못했습니다: ${bad.join(', ')}`:'넣을 내용이 없습니다');return}
  undo=before;const ks=[...got].sort();if(ks.length)ym=ks.at(-1);sel.clear();
  const sum=[ks.length&&`${ks.length>1?`${mName(ks[0])}~${mName(ym)}`:mName(ym)} 자료를 넣었습니다`,sm&&`명세서 내역 ${sm}장`,rs&&`메일 주소 ${rs}개`,bad.length&&`읽지 못한 파일: ${bad.join(', ')}`,warn.size&&`식이 달라 차액을 기본급에 넣음: ${[...warn].slice(0,3).join(', ')}${warn.size>3?` 외 ${warn.size-3}`:''}`,nos&&`산재가 비어 있던 ${nos}명에게 0.35%를 넣었습니다`,diff.length&&`엑셀 급여액이 계산과 다름: ${diff.slice(0,3).join(', ')}${diff.length>3?` 외 ${diff.length-3}`:''}`].filter(Boolean).join(' · ');save({k:'업로드',m:ks.at(-1),ms:ks,x:files.map(f=>f.name).join(', '),to:sum});canUndo(sum);
  if(ks.length){go('stm');if(S.conf.auto){const L=payable().filter(r=>!r.sent&&isMail(mail(r.n))&&match(r));if(L.length)return deliver(ym,L);say('바로 보낼 선생님이 없습니다. 메일 주소를 확인하세요.')}sendDlg(payable())}else go('tch')}

/* ---- 정렬: 표 제목을 누르면 오름차순, 내림차순, 원래 차례로 바뀐다 ---- */
const SO={},GV={
  stm:{n:r=>r.n,g:r=>GR.indexOf(r.g),t:r=>lines(r).map(l=>l.t).join(', '),pay,ded:r=>taxOf(r)+sanOf(r),net,email:r=>mail(r.n),st:r=>state(r)[0]},
  tch:Object.fromEntries(['n','email','phone','acct','dept','pos'].map(f=>[f,n=>f==='n'?n:S.teachers[n][f]]).concat([['g',n=>GR.indexOf(S.teachers[n].g)]])),
  pay:{n:r=>r.n,phone:r=>S.teachers[r.n]?.phone,acct:r=>S.teachers[r.n]?.acct,...Object.fromEntries(['rc','rj','hj','other','qc','base'].map(f=>[f,r=>r[f]===''||r[f]==null?'':N(r[f])])),pay,san:sanOf,tax:taxOf,net,memo:r=>r.memo},
  set:{n:r=>r.n,g:r=>GR.indexOf(r.g),pay,ded:r=>taxOf(r)+sanOf(r),net,acct:r=>S.teachers[r.n]?.acct,email:r=>mail(r.n),phone:r=>S.teachers[r.n]?.phone,st:r=>state(r,'st')[0],tx:r=>txState(r)[0]},
  mon:{m:k=>k,done:k=>S.months[k].done||'',c:k=>payable(k).length,pay:k=>payable(k).reduce((t,r)=>t+pay(r),0),net:k=>payable(k).reduce((t,r)=>t+net(r),0),sent:k=>payable(k).filter(r=>r.sent&&r.sent.st!=='?').length,up:k=>lastAt('업로드',k),ed:k=>lastAt('수정',k)},
  log:{at:e=>e.at,k:e=>e.k,m:e=>e.m,w:e=>e.w,x:e=>what(e)}};
const srt=(t,L)=>{const o=SO[t];if(!o)return L;const f=GV[t][o[0]];return L.map(r=>[f(r),r]).sort(([a],[b])=>{const x=a===''||a==null,y=b===''||b==null;return x||y?x-y:(typeof a==='number'&&typeof b==='number'?a-b:String(a).localeCompare(String(b),'ko',{numeric:true}))*o[1]}).map(x=>x[1])};
const TH=(t,k,l,a='')=>{const o=SO[t]?.[0]===k?SO[t][1]:0;return`<th${a}${o?` aria-sort="${o>0?'ascending':'descending'}"`:''}><button type="button" data-so="${t}|${k}" title="눌러서 정렬">${l}</button></th>`};
const lastAt=(k,m)=>{const e=logs().reverse().find(e=>e.k===k&&(e.m===m||e.ms?.includes(m)));return e?e.at:''};

/* ---- 화면 ---- */
const months=()=>{const ys=[...new Set([...Object.keys(S.months).map(k=>k.slice(0,4)),ym.slice(0,4),String(new Date().getFullYear())])].sort(),y=ym.slice(0,4);
  return`<div class="omm" role="group" aria-label="월"><div class="oyr">${ys.map(v=>`<button type="button" data-y="${v}" aria-pressed="${v===y}">${v}년</button>`).join('')}</div><div class="omr">${[...Array(12)].map((_,i)=>{const k=`${y}-${String(i+1).padStart(2,'0')}`;return`<button type="button" class="day${rows(k).length?'':' no'}" data-m="${k}" aria-pressed="${k===ym}">${i+1}월</button>`}).join('')}</div></div>`};
const prevKey=()=>Object.keys(S.months).filter(k=>k<ym&&rows(k).length).sort().at(-1);
/* 엑셀 양식과 같은 차례. 빈 줄이 늘 있어서 바로 적으면 줄이 생긴다 */
const COL=[['n','성명',92],['phone','전화번호',118],['acct','계좌번호',178],['rc','시간당',72,1],['rj','잼플/영어',72,1],['hj','잼플<br>시간',56,1],['other','기타수수료',170,1],['qc','창의<br>횟수',56,1],['base','기본급',88,1]];
let extra={};const blanks=(g,n)=>(extra[g]||0)+(n?3:g==='강사'?10:3);
function drawPay(){
  const R=rows(),p=prevKey();let i=0,b='';
  const cell=(r,[f,l,w,n])=>{const t=f==='phone'||f==='acct',v=!r?'':t?(S.teachers[r.n]?.[f]||''):n?fmt(r[f]):r[f];return`<td${n?' class="n"':''}><input data-f="${f}"${f==='n'?' list="names"':''} value="${esc(v)}" title="${esc(v)}"${n&&r&&isNaN(calc(r[f]))?' class="bad"':''} aria-label="${esc(r?.n||'빈 줄')} ${l.replace('<br>',' ')}" autocomplete="off" style="min-width:${w}px"></td>`};
  for(const g of GR){const L=srt('pay',R.filter(r=>r.g===g)).map(r=>[r,R.indexOf(r)]);b+=`<tr class="gr"><td class="k"></td><td>${g}${L.length?` ${L.length}명`:''}</td><td colspan="14"><button type="button" class="lk" data-more="${g}">+ 줄 추가</button></td></tr>`;
    for(const[r,x]of L)b+=`<tr data-i="${x}" data-g="${g}"><td class="k">${++i}</td>${COL.map(c=>cell(r,c)).join('')}<td class="n sum" data-c="pay"></td><td class="n" data-c="san" style="color:var(--ink3)"></td><td class="n"><input data-f="tax" value="${esc(fmt(r.tax))}" aria-label="${esc(r.n)} 3.3%" autocomplete="off" style="min-width:78px"></td><td class="n net" data-c="net"></td><td><input data-f="memo" value="${esc(r.memo)}" title="${esc(r.memo)}" aria-label="${esc(r.n)} 비고" autocomplete="off" style="min-width:170px"></td><td class="c"><button type="button" class="del" data-del="${x}" aria-label="${esc(r.n)} 줄 지우기">✕</button></td></tr>`;
    for(let j=0;j<blanks(g,L.length);j++)b+=`<tr class="bl" data-b="${j}" data-g="${g}"><td class="k"></td>${COL.map(c=>cell(null,c)).join('')}<td class="sum"></td><td></td><td></td><td></td><td><input data-f="memo" aria-label="빈 줄 비고" autocomplete="off" style="min-width:170px"></td><td></td></tr>`}
  $('#p_pay').innerHTML=`<div class="card"><div class="ch"><div><h3>${yName(ym)} 수당명세서</h3><p>성명을 적으면 전화, 계좌, 단가, 비고가 자동으로 채워집니다. 시간과 횟수만 적으세요. 엑셀에서 복사해 붙여넣어도 되고, 22500*12+30000*4 처럼 식으로 적어도 됩니다.</p></div><div class="acts"><button class="btn" data-a="xl"${R.length?'':' disabled'}>엑셀 받기</button><button class="btn pri" data-a="stm"${R.length?'':' disabled'}>수수료명세서 보기</button></div></div>${months()}
  ${p&&!R.length||R.length?`<div class="bar">${p&&!R.length?`<button class="btn s" data-a="prev">${mName(p)} 명단 불러오기</button><p>선생님과 단가를 그대로 가져오고 시간과 횟수만 비웁니다.</p>`:'<p>엔터와 화살표로 칸을 옮깁니다. 적는 대로 저장됩니다.</p>'}<i></i>${R.length?`<button class="btn s red" data-a="clr">${mName(ym)} 지우기</button>`:''}</div>`:''}
  <div class="tw"><table id="pt"><thead><tr><th class="k">분류</th>${COL.map(c=>TH('pay',c[0],c[1])).join('')}${TH('pay','pay','수당',' style="min-width:92px"')}${TH('pay','san','산재0.35%',' style="min-width:82px"')}${TH('pay','tax','3.3%',' style="min-width:82px"')}${TH('pay','net','급여액',' style="min-width:92px"')}${TH('pay','memo','비고 (메일에 안 들어감)')}<th></th></tr></thead><tbody>${b}</tbody><tfoot><tr><td></td><td>합계</td><td colspan="8"></td><td class="n" id="sp"></td><td class="n" id="ss"></td><td class="n" id="sx"></td><td class="n" id="sn"></td><td colspan="2"></td></tr></tfoot></table></div></div>`;
  sums()}
/* 다시 그려도 옮겨 간 칸에 그대로 머문다 */
const redraw=()=>setTimeout(()=>{const x=document.activeElement,tr=x?.closest?.('#pt tr'),T=()=>[...document.querySelectorAll('#pt tbody tr')],at=tr?T().indexOf(tr):-1,f=x?.dataset?.f,made=tr?.dataset.i,typed=x&&x.type!=='checkbox'&&x.value!==x.defaultValue?x.value:null;draw();if(at<0||!f)return;const y=(made!=null?document.querySelector(`#pt tr[data-i="${made}"]`):T()[at])?.querySelector(`[data-f=${f}]`);if(y){y.focus({preventScroll:true});if(typed!=null)y.value=typed;else if(y.type!=='checkbox')y.select()}});
const fresh=g=>({n:'',g,base:'',rj:'',hj:'',rc:'',qc:'',other:'',tax:'',memo:''});
/* 이름을 적으면 그 선생님의 단가, 기본급, 세금, 비고가 따라온다. 전화와 계좌는 명단에서 바로 나온다. 시간과 횟수는 건드리지 않는다 */
const follow=(r,was)=>{
  if(was){delete r.sent;delete r.st;delete r.tx;if(!r.direct)delete r.lines}if(r.direct)return;
  const K=Object.keys(S.months).filter(k=>k!==ym).sort(),p=[...K.filter(k=>k<ym).reverse(),...K.filter(k=>k>ym)].map(k=>rows(k).find(q=>q.n===r.n&&!q.direct)).find(Boolean);
  if(p){for(const f of['rc','rj','base','tax'])if(was||r[f]===''||r[f]==null)r[f]=p[f]??'';if(was||!r.memo)r.memo=p.memo||''}
  else if(!was&&r.g==='강사'&&r.rc===''&&r.rj==='')Object.assign(r,{rc:30000,rj:45000})};
const PC=['n',0,'phone','acct','rc','rj',0,'hj','other','qc','base','pay','san','tax','net','memo'];
/* 엑셀에서 복사한 칸 붙여넣기. 주민번호 칸은 버린다 */
function paste(tr,f,txt){
  const from=PC.indexOf(f),g=tr.dataset.g,A=txt.replace(/\r/g,'').replace(/\n$/,'').split('\n').map(l=>l.split('\t').map(c=>c.replace(/^"|"$/g,'').trim())),d=mark(`${A.length}줄을 붙여넣었습니다`),M=S.months[ym]||(S.months[ym]={rows:[]}),L=srt('pay',M.rows.filter(r=>r.g===g));let at=tr.dataset.i!=null?L.indexOf(M.rows[tr.dataset.i]):L.length,skip=0;
  for(const c of A){if(!c.some(Boolean)){if(at<L.length)at++;continue}const v={};c.forEach((x,i)=>{const k=PC[from+i];if(k)v[k]=x});let r=L[at],nw=!r;if(nw)r=fresh(g);
    if(v.n!=null){v.n=v.n.replace(/\s+/g,' ');if(v.n&&M.rows.some(q=>q!==r&&q.n===v.n)){skip++;continue}r.n=v.n;if(v.n&&!S.teachers[v.n])teacher(v.n).g=g}
    if(nw){M.rows.push(r);L.push(r)}at++;
    for(const k of['phone','acct'])if(v[k]&&r.n&&(k==='acct'||/^[\d\-\s]{9,}$/.test(v[k])))teacher(r.n)[k]=v[k].replace(/\d{6}[- ]?[1-8]\d{6}/g,'');
    for(const k of['rc','rj','hj','other','qc','base'])if(v[k]!=null){delete r.direct;const y=clean(v[k].replace(/^=/,''));r[k]=y===''||isNaN(calc(y))||y==='-'?'':y}
    if(v.memo!=null)r.memo=v.memo.replace(/\d{6}[- ]?[1-8]\d{6}/g,'');
    if(v.pay!=null&&v.pay!==''&&!isNaN(calc(v.pay))){const P=N(v.pay);if(Math.abs(pay(r)-P)>=1&&!N(r.hj)&&N(r.rj)*N(r.qc)){r.rc=r.rj;r.rj=''}if(Math.abs(pay(r)-P)>=1&&Math.abs(N(r.other)-P)<1)r.hj=r.qc=r.base='';const e=P-pay(r);if(Math.abs(e)>=1)r.base=N(r.base)+e}
    if(v.tax!=null&&v.tax!==''&&!isNaN(calc(v.tax)))r.tax=Math.abs(N(v.tax)-pay(r)*TAX)<1?'':N(v.tax)}
  if(!M.rows.length)delete S.months[ym];d();if(skip)say(`이미 있는 이름 ${skip}줄은 뺐습니다`)}
function sums(){const R=rows();document.querySelectorAll('#pt tr[data-i]').forEach(tr=>{const r=R[tr.dataset.i];tr.querySelector('[data-c=pay]').textContent=won(pay(r));tr.querySelector('[data-c=net]').textContent=won(net(r));tr.querySelector('[data-c=san]').textContent=won(sanOf(r));tr.querySelector('[data-f=tax]').placeholder=won(pay(r)*TAX)});
  const s=f=>won(R.reduce((t,r)=>t+f(r),0));if($('#sp')){$('#sp').textContent=s(pay);$('#ss').textContent=s(sanOf);$('#sx').textContent=s(taxOf);$('#sn').textContent=s(net)}}
const day=t=>{const d=new Date(t);return`${d.getMonth()+1}.${d.getDate()}`};
const state=(r,f='sent')=>{const o=r[f];return!pay(r)?['작성 중','no']:!match(r)?['내역 확인','bad']:o?.st==='?'?['보냄 확인 필요','bad']:o?same(r,o)?[`${day(o.at)} 보냄`,'ok']:['보낸 뒤 금액 바뀜','bad']:isMail(mail(r.n))?['보내기 전','no']:['메일 없음','']};
const tel=n=>(S.teachers[n]?.phone||'').replace(/\D/g,''),isTel=t=>/^01\d{8,9}$/.test(t),txState=r=>r.tx?.st==='?'?['보냄 확인 필요','bad']:r.tx?[`${day(r.tx.at)} 보냄`,'ok']:isTel(tel(r.n))?['보내기 전','no']:['번호 없음',''];
const chosen=()=>{const A=srt('stm',payable()),C=A.filter(r=>sel.has(r.n));return C.length?C:A};
function drawStm(){
  sel=new Set(payable().filter(r=>sel.has(r.n)).map(r=>r.n));
  const A=payable(),L=srt('stm',A.filter(r=>r.n.includes(find))),C=chosen(),pk=C.length&&sel.size?`선택한 ${C.length}명`:'전체',sent=A.filter(r=>r.sent&&r.sent.st!=='?').length,no=A.filter(r=>!isMail(mail(r.n))).length,mis=A.filter(r=>!match(r));
  $('#p_stm').innerHTML=`<div class="card"><div class="ch"><div><h3>${yName(ym)} 수수료명세서</h3><p>수당명세서에서 자동으로 만들어지고, 여기서 바로 써도 됩니다. 이름을 누르면 보고 고칠 수 있습니다.</p></div><div class="acts"><button class="btn" data-a="nw">명세서 직접 쓰기</button><button class="btn" data-a="pall"${A.length?'':' disabled'}>${pk} 인쇄 · PDF</button><button class="btn" data-a="xall"${A.length?'':' disabled'}>${pk} 엑셀 받기</button><button class="btn pri" data-a="send"${A.length?'':' disabled'}>${pk}에게 메일 보내기</button></div></div>${months()}
  <div class="stats"><div class="stat"><span>명세서</span><b>${A.length}장</b></div><div class="stat hl"><span>차감지급액 합계</span><b>₩${won(A.reduce((t,r)=>t+net(r),0))}</b></div><div class="stat hl"><span>보낸 메일</span><b>${sent}통</b></div><div class="stat"><span>메일 주소 없음</span><b>${no}명</b></div><div class="stat"><span>내역 확인 필요</span><b>${mis.length}장</b></div></div>
  ${mis.length?`<div class="note">명세서 내역 합계가 수당명세서와 다릅니다: ${esc(mis.map(r=>r.n).join(', '))}. 이름을 눌러 고친 뒤 보낼 수 있습니다.</div>`:''}
  <div class="bar"><label class="chk"><input type="checkbox" id="auto"${S.conf.auto?' checked':''}>엑셀을 넣으면 확인 없이 바로 메일 보내기</label><i></i>${sel.size?'<button class="btn s" data-a="unpick">선택 풀기</button>':''}<button class="btn s" data-a="pick"${A.length?'':' disabled'}>안 보낸 선생님만 선택</button><button class="btn s" data-a="conf">보내는 사람 설정</button><input class="in" id="find" value="${esc(find)}" placeholder="선생님 찾기" aria-label="선생님 찾기" autocomplete="off"></div>
  <div class="tw"><table class="t"><thead><tr><th class="c" style="width:44px"><input type="checkbox" id="sa" aria-label="모두 선택"${L.length&&L.every(r=>sel.has(r.n))?' checked':''}></th>${TH('stm','n','성명')}${TH('stm','g','구분')}${TH('stm','t','지급 내역')}${TH('stm','pay','급여총액',' class="n"')}${TH('stm','ded','공제총액',' class="n"')}${TH('stm','net','차감지급액',' class="n"')}${TH('stm','email','메일 주소')}${TH('stm','st','상태')}<th></th></tr></thead><tbody>${L.map(r=>{const[t,c]=state(r);return`<tr${sel.has(r.n)?' class="on"':''}><td class="c"><input type="checkbox" data-sel="${esc(r.n)}" aria-label="${esc(r.n)} 선택"${sel.has(r.n)?' checked':''}></td><td><button class="lk" data-o="${esc(r.n)}">${esc(r.n)}</button></td><td>${r.g}</td><td style="max-width:300px;overflow:hidden;text-overflow:ellipsis;color:var(--ink2)">${esc(lines(r).filter(l=>l.t).map(l=>l.t).join(', '))}</td><td class="n">${won(pay(r))}</td><td class="n">${won(taxOf(r)+sanOf(r))}</td><td class="n net">${won(net(r))}</td><td class="x"><input class="ed" type="email" data-em="${esc(r.n)}" value="${esc(mail(r.n))}" placeholder="메일 주소 적기" aria-label="${esc(r.n)} 메일 주소" autocomplete="off" style="min-width:180px"></td><td><span class="tag ${c}">${t}</span></td><td><button class="btn s" data-s="${esc(r.n)}">메일</button></td></tr>`}).join('')||`<tr><td colspan="10" class="none">${A.length?'찾는 선생님이 없습니다.':`${mName(ym)} 수수료명세서가 없습니다. 수당명세서 엑셀을 넣거나 "명세서 직접 쓰기"를 누르세요.`}</td></tr>`}</tbody></table></div></div>`}
/* ---- 수당정산서: 정산 완료를 눌러야 메일과 문자를 보낼 수 있다 ---- */
let sel2=new Set(),find2='';const done=(k=ym)=>S.months[k]?.done||'',today=()=>new Date().toLocaleDateString('sv');
const chosen2=()=>{const A=srt('set',payable().filter(r=>pay(r)>0)),C=A.filter(r=>sel2.has(r.n));return C.length?C:A};
function drawSet(){
  const A=payable().filter(r=>pay(r)>0);sel2=new Set(A.filter(r=>sel2.has(r.n)).map(r=>r.n));
  const D=done(),L=srt('set',A.filter(r=>r.n.includes(find2))),pk=sel2.size?`선택한 ${sel2.size}명`:'모두',dis=A.length&&D?'':' disabled',ok=f=>A.filter(r=>r[f]&&r[f].st!=='?').length;
  $('#p_set').innerHTML=`<div class="card"><div class="ch"><div><h3>${yName(ym)} 수당정산서</h3><p>${D?`입금일 ${dot(D)}, 정산이 완료되었습니다. 이름을 누르면 정산서를 볼 수 있습니다.`:'수당을 입금한 뒤 입금일을 고르고 "정산 완료"를 누르면 메일과 문자를 보낼 수 있습니다.'}</p></div><div class="acts"><button class="btn" data-a="p2"${A.length?'':' disabled'}>${pk==='모두'?'전체':pk} 인쇄 · PDF</button><button class="btn pri" data-a="smail"${dis}>${pk}에게 정산서 메일 보내기</button><button class="btn pri" data-a="stext"${dis}>${pk}에게 입금 문자 보내기</button></div></div>${months()}
  <div class="bar">${D?`<span class="tag ok">정산 완료</span><p>${dot(D)} 입금</p><button class="btn s" data-a="undone">완료 취소</button>`:`<label for="pd" style="font-weight:650;font-size:13.5px">입금일</label><input class="in" type="date" id="pd" value="${today()}" max="${today()}"><button class="btn s pri" data-a="done" style="min-height:36px"${A.length?'':' disabled'}>${mName(ym)} 정산 완료</button>`}<i></i>${sel2.size?'<button class="btn s" data-a="unpick2">선택 풀기</button>':''}<button class="btn s" data-a="smsc">문자 설정</button><button class="btn s" data-a="conf">보내는 사람 설정</button><input class="in" id="find2" value="${esc(find2)}" placeholder="선생님 찾기" aria-label="선생님 찾기" autocomplete="off"></div>
  <div class="stats"><div class="stat"><span>선생님</span><b>${A.length}명</b></div><div class="stat hl"><span>입금액 합계</span><b>₩${won(A.reduce((t,r)=>t+net(r),0))}</b></div><div class="stat hl"><span>정산서 메일</span><b>${ok('st')} / ${A.length}</b></div><div class="stat hl"><span>입금 문자</span><b>${ok('tx')} / ${A.length}</b></div><div class="stat"><span>메일 없음 · 번호 없음</span><b>${A.filter(r=>!isMail(mail(r.n))).length} · ${A.filter(r=>!isTel(tel(r.n))).length}명</b></div></div>
  <div class="tw"><table class="t"><thead><tr><th class="c" style="width:44px"><input type="checkbox" id="sa2" aria-label="모두 선택"${L.length&&L.every(r=>sel2.has(r.n))?' checked':''}></th>${[['n','성명'],['g','구분'],['pay','급여총액',1],['ded','공제총액',1],['net','입금액',1],['acct','입금 계좌'],['email','메일 주소'],['st','정산서'],['phone','휴대폰'],['tx','문자']].map(([k,l,n])=>TH('set',k,l,n?' class="n"':'')).join('')}</tr></thead><tbody>${L.map(r=>{const[a,b]=state(r,'st'),[c,d]=txState(r),t=S.teachers[r.n]||{};return`<tr${sel2.has(r.n)?' class="on"':''}><td class="c"><input type="checkbox" data-sel2="${esc(r.n)}" aria-label="${esc(r.n)} 선택"${sel2.has(r.n)?' checked':''}></td><td><button class="lk" data-v="${esc(r.n)}">${esc(r.n)}</button></td><td>${r.g}</td><td class="n">${won(pay(r))}</td><td class="n">${won(taxOf(r)+sanOf(r))}</td><td class="n net">${won(net(r))}</td><td style="max-width:190px;overflow:hidden;text-overflow:ellipsis;color:var(--ink2)">${esc(t.acct)}</td><td class="x"><input class="ed" type="email" data-em="${esc(r.n)}" value="${esc(mail(r.n))}" placeholder="메일 주소 적기" aria-label="${esc(r.n)} 메일 주소" autocomplete="off" style="min-width:170px"></td><td><span class="tag ${b}">${a}</span></td><td class="x"><input class="ed" type="tel" data-ph="${esc(r.n)}" value="${esc(t.phone)}" placeholder="번호 적기" aria-label="${esc(r.n)} 휴대폰" autocomplete="off" style="min-width:120px"></td><td><span class="tag ${d}">${c}</span></td></tr>`}).join('')||`<tr><td colspan="11" class="none">${A.length?'찾는 선생님이 없습니다.':`${mName(ym)} 수당명세서를 먼저 적거나 넣으세요.`}</td></tr>`}</tbody></table></div></div>`}
/* 정산서에는 계좌 끝 네 자리만 보인다 */
const hide=a=>String(a||'').replace(/\d(?=(?:\D*\d){4})/g,'*'),dedL=r=>[[fixed(r)?'공제 (4대보험 등)':'원천세 3.3%',taxOf(r)],['산재보험 0.35%',sanOf(r)]];
function paperSet(r,k){const t=S.teachers[r.n]||{},L=lines(r),A=dedL(r);
  return`<div class="paper"><h2>${mName(k)} 수당 정산서</h2><table><tr><td class="l">성명</td><td class="c">${esc(r.n)}</td><td class="l">정산월</td><td class="c">${yName(k)}</td></tr><tr><td class="l">입금일</td><td class="c">${dot(done(k))||'정산 전'}</td><td class="l">입금 계좌</td><td class="c">${esc(hide(t.acct))}</td></tr></table><table><tr><td class="l" colspan="3">지급 내역</td></tr>${L.map(l=>`<tr><td colspan="2">${esc(l.t)}</td><td class="n">${l.a===''?'':won(N(l.a))}</td></tr>`).join('')}<tr class="tt"><td colspan="2">급여총액</td><td class="n">${won(pay(r))}</td></tr></table><table><tr><td class="l" colspan="3">공제 내역</td></tr>${A.map(([a,b])=>`<tr><td colspan="2">${a}</td><td class="n">${won(b)}</td></tr>`).join('')}<tr class="tt"><td colspan="2">공제총액</td><td class="n">${won(taxOf(r)+sanOf(r))}</td></tr></table><div class="pf"><span>${CO}</span><b>입금액</b><strong>${won(net(r))}원</strong></div></div>`}
function viewSet(n){const r=rows().find(r=>r.n===n);if(!r)return;show(`<h3>${esc(n)} 선생님 ${mName(ym)} 수당정산서</h3><div style="overflow:auto;min-height:0;margin-top:14px">${paperSet(r,ym)}</div><div class="ba"><button class="btn" id="v1">인쇄 · PDF</button><button class="btn" id="v2">엑셀 받기</button><button class="btn pri" id="v3">닫기</button></div>`);dg.onclose=null;$('#v3').onclick=()=>dg.close();$('#v1').onclick=()=>{dg.close();print_([r],paperSet,'수당정산서')};$('#v2').onclick=()=>wrap(async()=>down(await bookSet([r],ym),`${mName(ym)} 수당정산서_${n}.xlsx`))}
function drawTch(){
  const all=Object.keys(S.teachers),L=all.filter(n=>n.includes(tfind)).sort((a,b)=>GR.indexOf(S.teachers[a].g)-GR.indexOf(S.teachers[b].g)||a.localeCompare(b,'ko')),Z=srt('tch',L),no=all.filter(n=>!isMail(mail(n))).length;
  const c=(n,f,l,w)=>`<td class="x"><input class="ed${f==='email'&&S.teachers[n].email&&!isMail(mail(n))?' bad':''}" data-n="${esc(n)}" data-k="${f}" value="${esc(f==='n'?n:S.teachers[n][f])}" placeholder="${l}" aria-label="${esc(n)} ${l}" autocomplete="off" style="min-width:${w}px${f==='n'?';font-weight:650':''}"></td>`;
  $('#p_tch').innerHTML=`<div class="card"><div class="ch"><div><h3>선생님 ${all.length}명</h3><p>칸을 눌러 바로 고칩니다. 메일 주소가 없는 선생님 ${no}명. 성명과 메일 칸이 있는 엑셀을 넣으면 한 번에 채워집니다.</p></div><div class="acts"><button class="btn" data-a="tx"${all.length?'':' disabled'}>명단 엑셀 받기</button><button class="btn" data-a="bk">백업 받기</button><button class="btn" data-a="rs">백업 불러오기</button></div></div>
  <div class="bar"><input class="in" id="nn" placeholder="새 선생님 성명" aria-label="새 선생님 성명" autocomplete="off"><input class="in" id="ne" type="email" placeholder="메일 주소" aria-label="새 선생님 메일 주소" autocomplete="off"><button class="btn s pri" data-a="tadd">선생님 추가</button><i></i><input class="in" id="tfind" value="${esc(tfind)}" placeholder="선생님 찾기" aria-label="선생님 찾기" autocomplete="off"></div>
  <div class="tw"><table class="t" id="ct"><thead><tr>${[['n','성명'],['g','구분'],['email','메일 주소'],['phone','전화번호'],['acct','계좌번호'],['dept','부서'],['pos','직위']].map(([k,l])=>TH('tch',k,l)).join('')}<th></th></tr></thead><tbody>${Z.map(n=>`<tr>${c(n,'n','성명',84)}<td class="x"><select data-n="${esc(n)}" data-k="g" aria-label="${esc(n)} 구분" style="height:30px;font-size:13px;border-color:transparent;background:none">${GR.map(g=>`<option${g===S.teachers[n].g?' selected':''}>${g}</option>`).join('')}</select></td>${c(n,'email','메일 주소',200)}${c(n,'phone','전화번호',120)}${c(n,'acct','계좌번호',210)}${c(n,'dept','부서',70)}${c(n,'pos','직위',70)}<td class="x"><button class="del" data-td="${esc(n)}" aria-label="${esc(n)} 지우기">✕</button></td></tr>`).join('')||`<tr><td colspan="8" class="none">${all.length?'찾는 선생님이 없습니다.':'수당명세서를 넣으면 선생님 명단이 자동으로 채워집니다.'}</td></tr>`}</tbody></table></div></div>`}
let lf='';const when=t=>{const d=new Date(t);return`${d.getFullYear()}.${d.getMonth()+1}.${d.getDate()} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`};
const what=e=>`${e.x}${e.k==='업로드'?(e.to?`: ${e.to}`:''):e.from!=null||e.to!=null?`: ${e.from||'빈칸'} → ${e.to||'빈칸'}`:''}`;
function drawAdm(){
  const L=logs().reverse(),c=k=>L.filter(e=>e.k===k).length,V=srt('log',L.filter(e=>!lf||e.k===lf)),last=(k,m)=>{const e=L.find(e=>e.k===k&&(e.m===m||e.ms?.includes(m)));return e?when(e.at):'-'},M=Object.keys(S.months).filter(k=>rows(k).length).sort().reverse(),tag={업로드:'ok',수정:'',메일:'ok',문자:'ok',접속:'no'};
  $('#p_adm').innerHTML=`<div class="card" style="margin-bottom:0"><div class="ch"><div><h3>월별 현황</h3><p>월을 누르면 그 달 수당명세서로 갑니다.</p></div></div><div class="tw"><table class="t"><thead><tr>${[['m','월'],['c','명세서',1],['pay','수당 합계',1],['net','급여액 합계',1],['sent','보낸 메일',1],['done','정산 입금일'],['up','마지막 업로드'],['ed','마지막 수정']].map(([k,l,n])=>TH('mon',k,l,n?' class="n"':'')).join('')}</tr></thead><tbody>${srt('mon',M).map(k=>{const A=payable(k),s=f=>won(A.reduce((t,r)=>t+f(r),0));return`<tr><td><button class="lk" data-gm="${k}">${yName(k)}</button></td><td class="n">${A.length}장</td><td class="n">${s(pay)}</td><td class="n net">${s(net)}</td><td class="n">${A.filter(r=>r.sent&&r.sent.st!=='?').length} / ${A.length}</td><td>${dot(done(k))||'-'}</td><td>${last('업로드',k)}</td><td>${last('수정',k)}</td></tr>`}).join('')||'<tr><td colspan="8" class="none">아직 넣은 자료가 없습니다.</td></tr>'}</tbody></table></div></div>
  <div class="card" style="margin-bottom:0"><div class="ch"><div><h3>업로드 · 수정 현황</h3><p>이 컴퓨터에서 한 작업이 자동으로 남습니다. 최근 1,000개까지 보관합니다.</p></div><div class="acts"><button class="btn" data-a="lx"${L.length?'':' disabled'}>기록 엑셀 받기</button></div></div>
  <div class="stats" style="grid-template-columns:repeat(4,1fr)"><div class="stat hl"><span>업로드</span><b>${c('업로드')}번</b></div><div class="stat hl"><span>수정</span><b>${c('수정')}번</b></div><div class="stat"><span>메일</span><b>${c('메일')}통</b></div><div class="stat"><span>마지막 작업</span><b>${L[0]?when(L[0].at).slice(5):'-'}</b></div></div>
  <div class="bar">${['','업로드','수정','메일','문자','접속'].map(k=>`<button type="button" class="day" data-lf="${k}" aria-pressed="${k===lf}">${k||'전체'} ${k?c(k):L.length}</button>`).join('')}</div>
  <div class="tw" style="max-height:56vh"><table class="t"><thead><tr>${[['at','시각',150],['k','작업',80],['m','월',70],['w','선생님',100],['x','내용']].map(([k,l,w])=>TH('log',k,l,w?` style="width:${w}px"`:'')).join('')}</tr></thead><tbody>${V.map(e=>`<tr><td>${when(e.at)}</td><td><span class="tag ${tag[e.k]??''}">${esc(e.k)}</span></td><td>${e.m?mName(e.m):''}</td><td>${esc(e.w)}</td><td style="white-space:normal;overflow-wrap:anywhere;line-height:1.4;padding-block:7px">${esc(what(e))}</td></tr>`).join('')||'<tr><td colspan="5" class="none">아직 기록이 없습니다.</td></tr>'}</tbody></table></div></div>
  <div class="card"><div class="ch"><div><h3>비밀번호 바꾸기</h3><p>이 컴퓨터에서 들어올 때 쓰는 비밀번호입니다. 다른 컴퓨터는 거기서 따로 바꿔야 합니다.</p></div><div class="acts"><button class="btn" data-a="lock">잠그고 나가기</button></div></div><form class="bar" id="pwf" style="border:0;padding-block:16px"><input class="in" type="password" name="a" placeholder="지금 비밀번호" aria-label="지금 비밀번호" autocomplete="current-password" required><input class="in" type="password" name="n" placeholder="새 비밀번호 (4자 이상)" aria-label="새 비밀번호" autocomplete="new-password" minlength="4" required><input class="in" type="password" name="c" placeholder="새 비밀번호 한 번 더" aria-label="새 비밀번호 한 번 더" autocomplete="new-password" required><button class="btn pri s" style="min-height:36px">바꾸기</button></form></div>`;
  $('#pwf').onsubmit=async e=>{e.preventDefault();const f=e.target,a=f.a.value,n=f.n.value;if(n!==f.c.value)return say('새 비밀번호 두 칸이 서로 다릅니다');if(!await pass(a))return say('지금 비밀번호가 맞지 않습니다');
    const s=crypto.randomUUID(),h=await hash(n,s);try{localStorage.setItem(AK,JSON.stringify({s,h}));sessionStorage.setItem('payIn',h)}catch{return say('저장하지 못했습니다')}log([{k:'수정',x:'비밀번호 바꿈'}]);draw();say('비밀번호를 바꿨습니다. 다음부터 새 비밀번호로 들어오세요')}}
function draw(){if(!inn)return;$('#drop').hidden=tab==='adm'||tab==='set';for(const t of['pay','stm','set','tch','adm']){$('#t_'+t).setAttribute('aria-selected',t===tab);$('#p_'+t).hidden=t!==tab}$('#names').innerHTML=Object.keys(S.teachers).map(n=>`<option value="${esc(n)}">`).join('');const w=document.querySelector(`#p_${tab} .tw`),y=w?.scrollTop||0;({pay:drawPay,stm:drawStm,set:drawSet,tch:drawTch,adm:drawAdm})[tab]();const v=document.querySelector(`#p_${tab} .tw`);if(v)v.scrollTop=y;const o=document.querySelector(`#p_${tab} .omr`),m=o?.querySelector('[aria-pressed=true]');if(m)o.scrollLeft=m.offsetLeft-o.offsetLeft-o.clientWidth/2}
const go=t=>{tab=t;try{sessionStorage.setItem('payTab',t)}catch{}draw()};

/* ---- 명세서 한 장 ---- */
function paper(r,k,edit){
  const t=S.teachers[r.n]||{dept:'교육부',pos:'교사'},L=lines(r),n=Math.max(L.length+(edit?2:0),7),cell=(l,i)=>edit?`<td class="i"><input data-l="${i}" data-w="t" value="${esc(l?.t)}"${L.length?'':[' placeholder="예: 프라임 21시간"',''][i?1:0]} aria-label="${i+1}번째 줄 내역" autocomplete="off"></td><td class="i n"><input data-l="${i}" data-w="a" value="${esc(l&&l.a!==''?won(N(l.a)):'')}"${L.length||i?'':' placeholder="예: 45000*21"'} title="${esc(l?.a)}" aria-label="${i+1}번째 줄 금액" autocomplete="off"></td>`:`<td>${esc(l?.t)}</td><td class="n">${l&&l.a!==''?won(N(l.a)):''}</td>`;
  const who=(f,l)=>edit?`<td class="i c"><input data-p="${f}" value="${esc(t[f])}" aria-label="${l}" autocomplete="off"></td>`:`<td class="c">${esc(t[f])}</td>`;
  const D=[[fixed(r)?'공제 (4대보험 등)':'원천세 3.3%',won(taxOf(r))]];D.push(['산재보험 0.35%',won(sanOf(r))],['(회사 0.35% 지원)','']);let b='';
  for(let i=0;i<n;i++)b+=`<tr>${cell(L[i],i)}<td>${D[i]?.[0]||''}</td><td class="n">${D[i]?.[1]||''}</td></tr>`;
  return`<div class="paper"><h2>${mName(k)} 수수료 명세서</h2><table><tr><td class="l">성명</td><td class="c">${esc(r.n)}</td><td class="l">지급월</td><td class="c">${yName(k)}</td></tr><tr><td class="l">부서</td>${who('dept','부서')}<td class="l">직위</td>${who('pos','직위')}</tr></table><table><tr><td class="l" colspan="2">급여 내역</td><td class="l" colspan="2">공제 내역</td></tr>${b}<tr class="tt"><td>급여총액</td><td class="n">${won(pay(r))}</td><td>공제총액</td><td class="n">${won(taxOf(r)+sanOf(r))}</td></tr></table><div class="pf"><span>${CO}</span><b>차감지급액</b><strong>${won(net(r))}원</strong></div></div>`}
/* 직접 쓰기 시작할 때 지난 명세서 내역을 가져올 수 있다 */
const past=r=>{if(!r.direct||lines(r).length)return;for(const k of Object.keys(S.months).filter(k=>k<ym).sort().reverse()){const p=rows(k).find(q=>q.n===r.n&&pay(q)>0);if(p)return{k,r:p}}};
function drawDlg(){
  const r=rows().find(r=>r.n===open_);$('#bg').hidden=!r;document.body.style.overflow=r?'hidden':'';if(!r)return;const d=lsum(r)-pay(r),t0=S.teachers[r.n]||{phone:''};
  $('#bg').innerHTML=`<div id="dlg" role="dialog" aria-modal="true" aria-label="${esc(r.n)} 수수료명세서"><div class="dh"><h3>${esc(r.n)} 선생님 ${mName(ym)}</h3>${r.lines&&!r.direct?'<button class="btn s" data-a="rl">자동 내역으로</button>':''}<button class="btn s" data-a="p1">인쇄 · PDF</button><button class="btn s" data-a="x1">엑셀 받기</button><button class="btn s" data-a="cl">닫기</button></div><div class="db">${paper(r,ym,true)}${match(r)?'<p class="dn">내역과 금액 칸을 눌러 고칠 수 있습니다. 예: 프라임 21시간, 45000*21</p>':`<p class="dn r">내역 합계가 수당명세서보다 ${won(Math.abs(d))}원 ${d>0?'많습니다':'적습니다'}. 내역을 고치거나, 아래 버튼으로 수당명세서를 이 내역에 맞추세요.</p><p class="dn"><button class="btn s" data-a="fit">수당명세서를 이 내역에 맞추기</button></p>`}<div class="ml"><label for="dtax">세금</label><input class="in" id="dtax" style="flex:0 1 130px" value="${esc(fmt(r.tax))}" placeholder="3.3% 자동" autocomplete="off">${past(r)?`<button class="btn s" data-a="past">${mName(past(r).k)} 내역 불러오기</button>`:''}</div>${r.memo?`<p class="dn">비고 (보내지 않음): ${esc(r.memo)}</p>`:''}<div class="ml"><label for="de">받는 메일</label><input class="in" id="de" type="email" value="${esc(mail(r.n))}" placeholder="메일 주소"><button class="btn pri" data-s="${esc(r.n)}">메일 보내기</button></div><div class="ml"><label for="dp">휴대폰</label><input class="in" id="dp" type="tel" value="${esc(t0.phone)}" placeholder="010-0000-0000" autocomplete="off"><button class="btn" data-a="sms">${PHONE?'문자 쓰기':'문자 내용 복사'}</button></div></div></div>`}

/* ---- 엑셀 만들기 ---- */
let ej;const excel=()=>ej||=new Promise((ok,no)=>{const s=document.createElement('script');s.src='../lib/exceljs.min.js';s.onload=()=>ok(window.ExcelJS);s.onerror=()=>{ej=null;no(Error('엑셀 도구를 불러오지 못했습니다'))};document.head.append(s)});
const fill=c=>({type:'pattern',pattern:'solid',fgColor:{argb:'FF'+c}}),thin={style:'thin'},box={top:thin,left:thin,bottom:thin,right:thin};
const cx=a=>{const s=String(a).replace(/[,\s=]/g,'');return/^[\d.+*\-/()]+$/.test(s)&&/[*+\-/]/.test(s)?{formula:s,result:N(a)}:N(a)};
const LN={style:'thin',color:{argb:'FFD0D0D0'}},DK={style:'thin',color:{argb:'FF333333'}},GY='F5F5F5';
function sheetStm(wb,r,k){
  const ws=wb.addWorksheet(r.n.replace(/[\\/*?:[\]]/g,' ').slice(0,31),{views:[{showGridLines:false}],pageSetup:{paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:1,horizontalCentered:true}}),t=S.teachers[r.n]||{dept:'교육부',pos:'교사'},L=lines(r),W='#,##0';
  ws.columns=[{width:3},{width:27},{width:18},{width:22},{width:18}];
  const put=(a,v,o={})=>{const c=ws.getCell(a);if(v!=null)c.value=v;c.font={name:'맑은 고딕',size:o.z||11,bold:!!o.b,color:{argb:'FF1C1D1B'}};c.alignment={vertical:'middle',horizontal:o.h||'left',indent:o.h==='center'?0:1,shrinkToFit:o.h==='center'};if(o.f)c.fill=fill(o.f);if(o.x!==0)c.border=o.d?{top:DK,bottom:DK,left:LN,right:LN}:{top:LN,bottom:LN,left:LN,right:LN};if(o.h==='right')c.numFmt=W;return c},lab={f:GY,h:'center',b:1},num={h:'right'};
  ws.mergeCells('B2:E2');put('B2',`${mName(k)} 수수료 명세서`,{z:18,b:1,h:'center',x:0});
  put('B4','성명',lab);put('C4',r.n,{h:'center'});put('D4','지급월',lab);put('E4',yName(k),{h:'center'});put('B5','부서',lab);put('C5',t.dept||'',{h:'center'});put('D5','직위',lab);put('E5',t.pos||'',{h:'center'});
  for(const[a,v]of[['B7:C7','급여 내역'],['D7:E7','공제 내역']]){ws.mergeCells(a);put(a.slice(0,2),v,lab)}
  const n=Math.max(L.length,7),z=8+n;
  for(let i=0;i<n;i++){put('B'+(8+i),L[i]?.t||'');put('C'+(8+i),L[i]&&L[i].a!==''?cx(L[i].a):null,num);put('D'+(8+i),null);put('E'+(8+i),null,num)}
  put('D8',fixed(r)?'공제 (4대보험 등)':'원천세 3.3%');put('E8',fixed(r)?taxOf(r):{formula:`C${z}*3.3%`,result:taxOf(r)},num);
  {put('D9','산재보험 0.35%');put('E9',{formula:`C${z}*0.35%`,result:sanOf(r)},num);put('D10','(회사 0.35% 지원)')}
  const T={d:1,b:1},TN={...T,h:'right'};put('B'+z,'급여총액',T);put('C'+z,{formula:`SUM(C8:C${z-1})`,result:lsum(r)},TN);put('D'+z,'공제총액',T);put('E'+z,{formula:`SUM(E8:E${z-1})`,result:taxOf(r)+sanOf(r)},TN);
  const e=z+2;put('B'+e,CO,{z:12,b:1,x:0});put('D'+e,'차감지급액',{...T,z:12});put('E'+e,{formula:`C${z}-E${z}`,result:net(r)},{...TN,z:13});
  for(let i=4;i<=e;i++)ws.getRow(i).height=i===6||i===e-1?10:24;ws.getRow(2).height=36;ws.getRow(e).height=30}
function sheetSet(wb,r,k){
  const ws=wb.addWorksheet(r.n.replace(/[\\/*?:[\]]/g,' ').slice(0,31),{views:[{showGridLines:false}],pageSetup:{paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:1,horizontalCentered:true}}),t=S.teachers[r.n]||{},W='#,##0';ws.columns=[{width:3},{width:16},{width:24},{width:16},{width:28}];
  const put=(a,v,o={})=>{const c=ws.getCell(a);if(v!=null)c.value=v;c.font={name:'맑은 고딕',size:o.z||11,bold:!!o.b,color:{argb:'FF1C1D1B'}};c.alignment={vertical:'middle',horizontal:o.h||'left',indent:o.h==='center'?0:1,shrinkToFit:o.h==='center'};if(o.f)c.fill=fill(o.f);if(o.x!==0)c.border=o.d?{top:DK,bottom:DK,left:LN,right:LN}:{top:LN,bottom:LN,left:LN,right:LN};if(o.h==='right')c.numFmt=W},lab={f:GY,h:'center',b:1},c={h:'center'};
  let i=4;const line=(a,b,o={})=>{ws.mergeCells(`B${i}:D${i}`);put('B'+i,a,o);put('E'+i,b,{...o,h:'right'});i++},head=a=>{ws.mergeCells(`B${i}:E${i}`);put('B'+i,a,lab);i++},T={d:1,b:1};
  ws.mergeCells('B2:E2');put('B2',`${mName(k)} 수당 정산서`,{z:18,b:1,h:'center',x:0});
  put('B4','성명',lab);put('C4',r.n,c);put('D4','정산월',lab);put('E4',yName(k),c);put('B5','입금일',lab);put('C5',dot(done(k)),c);put('D5','입금 계좌',lab);put('E5',hide(t.acct),c);
  i=7;head('지급 내역');const a=i;for(const l of lines(r))line(l.t||'수수료',l.a===''?null:cx(l.a));const p=i;line('급여총액',{formula:`SUM(E${a}:E${i-1})`,result:pay(r)},T);
  i++;head('공제 내역');const d=i;dedL(r).forEach(([x,v],j)=>line(x,j===0&&fixed(r)?v:{formula:`E${p}*${j?'0.35%':'3.3%'}`,result:v}));const q=i;line('공제총액',{formula:`SUM(E${d}:E${i-1})`,result:taxOf(r)+sanOf(r)},T);
  i++;put('B'+i,CO,{z:12,b:1,x:0});put('D'+i,'입금액',{...T,z:12});put('E'+i,{formula:`E${p}-E${q}`,result:net(r)},{...T,z:13,h:'right'});for(let j=4;j<=i;j++)ws.getRow(j).height=[6,p+1,q+1].includes(j)?10:24;ws.getRow(2).height=36;ws.getRow(i).height=30}
async function bookSet(L,k){const X=await excel(),wb=new X.Workbook();L.forEach(r=>sheetSet(wb,r,k));return new Uint8Array(await wb.xlsx.writeBuffer())}
async function bookStm(L,k){const X=await excel(),wb=new X.Workbook();L.forEach(r=>sheetStm(wb,r,k));return new Uint8Array(await wb.xlsx.writeBuffer())}
async function bookPay(k){
  const X=await excel(),wb=new X.Workbook(),ws=wb.addWorksheet(mName(k),{views:[{state:'frozen',xSplit:2,ySplit:3}],pageSetup:{paperSize:9,orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0}});
  const H=['분류','성명','주민번호','전화번호','계좌번호','시간당','잼플/영어','잼플','잼플\n시간','기타수수료','창의\n횟수','기본급','수당','산재0.35%',TAX,'급여액','비고'];ws.columns=[6,10,15,15,24,10,10,6,8,13,8,12,13,11,11,13,40].map(width=>({width}));ws.getCell('B1').value=`${mName(k)} 수수료정산리스트`;ws.getCell('B1').font={bold:true,size:16};
  ws.getRow(3).values=H;ws.getRow(3).height=32;ws.getRow(3).eachCell(c=>{c.fill=fill(GY);c.border=box;c.font={bold:true};c.alignment={vertical:'middle',horizontal:'center',wrapText:true}});ws.getCell('O3').numFmt='0.0%';
  let i=4,no=0;const sub=[];for(const g of GR){const L=rows(k).filter(r=>r.g===g);if(!L.length)continue;const s=i;L.forEach((r,j)=>{const t=S.teachers[r.n]||{},q=x=>x===''||x==null?null:cx(x),w=ws.getRow(i);no++;
      w.values=[j===0&&(g==='영어'||g==='원어민')?g:no,r.n,null,t.phone||'',t.acct||'',q(r.rc),q(r.rj),null,q(r.hj),q(r.other),q(r.qc),q(r.base),{formula:`L${i}+G${i}*I${i}+F${i}*K${i}+J${i}`,result:pay(r)},{formula:`M${i}*0.35%`,result:sanOf(r)},fixed(r)?taxOf(r):{formula:`M${i}*$O$3`,result:taxOf(r)},{formula:`M${i}-O${i}-N${i}`,result:net(r)},r.memo||''];
      for(let c=1;c<=17;c++){const x=w.getCell(c);x.border=box;if(c>5&&c<17)x.numFmt=c===9?'#,##0.##':'#,##0'}i++});
    const w=ws.getRow(i);w.getCell(2).value=g+' 합계';for(const c of['M','N','O','P']){const f={M:pay,N:sanOf,O:taxOf,P:net}[c];w.getCell(c).value={formula:`SUM(${c}${s}:${c}${i-1})`,result:L.reduce((t,r)=>t+f(r),0)};w.getCell(c).numFmt='#,##0'}w.font={bold:true};sub.push(i);i++}
  const w=ws.getRow(i+1);w.getCell(2).value='총합계';for(const c of['M','N','O','P']){const f={M:pay,N:sanOf,O:taxOf,P:net}[c];w.getCell(c).value={formula:sub.map(x=>c+x).join('+'),result:rows(k).reduce((t,r)=>t+f(r),0)};w.getCell(c).numFmt='#,##0'}w.font={bold:true};return new Uint8Array(await wb.xlsx.writeBuffer())}
const XT='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const down=(u,name,type=XT)=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([u],{type}));a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)};
const print_=(L,f=paper,name='수수료명세서')=>{$('#print').innerHTML=L.map(r=>f(r,ym)).join('');const t=document.title;document.title=`${mName(ym)} ${name}${L.length===1?'_'+L[0].n:''}`;window.print();document.title=t};

/* ---- 메일 ---- */
const tok={get:()=>{try{return localStorage.getItem('t')}catch{return null}},set:v=>{try{v?localStorage.setItem('t',v):localStorage.removeItem('t')}catch{}}};
const post=async x=>{const r=await fetch(API,{method:'POST',body:JSON.stringify(x)});if(!r.ok)throw Error();return r.json()};
const dg=$('#dg'),show=h=>{dg.innerHTML=h;if(!dg.open)dg.showModal()};
/* 메일은 거래명세서 사이트와 같은 계정, 같은 공용 비밀번호로 보낸다 */
function login(err){return new Promise(ok=>{
  show(`<form><h3>메일 보내기 비밀번호</h3><p>거래명세서 사이트에 들어갈 때 쓰는 공용 비밀번호입니다. 이 컴퓨터에서 한 번만 적으면 됩니다.</p><label class="fl">비밀번호<input class="in" type="password" name="p" autocomplete="current-password" required></label><p class="r" role="alert">${err||''}</p><div class="ba"><button type="button" class="btn" name="c">취소</button><button class="btn pri" name="b">확인</button></div></form>`);
  const f=dg.querySelector('form'),m=f.querySelector('.r'),end=v=>{dg.onclose=null;dg.close();ok(v)};f.p.focus();dg.onclose=()=>ok(false);f.c.onclick=()=>end(false);
  f.onsubmit=async e=>{e.preventDefault();f.b.disabled=true;m.textContent='';try{const r=await post({a:'login',pw:f.p.value});if(r.t){tok.set(r.t);return end(true)}m.textContent=r.error==='wrong'?'비밀번호가 맞지 않습니다.':r.error==='wait'?'여러 번 틀렸습니다. 10분 뒤에 다시 해 주세요.':'확인하지 못했습니다. 잠시 뒤 다시 해 주세요.'}catch{m.textContent='연결하지 못했습니다. 인터넷을 확인하세요.'}f.b.disabled=false}})}
const KIND={stm:{t:'수수료명세서',f:'sent',book:(...a)=>bookStm(...a),text:(...a)=>text(...a)},set:{t:'수당정산서',f:'st',book:(...a)=>bookSet(...a),text:(...a)=>textSet(...a)}};
function sendDlg(L,picked,kind='stm'){const K=KIND[kind],F=K.f;
  if(!L.length)return;const k=ym;L=[...L];const ready=r=>isMail(mail(r.n))&&match(r)&&pay(r)>0,on=new Set(L.filter(r=>ready(r)&&(picked||L.length===1||!r[F])).map(r=>r.n));
  show(`<h3>${mName(k)} ${K.t} 메일 보내기</h3><p>선생님마다 본인 것만 엑셀로 붙여 한 통씩 보냅니다. 메일 주소가 없으면 여기에 바로 적으세요.</p><div class="sl">${L.map((r,i)=>{const[t,c]=state(r,F);return`<div data-r="${i}"><input type="checkbox" aria-label="${esc(r.n)} 보내기"><b>${esc(r.n)}</b><input class="in" type="email" value="${esc(mail(r.n))}" placeholder="메일 주소 적기" aria-label="${esc(r.n)} 메일 주소"><span class="a">${won(net(r))}</span><span class="st"><span class="tag ${c}">${t==='내역 확인'?t:r[F]?(same(r,r[F])?'보냄':t.replace('보낸 뒤 ','')):t}</span></span></div>`}).join('')}</div><div class="ba"><button class="btn" id="sc">나중에</button><button class="btn pri" id="sg"></button></div>`);
  const upd=()=>{dg.querySelectorAll('[data-r]').forEach(d=>{const r=L[d.dataset.r],c=d.querySelector('[type=checkbox]');c.disabled=!ready(r);c.checked=on.has(r.n)&&ready(r)});const n=L.filter(r=>on.has(r.n)&&ready(r)).length,b=$('#sg');b.disabled=!n;b.textContent=n?`${n}명에게 보내기`:'보낼 선생님 없음'};upd();
  dg.onclose=draw;
  dg.querySelector('.sl').onchange=e=>{const r=L[e.target.closest('[data-r]').dataset.r];if(e.target.type==='checkbox')e.target.checked?on.add(r.n):on.delete(r.n);else{const v=e.target.value.trim();e.target.classList.toggle('bad',!!v&&!isMail(v));teacher(r.n).email=v;save();isMail(v)?on.add(r.n):on.delete(r.n)}upd()};
  $('#sc').onclick=()=>dg.close();$('#sg').onclick=()=>deliver(k,L.filter(r=>on.has(r.n)&&ready(r)),kind)}
const text=(r,k)=>({subject:`[${CO}] ${yName(k)} 수수료명세서 - ${r.n} 선생님`,body:`${r.n} 선생님, 안녕하세요.\n${CO}입니다.\n\n${yName(k)} 수수료명세서를 보내드립니다.\n\n${lines(r).filter(l=>l.t||l.a!=='').map(l=>l.a===''?l.t:`- ${l.t||'수수료'}: ${won(N(l.a))}원`).join('\n')}\n\n급여총액: ${won(pay(r))}원\n공제총액: ${won(taxOf(r)+sanOf(r))}원\n차감지급액: ${won(net(r))}원\n\n자세한 내용은 첨부한 명세서를 확인해 주세요.\n이번 달도 아이들과 함께해 주셔서 감사합니다.`});
const textSet=(r,k)=>({subject:`[${CO}] ${yName(k)} 수당정산서 - ${r.n} 선생님`,body:`${r.n} 선생님, 안녕하세요.\n${CO}입니다.\n\n${yName(k)} 수당이 ${dot(done(k))}에 입금되어 정산서를 보내드립니다.\n\n${lines(r).filter(l=>l.t||l.a!=='').map(l=>l.a===''?l.t:`- ${l.t||'수수료'}: ${won(N(l.a))}원`).join('\n')}\n\n급여총액: ${won(pay(r))}원\n공제총액: ${won(taxOf(r)+sanOf(r))}원\n입금액: ${won(net(r))}원\n입금 계좌: ${hide(S.teachers[r.n]?.acct)||'-'}\n\n금액이나 계좌가 다르면 이 메일로 답장해 주세요.\n한 달 동안 아이들과 함께해 주셔서 감사합니다.`});
/* 보낸 뒤에 되돌리면 보낸 기록이 사라지므로 되돌리기를 닫는다 */
const noUndo=()=>{undo=null;$('#un').hidden=true};

/* ---- 입금 문자: 솔라피로 한 번에 보낸다. 키는 이 브라우저에만 있고 백업 파일에도 넣지 않는다 ---- */
const MK='edu-pay-sms',MSG=`[${CO}] {이름} 선생님, {월} 수당이 입금되었습니다. 감사합니다.`,sconf=()=>{try{return JSON.parse(localStorage.getItem(MK))||{}}catch{return{}}};
const smsReady=()=>{const c=sconf();return!!(c.key&&c.sec&&c.from)},bytes=t=>[...t].reduce((n,c)=>n+(c.charCodeAt(0)>127?2:1),0),fillIn=(t,r,k)=>t.replaceAll('{이름}',r.n).replaceAll('{월}',mName(k)).replaceAll('{금액}',won(net(r))+'원').replaceAll('{입금일}',dot(done(k)));
async function sol(path,body,c=sconf()){
  const date=new Date().toISOString(),salt=crypto.randomUUID().replaceAll('-',''),e=new TextEncoder(),k=await crypto.subtle.importKey('raw',e.encode(c.sec),{name:'HMAC',hash:'SHA-256'},false,['sign']),sig=[...new Uint8Array(await crypto.subtle.sign('HMAC',k,e.encode(date+salt)))].map(b=>b.toString(16).padStart(2,'0')).join('');
  const r=await fetch('https://api.solapi.com'+path,{method:body?'POST':'GET',headers:{Authorization:`HMAC-SHA256 apiKey=${c.key}, date=${date}, salt=${salt}, signature=${sig}`,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  return{ok:r.ok,d:await r.json().catch(()=>({}))}}
const solErr=d=>{const f=d.failedMessageList?.[0];return String(f?.statusMessage||d.errorMessage||'알 수 없는 오류').slice(0,140)};
function smsConf(back){const c=sconf();
  show(`<form><h3>문자 설정</h3><p>솔라피(solapi.com)에 가입하고 보내는 번호를 등록한 뒤, 콘솔의 API Key 관리에서 받은 값을 적으세요. 이 컴퓨터에만 저장됩니다.</p><label class="fl">API Key<input class="in" name="k" value="${esc(c.key)}" autocomplete="off" required></label><label class="fl">API Secret<input class="in" type="password" name="s" value="${esc(c.sec)}" autocomplete="off" required></label><label class="fl">보내는 번호 (솔라피에 등록한 번호)<input class="in" type="tel" name="f" value="${esc(c.from)}" autocomplete="off" required></label><p class="r" role="alert"></p><div class="ba">${c.key?'<button type="button" class="btn red" name="x" style="margin-right:auto">설정 지우기</button>':''}<button type="button" class="btn" name="c">취소</button><button class="btn pri" name="b">확인하고 저장</button></div></form>`);
  const f=dg.querySelector('form'),m=f.querySelector('.r');dg.onclose=null;f.c.onclick=()=>dg.close();if(f.x)f.x.onclick=()=>{localStorage.removeItem(MK);dg.close();say('문자 설정을 지웠습니다')};
  f.onsubmit=async e=>{e.preventDefault();const v={key:f.k.value.trim(),sec:f.s.value.trim(),from:f.f.value.replace(/\D/g,''),msg:c.msg};if(v.from.length<8)return m.textContent='보내는 번호를 확인하세요.';f.b.disabled=true;m.textContent='';
    try{const a=await sol('/cash/v1/balance',null,v);if(!a.ok){m.textContent='솔라피에서 확인하지 못했습니다: '+solErr(a.d);f.b.disabled=false;return}localStorage.setItem(MK,JSON.stringify(v));dg.close();say('문자 설정을 저장했습니다'+(typeof a.d.balance==='number'?`. 솔라피 잔액 ${won(a.d.balance)}원`:''));if(back)back()}catch{m.textContent='솔라피에 연결하지 못했습니다. 인터넷을 확인하세요.';f.b.disabled=false}}}
function textDlg(L,picked){
  const k=ym;L=[...L];const ready=r=>isTel(tel(r.n)),on=new Set(L.filter(r=>ready(r)&&(picked||L.length===1||!r.tx)).map(r=>r.n)),set=smsReady();
  show(`<h3>${mName(k)} 입금 문자 보내기</h3><label class="fl" style="margin-top:12px;margin-bottom:4px">문자 내용<textarea class="in" id="tm" rows="2">${esc(sconf().msg||MSG)}</textarea></label><p id="tp" style="margin:4px 0 10px;font-size:13px"></p><div class="sl">${L.map((r,i)=>{const[t,c]=txState(r);return`<div data-r="${i}"><input type="checkbox" aria-label="${esc(r.n)} 보내기"><b>${esc(r.n)}</b><input class="in" type="tel" value="${esc(S.teachers[r.n]?.phone)}" placeholder="휴대폰 번호 적기" aria-label="${esc(r.n)} 휴대폰"><span class="a">${won(net(r))}</span><span class="st"><span class="tag ${c}">${r.tx?.st==='?'?'확인 필요':r.tx?'보냄':t}</span></span></div>`}).join('')}</div>${set?'':'<p class="r" style="margin-bottom:0">한 번에 보내려면 문자 설정이 먼저 필요합니다. 지금은 번호와 내용을 복사해 휴대폰에서 보낼 수 있습니다.</p>'}<div class="ba">${set?'':'<button class="btn" id="t1">번호 복사</button><button class="btn" id="t2">내용 복사</button>'}<button class="btn" id="sc">나중에</button><button class="btn pri" id="sg"></button></div>`);
  const pick=()=>L.filter(r=>on.has(r.n)&&ready(r)),msg=()=>$('#tm').value.trim(),upd=()=>{dg.querySelectorAll('[data-r]').forEach(d=>{const r=L[d.dataset.r],c=d.querySelector('[type=checkbox]');c.disabled=!ready(r);c.checked=on.has(r.n)&&ready(r)});const P=pick(),n=P.length,b=$('#sg'),x=P[0]||L[0],cost=P.reduce((t,r)=>t+(bytes(fillIn(msg(),r,k))>90?45:18),0);b.disabled=set&&(!n||!msg());b.textContent=!set?'문자 설정하기':n?`${n}명에게 문자 보내기`:'보낼 선생님 없음';$('#tp').textContent=`보기: ${fillIn(msg(),x,k)}\n{이름} {월} {금액} {입금일}은 선생님마다 바뀝니다.${n?` 예상 비용 약 ${won(cost)}원 (부가세 별도)`:''}`};upd();
  dg.onclose=draw;$('#tm').oninput=()=>{upd();if(set)localStorage.setItem(MK,JSON.stringify({...sconf(),msg:msg()}))};
  dg.querySelector('.sl').onchange=e=>{const r=L[e.target.closest('[data-r]').dataset.r];if(e.target.type==='checkbox')e.target.checked?on.add(r.n):on.delete(r.n);else{teacher(r.n).phone=e.target.value.trim();save();e.target.classList.toggle('bad',!!e.target.value&&!ready(r));ready(r)?on.add(r.n):on.delete(r.n)}upd()};
  const copy=async t=>{try{await navigator.clipboard.writeText(t);say('복사했습니다')}catch{say('복사하지 못했습니다')}};
  if(!set){$('#t1').onclick=()=>{const P=pick();P.length?copy(P.map(r=>tel(r.n)).join('\n')):say('휴대폰 번호가 있는 선생님을 고르세요')};$('#t2').onclick=()=>copy(msg().replace(/\s*\{이름\}\s*/g,' ').replaceAll('{월}',mName(k)).replaceAll('{입금일}',dot(done(k))).replace(/\s*\{금액\}\s*/g,' '))}
  $('#sc').onclick=()=>dg.close();$('#sg').onclick=()=>set?textSend(k,pick(),msg()):smsConf(()=>textDlg(L,picked))}
async function textSend(k,L,msg){
  if(busy||!L.length)return;busy=true;let ok=0,err='';dg.onclose=null;dg.oncancel=e=>e.preventDefault();show(`<h3>문자 보내는 중</h3><p>${L.length}명에게 보내고 있습니다.</p>`);
  try{const from=sconf().from,at=Date.now();let a;try{a=await sol('/messages/v4/send-many/detail',{messages:L.map(r=>({to:tel(r.n),from,text:fillIn(msg,r,k)})),allowDuplicates:true})}
    catch{for(const r of L)r.tx={at,to:tel(r.n),st:'?'};noUndo();save();err='문자가 갔는지 확인하지 못했습니다. 다시 보내기 전에 솔라피 콘솔의 발송 내역을 확인하세요.'}
    if(a&&!a.ok)err='보내지 못했습니다: '+solErr(a.d);
    else if(a){const F=new Map((a.d.failedMessageList||[]).map(m=>[m.to,m.statusMessage]));for(const r of L)if(!F.has(tel(r.n))){r.tx={at,to:tel(r.n)};ok++}if(ok){noUndo();save()}err=L.filter(r=>F.has(tel(r.n))).map(r=>`${r.n}: ${F.get(tel(r.n))||'보내지 못함'}`).join('\n')}
    show(`<h3>${ok}명에게 문자를 보냈습니다</h3><p${err?' class="r"':''}>${esc(err||'휴대폰에 도착하기까지 조금 걸릴 수 있습니다.')}</p><div class="ba"><button class="btn pri" id="sc">확인</button></div>`);$('#sc').onclick=()=>dg.close()
  }finally{busy=false;dg.oncancel=null;draw()}}
/* 문자: 휴대폰에서는 문자 앱을 열고, 컴퓨터에서는 내용을 복사한다 */
const PHONE=/Android|iPhone|iPad/i.test(navigator.userAgent),smsText=(r,k)=>`[${CO}] ${mName(k)} 수수료명세서\n${r.n} 선생님, 안녕하세요.\n\n${lines(r).filter(l=>l.t||l.a!=='').map(l=>l.a===''?l.t:`- ${l.t||'수수료'}: ${won(N(l.a))}원`).join('\n')}\n\n급여총액 ${won(pay(r))}원\n공제총액 ${won(taxOf(r)+sanOf(r))}원\n차감지급액 ${won(net(r))}원\n\n감사합니다.`;
async function sms(){const r=one(),tel=$('#dp').value.replace(/[^\d+]/g,'');if(!pay(r)||!match(r))return say('명세서 금액을 먼저 맞춰 주세요');
  if(PHONE){if(tel.length<9)return say('휴대폰 번호를 적으세요');location.href=`sms:${tel}?&body=${encodeURIComponent(smsText(r,ym))}`;return}
  try{await navigator.clipboard.writeText(smsText(r,ym));say('문자 내용을 복사했습니다. 휴대폰과 연결, 카카오톡 등에 붙여넣으세요')}catch{say('복사하지 못했습니다')}}
async function deliver(k,L,kind='stm'){
  if(busy)return;busy=true;const K=KIND[kind],F=K.f;let ok=0,stop='';const fail=[];
  try{if(!tok.get()&&!await login()){say('메일을 보내지 않았습니다');return}
    for(let i=0;i<L.length;i++){const r=L[i],to=mail(r.n);dg.onclose=null;dg.oncancel=e=>e.preventDefault();show(`<h3>메일 보내는 중</h3><p>${i+1} / ${L.length}  ${esc(r.n)} 선생님\n끝날 때까지 창을 닫지 마세요.</p><div style="height:18px"></div>`);
      let u;try{u=await K.book([r],k)}catch(e){stop='엑셀 도구를 불러오지 못했습니다. 인터넷을 확인하세요.';break}
      let s='';for(let j=0;j<u.length;j+=8192)s+=String.fromCharCode(...u.subarray(j,j+8192));
      const msg={a:'mail',to:[to],name:S.conf.name||CO,replyTo:S.conf.reply||'',...K.text(r,k),attachments:[{filename:`${mName(k)} ${K.t}_${r.n}.xlsx`,mimeType:XT,content:btoa(s)}]};
      /* 응답을 못 받으면 이미 나갔을 수 있으므로 다시 보내지 않는다 */
      let a;try{a=await post({t:tok.get(),...msg});if(a.error==='login'){tok.set('');dg.oncancel=null;if(!await login()){stop='비밀번호를 확인하지 못해 멈췄습니다.';break}dg.oncancel=e=>e.preventDefault();a=await post({t:tok.get(),...msg})}}catch{r[F]={at:Date.now(),to,total:net(r),st:'?'};noUndo();save();stop=`${r.n} 선생님 메일이 갔는지 확인하지 못했습니다. Gmail 보낸편지함을 확인하세요.`;break}
      if(a.error==='quota'){stop='오늘 보낼 수 있는 메일 수(하루 100명)를 다 썼습니다. 나머지는 내일 보내세요.';break}
      if(a.error==='login'){stop='다시 로그인해 주세요.';break}
      if(a.error){fail.push(`${r.n}: ${a.error==='bad'?'메일 주소를 확인하세요':String(a.detail||a.error).slice(0,80)}`);continue}
      r[F]={at:Date.now(),to,total:net(r)};ok++;noUndo();save()}
    show(`<h3>${ok}명에게 보냈습니다</h3><p${stop||fail.length?' class="r"':''}>${esc([stop,...fail].filter(Boolean).join('\n')||'모두 잘 보냈습니다.')}</p><div class="ba"><button class="btn pri" id="sc">확인</button></div>`);$('#sc').onclick=()=>dg.close();
  }finally{busy=false;dg.oncancel=null;draw();drawDlg()}}
function newDlg(){
  show(`<form><h3>${yName(ym)} 수수료명세서 쓰기</h3><p>성명을 적거나 고르면 빈 명세서가 열립니다. 적은 금액은 수당명세서에도 들어갑니다.</p><label class="fl">선생님 성명<input class="in" name="n" list="names" autocomplete="off" required></label><div class="ba"><button type="button" class="btn" name="c">취소</button><button class="btn pri">쓰기</button></div></form>`);
  const f=dg.querySelector('form');dg.onclose=null;f.n.focus();f.c.onclick=()=>dg.close();
  f.onsubmit=e=>{e.preventDefault();const n=f.n.value.trim().replace(/\s+/g,' ');if(!n)return;const M=S.months[ym]||(S.months[ym]={rows:[]}),old=M.rows.find(r=>r.n===n);
    if(!old)M.rows.push({n,g:S.teachers[n]?.g||'강사',base:'',rj:'',hj:'',rc:'',qc:'',other:'',tax:'',memo:'',lines:[],direct:true});else if(!pay(old)){old.direct=true;old.lines=[]}else say('이미 있는 명세서를 열었습니다');
    dg.close();open_=n;drawDlg();$('#bg [data-l="0"]')?.focus()}}
function confDlg(){show(`<form><h3>보내는 사람 설정</h3><p>메일은 거래명세서 사이트와 같은 구글 계정으로 나갑니다.</p><label class="fl">받는 분에게 보일 이름<input class="in" name="n" value="${esc(S.conf.name)}"></label><label class="fl">답장 받을 주소 (선택)<input class="in" type="email" name="r" value="${esc(S.conf.reply)}"></label><div class="ba"><button type="button" class="btn" name="c">취소</button><button class="btn pri">저장</button></div></form>`);const f=dg.querySelector('form');dg.onclose=null;f.c.onclick=()=>dg.close();f.onsubmit=e=>{e.preventDefault();S.conf.name=f.n.value.trim();S.conf.reply=f.r.value.trim();save();dg.close();say('저장했습니다')}}

/* ---- 누르기 ---- */
const mark=t=>{undo=JSON.stringify(S);const m=ym;return()=>{save({k:'수정',m,x:t});draw();canUndo(t)}};
const one=()=>rows().find(r=>r.n===open_),wrap=async f=>{try{say('만드는 중');await f();$('#msg').hidden=true}catch(e){say(e.message||'만들지 못했습니다')}};
const ACT={lock,done(){const d=$('#pd').value;if(!d||d>today())return say('입금일은 오늘이나 지난 날짜로 고르세요');const bad=payable().filter(r=>!match(r));if(bad.length)return say(`내역 합계가 다른 명세서를 먼저 고치세요: ${bad.map(r=>r.n).join(', ')}`);S.months[ym].done=d;save();draw();say(`${mName(ym)} 정산을 완료했습니다. 이제 메일과 문자를 보낼 수 있습니다`)},undone(){delete S.months[ym].done;save();draw()},
  smail:()=>sendDlg(chosen2(),sel2.size>0,'set'),stext:()=>textDlg(chosen2(),sel2.size>0),smsc:()=>smsConf(),unpick2(){sel2.clear();draw()},p2:()=>print_(chosen2(),paperSet,'수당정산서'),lx:()=>wrap(async()=>{const X=await excel(),wb=new X.Workbook(),ws=wb.addWorksheet('작업 기록');ws.columns=[18,10,14,12,90].map(width=>({width}));ws.addRow(['시각','작업','월','선생님','내용']).font={bold:true};for(const e of logs().reverse())ws.addRow([when(e.at),e.k,e.m?yName(e.m):'',e.w||'',what(e)]);down(new Uint8Array(await wb.xlsx.writeBuffer()),'작업 기록.xlsx')}),sms,xl:()=>wrap(async()=>down(await bookPay(ym),`${yName(ym)} 특별활동 수당명세서.xlsx`)),stm:()=>go('stm'),
  prev(){const d=mark(`${mName(prevKey())} 명단을 불러왔습니다. 시간과 횟수를 적으세요`);S.months[ym]={rows:rows(prevKey()).map(({lines,sent,st,tx,direct,...r})=>({...r,hj:'',qc:'',other:''}))};d()},
  clr(){const d=mark(`${mName(ym)} 자료를 지웠습니다`);delete S.months[ym];d()},
  pall:()=>print_(chosen()),xall:()=>wrap(async()=>down(await bookStm(chosen(),ym),`${yName(ym)} 수수료명세서${sel.size?` ${sel.size}명`:' 전체'}.xlsx`)),send:()=>sendDlg(chosen(),sel.size>0),pick(){sel=new Set(payable().filter(r=>!r.sent&&pay(r)>0).map(r=>r.n));draw();if(!sel.size)say('안 보낸 선생님이 없습니다')},unpick(){sel.clear();draw()},conf:confDlg,
  p1:()=>print_([one()]),x1:()=>wrap(async()=>down(await bookStm([one()],ym),`${mName(ym)} 수수료명세서_${open_}.xlsx`)),nw:newDlg,fit(){const r=one();r.lines=lines(r).map(l=>({...l}));r.direct=true;sync(r);save();drawDlg()},past(){const r=one(),p=past(r).r;r.lines=lines(p).map(l=>({...l}));r.tax=fixed(p)?p.tax:'';sync(r);teacher(r.n).g=r.g;save();drawDlg()},
  cl(){const r=one();if(r?.direct&&!r.lines?.length&&!r.sent){rows().splice(rows().indexOf(r),1);if(!rows().length)delete S.months[ym];save()}open_='';drawDlg();draw()},rl(){delete one().lines;save();drawDlg()},
  tx:()=>wrap(async()=>{const X=await excel(),wb=new X.Workbook(),ws=wb.addWorksheet('선생님 명단');ws.columns=[10,8,28,16,28,10,10].map(width=>({width}));ws.addRow(['성명','구분','메일 주소','전화번호','계좌번호','부서','직위']).font={bold:true};for(const[n,t]of Object.entries(S.teachers))ws.addRow([n,t.g,t.email,t.phone,t.acct,t.dept,t.pos]);down(new Uint8Array(await wb.xlsx.writeBuffer()),'선생님 명단.xlsx')}),
  bk:()=>down(JSON.stringify(S),`수수료명세서 백업 ${new Date().toLocaleDateString('sv')}.json`,'application/json'),
  rs(){const i=document.createElement('input');i.type='file';i.accept='.json';i.onchange=async()=>{try{const v=JSON.parse(await i.files[0].text());if(!v.months||!v.teachers)throw 0;const d=mark('백업을 불러왔습니다');S={...blank(),...v};ym=Object.keys(S.months).sort().at(-1)||ym;d()}catch{say('백업 파일이 아닙니다')}};i.click()},
  tadd(){const n=$('#nn').value.trim(),e=$('#ne').value.trim();if(!n)return say('성명을 적으세요');if(S.teachers[n])return say('이미 있는 이름입니다');if(e&&!isMail(e))return say('메일 주소를 확인하세요');teacher(n).email=e;save();draw();say(`${n} 선생님을 추가했습니다`)}};
document.addEventListener('click',e=>{
  if(e.target.id==='bg')return ACT.cl();const b=e.target.closest('button');if(!b||b.disabled)return;const d=b.dataset;
  if(b.id.startsWith('t_'))go(b.id.slice(2));else if(d.a)ACT[d.a]();else if(d.so){const[t,k]=d.so.split('|'),o=SO[t];if(o?.[0]!==k)SO[t]=[k,1];else if(o[1]>0)SO[t]=[k,-1];else delete SO[t];draw();{const h=document.querySelector(`[data-so="${d.so}"]`),w=h?.closest('.tw');h?.focus({preventScroll:true});if(w)w.scrollTop=0}}else if(d.lf!=null){lf=d.lf;draw()}else if(d.v)viewSet(d.v);else if(d.gm){ym=d.gm;sel.clear();sel2.clear();extra={};go('pay')}else if(d.more){extra[d.more]=(extra[d.more]||0)+5;draw()}else if(d.m){ym=d.m;sel.clear();sel2.clear();extra={};draw()}else if(d.y){sel.clear();sel2.clear();extra={};ym=Object.keys(S.months).filter(k=>k.startsWith(d.y)&&rows(k).length).sort().at(-1)||d.y+ym.slice(4);draw()}
  else if(d.o){open_=d.o;drawDlg()}else if(d.s){const de=$('#de');if(de&&!$('#bg').hidden)teacher(d.s).email=de.value.trim(),save();const r=rows().find(r=>r.n===d.s);if(!pay(r))return say('금액을 먼저 적으세요');if(!match(r))return say('내역 합계를 먼저 맞춰 주세요');sendDlg([r])}
  else if(d.del){const r=rows()[d.del],f=mark(`${r.n||'빈'} 줄을 지웠습니다`);rows().splice(d.del,1);f()}
  else if(d.td){const f=mark(`${d.td} 선생님을 명단에서 지웠습니다`);delete S.teachers[d.td];f()}
  else if(b.id==='ub'){if(undo){S={...blank(),...JSON.parse(undo)};undo=null;save({k:'수정',x:'되돌리기'});if(dg.open)dg.close();draw()}$('#un').hidden=true}else if(b.id==='uc')$('#un').hidden=true});
document.addEventListener('change',e=>{const x=e.target,d=x.dataset;
  if(x.id==='f1'){const f=[...x.files];x.value='';if(f.length)take(f);return}
  if(x.id==='auto'){S.conf.auto=x.checked;save();return say(x.checked?'이제 엑셀을 넣으면 가장 최근 달 명세서가 바로 나갑니다. 이미 보낸 선생님은 빼고 보냅니다.':'보내기 전에 목록을 먼저 보여 줍니다')}
  if(d.f){const tr=x.closest('tr');if(tr.dataset.b!=null&&!x.value.trim())return;
    if(tr.dataset.b!=null&&(d.f==='phone'||d.f==='acct')){x.value='';return say('성명을 먼저 적으세요')}
    if(tr.dataset.b!=null&&d.f==='n'&&rows().some(q=>q.n===x.value.trim())){x.value='';return say('이 달에 이미 있는 이름입니다')}
    if(tr.dataset.b!=null){const M=S.months[ym]||(S.months[ym]={rows:[]});tr.dataset.i=tr.dataset.made=M.rows.push(fresh(tr.dataset.g))-1;delete tr.dataset.b}
    const r=rows()[tr.dataset.i];if(tr.dataset.made!=null)redraw();
    if(d.f==='phone'||d.f==='acct'){if(!r.n){x.value='';return say('성명을 먼저 적으세요')}teacher(r.n)[d.f]=x.value.trim();return save()}
    else if(d.f==='n'){const n=x.value.trim();if(n&&rows().some(q=>q!==r&&q.n===n)){x.value=r.n;return say('이 달에 이미 있는 이름입니다')}const known=S.teachers[n],was=r.n;if(n===was)return;r.n=n;if(n)teacher(n);if(n&&!known)S.teachers[n].g=r.g;
      if(n)follow(r,was);save();return redraw()}
    else if(d.f==='memo')r.memo=x.value.trim();
    else{if(d.f!=='tax')delete r.direct;r[d.f]=clean(x.value);x.classList.toggle('bad',isNaN(calc(r[d.f])));x.value=fmt(r[d.f])}
    save();if(tr.querySelector('[data-c=pay]'))sums();return}
  if(d.sel2!=null){x.checked?sel2.add(d.sel2):sel2.delete(d.sel2);draw();return[...document.querySelectorAll('[data-sel2]')].find(i=>i.dataset.sel2===d.sel2)?.focus()}
  if(x.id==='sa2'){for(const r of payable().filter(r=>pay(r)>0&&r.n.includes(find2)))x.checked?sel2.add(r.n):sel2.delete(r.n);draw();return $('#sa2')?.focus()}
  if(d.ph){teacher(d.ph).phone=x.value.trim();save();if(x.value&&!isTel(tel(d.ph)))say('휴대폰 번호를 확인하세요');return setTimeout(()=>{const a=document.activeElement?.dataset?.ph;draw();if(a)[...document.querySelectorAll('[data-ph]')].find(i=>i.dataset.ph===a)?.focus()})}
  if(d.sel!=null){x.checked?sel.add(d.sel):sel.delete(d.sel);draw();return[...document.querySelectorAll('[data-sel]')].find(i=>i.dataset.sel===d.sel)?.focus()}
  if(x.id==='sa'){for(const r of payable().filter(r=>r.n.includes(find)))x.checked?sel.add(r.n):sel.delete(r.n);draw();return $('#sa')?.focus()}
  if(d.em){teacher(d.em).email=x.value.trim();save();if(x.value&&!isMail(x.value.trim()))say('메일 주소를 확인하세요');return setTimeout(()=>{const a=document.activeElement?.dataset?.em;draw();if(a)[...document.querySelectorAll('[data-em]')].find(i=>i.dataset.em===a)?.focus()})}
  if(d.k){const n=d.n;if(d.k==='n'){const v=x.value.trim();if(!v||(v!==n&&S.teachers[v])){x.value=n;return say(v?'이미 있는 이름입니다':'성명을 적으세요')}S.teachers[v]=S.teachers[n];if(v!==n)delete S.teachers[n];for(const k in S.months)rows(k).forEach(r=>{if(r.n===n)r.n=v});save();return draw()}S.teachers[n][d.k]=x.value.trim();if(d.k==='email')x.classList.toggle('bad',!!x.value&&!isMail(x.value.trim()));return save()}
  if(d.l!=null){const r=one(),L=lines(r).map(l=>({...l}));while(L.length<=+d.l)L.push({t:'',a:''});if(d.w==='a'){const v=clean(x.value);if(isNaN(calc(v)))return say('숫자나 45000*21 같은 식으로 적으세요');L[d.l].a=v}else L[d.l].t=x.value.trim();while(L.length&&!L.at(-1).t&&L.at(-1).a==='')L.pop();r.lines=L.length||r.direct?L:undefined;if(r.direct){sync(r);teacher(r.n).g=r.g}save();return setTimeout(()=>{const a=document.activeElement?.dataset||{},q=a.l!=null?`[data-l="${a.l}"][data-w="${a.w}"]`:'';drawDlg();if(q)$(q)?.focus()})}
  if(d.p){teacher(open_)[d.p]=x.value.trim();return save()}
  if(x.id==='dtax'){const v=clean(x.value);if(isNaN(calc(v)))return say('숫자로 적으세요');one().tax=v;save();return drawDlg()}
  if(x.id==='dp'){teacher(open_).phone=x.value.trim();return save()}
  if(x.id==='de'){teacher(open_).email=x.value.trim();save()}});
document.addEventListener('input',e=>{const x=e.target;
  if(x.dataset.f==='n'&&(!e.inputType||e.inputType==='insertReplacementText')&&S.teachers[x.value.trim()])return x.dispatchEvent(new Event('change',{bubbles:true}));
  if(['rc','rj','hj','other','qc','base','tax'].includes(x.dataset.f)){const q=rows()[x.closest('tr').dataset.i],v=clean(x.value);if(q&&!isNaN(calc(v))){if(x.dataset.f!=='tax')delete q.direct;q[x.dataset.f]=v;save();sums()}return}
if(!['find','tfind','find2'].includes(x.id))return;if(e.isComposing)return;const q=x.value.trim();if(x.id==='find')find=q;else if(x.id==='find2')find2=q;else tfind=q;draw();const y=$('#'+x.id);y.focus();y.setSelectionRange(99,99)});
document.addEventListener('compositionend',e=>{if(/^t?find2?$/.test(e.target.id))e.target.dispatchEvent(new Event('input',{bubbles:true}))});
/* 식으로 적은 칸은 누르면 식이 그대로 보인다. 엔터와 화살표로 위아래 이동 */
document.addEventListener('focusin',e=>{const x=e.target;if(x.dataset?.w==='a'){const l=lines(one())[x.dataset.l];if(l)x.value=l.a}});
document.addEventListener('focusout',e=>{const x=e.target;if(x.dataset?.w==='a'&&one()){const l=lines(one())[x.dataset.l];x.value=l&&l.a!==''?won(N(l.a)):''}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!dg.open&&open_)return ACT.cl();const x=e.target;if(x.dataset?.l&&e.key==='Enter'&&!e.isComposing){e.preventDefault();const A=[...document.querySelectorAll('#bg [data-l]')];A[A.indexOf(x)+1]?.focus();return}if(!x.dataset?.f||e.isComposing||x.type==='checkbox')return;
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){const l=e.key==='ArrowLeft',all=x.selectionStart===0&&x.selectionEnd===x.value.length;if(!all&&(x.selectionStart!==x.selectionEnd||x.selectionStart!==(l?0:x.value.length)))return;const B=[...x.closest('tr').querySelectorAll('input:not([type=checkbox])')],y=B[B.indexOf(x)+(l?-1:1)];if(y){e.preventDefault();y.focus();y.select()}return}
  if(!['Enter','ArrowDown','ArrowUp'].includes(e.key)||(x.dataset.f==='n'&&e.key!=='Enter'))return;e.preventDefault();const A=[...document.querySelectorAll(`#pt [data-f="${x.dataset.f}"]`)],y=A[A.indexOf(x)+(e.key==='ArrowUp'?-1:1)];if(y){y.focus();y.select?.()}else x.blur()});
document.addEventListener('paste',e=>{const x=e.target,t=e.clipboardData?.getData('text/plain')||'';if(!x.closest?.('#pt')||!x.dataset.f||!/[\t\n]/.test(t.replace(/\r?\n$/,'')))return;e.preventDefault();x.value=x.defaultValue;paste(x.closest('tr'),x.dataset.f,t)});
/* 엑셀처럼 칸을 처음 누르면 통째로 골라져서, 적으면 새 값으로 바뀐다 */
let first=null;document.addEventListener('pointerdown',e=>{first=e.target.closest?.('#pt input')&&e.target!==document.activeElement?e.target:null});document.addEventListener('click',e=>{if(first&&e.target===first&&first.selectionStart===first.selectionEnd)first.select();first=null});
let dd=0;addEventListener('dragenter',e=>{if(e.dataTransfer?.types.includes('Files')){dd++;document.body.classList.add('fdrop')}});addEventListener('dragleave',()=>{if(--dd<=0){dd=0;document.body.classList.remove('fdrop')}});addEventListener('dragover',e=>e.preventDefault());
addEventListener('drop',e=>{e.preventDefault();dd=0;document.body.classList.remove('fdrop');const f=[...e.dataTransfer.files];if(f.length)take(f)});
addEventListener('storage',e=>{if(e.key===AK&&inn)return lock();if(e.key===KEY&&!busy){load();PREV=JSON.parse(JSON.stringify(S));draw()}else if(e.key===LK&&tab==='adm')draw()});
load();PREV=JSON.parse(JSON.stringify(S));{const d=new Date();ym=Object.keys(S.months).filter(k=>rows(k).length).sort().at(-1)||`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`}
try{tab=['pay','stm','set','tch','adm'].includes(sessionStorage.getItem('payTab'))?sessionStorage.getItem('payTab'):'pay'}catch{}
{const f=$('#gate form'),m=$('#gate .e');let bad=0,until=0;
  f.onsubmit=async e=>{e.preventDefault();const left=Math.ceil((until-Date.now())/1000);if(left>0){m.textContent=`여러 번 틀렸습니다. ${left}초 뒤에 다시 해 주세요.`;return}
    f.b.disabled=true;const ok=await pass(f.p.value);f.b.disabled=false;f.p.value='';if(ok){log([{k:'접속',x:'들어옴'}]);m.textContent='';return enter()}
    log([{k:'접속',x:'비밀번호 틀림'}]);if(++bad>=5){bad=0;until=Date.now()+6e4}m.textContent='비밀번호가 맞지 않습니다.';f.p.focus()};
  let s='';try{s=sessionStorage.getItem('payIn')}catch{}if(s===auth().h)enter();else{$('#gate').hidden=false;f.p.focus()}}
