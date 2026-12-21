"""30 s sound track. The music stays outside the kit. Supply a licensed local file when mixing."""
from plan30 import *
import numpy as np,soundfile as sf,scipy.signal as sig,scipy.ndimage as ndi,subprocess as sp,re
R=44100; N=30*R
T=np.arange(N)/R
def gain(a):return 10**(a/20)
def sl(x):
 u=np.clip(x,0.,1.);return u*u*(3-2*u)
def pair(p):
 a,r=sf.read(str(p),always_2d=True)
 if r!=R:a=sig.resample_poly(a,R,r,axis=0)
 if a.shape[1]==1:a=a.repeat(2,axis=1)
 assert a.shape[1]==2;return a
def ramp(a,lead=.02,tail=.035):
 t=np.arange(len(a))/R
 return a*(sl(t/lead)*sl((len(a)/R-t)/tail))[:,None]
def filt(a,hz,typ,n=2):
 return sig.sosfilt(sig.butter(n,hz,btype=typ,fs=R,output='sos'),a,axis=0)
def follow(x,dt):
 return np.sqrt(np.maximum(ndi.uniform_filter1d((x*x).mean(axis=1),int(dt*R)),1.e-10))
def gameplay(folder):
 acc=[]
 for b,start,length,offset,name in SHOTS:
  a=pair(folder/b/('qyfilm_'+b+'.wav'))
  lo=round((start+offset)*R/30);n=length*(R//30)
  y=a[lo:lo+n];pad=n-len(y)
  assert pad<.04*R
  acc.append(np.pad(ramp(y,.018,.04),((0,pad),(0,0))))
 y=filt(np.concatenate(acc),52,'high')
 y+=(gain(1.6)-1)*sig.sosfiltfilt(sig.butter(2,[1800,5600],btype='band',fs=R,output='sos'),y,axis=0)
 # Flexible 0.3 s level rider, followed by a faster compressor for loud close contacts.
 rms=follow(y,.31)
 dB=np.clip((20*np.log10(.065/rms))*.68,-11.8,7.2)
 y=y*gain(ndi.uniform_filter1d(dB,3350))[:,None]
 fast=follow(y,.04)
 y*=gain(np.clip(20*np.log10(.10/fast)*.59,-9,0))[:,None]
 return y*gain(-.5)
def chimes(folder):
 z=np.zeros((N,2),float)
 for name,t,db,dur,insec,outsec in [('chime',0,-12.0,2.13,.011,.47),('alarm',1.54,-16.4,2.85,.38,.67),('horn',23.97,-10.5,3.0,.02,.59),('dismiss',26.,-14.,4.,.005,.46)]:
  a=pair(folder/(name+'.wav'))[:round(R*dur)];f=round(t*R)
  z[f:f+len(a)]+=ramp(a,insec,outsec)*gain(db)
 return z
def score(a,game):
 x=pair(a.music);j=round(a.at*R);assert j>=0 and len(x)>=j+N
 x=x[j:j+N].copy()
 # Make room round the actual in-game transients, with a 12 ms pre-roll.
 d=sl((T-1.61)/.39)
 x=(filt(x,1360,'low',2)*(1-d)[:,None]+x*d[:,None])
 env=np.minimum(1,follow(game,.24)/.085)
 du=np.zeros(N)
 for i in GUNS:
  u=T-i/30
  du=np.maximum(du,sl((u+.032)/.03)*sl((.225-u)/.19))
 target=-5.5-2.5*env-2.5*du-2.8*(1-d)+.6*sl((T-21.86)/.44)
 return ramp(x*gain(target)[:,None],.12,.49)
def master(path,track,name):
 temp=path/('mix-'+name+'.wav');dest=path/(name+'.wav')
 sf.write(str(temp),ramp(track,.004,.18),R,subtype='FLOAT')
 src=['ffmpeg','-hide_banner','-nostdin','-y','-i',str(temp)]
 args='loudnorm=I=-14.5:LRA=8:TP=-2.0'
 log=sp.run(src+['-af',args+':print_format=json','-f','null','-'],stderr=sp.PIPE,check=True).stderr.decode('utf8','replace')
 a=json.loads(re.search(r'\{[^{}]*"input_i"[^{}]*\}',log)[0])
 norm=args+':measured_I={input_i}:measured_TP={input_tp}:measured_LRA={input_lra}:measured_thresh={input_thresh}:offset={target_offset}:linear=true:print_format=json'.format(**a)
 log=sp.run(src+['-af',norm+',aresample=48000:resampler=swr,apad,atrim=end_sample=1440000','-ac','2','-ar','48000','-c:a','pcm_s24le',str(dest)],stderr=sp.PIPE,check=True).stderr.decode('utf8','replace')
 out=json.loads(re.search(r'\{[^{}]*"input_i"[^{}]*\}',log)[0])
 print(name,out,flush=True);assert len(sf.SoundFile(str(dest)))==1440000
 (path/('levels-'+name+'.json')).write_text(json.dumps(out,indent=2),'utf8')
 temp.unlink()
def mix(a):
 g=gameplay(a.source);q=chimes(a.cues)
 for nm,track in [('game',g),('cue',q)]:
  sf.write(str(a.out/(nm+'.wav')),track,R,subtype='PCM_24')
 master(a.out,g+q,'source')
 if a.music:
  music=score(a,g)
  master(a.out,g+q+music,'master')
  for i in range(30):
   p=slice(i*R,(i+1)*R);print(i,*[round(np.mean(y[p]**2)**.5,4) for y in [g,q,music]])
if __name__=='__main__':mix(setup())
