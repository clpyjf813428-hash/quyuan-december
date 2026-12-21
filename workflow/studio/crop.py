"""Exact 9:16 master in decoded RGB. Optional audio lift + safety check and post MP4. No network."""
from pathlib import Path
import argparse,subprocess as sp,json
def cmdline():
 p=argparse.ArgumentParser(description='Center a 16:9 recording, keeping an RGB-lossless master and the source audio stream.')
 p.add_argument('input',type=Path)
 p.add_argument('--out',type=Path,help='new MKV master, default <name>-9x16.mkv')
 p.add_argument('--verify',action='store_true',help='compare every cropped BGR24 pixel after decoding')
 p.add_argument('--publish',action='store_true',help='make a 1080x1920 AAC/AVC copy with an audio presence lift')
 p.add_argument('--guides',action='store_true',help='separate composition proof with guides, never on the master or publication copy')
 p.add_argument('--seconds',type=float,help='optional short test beginning at the input head')
 return p.parse_args()
def process(a):
 src=a.input.resolve(strict=True)
 out=(a.out or src.with_name(src.stem+'-9x16.mkv')).resolve()
 assert out.suffix.lower()=='.mkv'and out!=src and not out.exists(),'Choose a fresh .mkv output'
 out.parent.mkdir(exist_ok=True,parents=True)
 report=out.with_suffix('.json')
 assert not report.exists(),report
 probe=json.loads(sp.check_output(['ffprobe','-v','error','-show_entries','stream=width,height,codec_name,codec_type,pix_fmt,sample_aspect_ratio','-of','json',str(src)]))
 v=next(i for i in probe['streams']if i['codec_type']=='video')
 hasaudio=any(q['codec_type']=='audio' for q in probe['streams'])
 W,H=v['width'],v['height']
 assert v.get('sample_aspect_ratio','1:1')in ('0:1','1:1','N/A')and W>=H and abs(W/H-16/9)<.03,'Expected square-pixel 16:9 landscape'
 f=min(W//9,H//16);w=9*f;h=16*f;x=(W-w)//2;y=(H-h)//2
 assert w*16==h*9 and w>=9
 crop=f'format=bgr24,crop={w}:{h}:{x}:{y}:exact=1,setsar=1'
 ff=['ffmpeg','-v','error','-nostdin','-n','-xerror']
 lead=['-i',str(src)]
 if a.seconds is not None:
  assert a.seconds>0;lead+=['-t',str(a.seconds)]
 rec={'source':src.name,'width':W,'height':H,'pixel_format':v['pix_fmt'],'crop':[x,y,w,h],'fps':'passthrough','master':'libx264rgb qp=0 bgr24','audio':'copy'if hasaudio else 'none','safe_box_xyxy':[65,192,885,1555]}
 sp.run(ff+lead+['-map','0:v:0','-map','0:a:0?','-vf',crop,'-c:v','libx264rgb','-qp','0','-pix_fmt','bgr24','-fps_mode','passthrough','-preset','veryfast','-threads','6','-c:a','copy',str(out)],check=True)
 if a.verify:
  def digest(s):
   return sp.check_output(ff+s+['-map','0:v:0','-fps_mode','passthrough','-pix_fmt','bgr24','-c:v','rawvideo','-f','hash','-hash','sha256','-']).decode().strip()
  p=digest(lead+['-vf',crop]);q=digest(['-i',str(out)])
  assert p==q,(p,q);rec['cropped_rgb']=p;rec['decoded_rgb']=q
 lift='highpass=f=43,equalizer=f=2850:t=q:w=0.92:g=1.6,acompressor=threshold=0.25:ratio=1.6:attack=9:release=125:makeup=1.12,alimiter=limit=0.88:attack=4:release=60:level=0:latency=1'
 guide=',drawbox=x=65:y=192:w=820:h=1363:color=yellow@0.85:t=3,drawbox=x=886:y=0:w=194:h=1920:color=black@0.38:t=fill,drawbox=x=0:y=1556:w=886:h=364:color=black@0.38:t=fill'
 for enabled,proof,suffix in [(a.publish,False,'-抖音'),(a.guides,True,'-仅构图检查')]:
  if not enabled:continue
  path=out.with_name(out.stem+suffix+'.mp4')
  vf='scale=1080:1920:flags=lanczos+accurate_rnd:out_color_matrix=bt709:out_range=tv,setsar=1,format=yuv420p'+(guide if proof else '')
  args=ff+['-i',str(out),'-map','0:v:0','-map','0:a:0?','-vf',vf,'-c:v','libx264','-pix_fmt','yuv420p','-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709','-preset','fast','-crf','17','-threads','6','-movflags','+faststart']
  if hasaudio:args+=['-af',lift,'-ac','2','-ar','48000','-c:a','aac','-b:a','256k']
  sp.run(args+[str(path)],check=True);rec['proof'if proof else 'publish']=path.name
 report.write_text(json.dumps(rec,ensure_ascii=False,indent=2),'utf-8');print(json.dumps(rec,ensure_ascii=False))
if __name__=='__main__':process(cmdline())
