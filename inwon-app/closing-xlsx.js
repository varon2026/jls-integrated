/* ============================================================================
   인원마감표 엑셀 만들기 (ExcelJS)
   ----------------------------------------------------------------------------
   예전엔 화면 표를 SheetJS 의 table_to_sheet 로 그대로 옮겼다. 그러면 색·정렬이 하나도 없고,
   '2.6%' 같은 글자가 0.026 이라는 소수로 바뀌어 받는 사람이 읽기 힘들었다(2026-12-02 운영자 지적).
   그래서 이렇게 바꿨다.
     · 모든 칸 가운데 정렬, 머리글·합계 줄에 색(파스텔)
     · 퇴원율은 숫자로 넣고 '0.0%' 모양을 붙인다 → 엑셀에서 2.6% 로 보이고 계산에도 쓸 수 있다
     · 맨 밑 합계가 선생님(줄) 합을 세로로 더한 값과 다르면 그 칸을 붉게 칠하고 '검산' 시트에 적는다
   화면 표(DOM)를 읽는 일은 inwon-app/app.js 의 closingRead 가 하고, 여기는 읽은 자료(d)로
   엑셀만 만든다 — 브라우저 없이 node 에서도 돌려 볼 수 있게 ExcelJS 를 인자로 받는다.
   ============================================================================ */
function closingBuildWorkbook(ExcelJS, d){
  const wb = new ExcelJS.Workbook();
  closingFillWorkbook(wb, d, '인원마감표', '검산');
  return wb;
}
/* 시트 하나(+검산 시트)를 이미 있는 통합문서에 붙인다 — 기간별 엑셀이 분원·학기마다 강사별 표를 붙일 때도 쓴다 */
function closingFillWorkbook(wb, d, wsName, checkName, navN){
  const ws = wb.addWorksheet(wsName, { views:[{ showGridLines:false }] });
  /* navN — 제목 줄 오른쪽 끝에 바로가기 칸(◀ 목차 · 이전 · 다음)을 남겨 둘 개수. 기간별 엑셀이 시트가 많아져서 넣었다. 0이면 예전 그대로. */
  const NAV = navN || 0, W = Math.max(d.ncols, 8);
  ws._navCol = W - NAV + 1;
  const C = { ink:'FF2A2440', head:'FFE9E1FA', headB:'FFF1EBFC', headTerm:'FFDCEBFA', cur:'FFEFEAFB', curBody:'FFF8F6FD',
              main:'FFF3EEFD', chess:'FFEAF3FC', ace:'FFE8F5EE',
              footMain:'FFD9CCF5', footChess:'FFC9DFF5', footAce:'FFC6E8D6', warn:'FFFFD6D6', move:'FFFFE4A3', line:'FFD6CCEF' };
  const thin = { style:'thin', color:{ argb:C.line } };
  const border = { top:thin, left:thin, bottom:thin, right:thin };
  const R0 = d.check && d.check.applicable ? 4 : 3;         // 표가 시작하는 엑셀 줄 (위에 제목·검산 줄)
  const ncols = d.ncols;

  /* 제목 줄 */
  ws.mergeCells(1, 1, 1, W - NAV);
  const t = ws.getCell(1, 1); t.value = d.title;
  t.font = { bold:true, size:15, color:{ argb:'FF4B3A8F' } }; t.alignment = { horizontal:'left', vertical:'middle' };
  ws.getRow(1).height = 28;
  if(d.check && d.check.applicable){
    const n = d.check.items.length;
    ws.mergeCells(2, 1, 2, Math.max(ncols, 8));
    const k = ws.getCell(2, 1);
    k.value = n ? ('⚠ 검산: 줄을 세로로 더한 값이 맨 밑 합계와 다른 칸이 ' + n + '개 있습니다 — 붉게 칠했고 \'검산\' 시트에 적었습니다')
                : '✔ 검산: 줄을 세로로 더한 값이 맨 밑 합계와 모두 일치합니다';
    k.font = { bold:true, size:11, color:{ argb: n ? 'FFB42318' : 'FF1E7B4F' } };
    k.alignment = { horizontal:'left', vertical:'middle' };
    ws.getRow(2).height = 22;
  }

  /* 머리글의 월 칸 색을 번갈아 */
  const monthIdx = new Map(); let mi = 0;
  (d.colTop || []).forEach(tx=>{ if(tx && /월$/.test(tx) && !monthIdx.has(tx)) monthIdx.set(tx, mi++); });
  const headFill = (c)=>{
    const top = (d.colTop||[])[c] || '', sub = (d.colSub||[])[c] || '';
    if(sub === '현재') return C.cur;
    if(/^학기 ?계/.test(top)) return C.headTerm;
    if(monthIdx.has(top)) return (monthIdx.get(top) % 2) ? C.headB : C.head;
    return C.head;
  };
  const warnKey = new Set((d.check && d.check.items || []).map(x=>x.r+','+x.c));

  d.rows.forEach((row, r)=>{
    const er = R0 + r;
    ws.getRow(er).height = row.kind === 'head' ? 22 : 20;
    row.cells.forEach(cl=>{
      const top = er, left = cl.c + 1, bottom = er + cl.rs - 1, right = cl.c + cl.cs;
      if(cl.rs > 1 || cl.cs > 1) ws.mergeCells(top, left, bottom, right);
      const cell = ws.getCell(top, left);
      /* 값 — 퍼센트는 숫자 + 0.0% 모양, 정수는 숫자, 나머지는 글자 */
      const tx = String(cl.text || '').replace(/\s*\*$/, '').trim();
      let isDash = false;
      if(/^-?\d+(\.\d+)?%$/.test(tx)){ cell.value = parseFloat(tx) / 100; cell.numFmt = '0.0%'; }
      else if(/^-?\d+$/.test(tx) && row.kind !== 'head' && cl.c >= (d.labelCols || 2)){ cell.value = parseInt(tx, 10); cell.numFmt = '0'; }
      else if(tx === '-'){ cell.value = '-'; isDash = true; }
      else cell.value = tx;
      if(cl.title) cell.note = cl.title;                       // 담임 변경·반이동 설명 (화면의 말풍선)

      /* 색·글자 */
      let fill = null, bold = false, color = C.ink, size = 10;
      const sub = (d.colSub || [])[cl.c] || '';
      if(row.kind === 'head'){ fill = headFill(cl.c); bold = true; color = sub === '현재' ? 'FF7A5BE0' : 'FF4B3A8F'; }
      else if(row.kind === 'main'){ if(d.hasCA){ fill = C.main; bold = true; } else if(cl.c < (d.labelCols||2)) bold = true; }
      else if(row.kind === 'ca'){ fill = row.label === 'CHESS' ? C.chess : C.ace; }
      else if(row.kind === 'footMain'){ fill = C.footMain; bold = true; }
      else if(row.kind === 'footCA'){ fill = row.label === 'CHESS' ? C.footChess : C.footAce; bold = true; }
      if(row.kind !== 'head' && sub === '현재'){ if(!fill) fill = C.curBody; bold = true; color = 'FF7A5BE0'; }
      if(row.kind !== 'head' && cl.moved) fill = C.move;                      // 반이동·담임 변경으로 바뀐 칸(화면의 노란 칸)
      if(warnKey.has((r)+','+cl.c)){ fill = C.warn; bold = true; color = 'FFB42318'; }   // 검산에서 어긋난 칸
      if(isDash) color = 'FFA09AB8';
      cell.font = { name:'Malgun Gothic', size, bold, color:{ argb:color } };
      cell.alignment = { horizontal:'center', vertical:'middle', wrapText: row.kind === 'head' };
      if(fill) cell.fill = { type:'pattern', pattern:'solid', fgColor:{ argb:fill } };
      /* 병합 영역의 나머지 칸도 같은 테두리·색을 입힌다 */
      for(let rr = top; rr <= bottom; rr++) for(let cc = left; cc <= right; cc++){
        const x = ws.getCell(rr, cc); x.border = border;
        if(!(rr === top && cc === left)){ if(fill) x.fill = { type:'pattern', pattern:'solid', fgColor:{ argb:fill } }; }
      }
    });
  });

  /* 열 너비 */
  for(let c = 0; c < ncols; c++){
    const sub = (d.colSub || [])[c] || '';
    ws.getColumn(c + 1).width = c === 0 ? 5 : (c === 1 ? 17 : (sub === '구분' ? 9 : (/율$/.test(sub) ? 11 : 8)));
  }
  /* 첫 칸들(번호·이름·구분)과 머리글 줄 고정 */
  const headCount = d.rows.filter(x=>x.kind==='head').length;
  ws.views = [{ state:'frozen', xSplit: d.labelCols || 2, ySplit: R0 - 1 + headCount, showGridLines:false }];
  ws.pageSetup = { orientation:'landscape', fitToPage:true, fitToWidth:1, fitToHeight:0, paperSize:9 };

  /* 표 아래 풀이 */
  let nr = R0 + d.rows.length + 1;
  (d.notes || []).forEach(line=>{
    ws.mergeCells(nr, 1, nr, Math.max(ncols, 8));
    const x = ws.getCell(nr, 1); x.value = line; x.font = { size:9, color:{ argb:'FF6B6385' } };
    x.alignment = { horizontal:'left', vertical:'middle', wrapText:true }; nr++;
  });

  /* 검산 시트 */
  if(d.check && d.check.applicable){
    const s = wb.addWorksheet(checkName || '검산', { views:[{ showGridLines:false }] });
    s.getColumn(1).width = 12; s.getColumn(2).width = 10; s.getColumn(3).width = 12; s.getColumn(4).width = 16; s.getColumn(5).width = 16; s.getColumn(6).width = 10;
    s.mergeCells(1, 1, 1, 6);
    const h = s.getCell(1, 1); h.value = '검산 — 줄을 세로로 더한 값 vs 맨 밑 합계'; h.font = { bold:true, size:14, color:{ argb:'FF4B3A8F' } };
    s.mergeCells(2, 1, 2, 6);
    const e = s.getCell(2, 1);
    e.value = '월초·신규·전입·퇴원·전출·현재 칸을 위에서 아래로 더해(강사별은 선생님 줄, 레벨별·학년별은 그 줄) 맨 밑 합계와 비교합니다. 퇴원율은 더할 수 없어서 뺍니다.';
    e.font = { size:10, color:{ argb:'FF6B6385' } }; e.alignment = { wrapText:true, vertical:'middle' }; s.getRow(2).height = 32;
    const heads = ['구분','월','항목','줄을 세로로 더한 값','맨 밑 합계','차이'];
    heads.forEach((tx,i)=>{ const x = s.getCell(4, i + 1); x.value = tx; x.font = { bold:true, color:{ argb:'FF4B3A8F' } };
      x.fill = { type:'pattern', pattern:'solid', fgColor:{ argb:C.head } }; x.alignment = { horizontal:'center', vertical:'middle', wrapText:true }; x.border = border; });
    s.getRow(4).height = 30;
    const items = d.check.items;
    if(!items.length){
      s.mergeCells(5, 1, 5, 6);
      const x = s.getCell(5, 1); x.value = '✔ 모두 일치합니다 (어긋난 칸 없음)'; x.font = { bold:true, color:{ argb:'FF1E7B4F' } };
      x.alignment = { horizontal:'center', vertical:'middle' }; x.border = border; s.getRow(5).height = 24;
    } else items.forEach((it, i)=>{
      [it.part, it.month || '', it.item, it.sum, it.total, it.total - it.sum].forEach((v, k)=>{
        const x = s.getCell(5 + i, k + 1); x.value = v; x.alignment = { horizontal:'center', vertical:'middle' }; x.border = border;
        x.font = { color:{ argb: k === 5 ? 'FFB42318' : C.ink }, bold: k === 5 };
      });
    });
  }
  return ws;
}

/* ============================================================================
   기간별 인원마감표 엑셀 (2026-12-14 — 본사에 1년치를 학기별로 제출)
   학기마다 시트 한 장. 분원마다 CHESS · ACE · 합계 세 줄.
   · 전 학기 마감 ↔ 이번 학기 시작이 다르면 이번 시트의 '시작' 칸과 '전 학기 마감' 칸을 붉게 + 사유 칸에 이유,
     전 학기 시트의 '마감' 칸도 붉게 + 메모(다음 학기 시작 인원과 이유).
   · 맨 앞 '불일치 요약' 시트에 어긋난 곳만 모아 보여준다.
   자료(d)는 inwon-app/app.js 의 closingYearCollect 가 만든다 — 브라우저 없이 node 에서도 돌려 볼 수 있게 ExcelJS 를 인자로 받는다.
   ============================================================================ */
function closingYearBuildWorkbook(ExcelJS, d){
  const wb = new ExcelJS.Workbook();
  const C = { ink:'FF2A2440', head:'FFE9E1FA', chess:'FFEAF3FC', ace:'FFE8F5EE', all:'FFF3EEFD', brName:'FFF8F6FD',
              tot:'FFD9CCF5', warn:'FFFFD6D6', warnTx:'FFB42318', line:'FFD6CCEF' };
  const thin = { style:'thin', color:{ argb:C.line } };
  const border = { top:thin, left:thin, bottom:thin, right:thin };
  const fillOf = argb => ({ type:'pattern', pattern:'solid', fgColor:{ argb } });
  const DIVS = ['CHESS','ACE','합계'];
  const divFill = dv => dv === 'CHESS' ? C.chess : dv === 'ACE' ? C.ace : C.all;
  const style = (cell, o)=>{
    o = o || {};
    cell.font = { name:'Malgun Gothic', size:o.size||10, bold:!!o.bold, color:{ argb:o.color||C.ink } };
    cell.alignment = { horizontal:o.left?'left':'center', vertical:'middle', wrapText:!!o.wrap };
    if(o.fill) cell.fill = fillOf(o.fill);
    cell.border = border;
  };
  const safeName = (n, used)=>{ let s = String(n||'학기').replace(/[\\\/\?\*\[\]:]/g,' ').slice(0,28); let k = s, i = 2; while(used.has(k)){ k = s.slice(0,26)+'_'+i++; } used.add(k); return k; };
  const used = new Set(['불일치 요약', '목차']);
  /* 목차 시트 — 시트가 수십 장이라 아래 탭을 일일이 못 찾는다(운영자 지적). 맨 앞에 두고 모든 시트에 ◀ 목차 · 이전 · 다음 링크를 단다. */
  const toc = wb.addWorksheet('목차', { views:[{ showGridLines:false }] });
  const nav = [];   // 목차에서 갈 수 있는 시트(순서대로) — 이전·다음 링크가 이 순서를 따른다
  const semSheet = new Map(), detSheet = new Map(), chkSheets = [];

  /* 불일치 요약 시트 — 자료를 다 훑은 뒤 채우려고 먼저 만들어 둔다 */
  const sum = wb.addWorksheet('불일치 요약', { views:[{ showGridLines:false }] });
  const bad = [];
  nav.push({ name:'불일치 요약', ws:sum, navCol:5 });

  const HEAD = ['분원','구분','학기초\n(시작 인원)','신규','전입','퇴원','전출','학기말\n(마감 인원)','학기\n퇴원율','전 학기\n마감 인원','차이\n(시작−마감)','사유 (전 학기 마감 ≠ 이번 학기 시작)'];
  const NC = HEAD.length;
  d.sems.forEach(S=>{
    const nmS = safeName(S.name, used); semSheet.set(S, nmS);
    const ws = wb.addWorksheet(nmS, { views:[{ showGridLines:false }] });
    ws._navCol = NC - 2; nav.push({ name:nmS, ws });
    ws.mergeCells(1, 1, 1, NC - 3);
    const t = ws.getCell(1, 1); t.value = d.title + ' — ' + S.name + (S.inProgress ? ' (진행 중 · 학기말은 현재 기준)' : '');
    t.font = { bold:true, size:14, color:{ argb:'FF4B3A8F' } }; t.alignment = { horizontal:'left', vertical:'middle' }; ws.getRow(1).height = 28;
    ws.mergeCells(2, 1, 2, NC);
    const sub = ws.getCell(2, 1);
    sub.value = '학기초 = 학기 첫날 재원 · 학기말 = 학기초 + 신규 + 전입 − 퇴원 − 전출 · 붉은 칸 = 전 학기 마감과 이번 학기 시작이 다른 곳(사유 칸 참고)';
    sub.font = { size:9, color:{ argb:'FF6B6385' } }; sub.alignment = { horizontal:'left', vertical:'middle' };
    HEAD.forEach((h,i)=>{ const c = ws.getCell(4, i+1); c.value = h; style(c, { bold:true, fill:C.head, color:'FF4B3A8F', wrap:true }); });
    ws.getRow(4).height = 36;
    let r = 5;
    const writeBlock = (key, label, st, isTotal)=>{
      DIVS.forEach((dv, di)=>{
        const o = st[dv], row = r + di, cmp = S.cmp && S.cmp.get(key + '|' + dv), nxt = S.next && S.next.get(key + '|' + dv);
        const bg = isTotal ? C.tot : divFill(dv);
        const vals = [di === 0 ? label : null, dv, o.start, o.add, o.ti, o.wd, o.tr, o.end, (o.rate||0)/100,
                      cmp ? cmp.prevEnd : null, cmp ? cmp.diff : null, cmp ? cmp.reason : null];
        vals.forEach((v,i)=>{
          const c = ws.getCell(row, i+1); c.value = v;
          const mis = !!(cmp && cmp.diff && (i === 2 || i === 9 || i === 10 || i === 11)) || !!(nxt && i === 7);
          style(c, { fill: mis ? C.warn : (i === 0 ? C.brName : bg), bold: i === 0 || i === 1 || i === 2 || i === 7 || isTotal, color: mis ? C.warnTx : C.ink, left: i === 11, wrap: i === 11, size: i === 11 ? 9 : 10 });
          if(i === 8) c.numFmt = '0.0%';
          else if(i >= 2 && i <= 10 && v != null) c.numFmt = i === 10 ? '+0;-0;0' : '0';
        });
        if(nxt) ws.getCell(row, 8).note = '다음 학기(' + nxt.semName + ') 시작 인원 ' + nxt.start + '명 (차이 ' + (nxt.diff>0?'+':'') + nxt.diff + ')\n' + nxt.reason;
        if(cmp && cmp.diff) bad.push({ sem:S.name, branch:label, div:dv, prevEnd:cmp.prevEnd, start:o.start, diff:cmp.diff, reason:cmp.reason });
        ws.getRow(row).height = Math.max(20, Math.ceil(((cmp && cmp.reason) ? cmp.reason.length : 0) / 62) * 13 + 7);
      });
      ws.mergeCells(r, 1, r + 2, 1);
      r += 3;
    };
    S.blocks.forEach(b=> writeBlock(b.branchId, b.branch, b.st, false));
    if(S.total) writeBlock('ALL', '전 분원 합계', S.total, true);
    [14,9,11,8,8,8,8,11,9,11,11,64].forEach((w,i)=> ws.getColumn(i+1).width = w);
    ws.views = [{ state:'frozen', xSplit:2, ySplit:4, showGridLines:false }];
    ws.pageSetup = { orientation:'landscape', fitToPage:true, fitToWidth:1, fitToHeight:0, paperSize:9 };
  });

  /* 강사별 월별 상세 — 분원·학기마다 시트 한 장(강사별 인원마감표 엑셀과 같은 모양). 검산이 어긋난 시트만 검산 시트를 따로 붙인다 */
  d.sems.forEach(S=> (S.details||[]).forEach(x=>{
    const nm = safeName((x.branch||'분원').replace(/분원$/,'') + '_' + S.name, used);
    const bad2 = x.d.check && x.d.check.applicable && x.d.check.items.length;
    const ckNm = bad2 ? safeName('검산_' + nm, used) : '__skip__';
    const wsD = closingFillWorkbook(wb, x.d, nm, ckNm, 3);
    nav.push({ name:nm, ws:wsD });
    if(!detSheet.has(x.branch)) detSheet.set(x.branch, new Map());
    detSheet.get(x.branch).set(S.name, nm);
    if(!bad2){ const sk = wb.getWorksheet('__skip__'); if(sk) wb.removeWorksheet(sk.id); }
    else chkSheets.push(wb.getWorksheet(ckNm));
  }));

  /* 요약 시트 */
  sum.mergeCells(1, 1, 1, 4);
  const h = sum.getCell(1, 1); h.value = d.title + ' — 전 학기 마감 ≠ 이번 학기 시작';
  h.font = { bold:true, size:14, color:{ argb:'FF4B3A8F' } }; h.alignment = { horizontal:'left', vertical:'middle' }; sum.getRow(1).height = 28;
  sum.mergeCells(2, 1, 2, 7);
  const e = sum.getCell(2, 1);
  e.value = bad.length ? ('어긋난 곳 ' + bad.length + '건 — 사유는 학생 명단을 맞춰 본 결과입니다(CHESS→ACE 이관이면 CHESS −n, ACE +n 이 같이 나옵니다). \'집계 기준 차이\'는 명단으로 설명되지 않은 몫입니다.')
                  : '✔ 모든 학기 전환에서 전 학기 마감 인원과 이번 학기 시작 인원이 일치합니다';
  e.font = { size:10, bold:true, color:{ argb: bad.length ? C.warnTx : 'FF1E7B4F' } }; e.alignment = { wrapText:true, vertical:'middle' }; sum.getRow(2).height = 34;
  ['학기','분원','구분','전 학기 마감','이번 학기 시작','차이','사유'].forEach((x,i)=>{ const c = sum.getCell(4, i+1); c.value = x; style(c, { bold:true, fill:C.head, color:'FF4B3A8F' }); });
  bad.forEach((b,i)=>{
    [b.sem, b.branch, b.div, b.prevEnd, b.start, b.diff, b.reason].forEach((v,k)=>{
      const c = sum.getCell(5+i, k+1); c.value = v;
      style(c, { fill: (k >= 3 && k <= 5) ? C.warn : divFill(b.div), color: (k >= 3 && k <= 5) ? C.warnTx : C.ink, bold:k === 5, left:k === 6, wrap:k === 6, size:k === 6 ? 9 : 10 });
      if(k === 5) c.numFmt = '+0;-0;0';
    });
    sum.getRow(5+i).height = Math.max(20, Math.ceil(b.reason.length / 90) * 13 + 7);
  });
  [18,14,9,12,13,8,80].forEach((w,i)=> sum.getColumn(i+1).width = w);
  sum.views = [{ state:'frozen', ySplit:4, showGridLines:false }];
  sum.pageSetup = { orientation:'landscape', fitToPage:true, fitToWidth:1, fitToHeight:0, paperSize:9 };

  /* ── 바로가기 링크 ── 엑셀에는 진짜 버튼이 없어서, 같은 일을 하는 '클릭하면 이동하는 칸'을 만든다.
     시트마다 제목 줄 오른쪽 끝에 [◀ 목차] [◀ 이전] [다음 ▶], 맨 앞에 목차 시트. */
  const q = n => "#'" + String(n).replace(/'/g, "''") + "'!A1";
  const linkStyle = (c, text, target)=>{
    c.value = { text, hyperlink:q(target) };
    c.font = { name:'Malgun Gothic', size:10, bold:true, underline:true, color:{ argb:'FF1F5FBF' } };
    c.alignment = { horizontal:'center', vertical:'middle' };
    c.fill = fillOf('FFEEF4FD'); c.border = border;
  };
  nav.forEach((x, i)=>{
    const col = x.navCol || x.ws._navCol; if(!col) return;
    linkStyle(x.ws.getCell(1, col), '◀ 목차', '목차');
    if(i > 0) linkStyle(x.ws.getCell(1, col + 1), '◀ 이전', nav[i-1].name);
    if(i < nav.length - 1) linkStyle(x.ws.getCell(1, col + 2), '다음 ▶', nav[i+1].name);
  });
  chkSheets.forEach(cs=>{ if(cs) linkStyle(cs.getCell(1, 8), '◀ 목차', '목차'); });

  /* 목차 시트 */
  toc.mergeCells(1, 1, 1, 8);
  const th = toc.getCell(1, 1); th.value = d.title + ' — 목차 (파란 글씨를 누르면 그 시트로 이동, 각 시트 오른쪽 위 [◀ 목차]로 돌아옴)';
  th.font = { bold:true, size:14, color:{ argb:'FF4B3A8F' } }; th.alignment = { horizontal:'left', vertical:'middle' }; toc.getRow(1).height = 28;
  const sec = (row, text)=>{ toc.mergeCells(row, 1, row, 8); const c = toc.getCell(row, 1); c.value = text; c.font = { bold:true, size:11, color:{ argb:'FF4B3A8F' } }; c.alignment = { horizontal:'left', vertical:'middle' }; toc.getRow(row).height = 22; };
  const tl = (row, col, text, target)=>{ const c = toc.getCell(row, col); linkStyle(c, text, target); };
  let tr = 3;
  sec(tr++, '① 전 학기 마감 ≠ 이번 학기 시작인 곳만 모아 본 시트');
  tl(tr++, 1, '불일치 요약', '불일치 요약'); tr++;
  sec(tr++, '② 학기별 — 분원 × CHESS·ACE·합계');
  d.sems.forEach((S, i)=>{ tl(tr + Math.floor(i/4), 1 + (i % 4), S.name, semSheet.get(S)); });
  tr += Math.ceil(d.sems.length / 4) + 1;
  if(detSheet.size){
    sec(tr++, '③ 분원별 · 강사별 월별 상세 (분원 줄 × 학기 칸)');
    const semNames = d.sems.map(S=>S.name);
    const hc = toc.getCell(tr, 1); hc.value = '분원'; style(hc, { bold:true, fill:C.head, color:'FF4B3A8F' });
    semNames.forEach((n, i)=>{ const c = toc.getCell(tr, 2 + i); c.value = n; style(c, { bold:true, fill:C.head, color:'FF4B3A8F', wrap:true, size:9 }); });
    toc.getRow(tr).height = 30; tr++;
    detSheet.forEach((m, br)=>{
      const bc = toc.getCell(tr, 1); bc.value = br; style(bc, { bold:true, fill:C.brName });
      semNames.forEach((n, i)=>{ const nm = m.get(n); if(nm) tl(tr, 2 + i, '열기', nm); else { const e2 = toc.getCell(tr, 2 + i); style(e2, { fill:C.brName }); } });
      tr++;
    });
  }
  toc.getColumn(1).width = 20; for(let i = 2; i <= Math.max(8, d.sems.length + 1); i++) toc.getColumn(i).width = 17;
  toc.pageSetup = { orientation:'landscape', fitToPage:true, fitToWidth:1, fitToHeight:0, paperSize:9 };
  return wb;
}
