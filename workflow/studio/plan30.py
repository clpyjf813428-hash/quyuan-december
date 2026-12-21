"""All intervals are half-open and timed in frames at 30 fps."""
from pathlib import Path
import argparse,json,csv
HOME=Path(__file__).resolve().parent
FPS=30
SHOTS=[('b01',6,60,5.5,'C 楼前 · 来不及回头'),('b01',141,180,5.5,'广场 · 尸潮'),('b02',52,180,4.8,'C 楼 · 穿楼口'),('b07',21,240,5.3,'西操 · 西直道'),('b01',435,240,5.5,'西门 · 末班车')]
CUTS=[sum(s[2]for s in SHOTS[:i])for i in range(len(SHOTS)+1)]
GUNS=[75+15*j for j in range(10)]+[285+15*j for j in range(9)]+[510+15*j for j in range(10)]
assert CUTS==[0,60,240,420,660,900]
def setup():
 ap=argparse.ArgumentParser()
 auto=next((p for p in (HOME/'source',HOME.parent/'实机底片',HOME.parent)if(p/'b01/take.mkv').is_file()),HOME/'source')
 ap.add_argument('--source',type=Path,default=auto,help='contains b01, b02, b07 directories')
 ap.add_argument('--out',type=Path,default=HOME/'output')
 ap.add_argument('--music',type=Path,help='local copy of track 29, Brainiac Maniac (in-game)')
 ap.add_argument('--at',type=float,default=6.000,help='music in-point in seconds')
 ap.add_argument('--cues',type=Path,default=HOME/'bells')
 ap.add_argument('--proof',action='store_true',help='render selected frames only')
 ap.add_argument('--clean',action='store_true',help='without titles, with live game HUD')
 ap.add_argument('--video',action='store_true',help='render picture only')
 ap.add_argument('--audio',action='store_true',help='mix sound only')
 ap.add_argument('--mux',action='store_true',help='combine existing video and audio')
 args=ap.parse_args();args.out.mkdir(exist_ok=True,parents=True)
 return args
def edl(path,at=6.0):
 with (path/'剪辑时间表.csv').open('w',encoding='utf-8-sig',newline='')as f:
  w=csv.writer(f);w.writerow(['镜号','位置','片中入帧','片中出帧不含','底片','底片入帧','底片出帧不含','取原声提前毫秒','片中射击帧','入点秒','曲中秒'])
  for i,(b,s,l,a,n)in enumerate(SHOTS):
   k=CUTS[i];w.writerow([i+1,n,k,k+l,b,s,s+l,round(a/30*1000,1),' '.join(str(t)for t in GUNS if k<=t<k+l),k/30,at+k/30])
 with (path/'鼓点.csv').open('w',encoding='utf-8-sig',newline='')as f:
  w=csv.writer(f);w.writerow(['片中帧','片中秒','原曲秒','小节重拍','切镜','扳机'])
  for i in range(0,900,15):w.writerow([i,i/30,i/30+at,int(i%60==0),int(i in CUTS),int(i in GUNS)])
