/* ============================================================================
   레벨테스트 점수 일괄 업로드 (남동탄 간이 입력 모드 전용 — 응시자 상세의 '점수 일괄 업로드' 버튼)
   - 시험지마다 시트가 따로 든 양식 엑셀을 만들어 주고, 채운 파일을 올리면 미리보기 → 저장.
   - 계산(총점·추천 레벨·result_json 모양)은 leveltest/simple-score.js 의 SSBulk 가 한다.
     화면 입력과 같은 함수를 쓰려고 숨은 iframe 으로 레벨테스트 페이지를 열어 그 함수를 부른다
     (두 곳에 계산을 따로 두면 한쪽만 고쳤을 때 점수가 서로 달라진다).
   - 예약이 있는 학생만 저장한다(회원코드 → 없으면 이름으로 예약을 찾음). 예약이 없거나 동명이인이면 그 줄은 건너뛰고 이유를 보여준다.
   - 시트 이름 = 시험지 이름이라 시트 이름·순서를 바꾸지 말 것. 안내 시트는 읽지 않는다.
   ============================================================================ */
(function () {
  var BR = 'br_namdt';
  var K = { frame: null, defs: null, rows: [], overwrite: false };
  /* 이미 성적이 있는 학생은 기본으로 건너뛴다 — 매주 같은 파일에 새 학생을 덧붙여 올려도 화면에서 고친 점수·레벨이 파일 값으로 되돌아가지 않게. 미리보기 체크박스를 켜야 덮어쓴다 */
  function willSave(r) { return !!r.payload && (!r.over || K.overwrite); }

  function e(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function ck(s) { return String(s || '').trim().toUpperCase(); }

  /* 숨은 레벨테스트 페이지를 열어 SSBulk 를 얻는다 (한 번만) */
  function lt() {
    return new Promise(function (res, rej) {
      if (K.frame && K.frame.contentWindow && K.frame.contentWindow.SSBulk) return res(K.frame.contentWindow);
      var f = document.createElement('iframe');
      f.style.cssText = 'position:fixed;left:-9999px;width:10px;height:10px;border:0';
      f.src = 'leveltest/index.html?branch=' + BR;
      f.onload = function () {
        var w = f.contentWindow;
        var t = 0; (function wait() {
          if (w.SSBulk) { K.frame = f; return res(w); }
          if (++t > 40) return rej(new Error('레벨테스트 모듈을 불러오지 못했어요'));
          setTimeout(wait, 150);
        })();
      };
      document.body.appendChild(f);
    });
  }

  /* ---------- 양식 엑셀 ---------- */
  async function template() {
    if (typeof ExcelJS === 'undefined') { toast('엑셀 도구를 아직 불러오는 중이에요. 잠시 뒤 다시 눌러주세요', 'err'); return; }
    var w = await lt(); var defs = w.SSBulk.sheets();
    var wb = new ExcelJS.Workbook();
    var info = wb.addWorksheet('안내');
    [
      '레벨테스트 점수 일괄 업로드 양식',
      '',
      '1. 시험지마다 시트가 따로 있어요. 학생이 본 시험지 시트에 한 줄씩 적으세요. (시트 이름·순서·맨 윗줄은 바꾸지 마세요)',
      '2. 이름은 꼭 적고, 학교·학년·학부모 연락처로 학생을 확인해요. 같은 이름이 둘 이상이면 연락처(또는 학교·학년)가 맞는 학생으로 찾고, 그래도 못 가리면 그 줄은 건너뛰어요. 연락처는 하이픈 없이 01012345678 로 적어도 010-1234-5678 로 보여요.',
      '3. 예약이 없는 학생은 저장되지 않아요. 레벨테스트 예약을 먼저 등록해 주세요.',
      '4. 점수는 영역별로 적으면 총점은 시스템이 더해요. 만점을 넘으면 저장 전에 알려줘요.',
      '5. 배정 레벨 칸을 비우면 점수에 맞는 추천 레벨이 들어가요. 직접 고르려면 드롭다운에서 선택하세요.',
      '6. 에이스 초5·초6·중1 학생은 보카(맞은 개수)·해석(점수) 칸도 적어요. Voca & Translation 시트는 이 둘만 적어요.',
      '7. 이미 성적이 있는 학생을 다시 올리면 새 점수로 바뀌어요.'
    ].forEach(function (t, i) { var c = info.getCell(i + 1, 1); c.value = t; if (i === 0) c.font = { bold: true, size: 14 }; });
    info.getColumn(1).width = 100;
    defs.forEach(function (d) {
      var ws = wb.addWorksheet(d.name);
      var hdr = ['이름', '학교', '학년', '학부모 연락처'];
      d.areas.forEach(function (a) { hdr.push(a.label + ' (' + a.max + '점)'); });
      if (d.vt) { hdr.push('보카 맞은 개수 (' + d.vocabMax + '개)'); hdr.push('해석 점수 (' + d.transMax + '점)'); }
      if (d.kind !== 'vt') hdr.push('배정 레벨 (비우면 자동)');
      ws.addRow(hdr);
      /* 열 정렬을 머리글 서식보다 먼저 준다 — 나중에 주면 머리글의 줄바꿈이 덮여서 긴 영역 이름이 잘려 보였다 */
      hdr.forEach(function (h, i) { ws.getColumn(i + 1).width = i < 3 ? 14 : (i === 3 ? 18 : Math.max(20, Math.min(34, String(h).length * 1.5))); ws.getColumn(i + 1).alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; });
      var hr = ws.getRow(1); hr.height = 48;
      hr.eachCell(function (c) {
        c.font = { bold: true, color: { argb: 'FF3A3560' } };
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEDE7FF' } };
        c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        c.border = { bottom: { style: 'thin', color: { argb: 'FFB9A8F0' } } };
      });
      ws.views = [{ state: 'frozen', ySplit: 1, xSplit: 1 }];
      for (var r = 2; r <= 101; r++) {
        var c2 = 5;
        ws.getCell(r, 3).dataValidation = { type: 'list', allowBlank: true, formulae: ['"초등1,초등2,초등3,초등4,초등5,초등6,중등1,중등2,중등3"'], showErrorMessage: true, error: '목록에서 골라주세요' };
        /* 01012345678 처럼 하이픈 없이 쳐도 010-1234-5678 로 보이게 한다. 엑셀은 숫자 앞의 0 을 지워 1012345678 로 저장하므로
           표시 형식에서 0 을 다시 붙인다. 이미 하이픈을 넣어 글자로 적은 번호는 그대로 보인다 */
        ws.getCell(r, 4).numFmt = '"0"00-0000-0000';
        d.areas.forEach(function (a) {
          ws.getCell(r, c2).dataValidation = { type: 'decimal', operator: 'between', formula1: [0], formula2: [a.max], allowBlank: true, showErrorMessage: true, errorTitle: '점수 확인', error: '0~' + a.max + ' 사이로 적어주세요' };
          c2++;
        });
        if (d.vt) {
          ws.getCell(r, c2).dataValidation = { type: 'decimal', operator: 'between', formula1: [0], formula2: [d.vocabMax], allowBlank: true, showErrorMessage: true, error: '0~' + d.vocabMax + ' 사이로 적어주세요' }; c2++;
          ws.getCell(r, c2).dataValidation = { type: 'decimal', operator: 'between', formula1: [0], formula2: [d.transMax], allowBlank: true, showErrorMessage: true, error: '0~' + d.transMax + ' 사이로 적어주세요' }; c2++;
        }
        if (d.kind !== 'vt' && d.levels.length) {
          ws.getCell(r, c2).dataValidation = { type: 'list', allowBlank: true, formulae: ['"' + d.levels.join(',') + '"'], showErrorMessage: true, error: '목록에서 골라주세요' };
        }
      }
    });
    var buf = await wb.xlsx.writeBuffer();
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    a.download = '레벨테스트_점수입력_양식.xlsx'; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }

  /* ---------- 올린 파일 읽기 ---------- */
  function cellVal(c) {
    var v = c && c.value; if (v == null) return '';
    if (typeof v === 'object') { if (v.result != null) return v.result; if (v.text != null) return v.text; if (v.richText) return v.richText.map(function (x) { return x.text; }).join(''); }
    return v;
  }
  function numOrNull(v) { if (v === '' || v == null) return null; var n = Number(String(v).replace(/[^\d.\-]/g, '')); return isNaN(n) ? NaN : n; }

  /* 예약 찾기 — 회원코드 없이 이름 + 연락처(있으면 가장 정확) / 학교·학년으로 같은 학생인지 가린다.
     엑셀에 적은 정보가 예약과 어긋나면 이름만 믿고 아무 학생에게 붙이지 않고 그 줄을 건너뛴다(성적이 엉뚱한 학생에게 가는 것보다 낫다). */
  function findReservation(name, school, grade, phone) {
    var nm = function (x) { return String(x || '').replace(/\s/g, ''); };
    var list = reservations.filter(function (r) { return r.branch_id === BR && nm(r.student_name) === nm(name); });
    if (!list.length) return { err: '예약이 없어요 (이름: ' + name + ')' };
    var keys = phoneKeys(phone);
    if (String(phone).trim() && !keys.length) return { err: '연락처 형식을 읽을 수 없어요 (' + phone + ')' };
    var cand = list;
    if (keys.length) {
      cand = cand.filter(function (r) { return phoneKeys(r.parent_phone).some(function (k) { return keys.indexOf(k) >= 0; }); });
      if (!cand.length) return { err: '이름은 있는데 연락처가 예약과 달라요 (' + name + ')' };
    }
    if (school) { var sk = jhSchoolKey(school); cand = cand.filter(function (r) { return jhSchoolKey(r.school) === sk; }); if (!cand.length) return { err: '이름은 있는데 학교가 예약과 달라요 (' + name + ' · ' + school + ')' }; }
    if (grade) { var gk = jhGradeKey(grade); cand = cand.filter(function (r) { return jhGradeKey(r.grade) === gk; }); if (!cand.length) return { err: '이름은 있는데 학년이 예약과 달라요 (' + name + ' · ' + grade + ')' }; }
    /* 남은 예약이 서로 다른 학생인지(같은 학생의 재시험 예약인지)는 연락처 → 학교·학년 순으로 본다 */
    var sig = {};
    cand.forEach(function (r) { var pk = phoneKeys(r.parent_phone)[0]; sig[pk || (jhSchoolKey(r.school) + '|' + jhGradeKey(r.grade))] = 1; });
    if (Object.keys(sig).length > 1) return { err: '같은 이름이 여러 명이에요 — 학교·학년이나 연락처를 적어주세요 (' + name + ')' };
    return pickLatest(cand);
  }
  function pickLatest(arr) { return { r: arr.slice().sort(function (a, b) { return String(b.reserved_date).localeCompare(String(a.reserved_date)); })[0] }; }

  async function readFile(file) {
    var w = await lt(); var defs = w.SSBulk.sheets();
    var wb = new ExcelJS.Workbook(); await wb.xlsx.load(await file.arrayBuffer());
    var rows = [];
    wb.worksheets.forEach(function (ws) {
      var d = defs.find(function (x) { return x.name === ws.name; });
      if (!d) { if (ws.name !== '안내') rows.push({ sheet: ws.name, line: 0, err: '알 수 없는 시트라 건너뜀' }); return; }
      ws.eachRow(function (row, n) {
        if (n === 1) return;
        var name = String(cellVal(row.getCell(1))).trim();
        var school = String(cellVal(row.getCell(2))).trim();
        var grade = String(cellVal(row.getCell(3))).trim();
        var rawPh = cellVal(row.getCell(4));
        /* 숫자로 적힌 번호는 앞의 0 이 이미 지워져 있다(1012345678) — phoneKeys 가 0 을 되붙인다 */
        var phone = typeof rawPh === 'number' ? String(rawPh) : String(rawPh).trim();
        var vals = []; var c = 5, i;
        var raw = [];
        for (i = 0; i < d.areas.length; i++) { raw.push(cellVal(row.getCell(c))); vals.push(numOrNull(raw[raw.length - 1])); c++; }
        var vc = null, ts = null;
        if (d.vt) { var rv = cellVal(row.getCell(c)); vc = numOrNull(rv); raw.push(rv); c++; var rt = cellVal(row.getCell(c)); ts = numOrNull(rt); raw.push(rt); c++; }
        var level = d.kind === 'vt' ? '' : String(cellVal(row.getCell(c))).trim();
        var any = name || school || grade || phone || raw.some(function (x) { return x !== '' && x != null; }) || level;
        if (!any) return;
        var out = { sheet: d.name, line: n, name: name, vals: vals, vc: vc, ts: ts, level: level };
        if (!name) { out.err = '이름이 비었어요'; rows.push(out); return; }
        if (vals.concat([vc, ts]).some(function (x) { return typeof x === 'number' && isNaN(x); })) { out.err = '숫자가 아닌 점수가 있어요'; rows.push(out); return; }
        var m = findReservation(name, school, grade, phone);
        if (m.err) { out.err = m.err; rows.push(out); return; }
        var r = m.r; out.res = r; out.name = name || r.student_name;
        var b = w.SSBulk.build(d.name, { memberCode: r.student_code || '', name: r.student_name, school: r.school || '', grade: r.grade || '', testDate: String(r.reserved_date || '').slice(0, 10) }, { areas: vals, vc: vc, ts: ts, level: level });
        if (b.err) { out.err = b.err; rows.push(out); return; }
        out.payload = b.payload; out.total = b.total; out.levelOut = b.level; out.over = !!ltResults[r.id];
        rows.push(out);
      });
    });
    /* 같은 학생(같은 예약)이 파일에 두 번 나오면 먼저 나온 줄만 저장한다 — 둘 다 저장하면
       아직 성적이 없는 학생은 성적 줄이 두 개 새로 생긴다(저장 도중엔 ltResults 가 갱신되지 않음) */
    var seen = {};
    rows.forEach(function (r) {
      if (!r.payload || !r.res) return;
      if (seen[r.res.id]) { r.err = '같은 학생이 위에 이미 있어요 (' + seen[r.res.id] + ') — 이 줄은 건너뜀'; r.payload = null; r.total = null; r.levelOut = ''; return; }
      seen[r.res.id] = r.sheet + ' ' + r.line + '행';
    });
    return rows;
  }

  /* ---------- 화면 ---------- */
  function modal(html) {
    var o = document.getElementById('ltBulkOv');
    if (!o) { o = document.createElement('div'); o.id = 'ltBulkOv'; o.style.cssText = 'position:fixed;inset:0;z-index:9000;background:rgba(40,30,80,.38);display:flex;align-items:center;justify-content:center;padding:16px'; document.body.appendChild(o); }
    o.innerHTML = '<div style="background:#fff;border-radius:18px;max-width:900px;width:100%;max-height:88vh;overflow:auto;padding:24px 28px;box-shadow:0 12px 40px rgba(60,40,140,.25)">' + html + '</div>';
  }
  function close() { var o = document.getElementById('ltBulkOv'); if (o) o.remove(); }
  var BTN = 'border:none;border-radius:10px;padding:10px 18px;font-weight:700;cursor:pointer;font-size:14px;';

  function open() {
    modal('<div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0">점수 일괄 업로드</h3><button onclick="ltBulkClose()" style="' + BTN + 'background:#f3f0fb;color:#6a4fc7">닫기</button></div>' +
      '<p style="color:#6b668c;line-height:1.7;margin:14px 0">시험지별 시트가 든 양식을 받아 점수를 적고 다시 올려주세요. 예약이 있는 학생만 저장돼요.</p>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap"><button onclick="ltBulkTemplate()" style="' + BTN + 'background:#f1ecff;color:#6a4fc7">1. 양식 엑셀 받기</button>' +
      '<button onclick="document.getElementById(\'ltBulkFile\').click()" style="' + BTN + 'background:#6a4fc7;color:#fff">2. 채운 엑셀 올리기</button>' +
      '<input id="ltBulkFile" type="file" accept=".xlsx" style="display:none" onchange="ltBulkPick(this)"></div><div id="ltBulkMsg" style="margin-top:14px;color:#8a85ad"></div>');
  }

  async function pick(inp) {
    var f = inp.files && inp.files[0]; if (!f) return;
    var msg = document.getElementById('ltBulkMsg'); if (msg) msg.textContent = '읽는 중…';
    K.overwrite = false;
    try { K.rows = await readFile(f); } catch (er) { console.error(er); if (msg) msg.textContent = '파일을 읽지 못했어요: ' + (er.message || er); return; }
    preview();
  }

  function preview() {
    var ok = K.rows.filter(willSave), bad = K.rows.filter(function (r) { return !r.payload; }), skip = K.rows.filter(function (r) { return r.payload && !willSave(r); });
    var h = '<div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0">미리보기</h3><button onclick="ltBulkClose()" style="' + BTN + 'background:#f3f0fb;color:#6a4fc7">닫기</button></div>' +
      '<p style="margin:12px 0;color:#3a3560">저장 가능 <b style="color:#2fa878">' + ok.length + '명</b>' + (skip.length ? ' · 이미 성적 있음 <b style="color:#8a85ad">' + skip.length + '명</b>' : '') + (bad.length ? ' · 오류 <b style="color:#d0506a">' + bad.length + '줄</b>' : '') + '</p>' +
      (K.rows.some(function (r) { return r.over; }) ? '<label style="display:block;margin:0 0 12px;padding:10px 14px;background:#faf8ff;border-radius:10px;color:#3a3560;font-size:14px"><input type="checkbox" ' + (K.overwrite ? 'checked ' : '') + 'onchange="ltBulkOver(this.checked)"> 이미 성적이 있는 학생도 파일 값으로 덮어쓰기 <span style="color:#8a85ad">(꺼두면 새 학생만 저장 — 화면에서 고친 점수가 유지돼요)</span></label>' : '');
    h += '<table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr style="background:#f6f3ff"><th style="padding:8px">시트</th><th>학생</th><th>예약일</th><th>점수</th><th>총점</th><th>레벨</th><th>상태</th></tr></thead><tbody>';
    K.rows.forEach(function (r) {
      var sc = r.payload ? (r.payload.result_json.simpleAreas || []).map(function (a) { return e(a.score); }).join(' / ') +
        (r.payload.result_json.simpleVT ? ' · 보카 ' + e(r.payload.result_json.simpleVT.vocabCorrect) + '개 · 해석 ' + e(r.payload.result_json.simpleVT.transScore) + '점' : '') : '';
      h += '<tr style="border-bottom:1px solid #efebfa;text-align:center"><td style="padding:7px">' + e(r.sheet) + (r.line ? ' <span style="color:#aaa">' + r.line + '행</span>' : '') + '</td><td>' + e(r.name || '') + '</td>' +
        '<td>' + e(r.res ? String(r.res.reserved_date).slice(5, 10) : '') + '</td><td>' + sc + '</td><td>' + (r.total != null ? e(r.total) : '') + '</td><td>' + e(r.levelOut || '') + '</td>' +
        '<td style="text-align:left;' + (r.err ? 'color:#d0506a' : (r.over && !K.overwrite ? 'color:#8a85ad' : 'color:#2fa878')) + '">' + (r.err ? e(r.err) : (r.over ? (K.overwrite ? '저장 (기존 성적 덮어씀)' : '이미 성적 있음 — 건너뜀') : '저장')) + '</td></tr>';
    });
    h += '</tbody></table><div style="margin-top:18px;display:flex;gap:10px"><button ' + (ok.length ? '' : 'disabled ') + 'onclick="ltBulkSave()" style="' + BTN + 'background:#2fa878;color:#fff;' + (ok.length ? '' : 'opacity:.4;') + '">' + ok.length + '명 저장</button><button onclick="ltBulkOpen()" style="' + BTN + 'background:#f3f0fb;color:#6a4fc7">다른 파일</button></div>';
    modal(h);
  }

  async function save() {
    var ok = K.rows.filter(willSave);
    var done = 0, fail = [];
    modal('<p id="ltBulkProg" style="padding:30px;text-align:center;color:#6a4fc7;font-weight:700">저장 중…</p>');
    initSupabase();
    for (var i = 0; i < ok.length; i++) {
      var r = ok[i], rs = r.res, pl = r.payload;
      document.getElementById('ltBulkProg').textContent = '저장 중… ' + (i + 1) + ' / ' + ok.length;
      var row = {
        reservation_id: rs.id, branch_id: rs.branch_id, student_code: rs.student_code || null, student_name: rs.student_name || null,
        school: rs.school || null, grade: rs.grade || null, test_date: String(rs.reserved_date || '').slice(0, 10) || null,
        exam_key: pl.exam_key, exam_title: pl.exam_title, report_type: pl.report_type,
        assigned_level: pl.assigned_level, total_score: pl.total_score, result_json: pl.result_json
      };
      try {
        var old = ltResults[rs.id];
        var q = old ? await sb.from('level_test_results').update(row).eq('id', old.id).select() : await sb.from('level_test_results').insert(row).select();
        if (q.error) throw q.error;
        var u = await sb.from('level_test_reservations').update({ status: 'attended', test_level: pl.assigned_level, test_score: pl.total_score }).eq('id', rs.id);
        if (u.error) throw u.error;
        done++;
      } catch (er) { console.error(er); fail.push(r.name + ' (' + (er.message || er) + ')'); }
    }
    await ensureReservations();
    if (typeof state !== 'undefined' && state.view === 'wonmu') renderWonmuBody();
    modal('<h3 style="margin:0 0 12px">저장 결과</h3><p style="color:#3a3560;line-height:1.8">저장 <b style="color:#2fa878">' + done + '명</b>' + (fail.length ? ' · 실패 <b style="color:#d0506a">' + fail.length + '명</b><br>' + fail.map(e).join('<br>') : '') + '</p>' +
      '<button onclick="ltBulkClose()" style="' + BTN + 'background:#6a4fc7;color:#fff;margin-top:12px">닫기</button>');
  }

  window.ltBulkOpen = open; window.ltBulkClose = close; window.ltBulkTemplate = template; window.ltBulkPick = pick; window.ltBulkSave = save; window.ltBulkOver = function (v) { K.overwrite = !!v; preview(); };
  window.__ltBulk = { readFile: readFile };
})();
