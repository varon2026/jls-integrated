/* ============================================================================
   성적 입력 — 인터뷰 단계 새 화면 (2026-12-14)
   통합관리 '성적 입력 · 성적표' 목록에서 [채점 시작]을 누르면(?rid=&exam=&wtype=) 예전 입력 폼 대신
   이 화면이 먼저 뜬다: 위에 오늘 학생 이름표 · 단계 표시 · 인터뷰 항목(A~D 버튼).
   - 입력할 때마다 lt_interview_drafts 에 바로 저장한다 — 3칸만 하고 닫아도 거기까지 남는다.
     (채점 결과가 아니라 '임시 입력'이라 자동저장해도 점수는 안 바뀐다.)
   - [저장하고 다음 단계]는 예전 채점 화면(지필 → Writing → 결과)으로 넘어가면서
     인터뷰 값을 그 화면의 인터뷰 칸(chess-speak-*·chess-read-*)에 채워 준다.
   - 인터뷰 항목은 CHESS 채점 화면(chess.js buildChessRubricInputs)과 같은 칸이다. 인터뷰에는 Writing 항목을 넣지 않는다(운영자).
     Writing 은 다음 단계(예전 화면)에서 한다.
   - CHESS(I1·D1~L4)만 이 화면을 쓴다. ACE 시험지는 예전 화면 그대로.
   ============================================================================ */
(function () {
  var E = null; // { list, results, drafts, rid, tableOk }
  var CH = ['I1', 'D1', 'D2', 'D3', 'D4', 'L1', 'L2', 'L3', 'L4'];
  /* CHESS 채점 화면(chess.js buildChessRubricInputs)의 인터뷰 칸과 같은 항목·같은 칸 id. 시험지마다 항목이 다르다 —
     I1·D1 = L V C P / D2 = L V C P RF RC R / D3~L4 = L V C RF RC R (P 없음). */
  var ITEM = {
    L: ['Listening', '청취력', 'chess-speak-listening'], V: ['Vocabulary', '어휘력', 'chess-speak-vocabulary'],
    C: ['Speaking - Complexity', '회화 문장 수준', 'chess-speak-complexity'], P: ['Phonics', '파닉스', 'chess-speak-phonics'],
    RF: ['Reading Fluency', '유창성', 'chess-read-fluency'], RC: ['Reading - Complexity', '문장 수준', 'chess-read-complexity'],
    R: ['Comprehension', '이해력', 'chess-read-comprehension']
  };
  var KEYS = { I1: 'LVCP', D1: 'LVCP', D2: ['L', 'V', 'C', 'P', 'RF', 'RC', 'R'], general: ['L', 'V', 'C', 'RF', 'RC', 'R'] };
  var WT = { 1: '단어 쓰기', 2: '문장 배열', 3: '질문에 답하기', 4: '문단 쓰기', 5: '에세이 쓰기' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function sb() { return window.__ltGetSb && window.__ltGetSb(); }
  var DOW = ['일', '월', '화', '수', '목', '금', '토'];

  function wants(exam) { return CH.indexOf(String(exam || '').toUpperCase()) >= 0; }

  async function load() {
    var s = sb(), P = window.__LT_ENTRY;
    var rs = await s.from('level_test_reservations').select('id,student_name,student_code,school,grade,reserved_date,reserved_time,status,branch_id')
      .eq('branch_id', P.branch).eq('reserved_date', P.date);
    var list = ((rs.data) || []).filter(function (r) { return ['canceled', 'noshow', 'parent_only'].indexOf(r.status) < 0; })
      .sort(function (a, b) { return String(a.reserved_time || '').localeCompare(String(b.reserved_time || '')); });
    var ids = list.map(function (r) { return r.id; });
    var results = {}, drafts = {}, tableOk = true;
    if (ids.length) {
      var q = await s.from('level_test_results').select('id,reservation_id,exam_key').in('reservation_id', ids);
      (q.data || []).forEach(function (x) { results[x.reservation_id] = x; });
      var d = await s.from('lt_interview_drafts').select('*').in('reservation_id', ids);
      if (d.error) tableOk = false; else (d.data || []).forEach(function (x) { drafts[x.reservation_id] = x; });
    }
    E = { list: list, results: results, drafts: drafts, tableOk: tableOk, rid: P.rid };
  }

  function cur() { return E.list.find(function (r) { return r.id === E.rid; }); }
  function draftOf(rid) { return E.drafts[rid] || (E.drafts[rid] = { reservation_id: rid, branch_id: window.__LT_ENTRY.branch, exam_key: '', wtype: null, interview: { speaking: {} } }); }
  function examOf(r) { var d = E.drafts[r.id]; return (d && d.exam_key) || (r.id === window.__LT_ENTRY.rid ? window.__LT_ENTRY.exam : '') || ''; }
  function items(exam) {
    var e = String(exam).toUpperCase(), ks = (e === 'I1' || e === 'D1') ? ['L', 'V', 'C', 'P'] : e === 'D2' ? KEYS.D2 : KEYS.general;
    return ks.map(function (k) { return { key: k, label: ITEM[k][0], desc: ITEM[k][1], id: ITEM[k][2] }; });
  }
  var saveTimer = null;
  function saveDraft(rid, soft) {
    var d = draftOf(rid); if (!E.tableOk) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async function () {
      var row = { reservation_id: rid, branch_id: d.branch_id, exam_key: d.exam_key || null, wtype: d.wtype || null, interview: d.interview, updated_at: new Date().toISOString() };
      var r = await sb().from('lt_interview_drafts').upsert(row);
      var tag = document.getElementById('en-saved'); if (tag) tag.textContent = r.error ? '저장 실패 — 다시 눌러 주세요' : (soft ? '' : '저장했어요');
      if (r.error) console.error('인터뷰 임시 저장 실패', r.error);
    }, soft ? 250 : 0);
  }

  function chipStatus(r) {
    if (E.results[r.id]) return 'g';
    var d = E.drafts[r.id];
    return d && d.interview && d.interview.speaking && Object.keys(d.interview.speaking).length ? 'w' : '';
  }

  function render() {
    var app = document.getElementById('app'), r = cur(); if (!r) return;
    var exam = examOf(r), d = draftOf(r.id), sp = (d.interview && d.interview.speaking) || {};
    var its = exam ? items(exam) : [];
    var chips = E.list.map(function (x) {
      return '<span class="en-chip' + (x.id === E.rid ? ' on' : '') + '" onclick="LTEntry.pick(\'' + x.id + '\')"><i class="en-d ' + chipStatus(x) + '"></i>' + esc(x.student_name) + '</span>';
    }).join('');
    var grade = (window.__LT_ENTRY.grade && x_grade(r.grade)) || r.grade || '';
    var opts = (typeof getExamOptionsByGrade === 'function' ? getExamOptionsByGrade(x_grade(r.grade)) : []).filter(function (o) { return o.value.indexOf('Writing Type') !== 0; });
    var examSel = '<select class="en-sel" onchange="LTEntry.setExam(this.value)"><option value="">시험지 선택</option>' + opts.map(function (o) { return '<option value="' + esc(o.value) + '"' + (o.value === exam ? ' selected' : '') + '>' + esc(o.label) + '</option>'; }).join('') + '</select>';
    var wSel = exam && CH.indexOf(exam) >= 0 ? '<select class="en-sel" onchange="LTEntry.setW(this.value)"><option value="">Writing 유형</option>' + [1, 2, 3, 4, 5].map(function (n) { return '<option value="' + n + '"' + (String(d.wtype) === String(n) ? ' selected' : '') + '>Type' + n + ' · ' + WT[n] + '</option>'; }).join('') + '</select>' : '';
    var rowHtml = function (it) {
        return '<div class="en-row"><div class="en-l">' + esc(it.key) + ' · ' + esc(it.label) + '<small>' + esc(it.desc) + '</small></div><div class="en-ab">' +
          ['A', 'B', 'C', 'D'].map(function (v) { return '<u class="' + (sp[it.key] === v ? 'on' : '') + '" onclick="LTEntry.set(\'' + it.key + '\',\'' + v + '\')">' + v + '</u>'; }).join('') + '</div></div>';
    };
    var isRd = function (it) { return it.key.charAt(0) === 'R'; };
    var rows = !exam ? '<div class="en-empty">위에서 시험지를 먼저 고르세요</div>'
      : (CH.indexOf(exam) < 0 ? '<div class="en-empty">' + esc(exam) + ' 시험지는 인터뷰 단계 없이 바로 채점 화면으로 가요.</div>'
      : '<div class="en-gh">SPEAKING</div>' + its.filter(function (i) { return !isRd(i); }).map(rowHtml).join('') +
        '<div class="en-gh" style="margin-top:14px">READING</div>' + its.filter(isRd).map(rowHtml).join(''));
    var n = its.filter(function (it) { return sp[it.key]; }).length;
    var warn = E.tableOk ? '' : '<div class="en-warn">임시 저장 표가 아직 없어요 — 이 화면에서 입력한 건 저장되지 않아요. sql/lt_interview_drafts.sql 을 한 번 실행해 주세요.</div>';
    app.innerHTML = '<div class="en-wrap"><div class="en-chips">' + chips + '</div>' + warn +
      '<div class="en-who"><b>' + esc(r.student_name) + '</b><span>' + esc([r.grade, r.school].filter(Boolean).join(' · ')) + '</span>' + examSel + wSel + '</div>' +
      '<div class="en-card"><div class="en-steps"><div class="d">유형</div><div class="on">인터뷰</div><div>지필</div><div>Writing</div><div>결과</div></div>' + rows +
      '<div class="en-foot"><span class="en-t">입력한 만큼만 저장돼요' + (its.length ? ' · ' + n + ' / ' + its.length + '칸 입력됨' : '') + ' <b id="en-saved"></b></span>' +
      '<button class="en-b" onclick="LTEntry.save()">저장</button><button class="en-b p" onclick="LTEntry.next()">저장하고 다음 단계 ›</button></div></div></div>';
  }
  function x_grade(g) { g = String(g || '').trim(); return /^중\s*\d/.test(g) ? g.replace(/^중\s*/, '중등') : g; }

  window.LTEntry = {
    wants: wants,
    async open() {
      var app = document.getElementById('app'); app.innerHTML = '<p style="padding:50px;text-align:center;color:#86868b">불러오는 중…</p>';
      try { await load(); } catch (e) { console.error(e); return false; }
      if (!cur()) return false;
      var d = E.drafts[E.rid]; if (!d && window.__LT_ENTRY.exam) { draftOf(E.rid).exam_key = window.__LT_ENTRY.exam; if (window.__LT_ENTRY.wtype) draftOf(E.rid).wtype = parseInt(window.__LT_ENTRY.wtype, 10); }
      render(); return true;
    },
    pick: function (rid) {
      var r = E.list.find(function (x) { return x.id === rid; }); if (!r) return;
      if (E.results[rid]) { location.href = 'index.html?view=' + encodeURIComponent(E.results[rid].id); return; }
      E.rid = rid; render();
    },
    setExam: function (v) { var d = draftOf(E.rid); d.exam_key = v; if (CH.indexOf(v) < 0) d.wtype = null; saveDraft(E.rid, true); render(); },
    setW: function (v) { draftOf(E.rid).wtype = v ? parseInt(v, 10) : null; saveDraft(E.rid, true); },
    set: function (k, v) { var d = draftOf(E.rid); d.interview = d.interview || {}; d.interview.speaking = d.interview.speaking || {}; d.interview.speaking[k] = v; saveDraft(E.rid, true); render(); },
    save: function () { saveDraft(E.rid, false); },
    next: function () {
      var r = cur(), d = draftOf(E.rid), exam = d.exam_key; if (!exam) { alert('시험지를 먼저 골라 주세요.'); return; }
      var its = items(exam), sp = (d.interview && d.interview.speaking) || {}, miss = its.filter(function (it) { return !sp[it.key]; });
      if (miss.length && !confirm('입력하지 않은 인터뷰 ' + miss.length + '칸(' + miss.map(function (m) { return m.key; }).join(', ') + ')은 A로 들어가요. 계속할까요?')) return;
      saveDraft(E.rid, false);
      var P = window.__LT_ENTRY;
      P.rid = r.id; P.code = r.student_code || ''; P.name = r.student_name || ''; P.school = r.school || ''; P.grade = r.grade || ''; P.date = String(r.reserved_date).slice(0, 10); P.exam = exam; P.wtype = d.wtype ? String(d.wtype) : '';
      window.__LT_DRAFT = { speaking: sp };
      renderHome(); window.__ltPrefill && window.__ltPrefill();
      if (typeof goNext === 'function') goNext();
      /* 채점 화면의 인터뷰 칸에 미리 입력한 값을 채운다(입력 안 한 칸은 그 화면 기본값 A 그대로) */
      its.forEach(function (it) { var el = document.getElementById(it.id); if (el && sp[it.key]) el.value = sp[it.key]; });
    }
  };
})();
