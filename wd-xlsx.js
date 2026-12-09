/* ============================================================================
   퇴원생 명단 엑셀 (ExcelJS) — 통합관리 › 경영 분석 › 퇴원생 비교의 `엑셀 다운로드`
   ----------------------------------------------------------------------------
   화면에서 걸러 둔 조건(분원·학년·퇴원사유·CHESS/ACE·학기 전체/30일)에 맞는 학생 전체를 담는다(20명씩 끊긴 화면과 달리 전부).
   · 시트 1 `퇴원생 명단` — 제목 · 조건 · 인원(엑셀 함수) · 표(머리글 고정, 가운데 정렬, 퇴원사유 색 칸). A4 가로 한 쪽 폭.
   · 시트 2 `사유별 요약` — 사유마다 인원을 COUNTIF 로 센다(명단에서 고치면 따라 바뀜).
   ExcelJS 를 인자로 받아서 브라우저 없이 node 에서도 돌려 볼 수 있다. 자료(d)는 app.js 의 nwWdExport 가 만든다.
     d = { title, sem, filters:[…], multiBranch, reasons:[라벨…], rows:[{brName,name,school,gr,cls,teacher,date,reason,memo}] }
   ============================================================================ */
function wdBuildWorkbook(ExcelJS, d){
  const wb = new ExcelJS.Workbook();
  const C = { ink:'FF2A2440', sub:'FF7B6AA8', line:'FFE3DDF2', head:'FFEDE6FB', headInk:'FF4B3A8F', zebra:'FFFBF9FF', title:'FF4B3A8F', sum:'FFF3EEFC' };
  const REASON_COLOR = { '타학원 이동':'FFE6EFFC','담임 불만':'FFFDE8EE','스케줄(시간이동 불가) / 폐강':'FFFFF3DC','교우 관계':'FFFDE9F6','이사 / 어학연수 / 캠프 / 여행(장기)':'FFE3F5EC','졸업':'FFECEAF3','차량 불만':'FFE6F6F8','학원비 부담':'FFFDEEE3','성적 불만족':'FFEFE6FB','건강상의 문제':'FFE8F6E4' };
  const fill = a => ({ type:'pattern', pattern:'solid', fgColor:{ argb:a } });
  const thin = { style:'thin', color:{ argb:C.line } };
  const border = { top:thin, left:thin, bottom:thin, right:thin };
  const font = (o) => Object.assign({ name:'Malgun Gothic', size:10, color:{ argb:C.ink } }, o||{});

  const multi = !!d.multiBranch;
  const cols = (multi ? [['분원',12]] : []).concat([['No',6],['이름',12],['학교',14],['학년',8],['반',24],['담임',14],['퇴원일',13],['퇴원사유',30],['메모',34]]);
  const ws = wb.addWorksheet('퇴원생 명단', { views:[{ showGridLines:false, state:'frozen', ySplit:4 }],
    pageSetup:{ orientation:'landscape', paperSize:9, fitToPage:true, fitToWidth:1, fitToHeight:0, margins:{ left:.4,right:.4,top:.5,bottom:.5,header:.2,footer:.2 } } });
  cols.forEach((c,i)=>{ ws.getColumn(i+1).width = c[1]; });
  const last = cols.length;
  const iReason = cols.findIndex(c=>c[0]==='퇴원사유')+1;
  const L = n => ws.getColumn(n).letter;

  /* 1~3행: 제목 / 학기·조건 / 인원 */
  ws.mergeCells(1,1,1,last);
  Object.assign(ws.getCell(1,1), { value:d.title+' · '+d.sem, font:font({ size:16, bold:true, color:{ argb:C.title } }), alignment:{ horizontal:'center', vertical:'middle' } });
  ws.getRow(1).height = 30;
  ws.mergeCells(2,1,2,last);
  Object.assign(ws.getCell(2,1), { value:'조건 : '+(d.filters||[]).filter(Boolean).join('  ·  '), font:font({ size:10, color:{ argb:C.sub } }), alignment:{ horizontal:'center', vertical:'middle' } });
  ws.getRow(2).height = 20;
  const first = 5, lastRow = first + d.rows.length - 1;
  ws.mergeCells(3,1,3,last);
  const cnt = ws.getCell(3,1);
  cnt.value = { formula:'"퇴원생 총 "&COUNTA('+L(multi?3:2)+first+':'+L(multi?3:2)+lastRow+')&"명"', result:'퇴원생 총 '+d.rows.length+'명' };
  cnt.font = font({ size:11, bold:true, color:{ argb:C.headInk } }); cnt.alignment = { horizontal:'center', vertical:'middle' };
  ws.getRow(3).height = 22;

  /* 4행 머리글 */
  cols.forEach((c,i)=>{
    const cell = ws.getCell(4,i+1); cell.value = c[0];
    cell.font = font({ bold:true, color:{ argb:C.headInk } }); cell.fill = fill(C.head);
    cell.alignment = { horizontal:'center', vertical:'middle' }; cell.border = border;
  });
  ws.getRow(4).height = 24;

  /* 본문 */
  d.rows.forEach((x,i)=>{
    const r = first + i;
    const vals = (multi ? [x.brName] : []).concat([ i+1, x.name, x.school||'', x.gr||'', x.cls||'', x.teacher||'', x.date||'', x.reason||'', x.memo||'' ]);
    vals.forEach((v,j)=>{
      const cell = ws.getCell(r,j+1); cell.value = v;
      cell.font = font({ bold: cols[j][0]==='이름' });
      cell.alignment = { horizontal: cols[j][0]==='메모' ? 'left' : 'center', vertical:'middle', wrapText: cols[j][0]==='메모' || cols[j][0]==='반' };
      cell.border = border;
      if(i%2) cell.fill = fill(C.zebra);
    });
    const rc = ws.getCell(r,iReason);
    if(REASON_COLOR[x.reason]) rc.fill = fill(REASON_COLOR[x.reason]);
    ws.getRow(r).height = 20;
  });
  ws.autoFilter = { from:{ row:4, column:1 }, to:{ row:Math.max(lastRow,4), column:last } };

  /* 시트 2 — 사유별 요약(명단의 퇴원사유 칸을 COUNTIF 로 센다) */
  const sm = wb.addWorksheet('사유별 요약', { views:[{ showGridLines:false }], pageSetup:{ orientation:'portrait', paperSize:9, fitToPage:true, fitToWidth:1, fitToHeight:0 } });
  sm.getColumn(1).width = 40; sm.getColumn(2).width = 12; sm.getColumn(3).width = 12;
  sm.mergeCells('A1:C1');
  Object.assign(sm.getCell('A1'), { value:'퇴원사유별 인원', font:font({ size:15, bold:true, color:{ argb:C.title } }), alignment:{ horizontal:'center', vertical:'middle' } });
  sm.getRow(1).height = 28;
  ['퇴원사유','인원','비율'].forEach((h,i)=>{
    const c = sm.getCell(3,i+1); c.value = h; c.font = font({ bold:true, color:{ argb:C.headInk } }); c.fill = fill(C.head);
    c.alignment = { horizontal:'center', vertical:'middle' }; c.border = border;
  });
  const rg = "'퇴원생 명단'!$"+L(iReason)+'$'+first+':$'+L(iReason)+'$'+Math.max(lastRow,first);
  const known = (d.reasons||[]).filter(n=>d.rows.some(x=>x.reason===n));           // 명단에 실제로 있는 사유만
  const others = Array.from(new Set(d.rows.map(x=>x.reason).filter(n=>n && known.indexOf(n)<0)));
  const names = known.concat(others);
  const tot = sm.getCell(4+names.length,2);
  names.forEach((n,i)=>{
    const r = 4+i, k = d.rows.filter(x=>x.reason===n).length;
    const a = sm.getCell(r,1); a.value = n; a.font = font({ bold:true }); a.alignment = { horizontal:'center', vertical:'middle' }; a.border = border;
    if(REASON_COLOR[n]) a.fill = fill(REASON_COLOR[n]);
    const b = sm.getCell(r,2); b.value = { formula:'COUNTIF('+rg+',A'+r+')', result:k }; b.font = font({ bold:true }); b.alignment = { horizontal:'center', vertical:'middle' }; b.border = border;
    const p = sm.getCell(r,3); p.value = { formula:'IF($B$'+(4+names.length)+'=0,0,B'+r+'/$B$'+(4+names.length)+')', result:d.rows.length?k/d.rows.length:0 };
    p.numFmt = '0.0%'; p.font = font(); p.alignment = { horizontal:'center', vertical:'middle' }; p.border = border;
    sm.getRow(r).height = 20;
  });
  const tr = 4+names.length;
  const ta = sm.getCell(tr,1); ta.value = '합계';
  tot.value = { formula:'SUM(B4:B'+(tr-1)+')', result:d.rows.length };
  const tp = sm.getCell(tr,3); tp.value = { formula:'IF(B'+tr+'=0,0,SUM(C4:C'+(tr-1)+'))', result:d.rows.length?1:0 }; tp.numFmt = '0.0%';
  [ta,tot,tp].forEach(c=>{ c.font = font({ bold:true, color:{ argb:C.headInk } }); c.fill = fill(C.sum); c.alignment = { horizontal:'center', vertical:'middle' }; c.border = border; });
  sm.getRow(tr).height = 22;
  return wb;
}
