#!/usr/bin/env python3
"""교사용 PDF → 수업용 슬라이드 파일(.slides) 만들기 (학사관리 › 교재리스트 › 슬라이드쇼용).

  python3 -I tools/slides_pack.py 교사용.pdf "출력이름.slides" [--title "표시 제목"]

· 정답·해설 힌트는 PDF 에서 '하늘색(#00AEEF) 글자'라는 것을 이용한다(GRAMMAR MENTOR JOY 교사용 기준). 다른 교재는 색이 다를 수 있으니
  CY(정답 색)·번호 색 규칙을 먼저 확인할 것.
· 쪽마다 '문제 그림'(답 지움)과 '답 그림'(답만, 투명 배경)을 만들고, 문제 번호(01, 02…)별로 답이 있는 자리(g)를 적어 둔다.
  번호를 못 찾는 쪽은 mode='all'(답을 한 번에만 보여줌).
· 결과는 파일 하나(.slides) — Supabase Storage 'textbook-pdf' 폴더에 올린다(공개 레포에 두지 말 것: 교재 저작권).
· 파일 모양: 앞 4바이트(빅엔디언) = 머리 JSON 길이, 그 뒤 머리 JSON, 그 뒤 webp 그림들. 머리의 q·a = [시작, 길이](그림 영역 기준).
"""
import pymupdf as fitz, json, io, sys, os, re
from PIL import Image, ImageChops
import argparse,struct,tempfile
ap=argparse.ArgumentParser(); ap.add_argument('pdf'); ap.add_argument('out'); ap.add_argument('--title',default=''); ap.add_argument('--pages',nargs='*',type=int)
ARGS=ap.parse_args() if __name__=='__main__' else None
F=ARGS.pdf if ARGS else ''
OUT=tempfile.mkdtemp(prefix='slides_')
CYS=(0x00aeef,0x008dd0,0x00a1e9,0x00a5e3,0xa68149)  # 뒤 셋은 GRAMMAR MENTOR JOY 1 교사용: 힌트(a1e9)·번호와 같은 하늘색 글자(a5e3)·칸 안에 적힌 정답(a68149)
NUMC=(0x00a5e3,)   # 이 교재는 문제 번호(01·02…)가 하늘색(a5e3)이다 — 정답 색에 넣으면 번호가 지워져 '번호 없는 쪽'이 되고 답이 번호와 따로 나왔다(2026-12-10)
#   # 정답 글자색 둘: 밝은 하늘색(정답·힌트) / 조금 진한 파랑(설명 쪽의 핵심 글자 s·es·ies…)
CY=0x00aeef; GREEN=0x39b54a
d=fitz.open(F) if F else None; DPI=220    # 110 이면 큰 화면에서 흐렸다(2026-12-09 운영자 지적)
def spans(pg):
    for b in pg.get_text('dict')['blocks']:
        for l in b.get('lines',[]):
            for s in l['spans']:
                if s['text'].strip(): yield s
def is_cy(c):   # 하늘색(정답 색) 도형인지 — 동그라미·밑줄·화살표 등 그림도 정답이라 같이 숨긴다
    return c is not None and len(c)==3 and abs(c[0]-0.0)<0.06 and abs(c[1]-0.68)<0.07 and abs(c[2]-0.94)<0.07
def safe_cuts(full,H,boxes):
    """화면을 나눠도 되는 곳(잘라도 문제·그림·답이 안 잘리는 빈 띠의 가운데) 목록.
    '답을 지운 그림'이 아니라 '답이 들어 있는 전체 그림'에서 찾는다 — 답을 지우면 그림과 답 줄 사이가 비어 보여서 거기서 잘렸다(1쪽 03·04번)."""
    import numpy as np
    g=np.array(full.convert('L')); ink=(g<226).sum(1)>0   # 246 이면 오른쪽 Words 패널 같은 연한 배경이 쪽 전체를 이어 붙여 잘라도 되는 곳이 하나도 없었다(2026-12-10)
    cuts=[]; y=0; minrun=max(8,int(H*0.008))
    while y<H:
        if ink[y]: y+=1; continue
        y0=y
        while y<H and not ink[y]: y+=1
        if y-y0>=minrun and y0>0 and y<H:
            c=(y0+y)//2
            if not any(b[1]-2<=c<=b[3]+2 for b in boxes): cuts.append(int(c))
    return cuts
def is_cover(img):
    """노란 표지(챕터 표지) — 반으로 나누면 안 된다."""
    import numpy as np
    a=np.array(img.resize((img.width//8,img.height//8)).convert('RGB')).astype(int)
    yel=(a[...,0]>235)&(a[...,1]>215)&(a[...,2]<90)
    return bool(yel.mean()>0.30)
def note_split(ans_items):
    """정답 글자 중 '*힌트 문장'(작은 설명)과 짧은 정답을 나눈다. 힌트는 화면에서 크게 키워 보여 주려고 따로 둔다.
    예전엔 '*' 뒤 글자 사이가 14pt 넘게 벌어지면 거기서 끊겨, 힌트 앞부분은 크게·뒷부분은 작게 겹쳐 그려져 글자가 뭉개졌다.
    지금은 '*' 로 시작한 줄의 오른쪽 글자 전부 + 바로 아래 이어지는 같은 크기 줄까지 한 힌트로 본다."""
    notes=[]; main=[]
    for r,t,sz in sorted(ans_items,key=lambda x:(round(x[0].y0/3),x[0].x0)):
        if t.startswith('*'): notes.append({'r':fitz.Rect(r),'sz':sz,'lines':[fitz.Rect(r)]}); continue
        hit=None
        for n in notes:
            same=any(abs((r.y0+r.y1)/2-(l.y0+l.y1)/2)<max(3,n['sz']*0.5) and r.x0>=l.x0-2 for l in n['lines'])
            nxt=(0<=r.y0-n['r'].y1<=n['sz']*0.7 and r.x0>=n['r'].x0-4 and 0.7*n['sz']<=sz<=1.3*n['sz'])
            if same or nxt: hit=n; break
        if hit: hit['r']|=r; hit['lines'].append(fitz.Rect(r))
        else: main.append(r)
    return main,[n['r'] for n in notes]
def run(pn):
    pg=d[pn]; tb=pg.trimbox if pg.trimbox!=pg.mediabox else pg.rect
    white=[fitz.Rect(s2['bbox']) for s2 in spans(pg) if s2['color']==0xffffff]
    def is_deco(dr):   # 하늘색 면 위에 흰 글씨 = 'Note' 리본 같은 장식. 정답으로 지우면 첫 답에서 갑자기 나타난다(2026-12-10)
        return dr.get('fill') is not None and dr.get('color') is None and any(w.intersects(dr['rect']) for w in white)
    nums=[]; ans=[]; shapes=[]; nvals={}
    for s in spans(pg):
        isnum=bool(re.fullmatch(r'0\d|[1-4]\d',s['text'].strip()) or (s['color']==0xec6d7b and re.fullmatch(r'[1-9]',s['text'].strip()))) and s['color'] not in (0x231f20,0x6d6e71,0x231916,0x727171)+tuple(c for c in CYS if c not in NUMC) and s['size']>=9 and s['bbox'][1]<pg.rect.height*0.9
        if isnum: nums.append(fitz.Rect(s['bbox'])); nvals[id(nums[-1])]=int(s['text'].strip())
        if s['color'] in CYS and not (isnum and s['color'] in NUMC): ans.append((fitz.Rect(s['bbox']),s['text'].strip(),s['size']))
    for dr in pg.get_drawings():
        if dr.get('type')=='fs': continue    # 선+면이 같이 있는 작은 도형 = 문제 번호 동그라미 배지(이 교재 '1' 배지가 정답처럼 지워짐, 2026-12-10)
        if is_cy(dr.get('color')) or is_cy(dr.get('fill')):
            r=fitz.Rect(dr['rect']); r=fitz.Rect(r.x0-3,r.y0-3,r.x1+3,r.y1+3)    # 3pt 여유 — 1pt 이면 얇은 선이 '완전히 덮이지' 않아 안 지워진다
            if is_deco(dr): continue
            if r.width<260 and r.height<80 and dr['rect'].y0>=0 and dr['rect'].y1<=pg.rect.height+2: shapes.append(r)    # 쪽 밖에 그려진 파란 조각(y<0)이 '번호 위의 답'으로 잡혀 번호 매기기가 통째로 실패했다(2026-12-10)
    # '[정답] girl, friend…' 처럼 정답을 단어 목록으로 적은 줄 → 작은 글씨로 보여 주지 않고, 위 보기 글자에 동그라미를 친다(운영자 요청 2026-12-10)
    circ=[]; lineskip=set(); ext={}; prevy=0
    labs=sorted([(r,t) for r,t,_ in ans if t=='[정답]'],key=lambda x:x[0].y0)
    for lr,_ in labs:
        row=[(r,t) for r,t,_ in ans if t!='[정답]' and abs((r.y0+r.y1)/2-(lr.y0+lr.y1)/2)<5 and r.x0>=lr.x1-2]
        words=[w.strip() for w in ','.join(t for _,t in sorted(row,key=lambda x:x[0].x0)).split(',') if w.strip()]
        cand=[(fitz.Rect(s2['bbox']),s2['text'].strip()) for s2 in spans(pg) if s2['color'] not in CYS and s2['size']>=12 and prevy<=s2['bbox'][1] and s2['bbox'][3]<=lr.y0]
        hit=[]; ex=[fitz.Rect(dr['rect']) for dr in pg.get_drawings() if dr.get('type')=='s' and dr.get('color') and dr['color'][0]<0.1 and dr['color'][2]<0.5 and dr['rect'].width<140]    # 보기에 이미 있는 예시 동그라미(girl·bus)는 또 치지 않는다
        for w in words:
            hit+=[r for r,t in cand if t.lower()==w.lower() and not any(e.intersects(r) for e in ex)]
        if words and len(hit)>=0.7*len(words)-2:
            circ.append(hit); lineskip.add(id(lr)); ext[id(lr)]=max([r.x1 for r,_ in row]+[lr.x1])
        prevy=lr.y1
    full=pg.get_pixmap(dpi=DPI,clip=tb)
    for r,_,_ in ans: pg.add_redact_annot(r,fill=False)
    if ans: pg.apply_redactions(images=fitz.PDF_REDACT_IMAGE_NONE,graphics=fitz.PDF_REDACT_LINE_ART_NONE)
    for r in shapes: pg.add_redact_annot(r,fill=False)
    if shapes: pg.apply_redactions(images=fitz.PDF_REDACT_IMAGE_NONE,graphics=fitz.PDF_REDACT_LINE_ART_REMOVE_IF_COVERED,text=fitz.PDF_REDACT_TEXT_NONE)
    # 3pt 여유로 안 지워지는 도형(GRAMMAR MENTOR JOY 1 의 동그라미 — 폼 안에 그려져 덮임 판정이 더 넉넉해야 함)은 12pt 로 한 번 더. 그냥 두면 문제 그림에 답 동그라미가 그대로 남았다(2026-12-10)
    def _left(): return [fitz.Rect(dr['rect']) for dr in pg.get_drawings() if dr.get('type')!='fs' and not is_deco(dr) and (is_cy(dr.get('color')) or is_cy(dr.get('fill'))) and fitz.Rect(dr['rect']).width<260 and fitz.Rect(dr['rect']).height<80 and fitz.Rect(dr['rect']).y0>=0]
    for mg in (12,12,20,30):      # 남은 게 없을 때까지 여유를 넓혀 가며 반복(한 번에 다 안 지워진다 — Review Test 쪽은 동그라미 14개가 12pt 로 8개만 지워졌음)
        L=_left()
        if not L: break
        for r in L: pg.add_redact_annot(fitz.Rect(r.x0-mg,r.y0-mg,r.x1+mg,r.y1+mg),fill=False)
        pg.apply_redactions(images=fitz.PDF_REDACT_IMAGE_NONE,graphics=fitz.PDF_REDACT_LINE_ART_REMOVE_IF_COVERED,text=fitz.PDF_REDACT_TEXT_NONE)
    base=pg.get_pixmap(dpi=DPI,clip=tb)
    fi=Image.frombytes('RGB',[full.width,full.height],full.samples)
    bi=Image.frombytes('RGB',[base.width,base.height],base.samples)
    W,H=fi.size; sc=DPI/72
    cover=is_cover(fi); crop=(0,0,W,H)
    circ_px=[]
    if circ and not cover:       # 동그라미는 '답이 들어 있는 그림'에만 그린다(답 그림 = 두 그림의 차이) + 정답 줄은 둘 다에서 지운다
        from PIL import ImageDraw
        dr_=ImageDraw.Draw(fi)
        for lr,_ in labs:
            if id(lr) in lineskip: dr_.rectangle([ (lr.x0-tb.x0)*sc-4,(lr.y0-tb.y0)*sc-6,(ext[id(lr)]-tb.x0)*sc+8,(lr.y1-tb.y0)*sc+8 ],fill=(255,255,255))
        for hit in circ:
            rs=[]
            for r in hit:
                e=[(r.x0-tb.x0-9)*sc,(r.y0-tb.y0-3)*sc,(r.x1-tb.x0+9)*sc,(r.y1-tb.y0+3)*sc]
                dr_.ellipse(e,outline=(0,49,117),width=5); rs.append(fitz.Rect(r.x0-12,r.y0-6,r.x1+12,r.y1+6))
            circ_px.append(rs)
    if cover:     # 표지: 가장자리 흰 띠를 잘라낸다
        import numpy as np
        a=np.array(fi.convert('RGB')).astype(int); nz=(a.min(2)<235)
        ys,xs=np.nonzero(nz); crop=(int(xs.min()),int(ys.min()),int(xs.max())+1,int(ys.max())+1)
        fi=fi.crop(crop); bi=bi.crop(crop); W,H=fi.size
    def merge_line(items):
        out=[]
        for r,t,sz in sorted(items,key=lambda x:(round((x[0].y0+x[0].y1)/6),x[0].x0)):
            if out and abs((r.y0+r.y1)/2-(out[-1][0].y0+out[-1][0].y1)/2)<3 and -4<=r.x0-out[-1][0].x1<8:
                out[-1]=(out[-1][0]|r,out[-1][1]+t,out[-1][2])
            else: out.append((fitz.Rect(r),t,sz))
        return out
    ans_m=merge_line([x for x in ans if not (x[1]=='[정답]' and any(abs(x[0].y0-l.y0)<1 for l,_ in labs if id(l) in lineskip)) and not any(abs((x[0].y0+x[0].y1)/2-(l.y0+l.y1)/2)<5 and x[0].x0>=l.x0 for l,_ in labs if id(l) in lineskip)])
    main,notes=note_split(ans_m)
    allr=[r for r,_,_ in ans_m]+shapes; groups=[]
    if (allr or circ_px) and not cover:
        from PIL import ImageFilter
        diff=ImageChops.difference(fi,bi).convert('L').point(lambda v:255 if v>24 else 0)
        a=fi.convert('RGBA'); a.putalpha(diff.filter(ImageFilter.MaxFilter(3)))
        a.save(f'{OUT}/a{pn+1:03d}.webp',quality=88,method=4)
        notekey={id(n):n for n in notes}
        def isnote(r): return any(n.contains(r) or (abs(r.y0-n.y0)<3 and n.x0-1<=r.x0 and r.x1<=n.x1+1) for n in notes)
        mainr=[r for r in allr if not isnote(r)]
        asg={}; ok=bool(nums); keyval={}
        for r in allr:
            # 번호 단(왼쪽·오른쪽 줄)을 먼저 정하고, 그 단 안에서 바로 위 번호를 고른다 — 예전엔 오른쪽 단 번호가 y 만 조금 더 아래여도
            # 왼쪽 단 정답이 그쪽으로 붙어, '1 4 / 2 5 / 3 6' 배치에서 2번·5번 답이 같이 나왔다.
            # 번호 열 = x 가 10pt 안으로 모이는 번호끼리(예전엔 x/25 반올림이라 번호와 같은 x 에서 시작하는 해석 줄이 열 밖으로 밀려, 번호가 있는 쪽이 '번호 없는 쪽'으로 처리됐다 — Review Test, 2026-12-10)
            if not hasattr(run,'_c') or run._c[0] is not nums:
                xs=sorted(n.x0 for n in nums); cl=[]
                for x in xs:
                    if cl and x-cl[-1][-1]<10: cl[-1].append(x)
                    else: cl.append([x])
                run._c=(nums,[sum(c)/len(c) for c in cl])
            colx=run._c[1]
            ok_c=[c for c in colx if c-8<=r.x0]
            if not ok_c: ok=False;break
            cx_=max(ok_c)
            cand=[n for n in nums if abs(n.x0-cx_)<10 and n.y0-3<=(r.y0+r.y1)/2]
            if not cand: cand=[n for n in nums if n.y0-3<=(r.y0+r.y1)/2 and n.x0<r.x0]    # 같은 열에 위 번호가 없으면(오른쪽 노트의 해석인데 그 열 번호가 아래에만 있는 경우) 다른 열에서 바로 위 번호를 찾는다 — 못 찾았다고 쪽 전체를 '번호 없는 쪽'으로 만들면 한 줄씩 따로 나온다(2026-12-10)
            if not cand: ok=False;break
            n=max(cand,key=lambda n:n.y0)
            # 오른쪽 단 정답이 그 단의 번호(노트 번호 7)에 붙었는데, 다른 단에 더 아래 번호(왼쪽 8)가 이미 지나갔으면 그쪽이 진짜 문제다
            # (노트가 없는 문제 8 의 해석이 7번 묶음에 딸려 나와 7·8 이 한 번에 떴다 — 2026-12-10). 15pt 보다 더 아래일 때만 바꿔 '1 4 / 2 5' 배치는 그대로.
            oth=[m for m in nums if m.x0<r.x0-8 and abs(m.x0-n.x0)>=10 and m.y0-3<=(r.y0+r.y1)/2 and m.y0>n.y0+15 and n.height<m.height*0.8]
            if oth: n=max(oth,key=lambda m:m.y0)
            asg.setdefault((round(n.y0),round(n.x0)),[]).append(r); keyval[(round(n.y0),round(n.x0))]=n
        sets=[]
        mid=(tb.x0+tb.x1)/2
        if ok:       # 문제 번호별(왼쪽 단 → 오른쪽 단, 위 → 아래)
            def sec(k):       # 같은 번호가 위아래 두 구역에 있으면 위 구역이 먼저(구역 번호 = 같은 번호 중 더 위에 있는 개수) — 같은 열 안에서만 센다(오른쪽 노트의 같은 번호는 구역이 아니라 같은 문제)
                v=nvals[id(keyval[k])]
                return sum(1 for n2 in nums if nvals[id(n2)]==v and abs(n2.x0-keyval[k].x0)<10 and n2.y0<keyval[k].y0-20)
            # 번호 순서대로(01, 02, 03…). 예전엔 왼쪽 단 먼저라서 가로로 01 02 / 03 04 로 놓인 쪽에서 02 가 03 뒤로 밀렸다.
            merged={}
            for k in sorted(asg,key=lambda k:(sec(k),nvals[id(keyval[k])])):
                mk=(sec(k),nvals[id(keyval[k])])    # 같은 번호의 왼쪽 문제 줄과 오른쪽 노트(해석)는 한 번에 나오게 합친다 — 안 합치면 보기 표시·해석이 따로따로 나왔다(2026-12-10)
                if mk in merged: merged[mk].extend(asg[k])
                else: merged[mk]=list(asg[k]); sets.append(merged[mk])
        else:        # 번호가 없는 쪽(설명·표): 위아래로 붙은 것끼리 한 덩어리, 위 → 아래
            # 번호를 못 찾은 쪽: 왼쪽 단·오른쪽 단을 따로 묶는다(예전엔 양옆 문제가 한 덩어리라 키 한 번에 둘이 같이 나왔다 — 2026-12-09 운영자 지적)
            for col in (0,1):
                cl=[]
                for r in sorted([r for r in allr if (((r.x0+r.x1)/2>mid)==bool(col))],key=lambda r:r.y0):
                    if cl and r.y0-cl[-1][1]<16: cl[-1][1]=max(cl[-1][1],r.y1); cl[-1][2].append(r)
                    else: cl.append([r.y0,r.y1,[r]])
                sets+=[c[2] for c in cl]
        sets+=circ_px
        def px(u,pad=(6,4)): return [round((u.x0-tb.x0)*sc-pad[0]*2),round((u.y0-tb.y0)*sc-pad[1]*2),round((u.x1-tb.x0)*sc+pad[0]*2),round((u.y1-tb.y0)*sc+pad[1]*2)]
        for rs in sets:
            ms=[r for r in rs if not isnote(r)]; ns=[r for r in rs if isnote(r)]
            def union(L):
                u=fitz.Rect(L[0])
                for r in L[1:]: u|=r
                return u
            g={'b':None,'n':[],'m':[]}
            if ms:
                g['b']=px(union(ms))
                # 한 묶음 안에서도 위아래로 떨어진 덩어리는 따로 그린다(합집합 상자가 힌트 자리까지 덮어 글자가 겹쳤다)
                cl=[]
                for r in sorted(ms,key=lambda r:r.y0):
                    for ci,c in enumerate(cl):
                        if r.y0-c.y1<=10 and r.x0<c.x1 and c.x0<r.x1: cl[ci]=fitz.Rect(c)|fitz.Rect(r); break
                    else: cl.append(fitz.Rect(r))
                g['m']=[px(c) for c in cl]
            for n in notes:           # 이 묶음의 힌트 문장들(한 문장 = 한 덩어리)
                if any(n.intersects(r) for r in ns): g['n'].append(px(n,(2,2)))
            def grown(r):        # 화면에서 1.5배로 키워 그릴 때 실제 차지하는 자리(slideshow.js slidePaintAns 와 같은 계산)
                w=r[2]-r[0]; h=r[3]-r[1]; ff=max(1,min(1.5,(W-10-r[0])/max(1,w))); dh=h*ff
                dy=max(0,min(H-dh,r[1])); return [r[0],round(dy),round(r[0]+w*ff),round(dy+dh)]
            parts=[x for x in ([g['b']] if g['b'] else [])+[grown(q) for q in g['n']]]
            if not parts: continue
            ux=[min(p[0] for p in parts),min(p[1] for p in parts),max(p[2] for p in parts),max(p[3] for p in parts)]
            bx=diff.crop(tuple(max(0,v) for v in ux)).getbbox()
            if not bx: continue       # 바뀐 곳이 없는 빈 묶음은 건너뛴다(키를 한 번 더 눌러야 하는 헛걸음 방지)
            g['u']=ux; groups.append(g)
    cuts=[] if cover else safe_cuts(fi,H,[g['u'] for g in groups])
    bi.save(f'{OUT}/q{pn+1:03d}.webp',quality=86,method=4)
    return {'p':pn+1,'w':W,'h':H,'a':bool(groups),'cover':cover,'cuts':cuts,'g':groups}
if __name__=='__main__':
    pages=[p-1 for p in ARGS.pages] if ARGS.pages else range(len(d))
    meta=[run(p) for p in pages]
    chapters=[]
    for m_ in meta:
        if not m_['cover']: continue
        t=d[m_['p']-1].get_text(); ls=[x.strip() for x in t.splitlines() if x.strip()]
        mm=re.search(r'C\s*h\s*a\s*p\s*t\s*e\s*r\s*(\d+)',t,re.I)
        if mm:
            i=[k for k,x in enumerate(ls) if re.fullmatch(r'C\s*h\s*a\s*p\s*t\s*e\s*r\s*\d+',x,re.I)]
            tl=[]
            for x in ls[i[0]+1:] if i else []:
                if x.startswith('Unit'): break
                tl.append(x)
            chapters.append({'p':m_['p'],'t':'Chapter '+mm.group(1)+' '+' '.join(tl)[:50]})
        else:
            m2=[x for x in ls if not x.startswith('Unit') and '모의고사' in x]
            if m2: chapters.append({'p':m_['p'],'t':m2[0]})
    if not chapters:    # 노란 표지가 없는 교재(GRAMMAR MENTOR JOY 1): 쪽 첫 줄이 'Chapter1' 이고 다음 줄이 제목 / 'Review Test'·'Achievement Test' 첫 쪽
        prev=''
        for m_ in meta:
            ls=[x.strip() for x in d[m_['p']-1].get_text().splitlines() if x.strip()]
            if not ls: prev=''; continue
            mm=re.fullmatch(r'Chapter\s*(\d+)',ls[0])
            if mm: chapters.append({'p':m_['p'],'t':'Chapter '+mm.group(1)+' '+(ls[1] if len(ls)>1 else '')}); prev='ch'; continue
            kind=('Review Test' if re.match(r'e?R?eview\s*Test',ls[0]) else 'Achievement Test' if re.match(r'(A)?chievement\s*Test',ls[0]) else '')
            rg=[x for x in ls[:3] if re.fullmatch(r'Chapter\s*[\d\-]+',x)]
            if kind and rg: chapters.append({'p':m_['p'],'t':kind+' '+rg[0].replace('Chapter ','')})    # 범위(Chapter 1-4)가 적힌 첫 쪽만 — 이어지는 쪽은 목차에 안 넣는다
            prev=kind
    blob=bytearray(); pgs=[]
    for m_ in meta:
        e=dict(m_)
        for k,f in (('q','q'),('a','a')):
            fn=f'{OUT}/{f}{m_["p"]:03d}.webp'
            if k=='a' and not m_['a']: e['a']=None; continue
            b=open(fn,'rb').read(); e[k]=[len(blob),len(b)]; blob+=b
        pgs.append(e)
    head=json.dumps({'title':ARGS.title,'pages':pgs,'chapters':chapters},ensure_ascii=False).encode('utf-8')
    open(ARGS.out,'wb').write(struct.pack('>I',len(head))+head+blob)
    print('쪽',len(pgs),'답 있는 쪽',sum(1 for x in pgs if x['a']),'반쪽 나눔 쪽',sum(1 for x in pgs if x['cuts']),'장',len(chapters),'크기 %.1fMB'%((len(head)+len(blob))/1e6))
