import pdfplumber, re, json, sys, collections
recs=[]
with pdfplumber.open(sys.argv[1]) as p:
    for pn,pg in enumerate(p.pages[:44],1):
        W=pg.extract_words(x_tolerance=1.5)
        anchors=sorted([w for w in W if 59<w['x0']<62 and re.fullmatch(r'\d{4}',w['text']) and any(abs(v['top']-w['top'])<2 and 130<v['x0']<135 and v['text'].isdigit() for v in W)],key=lambda w:w['top'])
        stops=sorted([w['top'] for w in W if w['text']=='MJ1-' and w['x0']<110])+[a['top'] for a in anchors]+[10000]
        for a in anchors:
            t=a['top']; end=min(s for s in stops if s>t+5)
            B=[w for w in W if t-2<=w['top']<end-2]
            head=sorted([w for w in B if abs(w['top']-t)<2],key=lambda w:w['x0'])
            r={'page':pn,'seat':int(a['text'])}
            r['spid']=[w['text'] for w in head if 130<w['x0']<135][0]
            r['gender']=[w['text'] for w in head if 200<w['x0']<215][0]
            r['name']=' '.join(w['text'] for w in head if 270<w['x0']<530)
            r['batch']=[w['text'] for w in head if 600<w['x0']<640][0]
            r['spec']='DATA' in ' '.join(w['text'] for w in head if 860<w['x0']<1100)
            r['type']=[w['text'] for w in head if w['x0']>1100][0]
            for lab in ('EXT','INT','TOTAL','GL','PASS'):
                l=[w for w in B if w['text']==lab and w['x0']<62]
                assert len(l)==1,(r['seat'],lab,l)
                row=[w for w in B if abs(w['top']-l[0]['top'])<3.5 and 100<w['x0']<770]
                cells={}
                for w in sorted(row,key=lambda w:w['x0']):
                    i=int((w['x0']-103)//44.15)
                    cells.setdefault(i,[]).append(w['text'])
                r[lab]=cells
            right=[w for w in B if 1110<w['x0']<1175]
            ey=[w for w in B if w['text']=='EXT' and w['x0']<62][0]['top']
            extra=[w for w in B if 270<w['x0']<530 and t+4<w['top']<ey-2]
            if extra: r['name']+=' '+' '.join(w['text'] for w in extra); print('wrap',r['seat'],r['name'])
            def at(off):
                return ' '.join(w['text'] for w in sorted(right,key=lambda w:w['x0']) if abs(w['top']-(ey+off))<3)
            r['cgpa'],r['result'],r['ord'],r['sgpa']=at(2),at(11),at(20),at(29)
            h={}
            hw=[w for w in B if w['x0']>1175]
            for s in [w for w in hw if w['x0']<1182]:
                line=sorted([w for w in hw if abs(w['top']-s['top'])<3],key=lambda w:w['x0'])
                toks=[w['text'] for w in line]
                sem=int(toks[0]); rest=[x for x in toks[1:] if x!='-']
                h[sem]=rest
            r['hist']=h
            recs.append(r)
json.dump(recs,open(sys.argv[2],'w'))
print(len(recs))
C=collections.Counter
print(C((r['gender'],r['result']) for r in recs))
print(C((r['spec'],r['result']) for r in recs))
print(C(r['result'] for r in recs), C(r['ord'] for r in recs), C(r['type'] for r in recs), C(r['batch'] for r in recs), C(r['cgpa'] for r in recs))
print(C(len(r['hist']) for r in recs), C(tuple(sorted(r['hist'])) for r in recs))
print(C(len(v) for r in recs for v in r['hist'].values()))
odd=C()
for r in recs:
    for lab in ('EXT','INT','TOTAL'):
        for c,v in r[lab].items():
            if len(v)!=1: odd['multi']+=1
            if not v[0].isdigit(): odd[re.sub(r'\d+','N',v[0])]+=1
    odd['cols_%s'%sorted(r['EXT'])]+=1
print(odd)
print(recs[0])
