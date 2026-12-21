"""Local editor's reversible video preset. No game launch, no Workshop access. Prepare and restore with game closed."""
from pathlib import Path
import re,sys,shutil,hashlib,json,subprocess as sp,os,argparse
HERE=Path(__file__).resolve().parent
def sha(p):
 h=hashlib.sha256()
 with p.open('rb') as f:
  for chunk in iter(lambda:f.read(1024**2),b''):h.update(chunk)
 return h.hexdigest()
def closed():
 if os.name!='nt':raise RuntimeError('Windows only. Use manual cfg installation on other systems.')
 v=sp.check_output(['tasklist','/FI','IMAGENAME eq left4dead2.exe','/FO','CSV'],creationflags=sp.CREATE_NO_WINDOW)
 if b'left4dead2.exe' in v.lower():raise RuntimeError('Close the game first.')
def settings(g,steam=None):
 ans={}
 for key in ['addonlist.txt','cfg/config.cfg','cfg/video.txt','cfg/videodefaults.txt','cfg/video.bak']:
  p=g/key
  if p.is_file() and p.resolve().is_relative_to(g):ans['game/'+key]=p
 if steam:
  for p in steam.glob('userdata/*/550/remote/cfg/config.cfg'):
   if p.is_file() and p.resolve().is_relative_to(steam):ans['steam/'+p.relative_to(steam).as_posix()]=p
 return ans
def files():
 return [p for p in sorted((HERE/'left4dead2').rglob('*'))if p.is_file()and p.suffix in ('.cfg','.nut')and p.name.lower().startswith(('qy_studio.','qyfilm_b'))]
def persist(file,m):
 temp=file.with_suffix('.part')
 with temp.open('x',encoding='utf8')as f:json.dump(m,f,indent=1,ensure_ascii=False)
 os.replace(temp,file)
def replace(p,data):
 tmp=p.with_name(p.name+'.qy-video-tmp')
 with tmp.open('xb')as f:f.write(data)
 os.replace(tmp,p)
def game(path):
 p=path.expanduser().resolve(strict=True)
 if p.name.lower()!='left4dead2' or not (p/'cfg/video.txt').is_file()or not (p/'cfg/config.cfg').is_file():raise ValueError('Choose the inner left4dead2 directory, with cfg/video.txt')
 return p
def prepare(g,b,s):
 closed()
 if b.exists() or b.is_relative_to(g):raise FileExistsError('Choose a fresh backup directory outside the game')
 if s and not(s/'userdata').is_dir():raise ValueError('Steam root should contain userdata')
 reserved=[];existing=[]
 for src in files():
  key=src.relative_to(HERE/'left4dead2').as_posix();target=g/key
  if not target.resolve().is_relative_to(g):raise ValueError(key)
  if target.exists():
   if sha(src)!=sha(target):raise FileExistsError('Different file exists: '+key)
   existing.append(key)
  else:reserved.append((key,src))
 for tag in ['b01','b02','b07','b09']:
  if any(g.glob('qyfilm_'+tag+'*')):raise FileExistsError('Archive the previous take '+tag+' first')
 v=g/'cfg/video.txt';body=v.read_bytes()
 for k,num in [('cpu_level',2),('gpu_level',3),('gpu_mem_level',2),('mat_antialias',8),('mat_aaquality',0),('mat_forceaniso',16),('mat_vsync',0),('mat_grain_scale_override',0)]:
  body,n=re.subn(b'("setting\\.'+k.encode()+br'"\s*")[^"]*"',lambda m:m[1]+str(num).encode()+b'"',body)
  if n!=1:raise ValueError('Video settings differ at '+k+'; nothing changed')
 b.mkdir(parents=True,exist_ok=False)
 record=dict(game=str(g),steam=str(s)if s else None,original={},created={},preexisting=existing)
 for k,p in settings(g,s).items():
  t=b/'before'/k;t.parent.mkdir(exist_ok=True,parents=True);shutil.copy2(p,t)
  if sha(p)!=sha(t):raise IOError('Backup failed')
  record['original'][k]=sha(t)
 persist(b/'backup.json',record)
 for key,src in reserved:
  p=g/key;p.parent.mkdir(exist_ok=True,parents=True)
  with p.open('xb')as f:f.write(src.read_bytes())
  if sha(src)!=sha(p):raise IOError(key)
  record['created'][key]=sha(p);persist(b/'backup.json',record)
 replace(v,body)
 print('Prepared local studio. Restore from',b,'after closing the game.')
def restore(b):
 closed()
 d=json.loads((b/'backup.json').read_text('utf8'))
 g=game(Path(d['game']));s=Path(d['steam']).resolve()if d['steam']else None
 items=settings(g,s)
 for k,h in d['original'].items():
  if k not in items or sha(b/'before'/k)!=h:raise RuntimeError('Invalid backup or missing target: '+k)
 allowed={p.relative_to(HERE/'left4dead2').as_posix()for p in files()}
 for key,h in d['created'].items():
  p=g/key
  if key not in allowed or not p.resolve().is_relative_to(g):raise ValueError(key)
  if p.exists() and sha(p)!=h:raise RuntimeError('Modified studio script, keep a copy and inspect first: '+key)
 if d.get('restored'):raise RuntimeError('Already restored')
 after=b/'after';after.mkdir(exist_ok=True)
 for k,h in d['original'].items():
  p=items[k]
  if sha(p)!=h:
   saved=after/k;saved.parent.mkdir(exist_ok=True,parents=True)
   if not saved.exists():shutil.copy2(p,saved)
   if sha(saved)!=sha(p):raise RuntimeError('Conflicting post-session backup: '+k)
   replace(p,(b/'before'/k).read_bytes())
  if sha(p)!=h:raise RuntimeError(k)
 for k,h in d['created'].items():
  p=g/k
  if p.is_file() and sha(p)==h:
   saved=after/'studio'/k;saved.parent.mkdir(exist_ok=True,parents=True);shutil.copy2(p,saved)
   if sha(saved)==sha(p)==h:p.unlink()
 d['restored']=True;persist(b/'backup.json',d)
 print('Restored',len(d['original']),'settings. Kept all original and recorded movie files.')
if __name__=='__main__':
 ap=argparse.ArgumentParser();sub=ap.add_subparsers(dest='op',required=True)
 a=sub.add_parser('prepare');a.add_argument('game',type=Path);a.add_argument('backup',type=Path);a.add_argument('--steam',type=Path)
 a=sub.add_parser('restore');a.add_argument('backup',type=Path)
 ns=ap.parse_args();b=ns.backup.expanduser().resolve()
 if ns.op=='prepare':prepare(game(ns.game),b,ns.steam.resolve()if ns.steam else None)
 else:restore(b)
