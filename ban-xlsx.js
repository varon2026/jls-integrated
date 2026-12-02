/* ============================================================================
   반배정표 엑셀 만들기 (ExcelJS) — 통합관리(app.js)와 학사관리(inwon-app/app.js)가 같이 쓴다
   ----------------------------------------------------------------------------
   예전엔 화면의 부(시간대)별 표를 SheetJS 로 하나씩 시트에 옮겨서
     · 부마다 시트가 따로 갈라지고(1부·2부·…), 한눈에 볼 수가 없었고
     · 화면의 색(CHESS 파랑 · ACE 보라 · 신규 연두)이 하나도 안 따라왔다(2026-12-02 운영자 지적).
   이제는 시트 한 장에 부를 위에서 아래로 쌓고, 화면과 같은 색을 입힌다.
     · CHESS 반은 파랑 · ACE 반은 보라 — 레벨 칸 색, 학생 칸의 옅은 바탕까지
     · 신규·복귀 학생은 연두
     · 맨 위에 전체 인원(CHESS·ACE·총)과 색 안내, 부마다 인원 줄, 두 번째 시트에 부별 요약
   자료(d)는 app.js 의 banCollect 가 만든다 — 브라우저 없이 node 에서도 돌려 볼 수 있게 ExcelJS 를 인자로 받는다.
     d = { title, legend:true, bus:[{ label, noBu, classes:[{label,level,chess,teacher,room,students:[{name,sg,isNew}]}] }] }
   ============================================================================ */
function banBuildWorkbook(ExcelJS, d){
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('반배정표', { views:[{ showGridLines:false }] });
  const C = { ink:'FF2A2440', line:'FFCFC9DE', label:'FFF6F3FC', labelInk:'FF8B6EE8',
              lvChess:'FFCFE0F5', lvChessInk:'FF1C4F8A', tcChess:'FFE5EEFB', stChess:'FFF4F8FD',
              lvAce:'FFE6D3F5',   lvAceInk:'FF5A2A8A',   tcAce:'FFF0E6FB',   stAce:'FFFAF6FE',
              room:'FFEEF0FF', num:'FFEEEEEE', sum:'FFDDDDDD', isNew:'FFC9F0C0', buBand:'FFE7ECF3', buBad:'FFFDE8E8', title:'FF4B3A8F' };
  const thin = { style:'thin', color:{ argb:C.line } };
  const border = { top:thin, left:thin, bottom:thin, right:thin };
  const fillOf = (argb)=> ({ type:'pattern', pattern:'solid', fgColor:{ argb } });
  const maxCls = Math.max(1, ...d.bus.map(b=>b.classes.length));
  const lastCol = 1 + maxCls * 2;                              // 번호 칸 + 반마다 (이름·학교학년) 두 칸
  const span = Math.max(lastCol, 8);
  let row = 1;

  const put = (r, c, v, o)=>{
    const cell = ws.getCell(r, c); cell.value = v;
    o = o || {};
    cell.font = { name:'Malgun Gothic', size:o.size || 10, bold:!!o.bold, color:{ argb:o.color || C.ink } };
    cell.alignment = { horizontal:o.h || 'center', vertical:'middle', wrapText:!!o.wrap };
    if(o.fill) cell.fill = fillOf(o.fill);
    if(o.border !== false) cell.border = border;
    return cell;
  };

  /* 제목 + 전체 인원 + 색 안내 */
  let gChess = 0, gAce = 0;
  d.bus.forEach(b=> b.classes.forEach(c=>{ if(c.chess) gChess += c.students.length; else gAce += c.students.length; }));
  ws.mergeCells(row, 1, row, span); put(row, 1, d.title, { size:16, bold:true, color:C.title, h:'left', border:false }); ws.getRow(row).height = 30; row++;
  ws.mergeCells(row, 1, row, span);
  const totalRow = row;                                      // 전체 인원 줄 — 부를 다 쓴 뒤 '계' 칸을 가리키는 함수로 채운다
  put(row, 1, '', { size:12, bold:true, h:'left', border:false }); ws.getRow(row).height = 22; row++;
  /* 색 안내 — 칸에 직접 칠해 보여준다 */
  put(row, 1, '색 안내', { bold:true, size:9, color:C.labelInk, fill:C.label });
  ws.mergeCells(row, 2, row, 3); put(row, 2, 'CHESS 반', { bold:true, color:C.lvChessInk, fill:C.lvChess });
  ws.mergeCells(row, 4, row, 5); put(row, 4, 'ACE 반', { bold:true, color:C.lvAceInk, fill:C.lvAce });
  ws.mergeCells(row, 6, row, 7); put(row, 6, '신규·복귀생', { bold:true, fill:C.isNew });
  ws.getRow(row).height = 20; row += 2;

  const allChess = [], allAce = [];
  d.bus.forEach(b=>{
    const cls = b.classes;
    /* 부 제목 띠 */
    ws.mergeCells(row, 1, row, Math.max(1 + cls.length * 2, 8));
    put(row, 1, b.label + (b.noBu ? ' — 반이름을 [레벨]시간대/요일/… 형식으로 고치면 제 시간대로 갑니다' : ''), { bold:true, size:11, h:'left', fill: b.noBu ? C.buBad : C.buBand });
    ws.getRow(row).height = 24; row++;

    const ROWS = Math.max(15, ...cls.map(c=>c.students.length));
    /* 레벨 / 담임 / 교실 */
    [['레벨', c=>c.label, c=>c.chess ? C.lvChess : C.lvAce, c=>c.chess ? C.lvChessInk : C.lvAceInk, true],
     ['담임', c=>c.teacher, c=>c.chess ? C.tcChess : C.tcAce, c=>C.ink, true],
     ['교실', c=>c.room, c=>C.room, c=>C.ink, true]].forEach(([nm, val, bg, fg, bold])=>{
      put(row, 1, nm, { bold:true, size:9, color:C.labelInk, fill:C.label });
      cls.forEach((c, i)=>{
        const c0 = 2 + i * 2;
        ws.mergeCells(row, c0, row, c0 + 1);
        put(row, c0, val(c) || '', { bold, color:fg(c), fill:bg(c), wrap:true });
        ws.getCell(row, c0 + 1).border = border; ws.getCell(row, c0 + 1).fill = fillOf(bg(c));
      });
      ws.getRow(row).height = nm === '레벨' ? 26 : 20; row++;
    });
    /* 학생 줄 */
    for(let i = 0; i < ROWS; i++){
      put(row, 1, i + 1, { bold:true, size:9, color:'FF999999', fill:C.num });
      cls.forEach((c, k)=>{
        const s = c.students[i], c0 = 2 + k * 2, base = c.chess ? C.stChess : C.stAce;
        const bg = s ? (s.isNew ? C.isNew : base) : base;
        put(row, c0,     s ? s.name : '', { bold:true, fill:bg });
        put(row, c0 + 1, s ? (s.sg || '') : '', { size:9, color:'FF666666', fill:bg });
      });
      ws.getRow(row).height = 18; row++;
    }
    /* 반마다 인원 */
    /* 계 — 숫자를 박아 넣지 않고 그 반 이름 칸을 세는 함수(COUNTIF "?*" = 글자가 든 칸 수).
       그래서 엑셀에서 이름을 지우거나 넣으면 계가 따라 바뀐다. 파일을 열기 전 미리보기에서도 보이게 결과값(result)을 같이 적어 둔다. */
    const first = row - ROWS, last = row - 1;               // 이 부의 학생 줄 범위
    put(row, 1, '계', { bold:true, fill:C.sum });
    let bChess = 0, bAce = 0; const refChess = [], refAce = [];
    cls.forEach((c, k)=>{
      const n = c.students.length; if(c.chess) bChess += n; else bAce += n;
      const c0 = 2 + k * 2, L = ws.getColumn(c0).letter;
      ws.mergeCells(row, c0, row, c0 + 1);
      put(row, c0, { formula:`COUNTIF(${L}${first}:${L}${last},"?*")`, result:n }, { bold:true, fill:C.sum });
      ws.getCell(row, c0 + 1).border = border; ws.getCell(row, c0 + 1).fill = fillOf(C.sum);
      (c.chess ? refChess : refAce).push(`${L}${row}`);
    });
    ws.getRow(row).height = 20; row++;
    /* 부 인원 줄 — 위 '계' 칸을 더하는 함수 */
    const sumOf = (refs)=> refs.length ? `SUM(${refs.join(',')})` : '0';
    ws.mergeCells(row, 1, row, Math.max(1 + cls.length * 2, 8));
    put(row, 1, { formula:`"CHESS "&${sumOf(refChess)}&"명  ·  ACE "&${sumOf(refAce)}&"명  ·  총 "&(${sumOf(refChess)}+${sumOf(refAce)})&"명"`,
                  result:`CHESS ${bChess}명  ·  ACE ${bAce}명  ·  총 ${bChess + bAce}명` }, { bold:true, h:'left', border:false });
    ws.getRow(row).height = 20; row += 2;
    allChess.push(...refChess); allAce.push(...refAce);
    b._refChess = refChess; b._refAce = refAce;
  });
  /* 맨 위 전체 인원 줄 — 모든 부의 '계' 칸을 더하는 함수 */
  {
    const so = (refs)=> refs.length ? `SUM(${refs.join(',')})` : '0';
    put(totalRow, 1, { formula:`"전체  CHESS "&${so(allChess)}&"명  ·  ACE "&${so(allAce)}&"명  ·  총 "&(${so(allChess)}+${so(allAce)})&"명"`,
                       result:`전체  CHESS ${gChess}명  ·  ACE ${gAce}명  ·  총 ${gChess + gAce}명` }, { size:12, bold:true, h:'left', border:false });
  }

  /* 열 너비 — 번호 칸은 좁게, 이름·학교학년은 한 줄에 들어가게 */
  ws.getColumn(1).width = 7;
  for(let k = 0; k < maxCls; k++){ ws.getColumn(2 + k * 2).width = 11; ws.getColumn(3 + k * 2).width = 9; }
  ws.pageSetup = { orientation:'landscape', fitToPage:true, fitToWidth:1, fitToHeight:0, paperSize:9, margins:{ left:0.3, right:0.3, top:0.4, bottom:0.4, header:0.2, footer:0.2 } };

  /* 두 번째 시트 — 부별 요약 */
  const s2 = wb.addWorksheet('요약', { views:[{ showGridLines:false }] });
  s2.getColumn(1).width = 34; [2,3,4,5].forEach(c=> s2.getColumn(c).width = 11);
  s2.mergeCells(1, 1, 1, 5);
  const h = s2.getCell(1, 1); h.value = d.title + ' — 부별 요약'; h.font = { bold:true, size:14, color:{ argb:C.title } };
  ['시간대(부)','반 수','CHESS','ACE','총'].forEach((t, i)=>{
    const x = s2.getCell(3, i + 1); x.value = t; x.font = { bold:true, color:{ argb:C.title } }; x.fill = fillOf('FFE9E1FA');
    x.alignment = { horizontal:'center', vertical:'middle' }; x.border = border;
  });
  let rr = 4, tc = 0, ta = 0, tn = 0;
  const firstSum = rr, ref = (refs)=> refs.length ? `SUM(${refs.map(a=>"'반배정표'!"+a).join(',')})` : '0';
  d.bus.forEach(b=>{
    let ch = 0, ac = 0; b.classes.forEach(c=>{ if(c.chess) ch += c.students.length; else ac += c.students.length; });
    tc += ch; ta += ac; tn += b.classes.length;
    /* CHESS·ACE·총은 반배정표의 '계' 칸을 가리키는 함수 — 이름을 고치면 요약도 따라 바뀐다 */
    [b.label.replace(/ — .*$/, ''), b.classes.length,
     { formula: ref(b._refChess), result: ch }, { formula: ref(b._refAce), result: ac }, { formula:`C${rr}+D${rr}`, result: ch + ac }].forEach((v, i)=>{
      const x = s2.getCell(rr, i + 1); x.value = v; x.border = border; x.alignment = { horizontal: i === 0 ? 'left' : 'center', vertical:'middle' };
      x.font = { color:{ argb:C.ink }, bold: i === 4 };
    });
    rr++;
  });
  const lastSum = rr - 1;
  [ '전체', { formula:`SUM(B${firstSum}:B${lastSum})`, result:tn }, { formula:`SUM(C${firstSum}:C${lastSum})`, result:tc },
    { formula:`SUM(D${firstSum}:D${lastSum})`, result:ta }, { formula:`SUM(E${firstSum}:E${lastSum})`, result:tc + ta } ].forEach((v, i)=>{
    const x = s2.getCell(rr, i + 1); x.value = v; x.border = border; x.fill = fillOf('FFD9CCF5'); x.font = { bold:true, color:{ argb:C.ink } };
    x.alignment = { horizontal: i === 0 ? 'left' : 'center', vertical:'middle' };
  });
  return wb;
}
