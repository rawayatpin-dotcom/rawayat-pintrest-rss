import json,re,warnings; warnings.filterwarnings('ignore')
import soundfile as sf,librosa,torch
from transformers import pipeline
A=pipeline('automatic-speech-recognition',model='whisper',return_timestamps='word'); S={l['id']:l for l in json.load(open('film/script.json'))['lines']}; T=json.load(open('voice/timing.json')); out=[]
for l in T['lines']:
    y,sr=sf.read(f"voice/lines/{l['id']}.wav",dtype='float32'); r=A({'raw':librosa.resample(y,orig_sr=sr,target_sr=16000),'sampling_rate':16000}); cap=S[l['id']].get('caption',S[l['id']]['text']); ws=cap.split(); ch=[c for c in r['chunks'] if re.search(r'\w',c['text'])]
    d=dict(id=l['id'],start=l['start'],end=l['end'],text=cap,key=S[l['id']].get('key',[]),king=S[l['id']].get('speaker')=='King')
    import difflib,numpy as np
    n=lambda x:re.sub(r'[^a-z0-9]','',x.lower()); st=[c['timestamp'][0] for c in ch]; known={}
    for tag,i1,i2,j1,j2 in difflib.SequenceMatcher(None,[n(w) for w in ws],[n(c['text']) for c in ch]).get_opcodes():
        if tag=='equal': known.update({i1+k:st[j1+k] for k in range(i2-i1)})
        elif tag=='replace': known[i1]=st[j1]
    known.setdefault(0,0.0); q=sorted(known); w=np.interp(range(len(ws)),q+[len(ws)],[known[k] for k in q]+[l['end']-l['start']]); d['words']=[round(max(0,float(v)),2) for v in w]
    print(l['id'],l['start'],l['end'],len(ch)==len(ws),r['text'],d.get('words')); out.append(d)
open('film/lib/timing.js','w').write('window.TIMING='+json.dumps(dict(duration=T['duration'],lines=out),indent=1)+';\n')
