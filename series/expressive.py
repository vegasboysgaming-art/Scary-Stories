"""Chatterbox (MIT) speech through onnxruntime. Greedy decoding, so the same line always gives the same audio."""
import os
import numpy as np, onnxruntime as ort
from tokenizers import Tokenizer
SR=24000; START,STOP=6561,6562
class Expressive:
    def __init__(s,d=os.path.expanduser('~/.scary/chatterbox')):
        o=ort.SessionOptions(); o.log_severity_level=3; f=lambda n: ort.InferenceSession(f'{d}/{n}.onnx',o,providers=['CPUExecutionProvider'])
        s.enc,s.emb,s.lm,s.dec=f('speech_encoder'),f('embed_tokens'),f('language_model_q4'),f('conditional_decoder')
        s.tok=Tokenizer.from_file(d+'/tokenizer.json'); s.refs={}
    def say(s,ref,text,exaggeration=.5,penalty=1.2):
        """ref = (name, 24 kHz mono samples of the character)"""
        if ref[0] not in s.refs: s.refs[ref[0]]=s.enc.run(None,{'audio_values':ref[1][None].astype('float32')})
        cond,ptok,xv,feat=s.refs[ref[0]]
        ids=np.array([s.tok.encode(text).ids],dtype='int64'); pos=np.where(ids>=START,0,np.arange(ids.shape[1])[None]-1); ex=np.array([exaggeration],'float32')
        e=s.emb.run(None,{'input_ids':ids,'position_ids':pos,'exaggeration':ex})[0]; e=np.concatenate((cond,e),1)
        t=next(i.type for i in s.lm.get_inputs() if i.name.startswith('past')); dt='float16' if '16' in t else 'float32'
        past={i.name:np.zeros((1,16,0,64),dt) for i in s.lm.get_inputs() if i.name.startswith('past')}
        mask=np.ones((1,e.shape[1]),'int64'); out=[START]; lim=int(60+len(text)*4)
        for i in range(lim):
            lg,*pr=s.lm.run(None,{'inputs_embeds':e,'attention_mask':mask,**past}); l=lg[0,-1].astype('float32').copy()
            u=np.unique(out); l[u]=np.where(l[u]<0,l[u]*penalty,l[u]/penalty); n=int(l.argmax()); out.append(n)
            if n==STOP: break
            e=s.emb.run(None,{'input_ids':np.array([[n]],'int64'),'position_ids':np.array([[i+1]],'int64'),'exaggeration':ex})[0]
            mask=np.concatenate((mask,np.ones((1,1),'int64')),1); past=dict(zip(past,pr))
        else: raise RuntimeError('speech did not finish: '+text)
        sp=np.concatenate((ptok,np.array([out[1:-1]],'int64')),1)
        return s.dec.run(None,{'speech_tokens':sp,'speaker_embeddings':xv,'speaker_features':feat})[0].squeeze()
