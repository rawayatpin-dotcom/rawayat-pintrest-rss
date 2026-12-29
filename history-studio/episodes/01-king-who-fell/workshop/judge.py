import json,re,glob,warnings,difflib,sys; warnings.filterwarnings('ignore')
import numpy as np,soundfile as sf,librosa,torch,os
from transformers import WhisperProcessor,WhisperForConditionalGeneration
torch.set_num_threads(4); P=WhisperProcessor.from_pretrained('whisper'); W=WhisperForConditionalGeneration.from_pretrained('whisper')
S={l['id']:l for l in json.load(open('film/script.json'))['lines']}
norm=lambda s:re.sub(r'[^a-z0-9 ]','',s.lower().replace('-',' ').replace('1404','fourteen oh four').replace('600','six hundred').replace('taejong','king').replace('tay jong','king')).split()
R={}; only=sys.argv[1:] 
for f in sorted(glob.glob('voice/takes/*.wav')):
    i,k=os.path.basename(f)[:-4].split('_')
    if only and i not in only: continue
    y,sr=sf.read(f,dtype='float32'); yt,(a,b)=librosa.effects.trim(y,top_db=38,frame_length=1024,hop_length=128)
    x=librosa.resample(yt,orig_sr=sr,target_sr=16000); ids=W.generate(P(x,sampling_rate=16000,return_tensors='pt').input_features,max_new_tokens=60); t=P.batch_decode(ids,skip_special_tokens=True)[0].strip()
    want,got=norm(S[i]['text']),norm(t); m=difflib.SequenceMatcher(None,want,got).ratio()
    f0,v,_=librosa.pyin(x,fmin=60,fmax=400,sr=16000,frame_length=1024); f0=f0[~np.isnan(f0)]; st=12*np.log2(f0/np.median(f0)) if len(f0)>5 else np.zeros(1); d=len(yt)/sr
    gaps=librosa.effects.split(yt,top_db=38,frame_length=1024,hop_length=128); g=max([ (gaps[j+1][0]-gaps[j][1])/sr for j in range(len(gaps)-1)] or [0])
    R.setdefault(i,[]).append(dict(take=int(k),match=round(m,2),sec=round(d,2),wpm=round(len(S[i]['text'].split())/d*60),move=round(float(np.percentile(st,95)-np.percentile(st,5)),1),pitch=round(float(np.median(f0))) if len(f0) else 0,gap=round(g,2),a=int(a),b=int(b),heard=t))
pick={}
for i in S:
    if i not in R: print(i,'no takes'); continue
    ok=[r for r in R[i] if r['match']>=.88] or R[i]; med=np.median([r['sec'] for r in ok])
    best=max(ok,key=lambda r:r['match']*20+min(r['move'],12)-abs(r['sec']-med)*3-max(0,r['gap']-.45)*8-max(0,r['wpm']-(200 if len(S[i]['text'].split())>3 else 240))*.12); pick[i]=best
    for r in R[i]: print('*' if r is best else ' ',i,r['take'],r['match'],f"{r['sec']}s {r['wpm']}wpm move {r['move']} pitch {r['pitch']} gap {r['gap']}",'|',r['heard'])
old=json.load(open('voice/pick.json')) if only else {}; pick={**old,**pick}
json.dump(pick,open('voice/pick.json','w'),indent=1)
