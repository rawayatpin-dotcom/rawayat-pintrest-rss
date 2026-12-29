import torch,warnings,soundfile as sf; warnings.filterwarnings('ignore')
from chatterbox.tts_turbo import ChatterboxTurboTTS as M
torch.set_num_threads(4); m=M.from_local('cbt','cpu'); m.prepare_conditionals('voice/king-reference.wav',norm_loudness=False)
for k in range(4):
    torch.manual_seed(20+k); w=m.generate("Don't let the historian know.",temperature=(.7,.8,.9,1.)[k]); sf.write(f"voice/takes/l11_{k}.wav",w.squeeze().numpy(),m.sr); print('KING',k,round(w.shape[-1]/m.sr,2),flush=True)
