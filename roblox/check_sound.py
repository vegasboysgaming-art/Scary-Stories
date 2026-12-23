"""Listens to the finished mix and compares it with the script, line by line."""
import json,os,sys;R=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,R+'/../series')
import soundfile as sf,dialogue as D
T=json.load(open(R+'/build/timeline.json'));x,s=sf.read(sys.argv[1] if len(sys.argv)>1 else R+'/build/sound.wav');x=x.mean(1)[::2].astype('float32')
for l in T['lines']:
    q,g=D.heard_ok(x[int((l['start']-.05)*24000):int((l['end']+.15)*24000)],l['text']);print(f"{l['id']:4}{q:.2f}",'' if q>.93 else f"{l['text']!r} heard {g!r}")
