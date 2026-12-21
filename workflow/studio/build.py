"""Run python build.py --help. No upload or local game writes."""
from plan30 import *
from style30 import portrait,cv2,np
from mix30 import mix
from concurrent.futures import ThreadPoolExecutor
import subprocess as sp,sys,time
PICKS=[0,28,42,53,59,60,75,120,193,230,240,280,321,400,419,420,470,510,548,593,658,660,722,778,790,828,875,899]
def frames(args,selection=None):
 for i,(b,s,l,a,name)in enumerate(SHOTS):
  p=args.source/b/'take.mkv'
  cap=cv2.VideoCapture(str(p),cv2.CAP_FFMPEG,[cv2.CAP_PROP_N_THREADS,4])
  assert cap.isOpened() and abs(cap.get(cv2.CAP_PROP_FPS)-30)<1e-6,p
  # Matroska timebases can round a seek by one frame. Decode from frame zero.
  for j in range(s):assert cap.grab(),(p,j)
  for t in range(l):
   assert cap.grab(),(p,s+t)
   k=CUTS[i]+t
   if selection is not None and k not in selection:continue
   ok,img=cap.retrieve();assert ok
   yield k,img
  cap.release()
def proof(args):
 path=args.out/'proof';path.mkdir(exist_ok=True)
 gallery=[]
 for k,im in frames(args,set(PICKS)):
  t=portrait(im,k,args.clean);cv2.imwrite(str(path/f'{k:03}.jpg'),t,[cv2.IMWRITE_JPEG_QUALITY,97])
  gallery.append(cv2.resize(t,(243,432),interpolation=cv2.INTER_AREA))
  if k in (28,42,53,60,75,120,420,510):
   cv2.imwrite(str(path/f'cover{k}.jpg'),portrait(im,k,cover=True),[cv2.IMWRITE_JPEG_QUALITY,97])
 for i in range(0,len(gallery),10):
  g=gallery[i:i+10];n=(len(g)+1)//2
  cv2.imwrite(str(path/f'grid{i}.jpg'),np.vstack([np.hstack(g[:n]),np.hstack(g[n:])]),[cv2.IMWRITE_JPEG_QUALITY,95])
def film(args):
 p=args.out/'picture.mp4'
 proc=sp.Popen(['ffmpeg','-nostdin','-y','-loglevel','error','-f','rawvideo','-s:v','1080x1920','-r','30','-pix_fmt','bgr24','-i','-','-vf','scale=in_range=full:out_range=tv:out_color_matrix=bt709:flags=lanczos+accurate_rnd+full_chroma_int,format=yuv420p','-an','-c:v','libx264','-threads','10','-preset','slow','-crf','15.5','-profile:v','high','-level:v','4.1','-keyint_min','12','-g','60','-force_key_frames','2,8,14,22,26','-maxrate','16M','-bufsize','20M','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart',str(p)],stdin=sp.PIPE)
 t0=time.monotonic()
 try:
  with ThreadPoolExecutor(max_workers=3)as pool:
   queue=[]
   for k,im in frames(args):
    queue.append(pool.submit(portrait,im,k,args.clean))
    if len(queue)>=5:proc.stdin.write(queue.pop(0).result().tobytes())
    if k%90==0:print(k,round(time.monotonic()-t0,2),flush=True)
   for r in queue:proc.stdin.write(r.result().tobytes())
   assert k==899
 finally:proc.stdin.close();rc=proc.wait()
 assert rc==0
def mux(a):
 for nm,suffix in [('source','-无配乐'),('master','')]:
  if nm=='master' and not a.music:continue
  out=a.out/('闭馆铃-Taffy实机'+suffix+'.mp4')
  sp.run(['ffmpeg','-y','-nostdin','-loglevel','error','-i',str(a.out/'picture.mp4'),'-i',str(a.out/(nm+'.wav')),'-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-ar','48000','-ac','2','-b:a','256k','-movflags','+faststart','-metadata','title=闭馆铃 · 曲师大日照校区','-t','30',str(out)],check=True)
  print(out,out.stat().st_size,flush=True)
if __name__=='__main__':
 a=setup();edl(a.out,a.at)
 if a.proof:proof(a)
 elif a.audio:mix(a)
 elif a.video:film(a)
 elif a.mux:mux(a)
 else:mix(a);film(a);mux(a)
