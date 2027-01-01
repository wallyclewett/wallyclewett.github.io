import subprocess, numpy as np, sys
def read(f): return np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f,'-f','f32le','-ac','2','-ar','48000','-'],capture_output=True).stdout,np.float32).reshape(-1,2).astype(float)
for k in ['mix','piano','pluck','pad','bass','drum','bell','air','sea','wave','foley','rush']:
    y=read(f'stems/{k}.wav'); L,R=y.std(0); print(k.ljust(6),'left',round(20*np.log10(L+1e-9),1),'right',round(20*np.log10(R+1e-9),1),' left minus right',round(20*np.log10(L/R),1))
