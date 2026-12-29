/* ============================================================================
   몰입 시간표 (학사관리 › 실라버스 › 몰입시간표 탭) — 안에 '시간표 / 시간 설정' 토글

   몰입수업(겨울학기 1/11~1/29처럼 한 반을 몰입 선생님과 정규 선생님이 나눠 맡는 기간)의
   ① 반별 시간표 ② 시간 설정 ③ 교재 가져다 놓기(몇 권을 어느 강의실 누구 선생님에게) + 엑셀.

   · 반·인원·담임은 전체명단에서 자동으로 읽는다(요일·부는 반 이름에서 banBu 와 같은 규칙).
     사람이 정하는 것만 따로 저장한다: 부별 시작 시간·몰입/정규 분, 반별 몰입 선생님·먼저 하는 수업·
     몰입교재·미수강 학생·선생님 교재 수, 분원이 고친 교재 목록.
   · 저장은 표 하나(imm_settings — sql/immersion.sql, 처음 한 번 실행) 한 줄(분원×학기)에 통째로 넣는다.
     담임 계정은 원래 읽기 전용이라 saveDB 를 안 쓰고 sb 로 직접 쓴다(미통과 관리·교재리스트와 같은 이유).
     표가 없으면 맨 위에 빨간 안내가 뜨고 저장은 막힌다(조용히 실패하면 '저장했다'고 믿게 된다).
   · 고칠 수 있는 사람은 본사·분원 관리자. 담임은 보기만.
   · 반은 반 이름(cn)으로 구분한다 — 반 이름을 바꾸면 그 반의 몰입 설정(선생님·교재·미수강)이 끊긴다.
   · 미수강은 학생의 회원코드로 저장한다(학생 id 는 합치기로 바뀔 수 있음).
   · 클래스 이름은 사이트의 흔한 이름(.card .col .g …)과 겹쳐 화면이 깨지므로 전부 im- 로 시작한다.
   ============================================================================ */
const IMM={key:'',data:null,missing:false,view:'tt',sel:0,ob:'',day:'all',modal:null,saveT:null,err:''};
const IMM_BOOKS0={
  c:['Sight Words Readers 1','Sight Words Readers 2','E 1','E 2','E 2+','E 3','E 3+','E 4','E 4+','E 5','E 5+'].map((n,i)=>({id:'c'+i,name:n,sub:'',vol:0,unit:0})),
  a:[{id:'han-b',name:'한끝영 Basic',sub:'',vol:1,unit:0},{id:'han-i',name:'한끝영 Intermediate',sub:'',vol:1,unit:0},{id:'gj1',name:'구문돼지 1',sub:'구/절의 범위',vol:0,unit:1},{id:'gj2',name:'구문돼지 2',sub:'문장 성분',vol:0,unit:1}]
};
const IMM_VOLS0=['품사와 문장 성분','구와 절','문장의 5가지 형식','영어 문장 구조 종합'];
const IMM_REG='reg', IMM_CUS='custom';
function immCanEdit(){ return typeof sylIsMgr==='function' && sylIsMgr(); }
function immClone(o){ return JSON.parse(JSON.stringify(o)); }

/* ── 불러오기 · 저장 ─────────────────────────────────────────── */
async function immLoad(){
  const key=SYL.brId+'|'+SYL.semId; IMM.missing=false; IMM.err='';
  let d=null;
  try{
    const r=await sb.from('imm_settings').select('*').eq('branch_id',SYL.brId).eq('semester_id',SYL.semId).maybeSingle();
    if(r.error) throw r.error;
    d=r.data&&r.data.data;
  }catch(e){ console.error('몰입 설정 불러오기 실패',e); IMM.missing=true; }
  d=d&&typeof d==='object'?d:{};
  d.sec=d.sec||{}; d.cls=d.cls||{}; d.vol=d.vol||''; d.books=d.books||immClone(IMM_BOOKS0); d.vols=d.vols&&d.vols.length?d.vols:IMM_VOLS0.slice();
  if(!d.vol) d.vol=d.vols[0];
  IMM.data=d; IMM.key=key; IMM.model=IMM.modelAll=null;
}
function immSave(){
  if(!immCanEdit()||IMM.missing) return;
  clearTimeout(IMM.saveT);
  IMM.saveT=setTimeout(async ()=>{
    try{
      const r=await sb.from('imm_settings').upsert({branch_id:SYL.brId,semester_id:SYL.semId,data:IMM.data,updated_by:(session&&session.username)||'',updated_at:new Date().toISOString()});
      if(r.error) throw r.error; IMM.err='';
    }catch(e){ console.error('몰입 설정 저장 실패',e); IMM.err='저장하지 못했습니다 — 새로고침하면 방금 고친 것이 사라질 수 있어요.'; if(typeof toast==='function') toast('몰입 설정을 저장하지 못했습니다','err'); sylPaint(); }
  },500);
}

/* ── 반·부 읽기 (전체명단 → 반 목록) ───────────────────────────── */
function immTmin(s){ const m=/^(\d{1,2}):(\d{2})$/.exec(String(s||'').trim()); return m?+m[1]*60+ +m[2]:null; }
function immFm(m){ return Math.floor(m/60)+':'+String(m%60).padStart(2,'0'); }
/* all=true 면 담임 계정이어도 분원 전체 반을 돌려준다 — 몰입 보강(immersion-makeup.js)이 보강 선생님의 수업 시간을 막으려면
   남의 반 시간도 알아야 해서. 화면(시간표)은 예전처럼 all 없이 불러 자기 반만 본다. */
function immModel(all){
  if(!all&&IMM.model&&IMM.model.key===IMM.key) return IMM.model;
  if(all&&IMM.modelAll&&IMM.modelAll.key===IMM.key) return IMM.modelAll;
  const recs=activeRecordsOf(SYL.brId,SYL.semId), by=new Map(), sMap=new Map(db.students.map(s=>[s.id,s]));
  recs.forEach(r=>{
    const cn=String(r.className||'').trim(); if(!cn||!/^\s*\[/.test(cn)) return;
    if(!by.has(cn)) by.set(cn,{cn:cn,teacher:String(r.teacher||'').trim(),students:[]});
    const s=sMap.get(r.studentId); by.get(cn).students.push({code:(s&&s.code)||r.studentId,name:(s&&s.name)||'',grade:(s&&s.grade)||r.grade||''});
  });
  const list=[];
  by.forEach(c=>{
    const parts=banParts(c.cn), lk=(typeof tbLevelKey==='function')?tbLevelKey(c.cn):'', ace=lk.indexOf('|')>=0;
    const dayCode=parts.map(banDayCode).find(Boolean)||'', bm=(parts.map(banBare).find(p=>/^[A-Za-z]{2}\d+$/.test(p))||'').match(/(\d)/);
    const grade=parts.map(banGrade).find(Boolean)||'', lv=banLevel(c.cn).replace(/\s+/g,'');
    list.push({cn:c.cn,n:c.students.length,tch:c.teacher.split('/')[0].trim()||'담임 미지정',students:c.students,
      t:ace?'a':'c',d:dayCode?(dayCode==='TT'?'화목':'월수금'):'요일미상',bu:bm?+bm[1]:0,room:banRoom(c.cn)||'',lv:ace&&grade?lv+'_'+grade:lv,lk:lk});
  });
  /* 담임·조교 계정은 자기 반(담임이거나 몰입 선생님으로 지정된 반)만 본다. 예전엔 모든 선생님이 분원 전체 반을 봐서 정신없다는 지적.
     본사·분원 관리자는 전체. 계정에 선생님 이름이 없으면 아무것도 안 보인다(남의 반을 보여주느니). */
  if(!all&&!immCanEdit()){ const me=teacherKey((typeof session!=='undefined'&&session&&session.teacherName)||'');
    for(let k=list.length-1;k>=0;k--){ const c=list[k], mt=(IMM.data&&IMM.data.cls[c.cn]&&IMM.data.cls[c.cn].mt)||'';
      if(!me||(teacherKey(c.tch)!==me&&teacherKey(mt)!==me)) list.splice(k,1); } }
  const dOrd={'월수금':0,'화목':1,'요일미상':2};
  list.sort((a,b)=>dOrd[a.d]-dOrd[b.d]||a.bu-b.bu||(a.t<b.t?-1:a.t>b.t?1:0)||a.lv.localeCompare(b.lv,'en',{numeric:true}));
  list.forEach((c,i)=>{ c.i=i; c.sk=c.d+'|'+c.bu+'|'+c.t; });
  const secs=[], seen={};
  list.forEach(c=>{ if(!seen[c.sk]){ seen[c.sk]={k:c.sk,d:c.d,bu:c.bu,t:c.t,cls:[]}; secs.push(seen[c.sk]); } seen[c.sk].cls.push(c); });
  const out={key:IMM.key,list:list,secs:secs,teachers:[...new Set(list.map(c=>c.tch))].sort((a,b)=>a.localeCompare(b,'ko'))};
  if(all) IMM.modelAll=out; else IMM.model=out;
  return out;
}
function immSec(s){ const d=IMM.data.sec[s.k]; return d||{st:'',mi:80,rg:80,br:0,wt:0}; }
/* 한 부의 시간 구성: 몰입·정규 수업 + 수업 사이 휴게(br, 화목반 15분 등) + 수업 뒤 대기(wt, 월수금 1부가 3부 셔틀을 기다리며 숙제하는 20분 등).
   예전엔 몰입+정규만 있어서 쉬는시간·대기시간을 적을 곳이 없었다. 저장 값에 br·wt 가 없으면 0 으로 읽는다. */
function immDur(sd){ const mi=+sd.mi||0, rg=+sd.rg||0, br=+sd.br||0, wt=+sd.wt||0; return {mi:mi,rg:rg,br:br,wt:wt,tot:mi+br+rg}; }
/* 순서(o)에 따라 [{k:'m'|'g'|'b'|'w', s:시작분, l:길이}] 로 펼친다 */
function immSegs(sd,o){ const d=immDur(sd), st=immTmin(sd.st); if(st==null) return [];
  const a=o==='i'?d.mi:d.rg, b=o==='i'?d.rg:d.mi, out=[{k:o==='i'?'m':'g',s:st,l:a}]; let t=st+a;
  if(d.br){ out.push({k:'b',s:t,l:d.br}); t+=d.br; }
  out.push({k:o==='i'?'g':'m',s:t,l:b}); t+=b;
  if(d.wt) out.push({k:'w',s:t,l:d.wt});
  return out; }
function immSecSet(sk,f,v){ if(!immCanEdit()) return; const d=IMM.data.sec[sk]=IMM.data.sec[sk]||{st:'',mi:80,rg:80,br:0,wt:0}; d[f]=v; immSave(); }
function immC(c){ const d=IMM.data.cls[c.cn]; return d||{mt:'',o:'i',bk:'',txt:'',unit:'',vol:null,ex:null,miss:[]}; }
function immCset(c,f,v){ if(!immCanEdit()) return; const d=IMM.data.cls[c.cn]=IMM.data.cls[c.cn]||{mt:'',o:'i',bk:'',txt:'',unit:'',vol:null,ex:null,miss:[]}; d[f]=v; immSave(); }
/* 몰입교재는 교재리스트(본사 기본 또는 분원이 고친 목록)에서 그 반 레벨의 '몰입' 교재를 읽어 자동으로 정한다.
   · 몰입교재가 있으면 그 이름과 같은 교재를 우리 목록에서 찾는다(공백·대소문자 무시: 'E3+' = 'E 3+').
   · 레벨에 몰입교재가 없으면(HM 등) '정규수업교재'.
   · 이름이 둘 이상에 걸리면('구문돼지' ↔ 구문돼지 1·2, '한끝영 Basic / Inter') 어느 쪽인지 모르니 비워 두고 사람이 고른다.
   사람이 직접 고른 값(cls.bk)이 있으면 그게 우선이고, 고르지 않은 반만 자동이다. */
function immKey(x){ return String(x||'').replace(/^몰입교재\s*/,'').replace(/\s+/g,'').toLowerCase().replace(/words/g,'word'); }
function immAuto(c){
  if(c._auto!==undefined) return c._auto;
  let r='';
  try{
    if(c.lk && typeof tbItems==='function'){
      const it=tbItems(SYL.brId,SYL.semId,c.lk).items.filter(i=>i.a==='몰입'&&!i.none);
      if(!it.length) r=IMM_REG;
      else if(it.length>1) r='';   /* 몰입교재가 둘(A1 = 한끝영 Basic + Intermediate)이면 어느 반이 어느 책인지 몰라 사람이 고른다 */
      else {
        const k=immKey(it[0].n), L=IMM.data.books[c.t];
        const ex=L.filter(b=>immKey(b.name)===k);
        const pre=L.filter(b=>immKey(b.name).indexOf(k)===0);
        /* 교재리스트 이름이 '한끝영 Basic · 품사와 문장 성분' 처럼 권까지 붙어(2026-12-22) 우리 목록 이름보다 길어졌다 — 반대쪽 앞부분 일치도 본다 */
        const rev=L.filter(b=>k.indexOf(immKey(b.name))===0);
        r=ex.length===1?ex[0].id:(!ex.length&&pre.length===1?pre[0].id:(!ex.length&&!pre.length&&rev.length===1?rev[0].id:''));
      }
    }
  }catch(e){ r=''; }
  c._auto=r; return r;
}
function immBk(c){ return immC(c).bk||immAuto(c); }
function immMt(c){ return immC(c).mt||c.tch; }
function immMiss(c){ const m=immC(c).miss||[]; return c.students.filter(s=>m.indexOf(s.code)>=0); }
function immEx(c){ const e=immC(c).ex; return e==null?1:e; }
function immBook(c){            /* [본문, 보조, 주문 키, 구분] */
  const g=c.t==='c'?'CHESS':'ACE', d=immC(c), L=IMM.data.books[c.t], bk=immBk(c);
  if(bk===IMM_REG) return ['정규수업교재','몰입교재 안 씀','정규수업교재',g];
  if(bk===IMM_CUS) return [d.txt||'(직접 입력)','',d.txt||'(직접 입력)',g];
  const b=L.find(x=>x.id===bk); if(!b) return ['교재 고르기','','',g];
  const vol=d.vol||IMM.data.vol; let sub=b.sub; if(b.vol) sub=vol; if(b.unit&&d.unit) sub=(sub?sub+' · ':'')+'Unit '+d.unit;
  return [b.name,sub,b.name+(b.vol?' · '+vol:''),g];
}
function immTime(s,c,k){ k=k||'m'; const sd=immSec(s), st=immTmin(sd.st); if(st==null) return ''; const sg=immSegs(sd,immC(c).o).find(x=>x.k===k); return (k==='m'?'몰입 ':'정규 ')+immFm(sg.s)+'–'+immFm(sg.s+sg.l); }
function immBlocks(){
  const M=immModel(), out=new Map();
  M.secs.forEach((s,i)=>{
    if(IMM.day!=='all' && s.d!==(IMM.day==='mwf'?'월수금':'화목')) return;
    const sd=immSec(s), du=immDur(sd), st=immTmin(sd.st), k=st!=null?s.d+'|'+st+'|'+du.tot+'|'+du.wt:'x|'+s.d+'|'+s.bu;
    if(!out.has(k)) out.set(k,{d:s.d,st:st,tot:du.tot,wt:du.wt,secs:[],bus:[]});
    const b=out.get(k); b.secs.push(s); if(b.bus.indexOf(s.bu+'부')<0) b.bus.push(s.bu+'부');
  });
  const dOrd={'월수금':0,'화목':1,'요일미상':2};
  return [...out.values()].sort((a,b)=>dOrd[a.d]-dOrd[b.d]||(a.st==null?1e9:a.st)-(b.st==null?1e9:b.st));
}
const immEsc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

/* ── 화면 CSS ──────────────────────────────────────────────── */
function immCss(){
  if(document.getElementById('immCss')) return;
  const s=document.createElement('style'); s.id='immCss';
  s.textContent=`.im{--pri:#8b6ee8;--mut:#8b88a0;--line:#ece8f5;--m:#dccffb;--g:#eceaf3;color:#2f3138;font-size:15px;line-height:1.4}.im *{box-sizing:border-box}
.im .im-hd{display:flex;position:sticky;top:0;z-index:5;background:#f7f5fb;padding:14px 0 12px;margin-top:-14px;align-items:flex-end;margin-bottom:22px;gap:14px;flex-wrap:wrap}
.im .im-hd h1{font-size:28px;font-weight:800;letter-spacing:-.5px;margin:0}
.im .im-hd p{margin:4px 0 0;color:var(--mut);font-size:14px}
.im .im-hd .im-r{margin-left:auto;display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.im .im-seg{display:flex;background:#efebff;border-radius:10px;padding:2px}
.im .im-seg b{padding:6px 16px;border-radius:8px;font-size:13px;font-weight:700;color:#6b6385;cursor:pointer}
.im .im-seg b.im-on{background:#fff;color:#2f3138;box-shadow:0 1px 2px rgba(0,0,0,.12)}
.im .im-vol{font-size:13px;color:var(--pri);font-weight:700;display:flex;align-items:center;gap:6px}
.im .im-gbtn{border:1px solid #ece8f5;background:#fff;border-radius:999px;padding:6px 14px;font:inherit;font-size:12.5px;font-weight:700;color:#6b6385;cursor:pointer}
.im .im-gbtn:hover{color:var(--pri);border-color:var(--pri)}
.im .im-bl{display:grid;grid-template-columns:1fr 1fr 70px 70px 50px;gap:8px;align-items:center;padding:7px 0;border-top:1px solid var(--line)}
.im .im-bl:first-of-type{border-top:0}
.im .im-bl input[type=text]{border:0;background:#faf8fe;border-radius:8px;padding:8px 10px;font:inherit;font-size:13px;width:100%}
.im .im-bl label{font-size:11.5px;color:var(--mut);display:flex;align-items:center;gap:4px;white-space:nowrap}
.im .im-bl .im-del{color:#e2557a;font-size:12px;cursor:pointer;text-align:center}
.im .im-bh2{font-size:12px;font-weight:800;color:var(--mut);margin:16px 0 4px}
.im .im-add{display:inline-block;margin-top:6px;font-size:12.5px;font-weight:700;color:var(--pri);cursor:pointer}
.im .im-vol select{border:0;background:transparent;color:var(--pri);font-weight:800;font-size:13px;cursor:pointer}
.im .im-card{background:#fff;border-radius:16px;border:1px solid #ece8f5;box-shadow:0 2px 8px rgba(139,110,232,.06);padding:20px 26px 22px;margin-bottom:16px}
.im .im-ch{display:flex;align-items:baseline;gap:14px;margin-bottom:10px}
.im .im-ch h2{font-size:22px;font-weight:800;margin:0;letter-spacing:-.3px}
.im .im-ch .im-t{font-size:22px;font-weight:400;color:var(--pri)}
.im .im-ch .im-e{margin-left:auto;font-size:13px;color:var(--mut)}
.im .im-ch .im-e b{color:#2f3138}
.im .im-cols{display:flex}
.im .im-mt i{font-style:normal;color:#8d88a0;font-weight:700;margin-right:3px}
.im .im-col{flex:1;min-width:0;padding:4px 12px 2px;border-left:1px solid var(--line);text-align:center}
.im .im-col:first-child{border-left:0;padding-left:0}
.im .im-col:last-child{padding-right:0}
.im .im-lv,.im .im-nm2.im-bd{display:inline-block;font-size:15px;font-weight:800;margin-bottom:5px;white-space:nowrap;padding:3px 12px;border-radius:999px;background:#fde9dd;color:#b4592f}
.im .im-lv.im-a,.im .im-nm2.im-bd.im-a{background:#dfeafb;color:#2b64b0}
.im .im-nm2.im-bd{margin:0;justify-self:start;font-size:14px;max-width:100%}
.im .im-tc{display:block;font-size:12.5px;color:var(--mut)}
.im .im-mt{display:block;font-size:11.5px;color:#8b6ee8;margin:2px 0 8px;line-height:1.5}
.im .im-mt em.im-rg{color:#3fa57e}
.im .im-mt em{display:block;font-style:normal;white-space:nowrap;font-weight:700}
.im .im-ch .im-wtn{font-size:12.5px;color:#d9772a;font-weight:700}
.im .im-lg{border:2.5px solid #d9d1f2;border-radius:16px;margin:6px 4px 10px;padding:4px 4px 6px;background:#fcfbff}
.im .im-lg.im-g1{border-color:#f28b3c;background:#fff8f1}
.im .im-lg.im-g2{border-color:#4a7fe8;background:#f3f7ff}
.im .im-lgh{font-size:13px;font-weight:800;padding:6px 12px 2px;color:#6b6385}
.im .im-lg.im-g1 .im-lgh{color:#b9560f}
.im .im-lg.im-g2 .im-lgh{color:#1f4fb8}
.im .im-lgd{display:flex;gap:14px;flex-wrap:wrap;justify-content:center;font-size:11.5px;color:var(--mut);padding:6px 0 4px}
.im .im-lgd i{display:inline-block;width:14px;height:8px;border-radius:4px;margin-right:5px;vertical-align:middle}
.im .im-row3 .im-tt small{display:block;font-size:11px;color:#d9772a;font-weight:700;text-align:right}
.im .im-bkw{position:relative;min-height:50px}
.im .im-bkw select{appearance:none;-webkit-appearance:none;border:0;background:transparent;font-size:12px;font-weight:700;text-align:center;text-align-last:center;cursor:pointer;color:#2f3138;max-width:100%;padding:2px 14px 2px 4px}
.im .im-bkw:after{content:"▾";position:absolute;top:2px;right:6px;font-size:10px;color:#9a93b0;pointer-events:none}
.im .im-bkw{z-index:1}
.im .im-bkw input{position:relative;z-index:2}
.im .im-vw{display:block;position:relative}
.im .im-vw:after{content:'▾';position:absolute;top:2px;right:6px;font-size:10px;color:#9a93b0;pointer-events:none}
.im .im-bkw select.im-vs{appearance:none;-webkit-appearance:none;border:0;background:transparent;font:inherit;font-size:11.5px;font-weight:400;color:var(--mut);text-align:center;text-align-last:center;cursor:pointer;max-width:100%;padding:1px 14px 1px 4px;margin-top:1px}
.im .im-bkw select.im-vs:hover{color:var(--pri)}
.im .im-bkw .im-sb{display:block;font-size:11.5px;color:var(--mut)}
.im .im-bkw input{width:90%;border:0;border-bottom:1px solid #d9d1f2;background:transparent;text-align:center;font:inherit;font-size:11.5px;margin-top:3px;padding:2px}
.im .im-nn{display:block;font-size:30px;font-weight:800;letter-spacing:-.5px;line-height:1.1;margin-top:6px}
.im .im-ms{display:inline-block;margin-top:2px;font-size:11.5px;color:#9a93b0;cursor:pointer;border-bottom:1px dotted #d9d1f2}
.im .im-ms.im-has{color:#e2557a;border-color:#f3bccb}
.im .im-ms:hover{color:var(--pri)}
.im .im-two{display:grid;grid-template-columns:1fr 1fr;gap:16px}
.im .im-two .im-card{margin:0}
.im .im-dl2{padding:24px 28px 28px}
.im .im-dtop{display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:700;color:#8b6ee8}
.im .im-dl2 .im-mm{display:grid;grid-template-columns:260px 1fr;gap:20px;margin-top:14px}
.im .im-dl2 .im-li{display:flex;justify-content:space-between;padding:10px 14px;border-radius:12px;font-size:14px;font-weight:700;color:#4a4560;cursor:pointer}
.im .im-dl2 .im-li:hover{background:#faf8fe}
.im .im-dl2 .im-li b{font-weight:800}
.im .im-dl2 .im-li small{color:#b3adc4;font-weight:400}
.im .im-dl2 .im-li.im-on{background:#f1ecff;color:#2f3138}
.im .im-dl2 .im-gt{font-size:12px;font-weight:700;color:#9a93b0;margin:12px 14px 4px}
.im .im-dl2 .im-dt{background:#faf8fe;border-radius:16px;padding:22px 24px;min-width:0}
.im .im-dl2 .im-hd2{display:flex;align-items:baseline;justify-content:space-between}
.im .im-dl2 .im-hd2 h3{margin:0;font-size:22px;font-weight:800}
.im .im-dl2 .im-hd2 span{font-size:13px;color:#9a93b0}
.im .im-dl2 .im-g{display:grid;grid-template-columns:96px 56px minmax(120px,auto) 132px 62px 54px 64px 70px 1fr;gap:6px;align-items:center;padding:11px 0;font-size:13.5px;border-bottom:1px solid #eee9f8;text-align:center}
.im .im-dl2 .im-g.im-h{font-size:11.5px;color:#9a93b0;padding:16px 0 8px}
.im .im-dl2 .im-g .im-l{text-align:left}
.im .im-dl2 .im-rm{font-weight:800;font-size:15px;background:#fff;border-radius:8px;padding:3px 0}
.im .im-dl2 .im-tn{font-weight:800;white-space:nowrap}
.im .im-dl2 .im-cl{font-weight:700;color:#4a4560;white-space:nowrap;font-size:13px}
.im .im-dl2 .im-mz{color:#e2557a;font-weight:700}
.im .im-dl2 .im-iv{font-weight:800}
.im .im-dl2 .im-bk{font-weight:800;font-size:17px;color:#6a4fc7;text-align:right}
.im .im-dl2 .im-bk small{font-size:12px;color:#b3adc4;font-weight:400}
.im .im-dl2 .im-g input{width:36px;border:0;border-bottom:1px solid #d9d1f2;text-align:center;font:inherit;font-size:13.5px;background:transparent}
.im .im-dl2 .im-tt{border-bottom:0;padding-top:16px;font-weight:800;color:#6b6385}
.im .im-dl2 .im-bk.im-big{font-size:24px}
.im .im-dl2 .im-nt{margin-top:12px;font-size:12px;color:#9a93b0}
.im .im-dl2 .im-bdg{font-style:normal;display:inline-block;font-size:12px;font-weight:800;padding:3px 11px;border-radius:999px;margin-left:10px;vertical-align:middle}
.im .im-dl2 .im-bdg.im-c{background:#fde9dd;color:#b4592f}
.im .im-dl2 .im-bdg.im-a{background:#dfeafb;color:#2b64b0}
.im .im-dl2 .im-cl .im-bdg{margin:0}
.im .im-dl2{padding:28px 32px 32px}
.im .im-dl2 .im-dt{background:#fff;border:1px solid #ece8f5;box-shadow:0 2px 10px rgba(139,110,232,.07);padding:24px 28px}
.im .im-dl2 .im-gt{display:flex;align-items:baseline;gap:8px;font-size:14px;font-weight:800;letter-spacing:.3px;border-radius:10px;padding:9px 14px;margin:16px 0 6px}
.im .im-dl2 .im-gt:first-child{margin-top:0}
.im .im-dl2 .im-gt small{font-size:12px;font-weight:700;opacity:.75}
.im .im-dl2 .im-gt.im-ch{background:#fde9dd;color:#b4592f}
.im .im-dl2 .im-gt.im-ac{background:#dfeafb;color:#2b64b0}
.im .im-dl2 .im-li{border-left:4px solid transparent;border-radius:0 12px 12px 0;font-weight:700;color:#3b3650}
.im .im-dl2 .im-li b{color:#6b6385}
.im .im-dl2 .im-li.im-ch.im-on{background:#fff3ec;border-left-color:#f2a47e;color:#2f3138}
.im .im-dl2 .im-li.im-ac.im-on{background:#eaf2fe;border-left-color:#4f8fdd;color:#2f3138}
.im .im-dl2 .im-li.im-on b{color:#2f3138}
.im .im-dl2 .im-g.im-h{background:#faf8fe;border-radius:10px;border-bottom:0;padding:9px 6px;margin-top:14px}
.im .im-dl2 .im-g{border-bottom:1px solid #f1ecfa}
.im .im-dl2 .im-rm{background:#f1ecff;color:#6a4fc7;border-radius:10px;min-width:34px;padding:5px 0}
.im .im-dl2 .im-bk{color:#8b6ee8}
.im .im-dl2 .im-tt{background:#faf8fe;border-radius:12px;padding:16px 6px;margin-top:8px}
.im .im-dl2 .im-bk.im-big{font-size:24px}
.im .im-ot{padding:10px 26px 16px}
.im .im-oh,.im .im-or{display:grid;grid-template-columns:280px 1fr 56px 56px 64px;gap:12px;align-items:baseline;text-align:center}
.im .im-oh{font-size:11.5px;color:#9a93b0;padding:10px 0 8px}
.im .im-oh span:nth-child(-n+2),.im .im-or .im-wh{text-align:left}
.im .im-or{padding:9px 0;border-top:1px solid var(--line);font-size:13.5px}
.im .im-or b{text-align:left;font-weight:700}
.im .im-or .im-wh{color:#4a4560;font-size:13px;line-height:1.5}
.im .im-or .im-wh em{font-style:normal;color:#8b6ee8;margin-left:3px}
.im .im-or .im-wh i{font-style:normal;color:#c9c3da;margin-right:3px}
.im .im-or .im-q{font-weight:800;font-size:16px}
.im .im-or.im-no b,.im .im-or.im-no .im-q,.im .im-or.im-no .im-wh{color:#a8a2ba}
.im .im-or.im-no .im-q{font-size:13px;font-weight:400}
.im .im-or input{width:34px;border:0;border-bottom:1px solid #d9d1f2;text-align:center;font:inherit;font-size:13.5px;background:transparent}
.im .im-og{display:flex;align-items:center;gap:10px;margin-top:14px;padding-top:6px}
.im .im-og .im-sb{font-size:13px;color:var(--mut)}
.im .im-row{display:grid;grid-template-columns:1fr auto 70px;column-gap:14px;padding:11px 0 10px;border-top:1px solid var(--line);align-items:center;font-size:14px}
.im .im-row.im-f{border-top:0}
.im .im-row .im-st{white-space:nowrap}
.im .im-who{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:5px;margin-top:7px}
.im .im-lc{background:#faf8fe;border:1px solid #ece8f5;border-radius:999px;padding:2px 10px;font-size:11.5px;color:#6b6385;font-weight:700;white-space:nowrap}
.im .im-lc em{font-style:normal;font-weight:400;color:#8b6ee8;margin-left:6px}
.im .im-row .im-nm{font-weight:700}
.im .im-row .im-st{color:var(--mut);font-size:13px;text-align:right}
.im .im-row .im-q{text-align:right;font-weight:800;font-size:18px}
.im .im-row.im-no .im-nm,.im .im-row.im-no .im-q{color:#9a93b0}
.im .im-row.im-no .im-q{font-size:13px;font-weight:400}
.im .im-row .im-st input{width:30px;border:0;border-bottom:1px solid #d9d1f2;text-align:center;font:inherit;font-size:13px;background:transparent;margin-left:2px}
.im .im-tot{text-align:right;color:var(--mut);font-size:14px;margin:12px 8px 0}
.im .im-tot b{font-size:26px;color:#2f3138;margin-left:8px}
.im .im-main{display:grid;grid-template-columns:520px 1fr;gap:16px;align-items:start}
.im .im-lst{background:#fff;border:1px solid #ece8f5;box-shadow:0 2px 8px rgba(139,110,232,.06);border-radius:16px;padding:10px 8px 8px}
.im .im-ax{position:relative;height:16px;margin:0 14px 2px 196px;font-size:11px;color:#9a93b0}
.im .im-ax span{position:absolute;transform:translateX(-50%)}
.im .im-it{display:grid;grid-template-columns:190px 1fr;gap:6px;align-items:center;padding:9px 14px 9px 12px;border-radius:12px;cursor:pointer}
.im .im-it:hover{background:#faf8fe}
.im .im-it.im-on{background:#f0ebfe}
.im .im-nm2{font-weight:800;white-space:nowrap}
.im .im-bd{display:inline-block;white-space:nowrap;font-size:11px;font-weight:700;border-radius:999px;padding:1px 9px;margin-left:8px;vertical-align:2px}
.im .im-bd.im-c{background:#ffe8d9;color:#b5693f}
.im .im-bd.im-a{background:#dcebfa;color:#3b78b0}
.im .im-it .im-s{font-size:12px;color:var(--mut);margin-top:1px}
.im .im-bw{display:flex;flex-direction:column;gap:3px}
.im .im-mb{position:relative;height:9px;background:#f3f3f6;border-radius:5px}
.im .im-it.im-on .im-mb{background:#fff}
.im .im-mb i{position:absolute;top:0;height:9px;border-radius:5px}
.im i.im-m{background:#b49af2}
.im i.im-g{background:#6fcfa6}
.im i.im-b{background:#ffd27a}
.im i.im-w{background:#ffb99a}
.im .im-dt{background:#fff;border:1px solid #ece8f5;box-shadow:0 2px 8px rgba(139,110,232,.06);border-radius:16px;padding:22px 26px 12px}
.im .im-dt h2{margin:0 0 16px;font-size:22px;font-weight:800}
.im .im-row3{display:flex;gap:22px;margin-bottom:12px;font-size:12px;color:var(--mut);align-items:center;flex-wrap:wrap}
.im .im-row3 .im-tt{margin-left:auto;font-size:15px;color:#2f3138;font-weight:800}
.im .im-row3 input{text-align:center;border:0;background:#faf8fe;border-radius:8px;padding:7px 0;font:inherit;font-size:14px;font-weight:700;color:#2f3138;width:58px;margin-left:6px}
.im .im-row3 input.im-n{width:48px}
.im .im-row3 input.im-bad{background:#fdecf1}
.im .im-lr{display:grid;grid-template-columns:150px 190px 170px 1fr;align-items:center;gap:14px;padding:14px 0;border-top:1px solid var(--line)}
.im .im-tsel select{appearance:none;-webkit-appearance:none;border:0;background:#faf8fe;border-radius:8px;padding:7px 22px 7px 12px;font:inherit;font-size:13px;font-weight:700;color:#2f3138;cursor:pointer;width:100%}
.im .im-tsel{position:relative}
.im .im-tsel:after{content:'▾';position:absolute;right:9px;top:8px;font-size:10px;color:#9a93b0;pointer-events:none}
.im .im-tsel small{display:block;font-size:10.5px;color:#9a93b0;margin-top:3px;padding-left:2px}
.im .im-sg2{display:flex;background:#efebff;border-radius:8px;padding:2px}
.im .im-sg2 b{flex:1;text-align:center;padding:5px 0;border-radius:6px;font-size:12.5px;font-weight:700;color:#6b6385;cursor:pointer}
.im .im-sg2 b.im-on{background:#fff;color:#2f3138;box-shadow:0 1px 2px rgba(0,0,0,.12)}
.im .im-pb{display:flex;gap:2px;height:12px}
.im .im-pb i{display:block;border-radius:5px}
.im .im-tl2{display:flex;justify-content:space-between;flex-wrap:wrap;gap:2px 8px;white-space:nowrap;font-size:11px;color:#6b6385;margin-top:5px}
.im .im-all{display:flex;gap:8px;margin:2px 0 8px;font-size:12px;color:var(--mut);align-items:center}
.im .im-all button{border:0;background:#faf8fe;border-radius:999px;padding:5px 12px;font:inherit;font-size:12px;font-weight:700;color:#6b6385;cursor:pointer}
.im .im-save{background:var(--pri);color:#fff;border:0;border-radius:999px;padding:9px 22px;font:inherit;font-weight:700;font-size:13px;cursor:pointer}
.im .im-msg{font-size:12.5px;color:var(--mut)}
.im .im-ovx{position:fixed;inset:0;background:rgba(247,245,251,.72);backdrop-filter:blur(6px);display:none;align-items:flex-start;justify-content:center;padding-top:14vh;z-index:9}
.im .im-md{width:540px;max-width:92vw;background:#fff;border-radius:16px;box-shadow:0 14px 40px rgba(139,110,232,.22);padding:24px 26px 20px}
.im .im-mh{display:flex;justify-content:space-between;margin-bottom:16px}
.im .im-mh h3{margin:0;font-size:20px;font-weight:800}
.im .im-mh p{margin:3px 0 0;color:var(--mut);font-size:13px}
.im .im-mh .im-x{color:#9a93b0;font-size:18px;cursor:pointer}
.im .im-cps{display:flex;flex-wrap:wrap;gap:8px}
.im .im-cp{background:#faf8fe;border-radius:12px;padding:10px 14px;font-weight:700;font-size:14px;cursor:pointer;user-select:none}
.im .im-cp small{font-weight:400;color:#9a93b0;margin-left:6px;font-size:11px}
.im .im-cp.im-x{background:#fdecf1;color:#e2557a;text-decoration:line-through;text-decoration-thickness:1.5px}
.im .im-mf{display:flex;justify-content:space-between;align-items:center;margin-top:20px;padding-top:14px;border-top:1px solid var(--line);color:var(--mut);font-size:13px}
.im .im-mf b{color:#2f3138;font-size:16px}
.im .im-mf b.im-g{color:#e2557a}
.im .im-empty{padding:40px;text-align:center;color:var(--mut)}
.im .im-dg{border:2.5px solid #b9a6f3;border-radius:24px;background:#f4efff;margin:0 0 26px;overflow:hidden}
.im .im-dg .im-dgh{display:flex;align-items:baseline;gap:12px;padding:14px 26px;background:#e6dcff;border-bottom:2.5px solid #b9a6f3}
.im .im-dg .im-dgh b{font-size:22px;font-weight:800;color:#4d33a8}
.im .im-dg .im-dgh small{font-size:13px;font-weight:700;color:#7d62d6}
.im .im-dg .im-dgb{padding:18px 18px 4px}
.im .im-dg .im-dgb .im-card{margin-bottom:16px}
.im .im-dg.im-g1{border-color:#f28b3c;background:#fff6ee}
.im .im-dg.im-g1 .im-dgh{background:#ffe3cc;border-bottom-color:#f28b3c}
.im .im-dg.im-g1 .im-dgh b{color:#b9560f}
.im .im-dg.im-g1 .im-dgh small{color:#d9772a}
.im .im-dg.im-g2{border-color:#4a7fe8;background:#f0f5ff}
.im .im-dg.im-g2 .im-dgh{background:#d9e6ff;border-bottom-color:#4a7fe8}
.im .im-dg.im-g2 .im-dgh b{color:#1f4fb8}
.im .im-dg.im-g2 .im-dgh small{color:#3f6fd6}
.im .im-dg{border-width:3.5px}
.im .im-bar{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:0 0 18px}.im .im-bar .im-sp{flex:1}
.im .im-warn{background:#fdecf1;border:1px solid #f3bccb;color:#b73a5c;border-radius:12px;padding:12px 16px;margin:0 0 14px;font-size:13.5px;line-height:1.6}
.im .im-ro{background:#faf8fe;border:1px solid var(--line);color:var(--mut);border-radius:12px;padding:9px 14px;margin:0 0 14px;font-size:12.5px}
.im .im-hint{font-size:12.5px;color:var(--mut);margin:0 0 14px}
.im select,.im input{font-family:inherit}
.im .im-ov{position:fixed;inset:0;background:rgba(247,245,251,.72);backdrop-filter:blur(6px);display:flex;align-items:flex-start;justify-content:center;padding-top:14vh;z-index:9999}`;
  document.head.appendChild(s);
}

/* ── 시간표 화면 ─────────────────────────────────────────────── */
function immBookSel(c){
  const g=c.t==='c'?'CHESS':'ACE', d=immC(c), bk=immBk(c), ro=immCanEdit()?'':'disabled';
  let o=(bk?'':'<option value="" selected>교재 고르기</option>')+`<optgroup label="${g} 몰입교재">`+IMM.data.books[c.t].map(x=>`<option value="${immEsc(x.id)}"${bk===x.id?' selected':''}>${immEsc(x.name)}</option>`).join('')+'</optgroup>';
  o+=`<option value="${IMM_REG}"${bk===IMM_REG?' selected':''}>정규수업교재</option><option value="${IMM_CUS}"${bk===IMM_CUS?' selected':''}>직접 입력…</option>`;
  return `<select ${ro} onchange="immSetBk(${c.i},this.value)">${o}</select>`;
}
function immVolSel(c){ const cur=immC(c).vol||IMM.data.vol, ro=immCanEdit()?'':'disabled'; return `<span class="im-vw"><select ${ro} class="im-vs" onchange="immSetVol(${c.i},this.value)">${IMM.data.vols.map(v=>`<option${v===cur?' selected':''}>${immEsc(v)}</option>`).join('')}</select></span>`; }
function immMain(){
  const M=immModel(); let h='';
  if(!M.list.length) return '<div class="im-card im-empty">'+(immCanEdit()?'이번 학기 정규반 재원생이 없어요. 전체명단을 올리면 반이 자동으로 들어와요.':'담임이나 몰입 선생님으로 지정된 반이 없어요.')+'</div>';
  let curD='';
  immBlocks().forEach(b=>{
    if(b.d!==curD){ if(curD) h+='</div></div>'; curD=b.d; const n=immBlocks().filter(x=>x.d===b.d).reduce((a,x)=>a+x.secs.reduce((q,s)=>q+s.cls.length,0),0);
      h+=`<div class="im-dg ${b.d==='월수금'?'im-g1':'im-g2'}"><div class="im-dgh"><b>${b.d}</b><small>${n}개 반</small></div><div class="im-dgb">`; }
    const cls=[]; b.secs.forEach(s=>s.cls.forEach(c=>cls.push([s,c]))); cls.sort((x,y)=>(x[1].t==='c'?0:1)-(y[1].t==='c'?0:1));
    const cnt=n=>n.map(t=>cls.filter(x=>x[1].t===t).reduce((a,x)=>a+x[1].n-immMiss(x[1]).length,0));
    const [ch,ac]=cnt(['c','a']), ct=[ch?`CHESS <b>${ch}</b>`:'',ac?`ACE <b>${ac}</b>`:''].filter(Boolean).join(' · ');
    const time=b.st!=null?`<span class="im-t">${immFm(b.st)}–${immFm(b.st+b.tot)}</span>${b.wt?`<span class="im-wtn">숙제·대기 ${immFm(b.st+b.tot)}–${immFm(b.st+b.tot+b.wt)}</span>`:''}`:`<span class="im-t" style="color:#e2557a;font-size:15px;cursor:pointer" onclick="immTab('set')">시간 미입력 · 적으러 가기</span>`;
    h+=`<div class="im-card"><div class="im-ch"><h2>${b.d} ${b.bus.sort().join('·')}</h2>${time}<span class="im-e">${ct}</span></div><div class="im-cols">`;
    cls.forEach(([s,c])=>{
      const miss=immMiss(c).length, d=immC(c), bk=immBk(c), bo=IMM.data.books[c.t].find(x=>x.id===bk), ed=immCanEdit();
      h+=`<div class="im-col"><span class="im-lv ${c.t==='a'?'im-a':''}">${immEsc(c.lv)}</span><span class="im-mt"><i>${immEsc(immMt(c))}</i><em>${immTime(s,c)}</em><em class="im-rg">${immTime(s,c,'g')}</em></span>
      <div class="im-bkw">${immBookSel(c)}${bk===IMM_CUS?`<input ${ed?'':'disabled'} value="${immEsc(d.txt)}" placeholder="교재 이름 입력" onchange="immCset(IMM.model.list[${c.i}],'txt',this.value.trim());sylPaint()">`:''}${bo&&bo.vol?immVolSel(c):''}</div>
      <span class="im-nn">${c.n-miss}</span><span class="im-ms ${miss?'im-has':''}" onclick="immOpen('miss',${c.i})">${miss?`미수강 ${miss}명`:(ed?'미수강 고르기':'미수강 보기')}</span></div>`;
    });
    h+='</div></div>';
  });
  if(curD) h+='</div></div>';
  return h+(immCanEdit()?immDelivery():'');
}
function immAgg(){
  const M=immModel(), agg={};
  M.list.forEach(c=>{ const [a,sub,key,g]=immBook(c); if(!key) return; const k=g+'|'+key; const d=agg[k]=agg[k]||{g:g,key:key,reg:immBk(c)===IMM_REG,rows:[]}; d.rows.push(c); });
  const ord=(g,k)=>{ const L=IMM.data.books[g==='CHESS'?'c':'a'], i=L.findIndex(b=>k===b.name||k.indexOf(b.name+' · ')===0); return i>=0?i:(k==='정규수업교재'?900:1000); };
  const all=Object.keys(agg).map(k=>agg[k]).sort((a,b)=>(a.g<b.g?-1:a.g>b.g?1:0)||ord(a.g,a.key)-ord(b.g,b.key)||(a.key<b.key?-1:1));
  const qty=x=>x.reg?0:x.rows.reduce((a,c)=>a+c.n-immMiss(c).length+immEx(c),0);
  return {all:all,qty:qty,order:(()=>{ const o={}; all.forEach((x,i)=>{ o[x.key]=i; }); return o; })()};
}
function immDelivery(){
  const {all,qty}=immAgg(), M=immModel(), ed=immCanEdit();
  const unset=M.list.filter(c=>!immBk(c)).length;
  let o='<div class="im-card im-dl2"><div class="im-dtop"><span>교재 가져다 놓기</span><button class="im-save" onmousedown="immXlsx()">엑셀로 받기</button></div>';
  if(!all.length) return o+'<div class="im-empty">위에서 반마다 몰입교재를 고르면 여기에 교재별 권수가 모여요.</div></div>';
  if(!all.find(x=>x.g+'|'+x.key===IMM.ob)) IMM.ob=all[0].g+'|'+all[0].key;
  const sel=all.find(x=>x.g+'|'+x.key===IMM.ob);
  o+='<div class="im-mm"><div>';
  ['CHESS','ACE'].forEach(g=>{ if(!all.some(x=>x.g===g)) return; o+=`<div class="im-gt ${g==='ACE'?'im-ac':'im-ch'}">${g}<small>${g==='ACE'?'에이스':'체스'}</small></div>`;
    all.filter(x=>x.g===g).forEach(x=>{ const id=x.g+'|'+x.key; o+=`<div class="im-li ${g==='ACE'?'im-ac':'im-ch'} ${id===IMM.ob?'im-on':''}" onclick="IMM.ob=this.dataset.id;sylPaint()" data-id="${immEsc(id)}"><span>${immEsc(x.key.split(' · ')[0])}</span><b>${x.reg?'<small>없음</small>':qty(x)}</b></div>`; }); });
  o+='</div>';
  const tn=sel.rows.reduce((a,c)=>a+c.n,0), tm=sel.rows.reduce((a,c)=>a+immMiss(c).length,0);
  o+=`<div class="im-dt"><div class="im-hd2"><h3>${immEsc(sel.key.split(' · ')[0])}<i class="im-bdg ${sel.g==='ACE'?'im-a':'im-c'}">${sel.g}</i></h3><span>${sel.key.indexOf(' · ')>=0?immEsc(sel.key.split(' · ')[1])+' · ':''}${sel.rows.length}개 반</span></div>
  <div class="im-g im-h"><span>요일·부</span><span>강의실</span><span>몰입 선생님</span><span>반</span><span>원래 인원</span><span>미수강</span><span>듣는 인원</span><span>선생님 교재</span><span style="text-align:right">가져다 놓을 권수</span></div>`;
  sel.rows.forEach(c=>{ const m=immMiss(c).length;
    o+=`<div class="im-g"><span class="im-l">${c.d} ${c.bu?c.bu+'부':''}</span><span class="im-rm">${immEsc(c.room||'—')}</span><span class="im-tn">${immEsc(immMt(c))}</span><span class="im-cl"><i class="im-bdg ${c.t==='a'?'im-a':'im-c'}">${immEsc(c.lv)}</i></span><span>${c.n}</span><span class="${m?'im-mz':''}">${m?'−'+m:'0'}</span><span class="im-iv">${c.n-m}</span><span>${sel.reg?'':`<input ${ed?'':'disabled'} value="${immEx(c)}" onchange="immSetEx(${c.i},this.value)">`}</span><span class="im-bk">${sel.reg?'<small>없음</small>':(c.n-m+immEx(c))+'권'}</span></div>`; });
  o+=`<div class="im-g im-tt"><span class="im-l">합계</span><span></span><span></span><span></span><span>${tn}</span><span class="${tm?'im-mz':''}">${tm?'−'+tm:'0'}</span><span>${tn-tm}</span><span></span><span class="im-bk im-big">${sel.reg?'':qty(sel)+'권'}</span></div>
  <div class="im-nt">몰입수업을 안 듣는 학생은 뺀 인원이에요. 선생님 교재 칸은 반마다 1권이 기본이고 직접 고칠 수 있어요.</div></div></div></div>`;
  return o+`<div class="im-tot">주문 합계<b>${all.reduce((a,x)=>a+qty(x),0)}권</b></div>`+(unset?`<div class="im-hint" style="text-align:right">교재를 아직 안 고른 반 ${unset}개는 주문 합계에 안 들어가 있어요.</div>`:'');
}

/* ── 시간 설정 화면 ──────────────────────────────────────────── */
function immSetup(){
  const M=immModel(), ed=immCanEdit(), A0=600, A1=1320, pos=m=>(m-A0)/(A1-A0)*100, w=m=>m/(A1-A0)*100, ro=ed?'':'disabled';
  if(!M.secs.length) return '<div class="im-card im-empty">이번 학기 정규반 재원생이 없어요.</div>';
  if(IMM.sel>=M.secs.length) IMM.sel=0;
  const bdg=t=>`<span class="im-bd im-${t}">${t==='c'?'CHESS':'ACE'}</span>`;
  /* 왼쪽 목록: 요일(월수금·화목)별 상자 안에서 시작 시간 순서. 시간을 안 적은 부는 맨 아래.
     예전엔 반 이름 순서 그대로라 시간을 적어도 목록 순서가 안 바뀌었다. */
  const order=M.secs.map((r,i)=>({r:r,i:i,st:immTmin(immSec(r).st)})).sort((a,b)=>({'월수금':0,'화목':1,'요일미상':2}[a.r.d]-{'월수금':0,'화목':1,'요일미상':2}[b.r.d])||(a.st==null?1e9:a.st)-(b.st==null?1e9:b.st)||a.r.bu-b.r.bu||(a.r.t<b.r.t?-1:1));
  let h='<div class="im-main"><div class="im-lst"><div class="im-ax">'+[10,14,18,22].map(x=>`<span style="left:${pos(x*60)}%">${x}</span>`).join('')+'</div>';
  let cur='';
  order.forEach(o=>{
    const r=o.r, i=o.i, sd=immSec(r), s=o.st, du=immDur(sd); let bars='';
    if(r.d!==cur){ if(cur) h+='</div>'; cur=r.d; h+=`<div class="im-lg ${r.d==='월수금'?'im-g1':r.d==='화목'?'im-g2':''}"><div class="im-lgh">${r.d}</div>`; }
    if(s!=null) ['i','r'].forEach(f=>{ if(!r.cls.some(x=>immC(x).o===f)) return;
      bars+=`<div class="im-mb">${immSegs(sd,f).map(g=>`<i class="im-${g.k}" style="left:${pos(g.s)}%;width:${w(g.l)}%"></i>`).join('')}</div>`; });
    h+=`<div class="im-it ${i===IMM.sel?'im-on':''}" onclick="IMM.sel=${i};sylPaint()"><div><div><span class="im-nm2">${r.bu?r.bu+'부':'부 미지정'}</span>${bdg(r.t==='a'?'a':'c')}</div><div class="im-s">${s!=null?immFm(s)+'–'+immFm(s+du.tot)+(du.wt?' (+대기 '+du.wt+'분)':''):'시간 입력'}</div></div><div class="im-bw">${bars}</div></div>`; });
  if(cur) h+='</div>';
  h+='<div class="im-lgd"><span><i class="im-m"></i>몰입</span><span><i class="im-g"></i>정규</span><span><i class="im-b"></i>휴게</span><span><i class="im-w"></i>대기·숙제</span></div></div>';
  const r=M.secs[IMM.sel], sd=immSec(r), s=immTmin(sd.st), du=immDur(sd);
  const inp=(f,lab,u,cls)=>`<span>${lab}<input ${ro} class="im-n" value="${du[f]}" onchange="immSecSet('${r.k}','${f}',Math.max(0,parseInt(this.value)||0));sylPaint()"> ${u}</span>`;
  h+=`<div class="im-dt"><h2>${r.d} ${r.bu?r.bu+'부':'부 미지정'}${bdg(r.t==='a'?'a':'c')}</h2><div class="im-row3"><span>시작<input ${ro} class="${s==null?'im-bad':''}" value="${immEsc(sd.st)}" placeholder="00:00" onchange="immSecSet('${r.k}','st',this.value.trim());sylPaint()"></span>${inp('mi','몰입','분')}${inp('rg','정규','분')}${inp('br','수업 중간 휴게','분')}${inp('wt','수업 뒤 대기·숙제','분')}<span class="im-tt">${s!=null?immFm(s)+' – '+immFm(s+du.tot)+(du.wt?`<small>대기 ~${immFm(s+du.tot+du.wt)}</small>`:''):'시작 시간을 적어주세요 (예: 13:10)'}</span></div>
  <div class="im-all" style="margin-bottom:2px"><span style="flex:1">레벨마다 <b>몰입 선생님</b>과 먼저 하는 수업을 골라요 (몰입 선생님은 담임과 달라도 돼요)</span>${ed?`전체 <button onclick="immAllO(${IMM.sel},'i')">몰입 먼저</button><button onclick="immAllO(${IMM.sel},'r')">정규 먼저</button>`:''}</div>`;
  r.cls.forEach(c=>{
    const d=immC(c), f=d.o, mt=immMt(c), sg=immSegs(sd,f), nm={m:'몰입',g:'정규',b:'휴게',w:'대기'};
    h+=`<div class="im-lr"><span class="im-nm2 im-bd ${c.t==='a'?'im-a':''}">${immEsc(c.lv)}</span><div class="im-tsel"><select ${ro} onchange="immSetMt(${c.i},this.value)">${M.teachers.map(t=>`<option${t===mt?' selected':''}>${immEsc(t)}</option>`).join('')}</select><small>${mt!==c.tch?'담임 '+immEsc(c.tch):'담임과 같음'}</small></div><div class="im-sg2"><b class="${f==='i'?'im-on':''}" onclick="immSetO(${c.i},'i')">몰입 먼저</b><b class="${f==='r'?'im-on':''}" onclick="immSetO(${c.i},'r')">정규 먼저</b></div>
    <div><div class="im-pb">${(sg.length?sg:[{k:f==='i'?'m':'g',l:du.mi||1},{k:f==='i'?'g':'m',l:du.rg||1}]).map(g=>`<i class="im-${g.k}" style="flex:${g.l||1}"></i>`).join('')}</div>${s!=null?`<div class="im-tl2">${sg.map(g=>`<span>${nm[g.k]} ${immFm(g.s)}–${immFm(g.s+g.l)}</span>`).join('')}</div>`:''}</div></div>`; });
  return h+'</div></div>';
}

/* ── 팝업 (미수강 고르기 · 교재 목록 수정) ───────────────────── */
function immModal(){
  const m=IMM.modal; if(!m) return '';
  const ed=immCanEdit();
  if(m.t==='miss'){
    const c=immModel().list[m.i]; if(!c) return '';
    const miss=immC(c).miss||[];
    return `<div class="im-ov" onclick="if(event.target===this){IMM.modal=null;sylPaint()}"><div class="im-md"><div class="im-mh"><div><h3>${immEsc(c.lv)} · ${immEsc(immMt(c))}</h3><p>${ed?'몰입 안 듣는 학생을 눌러서 표시해요':'몰입 안 듣는 학생 (보기만 가능해요)'}</p></div><span class="im-x" onclick="IMM.modal=null;sylPaint()">✕</span></div>
    <div class="im-cps">${c.students.map(s=>{ const on=miss.indexOf(s.code)>=0; return `<span class="im-cp ${on?'im-x':''}" ${ed?`onclick="immTogMiss(${c.i},this.dataset.c)" data-c="${immEsc(s.code)}"`:''}>${immEsc(s.name||s.code)}<small>${immEsc(s.grade)}</small></span>`; }).join('')}</div>
    <div class="im-mf"><span><b>${c.n-immMiss(c).length}</b>명 듣는 중 · <b class="im-g">${immMiss(c).length}</b>명 안 들음</span><button class="im-save" onclick="IMM.modal=null;sylPaint()">닫기</button></div></div></div>`;
  }
  const sec=(k,t)=>`<div class="im-bh2">${t}</div>`+IMM.data.books[k].map((b,i)=>`<div class="im-bl"><input type="text" value="${immEsc(b.name)}" placeholder="교재 이름" onchange="immBEd('${k}',${i},'name',this.value)"><input type="text" value="${immEsc(b.sub)}" placeholder="보조 설명(선택)" onchange="immBEd('${k}',${i},'sub',this.value)">${k==='a'?`<label><input type="checkbox" ${b.vol?'checked':''} onchange="immBEd('a',${i},'vol',this.checked?1:0)">권 표시</label><label><input type="checkbox" ${b.unit?'checked':''} onchange="immBEd('a',${i},'unit',this.checked?1:0)">단원</label>`:'<span></span><span></span>'}<span class="im-del" onclick="immBDel('${k}',${i})">삭제</span></div>`).join('')+`<span class="im-add" onclick="immBAdd('${k}')">+ 교재 추가</span>`;
  const vl=IMM.data.vols.map((v,i)=>`<div class="im-bl" style="grid-template-columns:1fr 50px"><input type="text" value="${immEsc(v)}" onchange="immVEd(${i},this.value)"><span class="im-del" onclick="immVDel(${i})">삭제</span></div>`).join('');
  return `<div class="im-ov" onclick="if(event.target===this){IMM.modal=null;sylPaint()}"><div class="im-md" style="width:680px"><div class="im-mh"><div><h3>교재 목록 수정</h3><p>분원에서 쓰는 몰입교재로 이름을 바꾸거나 추가·삭제해요. 이름을 바꾸면 이미 고른 반에도 같이 바뀌어요.</p></div><span class="im-x" onclick="IMM.modal=null;sylPaint()">✕</span></div>
  <div style="max-height:60vh;overflow:auto;padding-right:6px">${sec('c','CHESS')}${sec('a','ACE')}<div class="im-bh2">한끝영 권 (시간표 위에서 고르는 목록)</div>${vl}<span class="im-add" onclick="immVAdd()">+ 권 추가</span></div>
  <div class="im-mf"><span>${IMM.bmsg?immEsc(IMM.bmsg):''}</span><button class="im-save" onclick="IMM.modal=null;IMM.bmsg='';sylPaint()">완료</button></div></div></div>`;
}

/* ── 탭 몸통 (syllabus.js 의 sylPaint 가 부른다) ─────────────── */
function sylPaneImm(){
  immCss();
  if(IMM.key!==SYL.brId+'|'+SYL.semId || !IMM.data){
    immLoad().then(()=>{ if(SYL.tab==='imm') sylPaint(); });
    return '<div style="padding:40px;color:var(--mut)">불러오는 중…</div>';
  }
  const ed=immCanEdit();
  let h='<div class="im">';
  if(IMM.missing) h+='<div class="im-warn"><b>몰입 설정 표(imm_settings)가 아직 없어요.</b> Supabase SQL Editor 에서 <code>sql/immersion.sql</code> 을 한 번 실행해 주세요. 그 전에는 고쳐도 저장되지 않아요(화면에서만 바뀌고 새로고침하면 사라져요).</div>';
  if(IMM.err) h+=`<div class="im-warn">${immEsc(IMM.err)}</div>`;
  if(!ed) h+='<div class="im-ro">보기만 가능해요. 내 반만 보여요. 시간·몰입 선생님·교재는 분원 관리자가 정해요.</div>';
  h+=`<div class="im-bar"><div class="im-seg"><b class="${IMM.view==='tt'?'im-on':''}" onclick="immTab('tt')">시간표</b><b class="${IMM.view==='set'?'im-on':''}" onclick="immTab('set')">시간 설정</b><b class="${IMM.view==='lu'?'im-on':''}" onclick="immTab('lu')">교재 라인업</b></div><span class="im-sp"></span>`;
  if(IMM.view==='tt'){
    h+=`<div class="im-vol">한끝영 <select ${ed?'':'disabled'} onchange="immSetBaseVol(this.value)">${IMM.data.vols.map(v=>`<option${v===IMM.data.vol?' selected':''}>${immEsc(v)}</option>`).join('')}</select></div>`;
    if(ed) h+='<button class="im-gbtn" onclick="IMM.modal={t:\'books\'};sylPaint()">교재 목록 수정</button>';
    h+='<button class="im-gbtn" onclick="immTtXlsx()">시간표 엑셀</button>';
    h+=`<div class="im-seg">${[['all','전체'],['mwf','월수금'],['tt','화목']].map(x=>`<b class="${IMM.day===x[0]?'im-on':''}" onclick="IMM.day='${x[0]}';sylPaint()">${x[1]}</b>`).join('')}</div>`;
  } else if(IMM.view==='set') h+=`<span class="im-msg">${ed?'바꾸면 자동으로 저장돼요':''}</span>`;
  h+='</div>'+(IMM.view==='tt'?immMain():IMM.view==='lu'?(typeof immLineup==='function'?immLineup():'<div class="im-warn">라인업 파일(immersion-lineup.js)을 못 불러왔어요.</div>'):immSetup())+immModal()+'</div>';
  return h;
}
function immTab(v){ IMM.view=v; sylPaint(); }

/* ── 고치는 동작들 ─────────────────────────────────────────── */
function immL(i){ return immModel().list[i]; }
function immSetBk(i,v){ immCset(immL(i),'bk',v); sylPaint(); }
function immSetVol(i,v){ immCset(immL(i),'vol',v); sylPaint(); }
function immSetBaseVol(v){ if(!immCanEdit()) return; IMM.data.vol=v; Object.keys(IMM.data.cls).forEach(k=>{ IMM.data.cls[k].vol=null; }); immSave(); sylPaint(); }
function immSetEx(i,v){ immCset(immL(i),'ex',Math.max(0,parseInt(v)||0)); sylPaint(); }
function immSetMt(i,v){ const c=immL(i); immCset(c,'mt',v===c.tch?'':v); sylPaint(); }
function immSetO(i,o){ immCset(immL(i),'o',o); sylPaint(); }
function immAllO(si,o){ if(!immCanEdit()) return; immModel().secs[si].cls.forEach(c=>{ const d=IMM.data.cls[c.cn]=IMM.data.cls[c.cn]||{mt:'',o:'i',bk:'',txt:'',unit:'',vol:null,ex:null,miss:[]}; d.o=o; }); immSave(); sylPaint(); }
function immOpen(t,i){ IMM.modal={t:t,i:i}; sylPaint(); }
function immTogMiss(i,code){ const c=immL(i); const d=immC(c), m=(d.miss||[]).slice(), k=m.indexOf(code); if(k>=0) m.splice(k,1); else m.push(code); immCset(c,'miss',m); sylPaint(); }
function immInUse(id){ return immModel().list.filter(c=>immBk(c)===id).length; }
function immBMsg(t){ IMM.bmsg=t; sylPaint(); }
function immBEd(k,i,f,v){ if(!immCanEdit()) return; IMM.model=IMM.modelAll=null; const b=IMM.data.books[k][i]; b[f]=typeof v==='string'?v.trim():v; if(f==='name'&&!b.name) b.name='(이름 없음)'; immSave(); sylPaint(); }
function immBAdd(k){ if(!immCanEdit()) return; IMM.model=IMM.modelAll=null; IMM.data.books[k].push({id:'b'+Date.now().toString(36),name:'새 교재',sub:'',vol:0,unit:0}); immSave(); sylPaint(); }
function immBDel(k,i){ if(!immCanEdit()) return; IMM.model=IMM.modelAll=null; const b=IMM.data.books[k][i], n=immInUse(b.id); if(n){ immBMsg(b.name+' — '+n+'개 반이 쓰는 중이라 지울 수 없어요. 먼저 그 반의 교재를 바꿔주세요.'); return; } IMM.data.books[k].splice(i,1); immSave(); sylPaint(); }
function immVEd(i,v){ if(!immCanEdit()) return; const old=IMM.data.vols[i]; IMM.data.vols[i]=v.trim()||old; if(IMM.data.vol===old) IMM.data.vol=IMM.data.vols[i]; Object.keys(IMM.data.cls).forEach(k=>{ if(IMM.data.cls[k].vol===old) IMM.data.cls[k].vol=IMM.data.vols[i]; }); immSave(); sylPaint(); }
function immVAdd(){ if(!immCanEdit()) return; IMM.data.vols.push('새 권'); immSave(); sylPaint(); }
function immVDel(i){ if(!immCanEdit()) return; if(IMM.data.vols.length<2){ immBMsg('한 개는 남겨야 해요.'); return; } const v=IMM.data.vols.splice(i,1)[0]; if(IMM.data.vol===v) IMM.data.vol=IMM.data.vols[0]; Object.keys(IMM.data.cls).forEach(k=>{ if(IMM.data.cls[k].vol===v) IMM.data.cls[k].vol=null; }); immSave(); sylPaint(); }

/* ── 엑셀 ─────────────────────────────────────────────────── */
async function immXlsx(){
  if(typeof ExcelJS==='undefined' || typeof immBuildXlsx!=='function'){ toast('엑셀 도구를 불러오지 못했습니다. 새로고침(Ctrl+Shift+R) 후 다시 눌러 주세요','err'); return; }
  const {all,order}=immAgg(), D=[];
  all.forEach(x=>{ if(x.reg) return; x.rows.forEach(c=>{ D.push({g:x.g,key:x.key,day:c.d+' '+(c.bu?c.bu+'부':''),room:c.room||'',mt:immMt(c),lv:c.lv,n:c.n,miss:immMiss(c).length,ex:immEx(c)}); }); });
  if(!D.length){ toast('교재를 고른 반이 없어요','err'); return; }
  const b=getBranch(SYL.brId)||{}, sem=(db.semesters.find(s=>s.id===SYL.semId)||{}).name||'';
  try{
    const wb=immBuildXlsx(ExcelJS,D,(b.name||'')+' · '+sem+' 몰입교재 가져다 놓기',order);
    const buf=await wb.xlsx.writeBuffer(), a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
    a.download=(b.name||'분원')+'_몰입교재_가져다놓기_'+sem+'.xlsx'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  }catch(e){ console.error(e); toast('엑셀을 만들지 못했습니다','err'); }
}

/* 시간표 엑셀 — 화면 '시간표' 탭과 같은 묶음(부·시간대)을 요일 전체로 내려받는다(보고 있는 요일 필터와 무관). */
async function immTtXlsx(){
  if(typeof ExcelJS==='undefined' || typeof immBuildTimetableXlsx!=='function'){ toast('엑셀 도구를 불러오지 못했습니다. 새로고침(Ctrl+Shift+R) 후 다시 눌러 주세요','err'); return; }
  const keep=IMM.day; IMM.day='all'; let blocks; try{ blocks=immBlocks(); } finally{ IMM.day=keep; }
  const B=blocks.map(bl=>{
    const secs=bl.secs, rows=[]; let wait='';
    secs.forEach(s=>{ const sd=immSec(s), st=immTmin(sd.st);
      s.cls.forEach(c=>{
        const sg=st!=null?immSegs(sd,immC(c).o):[], m=sg.find(x=>x.k==='m'), g=sg.find(x=>x.k==='g'), w=sg.find(x=>x.k==='w');
        if(w&&!wait) wait='숙제·대기 '+immFm(w.s)+'–'+immFm(w.s+w.l);
        const bk=immBook(c);
        rows.push({g:c.t==='c'?'CHESS':'ACE',lv:c.lv,tch:c.tch,mt:immMt(c),mtime:m?immFm(m.s)+'–'+immFm(m.s+m.l):'',rtime:g?immFm(g.s)+'–'+immFm(g.s+g.l):'',room:c.room||'',n:c.n-immMiss(c).length,book:(bk[0]==='교재 고르기'?'':bk[0]+(bk[1]?' · '+bk[1]:''))});
      }); });
    rows.sort((a,b)=>(a.g==='CHESS'?0:1)-(b.g==='CHESS'?0:1)||a.lv.localeCompare(b.lv,'en',{numeric:true}));
    const bus=bl.bus.join('·'), tm=bl.st!=null?'  '+immFm(bl.st)+'–'+immFm(bl.st+bl.tot):'  (시간 미정)';
    return {d:bl.d,title:bl.d+' '+bus+tm,wait:wait,rows:rows};
  }).filter(b=>b.rows.length);
  if(!B.length){ toast('시간표에 넣을 반이 없어요','err'); return; }
  const br=getBranch(SYL.brId)||{}, sem=(db.semesters.find(x=>x.id===SYL.semId)||{}).name||'';
  try{
    const wb=immBuildTimetableXlsx(ExcelJS,B,(br.name||'')+' · '+sem+' 몰입 시간표');
    const buf=await wb.xlsx.writeBuffer(), a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
    a.download=(br.name||'분원')+'_몰입시간표_'+sem+'.xlsx'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  }catch(e){ console.error(e); toast('엑셀을 만들지 못했습니다','err'); }
}
