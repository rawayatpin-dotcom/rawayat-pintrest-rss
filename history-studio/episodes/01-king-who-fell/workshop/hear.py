import sys,re,json,difflib,warnings,subprocess; warnings.filterwarnings('ignore')
import librosa,torch; from transformers import pipeline
subprocess.run(['ffmpeg','-v','error','-y','-i',sys.argv[1],'-ac','1','-ar','16000','hear.wav'],check=True)
y,_=librosa.load('hear.wav',sr=16000); A=pipeline('automatic-speech-recognition',model='whisper'); T=json.load(open('voice/timing.json'))['lines']; S={l['id']:l for l in json.load(open('film/script.json'))['lines']}
n=lambda s:re.sub(r'[^a-z0-9 ]','',s.lower().replace('-',' ').replace('600','six hundred').replace('tae jung','taejong').replace('tae jong','taejong')).split(); tot=0
for l in T:
    r=A({'raw':y[int(max(0,l['start']-.1)*16000):int((l['end']+.2)*16000)],'sampling_rate':16000})['text']; m=difflib.SequenceMatcher(None,n(S[l['id']].get('caption',S[l['id']]['text'])),n(r)).ratio(); tot+=m; print('OK ' if m>.85 else 'BAD',round(m,2),l['id'],r)
print('average',round(tot/len(T),3))
