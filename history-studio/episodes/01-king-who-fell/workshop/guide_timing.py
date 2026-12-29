import json,re,sys
s=json.load(open('film/script.json'));t=0.12;L=[]
for l in s['lines']:
    n=len(re.sub(r'[^a-z]','',l['text'].lower()));d=max(.55,n*0.062+l['text'].count(',')*.18+l['text'].count('...')*.25+(l['text'].count('.')>1)*.1)
    L.append(dict(id=l['id'],start=round(t,3),end=round(t+d,3),text=l['text'],key=l.get('key',[]),king=l.get('speaker')=='King'));t+=d+l['pause_after']
open('film/lib/timing.js','w').write('window.TIMING='+json.dumps(dict(duration=round(t,3),lines=L),indent=1)+';\n');print(round(t,2),'s',sum(len(l['text'].split()) for l in s['lines']),'words')
