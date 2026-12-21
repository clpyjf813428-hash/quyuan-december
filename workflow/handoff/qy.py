"""Portable project CLI and read-only MCP stdio server. No model or network dependencies."""
from pathlib import Path
import argparse,sys,json,hashlib,subprocess,os,datetime
ROOT=Path(__file__).resolve().parent
def enc(x):return json.dumps(x,ensure_ascii=False,allow_nan=False)
def emit(data):print(enc(data),flush=True)
def meta():return json.loads((ROOT/'handoff.json').read_text('utf-8-sig'))
def entry(name):
 rec=meta()['artifacts'][name]
 path=(ROOT/rec['path']).resolve()
 if ROOT not in path.parents:raise ValueError('path outside project')
 return path,rec
def digest(file):
 h=hashlib.sha256()
 with file.open('rb')as f:
  for b in iter(lambda:f.read(4*1024**2),b''):h.update(b)
 return h.hexdigest()
def inspect(name,verify=False):
 p,rec=entry(name)
 o={'id':name,'path':rec['path'],'file':p.is_file()}
 if o['file']:
  a=p.stat()
  o.update(bytes=a.st_size,modified=datetime.datetime.fromtimestamp(a.st_mtime).astimezone().isoformat(timespec='seconds'))
  if verify and rec.get('sha256'):
   o['sha256']=digest(p);o['match']=o['sha256']==rec['sha256']
 o['state']='missing' if not o['file'] else 'verified' if o.get('match') else 'mismatch' if o.get('match')is False else 'present'
 return o
def query(action,name=None):
 m=meta()
 if action=='context':return {'context':(ROOT/'HANDOFF.md').read_text('utf-8-sig'),'milestones':m['milestones'],'next':m['next']}
 if action=='help':return {'commands':['status','list','context','path <id>','check [id|all]','render --out NEW_DIR [--music FILE] [--at SECONDS] [--proof]','crop FILE --out NEW_FILE.mkv [--publish] [--guides]','mcp'],'example':r'python qy.py check api','contract':'One JSON document on stdout, UTF-8. Return code 0 on success, 1 on a failed check, 2 on usage or runtime error. In mcp mode, one JSON-RPC request per line.','mcp':'stdio tools project_status, project_context, project_file, project_check. No write operations.','revision':m['revision']}
 if action=='list':return m
 if action=='path':
  p,rec=entry(name)
  return dict(inspect(name),absolute=str(p),description=rec['description'])
 if action not in ('status','check'):raise ValueError('Unknown action')
 names=list(m['artifacts'])if name in (None,'all')else[name]
 data=[inspect(k,action=='check')for k in names]
 return dict(project=m['project'],revision=m['revision'],milestones=m['milestones'],next=m['next'],files=data,ok=all(v['state']in ['present','verified']for v in data),hashed=sum('match' in v for v in data))
def edit(ns):
 kit=ROOT.parent/'studio'
 if not kit.is_dir():raise FileNotFoundError('Editing kit not exported yet')
 out=Path(ns.out).expanduser().resolve()
 if out.exists():raise FileExistsError('Choose a new output path')
 if ns.action=='render':
  venv=ROOT/'.venv/Scripts/python.exe'
  source=ROOT.parent/'实机底片'
  for name in ['b01','b02','b07']:
   for f in ('take.mkv','qyfilm_'+name+'.wav'):
    if not(source/name/f).is_file():raise FileNotFoundError(str(source/name/f))
  cmd=[str(venv) if venv.is_file() else sys.executable,str(kit/'build.py'),'--source',str(source),'--out',str(out)]
  if ns.proof:cmd+=['--proof']
  if ns.music:cmd+=['--music',str(Path(ns.music).resolve(strict=True)),'--at',str(ns.at)]
 else:
  cmd=[sys.executable,str(kit/'crop.py'),str(Path(ns.input).resolve(strict=True)),'--out',str(out),'--verify']
  if ns.publish:cmd+=['--publish']
  if ns.guides:cmd+=['--guides']
 proc=subprocess.run(cmd,cwd=kit,stdout=sys.stderr)
 if proc.returncode:raise RuntimeError('Child process failed '+str(proc.returncode))
 return dict(output=str(out),ok=out.exists())
def mcp():
 opts={'project_status':('status','Current local project milestones and artifact presence.'),'project_context':('context','Read the campus handoff and review constraints.'),'project_file':('path','Get a named artifact path, for example bell or film.'),'project_check':('check','Verify one artifact with the pinned SHA-256 digest.')}
 def spec(k):
  params=k in ('project_file','project_check')
  return {'name':k,'description':opts[k][1],'inputSchema':{'type':'object','properties':{'id':{'type':'string','enum':list(meta()['artifacts'])}}if params else {},'required':['id']if params else [],'additionalProperties':False}}
 for line in sys.stdin:
  req={}
  try:
   req=json.loads(line)
   if not isinstance(req,dict):req={};raise ValueError('Invalid request')
   if 'id'not in req:continue
   method=req['method'];a=req.get('params',{})
   if method=='initialize':
    v=a.get('protocolVersion','2025-06-18')
    result={'protocolVersion':v if v in ('2024-11-05','2025-03-26','2025-06-18','2025-11-25')else '2025-06-18','capabilities':{'tools':{}},'serverInfo':{'name':'quyuan-campus','version':'1.0.0'}}
   elif method=='ping':result={}
   elif method=='tools/list':result={'tools':[spec(k)for k in opts]}
   elif method=='tools/call':
    name=a['name'];who=a.get('arguments',{}).get('id')
    if name in ('project_file','project_check')and who not in meta()['artifacts']:raise ValueError('Use an id from project_status')
    ans=query(opts[name][0],who)
    result={'content':[{'type':'text','text':enc(ans)}],'isError':ans.get('ok')is False and name=='project_check'}
   else:
    emit({'jsonrpc':'2.0','id':req['id'],'error':{'code':-32601,'message':'Method not found'}});continue
   emit({'jsonrpc':'2.0','id':req['id'],'result':result})
  except Exception as e:emit({'jsonrpc':'2.0','id':req.get('id'),'error':{'code':-32602,'message':str(e)}})
def main():
 ap=argparse.ArgumentParser();sub=ap.add_subparsers(dest='action')
 for x in ('help','list','context','status','mcp'):sub.add_parser(x)
 sub.add_parser('path').add_argument('id')
 sub.add_parser('check').add_argument('id',nargs='?',default='all')
 r=sub.add_parser('render');r.add_argument('--out',required=True);r.add_argument('--music');r.add_argument('--proof',action='store_true');r.add_argument('--at',type=float,default=6)
 c=sub.add_parser('crop');c.add_argument('input');c.add_argument('--out',required=True);c.add_argument('--publish',action='store_true');c.add_argument('--guides',action='store_true')
 a=ap.parse_args()
 if a.action=='mcp':mcp();return 0
 try:
  data=edit(a)if a.action in ('render','crop')else query(a.action or 'status',getattr(a,'id',None))
  emit(data)
  return int(a.action=='check' and data.get('ok')is False)
 except Exception as e:
  emit({'ok':False,'error':str(e)});return 2
if __name__=='__main__':
 for s in [sys.stdin,sys.stdout,sys.stderr]:
  if hasattr(s,'reconfigure'):s.reconfigure(encoding='utf-8')
 sys.exit(main())
