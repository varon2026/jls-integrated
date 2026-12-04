/* ============================================================================
   실라버스 (학사관리 › 실라버스)

   1단계(지금): 버튼 · 안내 팝업 · '교재 배부가 끝나야 열린다'는 잠금.
   2단계(아직 안 만듦): 담임별 실라버스 캘린더 화면 · 양식 엑셀 만들기 · 업로드.

   왜 교재 배부를 먼저 묻나
     실라버스 양식의 열 이름(독해·듣기·문법…)과 교재명은 교재리스트에서 가져온다.
     분원이 교재리스트를 안 맞춰 놓은 채 담임이 양식을 받으면 틀린 교재명이 찍힌다.
     그래서 분원 관리자가 ① 교재리스트에서 담임별 교재를 맞추고 ② '교재 배부'를 눌러야
     그 담임에게 실라버스 화면과 업로드가 열린다. (운영자 요청 2026-12-04)

   '배부 완료'의 기준
     그 담임이 받을 교재(활용없음 제외) 전부가 tb_checks.delivered=true.
     따로 표를 만들지 않는다 — 교재리스트의 '학원 배부' 체크를 그대로 읽는다.
     담임별로 따로 판정한다(한 담임이 배부 끝났다고 다른 담임까지 열리지 않음).

   ⚠️ 2단계가 끝나기 전에는 메뉴를 엄윤경 계정에만 보여준다(SYL_PUBLIC=false).
      전 계정에 열 때는 SYL_PUBLIC 만 true 로 바꾼다.
   ============================================================================ */
const SYL_PUBLIC = false;
function sylVisible(){
  if(!session) return false;
  if(!SYL_PUBLIC) return session.username==='엄윤경';
  return session.role==='admin' || session.role==='branch' || session.role==='teacher';
}
function sylIsMgr(){ return !!session && (session.role==='admin' || session.role==='branch'); }

/* 담임 한 명의 교재 배부 상태 — 교재리스트(textbook.js)와 같은 계산이라 숫자가 어긋나지 않는다 */
function sylTeacherState(t){
  const s=tbDeliverState(t);
  return {all:s.all, del:s.del, done: s.all>0 && s.del>=s.all};
}

function sylCss(){
  if(document.getElementById('sylCss')) return;
  const s=document.createElement('style'); s.id='sylCss';
  s.textContent=`
  .sy-note{background:var(--brand-soft);border:1.5px solid #cebef4;border-radius:12px;padding:14px 18px;margin:0 0 16px;font-size:14px;line-height:1.75;color:var(--ink)}
  .sy-note b{color:var(--brand)}
  .sy-tbl{width:100%;border-collapse:collapse;font-size:13.5px;background:var(--surface);border:1px solid var(--line);border-radius:12px;overflow:hidden}
  .sy-tbl th{font-size:11.5px;font-weight:600;color:var(--ink-3);text-align:left;padding:9px 12px;background:#faf9fd;border-bottom:1px solid var(--line-2)}
  .sy-tbl td{padding:11px 12px;border-bottom:1px solid var(--line-2)}
  .sy-pill{display:inline-block;border-radius:999px;padding:2px 11px;font-size:12px;font-weight:700}
  .sy-pill.ok{background:#e3f5ec;color:#1f7a53}.sy-pill.no{background:var(--warn-soft);color:#c9761f}
  .sy-lock{background:var(--surface);border:1px solid var(--line);border-radius:16px;padding:34px 30px;text-align:center;max-width:560px;margin:30px auto}
  .sy-lock b{font-size:17px}.sy-lock p{color:var(--ink-3);font-size:13.5px;line-height:1.7;margin:10px 0 0}
  .sy-soon{background:var(--surface);border:1px dashed #cebef4;border-radius:14px;padding:22px;margin-top:18px;color:var(--ink-3);font-size:13.5px;line-height:1.7}
  .sy-pop li{margin:6px 0}`;
  document.head.appendChild(s);
}

/* 관리자가 실라버스 버튼을 누르자마자 뜨는 안내 — 누를 때마다 뜬다(운영자 요청: '그만 보기'는 두지 않음) */
function sylIntroPopup(go){
  openModal(`
    <div class="modal-head"><div><h3>실라버스를 쓰기 전에 확인해 주세요</h3></div><button class="modal-x" onclick="closeModal()">×</button></div>
    <div class="modal-body sy-pop" style="font-size:14px;line-height:1.7">
      <p style="margin:0 0 8px">실라버스 양식의 <b>교재명</b>은 <b>교재리스트</b>에서 가져옵니다. 아래 순서로 먼저 끝내 주세요.</p>
      <ol style="padding-left:20px;margin:0">
        <li><b>교재리스트</b>에서 담임별 교재 설정을 끝냅니다. (분원에 맞게 활용·문법·몰입교재 선택)</li>
        <li>담임별로 <b>교재 배부</b> 버튼을 누릅니다.</li>
        <li>그러면 그 담임에게 <b>실라버스 화면</b>이 열리고, <b>엑셀 양식 다운로드 → 작성 → 업로드</b>를 할 수 있습니다.</li>
      </ol>
      <p style="margin:12px 0 0;color:var(--ink-3);font-size:12.5px">교재 배부가 안 끝난 담임에게는 실라버스 화면과 업로드가 열리지 않습니다.</p>
    </div>
    <div class="modal-foot"><button class="btn" onclick="closeModal()">나중에</button><button class="btn primary" onclick="closeModal();${go}">교재리스트로 가기</button></div>`);
}

async function renderSyllabus(){
  try{ await renderSyllabusInner(); }
  catch(e){
    console.error('실라버스 화면 오류', e);
    el('content').innerHTML='<div class="page-head"><h2>실라버스</h2></div><div class="tb-warn tb-bad" style="margin-top:14px"><b>화면을 불러오지 못했습니다.</b> Ctrl+Shift+R 로 새로고침해 보고, 그래도 안 되면 아래 내용을 알려 주세요.<br><code style="font-size:12px">'+esc(String(e&&e.message||e))+'</code></div>';
  }
}
async function renderSyllabusInner(){
  tbCss(); sylCss();
  const brId=tbBranchId(), semId=state.semId, mgr=sylIsMgr();
  const b=getBranch(brId)||{}, sem=(db.semesters.find(s=>s.id===semId)||{}).name||'';
  crumbs([{label:'실라버스'}]);
  el('content').innerHTML='<div style="padding:40px;color:var(--ink-3)">불러오는 중…</div>';
  /* 잠금 판정은 항상 서버의 최신 배부 상태로 — 관리자가 다른 컴퓨터에서 방금 배부했을 수 있다 */
  TB.loadedFor=null;
  await tbLoad(brId, semId);
  TB.model = tbBuild(brId, semId);
  const M=TB.model;
  const head=`<div class="page-head"><div><h2>실라버스</h2><div class="sub">${esc(b.name||'')} · ${esc(sem)}</div></div></div>`;
  const memo=`<div class="sy-note"><b>실라버스 양식을 다운받아 작성한 뒤 업로드</b>하면 됩니다.<br>양식의 반 시트와 교재명은 교재리스트에서 자동으로 채워집니다. 교재 배부가 끝난 담임부터 쓸 수 있습니다.</div>`;
  const missing = TB.missing ? `<div class="tb-warn tb-bad"><b>교재리스트 표가 아직 만들어지지 않았습니다.</b> Supabase → SQL Editor 에서 <b>sql/textbook_list.sql</b> 을 한 번 실행한 뒤 새로고침해 주세요.</div>` : '';

  if(mgr){
    const rows=M.teachers.map(t=>{
      const s=sylTeacherState(t), cls=t.levels.reduce((n,L)=>n+L.classes.length,0);
      return `<tr><td><b>${esc(t.name)}</b></td><td>${cls}개</td><td>${s.all}권</td><td>${s.del} / ${s.all}</td>
        <td>${s.done?'<span class="sy-pill ok">배부 완료 · 실라버스 열림</span>':'<span class="sy-pill no">배부 전 · 잠김</span>'}</td>
        <td><button class="btn sm" onclick="TB.sel='${esc(t.key).replace(/'/g,'')}';go('textbook')">교재리스트에서 설정</button></td></tr>`;
    }).join('');
    el('content').innerHTML = head + memo + missing +
      (M.teachers.length ? `<table class="sy-tbl"><tr><th>담임</th><th>반</th><th>교재</th><th>학원 배부</th><th>실라버스</th><th></th></tr>${rows}</table>`
        : emptyState('이번 학기 전체명단이 없습니다','전체명단이 올라오면 담임별로 나옵니다.')) +
      `<div class="sy-soon"><b>양식 다운로드 · 업로드 · 담임별 실라버스 캘린더</b>는 다음 단계에서 이 자리에 들어옵니다. (지금은 교재 배부 잠금까지만 동작합니다)</div>`;
    sylIntroPopup("go('textbook')");
    return;
  }

  /* 담임 */
  const mk=teacherKey(session.teacherName||'');
  const t=M.teachers.find(x=>x.key===mk);
  if(!t){
    el('content').innerHTML = head + memo + emptyState('이번 학기 담당 반이 없습니다','전체명단이 올라오면 내 실라버스가 열립니다.');
    return;
  }
  const s=sylTeacherState(t);
  if(!s.done){
    el('content').innerHTML = head + memo + missing + `<div class="sy-lock"><b>아직 열리지 않았어요</b>
      <p>분원 관리자가 <b>교재 배부</b>를 마치면 실라버스 화면이 열리고 양식 업로드도 할 수 있습니다.<br>
      (교재 ${s.del} / ${s.all}권 배부됨)</p></div>`;
    return;
  }
  el('content').innerHTML = head + memo + missing +
    `<div class="sy-soon"><b>교재 배부가 끝났습니다.</b><br>실라버스 양식 다운로드 · 업로드 · 캘린더 화면은 다음 단계에서 이 자리에 들어옵니다.</div>`;
}
