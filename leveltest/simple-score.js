/* ============================================================================
   점수 간이 입력 모드 — 남동탄분원 (2026-12-10 운영자 요청)

   남동탄은 성적표를 자기들이 만든 걸로 따로 쓰고, 통합관리에는 "점수와 레벨"만 남기기로 했다.
   시험지는 우리 새 시험지를 그대로 출력해서 쓰므로(NEW_TEST_BRANCH_IDS) 시험지 목록·PDF는 건드리지 않는다.
   바뀌는 것은 '다음' 버튼 뒤의 화면뿐이다.

   · 답안(문항별 정답) 입력 → 영역별 점수 입력으로 바뀐다. 총점은 합계로 자동 계산하고
     배정 레벨은 점수 기준으로 추천한 뒤 드롭다운으로 고른다.
   · CHESS 의 Speaking/Reading 평가·Writing 평가 칸은 원래 화면 그대로 쓴다(buildChessRubricInputs).
   · ACE(E6·M1·M2·M3)는 LC/RC 영역 점수. 초5·6·중1 은 보카 맞은 개수 + 해석 점수도 넣는다.
     'Voca & Translation' 시험지만 본 학생은 그 둘만 넣는다(합계 없음).
   · 저장은 기존 채점 결과와 같은 표(level_test_results)에 하되 result_json.simple=true 로 표시한다.
     통합관리 표의 '점수›' 를 누르면 성적표 대신 이 간단 결과 카드가 열린다(integration.js renderViewMode).
   · 다른 분원은 이 파일을 아예 안 탄다 — isSimpleScoreBranch() 가 거짓이면 원래 함수를 그대로 부른다.

   ⚠️ 영역 이름·만점은 chess.js getProfile() 의 test01Rows 와 같아야 한다(v2 = 새 시험지 기준).
      그쪽을 고치면 아래 SIMPLE_CHESS_AREAS 도 같이 고칠 것.
   ============================================================================ */
/* 2026-12-17 운영자: 전 분원 서수원과 같은 방식(답안 채점·정식 성적표)으로 통일 — 남동탄 간이 입력도 끔.
   이미 간이 입력으로 저장된 결과(result_json.simple)는 여전히 간단 카드로 보인다(integration.js). 다시 켜려면 분원 id 를 넣으면 된다. */
const SIMPLE_SCORE_BRANCH_IDS = [];
function isSimpleScoreBranch() {
  return !!(window.__LT_ENTRY && SIMPLE_SCORE_BRANCH_IDS.indexOf(window.__LT_ENTRY.branch) >= 0);
}

/* 새 시험지(v2) 영역별 만점 — 합이 모두 100 */
const SIMPLE_CHESS_AREAS = {
  I1: [["Phonics", 46], ["Vocabulary & Expression", 36], ["TPR", 18]],
  D1: [["Listening Comprehension", 49], ["Reading Comprehension", 51]],
  D2: [["Phonics", 15], ["Listening Comprehension", 30], ["Reading Comprehension", 30], ["Vocabulary in Context", 25]],
  D3: [["Listening Comprehension", 42], ["Reading Comprehension", 42], ["Vocabulary in Context", 16]],
  D4: [["Listening Comprehension", 42], ["Reading Comprehension", 42], ["Vocabulary in Context", 6], ["Grammar", 10]],
  L1: [["Listening Comprehension", 36], ["Reading Comprehension", 36], ["Vocabulary in Context", 15], ["Grammar", 13]],
  L2: [["Listening Comprehension", 36], ["Reading Comprehension", 36], ["Vocabulary in Context", 15], ["Grammar", 13]],
  L3: [["Listening Comprehension", 36], ["Reading Comprehension", 36], ["Vocabulary in Context", 15], ["Grammar", 13]],
  L4: [["Listening Comprehension", 36], ["Reading Comprehension", 36], ["Vocabulary in Context", 15], ["Grammar", 13]]
};
const SIMPLE_ACE_AREA_LABEL = { LC: "LC (듣기)", RC: "RC (독해)" };

function ssChessKey(examName) {
  return String(examName || "").toUpperCase().match(/[IDL][1-4]/)?.[0] || "";
}
function ssNum(id) {
  const el = document.getElementById(id);
  if (!el) return { ok: false, empty: true, n: NaN, el: null };
  const v = String(el.value).trim();
  if (v === "") return { ok: false, empty: true, n: NaN, el: el };
  const n = Number(v);
  return { ok: !isNaN(n), empty: false, n: n, el: el };
}
/* 폭을 860px 로 좁히면 'Speaking - Complexity 회화 문장 수준' 같은 긴 평가 이름이 칸을 밀어내 드롭다운이 잘렸다(운영자 지적) — 이름 칸이 줄어들고 줄바꿈되게 한다 */
const SS_CSS = `<style>.ss-wrap .answer-row{grid-template-columns:44px minmax(0,1fr) 86px !important}.ss-wrap .chess-section{margin-top:40px !important}.ss-wrap .chess-section h3{margin-bottom:10px}.ss-wrap .chess-wtype-row{margin-top:14px}.ss-wrap #chess-writing-items{margin-top:8px}.ss-wrap .answer-meta{min-width:0;white-space:normal !important;overflow-wrap:anywhere;font-size:16px !important;text-align:center}</style>`;
const SS_INPUT_STYLE = "width:96px;height:44px;border-radius:12px;border:2px solid #d9d0f5;background:#faf8ff;text-align:center;font-size:20px;color:#3a3560";
function ssRow(label, id, max, val, unit, oninput) {
  return `<div style="display:flex;align-items:center;gap:14px;padding:11px 0;border-bottom:1px solid #efebfa;font-size:18px">
    <div style="flex:1">${esc(label)}</div>
    <input id="${id}" type="number" inputmode="decimal" min="0" max="${max}" step="any" value="${val == null ? "" : esc(val)}" style="${SS_INPUT_STYLE}" oninput="${oninput}">
    <div style="width:64px;color:#8a85ad">${unit}${max != null ? " / " + max : ""}</div>
  </div>`;
}
function ssTotalBox(totalId, levelId, opts, cur) {
  /* 총점은 자동, 배정 레벨은 같은 줄의 드롭다운(점수가 다 채워지면 추천값이 선택되고, 직접 바꾸면 그 값을 지킨다) */
  const o = ['<option value="">레벨 선택</option>'].concat((opts || []).map(lv => `<option value="${esc(lv)}" ${lv === cur ? "selected" : ""}>${esc(lv)}</option>`)).join("");
  return `<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;background:#f1ecff;border-radius:16px;padding:16px 22px;margin:18px 0;font-size:18px">
    <span>총점 <b id="${totalId}" style="font-size:34px;color:#6a4fc7;font-weight:600;margin-left:8px">-</b></span>
    <span style="display:flex;align-items:center;gap:10px;white-space:nowrap">배정 레벨 <select id="${levelId}" ${cur ? 'data-manual="1"' : ""} onchange="this.dataset.manual='1'" style="font-size:18px;font-weight:700;padding:10px 16px;border-radius:12px;border:2px solid #6a4fc7;color:#6a4fc7;min-width:170px">${o}</select></span>
  </div>`;
}
function ssSetLevel(rec) {
  const l = document.getElementById("ss-level"); if (!l || l.dataset.manual) return;
  l.value = rec || "";
}
function ssLevelSelect(options, current, onchange) {
  return `<select onchange="${onchange}" style="font-size:18px;font-weight:700;padding:10px 16px;border-radius:12px;border:2px solid #6a4fc7;color:#6a4fc7;min-width:200px">
    ${options.map(lv => `<option value="${esc(lv)}" ${lv === current ? "selected" : ""}>${esc(lv)}</option>`).join("")}
  </select>`;
}
function ssInView() { return !!(window.__LT_ENTRY && window.__LT_ENTRY.viewId); }

/* ───────────── CHESS ───────────── */
function simpleChessInput(student, prev) {
  const { memberCode, name, school, grade, testDate, examName } = student;
  const key = ssChessKey(examName);
  const rows = SIMPLE_CHESS_AREAS[key];
  if (!rows) { alert("이 시험지는 점수 입력 설정이 없습니다."); return; }
  CURRENT_CHESS_EXAM_KEY = key;
  LAST_CHESS_SESSION = prev
    ? { ...prev, memberCode, name, school, grade, testDate, examName }
    : { memberCode, name, school, grade, testDate, examName };
  const saved = (prev && prev.simple && prev.simpleAreas) || [];

  /* 가로로 화면 끝까지 퍼지면 읽기 힘들어서(운영자 지적) 가운데 860px 안에 모은다 */
  app.innerHTML = `<div class="ss-wrap" style="max-width:860px;margin:0 auto">${SS_CSS}
    <h1>${esc(examName)}</h1>
    <p class="muted" style="margin-bottom:12px;"><strong>${esc(name)}</strong> · ${esc(school)} · ${esc(grade)} · ${esc(formatDate(testDate))} · ${esc(examName)}</p>
    <div class="top-bar no-print sticky-actions">
      ${ssInView() ? "" : `<button class="secondary" onclick="renderHome()">처음으로</button>`}
      <button onclick="simpleChessSave()" style="background:#2fa878;color:#fff;border:none;font-weight:800">저장</button>
    </div>
    <div class="chess-section">
      <h3>영역별 점수</h3>
      <p class="muted">시험지를 채점한 뒤 영역별 점수만 입력하세요. 총점은 자동으로 더해집니다.</p>
      ${rows.map((r, i) => ssRow(r[0], "ss-a-" + i, r[1], saved[i] ? saved[i].score : "", "점", "ssChessLive()")).join("")}
      ${ssTotalBox("ss-total", "ss-level", CHESS_V2_LEVEL_OPTIONS, prev && prev.simple ? prev.assignedLevel : "")}
    </div>
    ${buildChessRubricInputs(examName, prev?.rubrics)}
  </div>`;
  window.scrollTo({ top: 0, behavior: "smooth" });
  /* Writing 평가 표는 DOM 에 붙은 뒤에야 채울 수 있다(renderChessInput 과 같은 이유) */
  if (document.getElementById("chess-writing-items")) {
    const sw = prev?.rubrics?.writing;
    const sg = (sw && Array.isArray(sw.grades)) ? sw.grades : null;
    renderChessWritingItems(CHESS_WRITING_TYPE, sg);
  }
  if (prev) restoreChessInputValues(prev);
  ssChessLive();
  document.getElementById("ss-a-0")?.focus();
}
function ssChessCollect(examName) {
  const key = ssChessKey(examName);
  const rows = SIMPLE_CHESS_AREAS[key] || [];
  const areas = []; let total = 0;
  for (let i = 0; i < rows.length; i++) {
    const r = ssNum("ss-a-" + i);
    if (!r.ok) return { err: rows[i][0] + " 점수를 입력하세요.", el: r.el };
    if (r.n < 0 || r.n > rows[i][1]) return { err: rows[i][0] + " 점수는 0~" + rows[i][1] + " 사이여야 합니다.", el: r.el };
    areas.push({ label: rows[i][0], base: rows[i][1], score: r.n });
    total += r.n;
  }
  return { areas: areas, total: Math.round(total) };
}
function ssChessLive() {
  const s = LAST_CHESS_SESSION; if (!s) return;
  const rows = SIMPLE_CHESS_AREAS[ssChessKey(s.examName)] || [];
  let total = 0, all = true;
  rows.forEach((r, i) => { const v = ssNum("ss-a-" + i); if (v.ok && v.n >= 0 && v.n <= r[1]) total += v.n; else all = false; });
  const t = document.getElementById("ss-total");
  if (t) t.textContent = all ? Math.round(total) : "-";
  ssSetLevel(all ? getChessLevel(Math.round(total), s.examName) : "");
}
function simpleChessSave() {
  const s = LAST_CHESS_SESSION; if (!s) { alert("학생 정보가 없습니다."); return; }
  const c = ssChessCollect(s.examName);
  if (c.err) { alert(c.err); if (c.el) c.el.focus(); return; }
  const lvSel = document.getElementById("ss-level");
  if (!lvSel || !lvSel.value) { alert("배정 레벨을 선택하세요."); if (lvSel) lvSel.focus(); return; }
  const rubrics = collectChessRubrics(s.examName);
  LAST_CHESS_SESSION = {
    ...s,
    totalScore: c.total,
    assignedLevel: lvSel.value,
    objective: { results: [], totalCorrect: 0, totalCount: 0, rate: c.total },
    grammar: { results: [], totalCorrect: 0, totalCount: 0 },
    rubrics: rubrics,
    dataVersion: "v2",
    simple: true,
    simpleAreas: c.areas
  };
  ltSaveResult();
}
function ssResultShell(title, sub, bodyHtml, levelHtml, backFn, extraBtns) {
  app.innerHTML = `
    <div class="top-bar no-print sticky-actions">
      <button class="secondary" onclick="${backFn}">점수 수정</button>
      <button onclick="ltSaveResult()" style="background:#2fa878;color:#fff;border:none;font-weight:800">결과 저장</button>
      ${ssInView() ? "" : `<button class="secondary" onclick="renderHome()">처음으로</button>`}
    </div>
    <div style="max-width:560px;margin:26px auto 0;background:#fff;border-radius:22px;padding:28px 32px;box-shadow:0 4px 18px rgba(106,79,199,.12)">
      <h2 style="font-size:24px;margin:0">${title}</h2>
      <div class="muted" style="margin:4px 0 14px">${sub}</div>
      ${bodyHtml}
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:20px;font-size:18px">
        <span>배정 레벨</span>${levelHtml}
      </div>
    </div>`;
  window.scrollTo({ top: 0 });
}
function ssLine(label, value) {
  return `<div style="display:flex;justify-content:space-between;padding:10px 0;border-bottom:1px solid #efebfa;font-size:17px"><span>${esc(label)}</span><b style="font-weight:600">${value}</b></div>`;
}
function renderSimpleChessResult() {
  const s = LAST_CHESS_SESSION; if (!s) return;
  const areas = s.simpleAreas || [];
  const opts = CHESS_V2_LEVEL_OPTIONS;
  const body = areas.map(a => ssLine(a.label, esc(a.score) + " / " + esc(a.base))).join("") +
    `<div style="display:flex;justify-content:space-between;align-items:center;background:#f1ecff;border-radius:14px;padding:12px 16px;margin-top:14px;font-size:17px"><span>총점</span><b style="font-size:30px;color:#6a4fc7;font-weight:600">${esc(s.totalScore)}</b></div>`;
  ssResultShell(
    esc(s.name) + ` <span style="font-size:14px;background:#f1ecff;color:#6a4fc7;border-radius:12px;padding:3px 12px;margin-left:6px">시험지 ${esc(s.examName)}</span>`,
    esc(formatDate(s.testDate)) + " · " + esc(s.school) + " " + esc(s.grade),
    body,
    ssLevelSelect(opts, s.assignedLevel, "overrideChessLevel(this.value)"),
    "renderChessInput(LAST_CHESS_SESSION,LAST_CHESS_SESSION)"
  );
}

/* ───────────── ACE ───────────── */
function ssAceAreas(examKey) {
  const data = EXAMS[examKey] || [];
  const m = { LC: 0, RC: 0 };
  data.forEach(q => { m[q.area] = (m[q.area] || 0) + q.score; });
  return ["LC", "RC"].map(a => [a, m[a] || 0]);
}
/* 보카·해석을 같이 보는 시험지는 E6 과 M1(일반형)뿐이다(운영자). 수능형·M2·M3 는 영역별 점수(LC/RC)만.
   예전엔 학생 학년(초5·6·중1)만 보고 붙여서 M1(수능형)·M2 를 보는 학생에게도 보카·해석 칸이 떴다. */
function ssHasVT(title) { return title === "E6" || title === "M1(일반형)"; }
function ssVocabMax() { return typeof VOCAB_ITEMS !== "undefined" ? VOCAB_ITEMS.length : 40; }
function ssTransMax() { return typeof TRANS_ITEMS !== "undefined" ? TRANS_ITEMS.reduce((a, b) => a + (b.max || 0), 0) : 100; }

/* mode: "exam"(LC/RC [+보카·해석]) | "vt"(보카·해석만) */
let SS_ACE = null;
function simpleAceInput(info, prev) {
  SS_ACE = info;
  const { memberCode, name, school, grade, testDate, title, examKey, mode } = info;
  const saved = (prev && prev.simple) ? prev : null;
  const withVT = mode === "vt" || (mode === "exam" && ssHasVT(title));
  let body = "";
  if (mode === "exam") {
    const areas = ssAceAreas(examKey);
    body += `<div class="chess-section"><h3>영역별 점수</h3><p class="muted">시험지를 채점한 뒤 영역별 점수만 입력하세요.</p>
      ${areas.map((a, i) => ssRow(SIMPLE_ACE_AREA_LABEL[a[0]] || a[0], "ss-e-" + i, a[1], saved && saved.simpleAreas && saved.simpleAreas[i] ? saved.simpleAreas[i].score : "", "점", "ssAceLive()")).join("")}
      ${ssTotalBox("ss-total", "ss-level", getLevelOptions(grade, title), saved && saved.assignedLevel && saved.assignedLevel !== "미배정" ? saved.assignedLevel : "")}</div>`;
  }
  if (withVT) {
    const v = saved && saved.simpleVT;
    body += `<div class="chess-section"><h3>보카 · 해석</h3>
      ${ssRow("보카 테스트 — 맞은 개수", "ss-vc", ssVocabMax(), v ? v.vocabCorrect : "", "개", "")}
      ${ssRow("해석 테스트 — 점수", "ss-ts", ssTransMax(), v ? v.transScore : "", "점", "")}
    </div>`;
  }
  app.innerHTML = `<div class="ss-wrap" style="max-width:860px;margin:0 auto">${SS_CSS}
    <h1>${esc(title)}</h1>
    <p class="muted" style="margin-bottom:12px;"><strong>${esc(name)}</strong> · ${esc(school)} · ${esc(grade)} · ${esc(formatDate(testDate))} · ${esc(title)}</p>
    <div class="top-bar no-print sticky-actions">
      ${ssInView() ? "" : `<button class="secondary" onclick="renderHome()">처음으로</button>`}
      <button onclick="simpleAceSave()" style="background:#2fa878;color:#fff;border:none;font-weight:800">저장</button>
    </div>
    ${body}</div>`;
  window.scrollTo({ top: 0, behavior: "smooth" });
  ssAceLive();
  (document.getElementById("ss-e-0") || document.getElementById("ss-vc"))?.focus();
}
function ssAceCollect() {
  const info = SS_ACE; const out = { areas: [], total: null, vt: null };
  if (info.mode === "exam") {
    const areas = ssAceAreas(info.examKey); let total = 0;
    for (let i = 0; i < areas.length; i++) {
      const r = ssNum("ss-e-" + i);
      const lb = SIMPLE_ACE_AREA_LABEL[areas[i][0]] || areas[i][0];
      if (!r.ok) return { err: lb + " 점수를 입력하세요.", el: r.el };
      if (r.n < 0 || r.n > areas[i][1]) return { err: lb + " 점수는 0~" + areas[i][1] + " 사이여야 합니다.", el: r.el };
      out.areas.push({ label: lb, base: areas[i][1], score: r.n }); total += r.n;
    }
    out.total = Math.round(total);
  }
  if (info.mode === "vt" || (info.mode === "exam" && ssHasVT(info.title))) {
    const vc = ssNum("ss-vc"), ts = ssNum("ss-ts");
    const must = info.mode === "vt";
    if (must && !vc.ok) return { err: "보카 맞은 개수를 입력하세요.", el: vc.el };
    if (must && !ts.ok) return { err: "해석 점수를 입력하세요.", el: ts.el };
    if (vc.ok && (vc.n < 0 || vc.n > ssVocabMax())) return { err: "보카 맞은 개수는 0~" + ssVocabMax() + " 사이여야 합니다.", el: vc.el };
    if (ts.ok && (ts.n < 0 || ts.n > ssTransMax())) return { err: "해석 점수는 0~" + ssTransMax() + " 사이여야 합니다.", el: ts.el };
    if (vc.ok || ts.ok) out.vt = { vocabCorrect: vc.ok ? vc.n : null, vocabMax: ssVocabMax(), transScore: ts.ok ? ts.n : null, transMax: ssTransMax() };
  }
  return out;
}
function ssAceLive() {
  const info = SS_ACE; if (!info || info.mode !== "exam") return;
  const areas = ssAceAreas(info.examKey); let total = 0, all = true;
  areas.forEach((a, i) => { const v = ssNum("ss-e-" + i); if (v.ok && v.n >= 0 && v.n <= a[1]) total += v.n; else all = false; });
  const t = document.getElementById("ss-total");
  if (t) t.textContent = all ? Math.round(total) : "-";
  ssSetLevel(all ? getAssignedLevel(getReportGradeForExam(info.grade, info.title), info.title, Math.round(total), info.testDate) : "");
}
function simpleAceSave() {
  const info = SS_ACE; if (!info) return;
  const c = ssAceCollect();
  if (c.err) { alert(c.err); if (c.el) c.el.focus(); return; }
  const reportGrade = getReportGradeForExam(info.grade, info.title);
  let assignedLevel = "미배정";
  if (info.mode === "exam") {
    const lvSel = document.getElementById("ss-level");
    if (!lvSel || !lvSel.value) { alert("배정 레벨을 선택하세요."); if (lvSel) lvSel.focus(); return; }
    assignedLevel = lvSel.value;
  }
  LAST_REPORT_SESSION = {
    memberCode: info.memberCode, name: info.name, school: info.school, grade: info.grade, testDate: info.testDate,
    title: info.title, examKey: info.examKey,
    evaluation: { total: c.total, results: [] },
    vtEvaluation: null,
    assignedLevel: assignedLevel, reportGrade: reportGrade,
    simple: true, simpleMode: info.mode, simpleAreas: c.areas, simpleVT: c.vt
  };
  ltSaveResult();
}
function renderSimpleAceResult() {
  const s = LAST_REPORT_SESSION; if (!s) return;
  const vt = s.simpleVT;
  let body = (s.simpleAreas || []).map(a => ssLine(a.label, esc(a.score) + " / " + esc(a.base))).join("");
  if (vt) {
    body += ssLine("보카 테스트", vt.vocabCorrect == null ? "-" : esc(vt.vocabCorrect) + "개 맞음 / " + esc(vt.vocabMax));
    body += ssLine("해석 테스트", vt.transScore == null ? "-" : esc(vt.transScore) + "점 / " + esc(vt.transMax));
  }
  if (s.simpleMode === "exam") {
    body += `<div style="display:flex;justify-content:space-between;align-items:center;background:#f1ecff;border-radius:14px;padding:12px 16px;margin-top:14px;font-size:17px"><span>총점 (LC+RC)</span><b style="font-size:30px;color:#6a4fc7;font-weight:600">${esc(s.evaluation.total)}</b></div>`;
  }
  const opts = getLevelOptions(s.grade, s.title);
  ssResultShell(
    esc(s.name) + ` <span style="font-size:14px;background:#f1ecff;color:#6a4fc7;border-radius:12px;padding:3px 12px;margin-left:6px">${esc(s.title)}</span>`,
    esc(formatDate(s.testDate)) + " · " + esc(s.school) + " " + esc(s.grade),
    body,
    ssLevelSelect(opts, s.assignedLevel, "overrideAssignedLevel(this.value)"),
    "ssAceBack()"
  );
}
function ssAceBack() {
  const s = LAST_REPORT_SESSION; if (!s) return;
  simpleAceInput({ memberCode: s.memberCode, name: s.name, school: s.school, grade: s.grade, testDate: s.testDate, title: s.title, examKey: s.examKey, mode: s.simpleMode }, s);
}

/* 통합관리 표의 '점수›' → 저장된 간단 결과 카드 (integration.js renderViewMode 가 부른다) */
function renderSimpleScoreView(rj, reportType) {
  /* 별도 결과 카드 없이 입력 화면 하나에 저장된 점수를 채워서 연다 — 그 자리에서 점수·레벨을 고치고 저장까지 끝낸다 */
  if (reportType === "chess") { simpleChessInput({ memberCode: rj.memberCode, name: rj.name, school: rj.school, grade: rj.grade, testDate: rj.testDate, examName: rj.examName }, rj); }
  else { LAST_REPORT_SESSION = rj; ssAceBack(); }
}
window.renderSimpleScoreView = renderSimpleScoreView;

/* ───────────── 일괄 업로드용 (통합관리 응시자 상세의 '점수 일괄 업로드' 가 숨은 iframe 으로 이 페이지를 열어 부른다)
   화면 입력(simpleChessSave·simpleAceSave)과 같은 계산·같은 result_json 모양을 만든다 — 한쪽만 고치면 둘이 다른 답을 낸다. ───────────── */
const SS_ACE_SHEETS = [
  /* Voca & Translation 단독 시험은 일괄 양식에서 뺐다(운영자: 그건 개별 입력 화면에서 한다) */
  ["E6", "E6", "초등6"],
  ["M1(일반형)", "M1,M2(일반형)", "중등1"], ["M1(수능형)", "M1(수능형)", "중등1"],
  ["M2(일반형)", "M1,M2(일반형)", "중등2"], ["M2(수능형)", "M2(수능형)", "중등2"],
  ["M3(고1형)", "M3(고1형)", "중등3"], ["M3(고2형)", "M3(고2형)", "중등3"]
];
const SSBulk = {
  sheets() {
    const out = [];
    ["I1", "D1", "D2", "D3", "D4", "L1", "L2", "L3", "L4"].forEach(k => out.push({
      name: k, kind: "chess", areas: SIMPLE_CHESS_AREAS[k].map(r => ({ label: r[0], max: r[1] })), vt: false, levels: getLevelOptions("초등3", k)
    }));
    SS_ACE_SHEETS.forEach(([name, key, g]) => {
      const isVT = name === "Voca & Translation";
      out.push({
        name: name, kind: isVT ? "vt" : "ace", examKey: key, hasVT: isVT || ssHasVT(name),
        areas: isVT ? [] : ssAceAreas(key).map(a => ({ label: SIMPLE_ACE_AREA_LABEL[a[0]] || a[0], max: a[1] })),
        vt: isVT || ssHasVT(name), vocabMax: ssVocabMax(), transMax: ssTransMax(), levels: isVT ? [] : getLevelOptions(g, name)
      });
    });
    return out;
  },
  /* stu: {memberCode,name,school,grade,testDate}, v: {areas:[숫자…], vc, ts, level} → {err} | {payload} */
  build(sheetName, stu, v) {
    const def = SSBulk.sheets().find(x => x.name === sheetName);
    if (!def) return { err: "알 수 없는 시험지: " + sheetName };
    const g = String(stu.grade || "").replace(/\s/g, "");
    const allowed = getExamOptionsByGrade(g).map(o => o.value);
    if (allowed.indexOf(sheetName) < 0) return { err: stu.grade + " 학생이 볼 수 없는 시험지입니다 (" + sheetName + ")" };
    const chk = (n, max, label) => {
      if (n == null || isNaN(n)) return label + " 점수가 비었습니다";
      if (n < 0 || n > max) return label + " 점수는 0~" + max + " 사이여야 합니다 (" + n + ")";
      return "";
    };
    const wantLv = String(v.level || "").trim();
    if (def.kind === "chess") {
      const areas = []; let total = 0;
      for (let i = 0; i < def.areas.length; i++) {
        const e = chk(v.areas[i], def.areas[i].max, def.areas[i].label); if (e) return { err: e };
        areas.push({ label: def.areas[i].label, base: def.areas[i].max, score: v.areas[i] }); total += v.areas[i];
      }
      total = Math.round(total);
      const rec = getChessLevel(total, sheetName);
      let level = rec;
      if (wantLv) { level = def.levels.find(l => l.toLowerCase() === wantLv.toLowerCase()); if (!level) return { err: "없는 레벨: " + wantLv }; }
      const rj = {
        memberCode: stu.memberCode, name: stu.name, school: stu.school, grade: stu.grade, testDate: stu.testDate, examName: sheetName,
        totalScore: total, assignedLevel: level,
        objective: { results: [], totalCorrect: 0, totalCount: 0, rate: total }, grammar: { results: [], totalCorrect: 0, totalCount: 0 },
        rubrics: {}, dataVersion: "v2", simple: true, simpleAreas: areas
      };
      return { payload: { report_type: "chess", exam_key: sheetName, exam_title: sheetName, assigned_level: level, total_score: total, result_json: rj }, total: total, level: level };
    }
    /* ACE */
    const reportGrade = getReportGradeForExam(stu.grade, sheetName);
    const isVT = def.kind === "vt";
    const areas = []; let total = null;
    if (!isVT) {
      total = 0;
      for (let i = 0; i < def.areas.length; i++) {
        const e = chk(v.areas[i], def.areas[i].max, def.areas[i].label); if (e) return { err: e };
        areas.push({ label: def.areas[i].label, base: def.areas[i].max, score: v.areas[i] }); total += v.areas[i];
      }
      total = Math.round(total);
    }
    let vt = null;
    const vcOk = v.vc != null && !isNaN(v.vc), tsOk = v.ts != null && !isNaN(v.ts);
    if (isVT) {
      if (!vcOk) return { err: "보카 맞은 개수가 비었습니다" };
      if (!tsOk) return { err: "해석 점수가 비었습니다" };
    } else if ((vcOk || tsOk) && !ssHasVT(sheetName)) return { err: "이 시험지는 보카·해석 점수를 받지 않습니다" };
    if (vcOk && (v.vc < 0 || v.vc > def.vocabMax)) return { err: "보카 맞은 개수는 0~" + def.vocabMax };
    if (tsOk && (v.ts < 0 || v.ts > def.transMax)) return { err: "해석 점수는 0~" + def.transMax };
    if (vcOk || tsOk) vt = { vocabCorrect: vcOk ? v.vc : null, vocabMax: def.vocabMax, transScore: tsOk ? v.ts : null, transMax: def.transMax };
    let level = "미배정";
    if (!isVT) {
      const opts = getLevelOptions(stu.grade, sheetName);
      level = getAssignedLevel(reportGrade, sheetName, total, stu.testDate);
      if (wantLv) { level = opts.find(l => l.toLowerCase() === wantLv.toLowerCase()); if (!level) return { err: "없는 레벨: " + wantLv }; }
    }
    const rj = {
      memberCode: stu.memberCode, name: stu.name, school: stu.school, grade: stu.grade, testDate: stu.testDate,
      title: sheetName, examKey: def.examKey, evaluation: { total: total, results: [] }, vtEvaluation: null,
      assignedLevel: level, reportGrade: reportGrade, simple: true, simpleMode: isVT ? "vt" : "exam", simpleAreas: areas, simpleVT: vt
    };
    const isSat = typeof isSatExamKey === "function" && isSatExamKey(sheetName);
    return { payload: { report_type: isSat ? "sat" : "general", exam_key: def.examKey, exam_title: sheetName, assigned_level: level, total_score: total, result_json: rj }, total: total, level: level };
  }
};
window.SSBulk = SSBulk;

/* ───────────── 기존 화면 함수 가로채기 — 남동탄일 때만 ───────────── */
(function () {
  const origChess = renderChessInput;
  renderChessInput = function (student, prevEval) {
    if (!isSimpleScoreBranch()) return origChess(student, prevEval);
    return simpleChessInput(student, prevEval);
  };
  const origExam = renderExamPage;
  renderExamPage = function (memberCode, name, school, grade, testDate, title, examKey, answerMap, vtState) {
    if (!isSimpleScoreBranch()) return origExam.apply(this, arguments);
    const prev = (LAST_REPORT_SESSION && LAST_REPORT_SESSION.simple && LAST_REPORT_SESSION.name === name && LAST_REPORT_SESSION.title === title) ? LAST_REPORT_SESSION : null;
    return simpleAceInput({ memberCode, name, school, grade, testDate, title, examKey, mode: "exam" }, prev);
  };
  const origVT = renderVTExamPage;
  renderVTExamPage = function (memberCode, name, school, grade, testDate, title, vtState) {
    if (!isSimpleScoreBranch()) return origVT.apply(this, arguments);
    const prev = (LAST_REPORT_SESSION && LAST_REPORT_SESSION.simple && LAST_REPORT_SESSION.name === name && LAST_REPORT_SESSION.title === title) ? LAST_REPORT_SESSION : null;
    return simpleAceInput({ memberCode, name, school, grade, testDate, title, examKey: title, mode: "vt" }, prev);
  };
})();
