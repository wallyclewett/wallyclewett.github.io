# Does the sound land with the picture in the finished file? Onsets in its own audio, against the moments the picture turns.
import subprocess, numpy as np, sys
f=sys.argv[1]; SR=48000
y=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f,'-f','f32le','-ac','1','-ar','48000','-'],capture_output=True).stdout,np.float32).astype(float); print('sound',len(y)/SR,'s')
hop=240; n=len(y)//hop; w=np.hanning(1024); S=np.array([np.log1p(300*np.abs(np.fft.rfft(y[i*hop:i*hop+1024]*w))) for i in range(n-5)]); flux=np.maximum(0,np.diff(S,axis=0)).sum(1); flux/=np.median(flux)
for t,what in [(.375,'"Any"'),(1.5,'"there?"'),(3.75,'surf lands'),(6.75,'swim'),(9.0,'paddle'),(11.25,'"noth-"'),(13.5,'sail'),(16.5,'walk'),(19.125,'"Good night"'),(22.125,'sail hops into its icon'),(22.5,'sandbank'),(22.875,'paddle'),(23.25,'swim'),(23.625,'surf'),(24.0,'pull back to the monitor'),(27.0,'TV bobs up'),(27.375,'phone bobs up'),(31.5,'"Any good tomorrow?"'),(33.0,'the line bends'),(33.9375,'the name ends')]:
    a=int((t-.09)*SR/hop); b=int((t+.09)*SR/hop); k=a+int(np.argmax(flux[a:b])); print(f'{t:8.3f}  {what:28s} heard at {(k*hop+512)/SR:7.3f}  ({((k*hop+512)/SR-t)*1000:+4.0f} ms)  strength {flux[k]:.1f}')
