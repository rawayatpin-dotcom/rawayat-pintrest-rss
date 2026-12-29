import re,json,glob,os
def num(s):
    m=re.match(r'([\d.,]+)\s*(K|M|B|thousand|million|billion)?',s); return float(m[1].replace(',',''))*{'K':1e3,'M':1e6,'B':1e9,'thousand':1e3,'million':1e6,'billion':1e9}.get(m[2],1) if m else 0
for f in sorted(glob.glob('yt/*.html')):
    s=open(f,errors='replace').read(); m=re.search(r'ytInitialData\s*=\s*(\{.*?\});</script>',s,re.S)
    if not m: print(os.path.basename(f),len(s),'no data'); continue
    d=json.loads(m[1]); out=[]
    def walk(o):
        if isinstance(o,dict):
            if 'shortsLockupViewModel' in o:
                v=o['shortsLockupViewModel']; a=v.get('accessibilityText',''); m2=re.search(r'^(.*), ([\d.,]+ ?(?:thousand|million|billion|K|M|B)?) views',a); out.append((num(m2[2]) if m2 else 0, m2[1] if m2 else a, v.get('entityId','')[-11:]))
            for x in o.values(): walk(x)
        elif isinstance(o,list):
            for x in o: walk(x)
    walk(d); out=sorted(set(out),reverse=True); print('\n##',os.path.basename(f)[:-5],len(out),'latest shorts'); [print(f'{v/1e6:8.1f}M  {t[:95]}  {i}') for v,t,i in out[:9]]
    if len(out)>12: print('   lowest:',*[f'{v/1e6:.1f}M {t[:60]}' for v,t,i in out[-3:]],sep='\n     ')
