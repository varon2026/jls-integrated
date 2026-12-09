/* ============================================================================
   교재리스트 (학사관리 › 교재리스트)

   목적: 겨울학기 전체명단을 올리면 반 이름에서 레벨을 읽어, 선생님마다 받을 교재
   목록을 자동으로 만든다. 예전엔 본사가 보낸 '분원 교재 배부현황' 엑셀에서
   선생님 칸에 1을 손으로 찍었다.

   · 기본 교재 목록은 textbook-data.js(본사 교재 리스트)에 있다.
   · 분원이 어떤 레벨의 교재를 바꾸면(활용교재 변경 · HM처럼 전부 외부교재) 그 분원·학기·레벨의
     '바뀐 전체 목록'을 tb_levels 에 한 줄 저장한다. 줄이 없으면 기본 목록.
   · 교재 한 권마다 학원 배부(분원이 체크) / 수령 확인(담임이 체크) / 받은 것과 다름(담임)을
     tb_checks 에 저장한다. 이 화면은 saveDB 를 안 쓴다 — 담임 계정은 읽기 전용이라
     saveDB 가 막혀 있고(미통과 관리와 같은 사정), 내 표에만 직접 쓰는 편이 안전하다.
   · 선생님은 따로 등록하지 않는다. 전체명단의 반 → 담임에서 그대로 읽는다.

   에이스는 레벨 + 텀(1-3개월=3번째 텀, 4-6개월=4번째 텀)으로 목록이 갈린다.
   반 이름에 괄호가 없으면(예: [PA1]) 화면 위에서 고른 텀으로 본다.
   ============================================================================ */
const TB = {
  term: '3',            // 괄호 없는 에이스 반을 몇 번째 텀으로 볼지
  sel: null,            // 분원 화면에서 고른 선생님(teacherKey)
  levels: new Map(),    // `${분원}|${학기}|${레벨}` → 바뀐 목록
  checks: new Map(),    // `${teacherKey}|${레벨}|${교재명}` → {delivered,received,mismatch}
  loadedFor: '', missing: false, model: null, tab: 'teacher'
};
const TB_AREAS = ['활용','독해','듣기','단어','문법','쓰기','말하기','스토리북','CHESS','몰입','해설','모의고사','내신','외부'];

function tbIsMgr(){ return !!session && (session.role==='admin' || session.role==='branch'); }
function tbBranchId(){ return session.role==='admin' ? (state.tbBranch || (db.branches[0]&&db.branches[0].id)) : session.branchId; }

/* ── 반 이름 → 레벨 열쇠 ─────────────────────────────────────────── */
function tbLevelKey(cn){
  const m = String(banLevel(cn)||'').trim().match(/^([A-Za-z]+\d*)\s*(?:\(([^)]*)\))?/);
  if(!m) return '';
  const base = m[1].toUpperCase(), par = m[2]||'';
  if(banIsChess(base)) return base;
  let term = TB.term;
  if(/4\s*[-~]\s*6/.test(par)) term='4'; else if(/1\s*[-~]\s*3/.test(par)) term='3';
  /* 반 이름에 '(고등)'이라고 적혔을 때만 고등 표로 본다. HM3(4-6)처럼 텀이 적힌 반은 텀 그대로 두고
     (화면에 'HM3 (4-6개월)'로 나옴) 교재 목록만 없으면 고등 표를 빌려 쓴다(tbBase). 예전엔 HM3 가 에이스
     표에 없다는 이유로 'HM3 (고등)'으로 바꿔 버려서 HM3(4-6) 반이 고등 반처럼 보였다. */
  if(/고등/.test(par)) return base+'(고등)|3';
  return base+'|'+term;
}
function tbLevelLabel(lk){
  if(lk.indexOf('|')<0) return lk;
  const p=lk.split('|'); const hi=/\(고등\)/.test(p[0]);
  return hi ? p[0].replace('(고등)',' (고등)') : p[0]+' ('+(p[1]==='4'?'4-6개월':'1-3개월')+')';
}
function tbBase(lk){
  if(lk.indexOf('|')<0) return TB_BASE.chess[lk]||[];
  const p=lk.split('|');
  return ((TB_BASE.ace[p[0]]||{})[p[1]]) || ((TB_BASE.ace[p[0]+'(고등)']||{})[p[1]]) || ((TB_BASE.ace[p[0]+'(고등)']||{})['3']) || [];
}
let _tbAllNames=null;
function tbAllBaseNames(){
  if(_tbAllNames) return _tbAllNames;
  const s=new Set();
  Object.values(TB_BASE.chess).forEach(a=>a.forEach(i=>s.add(i.n)));
  Object.values(TB_BASE.ace).forEach(t=>Object.values(t).forEach(a=>a.forEach(i=>s.add(i.n))));
  /* 드롭다운 후보에 있는 이름도 '기본 목록'으로 본다 — 안 그러면 활용교재를 골랐는데 외부교재 표시가 붙는다 */
  Object.values(TB_CHOICES).forEach(f=>Object.values(f).forEach(a=>a.forEach(n=>s.add(n))));
  Object.values(TB_OPTION).forEach(a=>a.forEach(i=>s.add(i.n)));      // 옵션안 교재도 외부교재로 안 보이게
  s.add('활용없음');
  return (_tbAllNames=s);
}
/* 활용·문법·몰입교재는 드롭다운으로 고른다 — 후보는 체스/에이스별로 따로(textbook-data.js의 TB_CHOICES) */
const TB_PICK_AREAS=['활용','문법','몰입'];
/* 활용교재를 안 쓰는 분원·반을 위한 선택지. 이름이 '활용없음'인 줄은 교재가 아니라 '없음' 표시라서
   배부·수령 체크, 권수 집계, 엑셀에서 전부 뺀다(드롭다운에서 다시 고를 수 있게 줄 자체는 남겨 둔다). */
const TB_NONE='활용없음';
function tbChoices(lk, area){
  const fam = lk.indexOf('|')<0 ? 'chess' : 'ace';
  const c=((TB_CHOICES[fam]||{})[area]||[]).slice();
  return (area==='활용' && c.length) ? [TB_NONE].concat(c) : c;
}
/* 몰입교재는 여름·겨울학기에만 나간다(운영자). 봄·가을학기엔 목록에서 뺀다. */
function tbHasImmersion(semId){ return /summer|winter/.test(String(semId||'')); }
/* 이 분원·학기·레벨의 교재 목록: 분원이 고친 게 있으면 그것, 없으면 기본 */
/* 옵션안 — 이 레벨에 옵션안이 있는지, 지금 목록이 옵션안과 같은지(같으면 '옵션안'으로 본다) */
function tbOption(lk){ return (typeof TB_OPTION!=='undefined' && TB_OPTION[lk]) || null; }
const tbSig=a=>JSON.stringify((a||[]).map(i=>[i.n,i.a||'']));
function tbItems(brId, semId, lk){
  const o = TB.levels.get(brId+'|'+semId+'|'+lk);
  /* 분원이 저장해 둔 목록이 기본과 똑같으면 '수정'이 아니다 — 기본 목록을 나중에 그 내용으로 고쳤을 때
     예전에 저장해 둔 줄이 계속 '분원 수정·외부교재'로 보이지 않게 한다. */
  const same = o && JSON.stringify(o.map(i=>[i.n,i.a||'',i.g||'']))===JSON.stringify(tbBase(lk).map(i=>[i.n,i.a||'','']));
  const arr = ((o&&!same)?o:tbBase(lk)).map(i=>({n:i.n, a:i.a||'', g:i.g||''})).filter(i=> i.a!=='몰입' || tbHasImmersion(semId));
  const known = tbAllBaseNames();
  arr.forEach(i=>{ i.none = (i.n===TB_NONE); i.x = !i.none && !known.has(i.n); });     // 기본 목록에 없는 이름 = 외부교재
  const opt=tbOption(lk), isOpt = !!(opt && o && tbSig(o)===tbSig(opt));
  /* mode: base(기본안) · opt(옵션안) · custom(분원이 직접 고친 목록) */
  return {items:arr, changed:!!o && !same && !isOpt, mode: same||!o ? 'base' : (isOpt ? 'opt' : 'custom'), hasOpt:!!opt};
}

/* 담임 변경 예약(변경일 전) — 새 담임이 미리 볼 때 이전 담임의 교재 배부·실라버스를 화면에서만 빌려 보여 준다.
   (등록 때 복사가 안 된 예약도, 복사 뒤 이전 담임이 고친 것도 변경일 전까지는 따라간다. 새 담임 몫이 이미 있으면 그걸 우선.)
   변경일이 지나면 DB 에 있는 새 담임 몫만 쓴다 — 그 전에 복사돼 있지 않았다면 새 담임이 올려야 한다. */
function tbPendingChanges(brId, semId){
  if(typeof db==='undefined' || !db || !db.teacherChanges) return [];
  const kst=new Date(Date.now()+9*3600*1000).toISOString().slice(0,10);
  return db.teacherChanges.filter(c=>c.branchId===brId && c.semesterId===semId && c.date && c.date>kst && teacherKey(c.fromTeacher) && teacherKey(c.toTeacher) && teacherKey(c.fromTeacher)!==teacherKey(c.toTeacher));
}
/* ── 서버 읽기 · 쓰기 ──────────────────────────────────────────── */
async function tbLoad(brId, semId){
  const tag = brId+'|'+semId;
  if(TB.loadedFor===tag) return;
  if(!sb){ try{ initSupabase(); }catch(e){ console.error(e); } }
  TB.levels = new Map(); TB.checks = new Map(); TB.missing=false;
  try{
    const a = await sb.from('tb_levels').select('*').eq('branch_id',brId).eq('semester_id',semId);
    const b = await sb.from('tb_checks').select('*').eq('branch_id',brId).eq('semester_id',semId).limit(20000);
    if(a.error) throw a.error;
    if(b.error) throw b.error;
    (a.data||[]).forEach(r=> TB.levels.set(brId+'|'+semId+'|'+r.level_key, Array.isArray(r.items)?r.items:[]));
    (b.data||[]).forEach(r=> TB.checks.set(r.teacher_key+'|'+r.level_key+'|'+r.book_name, {delivered:!!r.delivered, received:!!r.received, mismatch:!!r.mismatch}));
    tbPendingChanges(brId, semId).forEach(c=>{
      const lk=tbLevelKey(c.className), fk=teacherKey(c.fromTeacher), tk=teacherKey(c.toTeacher); if(!lk) return;
      [...TB.checks.keys()].forEach(k=>{ const p=k.split('|'); if(p[0]!==fk) return; const rest=p.slice(1).join('|'); if(p[1]!==lk && !rest.startsWith(lk+'|')) return;
        const nk=tk+'|'+rest; if(!TB.checks.has(nk)) TB.checks.set(nk, Object.assign({},TB.checks.get(k))); });
    });
    TB.loadedFor = tag;
  }catch(e){
    console.error('교재리스트 불러오기 실패', e);
    TB.missing = true;       // sql/textbook_list.sql 을 아직 안 돌린 경우
  }
}
function tbChk(tk, lk, name){ return TB.checks.get(tk+'|'+lk+'|'+name) || {delivered:false,received:false,mismatch:false}; }
async function tbSetCheck(tk, lk, name, patch){
  if(TB.missing){ toast('교재리스트 표가 아직 없습니다 — sql/textbook_list.sql 을 먼저 실행해 주세요','err'); return; }
  const key=tk+'|'+lk+'|'+name, old=tbChk(tk,lk,name), next=Object.assign({},old,patch);
  /* 받은 게 맞다고 확인하면 '다름' 표시는 풀고, 배부를 취소하면 수령 확인도 같이 푼다 */
  if(patch.received) next.mismatch=false;
  if(patch.mismatch) next.received=false;
  if(patch.delivered===false){ next.received=false; next.mismatch=false; }
  TB.checks.set(key,next);
  const row={branch_id:tbBranchId(), semester_id:state.semId, teacher_key:tk, level_key:lk, book_name:name,
    delivered:next.delivered, received:next.received, mismatch:next.mismatch,
    updated_by:(session&&session.username)||null, updated_at:new Date().toISOString()};
  const { error } = await sb.from('tb_checks').upsert(row, {onConflict:'branch_id,semester_id,teacher_key,level_key,book_name'});
  if(error){ console.error(error); TB.checks.set(key,old); toast('저장하지 못했습니다. 다시 눌러 주세요','err'); }
  tbPaint();
}
async function tbSaveLevel(brId, semId, lk, items){
  const baseSame = JSON.stringify(tbBase(lk).map(i=>[i.n,i.a||'',''])) === JSON.stringify(items.map(i=>[i.n,i.a||'',i.g||'']));
  const k=brId+'|'+semId+'|'+lk;
  let error;
  if(baseSame){
    ({error} = await sb.from('tb_levels').delete().eq('branch_id',brId).eq('semester_id',semId).eq('level_key',lk));
    if(!error) TB.levels.delete(k);
  } else {
    ({error} = await sb.from('tb_levels').upsert({branch_id:brId, semester_id:semId, level_key:lk, items:items,
      updated_by:(session&&session.username)||null, updated_at:new Date().toISOString()}, {onConflict:'branch_id,semester_id,level_key'}));
    if(!error) TB.levels.set(k, items);
  }
  if(error){ console.error(error); toast('저장하지 못했습니다','err'); return false; }
  return true;
}

/* ── 전체명단 → 선생님별 레벨·반 ────────────────────────────────── */
function tbBuild(brId, semId){
  const byT = new Map();
  /* 담임 변경 예약(변경일이 아직 안 온 것) — 이전 담임은 그날까지 자기 반을 그대로 보고,
     새 담임도 미리 볼 수 있게 같은 반을 새 담임 몫에도 넣는다(담임이 바뀌기 전에 실라버스를 준비해야 해서).
     예전엔 변경일 전엔 새 담임에게 반이 아예 안 보였다. */
  const pend = new Map();
  if(typeof db!=='undefined' && db && db.teacherChanges){
    const kst=new Date(Date.now()+9*3600*1000).toISOString().slice(0,10);
    db.teacherChanges.forEach(c=>{
      if(c.branchId!==brId || c.semesterId!==semId || !c.date || c.date<=kst) return;
      if(!pend.has(c.className)) pend.set(c.className,[]);
      pend.get(c.className).push(c.toTeacher);
    });
  }
  const put=(nameRaw, r)=>{
    const name = String(nameRaw||'').trim() || '담임 미지정';
    const tk = teacherKey(name);
    if(!byT.has(tk)) byT.set(tk,{key:tk, name:name, classes:new Map()});
    const t=byT.get(tk);
    if(/[가-힣]/.test(name) && !/[가-힣]/.test(t.name)) t.name=name;
    const cn=String(r.className||'').trim();
    if(!cn) return;
    if(!t.classes.has(cn)) t.classes.set(cn,{cn:cn, n:0});
    t.classes.get(cn).n++;
  };
  activeRecordsOf(brId, semId).forEach(r=>{
    put(r.teacher, r);
    (pend.get(String(r.className||'').trim())||[]).forEach(nt=>{ if(teacherKey(nt)!==teacherKey(r.teacher)) put(nt, r); });
  });
  const unreadable=[];
  const teachers=[...byT.values()].map(t=>{
    const lvMap=new Map();
    t.classes.forEach(c=>{
      const lk=tbLevelKey(c.cn);
      if(!lk || !/^\s*\[/.test(c.cn)){ unreadable.push({teacher:t.name, cn:c.cn}); return; }
      if(!lvMap.has(lk)) lvMap.set(lk,{lk:lk, label:tbLevelLabel(lk), classes:[]});
      lvMap.get(lk).classes.push(c);
    });
    const levels=[...lvMap.values()].sort((a,b)=> banLvRank(a.lk.split('|')[0]) - banLvRank(b.lk.split('|')[0]) || a.lk.localeCompare(b.lk));
    levels.forEach(L=>{
      const r=tbItems(brId, semId, L.lk); L.items=r.items; L.changed=r.changed; L.mode=r.mode; L.hasOpt=r.hasOpt;
      L.students=L.classes.reduce((s,c)=>s+c.n,0);
      L.grade=tbGradeOf(L.classes); L.gcodes=tbGradeCodes(L.classes);
    });
    return {key:t.key, name:t.name, levels:levels};
  }).filter(t=>t.levels.length)
    .sort((a,b)=>a.name.localeCompare(b.name,'ko'));
  return {teachers:teachers, unreadable:unreadable};
}
/* 레벨 하나에 학년이 다른 반이 섞여 있으면(PA2 1-3개월 = 화목 초6 + 월수금 중1) 학년을 전부 보여준다.
   예전엔 제일 많은 학년 하나만 보여줘서(동수면 앞의 것) 중1반이 있는데도 '6학년'으로만 떴다. */
/* 이 레벨 반들의 학년 코드(E5 E6 M1…) — 둘 이상이면 문법책마다 '초6용·중1용' 딱지를 붙일 수 있다 */
function tbGradeCodes(classes){
  const seen={}; classes.forEach(c=>{ banParts(c.cn).map(banGrade).filter(Boolean).forEach(g=>{ seen[g]=1; }); });
  return ['E5','E6','M1','M2','M3'].filter(g=>seen[g]);
}
const TB_GKO={E5:'초5',E6:'초6',M1:'중1',M2:'중2',M3:'중3'};
function tbGradeOf(classes){
  const seen={};
  classes.forEach(c=>{ banParts(c.cn).map(banGrade).filter(Boolean).forEach(g=>{ seen[g]=1; }); });
  const NAME={E5:'5학년',E6:'6학년',M1:'중등1',M2:'중등2',M3:'중등3'};
  return ['E5','E6','M1','M2','M3'].filter(g=>seen[g]).map(g=>NAME[g]).join('/');
}
function tbClassLine(c, brId){
  const bu=banBu(c.cn, brId);
  const rm=banRoom(c.cn);
  return (bu?bu.label.replace(/\s*·\s*\d+:\d+~\d+:\d+$/,''):stripBooks(c.cn))+(rm?' · '+rm:'')+' · '+c.n+'명';
}
function tbCount(t){
  let all=0, got=0;
  t.levels.forEach(L=>L.items.forEach(i=>{ if(i.none) return; all++; if(tbChk(t.key,L.lk,i.n).received) got++; }));
  return {all:all, got:got};
}
/* 담임 한 명의 '학원 배부' 현황 — 이 숫자가 다 차야 실라버스(syllabus.js)가 그 담임에게 열린다 */
function tbDeliverState(t){
  let all=0, del=0;
  t.levels.forEach(L=>L.items.forEach(i=>{ if(i.none) return; all++; if(tbChk(t.key,L.lk,i.n).delivered) del++; }));
  return {all:all, del:del};
}
/* '교재 배부' — 이 담임의 교재 전부를 한 번에 배부 처리. 한 권씩 저장하면 느리고 중간에 끊기면 반쪽이 되므로 한 번에 올린다 */
async function tbDeliverAll(){
  const t=tbCur(); if(!t || !tbIsMgr()) return;
  if(TB.missing){ toast('교재리스트 표가 아직 없습니다 — sql/textbook_list.sql 을 먼저 실행해 주세요','err'); return; }
  const rows=[], olds=[];
  t.levels.forEach(L=>L.items.forEach(it=>{
    if(it.none) return;
    const k=tbChk(t.key,L.lk,it.n); if(k.delivered) return;
    olds.push([t.key+'|'+L.lk+'|'+it.n, k]);
    rows.push({branch_id:tbBranchId(), semester_id:state.semId, teacher_key:t.key, level_key:L.lk, book_name:it.n,
      delivered:true, received:k.received, mismatch:k.mismatch,
      updated_by:(session&&session.username)||null, updated_at:new Date().toISOString()});
  }));
  if(!rows.length){ toast('이미 전부 배부되어 있어요','ok'); return; }
  rows.forEach(r=>TB.checks.set(r.teacher_key+'|'+r.level_key+'|'+r.book_name, {delivered:true, received:r.received, mismatch:r.mismatch}));
  const { error } = await sb.from('tb_checks').upsert(rows, {onConflict:'branch_id,semester_id,teacher_key,level_key,book_name'});
  if(error){ console.error(error); olds.forEach(([k,v])=>TB.checks.set(k,v)); toast('저장하지 못했습니다. 다시 눌러 주세요','err'); }
  else toast(t.name+' 선생님 교재 '+rows.length+'권을 배부 처리했어요 — 이제 실라버스가 열립니다','ok');
  tbPaint();
}

/* ── 화면 ──────────────────────────────────────────────────────── */
/* ── 교재 PDF (학생용) ────────────────────────────────────────────────────────
   PDF 는 레포(공개)가 아니라 Supabase Storage 의 비공개 폴더 'textbook-pdf' 에 둔다(sql/textbook_pdf.sql).
   공개 레포에 넣으면 로그인 없이 누구나 내려받을 수 있어서다. 버튼을 누르면 1분짜리 임시 주소를 만들어 연다.
   · 교재명과 파일이름은 '글자·숫자만 남기고' 비교한다(tbPdfKey) — 대괄호·빗금·괄호·공백이 달라도 같은 교재로 본다.
     (Storage 파일이름에는 [ ] / 같은 글자를 못 쓰는 경우가 있어서, 이름을 정확히 맞추라고 하면 거의 못 맞춘다.)
   · 폴더가 아직 없거나 읽을 수 없으면 버튼만 안 뜨고 나머지 화면은 그대로다(본사 계정에는 안내가 뜬다). */
const TB_PDF = { bucket:'textbook-pdf', files:new Map(), slides:new Map(), loadedAt:0, err:'' };
/* 교재명의 '&' 는 Storage 파일이름에 못 써서 분원이 'and' 로 바꿔 올린다(Health and Hobbies) — 비교할 때 낱말 'and' 는 없는 걸로 본다. 예전엔 'and' 가 글자로 남아 같은 교재가 안 이어졌다(2026-12-02).
   파일이름 끝의 .pdf 는 몇 번 붙어 있어도 뗀다 — 올릴 때 이름에 .pdf 를 직접 쓰면 '….pdf.pdf' 가 돼서 연결이 안 됐다(2026-12-01 Art & Architecture) */
function tbPdfKey(n){ return String(n||'').normalize('NFC').replace(/(\.pdf)+$/i,'').toLowerCase().replace(/\band\b/g,' ').replace(/[^0-9a-z\u3131-\u318e\uac00-\ud7a3\u3400-\u9fff]/g,''); }
async function tbPdfLoad(force){
  if(!force && TB_PDF.loadedAt && Date.now()-TB_PDF.loadedAt < 5*60*1000) return;     // 5분 안에는 다시 안 물어본다
  try{
    const m=new Map(), sm=new Map(); let off=0;
    for(;;){
      const { data, error } = await sb.storage.from(TB_PDF.bucket).list('', { limit:1000, offset:off, sortBy:{column:'name',order:'asc'} });
      if(error) throw error;
      (data||[]).forEach(f=>{ if(f && /\.pdf$/i.test(f.name)) m.set(tbPdfKey(f.name), f.name); else if(f && /\.slides$/i.test(f.name)) sm.set(tbPdfKey(f.name.replace(/\.slides$/i,'')), f.name); });
      if(!data || data.length<1000) break; off+=1000;
    }
    TB_PDF.files=m; TB_PDF.slides=sm; TB_PDF.err='';
  }catch(e){ console.warn('교재 PDF 폴더를 읽지 못함', e); TB_PDF.files=new Map(); TB_PDF.slides=new Map(); TB_PDF.err=String((e&&e.message)||e||'오류'); }
  TB_PDF.loadedAt=Date.now();
}
/* 한글이 든 교재명의 PDF — Supabase Storage 는 파일이름의 한글을 받지 않는다('File name is invalid', 2026-12-02).
   그래서 파일은 영문 이름으로 올리고, 아래 순서로 같은 교재를 찾는다.
   ① TB_PDF_ALIAS(textbook-data.js)에 적어 둔 영문 별칭 — 한글만으로 된 이름(몰입교재 한끝영…)용
   ② 한글을 뺀 영문·숫자만으로 비교. 예) 'GRAMMAR MAP Basic A-2 Workbook 기본편' ↔ 파일 'GRAMMAR MAP Basic A-2 Workbook.pdf'.
      단 영문 부분이 5글자 이상이고 **다른 교재와 겹치지 않을 때만** 쓴다(겹치면 엉뚱한 교재에 붙는다 — 예: '절대 秀능맵 독해 유형 1' 과 '듣기 유형 1' 은 둘 다 '1'). */
const TB_HAN=/[\u3131-\u318e\uac00-\ud7a3\u3400-\u9fff]/;
function tbPdfAscii(n){ return String(n||'').normalize('NFC').replace(/(\.pdf)+$/i,'').toLowerCase().replace(/[^0-9a-z]/g,''); }
let _tbAsciiCount=null;
function tbPdfAsciiCount(){
  if(_tbAsciiCount) return _tbAsciiCount;
  const m=new Map(); tbAllBaseNames().forEach(n=>{ const k=tbPdfAscii(n); m.set(k,(m.get(k)||0)+1); });
  return (_tbAsciiCount=m);
}
/* 기본편·심화편은 같은 영문 이름에 둘 다 있을 수 있어서(운영자 지적 — 같은 레벨 워크북이 기본편/심화편 두 가지), 영문으로 바꿔 구분한다:
   기본편 → Gibon, 심화편 → Simhwa. 파일 이름에 이 말을 넣으면 한글 없이도 둘이 따로 연결된다. */
const TB_PDF_HAN={'기본편':' Gibon ','심화편':' Simhwa '};
function tbPdfRoman(n){ let t=String(n||''); Object.keys(TB_PDF_HAN).forEach(k=>{ t=t.split(k).join(TB_PDF_HAN[k]); }); return tbPdfAscii(t); }
function tbPdfFile(name){
  const al=(typeof TB_PDF_ALIAS!=='undefined' && TB_PDF_ALIAS[name]) ? TB_PDF.files.get(tbPdfKey(TB_PDF_ALIAS[name])) : null;
  if(al) return al;
  const full=TB_PDF.files.get(tbPdfKey(name)); if(full) return full;
  if(TB_HAN.test(name||'')){
    const rm=TB_PDF.files.get(tbPdfRoman(name)); if(rm) return rm;      // …Workbook Gibon.pdf / …Workbook Simhwa.pdf
    const ak=tbPdfAscii(name);
    if(ak.length>=5 && tbPdfAsciiCount().get(ak)===1) return TB_PDF.files.get(ak)||null;
  }
  return null;
}
/* 'PDF 새로고침' 버튼 — 파일을 올린 직후 5분을 기다리지 않고 바로 다시 읽는다(운영자: 올릴 때마다 Ctrl+Shift+R 은 너무 번거롭다) */
async function tbPdfRefresh(btn){
  if(btn){ btn.disabled=true; btn.textContent='읽는 중…'; }
  await tbPdfLoad(true);
  if(TB_PDF.err) toast('PDF 폴더를 읽지 못했어요','err');
  else toast('PDF '+TB_PDF.files.size+'개 확인 — 버튼을 새로 맞췄어요','ok');
  if(typeof tbPaint==='function' && TB.model) tbPaint();
  if(btn){ btn.disabled=false; btn.textContent='PDF 새로고침'; }
}
function tbPdfHas(name){ return !!tbPdfFile(name); }
/* 슬라이드쇼(.slides) — PDF 와 같은 폴더·같은 이름 규칙. 교재 PDF 와 이름이 같으면 PDF 버튼 옆에 [슬라이드] 가 같이 뜬다(slideshow.js). */
function tbSlideFile(name){
  const al=(typeof TB_PDF_ALIAS!=='undefined' && TB_PDF_ALIAS[name]) ? TB_PDF.slides.get(tbPdfKey(TB_PDF_ALIAS[name])) : null;
  if(al) return al;
  return TB_PDF.slides.get(tbPdfKey(name)) || null;
}
function tbSlideOpen(li,bi){
  const t=tbCur(); if(!t) return; const it=t.levels[li].items[bi]; const f=tbSlideFile(it.n);
  if(!f){ toast('이 교재의 슬라이드가 아직 없어요','err'); return; }
  if(typeof slideOpen!=='function'){ toast('슬라이드 화면을 못 불러왔어요 — 새로고침(Ctrl+Shift+R) 해 보세요','err'); return; }
  slideOpen(f,it.n);
}
async function tbPdfOpen(li,bi){
  const t=tbCur(); if(!t) return; const it=t.levels[li].items[bi]; const real=tbPdfFile(it.n);
  if(!real){ toast('이 교재의 PDF 가 아직 없어요','err'); return; }
  const w=window.open('', '_blank');     // 팝업 차단을 피하려고 클릭하는 순간 먼저 창을 연다
  try{
    const { data, error } = await sb.storage.from(TB_PDF.bucket).createSignedUrl(real, 60);
    if(error||!data||!data.signedUrl) throw (error||new Error('주소를 못 만들었어요'));
    if(w) w.location.href=data.signedUrl; else window.location.href=data.signedUrl;
  }catch(e){ if(w) w.close(); console.error('교재 PDF 열기 실패', e); toast('PDF 를 열지 못했어요 — 잠시 뒤 다시 눌러 주세요','err'); }
}
function tbCss(){
  if(document.getElementById('tbCss')) return;
  const s=document.createElement('style'); s.id='tbCss';
  s.textContent=`
  .tb-wrap{display:flex;gap:28px;align-items:flex-start}
  .tb-side{width:210px;flex:none;position:sticky;top:12px}
  .tb-side .lab{font-size:11.5px;color:var(--ink-3);margin:0 0 6px 2px}
  .tb-t{display:flex;justify-content:space-between;align-items:center;padding:9px 12px;border-radius:10px;cursor:pointer;color:var(--ink-2);font-size:13.5px}
  .tb-t:hover{background:var(--line-2)}
  .tb-t.on{background:var(--brand-soft);color:var(--brand);font-weight:800}
  .tb-t i{font-style:normal;font-size:11.5px;color:var(--ink-3)}
  .tb-t.on i{color:var(--brand)}
  .tb-main{flex:1;min-width:0;background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:22px 26px}
  .tb-hd{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;flex-wrap:wrap}
  .tb-hd b{font-size:18px;font-weight:800}
  .tb-bar{height:5px;background:var(--line-2);border-radius:3px;width:210px;margin-top:6px;margin-left:auto}
  .tb-bar div{height:5px;background:var(--brand);border-radius:3px}
  .tb-lv{margin-top:26px;display:flex;justify-content:space-between;align-items:baseline;border-bottom:2px solid #cebef4;padding-bottom:6px;gap:10px;flex-wrap:wrap}
  .tb-lv b{font-size:14.5px;color:var(--brand);font-weight:800}
  .tb-lv small{color:var(--ink-3);margin-left:8px;font-size:12px}
  .tb-seg{display:inline-flex;margin-left:10px;background:#f5f2fb;border-radius:9px;padding:2px;vertical-align:middle}
  .tb-seg span{font-size:12px;font-weight:700;color:#8a82a0;padding:3px 11px;border-radius:7px;cursor:pointer;user-select:none}
  .tb-seg.ro span{cursor:default}
  /* 지금 저장돼 있는 안은 연보라 면 + 진한 보라 글씨로 확실히 보이게(운영자 요청). 직접 수정 상태는 분홍빛으로 구분 */
  .tb-seg span.on{background:#e4daf8;color:#5b3fc4;box-shadow:inset 0 0 0 1.5px #b9a4ee}
  .tb-seg span.on.cu{background:#fdecf1;color:#c2476b;box-shadow:inset 0 0 0 1.5px #f3bfcf;cursor:default}
  .tb-lv .tb-mini{font-size:12px;color:var(--brand);background:var(--brand-soft);border:1px solid #cebef4;border-radius:7px;padding:3px 10px;cursor:pointer;margin-left:6px}
  .tb-tbl{width:100%;border-collapse:collapse;font-size:13.5px}
  .tb-tbl th{font-size:11.5px;font-weight:600;color:var(--ink-3);text-align:left;padding:7px 4px;border-bottom:1px solid var(--line-2)}
  .tb-tbl td{padding:9px 4px;border-bottom:1px solid var(--line-2)}
  .tb-tbl .s{width:90px;text-align:center}
  .tb-tbl .a{width:110px;color:var(--ink-3);font-size:12.5px}
  .tb-ck{display:inline-block;width:20px;height:20px;border:1.5px solid #d9d2ee;border-radius:6px;vertical-align:middle;cursor:pointer;position:relative;background:#fff}
  .tb-ck.y{background:var(--brand);border-color:var(--brand)}
  .tb-ck.y:after{content:'';position:absolute;left:5.5px;top:1.5px;width:5px;height:10px;border:solid #fff;border-width:0 2px 2px 0;transform:rotate(45deg)}
  .tb-ck.ro{cursor:default}
  .tb-ck.off{opacity:.35;cursor:not-allowed}
  .tb-pdf{display:inline-block;font-size:11px;font-weight:800;color:var(--brand);background:var(--brand-soft);border-radius:6px;padding:1px 8px;margin-left:8px;cursor:pointer;user-select:none}
  .tb-pdf:hover{background:#e4daf8}
  .tb-ext{font-size:11px;background:var(--warn-soft);color:#c9761f;border-radius:5px;padding:1px 6px;margin-left:6px}
  .tb-chg{font-size:11px;background:var(--brand-soft);color:var(--brand);border-radius:5px;padding:1px 6px;margin-left:6px}
  .tb-neg{font-size:12px;color:var(--neg);cursor:pointer}
  .tb-warn{background:var(--warn-soft);border:1px solid #f6d9b4;border-radius:10px;padding:10px 14px;margin:0 0 14px;color:#9a5a12;font-size:12.5px;line-height:1.6}
  .tb-bad{background:var(--neg-soft);border:1px solid #f6c4d1;color:#b8325a}
  .tb-sel{border:1px solid #cebef4;border-radius:7px;padding:3px 6px;background:#fff;font-size:13px;max-width:420px}
  .tb-in{border:1px solid var(--line);border-radius:8px;padding:7px 10px;font-size:13px;width:100%;box-sizing:border-box}
  @media(max-width:820px){.tb-wrap{flex-direction:column}.tb-side{width:100%;position:static;display:flex;flex-wrap:wrap;gap:6px}.tb-side .lab{width:100%}}
  `;
  document.head.appendChild(s);
}
/* 화면을 그리다 어디서 막히면 '불러오는 중'에 영원히 멈춰 있지 말고 이유를 화면에 보여준다
   (예전 textbook-data.js 가 브라우저에 남아 새 코드와 안 맞았을 때 이렇게 멈춘 적이 있다). */
async function renderTextbook(){
  try{ await renderTextbookInner(); }
  catch(e){
    console.error('교재리스트 화면 오류', e);
    el('content').innerHTML='<div class="page-head"><h2>교재리스트</h2></div><div class="tb-warn tb-bad" style="margin-top:14px"><b>화면을 불러오지 못했습니다.</b> Ctrl+Shift+R 로 새로고침해 보고, 그래도 안 되면 아래 내용을 알려 주세요.<br><code style="font-size:12px">'+esc(String(e&&e.message||e))+'</code></div>';
  }
}
async function renderTextbookInner(){
  tbCss();
  const brId=tbBranchId(), semId=state.semId;
  const b=getBranch(brId)||{}, sem=(db.semesters.find(s=>s.id===semId)||{}).name||'';
  crumbs([{label:'교재리스트'}]);
  el('content').innerHTML='<div style="padding:40px;color:var(--ink-3)">불러오는 중…</div>';
  await tbLoad(brId, semId);
  await tbPdfLoad();
  TB.model = tbBuild(brId, semId);
  const M=TB.model;
  const isT = session.role==='teacher';
  if(isT){ const mk=teacherKey(session.teacherName||''); TB.sel = mk; }
  else if(!TB.sel || !M.teachers.some(t=>t.key===TB.sel)) TB.sel = M.teachers[0] ? M.teachers[0].key : null;

  const brSel = session.role==='admin'
    ? `<select class="tb-sel" onchange="state.tbBranch=this.value;TB.loadedFor='';TB.sel=null;renderTextbook()">${db.branches.map(x=>`<option value="${esc(x.id)}"${x.id===brId?' selected':''}>${esc(x.name)}</option>`).join('')}</select>` : '';
  const termSel = tbIsMgr()
    ? `<span style="font-size:12px;color:var(--ink-3)">에이스 반이름에 괄호가 없으면</span> <select class="tb-sel" onchange="TB.term=this.value;renderTextbook()"><option value="3"${TB.term==='3'?' selected':''}>3번째 텀(1-3개월)</option><option value="4"${TB.term==='4'?' selected':''}>4번째 텀(4-6개월)</option></select> <span style="font-size:12px;color:var(--ink-3)">으로 봄</span>` : '';
  let html = `<div class="page-head" style="display:flex;align-items:flex-end;gap:14px;flex-wrap:wrap">
      <div><h2>${isT?'내 교재':'교재리스트'}</h2><div class="sub">${esc(b.name||'')} · ${esc(sem)} · 전체명단의 반 이름으로 자동 정리</div></div>
      <div style="margin-left:auto;display:flex;gap:8px;align-items:center;flex-wrap:wrap">${brSel}${termSel}
      ${tbIsMgr()?'<button class="btn sm" onclick="tbPdfRefresh(this)" title="방금 Storage에 올린 PDF를 바로 반영">PDF 새로고침</button>':''}
      ${tbIsMgr()?'<button class="btn sm" onclick="tbExport()">엑셀 내보내기</button>':''}
      ${isT?'<button class="btn sm" onclick="tbExport()">내 교재 엑셀</button>':''}</div></div>`;
  html += `<div style="background:var(--brand-soft);border:1.5px solid #cebef4;border-radius:12px;padding:14px 18px;margin:0 0 16px;color:var(--ink);font-size:14px;line-height:1.7;font-weight:700">
      <div style="color:var(--brand)">현재 교재리스트는 기본으로 세팅되어 있으니, 각 분원에 맞게 설정을 꼭 해야 합니다.</div>
      <div>선생님들은 본인 교재가 잘 맞게 들어왔으면 <span style="color:var(--brand)">받은 것으로 체크</span>해 주세요.</div></div>`;
  if(TB.missing) html += `<div class="tb-warn tb-bad"><b>교재리스트 표가 아직 만들어지지 않았습니다.</b> Supabase → SQL Editor 에서 <b>sql/textbook_list.sql</b> 을 한 번 실행한 뒤 새로고침해 주세요. (그 전에는 목록은 보이지만 체크·수정은 저장되지 않습니다)</div>`;
  if(session.role==='admin' && TB_PDF.err) html += `<div class="tb-warn">교재 PDF 폴더를 읽지 못했습니다(PDF 버튼이 안 뜹니다). Supabase → SQL Editor 에서 <b>sql/textbook_pdf.sql</b> 을 한 번 실행했는지 확인해 주세요. <span style="color:var(--ink-3)">${esc(TB_PDF.err)}</span></div>`;
  if(tbIsMgr() && M.unreadable.length){
    const u=M.unreadable.slice(0,4).map(x=>`${esc(x.teacher)} · ${esc(x.cn)}`).join(' / ');
    html += `<div class="tb-warn">레벨을 못 읽은 반 ${M.unreadable.length}개 — 교재리스트에서 빠져 있습니다. 예: ${u}${M.unreadable.length>4?' …':''}</div>`;
  }
  if(tbIsMgr()){
    const noList=[]; M.teachers.forEach(t=>t.levels.forEach(L=>{ if(!L.items.length && noList.indexOf(L.label)<0) noList.push(L.label); }));
    if(noList.length) html += `<div class="tb-warn">기본 교재 목록이 없는 레벨: <b>${esc(noList.join(', '))}</b> — 해당 레벨의 [교재 목록 수정]에서 직접 넣어 주세요.</div>`;
  }
  if(!M.teachers.length){
    html += emptyState('이번 학기 전체명단이 없습니다','전체명단이 올라오면 반 이름에서 선생님별 교재가 자동으로 나옵니다.');
    el('content').innerHTML=html; return;
  }
  if(isT){
    html += '<div id="tbBody"></div>';
  } else {
    html += `<div class="tb-wrap"><div class="tb-side"><div class="lab">선생님</div><div id="tbSide"></div></div><div class="tb-main" id="tbBody" style="flex:1"></div></div>`;
  }
  el('content').innerHTML=html;
  tbPaint();
}
function tbPaint(){
  const M=TB.model; if(!M) return;
  const brId=tbBranchId(), isT=session.role==='teacher';
  const side=document.getElementById('tbSide');
  if(side) side.innerHTML = M.teachers.map((t,i)=>{
    const c=tbCount(t);
    return `<div class="tb-t${t.key===TB.sel?' on':''}" onclick="TB.sel='${esc(t.key).replace(/'/g,'')}';tbPaint()"><span>${esc(t.name)}${tbIsMgr()&&tbDeliverState(t).all&&tbDeliverState(t).del>=tbDeliverState(t).all?' <small style="color:#1f7a53" title="교재 배부 완료">✓</small>':''}</span><i>${c.got}/${c.all}</i></div>`;
  }).join('');
  const t=M.teachers.find(x=>x.key===TB.sel);
  const body=document.getElementById('tbBody'); if(!body) return;
  if(!t){
    body.innerHTML = isT ? emptyState('이번 학기 담당 반이 없습니다','전체명단이 올라오면 내 교재가 자동으로 나옵니다.') : '';
    return;
  }
  const mgr=tbIsMgr(), c=tbCount(t), pct=c.all?Math.round(c.got/c.all*100):0;
  const wrapStart = isT ? '<div class="tb-main">' : '', wrapEnd = isT ? '</div>' : '';
  let h = wrapStart + `<div class="tb-hd"><div><b>${esc(t.name)}</b> <span style="color:var(--ink-3);font-size:12.5px">${isT?'':'선생님 · '}반 ${t.levels.reduce((s,L)=>s+L.classes.length,0)}개 · 교재 ${c.all}권</span>
      ${isT?'<div style="font-size:12.5px;color:var(--ink-3);margin-top:4px">학원에서 준 교재가 실제로 받은 것과 맞으면 체크해 주세요.</div>':''}</div>
      <div style="text-align:right"><span style="font-size:12.5px;color:var(--ink-3)">수령 확인 ${c.got} / ${c.all}</span><div class="tb-bar"><div style="width:${pct}%"></div></div>
      ${mgr?`<div style="margin-top:10px">${(()=>{ const ds=tbDeliverState(t); return ds.all && ds.del>=ds.all ? '<span class="tb-chg" style="font-size:12px;padding:3px 10px">교재 배부 완료 · 실라버스 열림</span>' : `<button class="btn primary sm" onclick="tbDeliverAll()" title="이 담임의 교재 전부를 배부 처리하고, 실라버스를 엽니다">교재 배부 (${ds.del}/${ds.all})</button>`; })()}</div>`:''}</div></div>`;
  t.levels.forEach((L,li)=>{
    h += `<div class="tb-lv"><div><b>${esc(L.label)}</b>${L.hasOpt?tbPlanSeg(L,li,mgr):''}<small>${L.grade?esc(L.grade)+' · ':''}반 ${L.classes.length}개 · 학생 ${L.students}명${L.changed?'<span class="tb-chg">분원 수정</span>':''}</small></div>
      <div>${mgr?`<span class="tb-mini" onclick="tbBulk(${li},'d')">전부 배부</span><span class="tb-mini" onclick="tbEdit(${li})">교재 목록 수정</span>`:`<span class="tb-mini" onclick="tbBulk(${li},'r')">이 레벨 전부 받았어요</span>`}</div></div>
      <div style="font-size:12px;color:var(--ink-3);margin:6px 0 2px">${L.classes.map(x=>esc(tbClassLine(x,brId))).join('  ·  ')}</div>`;
    if(!L.items.length){ h+=`<div style="padding:14px 4px;color:var(--ink-3);font-size:13px">이 레벨은 기본 교재 목록이 없습니다.${mgr?' [교재 목록 수정]에서 넣어 주세요.':' 분원 관리자에게 문의해 주세요.'}</div>`; return; }
    h += `<table class="tb-tbl"><tr><th>교재명</th><th class="a">영역</th><th class="s">학원 배부</th><th class="s">수령 확인</th><th style="width:120px"></th></tr>`;
    L.items.forEach((it,bi)=>{
      const k=tbChk(t.key,L.lk,it.n);
      let nameCell;
      const cho = tbChoices(L.lk, it.a);
      if(mgr && TB_PICK_AREAS.indexOf(it.a)>=0 && cho.length && !it.x){
        const opts=cho; if(opts.indexOf(it.n)<0) opts.unshift(it.n);
        nameCell=`<select class="tb-sel" onchange="tbPick(${li},${bi},this.value)">${opts.map(o=>`<option value="${esc(o)}"${o===it.n?' selected':''}>${esc(o)}</option>`).join('')}</select>`;
      } else nameCell=it.none ? '<span style="color:var(--ink-3)">활용교재 없음</span>' : esc(it.n);
      if(it.none){
        h += `<tr style="background:var(--surface-2)"><td>${nameCell}</td><td class="a">${esc(it.a)}</td><td class="s"></td><td class="s"></td><td></td></tr>`;
        return;
      }
      const dCk = mgr ? `<span class="tb-ck${k.delivered?' y':''}" onclick="tbToggle(${li},${bi},'d')"></span>`
                      : `<span class="tb-ck ro${k.delivered?' y':''}"></span>`;
      const rCk = mgr ? `<span class="tb-ck ro${k.received?' y':''}"></span>`
        : (k.delivered ? `<span class="tb-ck${k.received?' y':''}" onclick="tbToggle(${li},${bi},'r')"></span>` : `<span class="tb-ck off" title="아직 학원에서 배부 전입니다"></span>`);
      let ex='';
      if(k.mismatch) ex = isT ? `<span class="tb-neg" onclick="tbToggle(${li},${bi},'m')">받은 것과 달라요 ✕</span>` : '<span class="tb-neg">받은 것과 달라요</span>';
      else if(isT && k.delivered && !k.received) ex=`<span class="tb-neg" style="color:var(--ink-3)" onclick="tbToggle(${li},${bi},'m')">받은 것과 달라요</span>`;
      else if(isT && !k.delivered) ex='<span style="font-size:12px;color:var(--ink-3)">아직 배부 전</span>';
      h += `<tr><td>${nameCell}${it.x?'<span class="tb-ext">외부교재</span>':''}${tbPdfHas(it.n)?`<span class="tb-pdf" title="학생용 PDF 열기" onclick="tbPdfOpen(${li},${bi})">PDF</span>`:''}${tbSlideFile(it.n)?`<span class="tb-pdf tb-sl" title="수업용 슬라이드쇼 — 답은 키를 누르면 나옵니다" onclick="tbSlideOpen(${li},${bi})">슬라이드</span>`:''}</td><td class="a">${esc(it.a)}${tbGradeTag(L,li,bi,it,mgr)}</td><td class="s">${dCk}</td><td class="s">${rCk}</td><td>${ex}</td></tr>`;
    });
    h += '</table>';
  });
  if(isT) h += '<div style="margin-top:22px;font-size:12px;color:var(--ink-3)">교재 목록은 분원 관리자만 고칠 수 있어요. 목록이 다르면 [받은 것과 달라요]를 눌러 주세요.</div>';
  body.innerHTML = h + wrapEnd;
}
/* [기존안 | 옵션안] 버튼 — 분원·본사만 누를 수 있고, 담임은 지금 어느 안인지 보기만 한다 */
function tbPlanSeg(L, li, mgr){
  const b=(m,lab)=>`<span class="${L.mode===m?'on':''}"${mgr?` onclick="tbPlan(${li},'${m}')"`:''}>${lab}</span>`;
  return `<span class="tb-seg${mgr?'':' ro'}" title="${mgr?'교재 구성을 바로 바꿉니다':'학원에서 정한 교재 구성'}">${b('base','기존안')}${b('opt','옵션안')}${L.mode==='custom'?'<span class="on cu" title="분원에서 교재를 직접 고친 상태 — 기존안·옵션안 어느 쪽과도 다릅니다">직접 수정</span>':''}</span>`;
}
async function tbPlan(li, mode){
  if(!tbIsMgr()) return;
  const t=tbCur(); if(!t) return; const L=t.levels[li];
  if(L.mode===mode) return;
  if(L.mode==='custom' && !confirm('이 레벨은 분원에서 직접 고친 목록이 있습니다.\n'+(mode==='opt'?'옵션안':'기존안')+'으로 바꾸면 직접 고친 내용이 사라집니다. 바꿀까요?')) return;
  const items = mode==='opt' ? tbOption(L.lk) : tbBase(L.lk);
  const ok = await tbSaveLevel(tbBranchId(), state.semId, L.lk, items.map(i=>({n:i.n,a:i.a||'',g:i.g||''})));
  if(!ok) return;
  TB.model=tbBuild(tbBranchId(), state.semId); tbPaint();
  toast((mode==='opt'?'옵션안':'기존안')+'으로 바꿨습니다');
}
function tbCur(){ const t=TB.model.teachers.find(x=>x.key===TB.sel); return t; }
function tbToggle(li,bi,w){
  const t=tbCur(); if(!t) return; const L=t.levels[li], it=L.items[bi], k=tbChk(t.key,L.lk,it.n);
  if(it.none) return;
  if(w==='d' && tbIsMgr()) tbSetCheck(t.key,L.lk,it.n,{delivered:!k.delivered});
  else if(w==='r' && session.role==='teacher'){ if(k.delivered) tbSetCheck(t.key,L.lk,it.n,{received:!k.received}); }
  else if(w==='m' && session.role==='teacher'){ if(k.delivered||k.mismatch) tbSetCheck(t.key,L.lk,it.n,{mismatch:!k.mismatch}); }
}
async function tbBulk(li, w){
  const t=tbCur(); if(!t) return; const L=t.levels[li];
  for(const it of L.items){
    if(it.none) continue;
    const k=tbChk(t.key,L.lk,it.n);
    if(w==='d' && !k.delivered) await tbSetCheck(t.key,L.lk,it.n,{delivered:true});
    if(w==='r' && k.delivered && !k.received) await tbSetCheck(t.key,L.lk,it.n,{received:true});
  }
}
/* 활용·문법·몰입교재를 드롭다운으로 바꾼다 — 그 레벨의 바뀐 목록으로 저장 */
/* 학년이 둘 이상인 레벨에서 문법책이 반마다 다를 때 '초6용/중1용' 딱지 — 분원·본사가 고르고 담임은 보기만.
   같은 책의 워크북(이름에서 Workbook·기본편을 뗀 시리즈가 같은 줄)은 같이 바뀐다. 실라버스 양식·화면이 이 딱지로 그 반의 문법책을 가린다(syllabus.js sylBooksFor). */
function tbGradeTag(L,li,bi,it,mgr){
  if(it.a!=='문법' || !L.gcodes || L.gcodes.length<2) return '';
  if(!mgr) return it.g?`<div><span class="tb-ext" style="margin:0">${TB_GKO[it.g]||esc(it.g)}용</span></div>`:'';
  return `<div><select class="tb-sel" style="width:auto;min-width:0;font-size:12px;padding:2px 6px" onchange="tbSetGrade(${li},${bi},this.value)"><option value="">학년 공통</option>${L.gcodes.map(g=>`<option value="${g}"${it.g===g?' selected':''}>${TB_GKO[g]}용</option>`).join('')}</select></div>`;
}
async function tbSetGrade(li,bi,val){
  const t=tbCur(); if(!t) return; const L=t.levels[li], key=(typeof sylGrammarSeries==='function')?sylGrammarSeries(L.items[bi].n):L.items[bi].n;
  const items=L.items.map((x,i)=>({n:x.n, a:x.a, g:(x.a==='문법' && (i===bi || ((typeof sylGrammarSeries==='function')?sylGrammarSeries(x.n):x.n)===key))?val:(x.g||'')}));
  if(await tbSaveLevel(tbBranchId(), state.semId, L.lk, items)){ TB.model=tbBuild(tbBranchId(), state.semId); tbPaint(); toast('저장했습니다'); }
  else tbPaint();
}
async function tbPick(li,bi,val){
  const t=tbCur(); if(!t) return; const L=t.levels[li];
  const items=L.items.map((x,i)=>({n:i===bi?val:x.n, a:x.a, g:x.g||''}));
  if(await tbSaveLevel(tbBranchId(), state.semId, L.lk, items)){ TB.model=tbBuild(tbBranchId(), state.semId); tbPaint(); }
  else tbPaint();
}

/* 교재 목록 수정 창 — 분원 관리자(본사 포함) */
let _tbEdit=null;
function tbEdit(li){
  const t=tbCur(); if(!t) return; const L=t.levels[li];
  _tbEdit={lk:L.lk, label:L.label, items:L.items.map(x=>({n:x.n,a:x.a,g:x.g||''}))};
  tbEditPaint();
}
function tbEditPaint(){
  const E=_tbEdit;
  const areas=TB_AREAS.filter(a=> a!=='몰입' || tbHasImmersion(state.semId));
  const aopt=a=>areas.map(x=>`<option value="${x}"${x===a?' selected':''}>${x}</option>`).join('')+(areas.indexOf(a)<0&&a?`<option selected>${esc(a)}</option>`:'');
  const rows=E.items.map((it,i)=>{
    const cho=tbChoices(E.lk, it.a);
    const nameEl = (TB_PICK_AREAS.indexOf(it.a)>=0 && cho.length)
      ? `<select class="tb-sel" style="flex:1;min-width:0;max-width:none" onchange="_tbEdit.items[${i}].n=this.value">${(cho.indexOf(it.n)<0?[it.n].concat(cho):cho).filter(Boolean).map(o=>`<option value="${esc(o)}"${o===it.n?' selected':''}>${esc(o)}</option>`).join('')}${it.n?'':'<option value="" selected>— 선택 —</option>'}</select>`
      : `<input class="tb-in" style="flex:1;min-width:0" value="${esc(it.n)}" onchange="_tbEdit.items[${i}].n=this.value.trim()" placeholder="교재명 직접 입력">`;
    return `<div style="display:flex;gap:8px;margin-bottom:8px;align-items:center">
      <select class="tb-sel" style="width:104px;flex:none" onchange="tbEditArea(${i},this.value)">${aopt(it.a)}</select>${nameEl}
      <span style="color:var(--ink-3);cursor:pointer;padding:6px 4px;white-space:nowrap;flex:none" onclick="tbEditDel(${i})">삭제</span></div>`;
  }).join('');
  openModal(`<div class="modal-head"><div><h3>${esc(E.label)} 교재 목록</h3>
      <div class="mh-sub">이 분원의 이 레벨만 바뀌고 기본 목록은 그대로예요. 활용·문법·몰입교재는 목록에서 고르고, 그 밖의 교재는 직접 입력해요.</div></div>
      <button class="modal-x" onclick="closeModal()">×</button></div>
    <div class="modal-body">${rows||'<div style="color:var(--ink-3);font-size:13px;padding:6px 0">교재가 없습니다. 아래에서 추가해 주세요.</div>'}
      <div style="margin:10px 0 4px"><span class="btn sm" onclick="tbEditAdd()">+ 교재 추가</span></div></div>
    <div style="display:flex;justify-content:space-between;gap:8px;padding:12px 22px 18px;border-top:1px solid var(--line-2)">
      <span class="btn sm" onclick="tbEditReset()">기본 목록으로 되돌리기</span>
      <span style="display:flex;gap:8px"><span class="btn sm" onclick="closeModal()">취소</span><span class="btn sm primary" onclick="tbEditSave()">저장</span></span></div>`);
  el('modalBox').style.width='min(760px,96vw)';
}
function tbEditArea(i,a){ const it=_tbEdit.items[i]; it.a=a; const cho=tbChoices(_tbEdit.lk,a); if(TB_PICK_AREAS.indexOf(a)>=0 && cho.length && cho.indexOf(it.n)<0) it.n=cho[0]; tbEditPaint(); }
function tbEditDel(i){ _tbEdit.items.splice(i,1); tbEditPaint(); }
function tbEditAdd(){ _tbEdit.items.push({n:'',a:'외부'}); tbEditPaint(); }
async function tbEditSave(){
  const E=_tbEdit;
  const items=E.items.map(x=>({n:String(x.n||'').trim(), a:x.a||'', g:x.g||''})).filter(x=>x.n);
  if(!items.length && !confirm('교재를 모두 지웠습니다. 이 레벨에는 교재가 없는 것으로 저장할까요?')) return;
  if(await tbSaveLevel(tbBranchId(), state.semId, E.lk, items)){ closeModal(); TB.model=tbBuild(tbBranchId(), state.semId); tbPaint(); toast('저장했습니다'); }
}
async function tbEditReset(){
  if(!confirm('이 레벨을 기본 목록으로 되돌릴까요? 분원이 고친 내용이 사라집니다.')) return;
  const E=_tbEdit; const k=tbBranchId()+'|'+state.semId+'|'+E.lk;
  const { error } = await sb.from('tb_levels').delete().eq('branch_id',tbBranchId()).eq('semester_id',state.semId).eq('level_key',E.lk);
  if(error){ toast('되돌리지 못했습니다','err'); return; }
  TB.levels.delete(k); closeModal(); TB.model=tbBuild(tbBranchId(), state.semId); tbPaint();
}

/* ── 엑셀 ──────────────────────────────────────────────────────── */
/* 선생님마다 시트 한 장 + 맨 앞 전체 요약. 모양은 textbook-xlsx.js 가 만든다. */
function tbExportData(){
  const M=TB.model; if(!M) return null;
  const brId=tbBranchId(), semId=state.semId;
  const ts = session.role==='teacher' ? M.teachers.filter(t=>t.key===TB.sel) : M.teachers;
  const d=new Date(), p=n=>String(n).padStart(2,'0');
  return {
    branch:(getBranch(brId)||{}).name||'분원',
    semester:(db.semesters.find(s=>s.id===semId)||{}).name||'',
    date:d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate()),
    teachers: ts.map(t=>({ name:t.name, levels:t.levels.map(L=>({
      lk:L.lk, label:L.label, grade:L.grade, students:L.students,
      classes:L.classes.map(c=>tbClassLine(c,brId)),
      items:L.items.filter(it=>!it.none).map(it=>{ const k=tbChk(t.key,L.lk,it.n); return {n:it.n,a:it.a,x:it.x,d:k.delivered,r:k.received,m:k.mismatch}; })
    })) }))
  };
}
async function tbExport(){
  const data=tbExportData(); if(!data) return;
  if(typeof ExcelJS==='undefined' || typeof tbBuildWorkbook!=='function'){ toast('엑셀 도구를 불러오지 못했습니다. 새로고침(Ctrl+Shift+R) 후 다시 눌러 주세요','err'); return; }
  try{
    const wb=tbBuildWorkbook(ExcelJS, data);
    const buf=await wb.xlsx.writeBuffer();
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
    a.download=data.branch+'_교재리스트_'+data.semester+'.xlsx';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  }catch(e){ console.error(e); toast('엑셀을 만들지 못했습니다','err'); }
}
