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
CYS=(0x00aeef,0x008dd0)   # 정답 글자색 둘: 밝은 하늘색(정답·힌트) / 조금 진한 파랑(설명 쪽의 핵심 글자 s·es·ies…)
CY=0x00aeef; GREEN=0x39b54a
d=fitz.open(F) if F else None; DPI=110
def spans(pg):
    for b in pg.get_text('dict')['blocks']:
        for l in b.get('lines',[]):
            for s in l['spans']:
                if s['text'].strip(): yield s
def is_cy(c):   # 하늘색(정답 색) 도형인지 — 동그라미·밑줄·화살표 등 그림도 정답이라 같이 숨긴다
    return c is not None and len(c)==3 and abs(c[0]-0.0)<0.06 and abs(c[1]-0.68)<0.07 and abs(c[2]-0.94)<0.07
def split_y(img,H):
    """반으로 나눌 높이: 가운데 근처에서 글자·그림이 없는 가장 넓은 빈 띠의 한가운데(줄 중간이 잘리지 않게)."""
    import numpy as np
    g=np.array(img.convert('L')); ink=(g<235).sum(1)>2
    lo,hi=int(H*0.38),int(H*0.62); best=(0,H//2); run=0; start=lo
    for y in range(lo,hi):
        if not ink[y]:
            if run==0: start=y
            run+=1
            if run>best[0]: best=(run,start+run//2)
        else: run=0
    return best[1]
def run(pn):
    pg=d[pn]; tb=pg.trimbox if pg.trimbox!=pg.mediabox else pg.rect
    nums=[]; ans=[]; shapes=[]
    for s in spans(pg):
        if re.fullmatch(r'0\d|1\d|20',s['text'].strip()) and s['color'] not in (0x231f20,0x6d6e71)+CYS and s['size']>=9 and s['bbox'][1]<pg.rect.height*0.9: nums.append(fitz.Rect(s['bbox']))
        if s['color'] in CYS: ans.append(fitz.Rect(s['bbox']))
    for dr in pg.get_drawings():
        if is_cy(dr.get('color')) or is_cy(dr.get('fill')):
            r=fitz.Rect(dr['rect']); r=fitz.Rect(r.x0-3,r.y0-3,r.x1+3,r.y1+3)    # 3pt 여유 — 1pt 이면 얇은 선이 '완전히 덮이지' 않아 안 지워진다
            if r.width<260 and r.height<80: shapes.append(r)
    full=pg.get_pixmap(dpi=DPI,clip=tb)
    for r in ans: pg.add_redact_annot(r,fill=False)
    if ans: pg.apply_redactions(images=fitz.PDF_REDACT_IMAGE_NONE,graphics=fitz.PDF_REDACT_LINE_ART_NONE)
    for r in shapes: pg.add_redact_annot(r,fill=False)
    if shapes: pg.apply_redactions(images=fitz.PDF_REDACT_IMAGE_NONE,graphics=fitz.PDF_REDACT_LINE_ART_REMOVE_IF_COVERED,text=fitz.PDF_REDACT_TEXT_NONE)
    base=pg.get_pixmap(dpi=DPI,clip=tb)
    fi=Image.frombytes('RGB',[full.width,full.height],full.samples)
    bi=Image.frombytes('RGB',[base.width,base.height],base.samples)
    W,H=fi.size; sc=DPI/72
    allr=ans+shapes; groups=[]
    if allr:
        from PIL import ImageFilter
        diff=ImageChops.difference(fi,bi).convert('L').point(lambda v:255 if v>24 else 0)
        a=fi.convert('RGBA'); a.putalpha(diff.filter(ImageFilter.MaxFilter(3)))
        a.save(f'{OUT}/a{pn+1:03d}.webp',quality=85,method=4)
        asg={}; ok=bool(nums)
        for r in allr:
            cand=[n for n in nums if n.y0-3<=(r.y0+r.y1)/2 and n.x0<=r.x0+6]
            if not cand: ok=False;break
            n=max(cand,key=lambda n:(n.y0,n.x0))
            asg.setdefault((round(n.y0),round(n.x0)),[]).append(r)
        sets=[]
        mid=(tb.x0+tb.x1)/2
        if ok:       # 문제 번호별(왼쪽 단 → 오른쪽 단, 위 → 아래)
            for k in sorted(asg,key=lambda k:(k[1]>mid-60,k[0])): sets.append(asg[k])
        else:        # 번호가 없는 쪽(설명·표): 위아래로 붙은 것끼리 한 덩어리, 위 → 아래
            cl=[]
            for r in sorted(allr,key=lambda r:r.y0):
                if cl and r.y0-cl[-1][1]<16: cl[-1][1]=max(cl[-1][1],r.y1); cl[-1][2].append(r)
                else: cl.append([r.y0,r.y1,[r]])
            sets=[c[2] for c in cl]
        for rs in sets:
            u=fitz.Rect(rs[0])
            for r in rs[1:]: u|=r
            bx=diff.crop((int((u.x0-tb.x0)*sc),int((u.y0-tb.y0)*sc),int((u.x1-tb.x0)*sc)+1,int((u.y1-tb.y0)*sc)+1)).getbbox()
            if not bx: continue       # 바뀐 곳이 없는 빈 묶음은 건너뛴다(키를 한 번 더 눌러야 하는 헛걸음 방지)
            groups.append([(u.x0-tb.x0)*sc-6,(u.y0-tb.y0)*sc-4,(u.x1-tb.x0)*sc+6,(u.y1-tb.y0)*sc+4])
    # 표지처럼 글이 거의 없는 쪽은 반으로 안 나눈다
    nt=len([1 for _ in spans(pg)])
    sy=split_y(bi,H) if nt>=12 else 0
    bi.save(f'{OUT}/q{pn+1:03d}.webp',quality=82,method=4)
    return {'p':pn+1,'w':W,'h':H,'a':bool(allr),'sy':sy,'g':[[round(v) for v in g] for g in groups]}
if __name__=='__main__':
    pages=[p-1 for p in ARGS.pages] if ARGS.pages else range(len(d))
    meta=[run(p) for p in pages]
    chapters=[]
    for p in pages:
        t=d[p].get_text()
        m=re.search(r'CHAPTER\s*(\d+)',t,re.I)
        if m and len(t)<400:
            title=' '.join(x.strip() for x in t.splitlines() if x.strip() and not re.match(r'(CHAPTER|C\s*H\s*A)',x.strip(),re.I))[:60]
            chapters.append({'p':p+1,'t':'Chapter '+m.group(1)+' '+title})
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
    print('쪽',len(pgs),'답 있는 쪽',sum(1 for x in pgs if x['a']),'반쪽 나눔 쪽',sum(1 for x in pgs if x['sy']),'장',len(chapters),'크기 %.1fMB'%((len(head)+len(blob))/1e6))
