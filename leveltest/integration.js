/* ============================================================================
   레벨테스트 통합 레이어 (원본 코드는 그대로 두고 이 파일만 얹음)
   - 진입: 예약에서 넘어온 학생정보 자동입력 (?code&name&school&grade&date&rid&branch)
   - 저장: 채점 결과 → Supabase(level_test_results) + 예약(level_test_reservations) 업데이트
   - 열람: ?view=<resultId> → 저장된 성적표 읽기전용 렌더
   - 답지 직통: ?answerFor=<examName> → 반·시험지 선택 없이 그 시험 답지 팝업만 바로 띄움
     (ace-e5-grading.html의 "E6 답지"/"단어·해석 답지" 버튼이 새 탭에서 이 주소로 연다 —
     운영자: "레벨테스트에서 답지볼때랑 똑같은 팝업이 떴으면 좋겠음")
   ※ 원본의 LAST_REPORT_SESSION / LAST_CHESS_SESSION / render* 는 같은 전역이라 이름으로 접근 가능
   ============================================================================ */
(function () {
  var SUPABASE_URL = 'https://hplndiuoohantbalixwu.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_xO8KB46SzMx8KeuEE-OVSw_su22mv9X';
  var sb = null;
  function getSb() { if (!sb && window.supabase) sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY); return sb; }

  var qs = new URLSearchParams(location.search);
  var P = {
    rid: qs.get('rid'), code: qs.get('code'), name: qs.get('name'),
    school: qs.get('school'), grade: qs.get('grade'), date: qs.get('date'),
    branch: qs.get('branch'), paper: qs.get('paper'), viewId: qs.get('view'), answerFor: qs.get('answerFor'),
    exam: qs.get('exam'), wtype: qs.get('wtype'), iv: qs.get('iv'), ans: qs.get('ans'), wg: qs.get('wg')   // 목록에서 미리 고른 시험지·Writing 유형(통합관리 성적 입력 탭)
  };
  window.__LT_ENTRY = P;
  /* 2026-11-02 — 어드민 "성적표 보기"(?view=)로 열람할 때 원본 행을 기억해둔다 —
     저장(saveResult)할 때 이 행을 업데이트하려고. URL엔 rid/code/branch 등이 안
     실려 있어서(renderViewMode 참고) 이게 없으면 저장할 때 그 값들을 전부 null로
     밀어써버린다. */
  var VIEWED_ROW = null;

  function num(v) { var n = parseFloat(v); return isNaN(n) ? null : n; }
  function toast(msg, ok) {
    var t = document.getElementById('__lt_toast');
    if (!t) { t = document.createElement('div'); t.id = '__lt_toast'; document.body.appendChild(t); }
    t.textContent = msg;
    t.style.cssText = 'position:fixed;bottom:26px;left:50%;transform:translateX(-50%);z-index:99999;' +
      'background:' + (ok ? '#2a2440' : '#c0392b') + ';color:#fff;padding:13px 24px;border-radius:12px;' +
      'font-weight:700;font-size:14px;box-shadow:0 8px 24px rgba(0,0,0,.25)';
    clearTimeout(t.__tm); t.__tm = setTimeout(function () { t.remove(); }, 2600);
  }

  /* ---------- 현재 채점 세션 읽기 (CHESS or 일반/수능) ---------- */
  function currentPayload() {
    if (typeof LAST_CHESS_SESSION !== 'undefined' && LAST_CHESS_SESSION && typeof LAST_CHESS_SESSION.totalScore !== 'undefined') {
      var c = LAST_CHESS_SESSION;
      return {
        report_type: 'chess',
        exam_key: c.examName || null, exam_title: c.examName || null,
        assigned_level: c.assignedLevel || null, total_score: num(c.totalScore),
        result_json: c, testDate: c.testDate
      };
    }
    if (typeof LAST_REPORT_SESSION !== 'undefined' && LAST_REPORT_SESSION) {
      var d = LAST_REPORT_SESSION;
      var isSat = (typeof isSatExamKey === 'function') && isSatExamKey(d.title);
      return {
        report_type: isSat ? 'sat' : 'general',
        exam_key: d.examKey || null, exam_title: d.title || null,
        assigned_level: d.assignedLevel || null,
        total_score: num(d.evaluation && d.evaluation.total),
        result_json: d, testDate: d.testDate
      };
    }
    return null;
  }

  /* ---------- 저장 ----------
     2026-11-02 — 운영자: "성적표 보기 눌렀는데 성적수정하는버튼이 아예안보여" — 어드민
     "성적표 보기"(열람)에서도 레벨 수정·결과 저장이 되게 해달라는 요청(아래
     injectSaveBtn의 P.viewId 가드도 같이 뺐다). 열람 중엔 VIEWED_ROW에 원본 행이
     있으니, 그때는 새로 insert하지 않고 그 행을 update한다 — 안 그러면 URL에 없는
     reservation_id·branch_id·student_code 등이 전부 null로 찍힌 "복사본" 행이
     하나 더 생기고, 원본은 안 바뀐 채로 남는다. */
  async function saveResult() {
    var s = getSb();
    if (!s) { toast('저장소 연결 실패'); return; }
    var pl = currentPayload();
    if (!pl) { toast('저장할 채점 결과가 없어요'); return; }
    var v = VIEWED_ROW; // 열람 중이면 원본 행, 아니면 null
    var row = {
      reservation_id: P.rid || (v && v.reservation_id) || null,
      branch_id: P.branch || (v && v.branch_id) || null,
      student_code: P.code || (v && v.student_code) || null,
      student_name: P.name || (v && v.student_name) || null,
      school: P.school || (v && v.school) || null,
      grade: P.grade || (v && v.grade) || null,
      test_date: pl.testDate || P.date || (v && v.test_date) || null,
      exam_key: pl.exam_key, exam_title: pl.exam_title, report_type: pl.report_type,
      assigned_level: pl.assigned_level, total_score: pl.total_score, result_json: pl.result_json
    };
    try {
      var res = v
        ? await s.from('level_test_results').update(row).eq('id', v.id).select()
        : await s.from('level_test_results').insert(row).select();
      if (res.error) throw res.error;
      var resultId = v ? v.id : (res.data && res.data[0] && res.data[0].id);
      var ridForReservation = P.rid || (v && v.reservation_id);
      if (ridForReservation) {
        await s.from('level_test_reservations').update({
          status: 'attended', test_level: pl.assigned_level, test_score: pl.total_score
        }).eq('id', ridForReservation);
      }
      toast('결과가 저장됐어요 ✓', true);
      if (window.parent && window.parent !== window) window.parent.postMessage({ type: 'lt-saved', resultId: resultId, rid: ridForReservation }, '*');
    } catch (e) { console.error('저장 실패', e); toast('저장 실패: ' + (e.message || e)); }
  }
  window.ltSaveResult = saveResult;

  /* ---------- 성적표 → 채점결과(레벨 수정) 로 점프: 답안 안 날아감 ---------- */
  function goEditLevel() {
    if (typeof LAST_CHESS_SESSION !== 'undefined' && LAST_CHESS_SESSION && typeof LAST_CHESS_SESSION.totalScore !== 'undefined') {
      if (typeof renderChessReview === 'function') renderChessReview(LAST_CHESS_SESSION);
      return;
    }
    if (typeof LAST_REPORT_SESSION !== 'undefined' && LAST_REPORT_SESSION) {
      var d = LAST_REPORT_SESSION;
      if (typeof renderAnswerReview === 'function')
        renderAnswerReview(d.memberCode, d.name, d.school, d.grade, d.testDate, d.title, d.examKey, d.evaluation, d.vtEvaluation, d.assignedLevel, d.reportGrade);
    }
  }
  window.ltEditLevel = goEditLevel;

  /* ---------- 성적표 화면에 "레벨 수정" + "결과 저장" 버튼 주입 ----------
     2026-11-02 — 예전엔 열람모드(?view=, 어드민 "성적표 보기")에 이 버튼을 아예
     안 띄웠는데, 운영자가 나중에 실수 발견하면 그 자리에서 바로 고치고 싶다고
     해서 열람모드에서도 띄운다. 저장은 위 saveResult()가 VIEWED_ROW로 "새로
     추가"가 아니라 "원본 행 업데이트"를 하게 같이 고쳤다. */
  function injectSaveBtn() {
    var appEl = document.getElementById('app'); if (!appEl) return;
    var btns = appEl.querySelectorAll('button');
    var printBtn = null;
    for (var i = 0; i < btns.length; i++) {
      var oc = btns[i].getAttribute('onclick') || '';
      if (oc.indexOf('print()') >= 0) { printBtn = btns[i]; break; }
    }
    if (!printBtn) return;
    var bar = printBtn.parentElement;
    // 레벨 수정 버튼 (성적표 → 채점결과로, 답안 유지)
    if (!bar.querySelector('.lt-edit-btn')) {
      var e = document.createElement('button');
      e.className = 'lt-edit-btn secondary';
      e.textContent = '레벨 수정';
      e.style.cssText = 'background:#fff;color:#8b6ee8;border:1px solid #ece8f5;font-weight:800';
      e.addEventListener('click', goEditLevel);
      bar.insertBefore(e, printBtn);
    }
    // 결과 저장 버튼
    if (!bar.querySelector('.lt-save-btn')) {
      var b = document.createElement('button');
      b.className = 'lt-save-btn';
      b.textContent = '결과 저장';
      b.style.cssText = 'background:#2fa878;color:#fff;border:none;font-weight:800';
      b.addEventListener('click', saveResult);
      bar.insertBefore(b, printBtn);
    }
  }

  /* ---------- 진입 프리필 ---------- */
  function mapGrade(g) {
    g = String(g || '').trim();
    if (/^중\s*\d/.test(g)) return g.replace(/^중\s*/, '중등');
    var m = g.match(/^(\d)\s*학년/); if (m) return '초등' + m[1]; // '4학년' 처럼 학교급 없이 적은 예약(2026-12-21 장안)
    return g; // 초등1..6 은 그대로 매칭
  }
  function prefill() {
    var set = function (id, v) { var el = document.getElementById(id); if (el && v != null && v !== '') el.value = v; };
    set('memberCode', P.code); set('studentName', P.name); set('schoolName', P.school);
    if (P.date) set('testDate', P.date);
    if (P.grade) {
      var g = document.getElementById('grade');
      if (g) {
        g.value = mapGrade(P.grade);
        if (typeof syncExamOptions === 'function') syncExamOptions();
        if (typeof updatePaperButtons === 'function') updatePaperButtons();
      }
    }
    /* 목록에서 고른 시험지를 채워 둔다 — 학년에 맞는 목록에 없는 값이면 건드리지 않는다. */
    if (P.exam) {
      var ex = document.getElementById('examName');
      if (ex && Array.prototype.some.call(ex.options, function (o) { return o.value === P.exam; })) {
        ex.value = P.exam;
        if (typeof updatePaperButtons === 'function') updatePaperButtons();
      }
    }
  }

  /* ---------- 열람모드 ----------
     2026-11-02 — 운영자: "성적표 보기 눌렀는데 성적수정하는버튼이 아예안보여" — 원래는
     여기서 "답안입력으로 돌아가기"·"처음으로" 버튼까지 지워서 읽기전용으로 만들었는데,
     나중에 열람하다 실수를 발견하면 그 자리에서 바로 고치고 싶다는 요청이라 더 이상
     안 지운다(이 함수도 그래서 뺐다). 레벨 수정·결과 저장 버튼은 injectSaveBtn이
     그대로 주입한다. */
  async function renderViewMode() {
    var appEl = document.getElementById('app');
    var s = getSb();
    if (!s) { if (appEl) appEl.innerHTML = '<p style="padding:50px;text-align:center;color:#64748b">저장소 연결 실패</p>'; return; }
    try {
      var res = await s.from('level_test_results').select('*').eq('id', P.viewId).single();
      if (res.error) throw res.error;
      VIEWED_ROW = res.data; // saveResult()가 "새로 추가" 대신 이 행을 업데이트하는 데 쓴다
      var rj = res.data.result_json || {};
      /* 2026-11-02 — 운영자: "성적표 보기 누르면 옛날버전 성적표가 나와" — 통합관리
         어드민 화면(응시자 상세 표)에서 "성적" 점수를 눌러 여는 길(leveltest/index.html?view=)
         은 URL에 ?branch=가 안 붙는다. buildCoverPage(common.js)가 새 표지를 쓸지는
         window.__LT_ENTRY.branch로만 판단하는데, 이 길로 들어오면 그게 비어 있어서
         탕정분원 결과인데도 옛날 표지로 떨어졌다. 저장된 행 자체에 branch_id가 있으니
         (saveResult 참고) 그 값으로 덮어써서 "열람"도 "응시"와 같은 분원 판정을 받게
         한다 — CHESS 쪽은 이미 dataVersion으로 같은 문제를 풀어놔서 영향 없음. */
      if (res.data.branch_id) window.__LT_ENTRY.branch = res.data.branch_id;
      /* 2026-11-02 — 운영자: "학교 수정하면 바로 입력이 다 된 성적표라도 바뀌게끔",
         "지금 현재 학생정보 입력칸에 적힌 학년기준으로 성적표에도 그렇게 학년 나오게".
         result_json엔 채점 당시 스냅샷(학교·학년)이 그대로 박혀 있어서, 나중에
         학교·학년을 고쳐도 이미 만든 성적표엔 안 보였다. 열람할 때마다 지금 값을
         다시 가져와 덮어쓴다 — 어디서 찾을지가 문제인데,
         1) 회원코드가 있으면(임시-로 시작하지 않으면, 이미 등록된 학생) students 표를 코드로,
         2) 아니면(운정 "장효승"처럼 등록 여부가 '대기'라 아직 students에 없는 경우가
            대부분) 원무 예약 화면 "학생 정보" 칸이 실제로 고치는 level_test_reservations를
            reservation_id로 — 이게 코드 없는 응시자의 진짜 최신 값이다.
         3) 그래도 못 찾으면 마지막으로 이름으로 students를 찾되, 동명이인이 둘 이상이면
            엉뚱한 학생 정보가 붙을 위험이 있어서 손 안 대고 저장된 값을 그대로 둔다. */
      try {
        var liveStu = null;
        if (res.data.student_code && res.data.student_code.indexOf('임시-') !== 0) {
          var byCode = await s.from('students').select('school,grade').eq('code', res.data.student_code).maybeSingle();
          if (!byCode.error && byCode.data) liveStu = byCode.data;
        }
        if (!liveStu && res.data.reservation_id) {
          var byRes = await s.from('level_test_reservations').select('school,grade').eq('id', res.data.reservation_id).maybeSingle();
          if (!byRes.error && byRes.data) liveStu = byRes.data;
        }
        if (!liveStu) {
          var byName = await s.from('students').select('school,grade').eq('name', rj.name || res.data.student_name);
          if (!byName.error && byName.data && byName.data.length === 1) liveStu = byName.data[0];
        }
        if (liveStu) {
          if (liveStu.school) rj.school = liveStu.school;
          if (liveStu.grade) rj.grade = liveStu.grade;
        }
      } catch (e) { console.error('학생 최신 학교/학년 조회 실패(저장된 값 그대로 둠)', e); }
      /* 남동탄처럼 점수만 간단히 저장한 결과는 성적표 대신 간단 결과 카드로 연다(simple-score.js) */
      if (rj.simple && typeof window.renderSimpleScoreView === 'function') { window.renderSimpleScoreView(rj, res.data.report_type); return; }
      if (res.data.report_type === 'chess') {
        LAST_CHESS_SESSION = rj;
        if (typeof renderChessReport === 'function') renderChessReport();
      } else {
        LAST_REPORT_SESSION = rj;
        if (typeof renderReportScreen === 'function') {
          renderReportScreen(rj.memberCode, rj.name, rj.school, rj.grade, rj.testDate, rj.title, rj.examKey, rj.evaluation, rj.vtEvaluation, rj.assignedLevel, rj.reportGrade);
        }
      }
    } catch (e) { console.error('열람 실패', e); if (appEl) appEl.innerHTML = '<p style="padding:50px;text-align:center;color:#64748b">성적표를 불러오지 못했어요.</p>'; }
  }

  /* ---------- 답지 직통 (?answerFor=) — openSelectedAnswer()의 분기와 같은 로직,
     #examName 드롭다운 없이 title만으로 바로 연다 ---------- */
  function showAnswerDirect(title) {
    if (title.indexOf('Writing Type') === 0) {
      window.open('./PDF/Writing_AnswerKey.pdf', '_blank');
      return;
    }
    var chessTests = ['I1', 'D1', 'D2', 'D3', 'D4', 'L1', 'L2', 'L3', 'L4'];
    if (chessTests.indexOf(title) >= 0) {
      if (typeof showChessAnswerSheet === 'function') {
        /* chess.js 의 CURRENT_CHESS_EXAM_KEY 는 let 이라 window.○○ 로 넣으면 안 바뀐다 — 예전엔 이 직통 진입으로
           CHESS 답지가 한 번도 안 열렸다(2026-12-17 성적 입력 '답지' 버튼 만들다 발견). 이름으로 바로 넣는다. */
        CURRENT_CHESS_EXAM_KEY = title;
        showChessAnswerSheet();
      }
      return;
    }
    if (title === 'Voca & Translation') {
      if (typeof openAnswerModal === 'function') openAnswerModal(title);
      return;
    }
    if (typeof openAceAnswerModalPretty === 'function') openAceAnswerModalPretty(title);
  }

  /* ---------- 부팅 ---------- */
  function boot() {
    // 성적표가 그려질 때마다 저장버튼 주입 감시
    var appEl = document.getElementById('app');
    if (appEl) { var mo = new MutationObserver(function () { injectSaveBtn(); }); mo.observe(appEl, { childList: true, subtree: true }); }
    if (P.viewId) { renderViewMode(); return; }
    if (P.answerFor) {
      /* 통합관리 성적 입력의 '답지'는 이 페이지를 투명 iframe 으로 띄워 팝업만 보이게 한다(2026-12-17 운영자: 새 탭 말고 지금 화면에서).
         그래서 iframe 안이면 팝업 말고는 다 숨기고 바탕을 투명하게, '닫기'·바깥 클릭은 부모에게 닫으라고 알린다. */
      if (window.parent !== window) {
        var st = document.createElement('style');
        st.textContent = 'html,body{background:transparent!important}body>*:not(.answer-modal){display:none!important}';
        document.head.appendChild(st);
        window.closeAnswerModal = function () { try { window.parent.postMessage({ type: 'lt-answer-close' }, '*'); } catch (e) {} };
      }
      showAnswerDirect(P.answerFor); return;
    }
    prefill();
    /* 통합관리 성적 입력 화면에서 미리 입력한 인터뷰 값(?iv=L:B,V:C,...)을 채점 화면의 인터뷰 칸에 채운다.
       그 칸(chess-speak-*·chess-read-*)은 '다음'을 눌러 채점 화면이 그려질 때 생기므로 그때까지 지켜본다. */
    if (P.iv && appEl) {
      var IVID = { L: 'chess-speak-listening', V: 'chess-speak-vocabulary', C: 'chess-speak-complexity', P: 'chess-speak-phonics', RF: 'chess-read-fluency', RC: 'chess-read-complexity', R: 'chess-read-comprehension' };
      var pairs = String(P.iv).split(',').map(function (x) { return x.split(':'); });
      var ivMo = new MutationObserver(function () {
        if (!document.getElementById('chess-speak-listening')) return;
        pairs.forEach(function (kv) { var el = document.getElementById(IVID[kv[0]]); if (el && /^[A-D]$/.test(kv[1])) el.value = kv[1]; });
        ivMo.disconnect();
      });
      ivMo.observe(appEl, { childList: true, subtree: true });
    }
    /* 통합관리 성적 입력 화면에서 미리 입력한 지필 답(?ans={"1":"i,e","g1":"1",...})을 채점 화면 답안칸에 채운다.
       칸(chess-q-N·chess-g-N)은 '다음'을 눌러 채점 화면이 그려질 때 생긴다 — 인터뷰 값과 같은 방식. */
    if (P.ans && appEl) {
      var ansObj = {}; try { ansObj = JSON.parse(P.ans) || {}; } catch (e) { ansObj = {}; }
      var ansMo = new MutationObserver(function () {
        if (!document.getElementById('chess-q-1')) return;
        Object.keys(ansObj).forEach(function (k) {
          var g = /^g(\d+)$/.exec(k), el = document.getElementById(g ? 'chess-g-' + g[1] : 'chess-q-' + k);
          if (!el) return;
          el.value = ansObj[k];
          if (!g && typeof markChessAns === 'function') markChessAns(el, el.dataset.ans, el.dataset.alt);
        });
        ansMo.disconnect();
      });
      ansMo.observe(appEl, { childList: true, subtree: true });
    }
    /* Writing A/B/C(?wg=["A","B",...])를 문항별 버튼으로 채운다 — 표(.wr-item)는 Type 에 맞춰 그려진 뒤에 생긴다. */
    if (P.wg && appEl) {
      var wgArr = []; try { wgArr = JSON.parse(P.wg) || []; } catch (e) { wgArr = []; }
      var wgMo = new MutationObserver(function () {
        var items = document.querySelectorAll('#chess-writing-items .wr-item');
        if (!items.length) return;
        items.forEach(function (it, i) {
          var g = wgArr[i]; if (!g) return;
          var b = it.querySelector('.wr-opt.' + g); if (b && typeof chessPickWritingGrade === 'function') chessPickWritingGrade(b, g);
        });
        wgMo.disconnect();
      });
      wgMo.observe(appEl, { childList: true, subtree: true });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();