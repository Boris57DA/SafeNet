"""Build the spoken dialogue in an external folder. Only fictional lines go to speech synthesis."""
from pathlib import Path
import asyncio, json, re, sys, subprocess, hashlib
import edge_tts, imageio_ffmpeg
import numpy as np

ROOT = Path(__file__).resolve().parent
voices = {
    'bg': {'R':'bg-BG-KalinaNeural','M':'bg-BG-KalinaNeural','N':'bg-BG-BorislavNeural'},
    'en': {'R':'en-US-AvaNeural','M':'en-US-JennyNeural','N':'en-US-GuyNeural'}
}
def script(lang):
    scenes=[]
    for row in (ROOT/f'dialogue-{lang}.txt').read_text(encoding='utf8').strip().splitlines():
        # English dialogue uses a colon after the character initial.
        def line(s):
            if lang=='bg' and s[0] in 'MN': return (s[0],s[1:])
            if lang=='en' and s[:2] in ('N:','M:'):return (s[0],s[2:])
            return ('R',s)
        scenes.append([line(s) for s in row.split('|')])
    assert len(scenes)==33 and all(len(r)==6 for r in scenes)
    return scenes

def normal(text):
    return re.sub(r'[^\w]','',text.lower())

async def record(folder,lang,role,rate,rows):
    voice=voices[lang][role]
    pitch={'R':'-3Hz','N':'+10Hz','M':'+16Hz'}[role]
    parts=[s.replace('„','').replace('“','').replace('’',"'") for i,j,s in rows]
    request='\n'.join(parts)
    name=hashlib.sha256((voice+rate+pitch+request).encode()).hexdigest()[:20]
    path=folder/(name+'.mp3')
    meta=path.with_suffix('.json')
    if not meta.exists():
        for n in range(4):
            try:
                words=[]
                with path.open('wb') as audio:
                    tts=edge_tts.Communicate(request,voice,rate=rate,pitch=pitch,boundary='WordBoundary')
                    async for part in tts.stream():
                        if part['type']=='audio': audio.write(part['data'])
                        elif part['type']=='WordBoundary':words.append(part)
                if not words: raise ValueError('missing timings')
                meta.write_text(json.dumps(words))
                break
            except Exception:
                if n==3: raise
                await asyncio.sleep(2**n)
    words=json.loads(meta.read_text())
    # Match the spoken text before cutting. Keep the pause inside each sentence.
    cuts=[0];offset=0
    for part in parts[:-1]:
        t=''
        while offset<len(words) and len(t)<len(normal(part)):
            t+=normal(words[offset]['text']);offset+=1
        if t!=normal(part) or offset>=len(words) or words[offset]['offset']-words[offset-1]['offset']-words[offset-1]['duration']<1200000:
            for row in rows:await record(folder,lang,role,rate,[row])
            return
        cuts.append(int((words[offset]['offset']+words[offset-1]['offset']+words[offset-1]['duration'])*.5*24000/1e7))
    data=subprocess.check_output([imageio_ffmpeg.get_ffmpeg_exe(),'-v','error','-i',str(path),'-ar','24000','-ac','1','-f','s16le','-'])
    samples=np.frombuffer(data,dtype='<i2').astype(float)
    cuts.append(len(samples))
    for k,(i,j,s) in enumerate(rows):
        a=samples[cuts[k]:cuts[k+1]]
        loud,=np.nonzero(abs(a)>160)
        if not len(loud):
            raise ValueError(f'No speech in {lang} scene {i} line {j} from {path}')
        a=a[max(0,loud[0]-1800):loud[-1]+3100].copy()
        a*=min(29400/max(abs(a)),4100/np.sqrt(np.mean(a*a)))
        np.save(folder/f'{lang}-{i}-{j}.npy',a)

async def generate(folder,lang):
    folder.mkdir(exist_ok=True,parents=True)
    groups={}
    for i,scene in enumerate(script(lang)):
        for j,(role,line) in enumerate(scene):
            rate= (10 if role=='M' else 6 if role=='N' else 8) if lang=='bg' else 3
            if (i,j) in [(0,4),(3,2),(20,2),(28,2),(21,5),(26,2),(32,5)]:rate-=8
            if i in (27,30,31):rate+=4
            groups.setdefault((role,f'{rate:+}%'),[]).append((i,j,line))
    for (role,rate),rows in groups.items():
        for start in range(0,len(rows),10):
            await record(folder,lang,role,rate,rows[start:start+10])
            print(lang,role,rate,start,flush=True)
    for i in range(33):
        a=[len(np.load(folder/f'{lang}-{i}-{j}.npy'))/24000 for j in range(6)]
        print(i,round(sum(a),2),round(min(a),2))
if __name__=='__main__':
    asyncio.run(generate(Path(sys.argv[1]),sys.argv[2]))