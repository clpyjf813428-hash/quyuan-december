from pathlib import Path
import hashlib,json
def sha(p):
 h=hashlib.sha256()
 with p.open("rb")as f:
  for v in iter(lambda:f.read(1024**2),b""):h.update(v)
 return h.hexdigest()
def read(p):return json.loads(p.read_text("utf-8-sig"))
import subprocess as sp, re,sys,struct
def pack(tag):
 assert re.fullmatch('[ab][0-9][0-9]',tag),tag
 p=Path(tag).resolve();assert p.parent==Path.cwd()
 src=sorted(p.glob('*.tga'));dst=p/'take.mkv';log=p/'video-check.json'
 if log.is_file() and not src:
  assert sha(dst)==read(log)['sha256'];return
 assert len(src)>0 and src==[p/f'qyfilm_{tag}{i:04d}.tga' for i in range(len(src))],tag
 wav=p/f'qyfilm_{tag}.wav'
 with src[0].open('rb') as fh:
  hd=fh.read(18);W,H=struct.unpack('<HH',hd[12:16]);assert hd[16]==24
 assert all(i.stat().st_size==W*H*3+18 and not i.is_symlink() for i in src)
 inp=['-f','image2','-framerate','30','-i',str(p/f'qyfilm_{tag}%04d.tga')]
 ff=['ffmpeg','-v','error','-nostdin','-xerror']
 if dst.exists():raise FileExistsError('Use a fresh take directory')
 if not dst.exists():
  sp.run(ff+['-n']+inp+['-i',str(wav),'-map','0:v','-map','1:a','-c:v','libx264rgb','-pix_fmt','bgr24','-preset','ultrafast','-qp','0','-threads','6','-g','30','-c:a','copy',str(dst)],check=True)
 def digest(args):
  return sp.check_output(ff+args+['-map','0:v:0','-fps_mode','passthrough','-pix_fmt','bgr24','-f','hash','-hash','sha256','-']).decode().strip().split('=')[-1]
 a=digest(inp);b=digest(['-i',str(dst)]);assert a==b
 data=dict(name=tag,frames=len(src),size=[W,H],fps=30,raw_bgr24_sha256=a,mkv_decoded_bgr24_sha256=b,pcm_source_file_sha256=sha(wav),sha256=sha(dst),lossless=True)
 log.write_text(json.dumps(data,indent=2),'utf8')
 print(tag,W,H,len(src),'verified',round(dst.stat().st_size/1048576),flush=True)
if __name__=='__main__':
 for name in sys.argv[1:]:pack(name)
