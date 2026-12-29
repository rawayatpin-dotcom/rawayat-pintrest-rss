import sys,json,torch,warnings,subprocess; warnings.filterwarnings('ignore')
from chatterbox.tts_turbo import ChatterboxTurboTTS as M
import soundfile as sf
part=int(sys.argv[1]); torch.set_num_threads(2); m=M.from_local('cbt','cpu')
say={'l02':"Korea, fourteen oh four. King Tay-jong is out hunting deer.",'l06':"So when the horse goes down, and the king goes flying...",'l12':"So... how do we know?"}
L=[l for l in json.load(open('film/script.json'))['lines'] if l['id']!='l11']
if part<2:
    for l in L[part::2]:
        for k in range(3):
            torch.manual_seed(100*k+int(l['id'][1:])); w=m.generate(say.get(l['id'],l['text']),temperature=(.7,.8,.9)[k]); sf.write(f"voice/takes/{l['id']}_{k}.wav",w.squeeze().numpy(),m.sr); print(l['id'],k,round(w.shape[-1]/m.sr,2),flush=True)
else:
    torch.manual_seed(7); w=m.generate("Everyone in this palace works for me. The cooks, the guards, the horses. So who on earth gave that man a notebook, and why is he always standing behind me?"); sf.write('voice/king-base.wav',w.squeeze().numpy(),m.sr)
    subprocess.run(['ffmpeg','-v','error','-y','-i','voice/king-base.wav','-af',f'asetrate={int(m.sr*.83)},aresample={m.sr},atempo=1.12','voice/king-reference.wav'],check=True)
