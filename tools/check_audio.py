#!/usr/bin/env python3
"""Listen to a finished lecture with speech recognition and list the words that did not come through.

    WORK/v/bin/python tools/check_audio.py day-009 WORK

Expect numbers, names and Arabic words in the list. Anything else is a word the voice says badly: spell it
differently in SAY, or give its sounds in SOUND, in build_lesson.py.
"""
import sherpa_onnx,json,subprocess,numpy as np,glob,sys,re,pathlib
D=glob.glob(sys.argv[2]+'/asr/*base.en')[0]
r=sherpa_onnx.OfflineRecognizer.from_whisper(encoder=D+'/base.en-encoder.int8.onnx',decoder=D+'/base.en-decoder.int8.onnx',tokens=D+'/base.en-tokens.txt',num_threads=3)
L=str(pathlib.Path(__file__).resolve().parent.parent/'docs/lessons'/sys.argv[1])+'/'
a=np.frombuffer(subprocess.run(['ffmpeg','-loglevel','error','-i',L+'lecture.mp3','-ar','16000','-ac','1','-f','f32le','-'],capture_output=True).stdout,np.float32)
T=[t for t in json.load(open(L+'transcript.json'))['turns'] if 'w' in t]
n=lambda s:re.sub(r'[^a-z ]','',s.lower().replace('-',' ')).split()
bad=tot=0
for i,t in enumerate(T):
    x=[s for s in t['s'] if 'x' in s]; b=x[0]['t']; e=T[i+1]['s'][0]['t'] if i+1<len(T) else len(a)/16000
    e=min(e,b+28); st=r.create_stream(); st.accept_waveform(16000,a[int(b*16000):int(e*16000)]); r.decode_stream(st)
    src=' '.join(s['x'] for s in x); m=set(n(src))-set(n(st.result.text)); tot+=len(n(src)); bad+=len(m)
    if m and e-b<27.5: print(f'{b:.0f}',sorted(m),'|',st.result.text.strip()[:230])
print(f'{bad} of {tot} words differ')
