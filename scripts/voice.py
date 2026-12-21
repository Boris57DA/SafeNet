"""Generate the four spoken beats for each scene with Piper 1.5.0."""
from piper import PiperVoice, SynthesisConfig
from pathlib import Path
import numpy as np
import subprocess, json, sys, wave, re
root=Path(__file__).resolve().parents[1]
def captions():
    return json.loads(subprocess.check_output(['node','scripts/dialogue.mjs'],cwd=root).decode('utf8'))
def generate(folder,lang):
    voice=PiperVoice.load(next(folder.glob(lang+'*.onnx')))
    sr=voice.config.sample_rate
    out=folder/'audio'
    out.mkdir(exist_ok=True)
    for i,c in enumerate(captions()):
        for j,s in enumerate(c[lang]):
            s=re.sub('[„“”"]','',s).replace('’',"'")
            target=out/f'{lang}-{i}-{j}.wav'
            data=[]
            for part in voice.synthesize(s,SynthesisConfig(length_scale=1.02,noise_scale=.46,noise_w_scale=.32)):
                if data:data.append(np.zeros(int(sr*.13)))
                data.append(part.audio_float_array)
            a=np.concatenate(data)
            loud,=np.nonzero(abs(a)>.012)
            a=a[max(0,loud[0]-1300):loud[-1]+2500]
            a*=min(.94/max(abs(a)),.135/np.sqrt(np.mean(a*a)))
            if len(a)/sr>4.5: print(lang,i,j,round(len(a)/sr,2),s,flush=True)
            with wave.open(str(target),'wb') as w:
                w.setparams((1,2,sr,0,'NONE',''))
                w.writeframes((a*32767).astype('<i2').tobytes())
        if i%5==0:print(lang,i,flush=True)
if __name__=='__main__':
    for lang in ['bg','en']:generate(Path(sys.argv[1]),lang)
