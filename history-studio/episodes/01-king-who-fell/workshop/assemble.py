import json,sys,os,numpy as np,soundfile as sf,librosa
from scipy.signal import butter,sosfilt,lfilter
SR=48000; S=json.load(open('film/script.json'))['lines']; pick=json.load(open('voice/pick.json')); os.makedirs('voice/lines',exist_ok=True)
def f(x,lo=None,hi=None): 
    if lo: x=sosfilt(butter(2,lo,'hp',fs=SR,output='sos'),x)
    if hi: x=sosfilt(butter(2,hi,'lp',fs=SR,output='sos'),x)
    return x
def whisper(y,sr,order=22,n=480,h=120):  # keep the mouth shape, replace the vocal cords with breath
    rng=np.random.default_rng(3); out=np.zeros(len(y)+n); w=np.hanning(n); e=rng.standard_normal(len(y)+n)
    for i in range(0,len(y)-n,h):
        s=y[i:i+n]*w; r=np.sqrt(np.mean(s**2))
        if r<1e-4: continue
        try: a=librosa.lpc(s+1e-6*rng.standard_normal(n),order=order)
        except Exception: continue
        q=lfilter([1],a,e[i:i+n]*w); q*=r/(np.sqrt(np.mean(q**2))+1e-9); out[i:i+n]+=q*w
    return out[:len(y)]
loud=lambda x:np.sqrt(np.mean(x[np.abs(x)>.02*np.abs(x).max()]**2))
t=0.0; T=[]; track=[]
for l in S:
    p=pick[l['id']]; y,sr=sf.read(f"voice/takes/{l['id']}_{p['take']}.wav"); a=max(0,p['a']-int(.02*sr)); b=min(len(y),p['b']+int(.05*sr)); y=y[a:b]
    if l['id']=='l11': 
        v=y/loud(y); wh=whisper(v,sr); wh=wh/loud(wh); y=.42*v+.75*wh
    y=librosa.resample(y,orig_sr=sr,target_sr=SR); y=f(y,75); y=y+.18*f(y,3200); y*= (.115 if l['id']!='l11' else .1)/loud(y); y=np.tanh(y*1.1)/1.1
    q=int(.008*SR); y[:q]*=np.linspace(0,1,q); y[-q*3:]*=np.linspace(1,0,q*3); sf.write(f"voice/lines/{l['id']}.wav",y,SR); d=len(y)/SR
    gap=l['pause_after']; T.append(dict(id=l['id'],start=round(t,3),end=round(t+d-.04,3),pause_after=gap)); track+= [y,np.zeros(int(gap*SR))]; t+=d+gap
v=np.concatenate(track); sf.write('voice/voice-track.wav',v,SR); json.dump(dict(duration=round(len(v)/SR,3),lines=T),open('voice/timing.json','w'),indent=1); print('film',round(len(v)/SR,2),'s; peak',round(float(np.abs(v).max()),2))
