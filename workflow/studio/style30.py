"""Portrait crop and typesetting. Pixels from the HUD come from the same ungraded frame."""
from pathlib import Path
import os,cv2,numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageFilter
from functools import lru_cache
cv2.setNumThreads(2)
W,H=1080,1920
FONTS=Path(os.environ.get("WINDIR","C:/Windows"))/'Fonts'
P=np.array([0,8,20,36,57,87,128,183,222,255])
BGR=[(9,16,28,46,66,93,129,180,219,246),(5,9,21,35,53,80,119,176,217,247),(3,5,12,24,42,71,113,176,219,249)]
tone=np.stack([np.interp(np.arange(256),P,m)for m in BGR],axis=-1).round().astype('uint8')[None,:,:]
def ease(u):
 v=np.clip(u,0.,1.)
 return v*v*(3.-2.*v)
Y,X=np.ogrid[:H,:W];X=X.astype('f');Y=Y.astype('f')
def matte():
 # The old half portrait would begin at 1681 px. Extend the scene texture, with a low-key falloff.
 v=.985-.144*((X-540)/540)**2-.043*((Y-935)/970)**2
 v*=.77+.23*ease((Y-75)/530)
 return np.repeat(v[:,:,None],3,axis=2).astype(np.float32)
gain=matte()
def clamp8(a):return np.clip(a,0,255).astype('uint8')
def feather(x,y,w,h,rad=12):
 a=np.zeros((h,w),np.uint8);cv2.rectangle(a,(rad,rad),(w-rad-1,h-rad-1),255,-1)
 return cv2.GaussianBlur(a,(0,0),rad/2)
def paste(im,x,y,tile,alpha=1.):
 h,w=tile.shape[:2];s=im[y:y+h,x:x+w]
 if isinstance(alpha,np.ndarray):alpha=alpha[:,:,None]
 s[:]=cv2.convertScaleAbs(tile*alpha+s*(1-alpha))
def nativehud(im,raw):
 # Preserve the actual ally plates + names. Preserve current character and health numerals.
 y=1470; h=79; w=588
 p=raw[1268:1434,19:1251];m=np.zeros(p.shape[:2],np.uint8)
 for x in (0,415,829):
  m[:112,x:x+111]=255
  m[68:112,x+111:x+401]=255
  m[111:,x+22:x+401]=255
 a=cv2.resize(m,(w,h),interpolation=cv2.INTER_AREA).astype('f')/255
 paste(im,55,y,cv2.resize(p,(w,h),interpolation=cv2.INTER_AREA),a)
 p=raw[1273:1383,2099:2550];m=np.zeros(p.shape[:2],np.uint8)
 m[:,:111]=255;m[59:,111:]=255
 b,g,r=cv2.split(p.astype('f'))
 m[6:56,113:238]=clamp8(np.minimum(g-r+5.,g-b-20.)[6:56,113:238]*18)
 a=cv2.resize(m,(228,56),interpolation=cv2.INTER_AREA).astype('f')/255
 p=p.copy();p[:58,112:239]=cv2.convertScaleAbs(p[:58,112:239],alpha=1.21)
 paste(im,655,y-2,cv2.resize(p,(228,56),interpolation=cv2.INTER_AREA),a)
 # Ammunition silhouette, counter and magazine. Keep green, white and low-ammo red.
 p=raw[458:568,2351:2540];b,g,r=cv2.split(p.astype('f'))
 m=clamp8(np.maximum(g-r*1.06-5,r-g-37)*6)
 m[24:107,21:182]=np.maximum(m[24:107,21:182],clamp8((np.minimum(np.minimum(b,g),r)-170)*3)[24:107,21:182])
 m[:23,:]=clamp8((g-r*1.06-5)[:23,:]*6)
 q=clamp8(p.astype('f')*.30+np.array([10.,7.,3.]))
 q=np.where(m[:,:,None]>32,p,q)
 a=np.zeros_like(m);a[25:106,19:181]=240;a=np.maximum(a,m)
 a=cv2.resize(a,(162,94),interpolation=cv2.INTER_AREA).astype('f')/255
 paste(im,722,1346,cv2.resize(q,(162,94),interpolation=cv2.INTER_AREA),a)

def color(raw):
 # 1440 * 9 /16 = 810. The odd left inset is exact in BGR.
 a=raw[:,875:1685]
 a=cv2.LUT(a,tone)
 a=cv2.transform(a,np.array([[.89,.104,.026],[.023,.947,.03],[.015,.095,.89]],np.float32))
 out=cv2.resize(a,(W,H),interpolation=cv2.INTER_CUBIC)
 out=cv2.multiply(out,gain,dtype=cv2.CV_8U)
 # Mask only the displaced 16:9 HUD near the bottom. Use neighbouring lower ground texture.
 pos=Y[1300:,0];alpha=ease((pos-1540.)/138.)[:,None,None]
 foot=out[1300:];tint=np.array([20.,14.,8.],dtype='f')
 # Match the scene to the reserved lower interface area without stretching a character.
 hue=out[1560:1650:5,::16,:].mean(axis=(0,1),dtype=np.float32)
 a=(.38*ease((pos-1352)/140.))[:,None,None]
 final=tint*.9+.13*hue[None,None,:]*(1-ease((pos-1620)/320))[:,None,None]
 foot[:]=clamp8((foot*(1-a)+tint*a)*(1-alpha)+final*alpha)
 return out
WHITE='#f3f2e7';FAINT='#e1e7e3';RED='#ff6252';PALE='#ffce84'
@lru_cache(None)
def label(key):
 t=Image.new('RGBA',(1030,610));d=ImageDraw.Draw(t)
 def typeat(x,y,s,fs,kind='msyhbd.ttc',ink=WHITE,track=0,bold=0):
  font=ImageFont.truetype(str(FONTS/kind),fs)
  base=y+font.getbbox('国',anchor='ls')[1]*(-1)
  for c in s:
   d.text((round(x),base),c,font=font,fill=ink,anchor='ls',stroke_width=bold,stroke_fill=ink)
   x+=font.getlength(c)+track
  return x
 def slashes(x,y,s):
  for i in [0,1,2]:
   d.polygon([(x,y),(x+9*s,y),(x+1*s,y+25*s),(x-8*s,y+25*s)],fill=RED);x+=14*s
 def locator(s):
  slashes(78,211,1.05);typeat(133,207,s,32,'msyhbd.ttc',FAINT,2)
 if key=='run':
  locator('曲阜师范大学  ·  日照校区')
  typeat(65,267,'今天跑八百，',89,bold=1)
 elif key=='run2':
  locator('曲阜师范大学  ·  日照校区')
  typeat(65,267,'谁还敢回头？',89,bold=1)
 elif key=='field':
  locator('西操  /  最后一圈')
 elif key in ['out','cover']:
  if key=='out':locator('求生之路 2   /   六章合作战役')
  else:locator('曲阜师范大学  ·  日照校区')
  typeat(60,259,'闭馆铃',174,'simkai.ttf',WHITE,-3,4)
  d.polygon([(68,451),(624,442),(584,453),(62,462)],fill=RED)
  if key=='cover':typeat(70,466,'求生之路 2   /   六章合作战役',32,'msyhbd.ttc',FAINT,1)
  else:typeat(70,469,'曲师大日照校区  ·  末班车',32,'msyhbd.ttc',FAINT,1)
 # Pull the lettering forward, retaining a quiet shadow.
 t=t.transform(t.size,Image.Transform.AFFINE,(1,.073,-29.,0,1,0),resample=Image.Resampling.BICUBIC)
 s=Image.new('RGBA',t.size,(5,9,15,0));s.putalpha(t.getchannel('A').filter(ImageFilter.GaussianBlur(10)))
 edge=Image.new('RGBA',t.size,(6,8,12,0));edge.putalpha(t.getchannel('A').filter(ImageFilter.GaussianBlur(2.8)).point(lambda v:int(v*.62)))
 final=Image.new('RGBA',t.size);final.alpha_composite(s,(2,7));final.alpha_composite(edge,(0,3));final.alpha_composite(t)
 box=final.getbbox()
 q=np.array(final.crop(box));return box[:2],np.ascontiguousarray(q[:,:,2::-1]),q[:,:,3].astype('f')/255
def portrait(raw,k,clean=False,cover=False):
 assert raw.shape==(1440,2560,3)
 im=color(raw)
 nativehud(im,raw)
 key=None;op=1
 if cover:key='cover'
 elif not clean:
  if k<60:key='run'
  elif k<122:key='run2';op=ease((122-k)/9.)
  elif 420<=k<483:key='field';op=ease((483-k)/10.)
  elif 780<=k:key='out';op=ease((k-779)/7.)
 if key:
  (x,y),p,a=label(key);paste(im,x,y,p,a*op)
 return im
