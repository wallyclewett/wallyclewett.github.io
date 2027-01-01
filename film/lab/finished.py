# Check the finished file itself: length, every frame, its timing, colour, and the sound as it will be heard. finished.py <film.mp4>
import subprocess, json, sys, re
f=sys.argv[1]; run=lambda *a: subprocess.run(a,capture_output=True,text=True)
j=json.loads(run('ffprobe','-v','error','-show_streams','-show_format','-of','json',f).stdout); v=[s for s in j['streams'] if s['codec_type']=='video'][0]; a=[s for s in j['streams'] if s['codec_type']=='audio'][0]
print('picture',v['codec_name'],v['profile'],v['pix_fmt'],f"{v['width']}x{v['height']}",v['avg_frame_rate'],v.get('color_space'),v.get('color_primaries'),v.get('color_transfer'),v.get('color_range'),'length',v['duration'],'starts',v['start_time'])
print('sound',a['codec_name'],a['sample_rate'],a['channels'],'channels, length',a['duration'],'starts',a['start_time'],'| file',round(int(j['format']['size'])/1e6,1),'MB,',round(int(j['format']['bit_rate'])/1e6,1),'Mbit/s')
ts=[float(x) for x in run('ffprobe','-v','error','-select_streams','v','-show_entries','frame=best_effort_timestamp_time','-of','csv=p=0',f).stdout.replace(',','').split()]
gaps=[round(b-c,5) for c,b in zip(ts,ts[1:])]; print(len(ts),'frames decoded; gaps from',min(gaps),'to',max(gaps))
e=run('ffmpeg','-hide_banner','-nostats','-i',f,'-vn','-af','ebur128=peak=true','-f','null','-').stderr; tail=e[e.rfind('Summary:'):]; print('loudness',re.search(r'I:\s+(\S+ LUFS)',tail)[1],'range',re.search(r'LRA:\s+(\S+ LU)',tail)[1],'true peak',re.search(r'Peak:\s+(\S+ dBFS)',tail)[1])
print('decode faults:',(run('ffmpeg','-v','error','-i',f,'-f','null','-').stderr.strip() or 'none')[:300])
