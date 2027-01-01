import json, os, numpy as np
from PIL import Image
S=os.path.join(os.path.dirname(os.path.abspath(__file__)),'src/'); k=json.load(open(S+'sky.json'))
for n in ('clear','cloud'):
    w,h=k[n]['w'],k[n]['h']; a=np.frombuffer(open(S+n+'.raw','rb').read(),np.uint8).reshape(h,w,4); Image.fromarray(a if n=='cloud' else a[:,:,:3]).save(S+n+'.png'); print(n,w,h)
