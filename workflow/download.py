"""Quyuan December | Copyright (c) 2026 Zhimabing. MIT. See LICENSE. Python 3.10+."""
import concurrent.futures as futures
import hashlib,sys,os,urllib.request,time,shutil,threading,argparse
from pathlib import Path
RELEASE='https://github.com/clpyjf813428-hash/quyuan-december/releases/download/campus-20261221.1/'
TABLE={
 "bell": [
  "quyuan-bell-1.1.0.zip",
  "a94eaaef41f34c8bd5d146a2aa8d052d3106c743df2a86f6362d990a510c6298",
  [
   "7e87cb79759da7a8064e4fa19101a5791421fb2a92f10dd3469d61475b650558",
   "579d24afe73a938d233ba9acf63a89559123f7dbbf6006aa0cd4ab2147735e8b",
   "4a51777d838371d666b696f86ac4bea58cd89c9b271f5aa9a4c383b1747f6ed9",
   "e30bc9fd5998a5a51352cd6106e0550bf94e481223e496e70e87ae260820d050",
   "4c6a7f9192a1ab433b2f73c1705dfc53f9174b527a69d3d4d284d9747070ab21",
   "49a75b6e62c82d0ec1be6bfc5beb054b9effdce08e066c2853813e5e7b771db3",
   "d3afe5e1bf657934e4651a3b980c946fc25d4061b27e44bdcaf49cd78133d19b",
   "800f8c79d3eee2c7eda165fed67cbd593408f7adcb19ca083c7841c8836c0381",
   "73224cf65d3bc5b56d09542b84c5bed8bb623c6dd3754a137c7be1bf4d82bbc3",
   "53ee6bee043e0e92e4fb36cb84a395e7a62b3e1faa508cc7973695be4f14ca2c",
   "08713e9a04d3039b346e12f6b90dc0d5e4eba1561b81e71138e31b39e229e621",
   "bedae5f6fc8d1ee45783ddcb227ed1b30410251949dc5c8ef2b8de354bb43c8e",
   "0332b7aed1a82665d02b0104af8b158f3c5c52ca4579f1fea2d10cf5e94c962d",
   "451276ad5382c12b00491f44d38db2b2f101a8cd3a84987c80e6a3505779c15b",
   "dfd454e4af548ff7a95ac1e73909f327de6c9aeee2fc787d5863edc5e5befc52",
   "02c9fc210e38b45a20ad1f549fec435be278b3b74cfdd202a1841c8415366162",
   "ee90e362c24c0ec9f50f489bbd7e19c2f3b3639711f638c1d6dbbbbd6cceb249",
   "8ad2e6134e0e7f5173af198a271b4c5ab45ea4920b5ba76ec871e0788a51d8bc",
   "e0efaf4e6e665328225664fed23440578f4210559194bd8b7fdeea017f6f90e8",
   "aede6ee72f840d923cb35351ddda98df13a48407f191a3eb799531b21768493d",
   "5ead240bd4bb0ee1006ed4f875f142d36bd627af5994f13419f3c2836c10c060",
   "5c30f5ee3c060addafeefe4bd841b1448740be77de7a5fb43eb7d2a269416144",
   "09c6b3a2da19ca8e573504ee591965af8fee0ecec87ac8c43ad45dabb9f34e3a",
   "efd4db13c5ebe7a4f87b91d2abfdd83ecc945cf1ef084e6ff16b785a452eb82f",
   "f1a196f621d0f768917b4183c3aa7a1ae25d76b0311fe50b283b4e803a58e073",
   "c5b689f43fe1db650fce55adcfec370ae27537da5fb2821a031768ea7f1baa13",
   "9082c17d6bf439770d0a1793d7566b7f4273d50f18b318a34e973b95f289278d",
   "959b0e5d610c913b749e7c3c6f1b8bb00ea912d0f4e77d9425deca8f7185084d"
  ]
 ],
 "walk": [
  "quyuan-campus-offline-1221.zip",
  "a54880f9da1e3661d9ac91bc5b84b09c643f8e7bb85babae7dab223edf771019",
  [
   "3fcaf3bf400f66a27da1c3f8f53d947d1fdb23ae37788a5de052067837a17df2",
   "1d1ea740ded144f6f6bd36adb2382889aaca8d26d7bf28aa7f0fe985159d2bec",
   "2739c0389e1a234c29589eae12b147cbd2697c8bc843f8ff13a8f9ab83901d6d",
   "f53f87dcff968a51db9936d5452dffbc1c05fe65fc6311882d0247bf0fc65c8b",
   "8cd33480adf9c8f5a460bd2316a721a7733e5a3c64f0641731f4c043131ef346",
   "3bf5b7368f6acec16a170a77e6afc779db01beb4479e35b697a4ba707b68ca2d",
   "5839d0a963cd5eece4e67c1dba1ec64d4063bc08975061c844806cc6ab842192",
   "8e3ab738a79615fd1aa25cafe016bfa2fb2633616189495cfda9efe9f2d4f962",
   "a0754f786503f8584f4da0a88403ae948c721e8cc5d1c3ce0f39cfa8762414c5",
   "2ff7413e1239fe7f25c8560cf892c8ca63f7df3eb85d8f33c1baf88fc826064a",
   "0cd6e01d48e04c039681ba3ed003df5acabae237988fce137fe69ba09e0ed8b9",
   "602c167d0a86f546406c2de03cd4b53977f100a56d3b314ab1b5ddb0159b4c37",
   "bbf82aa382a63527ee64b763f96491f7ebb69af9eaaaf83742521e7697916729"
  ]
 ]
}
def sha(p):
 h=hashlib.sha256()
 with p.open('rb')as f:
  for a in iter(lambda:f.read(1024**2),b''):h.update(a)
 return h.hexdigest()
def task(key,folder,local=False):
 filename,full,parts=TABLE[key];final=folder/filename
 if final.exists():
  if sha(final)==full:print('Verified',final);return
  raise FileExistsError(str(final))
 folder.mkdir(exist_ok=True,parents=True)
 def get(n):
  k=filename+f'.{n+1:03d}';p=folder/k
  if p.exists():
   if sha(p)!=parts[n]:raise ValueError('Incorrect file, rename this part first: '+k)
   return p
  if local:raise FileNotFoundError(k)
  import tempfile
  for j in range(4):
   tmp=None
   try:
    with tempfile.NamedTemporaryFile(delete=False,dir=folder,prefix='qy-',suffix='.part')as f:
     tmp=Path(f.name)
     with urllib.request.urlopen(RELEASE+k,timeout=90)as r:shutil.copyfileobj(r,f,262144)
    if sha(tmp)!=parts[n]:raise ValueError('Checksum mismatch: '+k)
    if not p.exists():os.replace(tmp,p)
    if sha(p)!=parts[n]:raise ValueError('File changed: '+k)
    print('OK',k,flush=True);return p
   except Exception:
    if j==3:raise
    time.sleep(2+j)
   finally:
    if tmp and tmp.exists():tmp.unlink()
 with futures.ThreadPoolExecutor(max_workers=4)as pool:
  items=list(pool.map(get,range(len(parts))))
 writing=folder/(filename+'.assembling')
 try:
  with writing.open('xb')as f:
   for p in items:
    with p.open('rb')as s:shutil.copyfileobj(s,f,1048576)
  if sha(writing)!=full:raise IOError('Assembled ZIP did not match release')
  if final.exists():raise FileExistsError(str(final))
  writing.rename(final);print('Verified',final,full)
 except Exception:
  if writing.exists():writing.unlink()
  raise
if __name__=='__main__':
 ap=argparse.ArgumentParser(description='Download, resume or join original release ZIPs. No automatic install.')
 ap.add_argument('what',choices=['bell','walk','all'],default='bell',nargs='?')
 ap.add_argument('--local',action='store_true',help='Use already downloaded .001 etc. No network.')
 ap.add_argument('--out',type=Path,default=Path.cwd())
 args=ap.parse_args()
 for k in (TABLE if args.what=='all'else [args.what]):task(k,args.out,args.local)

